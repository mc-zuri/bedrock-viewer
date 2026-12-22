// A fighter of a battle (./index.js): an actor of the story moved by the Bedrock physics (it walks, jumps, falls, is
// thrown by a blow and never stands in another), that finds its own way and its own enemies. The story gives it
// orders (go somewhere, hold a place, charge) and says who cannot fall; the rest it does itself.
const { Vec3 } = require('vec3')
const { Actor, yawOf } = require('../story')

// a player walks 4.317 blocks a second at a speed attribute of 0.1
const SPEED = 0.1 / 4.317
const flat = (a, b) => Math.hypot(b.x - a.x, b.z - a.z)

function turn (from, to, step) {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return from + Math.max(-step, Math.min(step, d))
}

class Fighter extends Actor {
  // spec: an actor's, and team (none: it does not fight), kind (of kinds.js), stats of its own, lives (it cannot
  // fall), calm (it does not look for enemies), notice (how far it sees them)
  constructor (battle, kind, spec) {
    super(battle.director, { width: kind.half * 2, height: kind.height, ...spec, name: spec.name ?? kind.names })
    this.battle = battle
    this.stats = { ...kind, ...spec.stats }
    this.team = spec.team ?? null
    this.fly = !!kind.fly
    this.hp = this.maxHp = this.stats.hp
    this.lives = !!spec.lives
    this.calm = !!spec.calm || !this.team
    this.notice = spec.notice ?? 13
    this.speed = spec.speed ?? this.stats.speed * (this.team ? this.director.rand(0.9, 1.1) : 1)
    this.body = {
      pos: new Vec3(this.pos.x, this.pos.y, this.pos.z),
      vel: new Vec3(0, 0, 0),
      onGround: false,
      yaw: this.yaw,
      pitch: 0,
      control: {},
      attributes: {},
      food: 20,
      effects: {}
    }
    this.order = null // { points, i, resolve, speed, reach } the way it was told to go
    this.post = null // { x, z, y, radius } the place it holds
    this.enemy = null
    this.detour = null // { points, i, until } a way round, when it is stuck
    this.cool = this.director.rand(0, this.stats.every)
    this.stun = 0
    this.still = 0 // ticks it wanted to move and did not
    this.was = { x: this.pos.x, z: this.pos.z }
    this.age = Math.floor(this.director.rand(0, 20))
    this.trampled = new Map()
    this.velocity = { x: 0, y: 0, z: 0 } // a flyer's
  }

  spawnFields () {
    const fields = super.spawnFields()
    if (this.skin) fields.bedrockSkin = this.skin
    if (this.slim) fields.skinModel = 'slim'
    return fields
  }

  get chest () {
    return { x: this.pos.x, y: this.pos.y + this.height * 0.7, z: this.pos.z }
  }

  // ---- orders ----

  // go by way of points to the last: true once it is there (what it is told next ends it: false). Its way is found by
  // the pathfinder (straight: it is not, the points are walked as they are). It fights what it meets, unless calm
  go (points, { speed, reach = 1.2, straight = false, run = false } = {}) {
    points = [].concat(points)
    this.endOrder(false)
    this.post = null
    this.detour = null
    return new Promise(resolve => {
      const order = this.order = { points, i: 0, resolve, speed: speed ?? this.speed, reach, run }
      if (run) this.setFlags({ sprinting: true })
      if (!straight && !this.fly) this.findWay(order)
    })
  }

  // (each stretch of a way longer than a few blocks put to the pathfinder; walked straight until it answers)
  findWay (order) {
    let from = this.pos
    const ways = order.points.map(() => null)
    let left = order.points.length
    order.points.forEach((p, n) => {
      const to = { x: p.x, z: p.z, y: p.y ?? this.director.surface(p.x, p.z) }
      this.battle.ground.route(from, to, order.reach > 2 ? 2 : 1, path => {
        ways[n] = path ? [...path, p] : [p]
        if (--left > 0 || this.order !== order) return
        const all = ways.flat()
        // (it has walked on meanwhile: to the nearest of the points ahead)
        let near = 0
        for (let i = 0; i < Math.min(all.length, 40); i++) if (flat(this.pos, all[i]) < flat(this.pos, all[near])) near = i
        Object.assign(order, { points: all, i: Math.min(near + 1, all.length - 1), found: true })
      })
      from = to
    })
  }

