// The example's scenes (scenes.js builds them), by name and title, as the page lists them;
// since: the first Bedrock version that has what a scene is made of
const SCENES = [
  { name: 'dawnhold', title: 'The Long Night of Dawnhold (a siege from sunset to sunrise)', since: '1.16.201' },
  { name: 'showcase', title: 'Showcase: The Heart of Oakvale (a story across nine biomes)' },
  { name: 'landscape', title: 'Landscape' },
  { name: 'gallery', title: 'Every block' },
  { name: 'states', title: 'Every state of (regex)' },
  { name: 'connected', title: 'Fences, panes, walls, stairs' },
  { name: 'blockEntities', title: 'Block entities: beds, heads, signs, banners' },
  { name: 'containers', title: 'Chests, shulker boxes and doors, opening and shutting' },
  { name: 'redstone', title: 'Redstone dust and pistons' },
  { name: 'entities', title: 'Entities, armor, held and dropped items, particles' },
  { name: 'bedrockOnly', title: 'Bedrock-only blocks' }
]

const numbers = version => version.replace(/^bedrock_/, '').split('.').map(Number)

// whether a version ('bedrock_1.16.201') can show a scene of the list
function shows (version, { since }) {
  if (!since) return true
  const [a, b] = [numbers(version), numbers(since)]
  const i = [0, 1, 2].find(i => (a[i] ?? 0) !== (b[i] ?? 0))
  return i === undefined || (a[i] ?? 0) > (b[i] ?? 0)
}

module.exports = { SCENES, shows }
