// Plays a scene's story without a browser, as fast as it goes, and says how each part went: node tools/story.js
// <version> <scene> [part ...]   (parts from 1; none: all). It fails on an error of the story, a part that does not
// end, a camera in a block for a second or behind one for two, one who walks and gets nowhere, one
// who falls out of the world, and ticks too slow to keep up.
const { buildScene } = require('../scenes')
const { Director } = require('../story')

const [version, scene, ...only] = process.argv.slice(2)
const LONGEST = 150 // seconds a part may take
const { world, story, surface } = buildScene(version, scene)
const { getVersion } = require('prismarine-viewer/viewer/lib/version')
const models = require('minecraft-assets')(getVersion(version))?.entities?.entities ?? {}

// whether a camera sees what it looks at: 'in' a block, 'behind' one (in the nearer half), 'close' to somebody
function sight ({ pos, target }) {
  const solid = p => d.solid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))
  if (solid(pos)) return 'in'
  const n = Math.ceil(Math.hypot(target.x - pos.x, target.y - pos.y, target.z - pos.z) / 0.3)
  for (let i = 1; i < n * 0.5; i++) {
    const k = i / n
    if (solid({ x: pos.x + (target.x - pos.x) * k, y: pos.y + (target.y - pos.y) * k, z: pos.z + (target.z - pos.z) * k })) return 'behind'
  }
  for (const a of d.actors.values()) if (a.stats && Math.hypot(a.pos.x - pos.x, a.pos.z - pos.z) < a.stats.half + 0.9 && pos.y > a.pos.y - 0.5 && pos.y < a.pos.y + a.height + 0.4) return 'close'
  return null
}

const problems = []
const counts = {}
const missing = new Set()
const d = new Director({
  world,
  models,
  surface,
  emit: (event, data) => {
    counts[event] = (counts[event] ?? 0) + 1
    if (event === 'entity' && data.pos && ![data.pos.x, data.pos.y, data.pos.z].every(Number.isFinite)) problems.push(`an entity at ${JSON.stringify(data.pos)}`)
    if (event === 'camera' && ![data.pos, data.target].every(p => [p.x, p.y, p.z].every(Number.isFinite))) problems.push('the camera nowhere')
  }
})
const spawn = d.spawn.bind(d)
d.spawn = spec => { const a = spawn(spec); if (a.ghost) missing.add(a.name); return a }
process.on('unhandledRejection', err => { console.error(err); process.exitCode = 1; problems.push(err.message) })
const part = { index: -1, ended: -1 }
d.onPart = (i, skipped) => { part.ended = i; part.skipped = skipped }
d.play(story)

const turn = () => new Promise(resolve => setImmediate(resolve))
async function run () {
  await turn()
  if (!d.partCount) {
    console.log(`${scene} has no story in parts to play`)
    process.exit(1)
  }
  for (let i = 0; i < d.partCount; i++) {
    const wanted = !only.length || only.includes(String(i + 1))
    const start = d.ticks
    const times = []
    let most = 0
    let blocked = 0
    let unseen = null // { since, why, at }
    const seen = () => {
      if (unseen && d.ticks - unseen.since >= (unseen.why === 'in' ? 20 : 40)) problems.push(`part ${i + 1}, ${((unseen.since - start) / 20).toFixed(1)} s: the camera ${unseen.why} for ${((d.ticks - unseen.since) / 20).toFixed(1)} s (${unseen.at})`)
      unseen = null
    }
    const inside = new Map()
    const before = { ...counts }
    part.ended = -1
    if (!wanted) { d.jump?.(); await turn(); await turn() }
    if (!wanted) continue
    while (part.ended < i && d.ticks - start < LONGEST * 20 && !d.ended) {
      const t = performance.now()
      d.tick()
      times.push(performance.now() - t)
      await turn()
      const why = d.camera.mode && d.camera.pos && sight(d.camera)
      if (!why) seen()
      else unseen ??= { since: d.ticks, why, at: `${d.camera.mode.kind} at ${Object.values(d.camera.pos).map(c => c.toFixed(1))} to ${Object.values(d.camera.target).map(c => c.toFixed(1))}` }
      let n = 0
      for (const a of d.actors.values()) {
        if (a.ghost) missing.add(a.name)
        if (!a.stats) continue
        n++
        if (a.alive && a.pos.y < 3) problems.push(`part ${i + 1}: ${a.name} under the world at ${a.pos.x.toFixed(0)}, ${a.pos.z.toFixed(0)}`)
        if (!a.alive || a.mounted || a.fly || !a.order || a.stats.speed === 0) continue
        const was = inside.get(a.id)
        if (!was || Math.hypot(was.x - a.pos.x, was.z - a.pos.z) > 1.5 || was.order !== a.order) inside.set(a.id, { x: a.pos.x, z: a.pos.z, tick: d.ticks, order: a.order })
        else if (d.ticks - was.tick === 160 && !a.enemy) { blocked++; if (process.env.STUCK) console.log(`  stuck: ${a.name} at ${a.pos.x.toFixed(1)} ${a.pos.y.toFixed(1)} ${a.pos.z.toFixed(1)}, ${((was.tick - start) / 20).toFixed(0)}s`) }
      }
      most = Math.max(most, n)
    }
    seen()
    if (d.ended) { problems.push('the story stopped'); break }
    if (part.ended < i) { problems.push(`part ${i + 1} did not end in ${LONGEST} s`); d.jump?.(); await turn() }
    times.sort((a, b) => a - b)
    const mean = times.reduce((s, t) => s + t, 0) / times.length
    const slow = times[Math.floor(times.length * 0.99)]
    console.log(`${i + 1} ${d.partTitles?.[i] ?? ''} ${((d.ticks - start) / 20).toFixed(0)} s, at most ${most} fighters, ${mean.toFixed(2)} ms a tick (99%: ${slow.toFixed(1)}, worst ${times.at(-1).toFixed(0)}), ${counts.entity - (before.entity ?? 0)} moves, ${blocked} stuck`)
    if (slow > 35) problems.push(`part ${i + 1}: ticks of ${slow.toFixed(0)} ms`)
    if (blocked > 6) problems.push(`part ${i + 1}: ${blocked} stuck`)
  }
  if (missing.size) console.log(`${version} has no model of: ${[...missing].join(', ')}`)
  for (const p of new Set(problems)) console.log('PROBLEM', p)
  console.log(`${version} ${scene}: ${problems.length ? 'failed' : 'played'}`)
  process.exit(problems.length ? 1 : 0)
}
run()