  // (the actor's wandering and patrols, on the physics)
  walk (points, { speed, run, keepErrand = false } = {}) {
    if (!keepErrand) this.errand = null
    return this.go(points, { speed, run, straight: keepErrand, reach: 0.8 })
  }

  // up a wall and over it, by points with their heights, clinging to it; then on its feet again
  async climb (points, { speed = 3.4 } = {}) {
    this.fly = true
    this.calm = true
    this.setFlags({ wallclimbing: true })
    const there = await this.go(points, { speed, reach: 0.5 })
    if (!this.alive) return false
    this.fly = false
    this.calm = false
    this.setFlags({ wallclimbing: false })
    this.teleport(this.pos, this.yaw)
    return there
  }

  endOrder (done) {
    const order = this.order
    if (!order) return
    this.order = null
    if (order.run) this.setFlags({ sprinting: false })
    order.resolve(done)
  }

  halt () {
    super.halt()
    this.endOrder(false)
    this.detour = null
  }

  // hold a place: fight what comes within the radius, and come back to it
  hold (at = this.pos, radius = 5) {
    this.endOrder(false)
    this.post = { x: at.x, z: at.z, y: at.y ?? this.pos.y, radius }
    return this
  }

  // free to go for any enemy it sees
  loose (notice = 60) {
    this.endOrder(false)
    this.post = null
    this.calm = false
    this.notice = notice
    return this
  }

  // ---- a tick ----

  step () {
    if (this.mounted) return this.stepMounted()
    this.age++
    if (this.cool > 0) this.cool -= 0.05
    if (this.stun > 0) this.stun--
    const steer = this.alive && this.stun === 0 ? this.decide() : null
    if (this.fly) return this.stepFlying(steer)
    this.move(steer)
  }

  // what it does now: { x, z, speed } to walk toward, or null to stand
  decide () {
    if (this.age % 8 === 0 || (this.enemy && !this.enemy.alive)) this.enemy = this.calm ? null : this.battle.enemyOf(this)
    const e = this.enemy
    if (e) {
      const s = this.stats
      const gap = flat(this.pos, e.pos) - s.half - e.stats.half
      if (s.shot) {
        if (gap < s.range) {
          this.face(e.pos)
          this.pose(true)
          if (this.cool <= 0) this.shootAt(e)
          return this.order ? this.follow() : null
        }
      } else if (s.reach > 0) {
        if (gap < s.reach && Math.abs(e.pos.y - this.pos.y) < 2.2) {
          this.face(e.pos)
          if (this.cool <= 0) this.strike(e)
          return this.stats.tramples && this.order ? this.follow() : gap > 0.5 ? { x: e.pos.x, z: e.pos.z, speed: this.speed * 0.5 } : null
        }
        const near = !this.order || gap < 6
        if (near && !this.stats.tramples) return this.around(e.pos)
      }
    } else if (this.stats.shot) this.pose(false)
    if (this.order) return this.follow()
    if (this.post && flat(this.pos, this.post) > 1.2) return this.around(this.post)
    return null
  }

  // toward a place: straight, or by the way round found when it is stuck
  around (to) {
    const d = this.detour
    if (d) {
      if (this.age > d.until || d.i >= d.points.length) this.detour = null
      else {
        const p = d.points[d.i]
        if (flat(this.pos, p) < 0.7) d.i++
        return { ...p, speed: this.speed }
      }
    }
    if (this.still > 14 && !this.asking) {
      this.still = 0
      this.asking = true
      this.battle.ground.route(this.pos, { x: to.x, y: to.y ?? this.pos.y, z: to.z }, 1, points => {
        this.asking = false
        if (points?.length) this.detour = { points, i: 0, until: this.age + 100 }
        else this.sidestep = { until: this.age + 15, turn: this.director.random() < 0.5 ? 1 : -1 }
      })
    }
    if (this.sidestep && this.age < this.sidestep.until) {
      const dx = to.x - this.pos.x
      const dz = to.z - this.pos.z
      return { x: this.pos.x - dz * this.sidestep.turn, z: this.pos.z + dx * this.sidestep.turn, speed: this.speed }
    }
    return { x: to.x, z: to.z, y: to.y, speed: this.speed }
  }

