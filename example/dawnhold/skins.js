// The people of Dawnhold's own clothes: skins painted here, 64 by 64 pixels as a player's, so that its garrison reads
// as one from afar. Steve and Alex are the version's own.
const { encodeSkin } = require('prismarine-viewer/viewer/lib/bedrock/entity/skinData')

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const FACES = [
  { skin: '#e0ac86', hair: '#4a2f1b', eyes: '#3b5b8c' },
  { skin: '#a86f4a', hair: '#1d1512', eyes: '#3a2416' },
  { skin: '#f0c8a8', hair: '#b5682c', eyes: '#3f7a4a' },
  { skin: '#7a4a30', hair: '#141011', eyes: '#2b1a12' }
]

function paint ({ skin, hair, eyes }, { cloth, trim, sleeve, legs, boots, belt, hood, star }) {
  const data = Buffer.alloc(64 * 64 * 4)
  let seed = 7
  const noise = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return (seed / 0x7fffffff - 0.5) * 22 }
  const dot = (x, y, color) => {
    const n = noise()
    rgb(color).forEach((v, i) => { data[(y * 64 + x) * 4 + i] = Math.max(0, Math.min(255, v + n)) })
    data[(y * 64 + x) * 4 + 3] = 255
  }
  const box = (x, y, w, h, color) => { for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) dot(x + i, y + j, color) }
  // the head: skin, hair over it and round the back, a face
  box(0, 0, 32, 16, skin)
  box(8, 0, 8, 8, hair); box(0, 8, 8, 4, hair); box(16, 8, 8, 4, hair); box(24, 8, 8, 6, hair); box(8, 8, 8, 2, hair)
  for (const x of [9, 14]) dot(x, 12, '#ffffff')
  for (const x of [10, 13]) dot(x, 12, eyes)
  box(10, 14, 4, 1, '#9a5a48')
  if (hood) { box(40, 0, 8, 8, hood); for (const x of [32, 48, 56]) box(x, 8, 8, 8, hood); box(40, 8, 8, 2, hood); box(40, 10, 1, 6, hood); box(47, 10, 1, 6, hood) }
  // the body: a tabard with a trim, a belt, a star on the chest
  box(16, 16, 24, 16, cloth)
  for (const x of [20, 27, 32, 39]) box(x, 20, 1, 12, trim)
  box(16, 28, 24, 1, belt)
  if (star) for (const [x, y] of [[23, 22], [24, 22], [22, 23], [23, 23], [24, 23], [25, 23], [23, 24], [24, 24]]) dot(x, y, star)
  // arms and legs, right and left
  for (const [x, y] of [[40, 16], [32, 48]]) { box(x, y, 16, 16, sleeve); box(x, y + 4, 16, 3, cloth); box(x, y + 13, 16, 3, skin) }
  for (const [x, y] of [[0, 16], [16, 48]]) { box(x, y, 16, 16, legs); box(x, y + 12, 16, 4, boots) }
  return encodeSkin({ skin_data: { width: 64, height: 64, data }, skin_resource_pack: '{"geometry":{"default":"geometry.humanoid.custom"}}', arm_size: 'wide' })
}

const SOLDIER = { cloth: '#2b4fa8', trim: '#e8e4d8', sleeve: '#8d929c', legs: '#4b4f5c', boots: '#3a2a1e', belt: '#6b4a28', star: '#ffd34a' }
const ARCHER = { cloth: '#1f6f73', trim: '#164c50', sleeve: '#7a5a3a', legs: '#5a4630', boots: '#33241a', belt: '#3a2a1c', hood: '#1a5a5e' }
const RIDER = { cloth: '#a8342e', trim: '#ffd34a', sleeve: '#8d929c', legs: '#3f3a44', boots: '#2a1c14', belt: '#6b4a28', star: '#ffd34a' }

const skins = {}
for (const [name, look] of Object.entries({ soldier: SOLDIER, archer: ARCHER, rider: RIDER })) skins[name] = FACES.map(face => paint(face, look))

module.exports = { skins }
