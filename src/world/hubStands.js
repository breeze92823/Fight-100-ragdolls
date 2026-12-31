// The stands of the hub, modelled with the same kit as the restaurant. Each function draws around its
// own origin and faces +z; hub.js puts them in place. Weapons and goods are the real game models.
import { Matrix4 } from 'three'
import { gearGeometry } from '../dolls/outfits.js'
import { Frame, J, partGeometry, partMatrix, SHAPE, solve } from '../dolls/parts.js'
import { COARSE_POINTER } from '../config.js'
import { model as full } from './models.js'

// Phones: the light models that the restaurant uses for things far away
const model = (id) => (COARSE_POINTER ? { solid: full(id, true).solid } : full(id))
const PI = Math.PI
const H = PI / 2
const DARK = '#20242e'
const STEEL = '#aeb7c4'
const CREAM = '#f3e6c8'
const GOLD = '#f3b52b'
const S = { gloss: 0.6 }
const M = { gloss: 0.95 }

// --- People: the ragdoll's own body, standing still --------------------------------------------------
const parts = new Map()
const part = (n) => parts.get(n) ?? parts.set(n, partGeometry(n)).get(n)
const F = new Frame()
// pose: { armL: [x, y, z], ... } in radians. all = one colour for everything (the golden statue)
export function figure(k, o = {}) {
  const pose = new Float32Array(30)
  for (const j in o.pose) pose.set(o.pose[j], J[j] * 3)
  const s = o.s ?? 1
  solve(F, 0, 0, 0, 0, s, pose, { rx: 0, rz: 0, y: 0 })
  const skin = o.all ?? o.skin ?? '#f0c096'
  const c = { torso: o.shirt, head: skin, upper: o.sleeve ?? o.shirt, fore: o.glove ?? skin, foreR: o.glove ?? skin, thigh: o.pants, shin: o.boots ?? o.pants }
  k.at(o.x ?? 0, o.y ?? 0, o.z ?? 0, o.ry ?? 0, () => {
    for (let i = 0; i < 10; i++) k.stamp(part(SHAPE[i][0]), { matrix: partMatrix(F, i, s, new Matrix4()), tint: o.all ?? c[SHAPE[i][0]] ?? skin, gloss: o.all ? 1 : undefined, glow: o.glow })
    for (const [id, tint] of o.gear ?? []) k.stamp(gearGeometry(id), { matrix: partMatrix(F, ['apron', 'skirt', 'jacket', 'vest', 'bowtie', 'chain', 'tie', 'badge', 'toolbelt'].includes(id) ? J.torso : J.head, s, new Matrix4()), tint: o.all ?? tint, gloss: o.all ? 1 : undefined })
    k.under(partMatrix(F, J.head, s, new Matrix4()), () => {
      if (o.all) for (const e of [-1, 1]) k.ball(0.026, '#c98d1a', { x: e * 0.07, y: 0.24, z: 0.192, s: [1, 1.4, 0.4], seg: 8 })
      else face(k, o.face ?? 'smile')
      o.head?.(k)
    })
    if (o.torso) k.under(partMatrix(F, J.torso, s, new Matrix4()), () => o.torso(k))
    if (o.handR) k.under(partMatrix(F, J.foreR, s, new Matrix4()), () => k.at(0, -0.34, 0.03, 0, () => o.handR(k)))
    if (o.handL) k.under(partMatrix(F, J.foreL, s, new Matrix4()), () => k.at(0, -0.34, 0.03, 0, () => o.handL(k)))
  })
}
function face(k, mood) {
  for (const e of [-1, 1]) {
    k.ball(0.044, '#ffffff', { x: e * 0.075, y: 0.245, z: 0.178, s: [0.85, 1.15, 0.5], seg: 9 })
    k.ball(0.02, '#15171d', { x: e * 0.07, y: 0.24, z: 0.2, s: [1, 1.35, 0.4], seg: 8 })
    k.box(0.09, 0.02, 0.02, '#3a2618', { x: e * 0.078, y: 0.315, z: 0.196, rz: e * (mood === 'smile' ? 0.12 : -0.32), r: 0.007 })
  }
  if (mood === 'smile') k.ring(0.055, 0.011, '#5b1d1d', { y: 0.14, z: 0.196, arc: PI, rz: PI, seg: 10 })
  else k.box(0.11, 0.018, 0.02, '#5b1d1d', { y: 0.12, z: 0.198, rz: 0.12, r: 0.006 })
}