  // along the way it was told
  follow () {
    const order = this.order
    if (!order) return null
    const last = order.points.length - 1
    // (past any point it is near, one of the next few too)
    for (let i = Math.min(last, order.i + 3); i >= order.i; i--) {
      const p = order.points[i]
      const near = i === last ? order.reach : 0.55 + this.stats.half
      const level = !this.fly || p.y === undefined || Math.abs(p.y - this.pos.y) < Math.max(1, order.reach)
      if (flat(this.pos, p) < near && level) { order.i = i + 1; break }
    }
    if (order.i > last) { this.endOrder(true); return null }
    const p = order.points[order.i]
    if (this.still > 25 && !this.fly) {
      this.still = 0
      if (order.found || order.tried) {
        // a jump to a side, whatever holds it
        this.sidestep = { until: this.age + 12, turn: this.director.random() < 0.5 ? 1 : -1 }
      }
      order.tried = true
      const rest = { ...order, points: [order.points[last]] }
      this.battle.ground.route(this.pos, { x: rest.points[0].x, y: rest.points[0].y ?? this.director.surface(rest.points[0].x, rest.points[0].z), z: rest.points[0].z }, 1, path => {
        if (path && this.order === order) Object.assign(order, { points: [...path, rest.points[0]], i: 0, found: true })
      })
    }
    if (this.sidestep && this.age < this.sidestep.until) {
      const dx = p.x - this.pos.x
      const dz = p.z - this.pos.z
      return { x: this.pos.x - dz * this.sidestep.turn, z: this.pos.z + dx * this.sidestep.turn, speed: order.speed }
    }
    return { ...p, speed: order.speed }
  }

  face (p) {
    this.facing = yawOf(p.x - this.pos.x, p.z - this.pos.z)
  }

  // a tick of the physics, steered
  move (steer) {
    const b = this.body
    const s = this.stats
    let speed = 0
    if (steer) {
      const dx = steer.x - this.pos.x
      const dz = steer.z - this.pos.z
      const d = Math.hypot(dx, dz)
      if (d > 0.05) {
        b.yaw = turn(b.yaw, yawOf(dx, dz), 0.6)
        speed = Math.min(steer.speed, Math.max(1.2, d * 6))
      }
    }
    const water = this.battle.ground.water(Math.floor(this.pos.x), Math.floor(this.pos.y + 0.4), Math.floor(this.pos.z))
    b.control.forward = speed > 0
    b.control.jump = !!((speed > 0 && b.isCollidedHorizontally && b.onGround) || water || this.leap)
    this.leap = false
    b.attributes['minecraft:movement'] = { base: speed * SPEED, current: speed * SPEED }
    // (a spider up a wall)
    if (s.climbs && speed > 0 && b.isCollidedHorizontally) b.vel.y = 0.24
    const push = this.push
    if (push) {
      b.vel.x += push.x
      b.vel.z += push.z
      this.push = null
    }
    this.battle.ground.physics(s.half, s.height, s.step ?? 0.5625).simulatePlayer(b, this.battle.ground.view)
    const moved = Math.hypot(b.pos.x - this.pos.x, b.pos.z - this.pos.z)
    if (speed > 0 && moved < speed / 20 * 0.25 && Math.abs(b.pos.y - this.pos.y) < 0.05) this.still++
    else if (this.age % 2 === 0 && this.still > 0) this.still--
    const look = this.look?.pos ?? this.look
    if (speed === 0 && look) this.facing = yawOf(look.x - this.pos.x, look.z - this.pos.z)
    this.place(b.pos, speed > 0 && !this.shooting ? b.yaw : this.facing ?? b.yaw, b.onGround)
    if (speed > 0) this.facing = undefined
    if (s.tramples && speed > 5 && this.team && !this.calm) this.battle.trample(this)
    if (this.alive && this.pos.y < 1) this.fall()
  }

  // a flyer: toward its goal, easing, bobbing in the air
  stepFlying (steer) {
    const v = this.velocity
    let want = { x: 0, y: 0, z: 0 }
    if (steer) {
      const dx = steer.x - this.pos.x
      const dy = (steer.y ?? this.pos.y) - this.pos.y
      const dz = steer.z - this.pos.z
      const d = Math.hypot(dx, dy, dz) || 1
      const speed = Math.min(steer.speed, Math.max(0.6, d * 2.5)) / 20
      want = { x: dx / d * speed, y: dy / d * speed, z: dz / d * speed }
    }
    const ease = this.stats.half > 1 ? 0.07 : 0.16
    for (const k of ['x', 'y', 'z']) v[k] += (want[k] - v[k]) * ease
    if (!this.alive) v.y -= 0.02
    const bob = this.alive ? Math.sin(this.age * 0.1) * 0.012 : 0
    const to = { x: this.pos.x + v.x, y: this.pos.y + v.y + bob, z: this.pos.z + v.z }
    const look = this.look?.pos ?? this.look
    const fast = Math.hypot(v.x, v.z) > 0.03
    const want2 = look ? yawOf(look.x - to.x, look.z - to.z) : fast ? yawOf(v.x, v.z) : this.facing ?? this.yaw
    this.place(to, turn(this.yaw, want2, 0.18), false)
  }

