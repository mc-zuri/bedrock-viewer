// A battle in a story: fighters (./fighter.js) on a scene's ground (./ground.js), their arrows and skulls, blasts that
// throw them, and what a story does with a crowd of them. It runs on the Director's ticks and draws its chances from
// the Director's, so it goes the same way each time.
const { Actor, yawOf } = require('../story')
const { Ground } = require('./ground')
const { Fighter, flat } = require('./fighter')
const { KINDS } = require('./kinds')

const FRIENDS = { dawn: ['dawn'], dead: ['dead'], deep: ['deep', 'dawn'] }

class Battle {
  constructor (director, size) {
    this.director = director
    this.ground = new Ground(director.world, size)
    this.fighters = []
    this.fallen = []
    this.due = []
    this.missiles = 0
    // (the ground sees what the story does to its blocks)
    const set = director.set.bind(director)
    director.set = (pos, stateId, layer = 0) => {
      if (stateId === null || stateId === undefined) return
      if (!layer) this.ground.change(pos, stateId)
      set(pos, stateId, layer)
    }
    director.systems.push(() => this.tick())
  }

  // everyone away, and what was to come forgotten
  clear () {
    this.fighters = []
    this.fallen = []
    this.due = []
    this.missiles = 0
    this.ground.searches = []
  }

  later (ticks, run) {
    this.due.push({ at: this.director.ticks + ticks, run })
  }

  // a fighter of a kind (kinds.js) at a place
  spawn (kind, spec) {
    const { skin, slim, ...rest } = spec
    const d = this.director
    const fighter = new Fighter(this, KINDS[kind], rest)
    fighter.kindName = kind
    fighter.skin = skin
    fighter.slim = slim
    d.actors.set(fighter.id, fighter)
    fighter.send(fighter.spawnFields())
    this.fighters.push(fighter)
    return fighter
  }

  living (team) {
    return this.fighters.filter(f => f.alive && f.team === team)
  }

  // ---- a tick ----

  tick () {
    const now = this.director.ticks
    const due = this.due.filter(t => t.at <= now)
    if (due.length) {
      this.due = this.due.filter(t => t.at > now)
      for (const t of due) t.run()
    }
    this.fighters = this.fighters.filter(f => this.director.actors.has(f.id))
    this.ground.search()
    // (how many go for each)
    this.crowd = new Map()
    for (const f of this.fighters) if (f.enemy) this.crowd.set(f.enemy, (this.crowd.get(f.enemy) ?? 0) + 1)
    this.separate()
  }

