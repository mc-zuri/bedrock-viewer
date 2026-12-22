// The air of a scene that asks for one (its `atmosphere`): a sky with a sun, a moon, stars and clouds, a sea to the
// horizon round the scene's square, sunlight with shadows, fog, warm light round its lamps and fires, all by the hour;
// and what a story does with it: explosions' flashes, lightning, a beacon's beam, the camera shaken. It is made of
// lights and meshes put in the viewer's scene, and leaves the viewer as it is.
//
//   const air = createAtmosphere(viewer, renderer, { size: { x, z }, sea, lights: [{ x, y, z, color, power }], hour })
//   air.listen(socket)            // air, hour, flash, lightning, beam, shake, lamp, debris, topple
//   air.update(dt, target)        // every frame, after viewer.update(), before the render
//   air.after()                   // after the render (the camera back from its shake)
/* global THREE */
const { createRubble } = require('./rubble')

// The hours, in the order the night goes: a number of the list, or between two of them. sun: [height over the horizon,
// round from the west (0) to the east (180)], in degrees; light: where the light comes from (the sun, or the moon)
const HOURS = {
  day: { sun: [48, 40], zenith: '#3f7fd0', horizon: '#a9d2ee', glow: '#fff3d0', key: '#fff2d8', keyLight: 0.75, ambient: '#a9b8c8', fog: 0.0016, stars: 0, night: 0, clouds: '#ffffff' },
  golden: { sun: [15, 14], zenith: '#4a6fae', horizon: '#f5b878', glow: '#ffb050', key: '#ffb26a', keyLight: 0.95, ambient: '#8d8794', fog: 0.0022, stars: 0, night: 0.35, clouds: '#ffd9b0' },
  sunset: { sun: [3, 8], zenith: '#30406f', horizon: '#ec6a3c', glow: '#ff6a28', key: '#ff7a44', keyLight: 0.75, ambient: '#665f7c', fog: 0.0028, stars: 0.15, night: 0.7, clouds: '#e88a6a' },
  dusk: { sun: [-9, 4], zenith: '#161d3f', horizon: '#54406a', glow: '#8a3a4a', key: '#7d86c8', keyLight: 0.3, ambient: '#3f4468', fog: 0.0034, stars: 0.6, night: 0.95, clouds: '#4a4468' },
  night: { sun: [-40, 0], zenith: '#070c1e', horizon: '#16233f', glow: '#16233f', key: '#9db4f0', keyLight: 0.62, ambient: '#3d4a72', fog: 0.0036, stars: 1, night: 1, clouds: '#26314f' },
  black: { sun: [-40, 90], zenith: '#0a0509', horizon: '#33121a', glow: '#4a1218', key: '#b87a88', keyLight: 0.5, ambient: '#46343f', fog: 0.0052, stars: 0.12, night: 1, clouds: '#2a1218' },
  first: { sun: [-5, 176], zenith: '#26335e', horizon: '#c77a72', glow: '#ff9a6a', key: '#a9a0d0', keyLight: 0.34, ambient: '#565a7c', fog: 0.0034, stars: 0.4, night: 0.9, clouds: '#a06a7a' },
  sunrise: { sun: [7, 172], zenith: '#4d74b4', horizon: '#ffc58a', glow: '#f0a050', key: '#ffc27c', keyLight: 0.95, ambient: '#86849a', fog: 0.0024, stars: 0, night: 0.4, clouds: '#ffd0b0' },
  morning: { sun: [24, 160], zenith: '#4a8ad8', horizon: '#c4e0f0', glow: '#ffe8b8', key: '#ffe6bc', keyLight: 0.85, ambient: '#9ca6b4', fog: 0.0016, stars: 0, night: 0.05, clouds: '#fff6ea' }
}
const ORDER = Object.keys(HOURS)
const MOON = new THREE.Vector3(-0.45, 0.62, 0.5).normalize()
const LAMPS = 14 // the lamps lit at once: those nearest what the camera looks at
const FLASHES = 3
const SHADOW_REACH = 96

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
`
const SKY = `
uniform vec3 zenith; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sun; uniform vec3 moon; uniform float stars; uniform float time; uniform float bolt;
vec3 skyColor(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 c = mix(horizon, zenith, pow(smoothstep(0.0, 0.75, up), 0.55));
  float s = max(dot(d, sun), 0.0);
  float low = 1.0 - smoothstep(0.0, 0.45, up);
  c += glow * (pow(s, 5.0) * 0.45 * low + pow(s, 60.0) * 0.5);
  return c + vec3(0.55, 0.6, 0.8) * bolt;
}
`
const DOME = `
varying vec3 vDir;
${NOISE}${SKY}
// a square in the sky, as the game's sun and moon are: how far within it (1: in it)
float square(vec3 d, vec3 at, float size) {
  vec3 r = normalize(cross(vec3(0.0, 0.0, 1.0), at)); vec3 u = cross(at, r);
  if (dot(d, at) < 0.0) return 0.0;
  vec2 p = abs(vec2(dot(d, r), dot(d, u)));
  return step(max(p.x, p.y), size);
}
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyColor(d);
  if (d.y > -0.05) {
    vec3 a = abs(d); vec2 q = a.y > a.x && a.y > a.z ? d.xz / a.y : a.x > a.z ? d.yz / a.x + 7.0 : d.xy / a.z + 13.0;
    vec2 cell = floor(q * 90.0); float h = hash(cell);
    vec2 f = abs(fract(q * 90.0) - 0.5);
    float star = step(0.985, h) * step(max(f.x, f.y), 0.12 + 0.16 * fract(h * 91.0)) * (0.6 + 0.4 * sin(time * (1.0 + 3.0 * fract(h * 37.0)) + h * 50.0));
    c += vec3(0.85, 0.9, 1.0) * star * stars * smoothstep(0.0, 0.25, d.y);
  }
  c = mix(c, vec3(1.0, 0.97, 0.86), square(d, sun, 0.055) * smoothstep(-0.06, 0.0, d.y));
  float m = square(d, moon, 0.045);
  if (m > 0.0) { vec2 p = floor(vec2(dot(d, vec3(0.7, 0.0, 0.7)), d.y) * 90.0); c = mix(c, vec3(0.86, 0.9, 0.98) - 0.14 * step(0.65, hash(p)), min(1.0, stars * 1.6)); }
  gl_FragColor = vec4(c, 1.0);
}`

const hourOf = name => typeof name === 'number' ? name : Math.max(0, ORDER.indexOf(name))

// a uniform for each colour of the sky, shared by what is drawn with it
function skyUniforms () {
  const c = () => ({ value: new THREE.Color() })
  return { zenith: c(), horizon: c(), glow: c(), sun: { value: new THREE.Vector3(0, 1, 0) }, moon: { value: MOON }, stars: { value: 0 }, time: { value: 0 }, bolt: { value: 0 } }
}

function createAtmosphere (viewer, renderer, { size, sea, lights = [], hour = 'day' }) {
  const { scene, camera, ambientLight, directionalLight: key } = viewer
  const sky = skyUniforms()
  const now = { t: hourOf(hour), from: hourOf(hour), to: hourOf(hour), at: 1, seconds: 1 }
  const middle = { x: size.x / 2, z: size.z / 2 }
  scene.background = null
  scene.fog = new THREE.FogExp2('#ffffff', 0.002)
  camera.far = 2400
  camera.updateProjectionMatrix()

  // ---- the sky, the sea and the clouds ----
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 48, 24), new THREE.ShaderMaterial({
    uniforms: sky,
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: DOME,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false
  }))
  dome.renderOrder = -10
  dome.frustumCulled = false

  const water = new THREE.Mesh(new THREE.PlaneGeometry(3600, 3600).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...sky, key: { value: new THREE.Color() }, bounds: { value: new THREE.Vector2(size.x, size.z) } },
    vertexShader: 'varying vec3 vPos; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
varying vec3 vPos; uniform vec3 key; uniform vec2 bounds;
${NOISE}${SKY}
void main() {
  // (seen over the scene's own water only at its edges, more the nearer the edge)
  vec2 inside = min(vPos.xz, bounds - vPos.xz);
  float alpha = 1.0 - smoothstep(0.0, 13.0, min(inside.x, inside.y));
  if (alpha <= 0.0) discard;
  vec3 v = vPos - cameraPosition; float dist = length(v); v /= dist;
  vec2 p = floor(vPos.xz * 2.0) / 2.0;
  float near = 1.0 / (1.0 + dist * 0.012);
  float a = noise(p * 0.35 + time * vec2(0.5, 0.3)) + noise(p * 0.8 - time * vec2(0.4, 0.6)) * 0.5;
  float b = noise(p * 0.35 + 31.0 - time * vec2(0.3, 0.5)) + noise(p * 0.8 + 17.0 + time * vec2(0.6, 0.2)) * 0.5;
  vec3 n = normalize(vec3((a - 0.75) * 0.32 * near, 1.0, (b - 0.75) * 0.32 * near));
  vec3 r = reflect(v, n); r.y = abs(r.y);
  float fresnel = 0.12 + 0.88 * pow(1.0 - max(dot(-v, n), 0.0), 4.0);
  vec3 deep = vec3(0.10, 0.27, 0.52) * (0.25 + key * 0.9);
  vec3 c = mix(deep, skyColor(r), fresnel);
  c += glow * pow(max(dot(r, sun), 0.0), 220.0) * 1.6 * smoothstep(-0.05, 0.04, sun.y);
  c += vec3(0.5, 0.6, 0.8) * pow(max(dot(r, moon), 0.0), 300.0) * stars;
  c = mix(c, skyColor(vec3(v.x, 0.0, v.z)), smoothstep(400.0, 1700.0, dist));
  gl_FragColor = vec4(c, alpha);
}`,
    transparent: true,
    depthWrite: false
  }))
  water.position.set(middle.x, sea + 0.92, middle.z)
  water.renderOrder = 2

  const cloudMaterial = layer => new THREE.ShaderMaterial({
    uniforms: { ...sky, tint: { value: new THREE.Color() }, layer: { value: layer } },
    vertexShader: 'varying vec3 vPos; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vPos = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `
varying vec3 vPos; uniform vec3 tint; uniform float layer;
${NOISE}${SKY}
void main() {
  vec2 cell = floor((vPos.xz + vec2(time * 1.6, 0.0)) / 12.0);
  float n = noise(cell * 0.16) * 0.65 + noise(cell * 0.43 + 9.0) * 0.35;
  if (n < 0.56 + layer * 0.012) discard;
  vec3 v = vPos - cameraPosition; float dist = length(v.xz);
  float s = pow(max(dot(normalize(v), sun), 0.0), 6.0);
  vec3 c = tint * (0.74 + layer * 0.07) + glow * s * 0.45 + vec3(0.4, 0.45, 0.6) * bolt;
  gl_FragColor = vec4(c, 0.34 * (1.0 - smoothstep(350.0, 1100.0, dist)));
}`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  })
  const clouds = [0, 1, 2, 3].map(layer => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400).rotateX(-Math.PI / 2), cloudMaterial(layer))
    mesh.position.set(middle.x, 134 + layer * 1.3, middle.z)
    mesh.renderOrder = 3
    return mesh
  })
  scene.add(dome, water, ...clouds)

  // ---- the sunlight and its shadows ----
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  key.shadow.mapSize.set(4096, 4096)
  Object.assign(key.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 520 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.bias = -0.0008
  key.shadow.normalBias = 0.06
  scene.add(key.target)
  viewer.world.material.needsUpdate = true
  // (what is drawn of a block's texture casts the shadow, not its whole face)
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide })

  // ---- the lamps ----
  const lamps = new Map(lights.map((l, i) => ['scene' + i, { pos: new THREE.Vector3(l.x, l.y, l.z), color: new THREE.Color(l.color), power: l.power, kind: l.kind, phase: i * 1.7 }]))
  const slots = Array.from({ length: LAMPS }, () => {
    const light = new THREE.PointLight('#ffffff', 0, 17, 1.5)
    scene.add(light)
    return { light, lamp: null, level: 0 }
  })
  const flashes = Array.from({ length: FLASHES }, () => {
    const light = new THREE.PointLight('#ffffff', 0, 40, 1.4)
    scene.add(light)
    return { light, power: 0, left: 0, seconds: 1 }
  })
  // each lamp's halo, seen from afar
  const MAX_HALOS = 1024
  const halo = new THREE.BufferGeometry()
  for (const [name, n] of [['position', 3], ['color', 3], ['size', 1]]) halo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(MAX_HALOS * n), n).setUsage(THREE.DynamicDrawUsage))
  const halos = new THREE.Points(halo, new THREE.ShaderMaterial({
    uniforms: { height: { value: 1 }, level: { value: 1 } },
    vertexShader: 'attribute vec3 color; attribute float size; varying vec3 vColor; uniform float height; void main() { vColor = color; vec4 p = modelViewMatrix * vec4(position, 1.0); p.xyz *= 1.0 - 0.9 / max(length(p.xyz), 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(size * height / -p.z, 2.0, 260.0); }',
    fragmentShader: 'varying vec3 vColor; uniform float level; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.6); gl_FragColor = vec4(vColor * a * level, 1.0); }',
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }))
  halos.frustumCulled = false
  halos.renderOrder = 4
  scene.add(halos)

  // ---- a beacon's beam ----
  const beamMaterial = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
  const beam = new THREE.Group()
  const beams = [[0.35, '#ffffff', 0.9], [0.8, '#9fe8ff', 0.35], [1.8, '#4fb8ff', 0.12]].map(([w, color, opacity]) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 700, w).translate(0, 350, 0), beamMaterial(color, opacity))
    mesh.userData.opacity = opacity
    beam.add(mesh)
    return mesh
  })
  beam.visible = false
  beam.renderOrder = 5
  scene.add(beam)
  const beamLight = { level: 0, to: 0, seconds: 1 }

  // ---- stones thrown, and towers going over ----
  const rubble = createRubble(viewer)

  const shake = { power: 0, left: 0, seconds: 1, offset: new THREE.Vector3() }
  const bolt = { left: 0 }
  const focus = new THREE.Vector3()
  let frame = 0
  let time = 0
  const state = {}
  const a = new THREE.Color()

  // the hour's colours and numbers, between the two hours it is between
  function blend () {
    const i = Math.min(ORDER.length - 2, Math.floor(now.t))
    const [p, q, k] = [HOURS[ORDER[i]], HOURS[ORDER[i + 1]], now.t - i]
    for (const name of ['zenith', 'horizon', 'glow', 'key', 'ambient', 'clouds']) (state[name] ??= new THREE.Color()).set(p[name]).lerp(a.set(q[name]), k)
    for (const name of ['keyLight', 'fog', 'stars', 'night']) state[name] = p[name] + (q[name] - p[name]) * k
    const [up, round] = [0, 1].map(j => (p.sun[j] + (q.sun[j] - p.sun[j]) * k) * Math.PI / 180)
    sky.sun.value.set(-Math.cos(up) * Math.cos(round), Math.sin(up), Math.cos(up) * Math.sin(round) * 0.8 + 0.12).normalize()
    // the light from the sun while it is up (never quite level, or everything is in shadow), else from the moon
    const day = Math.max(0, Math.min(1, (up * 180 / Math.PI + 7) / 7))
    const from = sky.sun.value.clone()
    from.y = Math.max(from.y, 0.2)
    state.from = (day > 0.5 ? from : MOON.clone()).normalize()
    state.dip = Math.min(1, Math.abs(day - 0.5) * 2) // (dark as it changes over)
    for (const name of ['zenith', 'horizon', 'glow']) sky[name].value.copy(state[name])
    sky.stars.value = state.stars
  }

  function light () {
    ambientLight.color.copy(state.ambient)
    if (bolt.left > 0) ambientLight.color.lerp(a.set('#cfd8ff'), sky.bolt.value)
    key.color.copy(state.key)
    key.intensity = state.keyLight * state.dip
    // (the shadows' square moves in steps, so that they do not crawl)
    const x = Math.round(focus.x / 16) * 16
    const z = Math.round(focus.z / 16) * 16
    key.target.position.set(x, 24, z)
    key.position.copy(state.from).multiplyScalar(260).add(key.target.position)
    key.target.updateMatrixWorld()
    scene.fog.color.copy(state.horizon).lerp(state.zenith, 0.25)
    scene.fog.density = state.fog
    water.material.uniforms.key.value.copy(state.key).multiplyScalar(state.keyLight)
    for (const c of clouds) c.material.uniforms.tint.value.copy(state.clouds)
  }

  const positionOf = lamp => {
    if (lamp.entity === undefined) return lamp.pos
    const mesh = viewer.entities.entities[lamp.entity]
    if (!mesh) { if (lamp.met) lamp.gone = true; return null }
    lamp.met = true
    return lamp.pos.copy(mesh.position).setY(mesh.position.y + (lamp.up ?? 1.6))
  }

  // how much a lamp's light would be seen, the least the most: near the camera or what it looks at, before it. One
  // within walls (inner) counts only from close by
  const ahead = new THREE.Vector3()
  const toLamp = new THREE.Vector3()
  function scoreOf (lamp, p) {
    const far = toLamp.copy(p).sub(camera.position).length()
    const behind = far > 14 && toLamp.dot(ahead) < far * 0.35
    return (Math.min(p.distanceTo(focus) + 8, far) + (behind ? 60 : 0) + (lamp.kind === 'inner' && far > 16 ? 80 : 0)) / Math.sqrt(lamp.power)
  }

  function lightLamps (dt) {
    camera.getWorldDirection(ahead)
    const seen = []
    let n = 0
    for (const [key, lamp] of lamps) {
      const p = positionOf(lamp)
      if (lamp.gone) lamps.delete(key)
      if (!p) continue
      const flicker = 0.9 + 0.1 * Math.sin(time * 7 + lamp.phase) * Math.sin(time * 3.1 + lamp.phase * 2)
      if (n < MAX_HALOS) {
        halo.attributes.position.setXYZ(n, p.x, p.y, p.z)
        halo.attributes.color.setXYZ(n, lamp.color.r * flicker, lamp.color.g * flicker, lamp.color.b * flicker)
        halo.attributes.size.setX(n++, 1.7 * Math.sqrt(lamp.power))
      }
      lamp.flicker = flicker
      if (lamp.kind === 'glow') continue
      lamp.score = scoreOf(lamp, p)
      seen.push(lamp)
    }
    halo.setDrawRange(0, n)
    for (const name in halo.attributes) halo.attributes[name].needsUpdate = true
    halos.material.uniforms.level.value = 0.12 + 0.75 * state.night
    halos.material.uniforms.height.value = renderer.domElement.height * 0.9
    seen.sort((p, q) => p.score - q.score)
    const best = new Set(seen.slice(0, LAMPS))
    for (const slot of slots) {
      if (slot.lamp && !best.delete(slot.lamp)) slot.leaving = true
    }
    const wanting = [...best]
    for (const slot of slots) {
      if (slot.leaving || !slot.lamp) {
        slot.level = Math.max(0, slot.level - dt * 4)
        if (slot.level === 0) { slot.lamp = wanting.shift() ?? null; slot.leaving = false }
      } else slot.level = Math.min(1, slot.level + dt * 3)
      if (slot.lamp) {
        slot.light.position.copy(slot.lamp.pos)
        slot.light.color.copy(slot.lamp.color)
        slot.light.distance = 13 + slot.lamp.power * 5
        slot.light.intensity = slot.level * slot.lamp.flicker * Math.min(1.5, slot.lamp.power) * (0.2 + 1.1 * state.night)
      } else slot.light.intensity = 0
    }
    for (const f of flashes) {
      f.left = Math.max(0, f.left - dt)
      f.light.intensity = f.power * (f.left / f.seconds) ** 2
    }
  }

  // the entities in the hour's light and that of the lamps near them (their shader knows none of the scene's lights):
  // the light their model has set this frame, tinted
  const tint = new THREE.Color()
  function lightEntities () {
    const dayLight = tint.clone().copy(state.ambient).multiplyScalar(1.15).add(a.copy(state.key).multiplyScalar(state.keyLight * state.dip * 0.5))
    if (sky.bolt.value) dayLight.lerp(a.set('#dfe6ff'), sky.bolt.value)
    const lit = [...slots, ...flashes].filter(s => s.light.intensity > 0.01)
    for (const mesh of Object.values(viewer.entities.entities)) {
      if (!mesh.bedrock) continue
      tint.copy(dayLight)
      for (const { light } of lit) {
        const d = light.position.distanceTo(mesh.position)
        if (d < light.distance) tint.add(a.copy(light.color).multiplyScalar(light.intensity * (1 - d / light.distance) ** 1.5 * 0.6))
      }
      tint.setRGB(Math.min(1.25, tint.r), Math.min(1.25, tint.g), Math.min(1.25, tint.b))
      tintModel(mesh.bedrock)
    }
    const particles = viewer.entities.bedrock?.particles
    if (particles) particles.light = Math.min(1, dayLight.r * 0.3 + dayLight.g * 0.6 + dayLight.b * 0.1 + 0.15)
  }
  function tintModel (model) {
    for (const layer of model.layers.values()) {
      for (const { uniforms } of layer.materials.values()) uniforms.LIGHT.value.multiply(tint3.set(tint.r, tint.g, tint.b))
    }
    for (const entry of model.attachments.slots.values()) if (entry.model) tintModel(entry.model)
  }
  const tint3 = new THREE.Vector3()

  const air = {
    lamps,
    // the hour changing to another (its name, or its number in the list) over some seconds, through those between
    setHour (to, seconds = 0) {
      Object.assign(now, { from: now.t, to: hourOf(to), at: seconds ? 0 : 1, seconds: seconds || 1 })
      if (!seconds) now.t = now.to
    },
    flash ({ pos, color = '#ffb060', power = 3, seconds = 0.6, reach = 40 }) {
      const f = flashes.reduce((p, q) => p.left <= q.left ? p : q)
      f.light.position.set(pos.x, pos.y, pos.z)
      f.light.color.set(color)
      f.light.distance = reach
      Object.assign(f, { power, seconds, left: seconds })
    },
    lightning () { bolt.left = 0.7 },
    // the beam from a position up (seconds: to its full light, or to none with on false)
    beam ({ pos, on, seconds = 1 }) {
      if (pos) beam.position.set(pos.x, pos.y, pos.z)
      Object.assign(beamLight, { to: on ? 1 : 0, seconds: seconds || 0.001 })
      const at = { pos: beam.position.clone(), color: new THREE.Color('#9fe0ff'), power: 1.2, phase: 0 }
      if (on) lamps.set('beam', at)
      else lamps.delete('beam')
    },
    shake ({ power = 0.4, seconds = 0.6 }) {
      if (shake.left / shake.seconds * shake.power > power) return
      Object.assign(shake, { power, seconds, left: seconds })
    },
    // a lamp put somewhere or on an entity (off: taken away)
    lamp ({ key, off, pos, entity, up, color = '#ffa54a', power = 1, kind }) {
      if (off) lamps.delete(key)
      else lamps.set(key, { pos: new THREE.Vector3(pos?.x, pos?.y, pos?.z), entity, up, color: new THREE.Color(color), power, kind, story: true, phase: lamps.size * 1.3 })
    },
    // as the scene was, at an hour: a story's lights, beam and stones away
    air ({ hour }) {
      if (hour) air.setHour(hour)
      for (const [key, lamp] of lamps) if (lamp.story) lamps.delete(key)
      air.beam({ on: false, seconds: 0 })
      beamLight.level = 0
      rubble.clear()
      shake.left = bolt.left = 0
    },
    debris: data => rubble.throw(data),
    topple: data => rubble.topple(data),
    listen (socket) {
      socket.on('hour', ({ hour, seconds }) => air.setHour(hour, seconds))
      for (const name of ['air', 'flash', 'lightning', 'beam', 'shake', 'lamp', 'debris', 'topple']) socket.on(name, data => air[name](data ?? {}))
    },
    update (dt, target) {
      frame++
      time += dt
      focus.copy(target)
      sky.time.value = time
      if (now.at < 1) {
        now.at = Math.min(1, now.at + dt / now.seconds)
        now.t = now.from + (now.to - now.from) * now.at * now.at * (3 - 2 * now.at)
      }
      bolt.left = Math.max(0, bolt.left - dt)
      sky.bolt.value = bolt.left > 0 ? Math.max(0, Math.sin(bolt.left * 22)) * bolt.left * 0.9 : 0
      blend()
      light()
      lightLamps(dt)
      lightEntities()
      rubble.update(dt)
      dome.position.copy(camera.position)
      const step = dt / beamLight.seconds
      beamLight.level += Math.max(-step, Math.min(step, beamLight.to - beamLight.level))
      beam.visible = beamLight.level > 0
      beam.rotation.y = time * 0.6
      for (const mesh of beams) mesh.material.opacity = mesh.userData.opacity * beamLight.level * (0.92 + 0.08 * Math.sin(time * 5))
      // the shadows, a few times a second (their map is most of a frame's work); the sections come since then cast them
      if (frame % 5 === 0) {
        depth.map = viewer.world.material.map
        for (const mesh of Object.values(viewer.world.sectionMeshs)) {
          if (mesh.receiveShadow) continue
          mesh.castShadow = mesh.receiveShadow = true
          mesh.customDepthMaterial = depth
        }
        for (const mesh of Object.values(viewer.entities.entities)) {
          if (!mesh.bedrock || mesh.userData.shadows === frame - frame % 40) continue
          mesh.userData.shadows = frame - frame % 40
          mesh.traverse(o => { if (o.isMesh) o.castShadow = !o.material.transparent })
        }
        if (depth.map) renderer.shadowMap.needsUpdate = true
      }
      shake.left = Math.max(0, shake.left - dt)
      const s = shake.power * (shake.left / shake.seconds) ** 2
      shake.offset.set(Math.sin(time * 61) * s, Math.sin(time * 73 + 1) * s, Math.sin(time * 67 + 2) * s)
      camera.position.add(shake.offset)
    },
    after () { camera.position.sub(shake.offset) }
  }
  blend()
  return air
}

module.exports = { createAtmosphere, HOURS: ORDER }