// A turntable: dark foot, bright edge, light top
function disc(k, r, h, edge, top = CREAM) {
  k.lathe([[0, 0], [r, 0], [r, h * 0.5], [r * 0.95, h * 0.62], [0, h * 0.62]], DARK, { seg: 30, ...S })
  k.lathe([[r * 0.96, h * 0.6], [r * 0.93, h * 0.82], [r * 0.86, h * 0.84]], edge, { seg: 30, glow: 0.55 })
  k.lathe([[r * 0.88, h * 0.6], [r * 0.86, h], [0, h]], top, { seg: 30, gloss: 0.35 })
}
// A big frame with a back wall: posts, bolts, dark board
function frame(k, w, h, color, board, d = 0.3) {
  k.box(w - 0.3, h - 0.3, 0.14, board, { y: h / 2, z: d * 0.35 })
  for (const e of [-1, 1]) k.box(0.3, h, d, color, { x: e * (w / 2 - 0.15), y: h / 2, z: d / 2, r: 0.05, ...S })
  for (const y of [0.15, h - 0.15]) k.box(w, 0.3, d, color, { y, z: d / 2, r: 0.05, ...S })
  for (const e of [-1, 1]) for (let i = 0; i < 5; i++) k.ball(0.045, STEEL, { x: e * (w / 2 - 0.15), y: 0.3 + (i * (h - 0.6)) / 4, z: d, s: [1, 1, 0.5], seg: 6, ...M })
}
const mat = (k, w, d) => (k.box(w + 0.24, 0.05, d + 0.24, '#5b5e66', { y: 0.02, r: 0.02 }), k.box(w, 0.06, d, '#2b2422', { y: 0.025, r: 0.02 }))
const hazard = (k, w, h, x, y, z) => {
  const n = Math.max(3, Math.round(w / 0.16))
  for (let i = 0; i < n; i++) k.box(w / n, h, 0.02, i % 2 ? DARK : '#ffd23d', { x: x - w / 2 + ((i + 0.5) * w) / n, y, z, r: 0.002 })
}