  // where it is now, sent if it changed
  place (pos, yaw, onGround) {
    const dyaw = Math.abs(yaw - this.yaw)
    const moved = Math.abs(pos.x - this.pos.x) + Math.abs(pos.y - this.pos.y) + Math.abs(pos.z - this.pos.z) > 0.004
    if (!moved && dyaw < 0.01) return
    this.pos = { x: pos.x, y: pos.y, z: pos.z }
    this.yaw = yaw
    const look = this.look?.pos ?? this.look
    this.headYaw = look ? yawOf(look.x - pos.x, look.z - pos.z) : yaw
    this.sendPlace(onGround)
    for (const rider of [...this.riders]) rider.ride(this)
  }

  sendPlace (onGround) {
    const round = v => Math.round(v * 100) / 100
    this.send({ pos: { x: round(this.pos.x), y: round(this.pos.y), z: round(this.pos.z) }, yaw: round(this.yaw), headYaw: round(this.headYaw), onGround })
  }

  teleport (pos, yaw = this.yaw) {
    super.teleport(pos, yaw)
    this.body.pos = new Vec3(this.pos.x, this.pos.y, this.pos.z)
    this.body.vel = new Vec3(0, 0, 0)
    this.body.yaw = yaw
    this.body.bedrock = undefined
    this.was = { x: this.pos.x, z: this.pos.z }
  }

  // ---- in the saddle ----

  // seat: { up, side, back } of its place on the mount
  mountOn (mount, seat = { up: 0.85 }) {
    this.endOrder(false)
    this.mounted = { mount, seat }
    mount.riders.push(this)
    this.vehicle = 'minecraft:' + mount.name
    this.setFlags({ riding: true })
    this.send({ vehicle: this.vehicle })
    this.ride(mount)
    return this
  }

  ride (mount) {
    const { up = 0.85, side = 0, back = 0 } = this.mounted.seat
    const [s, c] = [Math.sin(mount.yaw), Math.cos(mount.yaw)]
    this.pos = { x: mount.pos.x + c * side + s * back, y: mount.pos.y + up, z: mount.pos.z - s * side + c * back }
    this.yaw = mount.yaw
    this.headYaw = this.facing ?? mount.yaw
    this.sendPlace(false)
  }

  stepMounted () {
    this.age++
    if (this.cool > 0) this.cool -= 0.05
    if (!this.alive || this.calm) return
    if (this.age % 6 === 0 || (this.enemy && !this.enemy.alive)) this.enemy = this.battle.enemyOf(this)
    const e = this.enemy
    this.facing = undefined
    if (!e) { if (this.stats.shot) this.pose(false); return }
    const gap = flat(this.pos, e.pos) - e.stats.half
    if (this.stats.shot) {
      this.face(e.pos)
      this.pose(true)
      if (this.cool <= 0 && gap < this.stats.range) this.shootAt(e)
    } else if (gap < 2.8 && this.cool <= 0) this.strike(e, 0.5)
  }

  dismount () {
    if (!this.mounted) return
    const { mount } = this.mounted
    mount.riders = mount.riders.filter(r => r !== this)
    this.mounted = null
    this.vehicle = undefined
    this.setFlags({ riding: false })
    this.send({ vehicle: null })
    this.teleport({ x: this.pos.x, y: this.battle.ground.floor(this.pos.x, this.pos.z, mount.pos.y + 1.5), z: this.pos.z })
  }

  // ---- blows ----

  // its bow drawn or its crossbow up, or not
  pose (on) {
    if (this.shooting === on) return
    this.shooting = on
    this.setFlags(this.equipment.mainhand === 'crossbow' ? { charged: on } : { action: on, facing_target_to_range_attack: on })
  }

