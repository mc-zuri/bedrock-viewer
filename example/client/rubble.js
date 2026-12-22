// The stones a story throws about: blocks (a little smaller than life) that fly, fall, bounce once and sink away, and
// a tower's top that goes over in one piece. They are drawn with the version's own block textures, from the atlas the
// viewer draws its blocks with.
/* global THREE, fetch */
const { read } = require('prismarine-viewer/viewer/lib/sharedJson')

const MOST = 700 // the stones at once
const GRAVITY = 22

// the first texture of a block's model in the version's block states: where it is in the atlas ({ u, v, su, sv })
function textureOf (states) {
  if (!states || typeof states !== 'object') return null
  if (states.textures) {
    const t = states.textures.side ?? states.textures.north ?? states.textures.particle ?? Object.values(states.textures)[0]
    if (t?.su) return t
  }
  for (const value of Object.values(states)) {
    const found = textureOf(value)
    if (found) return found
  }
  return null
}

function createRubble (viewer) {
  const { scene, world } = viewer
  const boxes = new Map() // a block's name -> { geometry, mesh, stones }
  const falling = []
  const matrix = new THREE.Matrix4()
  const scale = new THREE.Vector3()
  const material = new THREE.MeshLambertMaterial({ alphaTest: 0.1 })
  // where each block's texture is in the atlas, of the version's block states (which the viewer keeps in its workers)
  let textures = {}
  fetch(`blocksStates/${world.assetsVersion}.json`).then(r => r.json()).then(json => {
    textures = Object.fromEntries(Object.entries(read(json)).map(([name, states]) => [name, textureOf(states)]).filter(([, t]) => t))
  }).catch(() => {})

  function boxOf (name) {
    if (boxes.has(name)) return boxes.get(name)
    const t = textures[name] ?? textures.stone_bricks ?? textures.stonebrick
    if (!t || !world.material.map) return null
    material.map = world.material.map
    const geometry = new THREE.BoxGeometry(1, 1, 1)
    const uv = geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, t.u + (0.02 + uv.getX(i) * 0.96) * t.su, t.v + (0.98 - uv.getY(i) * 0.96) * t.sv)
    const mesh = new THREE.InstancedMesh(geometry, material, MOST)
    mesh.count = 0
    mesh.castShadow = true
    mesh.frustumCulled = false
    scene.add(mesh)
    const box = { geometry, mesh, stones: [] }
    boxes.set(name, box)
    return box
  }

  const random = (a, b) => a + Math.random() * (b - a)
  function stone (box, pos, v, size, life = 2.6) {
    box.stones.push({
      pos: new THREE.Vector3(pos.x, pos.y, pos.z),
      v: new THREE.Vector3(v.x, v.y, v.z),
      turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(random(0, 6), random(0, 6), 0)),
      axis: new THREE.Vector3(random(-1, 1), random(-1, 1), random(-1, 1)).normalize(),
      spin: random(3, 10),
      size,
      floor: pos.y - random(1, 6),
      life
    })
    if (box.stones.length > MOST) box.stones.shift()
  }

  return {
    throw ({ pos, block = 'cobblestone', count = 12, speed = 8, spread = 1.5, up = 1 }) {
      const box = boxOf(block)
      if (!box) return
      for (let i = 0; i < count; i++) {
        const a = random(0, Math.PI * 2)
        const s = speed * random(0.3, 1)
        stone(box, { x: pos.x + random(-spread, spread), y: pos.y + random(0, spread), z: pos.z + random(-spread, spread) },
          { x: Math.cos(a) * s * 0.7, y: s * up * random(0.6, 1.3), z: Math.sin(a) * s * 0.7 }, random(0.25, 0.8), random(1.6, 3))
      }
    },

    // blocks: [[x, y, z, name]]; pivot: a point of the line they turn about; toward: { x, z } the way they go over
    topple ({ blocks, pivot, toward, seconds }) {
      const group = new THREE.Group()
      group.position.set(pivot.x, pivot.y, pivot.z)
      const byName = new Map()
      for (const b of blocks) {
        if (!byName.has(b[3])) byName.set(b[3], [])
        byName.get(b[3]).push(b)
      }
      for (const [name, list] of byName) {
        const box = boxOf(name)
        if (!box) continue
        const mesh = new THREE.InstancedMesh(box.geometry, material, list.length)
        list.forEach(([x, y, z], i) => mesh.setMatrixAt(i, matrix.makeTranslation(x + 0.5 - pivot.x, y + 0.5 - pivot.y, z + 0.5 - pivot.z)))
        mesh.castShadow = true
        mesh.frustumCulled = false
        group.add(mesh)
      }
      scene.add(group)
      falling.push({ group, axis: new THREE.Vector3(toward.z, 0, -toward.x).normalize(), age: 0, seconds, blocks, pivot })
    },

    update (dt) {
      dt = Math.min(dt, 0.1)
      for (const f of [...falling]) {
        f.age += dt
        const t = Math.min(1, f.age / f.seconds)
        // (slow to start, then all at once)
        f.group.quaternion.setFromAxisAngle(f.axis, Math.PI / 2 * 1.06 * t ** 2.6)
        if (t < 1) continue
        // it breaks up where it lies
        f.group.updateMatrixWorld()
        f.blocks.forEach(([x, y, z, name], i) => {
          if (i % 3) return
          const p = new THREE.Vector3(x + 0.5 - f.pivot.x, y + 0.5 - f.pivot.y, z + 0.5 - f.pivot.z).applyMatrix4(f.group.matrixWorld)
          const box = boxOf(name)
          if (box) stone(box, p, { x: random(-5, 5), y: random(1, 9), z: random(-5, 5) }, random(0.5, 1), random(1.5, 3.2))
        })
        scene.remove(f.group)
        for (const mesh of f.group.children) mesh.dispose()
        falling.splice(falling.indexOf(f), 1)
      }
      for (const { mesh, stones } of boxes.values()) {
        let n = 0
        for (let i = stones.length - 1; i >= 0; i--) {
          const s = stones[i]
          s.life -= dt
          if (s.life <= 0) { stones.splice(i, 1); continue }
          s.v.y -= GRAVITY * dt
          s.pos.addScaledVector(s.v, dt)
          if (s.pos.y < s.floor && s.v.y < 0) {
            s.pos.y = s.floor
            s.v.set(s.v.x * 0.45, -s.v.y * 0.28, s.v.z * 0.45)
            s.spin *= 0.4
          }
          s.turn.multiply(new THREE.Quaternion().setFromAxisAngle(s.axis, s.spin * dt))
          const size = s.size * Math.min(1, s.life * 2.5)
          mesh.setMatrixAt(n++, matrix.compose(s.pos, s.turn, scale.set(size, size, size)))
        }
        mesh.count = n
        mesh.instanceMatrix.needsUpdate = true
      }
    },

    clear () {
      for (const box of boxes.values()) { box.stones.length = 0; box.mesh.count = 0 }
      for (const f of falling) scene.remove(f.group)
      falling.length = 0
    }
  }
}

module.exports = { createRubble }
