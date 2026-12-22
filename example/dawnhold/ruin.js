// What the night does to Dawnhold's stones: the beacon broken and lit again, the gate shut, the wall breached, a tower
// brought down on the town, fires, the sealed door broken open. Each sets blocks the same way every time, so that a
// chapter gone to at once finds the castle as the ones before it left it.
const { hash } = require('../showcase/world')

function ruin (d, W, battle) {
  const { P, places, ground: G, wall } = W
  const air = d.world.first('air')
  const at = (x, y, z) => battle.ground.state(x, y, z)
  const nameOf = id => d.world.mcData.blockStates ? d.world.mcData.blockStates[id]?.name : null
  const set = (x, y, z, id) => { if (id !== undefined && id !== null && at(x, y, z) !== id) d.set({ x, y, z }, id) }

  const R = {
    beaconOut () { set(places.beacon.x, places.beacon.y, places.beacon.z, air) },
    beaconLit () { set(places.beacon.x, places.beacon.y, places.beacon.z, P.beacon) },

    gate (shut) {
      for (let z = 110; z <= 114; z++) for (let y = G + 1; y <= G + 6; y++) set(155, y, z, shut ? P.ironBars : air)
    },

    // a gap about nine wide through the wall and the stair behind it, its sides broken in steps, rubble about it
    breach () {
      const { z: c } = places.breach
      for (let z = c - 9; z <= c + 9; z++) {
        const off = Math.abs(z - c)
        const height = off <= 4 ? 0 : off === 5 ? 2 : 3 + (off - 6) * 2 + Math.floor(hash(z, 3, 201) * 3)
        // (the stair's two columns, on the town's side, with it)
        for (let x = wall.x0 - 1; x <= wall.x1 + 2; x++) {
          const top = G + Math.max(0, height - (x > wall.x1 ? 2 : 0)) + (off > 4 && hash(x, z, 203) < 0.4 ? 1 : 0)
          for (let y = G + 1; y <= wall.top + 3; y++) if (y > top) set(x, y, z, air)
          if (off <= 4) set(x, G, z, hash(x, z, 205) < 0.5 ? P.cobble : P.gravel)
        }
      }
      for (let x = wall.x0 - 7; x <= wall.x1 + 6; x++) {
        for (let z = c - 9; z <= c + 9; z++) {
          if (x >= wall.x0 - 1 && x <= wall.x1 + 2) continue
          if (Math.abs(z - c) < 4 || hash(x, z, 207) > 0.26) continue
          const y = W.stand(x, z)
          if (at(x, y - 1, z) !== air && !battle.ground.solid(x, y, z)) set(x, y, z, [P.cobble, P.stoneBricks, P.mossy, P.andesite][Math.floor(hash(x, z, 209) * 4)])
        }
      }
    },

    // the slender tower's blocks from a height up, as the page topples them: [x, y, z, name]
    towerBlocks () {
      const { x: cx, z: cz, r } = places.tower
      const blocks = []
      for (let y = W.terrace + 5; y < 90; y++) {
        for (let x = cx - r - 5; x <= cx + r + 5; x++) {
          for (let z = cz - r - 3; z <= cz + r + 3; z++) {
            const id = at(x, y, z)
            if (id === null || id === air) continue
            blocks.push([x, y, z, nameOf(id) ?? 'stone_bricks'])
          }
        }
      }
      return blocks
    },
    towerGone (blocks = R.towerBlocks()) {
      for (const [x, y, z] of blocks) set(x, y, z, air)
      const { x: cx, z: cz, r } = places.tower
      for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) for (let y = W.terrace + 3; y < W.terrace + 5; y++) if (hash(x * 3 + y, z, 211) < 0.5) set(x, y, z, air)
    },
    // where it fell: the roofs under it stove in, its stones in the street
    towerRubble () {
      for (let x = 164; x <= 187; x++) {
        for (let z = 93; z <= 101; z++) {
          const off = Math.abs(z - 97)
          if (off <= 3) for (let y = 40; y > G + 3 + off; y--) if (hash(x + y * 5, z, 213) < 0.8) set(x, y, z, air)
          if (hash(x, z, 215) > 0.62 - off * 0.09) continue
          const y = battle.ground.floor(x, z, 40)
          for (let k = 0; k <= (off < 2 && hash(x, z, 217) < 0.5 ? 1 : 0); k++) set(x, y + k, z, hash(x, z, 219) < 0.2 ? P.warpedPlanks : [P.cobble, P.stoneBricks, P.crackedBricks, P.mossyBricks][Math.floor(hash(x, z + k, 221) * 4)])
        }
      }
    },

    door () { for (const b of places.sealed.door) set(b.x, b.y, b.z, air) },

    // fires in the town: flames, smoke and their light, for as long as the part lasts (more: the whole street)
    fires (more = false) {
      const spots = [[170, 101], [182, 122], [162, 106]].concat(more ? [[180, 100], [172, 96], [168, 89], [178, 133], [186, 98], [177, 88]] : [])
      const burning = spots.map(([x, z], i) => {
        const y = battle.ground.floor(x, z, 44)
        const pos = { x: x + 0.5, y: y + 0.3, z: z + 0.5 }
        d.lamp({ key: 'fire' + i, pos: { ...pos, y: y + 1.2 }, color: '#ff7a28', power: 2.6 })
        return pos
      })
      ;(async () => {
        for (let n = 0; ; n++) {
          const p = burning[n % burning.length]
          for (let k = 0; k < 3; k++) d.particle('mobflame_emitter', { x: p.x + d.rand(-1.2, 1.2), y: p.y + d.rand(-0.4, 0.4), z: p.z + d.rand(-1.2, 1.2) })
          d.particle('campfire_tall_smoke_particle', { x: p.x + d.rand(-0.6, 0.6), y: p.y + 1, z: p.z + d.rand(-0.6, 0.6) })
          await d.wait(1.6 / burning.length)
        }
      })()
    },

    // Bram's body of iron, a pumpkin on it, set piece by piece where he will stand
    ironBody (x, y, z) {
      const iron = P.ironBlock
      const head = d.world.first(['carved_pumpkin', { 'minecraft:cardinal_direction': 'west' }], ['carved_pumpkin', { direction: 1 }], 'carved_pumpkin', 'pumpkin') ?? P.pumpkin
      return { pieces: [[x, y, z, iron], [x, y + 1, z, iron], [x, y + 1, z - 1, iron], [x, y + 1, z + 1, iron], [x, y + 2, z, head]], air }
    }
  }
  return R
}

module.exports = { ruin }
