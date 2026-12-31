// The hub: a brick warehouse with garage doors and stands, placed by shared/hubLayout.js.
//
// Draw calls: the shell (floor, roof, steel), the brick walls, six blocks of stands, three things that
// turn, signs, leaderboards, lights and glow. No lamps are real lights: their pools on the floor and
// walls, and the colour round every stand, are baked into the vertices once.
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, RepeatWrapping, SRGBColorSpace, Color } from 'three'
import { HUB_BAYS, HUB_H, HUB_PROPS, HUB_STANDS } from '../shared/hubLayout.js'
import { eventNow } from '../shared/offers.js'
import { COARSE_POINTER, HUB_BOARDS } from '../config.js'
import { buildBoards, buildSigns } from './hubSigns.js'
import * as ST from './hubStands.js'
import { detail, Kit, solidMaterial } from './kit.js'

const PI = Math.PI
const H = PI / 2
const STEEL = '#5b4740'
const GREEN = '#35f07f'
const RED = '#ff3f45'
const RINGS = { crate: '#ff9d14', showcase: '#35f07f', class: '#ffa52e', weapons: '#2fd0ff', spin: '#35f07f', shop: '#ff3d6e', event: '#35d6ff', packs: '#ff5ff0' }
const byId = Object.fromEntries(HUB_STANDS.map((s) => [s.id, s]))

// Hanging lamps [x, z] and tubes under the roof [x, z, length]
const LAMPS = [[-12.8, -8.4], [-6, -7.4], [0, -7.4], [6, -7.4], [12.8, -8.4], [-12.6, -1.6], [-4.6, -0.6], [4.6, -0.6], [12.6, -1.6], [-11.6, 6.4], [-5.4, 5.2], [5.4, 5.2], [11.6, 6.4], [-5, 10.6], [0, 9.6], [5, 10.6]]
const TUBES = [[-9, -4.4, 3], [0, -4.4, 3], [9, -4.4, 3], [-9, 3, 3], [0, 2.4, 3], [9, 3, 3]]

// The light at a point, as a factor per colour
const col = new Color()
const spill = HUB_STANDS.filter((s) => s.ring).map((s) => ({ x: s.ring[0], z: s.ring[1], r: s.ring[2], c: new Color(RINGS[s.id]).convertLinearToSRGB() }))
for (const b of HUB_BAYS) spill.push({ x: b.x, z: b.z, r: 1.5, c: new Color(GREEN).convertLinearToSRGB() })
const out = [0, 0, 0]
function lightAt(x, y, z) {
  let l = 0
  for (const [a, b] of LAMPS) l += Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 9)
  l = 0.74 + 0.42 * Math.min(1.15, l) * Math.max(0.3, 1 - y / 10)
  if (y > 5.4) l *= Math.max(0.78, 1 - (y - 5.4) * 0.1)
  out[0] = l * 1.04
  out[1] = l
  out[2] = l * 0.95
  if (y < 4) for (const s of spill) {
    const d = Math.hypot(x - s.x, z - s.z) - s.r
    if (d > 2.6) continue
    const k = 0.42 * Math.max(0, 1 - Math.max(0, d) / 2.6) ** 2 * (1 - y / 4)
    out[0] += (s.c.r * 1.5 - 0.35) * k
    out[1] += (s.c.g * 1.5 - 0.35) * k
    out[2] += (s.c.b * 1.5 - 0.35) * k
  }
  return out
}
// Bakes that light into the colours of a finished geometry.
function bake(g) {
  const p = g.attributes.position
  const t = g.attributes.tone.array
  for (let i = 0; i < p.count; i++) {
    const l = lightAt(p.getX(i), p.getY(i), p.getZ(i))
    for (let k = 0; k < 3; k++) t[i * 3 + k] = Math.max(0, Math.min(255, t[i * 3 + k] * l[k]))
  }
  return g
}

