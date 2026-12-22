// The ground a battle is fought on, as the Bedrock physics and the pathfinder's search read a world: a scene's blocks
// with what its story has changed, and the version's shapes of them. What is read of the scene is kept (every page's
// story reads the same scene); what a story changes is its own.
const { Vec3 } = require('vec3')
const { Movements, goals } = require('mineflayer-pathfinder')
const AStar = require('mineflayer-pathfinder/lib/astar')
const Move = require('mineflayer-pathfinder/lib/move')
const { Physics } = require('prismarine-physics/lib/bedrock/index.ts')

const HEIGHT = 128
const STILL = { flowing_water: 'water', flowing_lava: 'lava' }

// what every story in a scene shares: its registry, its blocks' states read so far, each state's block
const shared = new WeakMap()
function sharedOf (world, size) {
  if (!shared.has(world)) {
    const registry = require('prismarine-registry')(world.version)
    shared.set(world, {
      registry,
      Block: require('prismarine-block')(registry),
      states: new Int32Array(size.x * size.z * HEIGHT).fill(-1),
      blocks: new Map(),
      facts: new Map()
    })
  }
  return shared.get(world)
}

class Ground {
  // size: { x, z } the scene's square, from (0, 0)
  constructor (world, size) {
    Object.assign(this, sharedOf(world, size))
    this.world = world
    this.size = size
    this.changed = new Map()
    this.routes = new Map() // the routes found, while the blocks stay as they are
    this.engines = new Map()
    this.air = world.first('air')
    this.view = {
      getBlock: p => {
        const id = this.state(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))
        return id === null ? null : this.block(id)
      },
      loaded: () => true
    }
    this.movements = this.makeMovements()
    this.searches = []
  }

  index (x, y, z) {
    return x < 0 || z < 0 || y < 0 || x >= this.size.x || z >= this.size.z || y >= HEIGHT ? -1 : (y * this.size.z + z) * this.size.x + x
  }

  state (x, y, z) {
    const i = this.index(x, y, z)
    if (i < 0) return y >= HEIGHT ? this.air : null
    const changed = this.changed.get(i)
    if (changed !== undefined) return changed
    let id = this.states[i]
    if (id === -1) {
      const column = this.world.columns.get((x >> 4) + ',' + (z >> 4))
      id = this.states[i] = column ? column.getBlockStateId(new Vec3(x & 15, y, z & 15)) : this.air
    }
    return id
  }

  // a block changed by the story
  change (pos, stateId) {
    const i = this.index(pos.x, pos.y, pos.z)
    if (i < 0) return
    this.changed.set(i, stateId)
    this.routes.clear()
  }

  restore () {
    this.changed.clear()
    this.routes.clear()
    this.searches = []
  }

  block (id) {
    let block = this.blocks.get(id)
    if (!block) this.blocks.set(id, block = this.Block.fromStateId(id, 0))
    return block
  }

  // whether a block is in the way (of an arrow, a walker)
  solid (x, y, z) {
    const id = this.state(x, y, z)
    if (id === null) return false
    return this.fact(id).boundingBox === 'block'
  }

  water (x, y, z) {
    const id = this.state(x, y, z)
    return id !== null && this.fact(id).name === 'water'
  }

  // what the pathfinder asks of a block's state
  fact (id) {
    let fact = this.facts.get(id)
    if (!fact) {
      const b = this.block(id)
      const name = STILL[b.name] ?? b.name
      const shapes = b.shapes ?? []
      this.facts.set(id, fact = { type: this.registry.blocksByName[name]?.id ?? b.type, name, stateId: id, boundingBox: shapes.length ? b.boundingBox : 'empty', shapes, digTime: () => Infinity })
    }
    return fact
  }

  // the top of the ground one falls to from (x, y, z)
  floor (x, z, y = HEIGHT - 2) {
    const X = Math.floor(x)
    const Z = Math.floor(z)
    let by = Math.floor(y)
    while (by > 0 && !this.solid(X, by - 1, Z)) by--
    return by
  }

  // the physics of bodies of a size
  physics (halfWidth, height, step) {
    const key = `${halfWidth},${height},${step}`
    if (!this.engines.has(key)) {
      this.engines.set(key, Object.assign(Physics(this.registry, this.view), { playerHalfWidth: halfWidth, playerHeight: height, stepHeight: step }))
    }
    return this.engines.get(key)
  }

  // how the pathfinder may go: walking, jumping up a block, dropping four; it breaks and places nothing
  makeMovements () {
    const blocksArray = this.registry.blocksArray.map(b => b.minStateId === undefined ? { ...b, minStateId: b.defaultState } : b)
    const registry = Object.create(this.registry, { blocksArray: { value: blocksArray } })
    const blockAt = p => {
      const x = Math.floor(p.x)
      const y = Math.floor(p.y)
      const z = Math.floor(p.z)
      const id = this.state(x, y, z)
      return id === null ? null : { ...this.fact(id), position: new Vec3(x, y, z) }
    }
    const bot = { registry, blockAt, entity: { position: new Vec3(0, 0, 0), effects: {} }, entities: {}, inventory: { items: () => [], slots: [] }, game: { minY: 0 } }
    return Object.assign(new Movements(bot), { canDig: false, allow1by1towers: false, scafoldingBlocks: [], allowParkour: false, allowSprinting: true, canOpenDoors: false, allowEntityDetection: false, maxDropDown: 4 })
  }

  // a route asked for, from one place to within reach of another: done(points) once it is found (null: there is none).
  // Those who start and end beside each other share one
  route (from, to, reach, done) {
    const key = [from.x / 3, from.y / 2, from.z / 3, to.x / 2, to.y / 2, to.z / 2, reach].map(Math.floor).join()
    const known = this.routes.get(key)
    if (known !== undefined) return done(known)
    const asked = this.searches.find(s => s.key === key)
    if (asked) asked.done.push(done)
    else this.searches.push({ key, from: { ...from }, to: { ...to }, reach, done: [done] })
  }

  // a tick's searching: a number of the pathfinder's steps, the same every time
  search (nodes = 350) {
    const s = this.searches[0]
    if (!s) return
    s.star ??= new AStar(new Move(s.from.x, s.from.y + 0.01, s.from.z, 0, 0), this.movements, new goals.GoalNear(s.to.x, s.to.y, s.to.z, s.reach), 1e9, 1e9, -1, nodes)
    const found = s.star.compute()
    s.slices = (s.slices ?? 0) + 1
    if (found.status === 'partial' && s.slices < 40) return
    this.searches.shift()
    const path = found.status === 'success' ? found.path.map(m => ({ x: m.x + (Number.isInteger(m.x) ? 0.5 : 0), y: m.y, z: m.z + (Number.isInteger(m.z) ? 0.5 : 0) })) : null
    this.routes.set(s.key, path)
    for (const done of s.done) done(path)
  }
}

module.exports = { Ground }
