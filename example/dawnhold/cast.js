// The people and the dead of Dawnhold's night, as its chapters call them on: who they are, what they wear and carry.
const { skins } = require('./skins')

const WEST = Math.PI / 2 // (mineflayer's yaw: 0 north, a quarter turn west)
const EAST = -Math.PI / 2

function cast (d, W, battle) {
  const G = W.ground + 1
  const spawn = (kind, spec) => battle.spawn(kind, spec)
  let count = 0
  const next = list => list[count++ % list.length]
  const torch = f => { d.lamp({ key: 't' + f.id, entity: f.id, up: 1.4, color: '#ff9438', power: 0.8, kind: f.id % 7 ? 'glow' : undefined }); return f }
  const lantern = (f, color = '#ffb050', power = 1.2) => { d.lamp({ key: 'l' + f.id, entity: f.id, up: 1.4, color, power }); return f }

  const C = {
    torch,
    lantern,
    alex: (pos, spec = {}) => spawn('hero', { username: 'Alex', slim: true, team: 'dawn', lives: true, pos, equipment: { mainhand: 'diamond_sword', chest: 'golden_chestplate', legs: 'iron_leggings', feet: 'golden_boots' }, ...spec }),
    steve: (pos, spec = {}) => spawn('hero', { username: 'Steve', team: 'dawn', lives: true, pos, equipment: { mainhand: 'iron_sword', chest: 'iron_chestplate', feet: 'iron_boots' }, ...spec }),
    bram: (pos, spec = {}) => spawn('golem', { metadata: { nametag: 'Bram' }, team: 'dawn', lives: true, pos, ...spec }),
    soldier: (pos, spec = {}) => spawn('soldier', { skin: next(skins.soldier), team: 'dawn', pos, equipment: { mainhand: 'iron_sword', offhand: 'shield', head: 'iron_helmet' }, ...spec }),
    archer: (pos, spec = {}) => Object.assign(spawn('archer', { skin: next(skins.archer), team: 'dawn', pos, equipment: { mainhand: 'bow' }, ...spec }), { fireArrows: spec.fire !== false }),
    snowman: (pos, spec = {}) => spawn('snowman', { team: 'dawn', pos, ...spec }),
    villager: (pos, profession = 0, spec = {}) => spawn('villager', { pos, metadata: { variant: profession }, ...spec }),
    child: (pos, spec = {}) => spawn('child', { pos, flags: { baby: true }, width: 0.3, metadata: { variant: 0, scale: 0.5 }, ...spec }),
    evoker: (pos, spec = {}) => spawn('evoker', { team: 'dead', lives: true, calm: true, pos, metadata: { nametag: 'Morvane' }, ...spec }),
    wither: (pos, spec = {}) => spawn('wither', { team: 'dead', lives: true, calm: true, pos, ...spec }),
    warden: (pos, spec = {}) => spawn('warden', { team: 'deep', lives: true, pos, ...spec }),

    // a rider: { horse, rider }
    rider (pos, { hero, kind = 'horse', variant = count % 7, yaw = 0, spear, team = 'dawn' } = {}) {
      const horse = spawn(kind, { team, pos, yaw, flags: { saddled: true, tamed: true }, metadata: { variant }, lives: !!hero, equipment: kind === 'horse' ? { body: 'iron_horse_armor' } : {} })
      const rider = hero ?? spawn('soldier', { skin: next(skins.rider), team, pos, yaw, equipment: { mainhand: spear ?? 'iron_sword', head: 'iron_helmet', chest: 'iron_chestplate' } })
      rider.mountOn(horse, { up: 0.95, back: 0.1 })
      return { horse, rider }
    },

    // a happy ghast in its harness, archers on its back
    ghast (pos, { colour = 'white', archers = 4, yaw = EAST } = {}) {
      const ghast = spawn('ghast', { team: 'dawn', lives: true, pos, yaw, equipment: { body: colour + '_harness' } })
      const crew = Array.from({ length: archers }, (_, i) => C.archer(pos).mountOn(ghast, { up: 4, side: i % 2 ? 1.3 : -1.3, back: i < 2 ? -1.1 : 1.1 }))
      for (const a of crew) Object.assign(a, { spread: 1.1 })
      return { ghast, crew }
    },

    // one of the dead, of a mixed host, at a place: many with torches
    dead (pos, spec = {}) {
      const n = count++
      const kind = spec.kind ?? ['zombie', 'zombie', 'skeleton', 'husk', 'zombie', 'stray', 'drowned', 'zombie'][n % 8]
      const bow = kind === 'skeleton' || kind === 'stray'
      const blade = ['iron_sword', 'iron_axe', null, 'stone_sword', null][n % 5]
      const lit = !bow && n % 2 === 0
      const equipment = { ...(bow ? { mainhand: 'bow' } : lit ? { mainhand: 'torch' } : blade ? { mainhand: blade } : {}), ...(n % 4 === 1 ? { head: ['iron_helmet', 'chainmail_helmet', 'golden_helmet'][n % 3] } : {}), ...(n % 6 === 2 ? { chest: 'chainmail_chestplate' } : {}) }
      const f = spawn(kind, { team: 'dead', pos, yaw: EAST, equipment, ...spec })
      if (lit && !spec.dark) torch(f)
      return f
    },
    // a host of them in ranks about a place
    host (n, { x, z, wide = 6, gap = 1.7, y, ...spec }) {
      return Array.from({ length: n }, (_, i) => {
        const p = { x: x - Math.floor(i / wide) * gap + d.rand(-0.4, 0.4), z: z + ((i % wide) - (wide - 1) / 2) * gap + d.rand(-0.4, 0.4) }
        return C.dead({ ...p, y: y ?? W.stand(p.x, p.z) }, spec)
      })
    },
    ravager (pos, spec = {}) {
      const beast = spawn('ravager', { team: 'dead', pos, yaw: EAST, ...spec })
      const rider = spawn('pillager', { team: 'dead', pos, equipment: { mainhand: 'crossbow' } })
      rider.mountOn(beast, { up: 2.05, back: 0.2 })
      return beast
    },

    // the bowmen along the wall, and on the gate
    wallArchers (n = 16, spec = {}) {
      const spots = [...[83, 86, 89, 92, 95].map(z => [154.6, z]), ...[108.5, 111, 113.5, 116].map(z => [154, z]), ...[128, 131, 134, 137, 140, 143, 144.5].map(z => [154.6, z])]
      return spots.slice(0, n).map(([x, z]) => C.archer({ x, y: W.wall.top + 1, z: z + 0.5 }, { yaw: WEST, ...spec }).hold(undefined, 3))
    },

    // the town at peace: villagers at their work, animals, an allay or two over the keep
    townsfolk () {
      const at = (x, z, y = G) => ({ x, y, z })
      const all = [
        C.villager(at(162, 108), 5).patrol([{ x: 162, z: 108 }, { x: 173, z: 111 }, { x: 170, z: 116 }], { speed: 1.2, rest: 2 }),
        C.villager(at(170, 114), 9).patrol([{ x: 170, z: 114 }, { x: 160.5, z: 113 }], { speed: 1.1, rest: 3 }),
        C.villager(at(160, 101), 7).wander({ center: { x: 160, z: 102 }, radius: 1.5, speed: 0.8, rest: [2, 5] }),
        C.villager(at(172, 126), 3).wander({ center: { x: 171, z: 127 }, radius: 3, speed: 0.9 }),
        C.villager(at(165, 126), 6).wander({ center: { x: 165, z: 127 }, radius: 2.5, speed: 0.9 }),
        C.villager(at(174, 109), 11).patrol([{ x: 174, z: 110 }, { x: 192, z: 112 }], { speed: 1.4, rest: 2 })
      ]
      for (const [name, x, z] of [['cat', 169, 119], ['chicken', 166, 131], ['chicken', 168, 132], ['wolf', 162, 116]]) {
        battle.spawn('child', { name: [name], pos: at(x, z), metadata: { variant: x % 4 } }).wander({ center: { x, z }, radius: 3, speed: 1 })
      }
      for (let i = 0; i < 3; i++) spawn('allay', { pos: { x: 206 + i * 4, y: 62, z: 108 } }).wander({ center: { x: 206, z: 112 }, radius: 11, speed: 4, rest: [0, 1], heights: [59, 66] })
      return all
    }
  }
  return C
}

module.exports = { cast, WEST, EAST }