export function* hubSteps(parent, layout) {
  const [x0, z0, x1, z1] = layout.bounds
  detail.low = COARSE_POINTER
  const root = new Group()
  root.name = 'hub'
  const add = (geo, material, cast = false, name = '') => {
    geo.computeBoundingSphere()
    const m = new Mesh(geo, material)
    m.castShadow = cast
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    m.name = name
    root.add(m)
    return m
  }

  // --- Shell ---------------------------------------------------------------------------------------------
  const shell = new Kit()
  shell.shade = 0
  shell.plane(x1 - x0, z1 - z0, '#3b2a20', { y: -0.012, rx: -H, gloss: 0 })
  roofAndWalls(shell, x0, z0, x1, z1)
  floor(shell, x0, z0, x1, z1)
  add(bake(shell.geometry('solid')), solidMaterial(), false, 'shell')
  add(brickWalls(x0, z0, x1, z1), brickMaterial(), false, 'brick')
  // Steel under the roof: thin and many, so always plain boxes
  detail.low = true
  const steel = new Kit()
  steel.shade = 0
  trusses(steel, x0, x1)
  detail.low = COARSE_POINTER
  lamps(steel)
  add(bake(steel.geometry('solid')), solidMaterial(), false, 'steel')
  yield

  // --- Stands, in six blocks ---------------------------------------------------------------------------------
  const kits = Array.from({ length: 6 }, () => new Kit())
  const near = (x, z) => kits[Math.max(0, Math.min(2, Math.floor(((x - x0) / (x1 - x0)) * 3))) + (z > 0.5 ? 3 : 0)]
  const place = (fn, x, z, a = 0, y = 0) => near(x, z).at(x, y, z, a, (k) => fn(k))
  const W = 0.02 // off the wall
  place(ST.classStand, x0 + W, -3.2, H)
  place(ST.classFoot, -15.3, -3.2, H)
  place(ST.weaponStand, x1 - W, -3.2, -H)
  place(ST.weaponFoot, 15.3, -3.2, -H)
  place(ST.spinStand, x0 + W, 7, H)
  place(ST.shopStand, x1 - W, 7, -H)
  place(ST.crateStand, -12.8, -10.2, 0.35)
  place(ST.showcaseFoot, 12.8, -10.2)
  // An event has the stand while it runs, else the next map is announced there.
  const event = eventNow(Date.now())
  place(event ? ST.eventFoot : ST.mapStand, -6, 7.2, event ? 2.6 : 2.15)
  place(ST.packFoot, 6, 7.2)
  for (const s of HUB_STANDS) if (HUB_BOARDS && s.id.startsWith('b-')) place(ST.boardFrame, s.solid[0][0], z1 - W, PI)
  if (HUB_BOARDS) place(ST.statue, 0, 12.1, PI)
  for (const b of HUB_BAYS) place(ST.bay, b.x, z0 + W)
  for (const [t, x, z, , , , a] of HUB_PROPS) place(ST.PROPS[t], x, z, a)
  kits.forEach((k, i) => add(k.geometry('solid'), solidMaterial(), true, 'stands' + i))
  yield
  // Figures and goods that turn slowly
  const turning = [[ST.brawler, -15.3, 0.4, -3.2, H, 0.35, 0], [ST.landlord, 12.8, 0.4, -10.2, -0.5, 0.3, 0], [ST.packShow, 6, 0, 7.2, 0, 0.6, 0.06], ...(event ? [[ST.winterShow, -6, 0, 7.2, 2.6, 0.4, 0]] : [])].map(([fn, x, y, z, a, speed, bob]) => {
    const k = new Kit()
    fn(k)
    const m = add(k.geometry('solid'), solidMaterial(), true, 'turning')
    m.position.set(x, y, z)
    m.rotation.y = a
    m.matrixAutoUpdate = true
    return { m, y, a, speed, bob }
  })
  detail.low = false
  let cls = 'brawler'

  // --- Signs and leaderboards -------------------------------------------------------------------------------------
  const dir = (a, d) => [Math.sin(a) * d, Math.cos(a) * d]
  const [mx, mz] = dir(2.15, 0.11)
  const [qx, qz] = dir(0.35, 0.82)
  const signs = buildSigns([
      ...HUB_BAYS.map((b) => ['play', b.x, 4.66, z0 + 0.42, 0]),
      ['crate', -12.8, 2.75, -10.2, 0.35, 1, true], ['q', -12.8 + qx, 1.11, -10.2 + qz, 0.35, 0.86],
      ['showcase', 12.8, 3.5, -10.2, -0.35, 1, true], ['class', x0 + 0.36, 4, -3.2, H], ['weapons', x1 - 0.24, 3.98, -3.2, -H],
      ['spin', x0 + 0.95, 3.95, 7, H], ['shop', x1 - 1.7, 3.75, 7, -H], event ? ['winter', -6, 3.05, 7.2, 2.6, 1, true] : ['map', -6 + mx, 1.62, 7.2 + mz, 2.15], ['packs', 6, 2.75, 7.2, -2.15, 1, true], ...(HUB_BOARDS ? [['week', 0, 0.68, 12.1 - 0.57, PI, 0.5]] : []),
    ])
  root.add(signs)
  const boards = buildBoards(HUB_STANDS.filter((s) => s.id.startsWith('b-')).map((s) => ({ id: s.id.slice(2), x: s.solid[0][0], y: 1.95, z: z1 - 0.26, a: PI, w: 2.7, h: 3.36 })), { x: 0, y: 0.42, z: 12.1 - 0.57, a: PI, w: 1.04, h: 0.125 })
  if (HUB_BOARDS) root.add(boards.mesh)

  // --- Lights that change, and glow ---------------------------------------------------------------------------------
  const L = new Light(3)
  const G = new Light(4)
  for (const id in RINGS) ringLight(L, G, ...byId[id].ring, RINGS[id])
  for (const [x, z] of LAMPS) L.disc(x, 5.27, z, 0.3, '#fff3cf', -1)
  // The beam on the showcase
  G.cone(12.8, 7.2, -10.2, 0.25, 0.42, 1.5, '#d9ffe6', 0.16, 0.02)
  const bays = HUB_BAYS.map((b) => {
    const from = [L.n, G.n]
    bayLight(L, G, b, z0, GREEN)
    return { b, from, to: [L.n, G.n], color: GREEN }
  })
  const lights = L.mesh(new MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: DoubleSide }), 'lights')
  const glow = G.mesh(new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false, fog: false, side: DoubleSide }), 'glow')
  glow.renderOrder = 5
  root.add(lights, glow)
  parent.add(root)

  return {
    rooms: { hub: root },
    seen: new Set(),
    look: () => false,
    still: 19, // half the width the shadow map must cover: nothing here moves, so it is drawn once
    boards: boards.draw,
    event,
    // The figure on the class stand wears what the player chose.
    setClass(id) {
      if (id === cls) return
      cls = id
      const k = new Kit()
      detail.low = COARSE_POINTER
      ST.classFigure(k, id)
      detail.low = false
      const m = turning[0].m
      m.geometry.dispose()
      m.geometry = k.geometry('solid')
    },
    // Doors: free and open ones are green, those being set up or closing are red
    setBays(list) {
      bays.forEach((q, i) => {
        const st = list[i]?.st ?? 'free'
        if (q.st !== st) (q.st = st), signs.swap(i, st === 'free' ? 'play' : st === 'open' ? 'join' : 'setup')
        const c = st === 'free' || st === 'open' ? GREEN : RED
        if (c === q.color) return
        q.color = c
        L.recolor(lights, q.from[0], q.to[0], c)
        G.recolor(glow, q.from[1], q.to[1], c)
      })
    },
    update(time) {
      for (const t of turning) {
        t.m.rotation.y = t.a + (t.bob ? time * t.speed : Math.sin(time * t.speed) * 0.55)
        if (t.bob) t.m.position.y = t.y + Math.sin(time * 1.5) * t.bob
      }
    },
  }
}

