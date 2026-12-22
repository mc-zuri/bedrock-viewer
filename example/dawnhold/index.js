// The Long Night of Dawnhold: its world (./world.js) and its story (./story.js), one night from sunset to sunrise
const { Vec3 } = require('vec3')
const { build } = require('./world')
const { story } = require('./story')

function dawnhold (world) {
  const W = build(world)
  return {
    center: new Vec3(150, 30, 112),
    radius: 120,
    camera: { x: 236, y: 26, z: 236 },
    atmosphere: { size: W.size, sea: W.sea, lights: W.lights, hour: 'golden' },
    story: d => story(d, W),
    surface: W.stand
  }
}

module.exports = { dawnhold }
