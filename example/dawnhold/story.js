// The Long Night of Dawnhold, told by a Director (../story.js) with a Battle (../battle): nine chapters, sunset to
// sunrise. A mountain citadel's beacon keeps the dead away. An evoker has it broken, and only a Wither drops the star
// that lights another: the monster he raises to win the night is what saves the castle.
//
// Each chapter begins afresh (Director.parts): its hour, the castle as the ones before it left it (./ruin.js), its own
// people (./cast.js). Who lives and who falls among the named is written here; the hosts fight it out for themselves.
const { Battle } = require('../battle')
const { cast, WEST, EAST } = require('./cast')
const { ruin } = require('./ruin')

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX']

function story (d, W) {
  const battle = new Battle(d, W.size)
  const C = cast(d, W, battle)
  const R = ruin(d, W, battle)
  const p = W.places
  const G = W.ground + 1 // where one stands on the field and in the town
  const T = W.terrace + 1 // on the terrace
  const TOP = W.wall.top + 1 // on the wall
  const cam = d.camera
  const at = (x, z, y) => ({ x, z, y: y ?? W.stand(x, z) })
  const v = (x, y, z) => ({ x, y, z })
  const say = (text, who = '') => d.caption(who || ' ', text)
  const glide = (from, to, seconds, options = {}) => {
    cam.shot(from[0], from[1], { cut: true, smooth: 6 })
    cam.step()
    cam.move({ pos: to[0], target: to[1] }, seconds, options)
  }
  // the middle of a crowd (what a camera looks at)
  const middle = units => {
    const alive = units.filter(u => u.alive)
    if (!alive.length) return null
    return ['x', 'y', 'z'].reduce((m, k) => ({ ...m, [k]: alive.reduce((s, u) => s + u.pos[k], 0) / alive.length }), {})
  }
  // from a place (or going from one to another), turning with a crowd as it moves
  const onto = (units, from, to = from, seconds = 10, { cut = true, up = 1.5, smooth = 3 } = {}) => {
    let last = middle(units)
    cam.rail(t => {
      const k = Math.min(1, t / seconds)
      const e = k * k * (3 - 2 * k)
      const m = middle(units)
      if (m) last = v(last.x + (m.x - last.x) * 0.08, last.y + (m.y - last.y) * 0.08, last.z + (m.z - last.z) * 0.08)
      return { pos: v(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e, from.z + (to.z - from.z) * e), target: v(last.x, last.y + up, last.z) }
    }, { cut, smooth })
  }
  // two who fight, from the side: as far off as they are apart, going slowly round them. side: 1 or -1, which side
  const duel = (a, b, { side = 1, height = 2.5, turn = 0.05, cut = true } = {}) => {
    let last = null
    cam.rail(t => {
      const apart = Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)
      const now = { ...v((a.pos.x + b.pos.x) / 2, (a.chest.y + b.chest.y) / 2, (a.pos.z + b.pos.z) / 2), far: Math.max(9, apart * 0.7 + 5) }
      last = last ? Object.fromEntries(Object.keys(now).map(k => [k, last[k] + (now[k] - last[k]) * 0.05])) : now
      const angle = (last.angle ??= Math.atan2(a.pos.z - b.pos.z, a.pos.x - b.pos.x) + side * Math.PI / 2) + turn * t
      return { pos: v(last.x + Math.cos(angle) * last.far, Math.max(G + 2.2, last.y - 2 + height), last.z + Math.sin(angle) * last.far), target: v(last.x, last.y + 0.4, last.z) }
    }, { cut, smooth: 3 })
  }
  // close behind someone where there is no room beside them: where they were a moment ago
  const trail = (actor, { ticks = 15, up = 1.75, smooth = 5 } = {}) => {
    const been = []
    cam.rail(() => {
      been.push({ ...actor.pos })
      if (been.length > ticks) been.shift()
      return { pos: v(been[0].x, been[0].y + up, been[0].z), target: v(actor.pos.x, actor.pos.y + 1.2, actor.pos.z) }
    }, { cut: true, smooth })
  }
  const lightning = () => { d.lightning(); d.shake(0.12, 0.8) }

  // a wither's skulls at places or fighters, one after another
  const skulls = async (wither, targets, { gap = 0.5, radius = 3.4, damage = 13 } = {}) => {
    for (const t of targets) {
      if (!wither.alive) return
      const to = t.pos ?? t
      wither.lookAt(t)
      battle.missile({ by: wither, name: 'wither_skull', from: v(wither.pos.x, wither.pos.y + 2.4, wither.pos.z), to: v(to.x, to.y + 0.6, to.z), speed: 26, blast: { radius, damage, power: 0.9, color: '#8f78ff', rubble: 12 } })
      await d.wait(gap)
    }
  }
  // the warden's cry: a line of rings to where it strikes
  const boom = async (warden, target) => {
    warden.lookAt(target)
    warden.send({ animation: { animation: 'animation.warden.sonic_boom', controller: 'boom' } })
    await d.wait(1.5)
    const a = v(warden.pos.x, warden.pos.y + 2.2, warden.pos.z)
    const b = target.chest
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 1.6)
    for (let i = 1; i <= n; i++) {
      battle.later(Math.floor(i / 4), () => d.particle('sonic_explosion', v(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, a.z + (b.z - a.z) * i / n)))
    }
    d.flash(a, { color: '#46e0ff', power: 4, seconds: 0.6, reach: 34 })
    await d.wait(0.05 * n / 4 + 0.05)
    d.flash(b, { color: '#46e0ff', power: 5, seconds: 0.8, reach: 40 })
    d.shake(0.45, 0.8)
    target.take(a, 40, { knock: 12, lift: 0.4 })
  }
  // the night's lightning, now and then
  const storm = async (every = 7) => { for (;;) { await d.wait(d.rand(every * 0.5, every * 1.5)); lightning() } }
  // arrows let fly together, all along the wall
  const volley = (archers, host) => {
    for (const a of archers) {
      const foes = host.filter(h => h.alive)
      if (!a.alive || !foes.length) continue
      const foe = foes[Math.floor(d.rand(0, foes.length))]
      a.face(foe.pos)
      a.swing()
      a.shootAt(foe)
    }
  }
  // new ranks over the bridge while a chapter wants them, as many as keep the field full
  const reinforce = async (host, { most, from = { x: 84, z: 112 }, to, notice = 9, until = () => false }) => {
    while (!until()) {
      await d.wait(1.2)
      const short = Math.min(6, most - battle.living('dead').length)
      if (short <= 0) continue
      const more = C.host(short, { ...from, wide: 3, gap: 1.4, notice, y: G })
      host.push(...more)
      battle.march(more, to, { spread: 5, reach: 3 })
    }
  }

  // ---- I ----
  async function goldenHour () {
    C.townsfolk()
    C.wallArchers(9, { calm: true })
    const bram = C.bram(at(159.5, 107.5, G), { yaw: WEST, calm: true })
    const child = C.child(at(170, 112.5, G))
    const alex = C.alex(v(202.5, W.places.roof.y, 109.5), { calm: true, yaw: WEST })
    const steve = C.steve(v(202.5, W.places.roof.y, 114.5), { calm: true, yaw: WEST })
    C.villager(at(130, 91), 1).wander({ center: { x: 130, z: 91 }, radius: 5, speed: 0.8, rest: [2, 4] })
    C.villager(at(131, 134), 1).wander({ center: { x: 132, z: 135 }, radius: 5, speed: 0.8, rest: [2, 4] })
    ;[['sheep', 112, 106], ['sheep', 115, 108], ['sheep', 110, 109], ['cow', 118, 119], ['cow', 121, 121], ['horse', 126, 105], ['horse', 130, 107]].forEach(([name, x, z], i) => {
      battle.spawn(name === 'horse' ? 'horse' : 'child', { name: [name], pos: at(x, z), metadata: { variant: i % 5, color: i } }).wander({ center: { x, z }, radius: 4, speed: 0.9, rest: [2, 6] })
    })
    for (let i = 0; i < 4; i++) battle.spawn('allay', { name: ['parrot'], pos: at(200, 170, 34 + i), metadata: { variant: i } }).wander({ center: { x: 198, z: 165 }, radius: 24, speed: 6, rest: [0, 0.4], heights: [30, 44] })

    // in over the sea, past the ship, up the valley to the keep
    const way = [[v(250, 20, 238), v(204, 24, 190)], [v(226, 22, 214), v(200, 30, 150)], [v(208, 27, 182), v(203, 38, 118)], [v(190, 40, 160), v(204, 46, 112)], [v(166, 62, 128), v(206, 50, 112)]]
    const between = (a, b, k) => v(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k)
    cam.rail(t => {
      // (Bézier through the way's points: no corners)
      let row = way
      const k = Math.min(1, t / 21)
      const e = k * k * (3 - 2 * k)
      while (row.length > 1) row = row.slice(1).map((q, i) => [between(row[i][0], q[0], e), between(row[i][1], q[1], e)])
      return { pos: row[0][0], target: row[0][1] }
    }, { cut: true, smooth: 8 })
    d.fade(0, 2.5)
    await d.wait(1.5)
    d.title('The Long Night of Dawnhold', 'A tale of one night', 5.5)
    await d.wait(8)
    say('At the edge of the sea stands Dawnhold. For three hundred years a star has burned on its roof.')
    await d.wait(6.5)
    say('While it burns, nothing dead may walk here.')
    await d.wait(6)
    // the town, and the flower
    d.caption(null)
    cam.shot(v(165.4, 25.9, 106.4), v(160.4, 24.6, 109), { cut: true, smooth: 3 })
    child.equip({ mainhand: 'poppy' })
    const run = child.go(at(161.3, 109, G), { speed: 3.8 })
    bram.go(at(159.5, 108.6, G), { speed: 1.5 })
    await d.wait(1)
    say('Bram has kept the gate since before anyone can remember. He has one friend who is not afraid of him.')
    await run
    child.lookAt(bram)
    bram.lookAt(child)
    cam.move({ pos: v(163.2, 25, 106.2), target: v(160.2, 24.7, 108.9) }, 4)
    await d.wait(1.6)
    child.swing()
    child.equip({ mainhand: null })
    bram.event('iron_golem_offer_flower')
    d.particle('heart_particle', v(161.3, G + 1.4, 109))
    await d.wait(4.4)
    // what lies under the keep
    glide([v(179.5, 26, 127.6), v(188, 25, 126)], [v(183.4, 24.8, 127.2), v(188, 25.2, 126.2)], 6)
    say('And under the keep is a door that nobody opens. What sleeps behind it is older than the castle.')
    d.particle('sculk_soul_particle', v(187, 25, 126))
    await d.wait(3)
    d.particle('sculk_soul_particle', v(187, 24, 127))
    await d.wait(3)
    // the roof at sundown
    alex.lookAt({ x: 100, z: 112 })
    steve.lookAt({ x: 100, z: 112 })
    glide([v(207.5, 61.4, 117), v(199, 58, 111.4)], [v(205.8, 59.8, 115.6), v(198, 58, 111.8)], 7)
    d.hour('sunset', 6)
    say('Alex commands the wall. Steve rides the border. Tonight the forest is too quiet.')
    await d.wait(3)
    alex.lookAt(steve)
    await d.wait(3.6)
  }

  // ---- II ----
  async function lightGoesOut () {
    const evoker = C.evoker(at(p.camp.x + 1, p.camp.z), { yaw: EAST })
    const ranks = C.host(16, { x: 40, z: 112, wide: 8, gap: 2.2, dark: true, calm: true })
    glide([v(53, 26, 114.6), v(43, 24.6, 112)], [v(47.2, 24.7, 113.4), v(43, 24.6, 112)], 6)
    d.fade(0)
    await d.wait(1)
    say('In the forest across the gorge waits Morvane, who has been dead for longer than he was alive.')
    evoker.setFlags({ evoker_spell: true })
    for (let i = 0; i < 4; i++) { d.particle('evoker_spell', v(evoker.pos.x, G + 2, evoker.pos.z)); await d.wait(0.7) }
    const vexes = Array.from({ length: 8 }, (_, i) => {
      const a = i / 8 * Math.PI * 2
      const pos = v(p.camp.x + 3 + Math.cos(a) * 2.5, G + 2.5 + (i % 3), p.camp.z + Math.sin(a) * 2.5)
      d.particle('mob_block_spawn_emitter', pos)
      const vex = battle.spawn('vex', { team: 'dead', calm: true, lives: true, pos, yaw: EAST, equipment: { mainhand: 'iron_sword' } })
      d.lamp({ key: 'v' + vex.id, entity: vex.id, up: 0.4, color: '#7fc8ff', power: 0.9, kind: i % 4 ? 'glow' : undefined })
      return vex
    })
    d.flash(v(p.camp.x + 3, G + 3, p.camp.z), { color: '#5fd8ff', power: 3, seconds: 1 })
    await d.wait(1.6)
    evoker.setFlags({ evoker_spell: false })
    say('He cannot cross while the star burns. His vexes can.')
    // out of the forest, over the field and the wall, up to the roof
    const archers = C.wallArchers(12)
    const alex = C.alex(v(203, p.roof.y, 109.5), { calm: true, yaw: WEST })
    const steve = C.steve(v(203, p.roof.y, 115), { calm: true, yaw: WEST })
    const star = p.beacon
    const flight = vexes.map((vex, i) => vex.go([v(72, 34 + i % 3, 108 + i), v(120, 38 + i % 4, 106 + i * 1.5), v(156, 46 + i % 3, 108 + i), v(192, 60 + i % 2, 108 + i), v(star.x + 0.5 - 2 + (i % 3), star.y + 1, star.z - 1 + (i % 4) * 0.8)], { speed: 15 + (i % 3) * 0.5, reach: 2.2 }))
    cam.rail(() => {
      const m = middle(vexes) ?? v(star.x, star.y, star.z)
      return { pos: v(m.x - 10, m.y + 3, m.z + 5), target: v(m.x + 6, m.y, m.z) }
    }, { cut: true, smooth: 3 })
    await Promise.race([Promise.all(flight), d.wait(13)])
    cam.shot(v(191, 62.6, 111), v(206, 59.8, 112.3), { cut: true })
    alex.lookAt(vexes[0])
    steve.lookAt(vexes[1])
    alex.go(v(204.2, p.roof.y, 110.5), { straight: true })
    for (let i = 0; i < 5; i++) {
      for (const vex of vexes) { vex.setFlags({ charge_attack: true }); vex.velocity.x += d.rand(-0.3, 0.3); vex.velocity.z += d.rand(-0.3, 0.3) }
      vexes[i].swing()
      d.particle('critical_hit_emitter', v(star.x + 0.5, star.y + 0.6, star.z + 0.5))
      d.flash(v(star.x, star.y + 1, star.z), { color: '#bff0ff', power: 2 + i, seconds: 0.3, reach: 30 })
      d.shake(0.1 + i * 0.05, 0.3)
      if (i === 1) alex.swing()
      await d.wait(0.45)
    }
    // the star breaks; the night falls all at once
    R.beaconOut()
    d.beam(star, false, 0.35)
    battle.blast(v(star.x + 0.5, star.y + 0.5, star.z + 0.5), { radius: 5, damage: 0, power: 2, rubble: 40, block: 'diamond_block', color: '#c8f4ff', big: true })
    d.particle('totem_particle', v(star.x + 0.5, star.y + 1, star.z + 0.5))
    d.hour('night', 3.4)
    for (const vex of vexes) vex.go(v(vex.pos.x - 60 + d.rand(-10, 10), 75, vex.pos.z + d.rand(-60, 60)), { speed: 16 })
    await d.wait(0.8)
    glide([v(191, 62.6, 111), v(206, 59.8, 112.3)], [v(134, 66, 122), v(190, 42, 112)], 5)
    await d.wait(4.6)
    say('And the light of Dawnhold went out.')
    await d.wait(3)
    // Steve rides
    archers.forEach(a => { a.calm = true })
    alex.teleport(at(166, 114, G), WEST)
    steve.teleport(at(164, 112.5, G), WEST)
    const { horse } = C.rider(at(164, 112.5, G), { hero: steve, variant: 1, yaw: WEST })
    alex.lookAt(steve)
    cam.shot(v(168.5, 25.6, 109.5), v(164, 24.8, 113), { cut: true })
    say('“Ride north. Bring everyone who can hold a sword.”', 'ALEX')
    await d.wait(2.8)
    say('“Hold until morning.”', 'STEVE')
    horse.setFlags({ rearing: true })
    await d.wait(1)
    horse.setFlags({ rearing: false })
    horse.go([at(156, 112.5, G), at(146, 112), at(128, 98), at(117, 76), at(110, 66)], { speed: 11, reach: 2 })
    await d.wait(0.7)
    cam.follow(horse, { distance: 9, height: 3.6, angle: 0.5, smooth: 3, cut: true })
    await d.wait(5)
    // the far bank: torches, one after another, then hundreds
    for (const r of ranks) r.remove()
    evoker.teleport(at(98, 112), EAST)
    glide([v(148, 40, 114), v(100, 26, 112)], [v(134, 34, 113), v(70, 26, 112)], 8)
    say('Across the gorge, a torch was lit. Then another.')
    for (let i = 0; i < 120; i++) {
      const [x, z] = [d.rand(24, 68), d.rand(76, 150)]
      battle.later(Math.floor(10 + i * 0.9 + d.rand(0, 12)), () => d.lamp({ key: 'far' + i, pos: v(x, W.stand(x, z) + 1.6 + d.rand(0, 5), z), color: '#ff8a30', power: 1.5, kind: 'glow' }))
    }
    await d.wait(7.5)
  }

  // ---- III ----
  async function firstWave () {
    const archers = C.wallArchers(16)
    const alex = C.alex(v(155, TOP, 116.5), { calm: true, yaw: WEST, equipment: { mainhand: 'bow', chest: 'golden_chestplate', legs: 'iron_leggings', feet: 'golden_boots' } })
    const guards = [85, 91, 96, 130, 136, 142].map(z => C.soldier(v(156.2, TOP, z), { yaw: WEST }).hold(undefined, 7))
    for (const z of [87.5, 94, 133, 139]) C.snowman(v(154.8, TOP, z), { yaw: WEST }).hold(undefined, 2)
    const evoker = C.evoker(at(94, 112), { yaw: EAST })
    const host = C.host(42, { x: 96, z: 112, wide: 7, gap: 1.8, notice: 6 })
    for (const h of host) h.calm = h.stats.shot === undefined
    onto(host, v(121, 26.6, 118), v(127, 27.6, 117.6), 7)
    d.fade(0)
    storm(9)
    const front = { x: 146, z: 112 }
    battle.march(host, [front], { spread: 13, reach: 4, speed: 3 })
    await d.wait(1.2)
    say('They came over the bridge singing.')
    await d.wait(4.5)
    // along the wall
    glide([v(158.4, 35, 81.6), v(154.4, 33.2, 90)], [v(158.8, 34.4, 87), v(154.2, 33.2, 95)], 5)
    say('“Wait. Wait for it.”', 'ALEX')
    for (const a of archers) { a.cool = 9; a.pose(true) }
    await d.wait(4.2)
    say('“LOOSE!”', 'ALEX')
    alex.swing()
    d.wait(1.2).then(() => d.caption(null))
    volley(archers, host)
    cam.shot(v(160, 37.5, 112), v(136, 26, 112), { cut: true, smooth: 2 })
    await d.wait(1.2)
    for (let i = 0; i < 3; i++) {
      volley(archers, host)
      if (i === 1) onto(host, v(126, 27, 101), v(131, 28.5, 101), 8, { up: 1.5 })
      await d.wait(1.4)
    }
    reinforce(host, { most: 62, to: [{ x: 100, z: 112 }, { x: 144, z: 112 }] })
    for (const a of archers) a.cool = d.rand(0, 1)
    await d.wait(2.5)
    say('Every arrow found its mark, and it made no difference at all.')
    cam.orbit(v(138, 24, 112), { radius: 30, height: 17, speed: 0.11, angle: 2.4, smooth: 3, cut: true })
    await d.wait(7)
    // spiders up the wall
    const climbers = [84.5, 88, 93, 129.5, 133, 138.5, 142].map((z, i) => {
      const s = battle.spawn('spider', { team: 'dead', calm: true, pos: at(140 - (i % 3) * 3, z, G), yaw: EAST })
      s.go([at(151.4, z, G)], { reach: 0.9 }).then(() => s.climb([v(151.6, 27, z), v(151.7, 35, z), v(154.5, 34.6, z), v(155.8, TOP + 0.3, z)], { speed: 4.6 })).then(() => { if (s.alive) s.loose(9) })
      return s
    })
    say('Then the wall itself began to move.')
    onto(climbers.slice(3), v(143.5, 27, 127), v(146, 32, 128), 6)
    await d.wait(5)
    alex.equip({ mainhand: 'diamond_sword' })
    alex.calm = false
    alex.teleport(v(156, TOP, 128), WEST)
    alex.loose(16)
    onto([alex], v(162.5, 36.4, 129.5), v(161.5, 35.4, 136), 8)
    d.caption(null)
    await d.wait(8)
    onto([...guards.slice(3), ...climbers.slice(3)], v(147, 37, 141), v(147.5, 36, 134), 6)
    await d.wait(5)
    say('For an hour they held. Then the drums stopped.')
    glide([v(150, 40, 100), v(120, 24, 112)], [v(142, 46, 92), v(100, 24, 114)], 6)
    evoker.lookAt(v(155, 30, 134))
    evoker.setFlags({ evoker_spell: true })
    await d.wait(6)
  }

  // ---- IV ----
  async function breach () {
    const Z = p.breach.z + 0.5
    C.wallArchers(12)
    const alex = C.alex(v(155, TOP, 116.5), { yaw: WEST, equipment: { mainhand: 'bow', chest: 'golden_chestplate', legs: 'iron_leggings', feet: 'golden_boots' }, calm: true })
    const bram = C.bram(at(166, 131, G), { yaw: WEST })
    const guards = Array.from({ length: 12 }, (_, i) => C.soldier(at(168 + (i % 3) * 1.5, 126.5 + Math.floor(i / 3) * 2.2, G), { yaw: WEST, stats: { hp: 45 } }))
    bram.calm = true
    const host = C.host(30, { x: 116, z: 126, wide: 6, gap: 1.8, notice: 8 })
    battle.march(host, [{ x: 134, z: Z }], { spread: 6, reach: 3 })
    // the creepers, at a run through the ranks
    const creepers = Array.from({ length: 5 }, (_, i) => battle.spawn('creeper', { team: 'dead', lives: true, calm: true, pos: at(124 - i * 1.6, 130 + (i % 3) * 2, G), yaw: EAST }))
    const runs = creepers.map((c, i) => c.go(at(151.6 - (i > 2 ? 1.2 : 0), Z - 2.4 + (i % 3) * 2.4, G), { speed: 5.6, reach: 0.8 }))
    onto(creepers, v(139, 27.4, 124), v(145, 26.6, 126.5), 5)
    d.fade(0)
    storm(8)
    await d.wait(0.8)
    say('“Creepers! At the foot of the wall — get DOWN!”', 'ALEX')
    await Promise.race([Promise.all(runs), d.wait(7)])
    for (let i = 1; i <= 14; i++) {
      for (const c of creepers) c.setMetadata({ creeper_swell: i * 2, creeper_swell_direction: 1 })
      await d.wait(0.08)
    }
    cam.shot(v(139, 28.5, 121), v(154, 27, Z), { cut: true, smooth: 1 })
    await d.wait(0.35)
    for (const c of creepers) c.remove()
    for (const [y, dz] of [[24, -2], [27, 1], [30, 0]]) {
      battle.blast(v(153, y, Z + dz), { radius: 7, damage: 16, power: 1.8, rubble: 55, block: 'stone_bricks', big: y === 27 })
      d.debris(v(154, y + 1, Z + dz), { block: 'cobblestone', count: 45, speed: 13, spread: 3 })
      if (y === 24) R.breach()
      await d.wait(0.18)
    }
    d.caption(null)
    await d.wait(2.2)
    say('Three hundred years, and it fell in a breath.')
    glide([v(141, 26, 128), v(156, 24.5, Z)], [v(147, 25.6, 131), v(160, 24.4, Z)], 5)
    await d.wait(3.4)
    // Bram in the gap
    bram.calm = false
    const stand = bram.go(at(159.5, Z, G), { speed: 5, reach: 1 })
    guards.forEach((g, i) => g.go(at(161.5 + (i % 3) * 1.5, Z - 4 + Math.floor(i / 3) * 2.6, G), { reach: 1 }).then(() => g.hold(undefined, 9)))
    for (const h of host) h.loose(40)
    const beasts = [0, 1, 2].map(i => C.ravager(at(112 - i * 5, 128 + i * 3, G)))
    beasts.forEach((b, i) => b.go([at(140, Z - 1.5 + i, G), at(158, Z - 1 + i, G)], { speed: 8, reach: 2 }).then(() => b.loose(30)))
    reinforce(host, { most: 40, from: { x: 104, z: 124 }, to: [{ x: 146, z: Z }, { x: 158, z: Z }], notice: 14 })
    await d.wait(1.2)
    onto(beasts, v(134, 27.4, 125.4), v(140, 27.6, 125), 4)
    d.caption(null)
    await Promise.race([stand, d.wait(3.5)])
    bram.hold(at(158.5, Z, G), 6)
    onto([bram], v(147.5, 27.4, Z - 2), v(149.5, 26.6, Z - 1), 5)
    say('And into the gap stepped Bram.')
    await d.wait(4.5)
    onto([bram], v(168, 30, Z + 3), v(165.5, 28, Z + 3.4), 7)
    await d.wait(7)
    onto([bram], v(146, 31, Z + 5), v(147, 29, Z - 4), 7)
    say('He did not know how to retreat. No one had ever taught him.')
    bram.hp = 120
    await d.wait(6)
    bram.hp = 60
    onto([bram], v(164.5, 27.4, Z - 4), v(163.5, 26.8, Z - 2.6), 5)
    await d.wait(5)
    // he falls, and the flower with him
    bram.hp = 20
    bram.take(v(bram.pos.x - 2, bram.pos.y, bram.pos.z), 1, { knock: 0.6 })
    battle.blast(v(bram.pos.x - 2.5, G + 1, bram.pos.z), { radius: 3.5, damage: 40, power: 1.2, rubble: 16, by: bram })
    await d.wait(0.5)
    const last = { ...bram.pos }
    bram.die()
    cam.shot(v(last.x + 3.4, last.y + 1.5, last.z + 2.6), v(last.x, last.y + 0.4, last.z), { cut: true, smooth: 1.2 })
    d.caption(null)
    await d.wait(1.6)
    const flower = d.spawn({ name: 'item', itemName: 'poppy', pos: v(last.x, last.y + 0.15, last.z), fly: true })
    d.debris(v(last.x, last.y + 1, last.z), { block: 'iron_block', count: 16, speed: 5 })
    d.lamp({ key: 'flower', entity: flower.id, up: 0.3, color: '#ff9aa0', power: 0.8 })
    say('He held it long enough for everyone behind him to run.')
    alex.unseen = true
    await d.wait(4.6)
  }

  // ---- V ----
  async function blackHour () {
    const m = p.mound
    const evoker = C.evoker(at(m.x - 3.5, m.z, m.y), { yaw: EAST })
    const ring = Array.from({ length: 9 }, (_, i) => battle.spawn('witherling', { team: 'dead', calm: true, pos: at(m.x + Math.cos((i + 0.5) / 9 * 6.283) * 4.4, m.z + Math.sin((i + 0.5) / 9 * 6.283) * 4.4, m.y), equipment: { mainhand: 'stone_sword' } }))
    for (const w of ring) w.lookAt(m)
    R.fires()
    glide([v(m.x + 11, m.y + 5, m.z + 6), v(m.x, m.y + 1, m.z)], [v(m.x + 6.4, m.y + 3.6, m.z + 3.8), v(m.x - 1.5, m.y + 1.4, m.z)], 7)
    d.lamp({ key: 'rite', pos: v(m.x, m.y + 2, m.z), color: '#6a4cff', power: 3 })
    d.fade(0)
    await d.wait(0.8)
    say('The wall was open. Morvane could have won with what he had. He wanted to be certain.')
    evoker.setFlags({ evoker_spell: true })
    for (let i = 0; i < 12; i++) {
      d.particle('evoker_spell', v(m.x - 3.5, m.y + 2, m.z))
      for (let k = 0; k < 4; k++) d.particle('soul_particle', v(m.x + d.rand(-3, 3), m.y + 0.4, m.z + d.rand(-3, 3)))
      await d.wait(0.45)
    }
    const wither = C.wither(v(m.x, m.y + 0.5, m.z), { yaw: EAST, metadata: { wither_invulnerable_ticks: 100 } })
    wither.lookAt(v(155, 30, 112))
    wither.go(v(m.x, m.y + 5, m.z), { speed: 1.3, reach: 0.5 })
    d.caption(null)
    cam.move({ pos: v(m.x + 8.5, m.y + 3.4, m.z + 4.4), target: v(m.x, m.y + 6, m.z) }, 5)
    for (let i = 100; i > 0; i -= 5) {
      wither.setMetadata({ wither_invulnerable_ticks: i })
      d.shake(0.05 + (100 - i) * 0.002, 0.4)
      if (i % 25 === 0) lightning()
      await d.wait(0.24)
    }
    wither.setMetadata({ wither_invulnerable_ticks: 0 })
    battle.blast(v(m.x, m.y + 6, m.z), { by: wither, radius: 9, damage: 0, power: 2.6, rubble: 60, block: 'soul_sand', color: '#a08cff', big: true })
    d.hour('black', 1.6)
    d.title('Wither', '', 2.2)
    await d.wait(2.6)
    // over the wall
    const archers = C.wallArchers(9, { stats: { hp: 40 } })
    const alex = C.alex(at(163, 128, G), { yaw: WEST, notice: 8 })
    const guards = Array.from({ length: 14 }, (_, i) => C.soldier(at(162 + (i % 4) * 1.8, 129 + Math.floor(i / 4) * 2.4, G), { yaw: WEST, stats: { hp: 40 } }).hold(undefined, 8))
    const host = C.host(26, { x: 140, z: 134.5, wide: 5, gap: 1.7, notice: 14, y: G })
    battle.march(host, [{ x: 158, z: 134.5 }], { spread: 3 }).then(() => host.forEach(h => h.loose(30)))
    evoker.go(at(140, 126, G))
    wither.go([v(128, 40, 118), v(144, 43, 112)], { speed: 9 })
    cam.rail(() => ({ pos: v(wither.pos.x - 11, wither.pos.y + 3.5, wither.pos.z + 5), target: v(wither.pos.x + 7, wither.pos.y - 1, wither.pos.z) }), { cut: true, smooth: 3 })
    say('Every light it passed went out.')
    await d.wait(3.6)
    await skulls(wither, [v(155, 33, 110), v(155, 41, 102), v(155, 33, 92), archers[2], v(155, 40, 122)], { gap: 0.55 })
    cam.shot(v(170, 35, 119), v(150, 42, 111.5), { cut: true, smooth: 2 })
    await skulls(wither, [v(158, 28, 118), guards[0], v(168, 26, 112), guards[5], v(170, 28, 100)], { gap: 0.5 })
    // the tower
    say('“Off the wall! Everyone to the keep!”', 'ALEX')
    for (const a of archers) if (a.alive) a.remove()
    const falling = [...guards, alex]
    alex.calm = true
    falling.forEach((g, i) => { g.calm = true; g.go([at(168, 113 + (i % 3) - 1, G), v(189, T, 111 + (i % 4)), v(194 + (i % 5), T, 108 + (i % 7))], { speed: 5.4, reach: 1.6, run: true }) })
    wither.go(v(172, 52, 112), { speed: 11 })
    glide([v(162, 38, 121), v(192, 46, 99)], [v(159.5, 38, 116), v(184, 38, 98)], 8)
    await d.wait(1.6)
    const tower = p.tower
    await skulls(wither, [v(tower.x - 2, 42, tower.z), v(tower.x - 2, 39, tower.z + 1), v(tower.x - 2, 45, tower.z)], { gap: 0.3 })
    await d.wait(0.9)
    const blocks = R.towerBlocks()
    d.topple(blocks, { pivot: v(tower.x - 3, 38, tower.z + 0.5), toward: { x: -1, z: 0 }, seconds: 3.4 })
    R.towerGone(blocks)
    battle.blast(v(tower.x - 2, 39, tower.z), { by: wither, radius: 5, damage: 0, power: 2, rubble: 50, block: 'stone_bricks', big: true })
    await d.wait(3.3)
    R.towerRubble()
    for (const x of [186, 180, 174, 168, 163]) {
      battle.blast(v(x, 27, 97), { by: wither, radius: 4, damage: 10, power: 1.5, rubble: 26, block: x % 2 ? 'cobblestone' : 'stone_bricks' })
      d.particle('dust_plume', v(x, 27, 97))
      await d.wait(0.09)
    }
    d.shake(1, 1.6)
    d.caption(null)
    R.fires(true)
    await d.wait(2.2)
    // the last on the stair
    alex.teleport(at(174, 112.5, G), EAST)
    alex.go(v(189.5, T, 112.5), { speed: 4.6 })
    for (const h of battle.living('dead')) if (h !== wither && h !== evoker) { h.calm = true; h.go(at(172 + d.rand(-3, 3), 112 + d.rand(-3, 3), G), { reach: 3 }) }
    cam.follow(alex, { distance: 7, height: 3.4, angle: 2.7, smooth: 3, cut: true })
    say('Forty went in to the keep. There was nowhere after that.')
    await d.wait(4.5)
    alex.lookAt(v(188, 25, 126))
    glide([v(184.6, 29.5, 133), v(187.5, 26, 126.5)], [v(184.3, 26.4, 131), v(187.8, 25, 126.5)], 5)
    say('Unless you counted the door that nobody opened.')
    await d.wait(5)
  }

  // ---- VI ----
  async function below () {
    const door = p.sealed
    R.fires(true)
    const alex = C.lantern(C.alex(v(184.6, G, 126.5), { calm: true, yaw: EAST, equipment: { mainhand: 'diamond_pickaxe', offhand: 'torch', chest: 'golden_chestplate', legs: 'iron_leggings', feet: 'golden_boots' } }), '#ffb868', 1.3)
    cam.shot(v(181.4, 25.8, 129.2), v(187, 24.8, 126), { cut: true })
    d.fade(0)
    await d.wait(1)
    say('“You wanted something dead to fear, Morvane.”', 'ALEX')
    for (let i = 0; i < 5; i++) {
      alex.swing()
      d.debris(v(187.4, G + 1.4, 126.5), { block: 'sculk', count: 5, speed: 4, spread: 0.6 })
      d.particle('sculk_soul_particle', v(187.2, G + 1 + d.rand(0, 2), 126 + d.rand(-1, 1)))
      await d.wait(0.42)
    }
    R.door()
    d.debris(v(188, G + 2, 126.5), { block: 'deepslate_bricks', count: 26, speed: 6 })
    d.flash(v(188, G + 2, 126.5), { color: '#46e0d8', power: 2.5, seconds: 1 })
    d.shake(0.3, 0.8)
    await d.wait(1.2)
    // down
    const down = door.tunnel
    const cave = p.cave
    const descent = alex.go([...down.slice(1, -1), v(cave.x + 1.5, cave.y, cave.z + 1.5)], { speed: 4.6, reach: 0.9 })
    say('It took the first kings nine days to seal it in. She had one pickaxe, and about a minute.')
    await d.wait(1.6)
    trail(alex)
    await Promise.race([descent, d.wait(16)])
    // the hall
    alex.lookAt(v(cave.x + 3, cave.y, cave.z))
    glide([v(cave.x + 7.5, cave.y + 4.4, cave.z + 0.6), v(cave.x, cave.y + 1, cave.z)], [v(cave.x + 5, cave.y + 2.4, cave.z - 0.4), v(cave.x, cave.y + 1.2, cave.z + 0.6)], 6)
    say('The dead make no sound. That was why it slept.')
    await d.wait(4)
    say('“WAKE UP!”', 'ALEX')
    alex.swing()
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 6; k++) battle.later(k * 3, () => d.particle('shriek_particle', v(cave.x + 3, cave.y + 0.6 + k * 0.3, cave.z)))
      d.flash(v(cave.x + 3, cave.y + 1.5, cave.z), { color: '#38f0e0', power: 3, seconds: 0.9 })
      d.shake(0.15 + i * 0.12, 0.9)
      await d.wait(0.95)
    }
    d.caption(null)
    alex.go(v(cave.x + 5.5, cave.y, cave.z + 2), { speed: 2, reach: 0.7, straight: true }).then(() => alex.lookAt(v(cave.x - 2, cave.y, cave.z - 1)))
    const warden = C.warden(v(cave.x - 2, cave.y, cave.z - 1), { calm: true, yaw: EAST })
    d.lamp({ key: 'heart', entity: warden.id, up: 1.7, color: '#2ad8d0', power: 1.2 })
    warden.send({ animation: { animation: 'animation.warden.emerge', controller: 'emerge' } })
    cam.shot(v(cave.x + 3, cave.y + 1.5, cave.z + 2.6), v(cave.x - 2, cave.y + 1.8, cave.z - 1), { cut: true, smooth: 1.5 })
    for (let i = 0; i < 12; i++) {
      d.particle('warden_dig', v(cave.x - 2, cave.y + 0.1, cave.z - 1))
      d.debris(v(cave.x - 2, cave.y + 0.3, cave.z - 1), { block: 'sculk', count: 4, speed: 4, spread: 1 })
      d.shake(0.12, 0.5)
      await d.wait(0.5)
    }
    await d.wait(0.6)
    d.title('Warden', '', 2.2)
    warden.lookAt(alex)
    warden.send({ animation: { animation: 'animation.warden.roar', controller: 'roar' } })
    await d.wait(1.1)
    d.shake(0.6, 2)
    d.flash(v(cave.x - 1, cave.y + 2, cave.z), { color: '#38f0e0', power: 4, seconds: 1.6 })
    await d.wait(1.9)
    // and up again, faster
    const up = [...down.slice(1, -1)].reverse()
    const escape = alex.go([...up, v(181, G, 126.5)], { speed: 7.2, reach: 0.9, run: true })
    say('She ran.')
    await d.wait(0.7)
    warden.go([...up, v(184, G, 126.5)], { speed: 6.6, reach: 1.2 })
    cam.follow(alex, { distance: 4.2, height: 1.9, angle: 2.85, smooth: 5, cut: true })
    await Promise.race([escape, d.wait(12)])
    await d.wait(0.3)
  }

  // ---- VII ----
  async function titans () {
    const Z = p.breach.z + 0.5
    R.fires(true)
    const alex = C.alex(at(174, 124, G), { calm: true, yaw: WEST })
    alex.unseen = true
    alex.go([at(170, 113, G), v(189.5, T, 112.5)], { speed: 6, run: true }).then(() => alex.lookAt(v(150, 26, 130)))
    const mob = [...C.host(16, { x: 176, z: 125, wide: 4, gap: 1.6, calm: true, y: G }), ...C.host(8, { x: 164, z: 132, wide: 4, gap: 1.6, calm: true, y: G })]
    for (const m of mob) m.lookAt(v(188, 25, 126))
    const warden = C.warden(v(191, G - 0.4, 126.5), { calm: true, yaw: WEST, stats: { damage: 60, every: 0.6 } })
    d.lamp({ key: 'heart', entity: warden.id, up: 1.7, color: '#2ad8d0', power: 1 })
    const wither = C.wither(v(136, 41, 116), { yaw: EAST })
    cam.shot(v(174.6, 28.4, 128.2), v(187, 25.4, 126.8), { cut: true, smooth: 1.5 })
    d.fade(0)
    storm(5)
    await d.wait(1.6)
    battle.blast(v(187, G + 2, 126.5), { by: warden, radius: 7, damage: 30, power: 2, rubble: 40, block: 'deepslate_bricks', color: '#46e0d8', big: true })
    warden.calm = false
    warden.go([at(180, 126.5, G), at(168, 131, G), at(159, Z, G)], { speed: 6, reach: 1.4 })
    for (const m of mob) if (m.alive) m.go([at(159, Z + d.rand(-2, 2), G), at(136, Z + d.rand(-8, 8), G), at(112, 118 + d.rand(-9, 9))], { speed: 4.6, reach: 2.5 })
    await d.wait(0.9)
    onto([warden], v(170, 26.8, 127.6), v(161.5, 29.5, 128.5), 6, { cut: false, up: 2 })
    say('It did not care who was right.')
    await d.wait(5)
    say('It hated noise. And the dead had brought drums.')
    await battle.until(() => warden.pos.x < 162, 7)
    // onto the field, to the other
    const host = C.host(34, { x: 134, z: 122, wide: 7, gap: 2, calm: true, y: G })
    for (const h of host) h.go(at(98 + d.rand(-6, 8), 112 + d.rand(-14, 14)), { speed: 4.4, reach: 3 })
    warden.go([at(150, Z, G), at(140, 126, G)], { speed: 6, reach: 1.4 })
    d.lamp({ key: 'crown', entity: wither.id, up: 2.6, color: '#a48cff', power: 1.2 })
    wither.go(v(127, 29, 116), { speed: 8 })
    wither.lookAt(warden)
    onto([warden, wither], v(147, 27.4, 141), v(144, 27.4, 137), 6)
    d.caption(null)
    await battle.until(() => warden.pos.x < 143, 6)
    warden.calm = true
    // blow for blow
    const both = [warden, wither]
    duel(warden, wither, { side: 1 })
    d.title('Titans', '', 2)
    await skulls(wither, [warden, warden, warden], { gap: 0.35, radius: 4 })
    warden.throwBy({ x: 0.9, y: 0.4, z: 0.3 })
    await d.wait(1)
    onto(both, v(145.5, 27, 131.5), v(144, 27, 130), 6)
    await boom(warden, wither)
    await d.wait(1.4)
    say('The hill shook. In the keep, nobody spoke.')
    duel(warden, wither, { side: 1, height: 5, turn: 0.09 })
    wither.go(v(126, 30, 126), { speed: 13 })
    await skulls(wither, [warden, v(138, 23, 122), warden, v(143, 23, 129), warden], { gap: 0.28, radius: 4.4 })
    await boom(warden, wither)
    await d.wait(0.7)
    // it dives; they meet
    wither.go(v(warden.pos.x - 2.6, G + 1.2, warden.pos.z), { speed: 20, reach: 1.2 })
    warden.lookAt(wither)
    await d.wait(0.7)
    cam.shot(v(warden.pos.x + 1, 24.4, warden.pos.z + 9), v(warden.pos.x - 1.5, 25.6, warden.pos.z), { cut: true, smooth: 1.5 })
    for (let i = 0; i < 4; i++) {
      warden.send({ animation: { animation: 'animation.warden.attack', controller: 'attack' } })
      await d.wait(0.22)
      d.particle('critical_hit_emitter', wither.chest)
      wither.take(warden, 20, { knock: i === 3 ? 22 : 3, lift: 0.2 })
      warden.take(wither, 10, { knock: 0.6 })
      battle.blast(v((warden.pos.x + wither.pos.x) / 2, G + 1.6, warden.pos.z), { radius: 3, damage: 0, power: 1, rubble: 14, block: 'dirt', color: i % 2 ? '#8f78ff' : '#46e0d8' })
      await d.wait(0.4)
    }
    // its armour comes up: half of it is gone
    wither.setFlags({ powered: true })
    wither.send({ health: 280, maxHealth: 600 })
    wither.go(v(126, 29.5, 117), { speed: 14 })
    say('Half of the Wither was gone. It drew its armour round what was left.')
    duel(warden, wither, { side: 1, height: 1.5 })
    await d.wait(3)
    // the last exchange
    const cry = boom(warden, wither)
    await d.wait(0.5)
    await skulls(wither, Array(7).fill(warden), { gap: 0.13, radius: 5 })
    await cry
    battle.blast(v(warden.pos.x, G + 1, warden.pos.z), { by: wither, radius: 8, damage: 0, power: 3, rubble: 70, block: 'dirt', color: '#c0b0ff', big: true })
    await d.wait(1.5)
    say('And then it was quiet enough. So it went back to sleep.')
    cam.shot(v(warden.pos.x + 5, 25, warden.pos.z + 5.5), v(warden.pos.x, 24.2, warden.pos.z), { cut: true, smooth: 1.2 })
    warden.lookAt(null)
    warden.send({ animation: { animation: 'animation.warden.dig', controller: 'dig' } })
    for (let i = 0; i < 9; i++) {
      d.particle('warden_dig', v(warden.pos.x, G, warden.pos.z))
      d.debris(v(warden.pos.x, G + 0.2, warden.pos.z), { block: 'dirt', count: 4, speed: 4, spread: 1 })
      await d.wait(0.5)
    }
    warden.remove()
    glide([v(150, 28, 130), v(124, 33, 114)], [v(148.5, 31, 132), v(120, 32, 113)], 5)
    say('The Wither was wounded. It was still a Wither. And Dawnhold had nothing left to wake.')
    await d.wait(5)
  }

  // ---- VIII ----
  async function riders () {
    const Z = p.breach.z + 0.5
    const alex = C.alex(at(160.5, Z, G), { yaw: WEST, stats: { hp: 200 } }).hold(undefined, 6)
    const guards = Array.from({ length: 15 }, (_, i) => C.soldier(at(161 + (i % 3) * 1.6, Z - 5 + Math.floor(i / 3) * 2.4, G), { yaw: WEST, stats: { hp: 55 } }).hold(undefined, 7))
    const host = C.host(48, { x: 146, z: 124, wide: 8, gap: 2, notice: 15, y: G })
    battle.march(host, [{ x: 156, z: Z }], { spread: 9, reach: 6 }).then(() => host.forEach(h => { if (h.alive) h.loose(26) }))
    const wither = C.wither(v(132, 38, 112), { yaw: EAST, flags: { powered: true } })
    wither.send({ health: 200, maxHealth: 600 })
    const evoker = C.evoker(at(p.mound.x, p.mound.z, p.mound.y), { yaw: EAST })
    R.fires()
    onto([alex, ...guards], v(170, 30, Z + 6), v(167, 29, Z + 7), 7, { up: 1 })
    d.fade(0)
    await d.wait(1.2)
    say('An hour before dawn, forty people stood in a gap made for twelve.')
    skulls(wither, [guards[3], v(162, 24, Z - 4), guards[9]], { gap: 1.5 })
    await d.wait(6)
    // the ridge
    const line = Array.from({ length: 19 }, (_, i) => {
      const row = i % 2
      const x = 100 + i * 1.75
      const z = p.ridge.z + 1 - row * 3.2
      return C.rider(at(x, z), { yaw: Math.PI, hero: i === 9 ? C.steve(at(x, z), { yaw: Math.PI, stats: { hp: 200 } }) : undefined })
    })
    const wolves = Array.from({ length: 9 }, (_, i) => battle.spawn('wolf', { team: 'dawn', calm: true, pos: at(103 + i * 3.2, p.ridge.z + 4), yaw: Math.PI, flags: { angry: true } }))
    const steve = line[9].rider
    for (const { rider } of line) rider.calm = true
    for (const { horse } of line) horse.calm = true
    glide([v(steve.pos.x + 12, steve.pos.y + 4, steve.pos.z + 9), v(steve.pos.x - 3, steve.pos.y + 1, steve.pos.z)], [v(steve.pos.x + 4, steve.pos.y + 1.6, steve.pos.z + 5.4), v(steve.pos.x - 0.5, steve.pos.y + 0.9, steve.pos.z)], 5)
    d.hour('first', 5)
    say('Then someone on the wall heard a horn.')
    await d.wait(3.6)
    say('“For Dawnhold!”', 'STEVE')
    steve.swing()
    for (const { horse } of line) if (d.random() < 0.4) { horse.setFlags({ rearing: true }); battle.later(18, () => horse.setFlags({ rearing: false })) }
    await d.wait(1.3)
    // downhill
    line.forEach(({ horse, rider }, i) => {
      rider.calm = horse.calm = false
      const off = (i - 9) * 1.5
      horse.go([at(121 + off * 0.9, 84 + (i % 3)), at(136 + off * 0.7, 104 + (i % 3), G), at(147 + off * 0.35, 128 + (i % 4), G), at(132 + off * 0.6, 140, G), at(114 + off * 0.6, 126, G), at(128 + off * 0.6, 108, G), at(146 + off * 0.3, 118, G), at(134 + off * 0.5, 136, G), at(116 + off * 0.5, 120, G)], { speed: 11 + (i % 3) * 0.4, reach: 3, straight: true }).then(() => { if (horse.alive) horse.loose(30) })
    })
    wolves.forEach((w, i) => w.go([at(128 + i * 1.4, 92), at(142, 110 + i * 1.5, G)], { speed: 11.4, reach: 3 }).then(() => w.loose(40)))
    for (const g of [...guards, alex]) { g.hold(undefined, 9) }
    const charge = line.map(l => l.horse)
    await d.wait(0.5)
    cam.rail(t => {
      const m = middle(charge) ?? v(130, 25, 110)
      return { pos: v(m.x + 15 - t * 0.8, m.y + 5, m.z + 13 - t * 1.4), target: v(m.x, m.y + 1, m.z) }
    }, { cut: true, smooth: 3.5 })
    d.caption(null)
    await d.wait(2.8)
    cam.follow(line[9].horse, { distance: 9, height: 3.6, angle: 0.35, smooth: 4, cut: true })
    await d.wait(3)
    for (const g of guards) g.loose(26)
    alex.hold(at(156, Z, G), 8)
    cam.orbit(v(144, 25, 120), { radius: 30, height: 17, speed: 0.16, angle: 1.1, smooth: 3, cut: true })
    say('A hundred and twenty met on that field, and the noise of it could be heard at sea.')
    // from the sky
    const fleet = [[84, 52, 60, 'white'], [92, 56, 50, 'red'], [100, 53, 40, 'light_blue']].map(([x, y, z, colour]) => C.ghast(v(x, y, z), { colour, archers: 4, yaw: EAST }))
    fleet.forEach(({ ghast }, i) => ghast.go([v(112 + i * 6, 46, 92 - i * 6), v(118 + i * 9, 41 + i, 104 - i * 5)], { speed: 13, reach: 2 }).then(() => ghast.lookAt(wither)))
    await d.wait(5)
    onto(fleet.map(f => f.ghast), v(116, 40, 112), v(120, 43, 116), 6, { up: 2 })
    say('And the sky answered.')
    await d.wait(4.6)
    // everything at the Wither
    wither.go(v(130, 37, 118), { speed: 9 })
    onto([wither], v(118, 47, 90), v(122, 44, 95), 7, { up: 2 })
    skulls(wither, [fleet[0].ghast, fleet[1].ghast, v(140, 23, 124), fleet[2].ghast], { gap: 0.8, damage: 2 })
    for (let i = 0; i < 4; i++) {
      for (const { crew } of fleet) for (const a of crew) { a.face(wither.pos); a.shootAt(wither) }
      await d.wait(0.85)
    }
    d.caption(null)
    // (up on what is left of the wall)
    alex.calm = true
    alex.teleport(v(155.2, TOP, 143.4), WEST)
    alex.equip({ mainhand: 'bow' })
    alex.lookAt(wither)
    alex.pose(true)
    wither.go(v(140, 34, 126), { speed: 9 })
    cam.shot(v(158.6, 34.3, 144.6), v(150, 34, 137.5), { cut: true, smooth: 1.5 })
    say('“That one is mine.”', 'ALEX')
    await d.wait(2)
    let hit
    const struck = new Promise(resolve => { hit = resolve })
    battle.missile({ by: alex, from: alex.chest, to: wither.chest, speed: 40, gravity: 0, fire: true, damage: 1, onHit: () => hit() })
    alex.pose(false)
    onto([wither], v(150, 30, 136), v(149, 29.5, 135), 5)
    await Promise.race([struck, d.wait(1.6)])
    d.caption(null)
    // it breaks
    for (let i = 0; i < 5; i++) {
      const c = wither.chest
      battle.blast(v(c.x + d.rand(-1.5, 1.5), c.y + d.rand(-1, 1), c.z + d.rand(-1.5, 1.5)), { radius: 1, damage: 0, power: 1 + i * 0.4, rubble: 8, block: 'coal_block', color: '#c8b8ff' })
      wither.event('hurt_animation')
      await d.wait(0.35)
    }
    wither.setFlags({ powered: false })
    const end = { ...wither.pos }
    wither.lives = false
    wither.fall()
    battle.blast(v(end.x, end.y + 1, end.z), { by: alex, radius: 12, damage: 30, power: 3.4, rubble: 80, block: 'soul_sand', color: '#ffffff', big: true })
    d.hour('first', 0)
    for (const h of battle.living('dead')) if (h !== evoker) { h.calm = true; h.go(at(96 + d.rand(-8, 8), 112 + d.rand(-14, 14)), { speed: 4.6, reach: 3 }) }
    await d.wait(1.4)
    // the star
    const star = d.spawn({ name: 'item', itemName: 'nether_star', pos: v(end.x, end.y, end.z), fly: true })
    d.lamp({ key: 'star', entity: star.id, up: 0.3, color: '#dff4ff', power: 3 })
    const y = W.stand(end.x, end.z) + 0.6
    star.walk([v(end.x, y, end.z)], { speed: 3.4 })
    onto([star], v(end.x + 6, y + 2.4, end.z + 6), v(end.x + 3.4, y + 1.2, end.z + 3.4), 5, { up: 0.3 })
    say('What a Wither leaves behind is a star.')
    await d.wait(4.8)
    // Morvane
    const mount = line[9].horse
    if (mount.alive) {
      mount.teleport(at(124, 119, G), WEST)
      steve.calm = true
      evoker.lookAt(steve)
      mount.go([at(p.mound.x + 1.6, p.mound.z + 0.6, p.mound.y), at(96, 122)], { speed: 11, straight: true, reach: 1.4 })
      cam.shot(v(p.mound.x + 5, p.mound.y + 1.7, p.mound.z + 6), v(p.mound.x, p.mound.y + 1.2, p.mound.z), { cut: true, smooth: 1.5 })
      await battle.until(() => mount.pos.x < p.mound.x + 3.4, 4)
      steve.swing()
    } else await d.wait(1)
    d.particle('critical_hit_emitter', evoker.chest)
    d.flash(evoker.chest, { color: '#5fd8ff', power: 3, seconds: 1 })
    evoker.lives = false
    evoker.take(v(evoker.pos.x + 2, evoker.pos.y, evoker.pos.z), 100, { knock: 0.9, lift: 0.5 })
    for (let i = 0; i < 6; i++) battle.later(i * 3, () => d.particle('soul_particle', v(evoker.pos.x, evoker.pos.y + 1 + i * 0.3, evoker.pos.z)))
    say('And he had wanted so badly to be certain.')
    await d.wait(3.6)
  }

  // ---- IX ----
  async function sunrise () {
    const star = p.beacon
    const top = p.roof.y
    const alex = C.alex(v(202, top, 112.5), { calm: true, yaw: EAST, equipment: { mainhand: 'nether_star', chest: 'golden_chestplate', legs: 'iron_leggings', feet: 'golden_boots' } })
    C.lantern(alex, '#dff4ff', 1.1)
    const left = C.host(34, { x: 128, z: 118, wide: 8, gap: 2.6, calm: true, dark: true })
    for (const l of left) l.go(at(l.pos.x - 24, l.pos.z + d.rand(-6, 6)), { speed: 1.6, reach: 3 })
    const watch = Array.from({ length: 9 }, (_, i) => C.soldier(v(190 + (i % 3) * 1.5, T, 107 + i * 1.2), { yaw: EAST, calm: true }))
    glide([v(191.5, 62, 113.5), v(204, 58.8, 112.2)], [v(199.4, 59.8, 114.6), v(206, 59.4, 112.2)], 6)
    d.fade(0)
    await d.wait(1)
    say('She climbed the stair with the thing in her hand, and it was warm.')
    await alex.go(v(203.4, top, 112.5), { speed: 1.6, reach: 0.4, straight: true })
    await d.wait(1.5)
    alex.swing()
    await d.wait(0.25)
    // the light again
    R.beaconLit()
    alex.equip({ mainhand: null })
    d.lamp({ key: 'l' + alex.id, off: true })
    d.beam(star, true, 1.6)
    d.flash(v(star.x, star.y + 2, star.z), { color: '#dff8ff', power: 7, seconds: 2, reach: 60 })
    d.shake(0.35, 1.4)
    d.particle('totem_particle', v(star.x + 0.5, star.y + 1.2, star.z + 0.5))
    d.hour('sunrise', 9)
    await d.wait(1.2)
    for (const w of watch) w.swing()
    glide([v(182, 68, 130), v(206, 62, 112)], [v(140, 56, 128), v(200, 48, 112)], 8)
    say('And the light of Dawnhold came back. Behind it, over the sea, so did the sun.')
    await d.wait(7)
    // it crosses the field
    onto(left, v(120, 30, 127), v(113, 31, 125), 9, { up: 1 })
    const order = left.filter(l => l.alive).sort((a, b) => b.pos.x - a.pos.x)
    order.forEach((l, i) => battle.later(10 + i * 4, async () => {
      if (!l.alive) return
      d.lamp({ key: 'b' + l.id, entity: l.id, up: 0.9, color: '#ff9030', power: 1.6, kind: i % 5 ? 'glow' : undefined })
      for (let k = 0; k < 5; k++) { d.particle('mobflame_emitter', v(l.pos.x, l.pos.y + 0.7, l.pos.z)); if (k % 2) l.event('hurt_animation'); await d.wait(0.35) }
      l.die()
    }))
    await d.wait(1)
    say('It crossed the field at walking pace. Nothing dead was left behind it.')
    await d.wait(8.2)
    // Bram
    d.caption(null)
    const [bx, bz] = [166, 112]
    const { pieces, air } = R.ironBody(bx, G, bz)
    const folk = [C.villager(at(168.4, 110.6, G), 8), C.villager(at(168.6, 113.8, G), 3), C.villager(at(165.6, 109.6, G), 5), C.villager(at(170, 112.4, G), 9)]
    const child = C.child(at(161.4, 113.6, G))
    const crowd = Array.from({ length: 7 }, (_, i) => C.soldier(at(171.4 + (i % 3) * 1.4, 110 + (i % 4) * 1.3, G), { calm: true, yaw: WEST, equipment: { mainhand: 'iron_sword', head: i % 2 ? 'iron_helmet' : null } }))
    for (const f of [...folk, child, ...crowd]) f.lookAt(v(bx + 0.5, G + 1, bz + 0.5))
    glide([v(159.6, 26.8, 117.2), v(167, 24.4, 112)], [v(161.4, 25.4, 115.6), v(166.8, 24.6, 112.2)], 9)
    say('There was one more thing to mend.')
    for (const [i, [x, y, z, id]] of pieces.entries()) {
      folk[i % 3].swing()
      d.set({ x, y, z }, id)
      d.particle('villager_happy', v(x + 0.5, y + 0.6, z + 0.5))
      await d.wait(0.85)
    }
    await d.wait(0.5)
    for (const [x, y, z] of pieces) d.set({ x, y, z }, air)
    d.debris(v(bx + 0.5, G + 1, bz + 0.5), { block: 'iron_block', count: 8, speed: 3 })
    d.particle('mob_block_spawn_emitter', v(bx + 0.5, G + 1, bz + 0.5))
    d.flash(v(bx + 0.5, G + 2, bz + 0.5), { color: '#fff0c8', power: 2.5, seconds: 1 })
    const bram = C.bram(v(bx + 0.5, G, bz + 0.5), { calm: true, yaw: 2 })
    bram.lookAt(child)
    child.lookAt(bram)
    await d.wait(1.4)
    say('They told the child he might not remember.')
    child.go(v(164.9, G, 113.3), { speed: 2, reach: 0.4, straight: true }).then(() => child.lookAt(bram))
    cam.move({ pos: v(162.4, 24.7, 115), target: v(166, 24.7, 112.8) }, 4)
    await d.wait(3)
    bram.event('iron_golem_offer_flower')
    await d.wait(1.8)
    for (let i = 0; i < 4; i++) battle.later(i * 9, () => d.particle('heart_particle', v(165.4 + d.rand(-0.6, 0.6), G + 1.6 + d.rand(0, 0.8), 113)))
    child.equip({ mainhand: 'poppy' })
    d.caption(null)
    await d.wait(3)
    // and away, over all of it
    for (const { ghast } of [C.ghast(v(180, 54, 80), { colour: 'white' }), C.ghast(v(226, 58, 90), { colour: 'red' })]) ghast.wander({ center: { x: 200, z: 112 }, radius: 40, speed: 5, rest: [0, 0.2], heights: [56, 66] })
    C.townsfolk()
    R.gate(false)
    for (let i = 0; i < 6; i++) battle.spawn('allay', { name: ['parrot'], pos: at(180, 160, 40 + i), metadata: { variant: i % 5 } }).wander({ center: { x: 180, z: 150 }, radius: 30, speed: 6, rest: [0, 0.4], heights: [36, 52] })
    d.hour('morning', 12)
    const start = v(166, 31, 113)
    cam.rail(t => {
      // (up out of the town first, then away over the wall and the field, the sun behind it all)
      const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k) }
      const e = ease((t - 2.5) / 18)
      const a = 1.75 + e * 1.1
      const r = 9 + e * 116
      return { pos: v(start.x + Math.cos(a) * r, start.y - 4 + ease(t / 7) * 38, start.z + Math.sin(a) * r), target: v(166 + e * 30, 25 + e * 18, 113 - e) }
    }, { smooth: 2.5, cut: true })
    await d.wait(5)
    say('Dawnhold still stands. The star still burns. And there is always a flower at the gate.')
    await d.wait(8)
    d.caption(null)
    d.title('The Long Night of Dawnhold', 'The end', 7)
    await d.wait(9)
    d.fade(1, 2)
    await d.wait(2.2)
  }

  const parts = [
    { title: 'The golden hour', play: goldenHour, hour: 'golden', lit: true },
    { title: 'The light goes out', play: lightGoesOut, hour: 'sunset', lit: true },
    { title: 'The first wave', play: firstWave, hour: 'night' },
    { title: 'The breach', play: breach, hour: 'night' },
    { title: 'The black hour', play: blackHour, hour: 'night' },
    { title: 'What sleeps below', play: below, hour: 'black' },
    { title: 'Titans', play: titans, hour: 'black' },
    { title: 'Riders at first light', play: riders, hour: 'night' },
    { title: 'Sunrise', play: sunrise, hour: 'first' }
  ]
  // each chapter's: out of the dark, its hour, the castle as the ones before left it, its number and name
  const begin = async i => {
    const part = parts[i]
    d.fade(1, 0)
    d.caption(null)
    battle.clear()
    d.air(part.hour)
    if (part.lit) d.beam(p.beacon, true, 0)
    else R.beaconOut()
    R.gate(i >= 2)
    if (i >= 4) R.breach()
    if (i >= 5) { R.towerGone(); R.towerRubble() }
    if (i >= 6) R.door()
    if (i === 0) return d.wait(0.5)
    d.title(part.title, 'Chapter ' + ROMAN[i], 2.4)
    await d.wait(2.6)
  }
  // (each fades out as it ends)
  const played = parts.map(part => ({
    title: part.title,
    play: async () => {
      await part.play()
      d.fade(1, 0.7)
      await d.wait(0.9)
    }
  }))
  return d.parts(played, begin)
}

module.exports = { story }