// --- Floor, roof, steel -------------------------------------------------------------------------------------------
function floor(k, x0, z0, x1, z1) {
  const T = 2
  const n = (x1 - x0) / T
  const m = (z1 - z0) / T
  const half = (T - 0.055) / 2
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    const c = ['#8a6448', '#825d43', '#90694d', '#7d5940'][(i * 7 + j * 5 + ((i * j) % 3)) % 4]
    // Four pieces per tile, so that the light can run across it
    for (const a of [-0.5, 0.5]) for (const b of [-0.5, 0.5]) k.plane(half, half, c, { x: x0 + (i + 0.5) * T + a * half, z: z0 + (j + 0.5) * T + b * half, rx: -H, gloss: 0.3 })
  }
}
function roofAndWalls(k, x0, z0, x1, z1) {
  const w = x1 - x0
  const d = z1 - z0
  for (let i = 0; i < 17; i++) for (let j = 0; j < 4; j++) k.plane(w / 17, d / 4, i % 2 ? '#8a6a5e' : '#7e5f54', { x: x0 + (i + 0.5) * (w / 17), y: HUB_H, z: z0 + (j + 0.5) * (d / 4), rx: H, gloss: 0 })
  // Concrete foot with a ledge, in pieces for the baked light
  const foot = (x, z, a, len) => {
    const n = Math.round(len / 2)
    for (let i = 0; i < n; i++) {
      const s = -len / 2 + (i + 0.5) * (len / n)
      const px = x + Math.cos(a) * s
      const pz = z - Math.sin(a) * s
      k.at(px, 0, pz, a, () => {
        for (let h = 0; h < 2; h++) k.plane(len / n, 0.95, h ? '#8d807b' : '#7b6f6a', { y: 0.475 + h * 0.95, z: 0.07, gloss: 0.1 })
        k.box(len / n, 0.1, 0.16, '#a3948e', { y: 1.92, z: 0.08, r: 0.02 })
      })
    }
  }
  foot(0, z0, 0, w), foot(0, z1, PI, w), foot(x0, 0, H, d), foot(x1, 0, -H, d)
  // Pillars
  const post = (x, z) => (k.box(0.5, HUB_H, 0.5, STEEL, { x, y: HUB_H / 2, z, r: 0.03 }), k.box(0.64, 0.3, 0.64, '#75605a', { x, y: 0.15, z, r: 0.03 }), k.box(0.6, 0.2, 0.6, '#75605a', { x, y: 5.9, z, r: 0.03 }))
  for (const x of [-16.8, -9.4, 9.4, 16.8]) for (const z of [-12.8, 12.8]) post(x, z)
  for (const x of [-16.8, 16.8]) for (const z of [-7.2, 3.5]) post(x, z)
  // High windows with bars
  const win = (x, z, a) => k.at(x, 6, z, a, () => {
    k.box(3, 1.7, 0.1, '#2b2220', { z: 0.05 })
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.plane(0.64, 0.72, (i + j) % 3 ? '#a9cbd8' : '#c3dfe8', { x: -1.05 + i * 0.7, y: -0.39 + j * 0.78, z: 0.11, glow: 0.75 })
  })
  win(-13, z0, 0), win(13, z0, 0), win(x0, 1.9, H), win(x1, 1.9, -H), win(-12.4, z1, PI), win(12.4, z1, PI)
  // Pipes and boxes
  for (const [y, r, c] of [[5.35, 0.07, '#2a2526'], [5.55, 0.045, '#7a3a26']]) {
    k.rod([x0, y, z0 + 0.16], [x1, y, z0 + 0.16], r, c), k.rod([x0, y, z1 - 0.16], [x1, y, z1 - 0.16], r, c)
    k.rod([x0 + 0.16, y, z0], [x0 + 0.16, y, z1], r, c), k.rod([x1 - 0.16, y, z0], [x1 - 0.16, y, z1], r, c)
  }
  for (const [x, z, a] of [[-10.2, z0, 0], [10.2, z0, 0], [x0, 10.4, H], [x1, -8.4, -H], [9, z1, PI], [-9, z1, PI]]) k.at(x, 2.6, z, a, () => (k.box(0.7, 1, 0.24, '#33363e', { z: 0.14, r: 0.03, gloss: 0.5 }), k.box(0.56, 0.84, 0.04, '#454954', { z: 0.27, r: 0.02 }), k.ball(0.035, '#ffb52e', { x: 0.18, y: 0.3, z: 0.3, seg: 6, glow: 1 }), k.rod([0, 0.5, 0.14], [0, 2.8, 0.14], 0.03, '#2a2526')))
}
function trusses(k, x0, x1) {
  const w = x1 - x0
  const C = '#5a4740'
  for (const z of [-10.4, -6, -1.6, 2.8, 7.2, 11.2]) {
    k.box(w, 0.16, 0.2, C, { y: 7.7, z })
    k.box(w, 0.14, 0.16, C, { y: 6.55, z })
    const n = 12
    const s = w / n
    for (let i = 0; i < n; i++) k.box(0.09, 1.55, 0.09, C, { x: x0 + (i + 0.5) * s, y: 7.12, z, rz: (i % 2 ? 1 : -1) * Math.atan2(s * 0.62, 1.1) }), k.box(0.08, 1.1, 0.08, C, { x: x0 + i * s, y: 7.12, z })
  }
  for (const x of [-11.3, 0, 11.3]) k.box(0.16, 0.16, 26, C, { x, y: 7.75 })
}
function lamps(k) {
  for (const [x, z] of LAMPS) {
    k.rod([x, 5.7, z], [x, 7.9, z], 0.02, '#17120f')
    k.lathe([[0.46, 0], [0.42, 0.03], [0.14, 0.27], [0.08, 0.42], [0, 0.43]], '#2f3338', { x, y: 5.26, z, seg: 16, gloss: 0.5 })
  }
  for (const [x, z, l] of TUBES) k.box(l, 0.08, 0.24, '#565b63', { x, y: 6.36, z }), k.box(l - 0.2, 0.06, 0.12, '#fff2cc', { x, y: 6.31, z, glow: 1 }), [-1, 1].forEach((e) => k.rod([x + e * l * 0.35, 6.4, z], [x + e * l * 0.35, 7.7, z], 0.012, '#17120f'))
}