// --- West: your class ------------------------------------------------------------------------------------
export function classStand(k) {
  k.at(0, 0, 1.7, 0, () => mat(k, 5.6, 3.6))
  frame(k, 5.6, 4.7, '#f08a1c', '#ffc23a')
  // An arch of light behind the figure
  k.box(5, 3.1, 0.06, '#ffb52e', { y: 1.95, z: 0.2 })
  for (const [r, c] of [[1.55, '#ff9a1f'], [1.3, '#ffd35a']]) k.cyl(r, r, 0.05, c, { y: 1.95, z: 0.24 + (1.6 - r) * 0.08, rx: H, seg: 30 }), k.box(r * 2, 1.7, 0.05, c, { y: 1.05, z: 0.24 + (1.6 - r) * 0.08, r: 0.01 })
  k.box(4.9, 0.95, 0.12, '#1d1a1c', { y: 4, z: 0.24, r: 0.04 })
  for (const e of [-1, 1]) spot(k, e * 1.9, 3.42, 0.3, '#f08a1c')
}
function spot(k, x, y, z, color) {
  k.rod([x, y + 0.16, z], [x, y + 0.2, z + 0.3], 0.025, color)
  k.lathe([[0.17, 0], [0.06, 0.14], [0, 0.15]], color, { x, y: y + 0.06, z: z + 0.34, rx: -0.5, seg: 12, ...S })
  k.ball(0.08, '#fff6cf', { x, y: y + 0.07, z: z + 0.36, seg: 8, glow: 1 })
}
// The figure on the class stand: one body, dressed for the class
const DRESS = {
  waiter: { shirt: '#f6f4ef', sleeve: '#f6f4ef', pants: '#20242e', gear: [['vest', '#2a2f3c'], ['bowtie', '#ffffff'], ['beret', '#2a2f3c']], pose: { armR: [-1.5, 0, -0.3], foreR: [-0.9, 0, 0], armL: [0.2, 0, 0.2] }, handR: (k) => k.stamp(model('tray').solid, { y: -0.05, rx: 1.4 }) },
  chef: { shirt: '#ffffff', sleeve: '#ffffff', pants: '#5b6b8a', gear: [['apron', '#e0262b'], ['chefhat', '#ffffff'], ['tache', '#5b3420']], pose: { armR: [-1.9, 0, -0.4], foreR: [-0.7, 0, 0], armL: [-0.3, 0, 0.5], foreL: [-1.2, 0, 0] }, handR: (k) => k.stamp(model('pan').solid, { y: -0.1, rx: 2.6 }) },
  pitcher: { shirt: '#2f7bff', sleeve: '#ffffff', pants: '#e9edf5', gear: [['cap', '#2f7bff']], pose: { armR: [-2.7, 0, -0.5], foreR: [-0.9, 0, 0], armL: [-1.1, 0, 0.3], foreL: [-0.8, 0, 0], legL: [-0.6, 0, 0], shinL: [0.8, 0, 0] }, handR: (k) => k.ball(0.09, '#ffffff', { y: -0.08, seg: 12 }) },
  bouncer: { s: 1.16, skin: '#c98e66', shirt: '#20242e', sleeve: '#20242e', pants: '#2a2f3c', gear: [['jacket', '#20242e'], ['shades', '#ffffff'], ['tie', '#e0262b']], pose: { armL: [-0.9, 0, 0.5], foreL: [-1.7, 0.7, 0], armR: [-0.9, 0, -0.5], foreR: [-1.7, -0.7, 0] } },
  rocker: { shirt: '#20242e', sleeve: '#f0c096', pants: '#3b2a5c', gear: [['vest', '#c8372d'], ['mohawk', '#e0262b'], ['chain', '#ffffff']], pose: { armL: [-0.9, 0, 0.6], foreL: [-1.2, 0.4, 0], armR: [-0.7, 0, -0.3], foreR: [-1.5, -0.4, 0], head: [0.15, 0, 0.1], torso: [-0.1, 0, 0] }, torso: (k) => k.stamp(model('guitar').solid, { x: -0.25, y: 0.02, z: 0.3, rz: -1.1, s: 0.85 }) },
  dentist: { shirt: '#dff1ff', sleeve: '#dff1ff', pants: '#8fb4c9', gear: [['short', '#d8dce2'], ['glasses', '#ffffff']], glove: '#8fdcff', pose: { armR: [-1.6, 0, -0.3], foreR: [-0.9, 0, 0], armL: [-0.4, 0, 0.3], foreL: [-1.3, 0, 0] }, handR: (k) => k.stamp(model('plunger').solid, { s: 0.6, y: 0.1, rx: PI }) },
}
export const classFigure = (k, id) => (id === 'landlord' ? landlord(k, 1.05) : DRESS[id] ? figure(k, { s: 1.05, ...DRESS[id] }) : brawler(k))
export const brawler = (k) =>
  figure(k, {
    s: 1.05, shirt: '#f0702a', sleeve: '#f0c096', pants: '#2f3440', boots: '#2f3440', glove: '#c8372d', gear: [['short', '#5b3420']], face: 'stern',
    pose: { armL: [-0.7, 0, 0.35], foreL: [-1.7, 0, 0], armR: [-0.5, 0, -0.4], foreR: [-1.8, 0, 0], legL: [-0.18, 0, 0.12], legR: [0.14, 0, -0.12], torso: [0.06, 0.25, 0], head: [0, -0.2, 0] },
    head: () => (k.cyl(0.224, 0.224, 0.06, '#ff7a1a', { y: 0.335, seg: 18, open: false }), k.box(0.05, 0.03, 0.22, '#ff7a1a', { x: 0.05, y: 0.3, z: -0.3, rx: 0.5 }), k.box(0.05, 0.03, 0.2, '#e0600c', { x: -0.05, y: 0.27, z: -0.28, rx: 0.8 })),
  })
export const classFoot = (k) => disc(k, 0.78, 0.4, '#ffb52e')

// --- East: weapons ----------------------------------------------------------------------------------------
export function weaponStand(k) {
  k.at(0, 0, 1.7, 0, () => mat(k, 5.6, 3.6))
  frame(k, 5.6, 4.7, '#2f8cff', '#13233f')
  k.box(5.0, 2.75, 0.1, '#1f6fe0', { y: 1.9, z: 0.24, r: 0.04, ...S })
  k.box(4.7, 2.45, 0.08, '#efe9da', { y: 1.9, z: 0.28, r: 0.02 })
  for (let i = 0; i < 17; i++) for (let j = 0; j < 9; j++) k.plane(0.035, 0.035, '#b9b19c', { x: -2.16 + i * 0.27, y: 0.86 + j * 0.26, z: 0.324 })
  for (const e of [-1, 1]) spot(k, e * 1.95, 3.02, 0.28, '#2f8cff')
  const W = [['pan', 0], ['knuckles', 0], ['golfclub', 0], ['nunchucks', 0], ['freezeray', 1], ['flamethrower', 1], ['hammer', 0], ['spikedclub', 0], ['guitar', 0]]
  W.forEach(([id, side], i) => {
    const g = model(id).solid
    g.computeBoundingBox()
    const b = g.boundingBox
    const long = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z)
    const s = Math.min(1.7, (id === 'knuckles' ? 0.62 : 1.3) / long)
    const x = -1.52 + (i % 3) * 1.52
    const y = 2.68 - Math.floor(i / 3) * 0.78
    k.stamp(g, { x, y, z: 0.42, s, center: true, ry: side ? H : 0, rz: side || id === 'knuckles' ? 0 : H - 0.12 })
    for (const e of [-1, 1]) k.box(0.05, 0.05, 0.12, DARK, { x: x + e * 0.3, y: y - 0.14, z: 0.36, r: 0.01 })
  })
}
export function weaponFoot(k) {
  disc(k, 0.5, 0.16, '#35d6ff')
  k.cyl(0.24, 0.3, 0.7, CREAM, { y: 0.5, seg: 18, ...S })
  for (let i = 0; i < 10; i++) k.box(0.1, 0.13, 0.02, i % 2 ? DARK : '#ffd23d', { x: Math.sin((i / 10) * PI * 2) * 0.272, y: 0.5, z: Math.cos((i / 10) * PI * 2) * 0.272, ry: (i / 10) * PI * 2, r: 0.002 })
  k.lathe([[0, 0], [0.3, 0.02], [0.42, 0.1], [0.42, 0.15], [0, 0.15]], '#35d6ff', { y: 0.85, seg: 22, glow: 0.4 })
}