  // no two stand in one place: those too near push each other apart, the heavier the less
  separate () {
    const cells = new Map()
    const walkers = this.fighters.filter(f => f.alive && !f.fly && !f.mounted)
    for (const f of walkers) {
      const key = (Math.floor(f.pos.x / 3) << 12) + Math.floor(f.pos.z / 3)
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key).push(f)
    }
    for (const f of walkers) {
      const cx = Math.floor(f.pos.x / 3)
      const cz = Math.floor(f.pos.z / 3)
      for (let x = cx - 1; x <= cx + 1; x++) {
        for (let z = cz - 1; z <= cz + 1; z++) {
          for (const g of cells.get((x << 12) + z) ?? []) {
            if (g.id <= f.id || Math.abs(g.pos.y - f.pos.y) > 1.8) continue
            const room = (f.stats.half + g.stats.half) * 1.15
            let dx = g.pos.x - f.pos.x
            let dz = g.pos.z - f.pos.z
            let d = Math.hypot(dx, dz)
            if (d >= room) continue
            if (d < 0.01) { dx = 0.1; dz = (f.id % 2) * 0.1; d = 0.12 }
            const k = Math.min(0.09, (room - d) * 0.22) / d
            const [wf, wg] = [f.stats.weight, g.stats.weight]
            f.push = { x: (f.push?.x ?? 0) - dx * k * wg / (wf + wg) * 2, z: (f.push?.z ?? 0) - dz * k * wg / (wf + wg) * 2 }
            g.push = { x: (g.push?.x ?? 0) + dx * k * wf / (wf + wg) * 2, z: (g.push?.z ?? 0) + dz * k * wf / (wf + wg) * 2 }
          }
        }
      }
    }
  }

  // ---- who fights whom ----

  foes (a, b) {
    return a.team && b.team && !(FRIENDS[a.team] ?? [a.team]).includes(b.team) && !(FRIENDS[b.team] ?? [b.team]).includes(a.team)
  }

  // the enemy a fighter goes for: the nearest it sees (those many go for already count as farther, and one on another
  // level, as from a wall)
  enemyOf (f) {
    const range = f.stats.shot ? f.stats.range : f.notice
    let best = null
    let least = Infinity
    for (const e of this.fighters) {
      if (!e.alive || e.unseen || !this.foes(f, e) || e.mounted) continue
      const d = flat(f.pos, e.pos)
      if (d > range) continue
      const dy = Math.abs(e.pos.y - f.pos.y)
      if (!f.stats.shot && !f.fly && (e.fly ? dy > 2.5 : dy > 4)) continue
      if (f.post && !f.stats.shot && flat(f.post, e.pos) > f.post.radius) continue
      const crowd = (this.crowd?.get(e) ?? 0) - (f.enemy === e ? 1 : 0)
      const score = d + dy * (f.stats.shot ? 0.2 : 2) + Math.min(6, crowd) * (f.stats.shot ? 1.5 : 1.2) - (f.enemy === e ? 1.5 : 0)
      if (score < least) { least = score; best = e }
    }
    return best
  }

  enemiesNear (f, at, radius) {
    return this.fighters.filter(e => e.alive && !e.mounted && this.foes(f, e) && flat(at, e.pos) < radius + e.stats.half && Math.abs(e.pos.y - at.y) < 3)
  }

  // those a horse or a ravager at a run goes over
  trample (f) {
    for (const e of this.enemiesNear(f, f.pos, f.stats.half + 0.5)) {
      if (this.director.ticks - (f.trampled.get(e.id) ?? -100) < 20 || e.stats.weight > 4) continue
      f.trampled.set(e.id, this.director.ticks)
      e.take(f, f.stats.tramples, { knock: 0.8, lift: 0.5 })
    }
  }

  // ---- arrows, skulls and blasts ----

  // from one place to another, by an arc (gravity 0: straight); it strikes who it meets, or sticks in what it meets.
  // name: arrow, snowball, wither_skull, fireball; blast: it bursts, { radius, damage }
  missile ({ by, name = 'arrow', from, to, speed = 34, damage = 4, fire = false, gravity, blast, stick = 1.6, onHit }) {
    const d = this.director
    if (this.missiles > 90 && !blast) return null
    const g = gravity ?? (blast ? 0 : 20)
    const time = Math.max(0.15, Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / speed)
    const m = d.spawn({ name: name === 'wither_skull' ? ['wither_skull', 'fireball'] : name, pos: from, fly: true, width: 0.5, height: 0.5 })
    const v = { x: (to.x - from.x) / time, y: (to.y - from.y) / time + g * time / 2, z: (to.z - from.z) / time }
    m.missile = true
    this.missiles++
    if (fire || blast) d.lamp({ key: 'm' + m.id, entity: m.id, up: 0.1, color: name === 'wither_skull' ? '#7a5cff' : '#ff8a30', power: blast ? 1.6 : 0.9, kind: blast ? undefined : 'glow' })
    let age = 0
    let stuck = 0
    const end = () => { this.missiles--; m.remove() }
    m.step = () => {
      if (stuck) { if (--stuck === 0) end(); return }
      age++
      const last = m.pos
      v.y -= g / 20
      const next = { x: last.x + v.x / 20, y: last.y + v.y / 20, z: last.z + v.z / 20 }
      const steps = Math.ceil(speed / 20 / 0.6)
      for (let i = 1; i <= steps; i++) {
        const p = { x: last.x + (next.x - last.x) * i / steps, y: last.y + (next.y - last.y) * i / steps, z: last.z + (next.z - last.z) * i / steps }
        const struck = by && this.fighters.find(e => e.alive && e !== by && this.foes(by, e) && !e.mounted && Math.hypot(p.x - e.pos.x, p.z - e.pos.z) < e.stats.half + 0.35 && p.y > e.pos.y - 0.2 && p.y < e.pos.y + e.height + 0.2)
        // (it leaves the wall it is shot over)
        const wall = age > (blast ? 2 : 5) && this.ground.solid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))
        if (!struck && !wall && age < 160 && p.y > 0) continue
        m.pos = p
        onHit?.(p, struck)
        if (blast) { end(); this.blast(p, { by, ...blast }); return }
        if (struck) {
          struck.take(by, damage, { knock: 0.14, lift: 0.16 })
          if (name === 'snowball') this.particle('snowflake_particle', p)
          return end()
        }
        if (name === 'snowball') return end()
        m.send({ pos: p })
        stuck = Math.max(1, Math.round(stick * 20))
        if (fire) d.lamp({ key: 'm' + m.id, entity: m.id, up: 0.1, color: '#ff8a30', power: 0.7, kind: 'glow' })
        return
      }
      m.pos = next
      m.yaw = yawOf(v.x, v.z)
      m.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z))
      m.send({ pos: { x: +next.x.toFixed(2), y: +next.y.toFixed(2), z: +next.z.toFixed(2) }, yaw: m.yaw, headYaw: m.yaw, pitch: m.pitch })
    }
    return m
  }

  // a blast: light, smoke, stones flying, those near thrown and hurt (friends of who made it spared the hurt).
  // rubble: how many stones fly, of what block; takes: a test of which blocks are blown away
  blast (at, { by = null, radius = 4, damage = 12, power = 1, rubble = 10, block = 'cobblestone', color = '#ffb060', takes, big = false } = {}) {
    const d = this.director
    this.particle('large_explosion', at)
    if (!big) this.particle('explosion_particle', at)
    // (a big one: a few of them, not the huge one, whose white puffs hide what it does)
    if (big) for (let i = 0; i < 4; i++) this.later(2 + i * 2, () => this.particle('large_explosion', { x: at.x + d.rand(-3, 3), y: at.y + d.rand(-0.5, 3), z: at.z + d.rand(-3, 3) }))
    d.flash(at, { color, power: 3 * power, seconds: 0.7, reach: 26 + 14 * power })
    d.shake(0.25 * power, 0.7)
    if (rubble) d.debris(at, { block, count: rubble, speed: 7 + 3 * power })
    if (takes) {
      const r = Math.ceil(radius)
      for (let x = -r; x <= r; x++) {
        for (let y = -r; y <= r; y++) {
          for (let z = -r; z <= r; z++) {
            const p = { x: Math.floor(at.x) + x, y: Math.floor(at.y) + y, z: Math.floor(at.z) + z }
            const id = this.ground.state(p.x, p.y, p.z)
            if (id === null || id === this.ground.air || !takes(p, Math.hypot(x, y, z) / radius)) continue
            d.set(p, this.ground.air)
          }
        }
      }
    }
    for (const f of this.fighters) {
      if (!f.alive || f === by || f.mounted) continue
      const far = Math.hypot(f.pos.x - at.x, (f.pos.y - at.y) * 0.7, f.pos.z - at.z) - f.stats.half
      if (far > radius) continue
      const k = 1 - Math.max(0, far) / radius * 0.7
      const friend = by && !this.foes(by, f)
      f.take(at, friend || !f.team ? 0 : damage * k, { knock: 1 * k * power, lift: 0.3 + 0.45 * k })
    }
  }

  particle (name, pos, variables) {
    this.director.particle(name, pos, variables)
  }

  // ---- crowds ----

  // a company sent somewhere, each keeping its place in it (drawn in to spread, as through a gate); true once most are
  // there, or a time is over
  march (units, to, { speed, spread = 3, reach = 2, ...options } = {}) {
    const alive = units.filter(u => u.alive)
    if (!alive.length) return Promise.resolve(false)
    const points = [].concat(to)
    const c = { x: 0, z: 0 }
    for (const u of alive) { c.x += u.pos.x / alive.length; c.z += u.pos.z / alive.length }
    const widest = Math.max(1, ...alive.map(u => flat(u.pos, c)))
    return Promise.all(alive.map(u => {
      const k = spread / widest
      const [ox, oz] = [(u.pos.x - c.x) * k, (u.pos.z - c.z) * k]
      return u.go(points.map(p => ({ x: p.x + ox, z: p.z + oz, y: p.y })), { speed, reach, ...options })
    }))
  }

  // once something holds, or after a time
  async until (test, seconds = 30) {
    const d = this.director
    const end = d.ticks + seconds * 20
    while (d.ticks < end && !test()) await d.wait(0.1)
    return d.ticks < end
  }
}

module.exports = { Battle, Fighter, Actor, flat, yawOf }
