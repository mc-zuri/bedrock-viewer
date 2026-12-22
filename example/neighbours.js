// What a server puts in the states of redstone dust and chorus plants from their neighbours, from 1.26.60 on: a dust's
// connections (redstone_<side>: none, side or up), a chorus plant's (minecraft:connection_<side>, up and down too).
// Before, no state says a dust's (the viewer works them out, by the same rule: prismarine-viewer's models.js), and a
// chorus plant is drawn unconnected.
const SIDES = { north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0] }

// what gives or takes a signal beside a dust (a repeater only along its axis)
const REDSTONE = /^(redstone_wire|(unlit_)?redstone_torch|redstone_block|lever|.*_button|.*pressure_plate|daylight_detector.*|target|trapped_chest|tripwire_hook|lectern|detector_rail|(un)?powered_comparator|.*sculk_sensor)$/

function takesRedstone (block, side) {
  if (!block) return false
  if (/^(un)?powered_repeater$/.test(block.name)) {
    return /north|south/.test(block.props['minecraft:cardinal_direction']) === /north|south/.test(side)
  }
  return REDSTONE.test(block.name)
}

// at(dx, dy, dz): the block there from the one asked about, { name, props, solid (a whole opaque block) }, or null
function dustStates (at) {
  const props = {}
  for (const [side, [dx, dz]] of Object.entries(SIDES)) {
    const next = at(dx, 0, dz)
    let to = 'none'
    if (takesRedstone(next, side)) to = 'side'
    else if (next?.solid) {
      if (!at(0, 1, 0)?.solid && at(dx, 1, dz)?.name === 'redstone_wire') to = 'up'
    } else if (at(dx, -1, dz)?.name === 'redstone_wire') to = 'side'
    props['redstone_' + side] = to
  }
  return props
}

function chorusStates (at) {
  const props = {}
  for (const [side, [dx, dy, dz]] of Object.entries({ up: [0, 1, 0], down: [0, -1, 0], north: [0, 0, -1], east: [1, 0, 0], south: [0, 0, 1], west: [-1, 0, 0] })) {
    const name = at(dx, dy, dz)?.name
    props['minecraft:connection_' + side] = name === 'chorus_plant' || name === 'chorus_flower' || (side === 'down' && name === 'end_stone') ? 1 : 0
  }
  return props
}

// block name -> its states from its neighbours
module.exports = { redstone_wire: dustStates, chorus_plant: chorusStates }