// --- West: daily spin ---------------------------------------------------------------------------------------
export function spinStand(k) {
  k.at(0, 0, 2.6, 0, () => mat(k, 4.8, 3.2))
  const G = '#22b35a'
  k.box(4, 2.7, 1.9, G, { y: 1.38, z: 1.05, r: 0.12, ...S })
  k.box(4.2, 0.24, 2.05, '#178a44', { y: 0.14, z: 1.05, r: 0.05 })
  k.box(4.2, 0.22, 2.05, '#5ff09a', { y: 2.74, z: 1.05, r: 0.05, glow: 0.25 })
  k.box(3.2, 0.42, 0.08, '#d6dbe2', { y: 2.36, z: 2.02, r: 0.03 })
  for (let i = 0; i < 11; i++) k.ball(0.055, i % 2 ? '#ffd23d' : '#ff8b1f', { x: -1.45 + i * 0.29, y: 2.36, z: 2.07, seg: 7, glow: 0.9 })
  // Three reels with prizes behind glass
  const icon = [['#ffd23d', 'coin'], ['#ff4f6b', 'gift'], ['#a96bff', 'star']]
  for (let r = 0; r < 3; r++) {
    const y = 1.82 - r * 0.56
    k.box(3.2, 0.46, 0.08, '#0f1118', { x: 0.12, y, z: 2.01, r: 0.03, gloss: 1 })
    k.cyl(0.17, 0.17, 0.1, '#eef2f7', { x: -1.68, y, z: 2.0, rx: H, seg: 14, ...S })
    k.cyl(0.09, 0.09, 0.12, icon[r][0], { x: -1.68, y, z: 2.01, rx: H, seg: 12, glow: 0.6 })
    for (let i = 0; i < 3; i++) {
      const [c, t] = icon[(i + r) % 3]
      const x = -0.86 + i * 0.98
      if (t === 'coin') k.cyl(0.15, 0.15, 0.05, c, { x, y, z: 2.06, rx: H, seg: 14, glow: 0.35 }), k.cyl(0.1, 0.1, 0.06, '#e0a010', { x, y, z: 2.06, rx: H, seg: 12 })
      else if (t === 'gift') k.box(0.27, 0.24, 0.06, c, { x, y, z: 2.06, r: 0.02, glow: 0.3 }), k.box(0.06, 0.25, 0.07, '#ffe04a', { x, y, z: 2.065, r: 0.005 })
      else k.cone(0.15, 0.05, c, { x, y, z: 2.06, rx: H, seg: 5, glow: 0.4 }), k.cone(0.15, 0.05, c, { x, y, z: 2.065, rx: H, rz: PI, seg: 5, glow: 0.4 })
    }
  }
  // The lever
  k.box(0.5, 1.3, 0.8, '#178a44', { x: 2.12, y: 1.25, z: 1.25, r: 0.08, ...S })
  k.rod([2.2, 1.4, 1.5], [2.26, 2.5, 1.95], 0.05, STEEL, M)
  k.ball(0.23, '#ff3b30', { x: 2.27, y: 2.66, z: 2.02, seg: 14, gloss: 1 })
  // Posts of the big sign
  for (const e of [-1, 1]) k.box(0.1, 1.2, 0.1, DARK, { x: e * 1.2, y: 3.2, z: 0.8 })
}

