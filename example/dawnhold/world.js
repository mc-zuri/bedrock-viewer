// Dawnhold's world: an island in the sea. In the west a dark forest, a ruined temple in it; a gorge the river runs
// down from a waterfall, a bridge over it; the battlefield, wheat and a burnt farm on it; the outer wall from the
// mountains to a crag, its gate in the middle; behind it the town, a ramp up to the citadel's terrace, and the keep with
// the beacon on its roof. South of the town a cherry valley runs down to a harbour. Under the keep, behind a sealed
// door in the terrace's cliff, the deep dark. Built of a version's own blocks (each by its name in that version, or
// the nearest it has).
const { palette, hash, noise, fbm, smoothstep, STAIR } = require('../showcase/world')
const { tools } = require('../showcase/dimensions')

const SIZE = { x: 256, z: 224 }
const SEA = 12 // the water's surface
const GROUND = 22 // the top block of the field and the town
const TERRACE = 33 // of the citadel's terrace
const WALL = { x0: 154, x1: 157, z0: 70, z1: 152, top: 31 } // top: the block walked on
const GATE = { z0: 109, z1: 115 }
const ROAD = 112
const KEEP = { x0: 198, z0: 104, x1: 214, z1: 120, roof: 56 }
const BREACH = { x: 154, z: 134 }
const TOWER = { x: 195, z: 97, r: 3, top: 62 } // the tall tower at the terrace's north-west
const RIDGE = { x: 116, z: 62 }
const CAMP = { x: 42, z: 112 }
const MOUND = { x: 108, z: 122 }
const CAVE = { x: 207, z: 113, rx: 13, rz: 12, floor: 4, height: 11 }
const TUNNEL = [[188, 22, 126], [200, 16, 127], [214, 9, 126], [219, 4, 118], [212, 4, 114]]
const PEAKS = [[94, 32, 60, 26], [128, 34, 80, 34], [172, 38, 96, 38], [216, 54, 72, 30], [146, 52, 50, 22]]
const RIVER = [[86, 44], [82, 58], [79, 76], [80, 96], [78, 112], [81, 130], [76, 150], [80, 174], [78, 206]]

const lerp = (a, b, t) => a + (b - a) * t
const clamp01 = v => Math.max(0, Math.min(1, v))

// the distance from a line of points, and how far along it (0 to 1) the nearest point is
function alongLine (points, x, z, ix = 0, iz = 1) {
  let best = Infinity
  let at = 0
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az, bx, bz] = [points[i][ix], points[i][iz], points[i + 1][ix], points[i + 1][iz]]
    const t = clamp01(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2))
    const d = Math.hypot(x - ax - t * (bx - ax), z - az - t * (bz - az))
    if (d < best) { best = d; at = i + t }
  }
  return { d: best, at }
}