  strike (target, extra = 0) {
    this.cool = this.stats.every * this.director.rand(0.9, 1.15)
    if (this.name === 'iron_golem' || this.name === 'ravager') this.event('start_attacking')
    else if (this.name === 'warden') this.send({ animation: { animation: 'animation.warden.attack', controller: 'attack', stopCondition: 'query.any_animation_finished' } })
    else this.swing()
    this.battle.later(3, () => {
      if (!this.alive) return
      const reach = this.stats.reach + 1 + extra
      const hit = this.stats.sweep
        ? this.battle.enemiesNear(this, target.pos, this.stats.sweep)
        : target.alive && flat(this.pos, target.pos) - target.stats.half - this.stats.half < reach ? [target] : []
      for (const t of hit) t.take(this, this.stats.damage, { knock: this.stats.sweep ? 0.75 : 0.32, lift: this.stats.lift ?? 0.3 })
    })
  }

  shootAt (target) {
    this.cool = this.stats.every * this.director.rand(0.85, 1.25)
    if (this.stats.shot === 'snowball') this.swing()
    const spread = this.spread ?? 0.6
    const far = flat(this.pos, target.pos)
    const speed = this.stats.shot === 'snowball' ? 20 : 34
    // (where the target will be)
    const lead = far / speed
    const v = target.fly ? target.velocity : target.body.vel
    const aim = target.chest
    const r = this.director
    this.battle.missile({
      by: this,
      name: this.stats.shot,
      from: { ...this.chest, y: this.pos.y + this.height * 0.85 },
      to: { x: aim.x + v.x * 20 * lead * 0.8 + r.rand(-spread, spread), y: aim.y + r.rand(-0.3, 0.3), z: aim.z + v.z * 20 * lead * 0.8 + r.rand(-spread, spread) },
      speed,
      damage: this.stats.damage,
      fire: this.fireArrows
    })
  }

  // struck by a fighter (or at a point): hurt, thrown back, felled
  take (by, damage, { knock = 0.32, lift = 0.3 } = {}) {
    if (!this.alive) return
    if (this.mounted && this.mounted.mount.alive) return this.mounted.mount.take(by, damage, { knock, lift })
    this.hp -= damage
    if (this.lives) this.hp = Math.max(1, this.hp)
    const from = by?.pos ?? by
    if (this.age - (this.hurtAt ?? -20) > 8) {
      this.event('hurt_animation')
      this.hurtAt = this.age
    }
    if (from) {
      const dx = this.pos.x - from.x
      const dz = this.pos.z - from.z
      const d = Math.hypot(dx, dz) || 1
      const k = (this.hp <= 0 ? 1.5 : 1) / this.stats.weight
      this.throwBy({ x: dx / d * knock * k, y: lift * Math.min(1, k * 1.1), z: dz / d * knock * k })
    }
    if (this.name === 'iron_golem') this.send({ health: this.hp, maxHealth: this.maxHp })
    if (this.hp <= 0) this.fall(by)
  }

  throwBy (v) {
    if (this.fly) { for (const k of ['x', 'y', 'z']) this.velocity[k] += v[k]; return }
    const b = this.body
    this.battle.ground.physics(this.stats.half, this.stats.height, this.stats.step ?? 0.5625)
      .applyMotion(b, { x: b.vel.x * 0.5 + v.x, y: Math.max(b.onGround ? 0 : b.vel.y, v.y), z: b.vel.z * 0.5 + v.z })
    this.stun = Math.max(this.stun, this.stats.weight > 2 ? 2 : 6)
  }

  // it falls: over on its side, and a moment later is gone in a puff of smoke
  fall (by) {
    if (!this.alive) return
    this.halt()
    this.alive = false
    this.enemy = null
    this.battle.fallen.push({ team: this.team, name: this.name, at: this.battle.director.ticks })
    for (const rider of [...this.riders]) rider.dismount()
    this.event('death_animation')
    this.onFall?.(by)
    this.battle.later(21, () => {
      this.battle.particle('death_explosion_emitter', { ...this.pos, y: this.pos.y + 0.4 })
      this.remove()
    })
  }

  // (the actor's own ways of the same)
  hurt (by, { knock = 1 } = {}) { this.take(by, 0, { knock: knock * 0.3 }) }
  die () { this.lives = false; this.hp = 0; this.fall() }
}

module.exports = { Fighter, flat, turn }