// --- East: the shop in a shipping container ---------------------------------------------------------------
export function shopStand(k) {
  k.at(0, 0, 3.1, 0, () => mat(k, 6.2, 2))
  const R = '#e0263c'
  const C = CREAM
  const Z = 2.5 // front
  k.box(6, 0.14, Z, '#7a1c28', { y: 0.07, z: Z / 2, r: 0.02 })
  k.box(6, 0.14, Z, C, { y: 3, z: Z / 2, r: 0.03, ...S })
  k.box(6, 2.9, 0.1, '#a81c2e', { y: 1.5, z: 0.06, r: 0.01 })
  // Ribbed side walls
  for (const e of [-1, 1]) {
    k.box(0.08, 2.86, Z, R, { x: e * 2.94, y: 1.5, z: Z / 2, r: 0.01 })
    for (let i = 0; i < 9; i++) k.box(0.07, 2.7, 0.13, '#f0415a', { x: e * 2.99, y: 1.5, z: 0.2 + i * 0.265, r: 0.02, ...S })
  }
  for (const x of [-2.92, 2.92]) for (const z of [0.1, Z - 0.05]) k.box(0.18, 3, 0.18, C, { x, y: 1.5, z, r: 0.03, ...S })
  k.box(6, 0.2, 0.16, C, { y: 2.86, z: Z - 0.04, r: 0.03, ...S })
  k.box(6, 0.18, 0.16, C, { y: 0.16, z: Z - 0.04, r: 0.03, ...S })
  // Front: door on one side, counter and opening on the other
  k.box(1.5, 2.6, 0.1, R, { x: -2.1, y: 1.5, z: Z - 0.08, r: 0.02 })
  k.box(1.06, 2.1, 0.1, C, { x: -2.1, y: 1.35, z: Z - 0.03, r: 0.02 })
  k.box(0.9, 1.94, 0.12, '#262b36', { x: -2.1, y: 1.35, z: Z - 0.03, r: 0.02, gloss: 0.9 })
  k.ball(0.05, GOLD, { x: -1.76, y: 1.3, z: Z + 0.05, seg: 8, ...M })
  for (let i = 0; i < 14; i++) k.box(0.24, 0.9, 0.1, i % 2 ? '#f0415a' : R, { x: -1.2 + i * 0.29, y: 0.62, z: Z - 0.07, r: 0.02 })
  k.box(4.3, 0.12, 0.75, '#c98d4e', { x: 0.76, y: 1.1, z: Z - 0.1, r: 0.03, gloss: 0.5 })
  k.box(4.3, 0.06, 0.78, C, { x: 0.76, y: 1.02, z: Z - 0.1, r: 0.02 })
  // Awning
  for (let i = 0; i < 10; i++) k.box(0.43, 0.05, 1.05, i % 2 ? C : R, { x: -1.17 + i * 0.43, y: 2.55, z: Z + 0.38, rx: 0.42, r: 0.01, ...S }), k.cyl(0.215, 0.215, 0.05, i % 2 ? C : R, { x: -1.17 + i * 0.43, y: 2.31, z: Z + 0.86, rx: H + 0.1, seg: 12 })
  for (const x of [-1.3, 2.8]) k.rod([x, 1.95, Z], [x, 2.4, Z + 0.72], 0.025, C)
  // Shelves and goods
  const row = [['soda', 'ketchup', 'trophy', 'mustard', 'hotsauce', 'present'], ['burgerprop', 'gumball', 'milkshake', 'teapot', 'plate', 'cake']]
  row.forEach((l, r) => {
    const y = 1.38 + r * 0.72
    k.box(3.9, 0.06, 0.45, '#a8682f', { x: 0.8, y, z: 0.36, r: 0.01 })
    l.forEach((id, i) => {
      let g
      try {
        g = model(id).solid
      } catch {
        return
      }
      if (!g) return
      g.computeBoundingBox()
      const b = g.boundingBox
      const s = Math.min(1.5, 0.52 / Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z))
      k.stamp(g, { x: -0.86 + i * 0.66, y: y + 0.03 - b.min.y * s, z: 0.38, s, ry: 0.3 })
    })
  })
  k.stamp(model('register').solid, { x: 2.2, y: 1.16, z: Z - 0.15, s: 0.95, ry: 0.15 })
  k.stamp(model('burgerprop').solid, { x: -0.7, y: 1.16, z: Z - 0.1, s: 0.9 })
  k.box(4, 0.05, 0.1, '#fff3cf', { x: 0.8, y: 2.72, z: 1.6, glow: 1 })
  figure(k, { x: 0.75, y: 0.14, z: 1.45, shirt: '#2f8cff', sleeve: '#2f8cff', pants: '#33415f', gear: [['apron', '#ffffff'], ['cap', '#e0263c'], ['tache', '#5b3420']], pose: { armL: [-0.9, 0, 0.2], foreL: [-0.6, 0, 0], armR: [-2.5, 0, -0.35], foreR: [-0.5, 0, 0], head: [0, -0.15, 0.06] } })
}

