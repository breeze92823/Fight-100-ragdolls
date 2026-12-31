// The hub's room, built from shared/hubLayout.js. Phase H1: plain grey blocks in the right places and
// sizes, coloured rings and pads, and real signs. Six blocks, so parts behind the camera are skipped.
import { BufferAttribute, BufferGeometry, CanvasTexture, DoubleSide, Group, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { HUB_BAYS, HUB_H, HUB_STANDS } from '../shared/hubLayout.js'
import { COARSE_POINTER } from '../config.js'
import { detail, Kit, solidMaterial } from './kit.js'

const H = Math.PI / 2
const GREEN = '#2fbf6b'

export function* hubSteps(parent, layout) {
  detail.low = COARSE_POINTER
  const [x0, z0, x1, z1] = layout.bounds
  const NX = 3
  const NZ = 2
  const W = (x1 - x0) / NX
  const D = (z1 - z0) / NZ
  const floors = []
  const parts = []
  const at = (list, x, z) => list[Math.max(0, Math.min(NX - 1, Math.floor((x - x0) / W))) + NX * Math.max(0, Math.min(NZ - 1, Math.floor((z - z0) / D)))]
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const f = new Kit()
    const cx = x0 + (i + 0.5) * W
    const cz = z0 + (j + 0.5) * D
    f.plane(W, D, '#6f747d', { x: cx, y: -0.004, z: cz, rx: -H, gloss: 0 })
    const n = Math.ceil(W / 2)
    const m = Math.ceil(D / 2)
    for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) f.plane(W / n - 0.05, D / m - 0.05, (a + b + i * n + j * m) % 2 ? '#8b919b' : '#858b95', { x: cx - W / 2 + (a + 0.5) * (W / n), z: cz - D / 2 + (b + 0.5) * (D / m), rx: -H, gloss: 0.25 })
    f.plane(W, D, '#a4a9b2', { x: cx, y: HUB_H, z: cz, rx: H, gloss: 0 })
    // Outer walls of this block, with a darker foot
    const slab = (w, x, z, ry) => (f.plane(w, HUB_H, '#9aa0aa', { x, y: HUB_H / 2, z, ry, gloss: 0 }), f.plane(w, 1.1, '#6a707a', { x: x + Math.sin(ry) * 0.01, y: 0.55, z: z + Math.cos(ry) * 0.01, ry, gloss: 0 }))
    if (j === 0) slab(W, cx, z0, 0)
    if (j === NZ - 1) slab(W, cx, z1, Math.PI)
    if (i === 0) slab(D, x0, cz, H)
    if (i === NX - 1) slab(D, x1, cz, -H)
    floors.push(f)
    parts.push(new Kit())
  }
  yield
  for (const s of HUB_STANDS) {
    const k = at(parts, ...(s.ring ?? s.solid[0]))
    for (const [x, z, w, d, h] of s.solid) k.box(w, h, d, '#b9bec7', { x, y: h / 2, z, r: 0.06, gloss: 0.3 }), k.box(w + 0.04, 0.12, d + 0.04, s.color, { x, y: h, z, r: 0.03, glow: 0.35 })
    if (s.ring) flatRing(k, ...s.ring, s.color)
  }
  for (const b of HUB_BAYS) {
    const k = at(parts, b.x, b.z)
    k.box(3.4, 3.4, 0.16, '#cfd4db', { x: b.x, y: 1.7, z: z0 + 0.1, r: 0.03 })
    for (let i = 0; i < 9; i++) k.box(3.3, 0.05, 0.05, '#9aa0aa', { x: b.x, y: 0.3 + i * 0.36, z: z0 + 0.19, r: 0.01 })
    for (const e of [-1, 1]) k.box(0.24, 3.7, 0.4, GREEN, { x: b.x + e * 1.8, y: 1.85, z: z0 + 0.2, r: 0.05, glow: 0.25 })
    k.box(3.84, 0.3, 0.4, GREEN, { x: b.x, y: 3.7, z: z0 + 0.2, r: 0.05, glow: 0.25 })
    k.plane(b.w, b.d, GREEN, { x: b.x, y: 0.012, z: b.z, rx: -H, glow: 0.5 })
    k.plane(b.w - 0.24, b.d - 0.24, '#5f9a7a', { x: b.x, y: 0.018, z: b.z, rx: -H, gloss: 0.2 })
  }
  yield
  detail.low = false
  const g = new Group()
  g.name = 'hub'
  const put = (kit, cast) => {
    const geo = kit.geometry('solid')
    if (!geo) return
    geo.computeBoundingSphere()
    const m = new Mesh(geo, solidMaterial())
    m.castShadow = cast
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    g.add(m)
  }
  floors.forEach((k) => put(k, false))
  parts.forEach((k) => put(k, true))
  g.add(signs())
  parent.add(g)
  return { rooms: { hub: g }, seen: new Set(), look: () => false }
}

function flatRing(k, x, z, r, color) {
  const n = 40
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2
    k.plane(((Math.PI * 2 * r) / n) * 1.04, 0.13, color, { x: x + Math.sin(a) * r, y: 0.014, z: z + Math.cos(a) * r, rx: -H, ry: 0, glow: 0.8, spin: a })
  }
}

// All sign texts on one picture, all signs in one mesh: one draw call.
function signs() {
  const list = [...HUB_STANDS.filter((s) => s.name && s.sign), ...HUB_BAYS.map((b) => ({ name: b.name, color: GREEN, sign: b.sign }))]
  const COLS = 2
  const ROWS = 8
  const CW = 512
  const CH = 128
  const c = document.createElement('canvas')
  c.width = CW * COLS
  c.height = CH * ROWS
  const x = c.getContext('2d')
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.lineJoin = 'round'
  const pos = []
  const uv = []
  const idx = []
  list.forEach((s, i) => {
    const cx = (i % COLS) * CW
    const cy = Math.floor(i / COLS) * CH
    x.fillStyle = '#12141d'
    x.beginPath()
    x.roundRect(cx + 6, cy + 6, CW - 12, CH - 12, 20)
    x.fill()
    x.strokeStyle = s.color
    x.lineWidth = 7
    x.stroke()
    let px = 72
    do x.font = `900 ${px}px Mont, sans-serif`
    while (x.measureText(s.name).width > CW - 56 && (px -= 3) > 20)
    x.fillStyle = '#fff'
    x.fillText(s.name, cx + CW / 2, cy + CH / 2 + 4)
    const [sx, sy, sz, a] = s.sign
    const w = s.id?.startsWith('b-') ? 2.8 : 3.7
    const h = w / 4
    const n = pos.length / 3
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(sx + Math.cos(a) * u * w * 0.5, sy + v * h * 0.5, sz - Math.sin(a) * u * w * 0.5)
      uv.push((cx + ((u + 1) / 2) * CW) / c.width, 1 - (cy + ((1 - v) / 2) * CH) / c.height)
    }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2))
  g.setIndex(idx)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  const m = new Mesh(g, new MeshBasicMaterial({ map: t, alphaTest: 0.5, toneMapped: false, fog: false }))
  m.matrixAutoUpdate = false
  m.name = 'signs'
  return m
}
void DoubleSide