// --- Brick: a small picture that repeats, coloured by the baked light ---------------------------------------------------
function brickMaterial() {
  const S = 512
  const c = document.createElement('canvas')
  c.width = c.height = S
  const x = c.getContext('2d')
  x.fillStyle = '#7a4a3c'
  x.fillRect(0, 0, S, S)
  const R = 16
  const N = 8
  let seed = 5
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let r = 0; r < R; r++) for (let i = 0; i <= N; i++) {
    const h = 9 + rnd() * 9
    const l = 40 + rnd() * 11
    x.fillStyle = `hsl(${h} ${50 + rnd() * 12}% ${l}%)`
    const bx = (i - (r % 2) / 2) * (S / N)
    if (i === N && !(r % 2)) continue
    // The half brick at both edges must be the same one.
    if (r % 2 && i === N) continue
    x.fillRect(bx + 2, r * (S / R) + 2, S / N - 4, S / R - 4)
    if (r % 2 && i === 0) x.fillRect(bx + S + 2, r * (S / R) + 2, S / N - 4, S / R - 4)
    x.fillStyle = 'rgba(255, 220, 190, 0.09)'
    x.fillRect(bx + 2, r * (S / R) + 2, S / N - 4, 3)
  }
  const t = new CanvasTexture(c)
  t.wrapS = t.wrapT = RepeatWrapping
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return new MeshLambertMaterial({ map: t, vertexColors: true })
}
function brickWalls(x0, z0, x1, z1) {
  const pos = []
  const nor = []
  const uv = []
  const color = []
  const idx = []
  const wall = (ax, az, bx, bz, nx, nz) => {
    const len = Math.hypot(bx - ax, bz - az)
    const n = Math.round(len / 1.5)
    const m = 5
    const start = pos.length / 3
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
      const x = ax + ((bx - ax) * i) / n
      const z = az + ((bz - az) * i) / n
      const y = 1.9 + ((HUB_H - 1.9) * j) / m
      pos.push(x, y, z)
      nor.push(nx, 0, nz)
      uv.push((len * i) / n / 4, y / 4)
      const l = lightAt(x + nx * 0.8, y, z + nz * 0.8)
      col.setRGB(Math.min(1, l[0]), Math.min(1, l[1]), Math.min(1, l[2]), SRGBColorSpace)
      color.push(col.r, col.g, col.b)
    }
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const a = start + j * (n + 1) + i
      idx.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1)
    }
  }
  wall(x0, z0, x1, z0, 0, 1), wall(x1, z0, x1, z1, -1, 0), wall(x1, z1, x0, z1, 0, -1), wall(x0, z1, x0, z0, 1, 0)
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setAttribute('color', new BufferAttribute(new Float32Array(color), 3))
  g.setIndex(idx)
  return g
}