// --- The class crate ----------------------------------------------------------------------------------------
export function crateStand(k) {
  disc(k, 1.3, 0.3, '#ffb52e', '#fff1cf')
  const w = 1.56
  const y0 = 0.3
  const h = 1.62
  const O = '#ff9d14'
  const L = '#ffd23d'
  for (const y of [y0 + 0.1, y0 + h - 0.1]) k.box(w, 0.2, w, O, { y, r: 0.04, ...S })
  k.box(w - 0.24, 0.06, w - 0.24, '#ffb947', { y: y0 + h + 0.01, r: 0.02 })
  for (const a of [-1, 1]) for (const b of [-1, 1]) {
    k.box(0.22, h, 0.22, O, { x: (a * (w - 0.1)) / 2, y: y0 + h / 2, z: (b * (w - 0.1)) / 2, r: 0.04, ...S })
    for (const y of [y0 + 0.14, y0 + h - 0.12]) k.box(0.38, 0.32, 0.38, L, { x: (a * (w - 0.12)) / 2, y, z: (b * (w - 0.12)) / 2, r: 0.06, ...S })
  }
  for (let side = 0; side < 4; side++) k.at(0, 0, 0, side * H, () => {
    for (let i = 0; i < 6; i++) if (side || Math.abs(i - 2.5) > 1) k.box(0.09, h - 0.3, 0.07, '#fff3d6', { x: -0.52 + i * 0.208, y: y0 + h / 2, z: w / 2 - 0.04, r: 0.02, ...S })
    if (!side) k.box(0.84, 0.94, 0.1, L, { y: y0 + h / 2, z: w / 2 - 0.02, r: 0.03, ...S })
  })
  // Who is inside? Only a dark shape.
  figure(k, { all: '#17131d', y: y0 + 0.12, s: 0.7, pose: { armL: [-2.6, 0, 0.5], armR: [-2.6, 0, -0.5] } })
}
export const crateSign = [0, 0.3 + 0.81, 0.86] // where the "?" sits, in the crate's own space

// --- Showcase: The Landlord, our own villain --------------------------------------------------------------
export function showcaseFoot(k) {
  disc(k, 1.02, 0.4, '#45f58d')
}
export function landlord(k, s = 1.22) {
  const G = '#1f5f3c'
  const D = '#123a26'
  figure(k, {
    s, skin: '#cfd8c4', shirt: G, sleeve: G, pants: '#20242e', boots: '#15171d', glove: '#f3f0e6', face: 'stern',
    gear: [['jacket', G], ['tache', '#d8dce2'], ['bowtie', '#ffffff']],
    pose: { armL: [-0.25, 0, 0.5], foreL: [-1.5, 0.5, 0], armR: [-2.2, 0, -0.5], foreR: [-0.45, 0, 0], torso: [-0.06, 0.12, 0], head: [0.05, -0.1, 0], legL: [0, 0, 0.1], legR: [0, 0, -0.1] },
    head: () => {
      // Tall hat with a key in the ribbon, monocle
      k.cyl(0.33, 0.33, 0.03, D, { y: 0.41, seg: 22 })
      k.lathe([[0.2, 0], [0.205, 0.05], [0.23, 0.42], [0, 0.43]], G, { y: 0.41, seg: 20, ...S })
      k.cyl(0.212, 0.207, 0.075, GOLD, { y: 0.465, seg: 20, ...M })
      k.ring(0.062, 0.011, GOLD, { x: 0.075, y: 0.245, z: 0.212, seg: 14, ...M })
      k.rod([0.12, 0.21, 0.2], [0.2, 0.02, 0.1], 0.005, GOLD)
    },
    // Coat tails and a cloak of green rags
    torso: () => {
      for (const e of [-1, 1]) k.box(0.2, 0.75, 0.05, D, { x: e * 0.13, y: -0.33, z: -0.16, rx: 0.14, rz: e * 0.08, r: 0.02 })
      for (const e of [-1, 0, 1]) k.box(0.3, 1.05, 0.04, '#2b8a55', { x: e * 0.21, y: 0.02, z: -0.23 - Math.abs(e) * -0.02, rx: 0.2, rz: e * 0.1, r: 0.02 })
      for (let i = 0; i < 3; i++) k.ball(0.02, GOLD, { y: 0.4 - i * 0.1, z: 0.185, seg: 7, ...M })
    },
    handR: () => key(k, 0.75, '#ffd23d', 0),
    handL: () => (k.ring(0.1, 0.012, GOLD, { y: -0.05, seg: 14, ...M }), [-0.4, 0, 0.4].forEach((a) => k.at(Math.sin(a) * 0.1, -0.14, 0, 0, () => key(k, 0.3, STEEL, 0), 1, 0, a))),
  })
}
// A big old key, standing on its teeth
export function key(k, h, c = '#ffd23d', y = 0) {
  const r = h * 0.2
  k.ring(r, h * 0.055, c, { y: y + h - r, seg: 18, ts: 7, ...M })
  k.cyl(h * 0.05, h * 0.05, h * 0.62, c, { y: y + h * 0.31, seg: 10, ...M })
  k.cyl(h * 0.075, h * 0.075, h * 0.05, c, { y: y + h * 0.58, seg: 10, ...M })
  for (const [t, l] of [[0.06, 0.18], [0.18, 0.13]]) k.box(h * l, h * 0.07, h * 0.07, c, { x: h * (l / 2 + 0.03), y: y + h * t, r: h * 0.012, ...M })
}