// The lay of the land: the height of each column's ground, and what kind of land it is
function lay () {
  const top = new Int16Array(SIZE.x * SIZE.z)
  const kind = new Array(SIZE.x * SIZE.z)
  // a disc of ground levelled: whole within r0, none beyond r1
  const flat = (h, d, r0, r1, to) => lerp(h, to, smoothstep(r1, r0, d))
  const box = (x, z, x0, z0, x1, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
  for (let x = 0; x < SIZE.x; x++) {
    for (let z = 0; z < SIZE.z; z++) {
      const wx = x + (noise(x, z, 22, 5) - 0.5) * 16
      const wz = z + (noise(x, z, 22, 6) - 0.5) * 16
      let k = wx < 72 ? 'forest' : (wx > 160 && wz > 146) || (wx > 176 && wz > 138) ? 'cherry' : 'plain'
      let h = GROUND + (fbm(x, z, 40) - 0.5) * (k === 'forest' ? 7 : 4)
      if (k === 'cherry') h = lerp(20, 14, clamp01((z - 146) / 50)) + (fbm(x, z, 44) - 0.5) * 7
      // the mountains: ridged peaks
      let peak = 0
      for (const [px, pz, ph, pr] of PEAKS) {
        const t = Math.max(0, 1 - Math.hypot(wx - px, (wz - pz) * 1.1) / (pr * 1.35))
        const ridged = 1 - Math.abs(noise(x, z, 13, px) - 0.5) * 2
        peak = Math.max(peak, (ph - 18) * t ** 1.25 * (0.72 + 0.4 * ridged))
      }
      h += peak
      // the ridge the riders come over, falling to the field; the crag the wall ends on
      h += 15 * Math.exp(-(((x - RIDGE.x) / 17) ** 2) - (((z - RIDGE.z) / 11) ** 2))
      const crag = Math.max(0, 1 - Math.hypot(wx - 158, (wz - 160) * 1.05) / 17)
      h += 26 * crag ** 0.8 * (0.8 + 0.4 * noise(x, z, 6, 71))
      // the coast: the island's edge, wandering
      const edge = Math.min(x, z, SIZE.x - 1 - x, SIZE.z - 1 - z) + (noise(x, z, 19, 8) - 0.5) * 16 - 16
      const cliff = (k === 'cherry' || z > 180) ? 16 : 6
      h = edge < 0 ? Math.max(5, SEA - 1 + edge * 0.7) : lerp(SEA, h, smoothstep(0, cliff, edge))
      // the gorge, deep and steep, and its river
      const river = alongLine(RIVER, x, z)
      const width = 5 + noise(x, z, 9, 9) * 2.5
      if (river.d < width + 5) h = Math.min(h, river.d < width ? SEA - 3 + river.d * 0.35 : lerp(SEA, h, smoothstep(width, width + 5, river.d)))
      // what is built on: the wall's foot, the town, the terrace (a cliff to the west and the south), the camp
      if (edge > 0) {
        h = flat(h, box(x, z, 146, 76, 182, 142), 0, 9, GROUND)
        h = flat(h, box(x, z, 66, 107, 98, 117), 0, 8, GROUND) + 0
        h = flat(h, Math.hypot(x - CAMP.x, z - CAMP.z), 11, 18, GROUND)
        h = flat(h, box(x, z, 164, 150, 178, 158), 0, 8, 20)
        h = flat(h, box(x, z, 192, 190, 206, 194), 0, 6, 14)
      }
      if (box(x, z, 188, 90, 226, 134) === 0) h = TERRACE
      else h = Math.max(h, x > 188 ? flat(h, box(x, z, 188, 90, 226, 134), 1, 7, TERRACE) : h)
      if (river.d < width && z > 60) h = Math.min(h, SEA - 3 + river.d * 0.35)
      const t = Math.max(3, Math.round(h))
      if (peak > 6 || crag > 0.12) k = 'mountain'
      top[x * SIZE.z + z] = t
      kind[x * SIZE.z + z] = k
    }
  }
  return { top, kind }
}

function build (world) {
  const f = (...c) => world.first(...c.filter(Boolean))
  const bricks = f('stone_bricks', ['stonebrick', { stone_brick_type: 'default' }])
  const { top, kind } = lay()
  const inside = (x, z) => x >= 0 && z >= 0 && x < SIZE.x && z < SIZE.z
  const topAt = (x, z) => inside(x, z) ? top[x * SIZE.z + z] : 4
  const kindAt = (x, z) => inside(x, z) ? kind[x * SIZE.z + z] : 'plain'
  const biome = (...names) => names.map(n => world.mcData.biomesByName?.[n]?.id).find(id => id !== undefined) ?? world.plains
  const biomes = { forest: biome('roofed_forest'), cherry: biome('cherry_grove', 'birch_forest'), plain: biome('plains'), mountain: biome('extreme_hills') }
  world.biomeAt = (x, z) => biomes[kindAt(x, z)]
  world.biomeTop = 100
  const base = palette(world)
  const { put, fill, idAt, isAir, link, join } = tools(world)
  const P = {
    ...base,
    stoneBricks: bricks,
    crackedBricks: f('cracked_stone_bricks', ['stonebrick', { stone_brick_type: 'cracked' }]),
    brickStairs: 'stone_brick_stairs',
    deepslate: f('deepslate', 'blackstone'),
    deepBricks: f('deepslate_bricks', 'polished_blackstone_bricks'),
    deepTiles: f('deepslate_tiles', 'polished_blackstone_bricks'),
    sculk: f('sculk', 'warped_wart_block'),
    shrieker: f('sculk_shrieker'),
    catalyst: f('sculk_catalyst', 'warped_wart_block'),
    sensor: f('sculk_sensor'),
    warpedPlanks: f('warped_planks'),
    beacon: f('beacon'),
    ironBlock: f('iron_block'),
    blackstone: f('blackstone'),
    blackBricks: f('polished_blackstone_bricks'),
    soulLantern: f(['soul_lantern', { hanging: 0 }]),
    hangingLantern: f(['lantern', { hanging: 1 }]),
    soulSand: f('soul_sand'),
    soulFire: f('soul_campfire', ['soul_fire', { age: 0 }]),
    amethyst: f('amethyst_block', 'purpur_block'),
    calcite: f('calcite', 'quartz_block'),
    moss: f('moss_block', 'grass_block', 'grass'),
    cherryPlanks: f('cherry_planks', ['planks', { wood_type: 'birch' }], 'birch_planks'),
    glowstone: f('glowstone'),
    charred: f('coal_block'),
    deepOre: f('deepslate_diamond_ore', 'diamond_ore')
  }
  const stairs = (name, side, down = 0) => P.stairs(name, STAIR[side], down)
  // stones of a mix, chosen by place
  const mix = (...ids) => (x, y, z) => ids[Math.floor(hash(x * 31 + y * 17, z * 13 + y * 7, 77) * ids.length)]
  const masonry = mix(bricks, bricks, bricks, bricks, bricks, P.andesite, P.crackedBricks, P.mossyBricks, P.stone)
  const footing = mix(P.cobble, P.stone, P.andesite, P.mossy, bricks)
  const cave = mix(P.deepslate, P.deepslate, P.deepslate, P.deepBricks, P.sculk)
  const fillWith = (x0, y0, z0, x1, y1, z1, pick) => {
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) put(x, y, z, pick(x, y, z))
  }
  const fence = (x, y, z, id = P.oakFence) => link(x, y, z, id)
  const lights = []
  const light = (x, y, z, color = '#ffa54a', power = 1, kind) => lights.push({ x: x + 0.5, y: y + 0.5, z: z + 0.5, color, power, kind })
  // a window lit from within, seen from outside: a glow just out of its pane (it lights nothing itself)
  const glow = (x, y, z, dx, dz) => light(x + dx * 0.7, y, z + dz * 0.7, '#ffa040', 1.3, 'glow')
  const lantern = (x, y, z, id = P.lantern, color, power) => { put(x, y, z, id); light(x, y, z, color, power) }
  const post = (x, y, z, height = 2) => { for (let k = 0; k < height; k++) fence(x, y + k, z); lantern(x, y + height, z) }
  const reserved = new Uint8Array(SIZE.x * SIZE.z)
  const reserve = (x0, z0, x1, z1) => { for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (inside(x, z)) reserved[x * SIZE.z + z] = 1 }
  const places = {}

  ground()
  road()
  bridge()
  outerWall()
  town()
  terrace()
  keep()
  slenderTower()
  caves()
  field()
  camp()
  harbour()
  waterfall()
  plants()
  join()

  function ground () {
    for (let x = 0; x < SIZE.x; x++) {
      for (let z = 0; z < SIZE.z; z++) {
        const t = topAt(x, z)
        const k = kindAt(x, z)
        const steep = Math.max(...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => Math.abs(topAt(x + dx, z + dz) - t)))
        const r = hash(x, z, 3)
        let surface = k === 'forest' && r < 0.25 ? P.podzol : P.grass
        let soil = P.dirt
        const snowline = 52 + noise(x, z, 8, 12) * 9
        if (t <= SEA + 1) { surface = soil = t < SEA - 3 && r < 0.4 ? P.gravel : P.sand } else if (k === 'mountain' && t > snowline && steep < 5) { surface = P.snow; soil = P.stone } else if (steep >= 3 || (k === 'mountain' && (t > 38 || (steep >= 2 && t > 25)))) {
          surface = soil = [P.stone, P.stone, P.andesite, P.stone, P.gravel][Math.floor(noise(x, z, 4, 15) * 5)]
        }
        for (let y = 0; y <= t; y++) {
          // (a cliff's face: bands of stone and andesite)
          put(x, y, z, y === t ? surface : y > t - 3 && steep < 4 ? soil : noise(x + z, y * 3, 9, 16) > 0.62 ? P.andesite : P.stone)
        }
        for (let y = t + 1; y <= SEA; y++) put(x, y, z, P.water)
      }
    }
  }

  // the road: from the camp over the bridge and the field to the gate, through the town to the ramp; south to the valley
  function road () {
    const lay = (x, z) => {
      const t = topAt(x, z)
      if (t <= SEA) return
      const r = hash(x, z, 21)
      put(x, t, z, r < 0.82 ? P.path : r < 0.9 ? P.gravel : P.coarse)
      put(x, t + 1, z, P.air)
      reserve(x, z, x, z)
    }
    for (let x = CAMP.x + 8; x < 154; x++) {
      const c = ROAD + Math.round(Math.sin(x / 9) * 2 * smoothstep(0, 14, Math.min(Math.abs(x - 78) - 12, 150 - x)))
      for (let z = c - 2; z <= c + 2; z++) if (Math.abs(z - c) < 2 || hash(x, z, 22) < 0.5) lay(x, z)
    }
    for (let x = 154; x <= 176; x++) for (let z = 109; z <= 115; z++) { put(x, GROUND, z, hash(x, z, 23) < 0.25 ? P.andesite : hash(x, z, 24) < 0.3 ? P.cobble : bricks); reserve(x, z, x, z) }
    for (let z = 116; z <= 192; z++) {
      const c = Math.round(lerp(170, 199, smoothstep(140, 188, z)))
      for (let x = c - 1; x <= c + 1; x++) lay(x, z)
    }
  }

  function bridge () {
    const y = GROUND
    for (let x = 66; x <= 92; x++) {
      const over = topAt(x, ROAD) < GROUND - 1
      for (let z = ROAD - 3; z <= ROAD + 3; z++) {
        put(x, y, z, Math.abs(z - ROAD) === 3 ? masonry(x, y, z) : mix(bricks, P.cobble, P.andesite)(x, y, z))
        for (let k = 1; k <= 4; k++) put(x, y + k, z, P.air)
        if (Math.abs(z - ROAD) === 3) { put(x, y + 1, z, bricks); if (x % 6 === 0) lantern(x, y + 2, z) }
        // arches between piers
        const d = Math.min(Math.abs(x - 73), Math.abs(x - 84), Math.abs(x - 64), Math.abs(x - 93))
        if (over) for (let k = 1; k <= (d <= 1 ? 16 : d === 2 ? 4 : d === 3 ? 2 : 1); k++) if (y - k >= topAt(x, z)) put(x, y - k, z, footing(x, y - k, z))
      }
    }
    reserve(62, ROAD - 4, 96, ROAD + 4)
    places.bridge = { x: 78.5, y: y + 1, z: ROAD + 0.5 }
  }

  // a spire: a cone of teal warped wood over a round tower, a finial on it
  function spire (cx, y, cz, r) {
    const steps = Math.round(r * 2.4)
    for (let k = 0; k <= steps; k++) {
      const rr = r * (1 - k / steps) + 0.3
      for (let x = -r - 1; x <= r + 1; x++) for (let z = -r - 1; z <= r + 1; z++) if (Math.hypot(x, z) <= rr) put(cx + x, y + k, cz + z, P.warpedPlanks)
    }
    fence(cx, y + steps + 1, cz, P.darkFence)
    fence(cx, y + steps + 2, cz, P.darkFence)
    for (let k = 1; k <= 3; k++) put(cx + k, y + steps + 2, cz, P.wool('blue'))
    put(cx + 1, y + steps + 1, cz, P.wool('blue'))
  }

  // a round tower from its foot to top, hollow, arrow slits lit from within, a wider crown with crenels
  function roundTower (cx, cz, r, y0, y1, { roof = true } = {}) {
    for (let y = y0; y <= y1; y++) {
      for (let x = -r - 1; x <= r + 1; x++) {
        for (let z = -r - 1; z <= r + 1; z++) {
          const d = Math.hypot(x, z)
          const crown = y >= y1 - 2
          const out = r + (crown ? 1.4 : 0.4)
          if (d > out) continue
          if (d <= out - 1.3 && y !== y0 && y !== y1 - 2) { put(cx + x, y, cz + z, P.air); continue }
          if (y === y1 && (x + z) % 2 !== 0) continue
          const slit = !crown && y % 7 >= 5 && (x === 0 || z === 0)
          put(cx + x, y, cz + z, slit ? P.pane : masonry(cx + x, y, cz + z))
          if (slit && y % 7 === 6 && Math.hypot(x, z) >= r && y > topAt(cx + x + Math.sign(x), cz + z + Math.sign(z))) glow(cx + x, y, cz + z, Math.sign(x), Math.sign(z))
        }
      }
    }
    if (roof) {
      for (const [x, z] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { fence(cx + x, y1 + 1, cz + z, P.darkFence); fence(cx + x, y1 + 2, cz + z, P.darkFence) }
      put(cx, y1 - 1, cz, bricks)
      lantern(cx, y1, cz)
      spire(cx, y1 + 3, cz, r + 1)
    }
    for (let y = y0 + 5; y < y1 - 3; y += 7) light(cx, y, cz, '#ffb45e', 0.7, 'inner')
    reserve(cx - r - 2, cz - r - 2, cx + r + 2, cz + r + 2)
  }

  // a cloth down a wall's face: blue with a white stripe and a pale star
  function cloth (x, y, z, axis, length = 8) {
    for (let w = -1; w <= 1; w++) {
      for (let k = 0; k < length - (w ? 1 : 0); k++) {
        const id = w === 0 && k === 2 ? P.wool('yellow') : w === 0 && k > 3 ? P.wool('white') : P.wool('blue')
        put(x + (axis === 'x' ? w : 0), y - k, z + (axis === 'z' ? w : 0), id)
      }
    }
  }

  function outerWall () {
    const { x0, x1, z0, z1, top: walk } = WALL
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        for (let y = Math.min(topAt(x, z), GROUND) - 2; y <= walk; y++) put(x, y, z, y <= GROUND + 1 ? footing(x, y, z) : y === walk ? (hash(x, z, 31) < 0.7 ? bricks : P.andesite) : masonry(x, y, z))
        for (let y = walk + 1; y <= walk + 4; y++) if (topAt(x, z) < y) put(x, y, z, P.air)
      }
      // the parapet, out over the face on corbels; crenels; buttresses
      put(x0 - 1, walk, z, z % 2 ? bricks : stairs(P.brickStairs, 'east', 1))
      put(x0 - 1, walk + 1, z, masonry(x0, walk, z))
      put(x0 - 1, walk + 2, z, z % 3 === 2 ? P.air : bricks)
      if (z % 8 === 0) for (let y = GROUND - 1; y <= walk - 3; y++) put(x0 - 1, y, z, footing(x0 - 1, y, z))
      if (z % 8 === 4 && Math.abs(z - ROAD) > 6) { fence(x1, walk + 1, z); lantern(x1, walk + 2, z) }
    }
    // the gate: a passage under the wall between two towers, a portcullis raised in it
    const { z0: a, z1: b } = GATE
    for (let x = x0 - 2; x <= x1 + 1; x++) {
      for (let z = a; z <= b; z++) {
        const high = GROUND + (z === a || z === b ? 5 : 6)
        for (let y = GROUND + 1; y <= high; y++) put(x, y, z, P.air)
        put(x, GROUND, z, P.stoneBricks)
      }
      for (let y = GROUND + 1; y <= walk + 3; y++) for (const z of [a - 1, b + 1]) put(x, y, z, bricks)
      for (let z = a; z <= b; z++) for (let y = GROUND + 7; y <= walk; y++) put(x, y, z, masonry(x, y, z))
      for (let z = a; z <= b; z++) if (x === x0 - 2 || x === x1 + 1) { put(x, walk + 1, z, bricks); if (z % 2) put(x, walk + 2, z, bricks) }
    }
    for (let z = a + 1; z < b; z++) link(x0 - 1, GROUND + 6, z, P.ironBars)
    cloth(x0 - 3, walk + 1, ROAD, 'z', 5)
    for (const z of [102, 122]) { roundTower(155, z, 4, GROUND - 1, 41); cloth(150, 38, z, 'z', 9) }
    lantern(151, GROUND + 4, a - 1); lantern(151, GROUND + 4, b + 1)
    for (const z of [76, 150]) roundTower(155, z, 4, GROUND - 1, 39)
    // stairs from the town up to the walk, two flights
    for (const [from, dir] of [[86, -1], [141, -1]]) {
      for (let k = 0; k < walk - GROUND; k++) {
        const z = from + dir * k
        for (let x = x1 + 1; x <= x1 + 2; x++) {
          for (let y = GROUND + 1; y < GROUND + 1 + k; y++) put(x, y, z, masonry(x, y, z))
          put(x, GROUND + 1 + k, z, stairs(P.brickStairs, 'north'))
        }
      }
      const end = from + dir * (walk - GROUND)
      for (let x = x1 + 1; x <= x1 + 2; x++) for (let z = end - 2; z <= end; z++) for (let y = GROUND + 1; y <= walk; y++) put(x, y, z, masonry(x, y, z))
      reserve(x1 + 1, end - 3, x1 + 3, from + 2)
    }
    reserve(x0 - 4, z0 - 2, x1 + 3, z1)
    places.gate = { x: 155.5, y: GROUND + 1, z: ROAD + 0.5, outside: { x: 146.5, z: ROAD + 0.5 }, inside: { x: 163.5, z: ROAD + 0.5 } }
    places.breach = { x: BREACH.x + 1, y: GROUND + 3, z: BREACH.z, outside: { x: 147.5, z: BREACH.z + 0.5 }, inside: { x: 163.5, z: BREACH.z + 0.5 } }
    places.walk = { x: 155.5, y: walk + 1, z0: 82, z1: 144 }
  }

  // a house: a stone footing, timber frame over pale or plank walls, a steep gabled roof along its longer side
  function house (x0, z0, w, d, { wall = P.oakPlanks, log = P.spruceLog, roof = 'spruce_stairs', ridge = P.sprucePlanks, tall = 4, door = 'west', y: g = GROUND } = {}) {
    const x1 = x0 + w - 1
    const z1 = z0 + d - 1
    fillWith(x0, g - 2, z0, x1, g, z1, footing)
    fill(x0 + 1, g, z0 + 1, x1 - 1, g, z1 - 1, P.oakPlanks)
    for (let y = g + 1; y <= g + tall; y++) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const ex = x === x0 || x === x1
          const ez = z === z0 || z === z1
          if (!ex && !ez) { put(x, y, z, P.air); continue }
          const beam = (ex && ez) || y === g + tall
          const window = y === g + 2 && ((ex && !ez && (z - z0) % 3 === 2) || (ez && !ex && (x - x0) % 3 === 2))
          put(x, y, z, beam ? log : window ? P.pane : y === g + 1 ? P.cobble : wall)
          if (window && !beam) glow(x, y, z, ex ? (x === x0 ? -1 : 1) : 0, ez ? (z === z0 ? -1 : 1) : 0)
        }
      }
    }
    const alongX = w >= d
    const span = alongX ? d : w
    for (let k = 0; k <= Math.ceil(span / 2); k++) {
      const y = g + tall + k
      const lo = (alongX ? z0 : x0) - 1 + k
      const hi = (alongX ? z1 : x1) + 1 - k
      for (let i = (alongX ? x0 : z0) - 1; i <= (alongX ? x1 : z1) + 1; i++) {
        const set = (j, id) => alongX ? put(i, y, j, id) : put(j, y, i, id)
        if (lo > hi) break
        if (lo === hi) { set(lo, ridge); continue }
        set(lo, stairs(roof, alongX ? 'south' : 'east'))
        set(hi, stairs(roof, alongX ? 'north' : 'west'))
        const gable = i === (alongX ? x0 : z0) || i === (alongX ? x1 : z1)
        for (let j = lo + 1; j < hi; j++) if (gable && k > 0) set(j, wall)
      }
    }
    const mid = { west: [x0, z0 + (d >> 1)], east: [x1, z0 + (d >> 1)], north: [x0 + (w >> 1), z0], south: [x0 + (w >> 1), z1] }[door]
    const out = { west: [-1, 0], east: [1, 0], north: [0, -1], south: [0, 1] }[door]
    fill(mid[0], g + 1, mid[1], mid[0], g + 2, mid[1], P.air)
    lantern(mid[0] + out[0] + (out[1] ? 1 : 0), g + 1, mid[1] + out[1] + (out[0] ? 1 : 0))
    light(x0 + w / 2 - 0.5, g + 2, z0 + d / 2 - 0.5, '#ffb45e', 0.6, 'inner')
    // (a chimney)
    fill(x1 - 1, g + tall, z1 - 1, x1 - 1, g + tall + Math.ceil(span / 2) + 1, z1 - 1, P.cobble)
    reserve(x0 - 2, z0 - 2, x1 + 2, z1 + 2)
    return { door: { x: mid[0] + 0.5 + out[0] * 1.5, z: mid[1] + 0.5 + out[1] * 1.5 }, inside: { x: mid[0] + 0.5 - out[0] * 2, z: mid[1] + 0.5 - out[1] * 2 } }
  }

  function town () {
    const pale = P.calcite
    // (no trees by the wall, where the fighting is)
    reserve(146, 124, 173, 147)
    places.houses = [
      house(166, 98, 9, 7, { wall: pale, door: 'south' }),
      house(178, 97, 7, 9, { wall: P.birchLog ? P.cherryPlanks : pale, door: 'west' }),
      house(165, 85, 7, 9, { door: 'east' }),
      house(176, 84, 9, 8, { wall: pale, roof: 'dark_oak_stairs', ridge: P.darkPlanks, door: 'west' }),
      house(174, 119, 10, 7, { wall: pale, roof: 'dark_oak_stairs', ridge: P.darkPlanks, door: 'west' }),
      house(175, 130, 8, 9, { wall: P.cherryPlanks, door: 'west' })
    ]
    // the square's well, stalls and a smithy
    fill(163, GROUND - 2, 119, 167, GROUND + 1, 123, P.cobble)
    fill(164, GROUND - 1, 120, 166, GROUND + 1, 122, P.water)
    for (const [x, z] of [[163, 119], [167, 119], [163, 123], [167, 123]]) { fence(x, GROUND + 2, z); fence(x, GROUND + 3, z) }
    fill(163, GROUND + 4, 119, 167, GROUND + 4, 123, P.warpedPlanks)
    fill(164, GROUND + 5, 120, 166, GROUND + 5, 122, P.warpedPlanks)
    reserve(162, 118, 168, 124)
    ;[['red', 161, 93], ['yellow', 161, 98]].forEach(([color, x, z], i) => {
      for (const [dx, dz] of [[0, 0], [3, 0], [0, 3], [3, 3]]) { fence(x + dx, GROUND + 1, z + dz); fence(x + dx, GROUND + 2, z + dz) }
      for (let dx = 0; dx < 4; dx++) fill(x + dx, GROUND + 3, z, x + dx, GROUND + 3, z + 3, P.wool(dx % 2 ? 'white' : color))
      put(x + 1, GROUND + 1, z + 1, P.barrel); put(x + 2, GROUND + 1, z + 1, i ? P.pumpkin : P.melon); put(x + 1, GROUND + 1, z + 2, P.hay)
      reserve(x - 1, z - 1, x + 4, z + 4)
    })
    for (const [x, z] of [[161, 118], [166, 116], [172, 108], [168, 128], [172, 138], [161, 90], [174, 94]]) post(x, GROUND + 1, z)
    // the ramp to the terrace: a stair 7 wide between low walls
    for (let k = 0; k < TERRACE - GROUND; k++) {
      const x = 177 + k
      for (let z = 109; z <= 115; z++) {
        const rail = z === 109 || z === 115
        for (let y = GROUND - 1; y <= GROUND + k; y++) put(x, y, z, masonry(x, y, z))
        for (let y = GROUND + 1 + k; y <= GROUND + k + 5; y++) put(x, y, z, P.air)
        put(x, GROUND + 1 + k, z, rail ? masonry(x, k, z) : stairs(P.brickStairs, 'east'))
        if (rail) { put(x, GROUND + 2 + k, z, bricks); if (k % 4 === 1) lantern(x, GROUND + 3 + k, z) }
      }
    }
    reserve(175, 108, 189, 116)
    places.square = { x: 168.5, y: GROUND + 1, z: ROAD + 0.5 }
  }

  // the terrace: its cliff faced with stone, a parapet round it, its gate at the ramp's head
  function terrace () {
    const [x0, z0, x1, z1] = [188, 90, 226, 134]
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const rim = x === x0 || x === x1 || z === z0 || z === z1
        put(x, TERRACE, z, rim ? bricks : hash(x, z, 33) < 0.6 && Math.hypot(x - 206, z - 112) > 15 ? P.grass : mix(bricks, P.andesite, P.cobble, bricks)(x, 1, z))
        for (let y = TERRACE + 1; y <= TERRACE + 4; y++) put(x, y, z, P.air)
        if (!rim) continue
        for (let y = Math.min(TERRACE, GROUND - 4); y <= TERRACE; y++) put(x, y, z, (x + z) % 7 === 0 ? footing(x, y, z) : masonry(x, y, z))
        if (x === x0 && z >= 109 && z <= 115) continue
        put(x, TERRACE + 1, z, masonry(x, 1, z))
        if ((x + z) % 3) put(x, TERRACE + 2, z, bricks)
      }
    }
    for (const [x, z] of [[188, 106], [188, 118]]) roundTower(x, z, 2, GROUND, 41)
    for (const [x, z] of [[226, 90], [226, 134], [188, 134]]) roundTower(x, z, 3, 18, 42)
    for (const [x, z] of [[192, 108], [192, 116], [196, 124], [218, 124], [218, 100], [204, 98]]) post(x, TERRACE + 1, z)
    reserve(186, 88, 228, 136)
    // a garden: cherry trees either side of the keep
    places.garden = [[204, 128], [216, 128], [220, 112], [212, 95]]
    places.terrace = { x: 193.5, y: TERRACE + 1, z: ROAD + 0.5 }
  }

  // the keep: a great square tower, turrets at its corners, tall windows, blue cloths; a hall in it; on its roof the
  // beacon on its iron
  function keep () {
    const { x0, z0, x1, z1, roof } = KEEP
    const g = TERRACE
    for (let y = g - 1; y <= roof; y++) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const ex = x === x0 || x === x1
          const ez = z === z0 || z === z1
          const floor = y === g || y === g + 11 || y === roof
          if (!ex && !ez) { put(x, y, z, floor ? (y === g ? ((x + z) % 2 ? P.andesite : bricks) : P.sprucePlanks) : P.air); continue }
          const i = ex ? z - z0 : x - x0
          const window = i % 4 === 0 && i > 2 && i < 14 && ((y >= g + 4 && y <= g + 7) || (y >= g + 14 && y <= g + 18))
          put(x, y, z, window ? P.pane : y === g + 11 || y === roof - 1 ? P.chiseledBricks : masonry(x, y, z))
          if (window && (y - g) % 2 === 1) glow(x, y, z, ex ? (x === x0 ? -1 : 1) : 0, ez ? (z === z0 ? -1 : 1) : 0)
        }
      }
    }
    // (the roof's edge out on corbels, crenels)
    for (let i = -1; i <= 17; i++) {
      for (const [x, z] of [[x0 + i, z0 - 1], [x0 + i, z1 + 1], [x0 - 1, z0 + i], [x1 + 1, z0 + i]]) {
        put(x, roof, z, bricks); put(x, roof + 1, z, bricks); if (i % 2) put(x, roof + 2, z, bricks)
      }
    }
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) roundTower(x, z, 2, g - 1, roof + 6)
    // the door to the ramp, an arch 3 wide; the hall's carpet, pillars and lights; a ladder's shaft is left out
    for (let z = ROAD - 1; z <= ROAD + 1; z++) fill(x0, g + 1, z, x0, g + (z === ROAD ? 5 : 4), z, P.air)
    for (let x = x0 + 1; x < x1 - 1; x++) for (let z = ROAD - 1; z <= ROAD + 1; z++) put(x, g, z, P.wool('blue'))
    for (const x of [x0 + 4, x0 + 8, x0 + 12]) for (const z of [z0 + 4, z1 - 4]) { fill(x, g + 1, z, x, g + 10, z, P.chiseledBricks); lantern(x + 1, g + 1, z) }
    fill(x1 - 3, g + 1, ROAD - 2, x1 - 1, g + 1, ROAD + 2, bricks)
    put(x1 - 2, g + 2, ROAD, stairs('dark_oak_stairs', 'east'))
    cloth(x0 - 1, g + 22, ROAD, 'z', 13); cloth(x0 - 1, g + 21, ROAD - 5, 'z', 9); cloth(x0 - 1, g + 21, ROAD + 5, 'z', 9)
    cloth(206, g + 21, z1 + 1, 'x', 11); cloth(206, g + 21, z0 - 1, 'x', 11)
    for (const [dx, dz] of [[3, 4], [3, 12], [13, 4], [13, 12]]) { light(x0 + dx, g + 6, z0 + dz, '#ffb45e', 1.2, 'inner'); light(x0 + dx, g + 16, z0 + dz, '#ffb45e', 0.9, 'inner') }
    // the beacon
    const cx = 206
    const cz = ROAD
    fill(cx - 2, roof + 1, cz - 2, cx + 2, roof + 1, cz + 2, P.ironBlock)
    fill(cx - 1, roof + 2, cz - 1, cx + 1, roof + 2, cz + 1, P.goldBlock)
    put(cx, roof + 3, cz, P.beacon)
    places.beacon = { x: cx, y: roof + 3, z: cz, state: P.beacon, glass: P.glass }
    places.roof = { x: cx, y: roof + 1, z: cz }
    places.hall = { x: 206.5, y: g + 1, z: ROAD + 0.5 }
    places.keepDoor = { x: x0 - 1.5, y: g + 1, z: ROAD + 0.5 }
  }

  function slenderTower () {
    roundTower(TOWER.x, TOWER.z, TOWER.r, TERRACE - 1, TOWER.top)
    places.tower = { ...TOWER, y0: TERRACE }
  }

  // The deep dark: a stair down from the sealed door in the terrace's cliff, and a cavern of deepslate and sculk under
  // the keep, an old altar in it
  function caves () {
    const open = new Set()
    const carve = (x, y, z) => { put(x, y, z, P.air); open.add(`${x},${y},${z}`) }
    const line = (x, y, z) => { if (!open.has(`${x},${y},${z}`) && !isAir(x, y, z)) put(x, y, z, cave(x, y, z)) }
    const cells = []
    for (let x = 188; x <= 224; x++) {
      for (let z = 98; z <= 130; z++) {
        const { d, at } = alongLine(TUNNEL, x + 0.5, z + 0.5, 0, 2)
        const i = Math.min(TUNNEL.length - 2, Math.floor(at))
        const y = Math.round(lerp(TUNNEL[i][1], TUNNEL[i + 1][1], at - i))
        if (d <= 1.8) for (let k = 1; k <= 4; k++) cells.push([x, y + k, z])
        const e = Math.hypot((x - CAVE.x) / CAVE.rx, (z - CAVE.z) / CAVE.rz) + (noise(x, z, 5, 51) - 0.5) * 0.25
        if (e < 1) {
          const high = Math.round(CAVE.height * Math.sqrt(1 - e * e * 0.9)) - (hash(x, z, 53) < 0.12 ? 3 : 0)
          for (let k = 1; k <= Math.max(3, high); k++) cells.push([x, CAVE.floor + k, z])
        }
      }
    }
    for (const c of cells) carve(...c)
    for (const [x, y, z] of cells) for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) if (x + dx > 188) line(x + dx, y + dy, z + dz)
    const floor = (x, z) => { let y = CAVE.floor + 1; while (y > 1 && isAir(x, y - 1, z)) y--; return y }
    for (let x = CAVE.x - 12; x <= CAVE.x + 12; x++) {
      for (let z = CAVE.z - 11; z <= CAVE.z + 11; z++) {
        if (!open.has(`${x},${CAVE.floor + 1},${z}`)) continue
        const y = floor(x, z)
        if (noise(x, z, 5, 55) > 0.42) put(x, y - 1, z, P.sculk)
        const r = hash(x, z, 57)
        if (Math.hypot(x - CAVE.x, z - CAVE.z) > 6 && r < 0.03 && P.sensor) put(x, y, z, P.sensor)
      }
    }
    // the altar: a ring of deepslate tiles, shriekers and a catalyst, soul lanterns round it
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (Math.hypot(x, z) <= 4.3) put(CAVE.x + x, CAVE.floor, CAVE.z + z, Math.hypot(x, z) > 3.2 ? P.deepTiles : P.sculk)
    for (const [x, z] of [[4, 4], [-4, 4], [4, -4], [-4, -4]]) { fill(CAVE.x + x, CAVE.floor + 1, CAVE.z + z, CAVE.x + x, CAVE.floor + 3, CAVE.z + z, P.deepBricks); lantern(CAVE.x + x, CAVE.floor + 4, CAVE.z + z, P.soulLantern, '#3fd6e0', 1.3) }
    if (P.shrieker) put(CAVE.x + 3, CAVE.floor + 1, CAVE.z, P.shrieker)
    TUNNEL.slice(1, -1).forEach(([x, , z], i) => { const y = TUNNEL[i + 1][1]; lantern(x, y + 1, z + 1, P.soulLantern, '#3fd6e0', 1) })
    // the sealed door: a frame of deepslate in the cliff, sculk grown over it
    const door = []
    for (let z = 123; z <= 129; z++) {
      for (let y = GROUND + 1; y <= GROUND + 6; y++) {
        const frame = z === 123 || z === 129 || y === GROUND + 6
        put(188, y, z, frame ? P.deepTiles : hash(z, y, 59) < 0.5 ? P.sculk : P.deepBricks)
        if (!frame) door.push({ x: 188, y, z })
        if (!frame) put(189, y, z, P.air)
      }
    }
    for (let z = 122; z <= 130; z++) for (let x = 184; x < 188; x++) { for (let y = GROUND + 1; y < GROUND + 7; y++) put(x, y, z, P.air); if (hash(x, z, 61) < 0.18 + (x - 184) * 0.16) put(x, GROUND, z, P.sculk) }
    lantern(187, GROUND + 1, 122, P.soulLantern, '#3fd6e0', 1); lantern(187, GROUND + 1, 130, P.soulLantern, '#3fd6e0', 1)
    reserve(183, 121, 189, 131)
    places.cave = { x: CAVE.x + 0.5, y: CAVE.floor + 1, z: CAVE.z + 0.5 }
    places.sealed = { door, front: { x: 184.5, y: GROUND + 1, z: 126.5 }, tunnel: TUNNEL.map(([x, y, z]) => ({ x: x + 0.5, y: y + 1, z: z + 0.5 })) }
  }

  // the field: wheat, fences, a farm burnt down, old standing stones on a mound, hay
  function field () {
    for (const [x0, z0, x1, z1] of [[102, 88, 116, 100], [122, 84, 138, 98], [124, 128, 140, 142]]) {
      for (let x = x0; x <= x1; x++) {
        for (let z = z0; z <= z1; z++) {
          const t = topAt(x, z)
          if (Math.abs(t - GROUND) > 2) continue
          put(x, t, z, P.farmland)
          put(x, t + 1, z, P.wheat)
          reserve(x, z, x, z)
        }
      }
      for (let x = x0 - 1; x <= x1 + 1; x += 1) for (const z of [z0 - 1, z1 + 1]) if (z > 98 && hash(x, z, 63) < 0.6) { fence(x, topAt(x, z) + 1, z); reserve(x, z, x, z) }
    }
    const [fx, fz] = [98, 134]
    for (let x = fx; x < fx + 9; x++) {
      for (let z = fz; z < fz + 7; z++) {
        const t = topAt(x, z)
        const edge = x === fx || x === fx + 8 || z === fz || z === fz + 6
        put(x, t, z, hash(x, z, 65) < 0.5 ? P.coarse : P.cobble)
        if (edge) for (let y = t + 1; y <= t + 1 + Math.floor(hash(x, z, 67) * 4); y++) put(x, y, z, y < t + 2 ? P.cobble : P.charred)
      }
    }
    reserve(fx - 1, fz - 1, fx + 9, fz + 7)
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2
      const x = Math.round(MOUND.x + Math.cos(a) * 6)
      const z = Math.round(MOUND.z + Math.sin(a) * 6)
      const h = 2 + Math.floor(hash(i, 1, 69) * 3)
      const t = topAt(x, z)
      for (let y = t; y <= t + h; y++) put(x, y, z, hash(x, y, 71) < 0.4 ? P.mossy : P.stone)
    }
    reserve(MOUND.x - 8, MOUND.z - 8, MOUND.x + 8, MOUND.z + 8)
    for (const [x, z] of [[120, 104], [98, 104], [141, 120], [118, 142]]) { const t = topAt(x, z); fill(x, t + 1, z, x + 1, t + 2, z + 1, P.hay); reserve(x - 1, z - 1, x + 2, z + 2) }
    places.mound = { x: MOUND.x + 0.5, y: topAt(MOUND.x, MOUND.z) + 1, z: MOUND.z + 0.5 }
    // (the riders' ridge and the slope below it: no trees)
    reserve(94, 56, 140, 86)
    places.ridge = { x: RIDGE.x + 0.5, y: topAt(RIDGE.x, RIDGE.z) + 1, z: RIDGE.z + 0.5 }
  }

  // the camp: a ruined temple of blackstone round an altar, soul fires
  function camp () {
    const { x: cx, z: cz } = CAMP
    const g = GROUND
    for (let x = -10; x <= 10; x++) {
      for (let z = -10; z <= 10; z++) {
        const d = Math.hypot(x, z)
        if (d > 10.4) continue
        put(cx + x, g, cz + z, d < 4 ? P.soulSand : hash(x, z, 73) < 0.7 ? P.blackBricks : P.blackstone)
        for (let y = g + 1; y < g + 8; y++) put(cx + x, y, cz + z, P.air)
      }
    }
    for (let i = 0; i < 10; i++) {
      if (i === 0) continue // (open to the road)
      const a = i / 10 * Math.PI * 2
      const x = Math.round(cx + Math.cos(a) * 9)
      const z = Math.round(cz + Math.sin(a) * 9)
      const h = 3 + Math.floor(hash(i, 2, 75) * 6)
      fill(x, g + 1, z, x + 1, g + h, z + 1, P.blackBricks)
      if (h > 6) lantern(x, g + h + 1, z, P.soulLantern, '#4ad9e8', 1)
    }
    fill(cx - 5, g + 1, cz - 2, cx - 3, g + 1, cz + 2, P.obsidian)
    for (const [x, z] of [[4, -5], [4, 5], [-5, -5], [-5, 5]]) { put(cx + x, g + 1, cz + z, P.soulFire); light(cx + x, g + 1, cz + z, '#4ad9e8', 1.6) }
    reserve(cx - 13, cz - 13, cx + 13, cz + 13)
    places.camp = { x: cx + 0.5, y: g + 1, z: cz + 0.5 }
  }

  // the harbour: a quay and a jetty on the south shore, a ship at it, its sails set
  function harbour () {
    for (let z = 188; z <= 214; z++) {
      for (let x = 198; x <= 200; x++) { put(x, SEA + 1, z, P.sprucePlanks); if (topAt(x, z) < SEA && z % 5 === 0 && x !== 199) for (let y = topAt(x, z) + 1; y <= SEA; y++) put(x, y, z, P.spruceLog); for (let y = SEA + 2; y < SEA + 6; y++) if (topAt(x, z) < SEA + 2) put(x, y, z, P.air) }
      if (z % 7 === 0) { fence(200, SEA + 2, z); lantern(200, SEA + 3, z) }
    }
    const [cx, cz] = [207, 208]
    const half = z => { const t = (z - cz) / 11; return t < -0.75 ? 2.4 : 3.4 * Math.sqrt(Math.max(0, 1 - Math.max(0, t) ** 2.4)) }
    for (let z = cz - 10; z <= cz + 11; z++) {
      const w = half(z)
      const aft = z < cz - 5
      const rail = SEA + (aft ? 6 : z > cz + 7 ? 5 : 4)
      for (let x = -4; x <= 4; x++) {
        for (let y = SEA - 2; y <= rail; y++) {
          const r = w - Math.max(0, SEA + 1 - y) * 0.8
          if (Math.abs(x) > r) continue
          const shell = Math.abs(x) > r - 1.05 || y === SEA - 2 || z === cz - 10
          const deck = y === (aft ? SEA + 4 : SEA + 2)
          if (shell) put(cx + x, y, z, y >= rail ? P.sprucePlanks : P.darkPlanks)
          else put(cx + x, y, z, deck ? P.oakPlanks : P.air)
        }
      }
    }
    for (const [z, h, s] of [[cz + 4, 17, 4], [cz - 3, 21, 5]]) {
      fill(cx, SEA + 2, z, cx, SEA + h, z, P.spruceLog)
      for (let y = SEA + 7; y < SEA + h - 1; y++) {
        const w = Math.round(s - (y - SEA - 7) / (h - 8) * 2)
        const belly = Math.round(Math.sin((y - SEA - 7) / (h - 8) * Math.PI) * 2) + 1
        for (let x = -w; x <= w; x++) put(cx + x, y, z + belly, P.wool(Math.abs(x) <= 1 && y > SEA + 9 && y < SEA + h - 4 ? 'blue' : 'white'))
      }
      put(cx, SEA + h + 1, z, P.wool('blue')); put(cx, SEA + h + 1, z + 1, P.wool('blue'))
    }
    lantern(cx, SEA + 7, cz - 10); lantern(cx, SEA + 6, cz + 11)
    reserve(194, 184, 214, 222)
    places.harbour = { x: 199.5, y: SEA + 2, z: 200.5 }
  }

  function waterfall () {
    const [x, z] = RIVER[0]
    let fz = z + 6
    while (fz > 20 && topAt(x, fz - 1) < SEA + 14) fz--
    const cliff = topAt(x, fz - 1)
    for (let w = -1; w <= 1; w++) for (let y = SEA + 1; y <= cliff; y++) if (topAt(x + w, fz) < y) put(x + w, y, fz, P.falling)
    for (let w = -1; w <= 1; w++) put(x + w, cliff + 1, fz - 1, P.water)
    places.waterfall = { x: x + 0.5, y: SEA + 1, z: fz + 0.5, top: cliff }
  }

  function plants () {
    const taken = new Uint8Array(SIZE.x * SIZE.z)
    const free = (x, z, r) => {
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (!inside(x + dx, z + dz) || reserved[(x + dx) * SIZE.z + z + dz] || taken[(x + dx) * SIZE.z + z + dz]) return false
      return true
    }
    const take = (x, z, r) => { for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (inside(x + dx, z + dz)) taken[(x + dx) * SIZE.z + z + dz] = 1 }
    const leaf = (x, y, z, id) => { if (isAir(x, y, z)) put(x, y, z, id) }
    const blob = (x, y, z, r, id, squash = 1, seed = 1) => {
      const R = Math.ceil(r)
      for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) if (Math.hypot(dx, dy / squash, dz) <= r + 0.5 - hash(x + dx + dy * 7, z + dz, seed) * 0.9) leaf(x + dx, y + dy, z + dz, id)
    }
    const cherry = (x, y, z) => {
      const h = 5 + Math.floor(hash(x, z, 81) * 3)
      fill(x, y, z, x, y + h, z, P.cherryLog)
      const turn = hash(x, z, 83) * 6
      for (let i = 0; i < 4; i++) {
        const a = turn + i * 1.6
        const [dx, dz] = [Math.cos(a), Math.sin(a)]
        for (let k = 1; k <= 3; k++) put(x + Math.round(dx * k), y + h - 2 + Math.floor(k * 0.9), z + Math.round(dz * k), P.cherryLog)
        const [bx, bz, by] = [x + Math.round(dx * 3), z + Math.round(dz * 3), y + h + 1 + (i % 2)]
        blob(bx, by, bz, 3.2, P.cherryLeaves, 0.55, 85)
        for (let k = 0; k < 5; k++) { const [lx, lz] = [bx - 2 + Math.floor(hash(k, bx, 87) * 5), bz - 2 + Math.floor(hash(k, bz, 88) * 5)]; leaf(lx, by - 2, lz, P.cherryLeaves); if (k < 2) leaf(lx, by - 3, lz, P.cherryLeaves) }
      }
      blob(x, y + h + 2, z, 3, P.cherryLeaves, 0.6, 86)
    }
    const spruce = (x, y, z, snowy) => {
      const h = 9 + Math.floor(hash(x, z, 53) * 6)
      fill(x, y, z, x, y + h - 1, z, P.spruceLog)
      for (let k = 2; k < h; k++) {
        const r = Math.max(0, (h - k) / 3.2 + (k % 2 ? 0.7 : -0.3))
        for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) if (Math.hypot(dx, dz) <= r) leaf(x + dx, y + k, z + dz, P.spruceLeaves)
      }
      put(x, y + h, z, P.spruceLeaves)
      if (snowy) put(x, y + h + 1, z, P.snowLayer)
    }
    const darkOak = (x, y, z) => {
      const h = 7 + Math.floor(hash(x, z, 55) * 4)
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) fill(x + dx, y - 1, z + dz, x + dx, y + h, z + dz, P.darkLog)
      blob(x, y + h + 1, z, 4.6, P.darkLeaves, 0.42, 91)
      blob(x + 2, y + h + 2, z + 1, 3.4, P.darkLeaves, 0.5, 92)
    }
    const oak = (x, y, z) => {
      const h = 5 + Math.floor(hash(x, z, 51) * 3)
      fill(x, y, z, x, y + h, z, P.oakLog)
      blob(x, y + h, z, 3, P.oakLeaves, 0.8, 93)
      blob(x + 1, y + h + 1, z - 1, 2, P.oakLeaves, 0.9, 94)
    }
    for (const [x, z] of places.garden) { cherry(x, TERRACE + 1, z) }
    for (let x = 3; x < SIZE.x - 3; x++) {
      for (let z = 3; z < SIZE.z - 3; z++) {
        const i = x * SIZE.z + z
        if (reserved[i] || taken[i]) continue
        const t = top[i]
        const k = kind[i]
        const r = hash(x, z, 5)
        const y = t + 1
        if (t < SEA) {
          const depth = SEA - t
          if (depth >= 2 && r < 0.12) for (let j = y; j <= (r < 0.04 && depth > 3 ? SEA - 1 : y); j++) { put(x, j, z, r < 0.04 && depth > 3 ? P.kelp : P.seagrass); world.set(x, j, z, P.water, 1) }
          continue
        }
        const soil = idAt(x, t, z)
        if (soil === P.snow && r < 0.5) put(x, y, z, P.snowLayer)
        if (soil !== P.grass && soil !== P.podzol) {
          if (k === 'mountain' && t < 56 && r < 0.02 && free(x, z, 2)) { put(x, t, z, P.dirt); spruce(x, y, z, t > 50); take(x, z, 2) }
          continue
        }
        const near = x > 96 && x < 154 && z > 72 && z < 150 // (the battlefield: few trees)
        if (k === 'forest' && r < 0.045 && free(x, z, 3)) { r < 0.032 ? darkOak(x, y, z) : spruce(x, y, z); take(x, z, 3); continue }
        if (k === 'cherry' && r < 0.02 && free(x, z, 4)) { cherry(x, y, z); take(x, z, 4); continue }
        if (k === 'mountain' && r < 0.03 && free(x, z, 2)) { spruce(x, y, z, t > 46); take(x, z, 2); continue }
        if (k === 'plain' && r < (near ? 0.0012 : 0.007) && free(x, z, 3)) { oak(x, y, z); take(x, z, 3); continue }
        if (k === 'cherry') put(x, y, z, r < 0.42 && P.petals ? P.petals : r < 0.52 ? P.shortGrass : r < 0.55 ? P.flowers[Math.floor(r * 1000) % P.flowers.length] : P.air)
        else if (k === 'forest') { if (r < 0.2) put(x, y, z, r < 0.1 ? P.fern : r < 0.11 ? P.brownMushroom : P.shortGrass) } else if (r < 0.22) put(x, y, z, P.shortGrass)
        else if (r < 0.25) put(x, y, z, P.flowers[Math.floor(r * 1000) % P.flowers.length])
      }
    }
  }

  // the height one stands at over (x, z): on the ground, or the water's surface
  const stand = (x, z) => Math.max(topAt(Math.floor(x), Math.floor(z)), SEA) + 1
  // (no glow from a window something hangs over)
  const seen = lights.filter(l => l.kind !== 'glow' || isAir(Math.floor(l.x), Math.floor(l.y), Math.floor(l.z)))
  return { P, places, lights: seen, stand, topAt, sea: SEA, ground: GROUND, terrace: TERRACE, size: SIZE, wall: WALL }
}

module.exports = { build, SIZE, SEA, GROUND, TERRACE, WALL, KEEP }