// --- Lines and curtains of light: plain coloured triangles, 3 = solid, 4 = with transparency ---------------------------------
class Light {
  constructor(size) {
    this.size = size
    this.pos = []
    this.col = []
    this.n = 0 // vertices
  }
  // Four corners in order; a = strength at each (only for size 4)
  quad(p, color, a = [1, 1, 1, 1]) {
    const c = col.set(color)
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(...p[i])
      this.col.push(c.r, c.g, c.b)
      if (this.size === 4) this.col.push(a[i])
      this.n++
    }
  }
  flat(x, z, w, d, y, color, a) {
    this.quad([[x - w / 2, y, z - d / 2], [x + w / 2, y, z - d / 2], [x + w / 2, y, z + d / 2], [x - w / 2, y, z + d / 2]], color, a)
  }
  disc(x, y, z, r, color) {
    const n = 10
    for (let i = 0; i < n; i += 2) {
      const at = (k) => [x + Math.sin((k / n) * PI * 2) * r, y, z + Math.cos((k / n) * PI * 2) * r]
      this.quad([[x, y, z], at(i), at(i + 1), at(i + 2)], color)
    }
  }
  cone(x, y, z, y1, r0, r1, color, a0, a1) {
    const n = 24
    for (let i = 0; i < n; i++) {
      const s = (k) => [Math.sin((k / n) * PI * 2), Math.cos((k / n) * PI * 2)]
      const [p, q] = [s(i), s(i + 1)]
      this.quad([[x + p[0] * r0, y, z + p[1] * r0], [x + q[0] * r0, y, z + q[1] * r0], [x + q[0] * r1, y1, z + q[1] * r1], [x + p[0] * r1, y1, z + p[1] * r1]], color, [a0, a0, a1, a1])
    }
  }
  mesh(material, name) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), this.size))
    const m = new Mesh(g, material)
    m.matrixAutoUpdate = false
    m.name = name
    this.pos = this.col = null
    return m
  }
  recolor(mesh, from, to, color) {
    const a = mesh.geometry.attributes.color
    col.set(color)
    for (let i = from; i < to; i++) a.setXYZ(i, col.r, col.g, col.b)
    a.needsUpdate = true
  }
}
// A little above the dark mats of the big stands
function ringLight(L, G, x, z, r, color) {
  const n = 44
  const p = (i, q, y) => [x + Math.sin((i / n) * PI * 2) * q, y, z + Math.cos((i / n) * PI * 2) * q]
  for (let i = 0; i < n; i++) {
    L.quad([p(i, r - 0.07, 0.075), p(i, r + 0.05, 0.075), p(i + 1, r + 0.05, 0.075), p(i + 1, r - 0.07, 0.075)], color)
    // A curtain that fades upwards, and a soft edge on the floor inside
    G.quad([p(i, r, 0.03), p(i + 1, r, 0.03), p(i + 1, r, 1.05), p(i, r, 1.05)], color, [0.34, 0.34, 0, 0])
    G.quad([p(i, r - 0.06, 0.08), p(i + 1, r - 0.06, 0.08), p(i + 1, r - 0.75, 0.08), p(i, r - 0.75, 0.08)], color, [0.4, 0.4, 0, 0])
  }
}
function bayLight(L, G, b, z0, color) {
  const [x, z, w, d] = [b.x, b.z, b.w, b.d]
  const t = 0.1
  for (const e of [-1, 1]) L.flat(x + (e * (w - t)) / 2, z, t, d, 0.035, color), L.flat(x, z + (e * (d - t)) / 2, w, t, 0.035, color)
  G.flat(x, z, w, d, 0.03, color, [0.55, 0.55, 0.28, 0.28])
  for (const e of [-1, 1]) {
    const px = x + (e * w) / 2
    G.quad([[px, 0.03, z - d / 2], [px, 0.03, z + d / 2], [px, 1.5, z + d / 2], [px, 1.5, z - d / 2]], color, [0.4, 0.3, 0, 0])
    // Light segments on the door posts
    for (let i = 0; i < 6; i++) L.quad([[x + e * 1.72 - 0.09, 0.25 + i * 0.6, z0 + 0.4], [x + e * 1.72 + 0.09, 0.25 + i * 0.6, z0 + 0.4], [x + e * 1.72 + 0.09, 0.6 + i * 0.6, z0 + 0.4], [x + e * 1.72 - 0.09, 0.6 + i * 0.6, z0 + 0.4]], color)
  }
  G.quad([[x - w / 2, 0.03, z + d / 2], [x + w / 2, 0.03, z + d / 2], [x + w / 2, 0.9, z + d / 2], [x - w / 2, 0.9, z + d / 2]], color, [0.24, 0.24, 0, 0])
  L.disc(x, 4.02, z0 + 0.62, 0.07, color)
}