// --- Packs and the next map --------------------------------------------------------------------------------
export const packFoot = (k) => (disc(k, 1.08, 0.34, '#ff5ff0', '#f7e6f7'), k.cyl(0.42, 0.52, 0.5, '#6a2c86', { y: 0.55, seg: 20, ...S }), k.cyl(0.46, 0.46, 0.05, '#ff9af6', { y: 0.81, seg: 20, glow: 0.4 }))
export function packShow(k) {
  const g = model('hammer').solid
  k.stamp(g, { y: 1.55, center: true, s: 1.05, rz: -0.6 })
  for (let i = 0; i < 3; i++) k.at(Math.sin(i * 2.09 + 0.6) * 0.62, 1.05 + (i % 2) * 0.35, Math.cos(i * 2.09 + 0.6) * 0.62, i * 2.09 + 0.6, () => key(k, 0.62), 1, 0, 0.25 - i * 0.2)
}
// Winter: somebody in a red coat with a sack, presents and a striped cane
export const eventFoot = (k) => {
  disc(k, 1.06, 0.34, '#ff5a5a', '#f4f8ff')
  for (const [x, z, s, r] of [[-0.66, 0.25, 0.95, 0.3], [0.62, 0.4, 0.8, -0.4], [0.7, -0.3, 1.05, 0.2]]) k.stamp(model('present').solid, { x, y: 0.34, z, s, ry: r })
}
export const winterShow = (k) =>
  figure(k, {
    y: 0.34, s: 1.1, shirt: '#d8242c', sleeve: '#d8242c', pants: '#d8242c', boots: '#20242e', glove: '#dff1ff', gear: [['santa', undefined], ['beard', '#ffffff']],
    pose: { armR: [-2.6, 0, -0.35], foreR: [-0.4, 0, 0], armL: [-0.5, 0, 0.35], foreL: [-1.2, 0, 0] },
    torso: () => (k.cyl(0.235, 0.235, 0.07, '#20242e', { y: 0.05, s: [1.08, 1, 0.8], seg: 16 }), k.box(0.1, 0.08, 0.03, GOLD, { y: 0.05, z: 0.19, r: 0.01, ...M }), k.ball(0.34, '#8f5a30', { y: 0.2, z: -0.36, s: [1, 1.15, 0.85], seg: 12 })),
    handL: () => { for (let i = 0; i < 8; i++) k.cyl(0.035, 0.035, 0.1, i % 2 ? '#e0262b' : '#ffffff', { y: 0.3 - i * 0.1, seg: 9, ...S }); k.ring(0.09, 0.035, '#e0262b', { x: 0.09, y: 0.36, arc: PI, seg: 10, ...S }) },
  })
export function mapStand(k) {
  for (const e of [-1, 1]) k.box(0.16, 0.7, 0.16, DARK, { x: e * 1.05, y: 0.35, r: 0.02 }), k.box(0.2, 0.07, 1, DARK, { x: e * 1.05, y: 0.035, r: 0.02 })
  k.box(3.16, 2.0, 0.16, '#35d6ff', { y: 1.62, r: 0.05, glow: 0.35 })
  k.box(2.96, 1.8, 0.18, DARK, { y: 1.62, r: 0.02 })
}
// --- South: leaderboards and the statue ----------------------------------------------------------------------
export function boardFrame(k) {
  k.box(2.86, 3.5, 0.2, '#1b1d26', { y: 1.95, z: 0.12, r: 0.04 })
  for (const e of [-1, 1]) k.box(0.13, 3.62, 0.3, GOLD, { x: e * 1.43, y: 1.95, z: 0.16, r: 0.04, ...M })
  for (const y of [0.2, 3.7]) k.box(2.98, 0.13, 0.3, GOLD, { y, z: 0.16, r: 0.04, ...M })
  // Crown
  k.box(0.9, 0.14, 0.2, GOLD, { y: 3.88, z: 0.16, r: 0.03, ...M })
  for (let i = -2; i <= 2; i++) k.cone(0.11, 0.3 + (i === 0 ? 0.12 : 0), GOLD, { x: i * 0.19, y: 4.06, z: 0.16, seg: 4, ...M }), k.ball(0.045, i % 2 ? '#ff4f6b' : '#5cc8ff', { x: i * 0.19, y: 4.23 + (i === 0 ? 0.08 : 0), z: 0.16, seg: 7, gloss: 1 })
}
export function statue(k) {
  k.box(1.36, 0.2, 1.36, '#5b5e66', { y: 0.1, r: 0.04, ...S })
  k.box(1.1, 0.7, 1.1, '#34373f', { y: 0.55, r: 0.05, ...S })
  k.box(1.24, 0.12, 1.24, GOLD, { y: 0.95, r: 0.03, ...M })
  figure(k, { all: '#ffd257', glow: 0.35, y: 1.0, s: 0.95, pose: { armR: [-2.9, 0, -0.25], foreR: [-0.2, 0, 0], armL: [0.3, 0, 0.75], foreL: [-1.4, 0.4, 0], legL: [-0.1, 0, 0.14], legR: [0.1, 0, -0.14], head: [-0.18, 0, 0] }, handR: () => k.at(0, -0.34, 0, 0, () => k.stamp(model('trophy').solid, { s: 0.85, rx: PI, y: 0.18, glow: 0.3 })) })
}

// --- A garage door. The green / red lights are drawn by hub.js, because they change. ----------------------------
export function bay(k) {
  for (let i = 0; i < 17; i++) k.box(3.2, 0.19, 0.09, i % 2 ? '#c9ced6' : '#b7bdc7', { y: 0.12 + i * 0.205, z: 0.12, r: 0.035, gloss: 0.45 })
  k.box(3.2, 0.1, 0.14, DARK, { y: 0.05, z: 0.14 })
  for (const e of [-1, 1]) k.box(0.26, 3.75, 0.36, DARK, { x: e * 1.72, y: 1.87, z: 0.18, r: 0.03, ...S })
  k.box(3.7, 0.5, 0.5, '#353a45', { y: 3.72, z: 0.25, r: 0.06, ...S })
  for (const e of [-1, 1]) k.rod([e * 1.2, 3.9, 0.35], [e * 1.2, 4.2, 0.35], 0.03, DARK)
  k.box(3.4, 1.1, 0.12, '#15171d', { y: 4.66, z: 0.32, r: 0.04 })
}
// --- Things along the walls -------------------------------------------------------------------------------------
export const PROPS = {
  crates(k) {
    k.box(1, 0.95, 1, '#a8713c', { x: -0.45, y: 0.48, r: 0.03 }), k.box(0.9, 0.85, 0.9, '#8f5d2f', { x: 0.55, y: 0.43, z: 0.1, ry: 0.2, r: 0.03 }), k.box(0.8, 0.75, 0.8, '#b98148', { x: -0.3, y: 1.33, ry: -0.25, r: 0.03 })
    for (const [x, y, z, w, ry] of [[-0.45, 0.48, 0, 1, 0], [0.55, 0.43, 0.1, 0.9, 0.2], [-0.3, 1.33, 0, 0.8, -0.25]]) k.at(x, y, z, ry, () => { for (const e of [-1, 1]) k.box(w + 0.03, 0.1, w + 0.03, '#7a4d26', { y: e * (w / 2 - 0.08), r: 0.01 }) })
  },
  barrels(k) {
    for (const [x, z, c] of [[-0.36, 0.1, '#3f6fb0'], [0.36, -0.1, '#c8562c'], [0.1, 0.5, '#3f6fb0']]) k.can(0.32, 0.92, c, { x, z, up: true, gloss: 0.6 }), [0.3, 0.6].forEach((y) => k.ring(0.32, 0.02, '#2b3040', { x, y, z, rx: H, seg: 16 }))
  },
  jukebox: (k) => k.stamp(model('jukebox').solid, {}),
  vending: (k) => k.stamp(model('vending').solid, {}),
}
void hazard
