// Builds any map from its layout (shared/maps/) and its look: one merged mesh per room (plus one for
// glass), so the whole building costs a couple of draw calls per visible room. Rooms that no doorway shows
// are hidden.
import { Group, Mesh } from 'three'
import { CEILING, wallBoxes, WALL_T } from '../shared/geo.js'
import { rng } from '../shared/rng.js'
import { COARSE_POINTER } from '../config.js'
import { clearMaterial, detail, Kit, solidMaterial } from './kit.js'

const PI = Math.PI
const H = PI / 2
const RED = '#e0201f'
const DRED = '#a30f14'
const WHITE = '#f6f4ef'
const STEEL = '#c3ccd6'
const GOLD = '#f3bf33'
const S = { gloss: 0.55 }
const M = { gloss: 0.9 }

// In slices, so that it can be built while somebody plays: every `yield` is a good moment to stop.
// look = how this map is drawn: { styles, fixtures, trim?, details?(kits), outside?(kit), sky?(), views?: rooms
// with a window or an open door, steam?, loops? }. See restaurant.js.
export function* mapSteps(scene, layout, look) {
  const rooms = {}
  const kits = {}
  const shells = {} // floors, walls and ceilings catch shadows but never throw them
  for (const r of layout.rooms) (kits[r.id] = new Kit()), (shells[r.id] = new Kit())
  const outside = new Kit()
  const top = layout.height ?? CEILING
  detail.low = COARSE_POINTER

  // Other models may be built between two slices: low detail is only set inside one.
  const pause = function* () {
    detail.low = false
    yield
    detail.low = COARSE_POINTER
  }
  for (const r of layout.rooms) floorAndCeiling(shells[r.id], r, styleOf(look, r.id), top), yield* pause()
  let n = 0
  for (const w of layout.walls) {
    wallFaces(w, shells, look.outside ? outside : null, look, top)
    if (++n % 5 === 0) yield* pause()
  }
  for (const f of layout.fix) {
    if (++n % 6 === 0) yield* pause()
    const k = kits[f.room]
    const [w, d] = [f.w, f.d]
    k.at(f.x, f.y ?? 0, f.z, f.r * H, () => look.fixtures[f.t]?.(k, w, d, f.h, f))
  }
  if (look.details) yield* pause(), look.details(kits)
  if (look.outside) yield* pause(), look.outside(outside)

  detail.low = false
  yield
  const sky = look.sky?.() ?? null
  const out = new Group()
  addKit(out, outside, false)
  if (sky) out.add(sky)
  scene.add(out)
  for (const r of layout.rooms) {
    const g = new Group()
    g.name = r.id
    addKit(g, shells[r.id], false)
    yield
    addKit(g, kits[r.id])
    scene.add(g)
    rooms[r.id] = g
    yield
  }
  let shown = ''
  return {
    rooms, out, style: look,
    seen: new Set(),
    // Shows the room the camera is in and those it can look into. Returns true when that changed.
    look(id) {
      if (!id || id === shown || !rooms[id]) return false
      shown = id
      this.seen = new Set([id, ...(layout.sees[id] ?? [])])
      for (const k in rooms) rooms[k].visible = this.seen.has(k)
      out.visible = !!look.views?.includes(id)
      return true
    },
  }
}

function addKit(group, kit, cast = true) {
  const g = kit.geometry('solid')
  if (g) {
    const m = new Mesh(g, solidMaterial())
    m.castShadow = cast
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    group.add(m)
  }
  const c = kit.geometry('clear')
  if (c) {
    const m = new Mesh(c, clearMaterial())
    m.renderOrder = 3
    m.matrixAutoUpdate = false
    group.add(m)
  }
}

// --- Shell ---------------------------------------------------------------------------------------------
// A room nobody has styled yet is plain, never an error.
const PLAIN = { lower: '#8fa2b5', groove: '#7d90a3', rail: WHITE, upper: '#e6eaee', h: 1.2, ceil: '#cfd6dd', ceil2: '#b9c1c9', floor: ['#c4ccd4', '#b8c1ca'], tile: 1.5, joint: '#98a3ae' }
const styleOf = (look, id) => look.styles[id] ?? PLAIN
function floorAndCeiling(k, r, s, CEILING) {
  if (r.sky) return floorOnly(k, r, s)
  floorOnly(k, r, s)
  const w = r.x1 - r.x0
  const d = r.z1 - r.z0
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  // Ceiling: big tiles with thin dark joints
  k.plane(w, d, s.ceil2, { x: cx, y: CEILING + 0.004, z: cz, rx: H, gloss: 0 })
  const nx = Math.max(1, Math.round(w / 1.7))
  const nz = Math.max(1, Math.round(d / 1.7))
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.plane(w / nx - 0.05, d / nz - 0.05, s.ceil, { x: r.x0 + (i + 0.5) * (w / nx), y: CEILING, z: r.z0 + (j + 0.5) * (d / nz), rx: H, gloss: 0 })
}
function floorOnly(k, r, s) {
  const w = r.x1 - r.x0
  const d = r.z1 - r.z0
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  const y = r.y ?? 0
  k.plane(w, d, s.joint, { x: cx, y: y - 0.004, z: cz, rx: -H, gloss: 0.3 })
  const R = rng(r.x0 * 31 + r.z0 * 7 + 900)
  if (s.planks) {
    const n = Math.round(d / s.tile)
    for (let j = 0; j < n; j++) {
      let x = r.x0
      while (x < r.x1 - 0.01) {
        const l = Math.min(1.2 + R() * 1.6, r.x1 - x)
        k.plane(l - 0.02, d / n - 0.02, R() < 0.5 ? s.floor[0] : s.floor[1], { x: x + l / 2, y, z: r.z0 + (j + 0.5) * (d / n), rx: -H, gloss: 0.6 })
        x += l
      }
    }
  } else {
    const nx = Math.max(1, Math.round(w / s.tile))
    const nz = Math.max(1, Math.round(d / s.tile))
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.plane(w / nx - 0.025, d / nz - 0.025, s.floor[(i + j) % 2], { x: r.x0 + (i + 0.5) * (w / nx), y, z: r.z0 + (j + 0.5) * (d / nz), rx: -H, gloss: s.icy ? 1 : 0.5 })
  }
}

const OUTSIDE = { lower: '#c9d5dd', groove: '#b9c7d1', rail: RED, upper: '#f0ece2', h: 1.1 }
// Panels on both faces of a wall, each in the style of the room it looks into.
function wallFaces(w, kits, outside, look, top) {
  const CEILING = w.h ?? top
  const T = WALL_T / 2
  for (const side of [0, 1]) {
    const id = w.sides[side]
    const k = id === 'out' ? outside : kits[id]
    if (!k) continue
    const s = id === 'out' ? look.face ?? OUTSIDE : styleOf(look, id)
    const dir = side ? 1 : -1 // which way this face looks along the wall's normal
    const face = (a, b, y0, y1, color, o = {}) => {
      if (b - a < 0.005 || y1 - y0 < 0.005) return
      const m = (a + b) / 2
      const at = w.at + dir * (T + (o.out ?? 0))
      if (w.axis === 'x') k.plane(b - a, y1 - y0, color, { x: m, y: (y0 + y1) / 2, z: at, ry: dir > 0 ? 0 : PI, gloss: o.gloss ?? 0.1, top: o.top })
      else k.plane(b - a, y1 - y0, color, { x: at, y: (y0 + y1) / 2, z: m, ry: dir > 0 ? H : -H, gloss: o.gloss ?? 0.1, top: o.top })
    }
    const slab = (a, b, y0, y1, t, color, o = {}) => {
      const m = (a + b) / 2
      const at = w.at + dir * (T + t / 2)
      if (w.axis === 'x') k.box(b - a, y1 - y0, t, color, { x: m, y: (y0 + y1) / 2, z: at, r: 0.01, ...o })
      else k.box(t, y1 - y0, b - a, color, { x: at, y: (y0 + y1) / 2, z: m, r: 0.01, ...o })
    }
    for (const b of wallBoxes(w, CEILING)) {
      const [a0, a1] = w.axis === 'x' ? [b[0], b[3]] : [b[2], b[5]]
      const [y0, y1] = [b[1], b[4]]
      const cut = (lo, hi) => [Math.max(lo, y0), Math.min(hi, y1)]
      const [l0, l1] = cut(0, s.h)
      face(a0, a1, l0, l1, s.lower, { gloss: 0.35 })
      const [u0, u1] = cut(s.h, CEILING)
      face(a0, a1, u0, u1, s.upper, { top: undefined })
      // Panel grooves, skirting and the white rail
      if (l1 - l0 > 0.3 && s.h < 4) {
        for (let x = Math.ceil(a0 / 0.9) * 0.9; x < a1 - 0.05; x += 0.9) face(x - 0.012, x + 0.012, l0, l1, s.groove, { out: 0.003 })
        if (y0 < 0.05) slab(a0, a1, 0, 0.14, 0.03, s.groove)
        if (y1 > s.h && y0 < s.h) slab(a0, a1, s.h - 0.05, s.h + 0.05, 0.045, s.rail, S)
      }
      if (id !== 'out' && y1 >= CEILING - 0.01 && CEILING - Math.max(y0, 0) > 1) slab(a0, a1, CEILING - 0.12, CEILING, 0.05, s.rail, {})
    }
    for (const [a, b, kind, sill, top] of w.gaps) {
      const C = kind === 'entrance' ? RED : look.trim?.[id] ?? WHITE
      const t = 0.07
      slab(a - 0.12, a + 0.02, sill, top + 0.12, t, C, S)
      slab(b - 0.02, b + 0.12, sill, top + 0.12, t, C, S)
      slab(a - 0.12, b + 0.12, top, top + 0.14, t, C, S)
      if (sill > 0.3) slab(a - 0.2, b + 0.2, sill - 0.09, sill + 0.02, kind === 'pass' ? 0.2 : 0.14, WHITE, S)
    }
  }
  // The inside of each opening, and what fills it (glass, blinds, doors). Drawn once per wall.
  const inner = kits[w.sides[0]] ?? kits[w.sides[1]] ?? outside
  if (!inner) return
  const on = (fn) => (w.axis === 'x' ? inner.at(0, 0, w.at, 0, fn) : inner.at(w.at, 0, 0, -H, fn)) // local x runs along the wall
  for (const [a, b, kind, sill, top] of w.gaps) {
    const m = (a + b) / 2
    const L = b - a
    on((k) => {
      const X = w.axis === 'x' ? 1 : 1
      const x = m * X
      for (const s of [-1, 1]) k.box(0.03, top - sill, WALL_T + 0.1, WHITE, { x: x + (s * L) / 2, y: (top + sill) / 2, r: 0.006 })
      k.box(L, 0.03, WALL_T + 0.1, WHITE, { x, y: top, r: 0.006 })
      if (sill > 0.1) k.box(L, 0.05, WALL_T + 0.12, WHITE, { x, y: sill, r: 0.012, ...S })
      if (kind === 'window' || kind === 'picture') {
        for (const f of [0, 0.5, 1]) k.box(0.07, top - sill, 0.07, WHITE, { x: a + L * f, y: (top + sill) / 2, ...S })
        k.box(L, 0.05, 0.06, WHITE, { x, y: sill + (top - sill) * 0.62, ...S })
        k.box(L, top - sill, 0.012, '#d8f1ff', { x, y: (top + sill) / 2, clear: true, thin: true, gloss: 1, r: 0.002 })
        for (let i = 0; i < 9; i++) k.box(L - 0.1, 0.012, 0.05, '#f7ede6', { x, y: top - 0.06 - i * 0.055, z: -0.09, rx: 0.5, r: 0.003 }) // blinds
      }
      if (kind === 'high') k.box(L, top - sill, 0.02, '#cfeaf5', { x, y: (top + sill) / 2, clear: true, gloss: 1 })
      if (kind === 'entrance') {
        for (const s of [-1, 0, 1]) k.box(s ? 0.16 : 0.12, top, 0.16, RED, { x: x + (s * (L - 0.16)) / 2, y: top / 2, ...S })
        k.box(L, 0.18, 0.16, RED, { x, y: top - 0.09, ...S })
        k.box(L, 0.1, 0.12, RED, { x, y: 2.35, ...S })
        for (const s of [-1, 1]) {
          const cx = x + (s * L) / 4
          k.box(L / 2 - 0.2, 0.3, 0.1, RED, { x: cx, y: 0.15, ...S })
          k.box(L / 2 - 0.24, 0.03, 0.104, WHITE, { x: cx, y: 0.3 })
          k.box(L / 2 - 0.15, top - 0.2, 0.02, '#cfeefc', { x: cx, y: top / 2 + 0.1, clear: true, thin: true, gloss: 1 })
          k.box(L / 2 - 0.5, 0.05, 0.06, WHITE, { x: cx, y: 1.05, z: -0.12, ...S })
          for (const q of [-1, 1]) k.box(0.05, 0.05, 0.12, WHITE, { x: cx + q * (L / 4 - 0.3), y: 1.05, z: -0.07 })
        }
        k.box(0.7, 0.34, 0.04, RED, { x: x + 0.95, y: 1.62, z: -0.08, ...S }) // "open" sign, two dark bars
        for (const q of [0.06, -0.06]) k.box(0.52, 0.055, 0.046, DRED, { x: x + 0.95, y: 1.62 + q, z: -0.08 })
      }
      if (kind === 'backdoor') {
        k.box(L, top, 0.08, '#6f7d8c', { x, y: top / 2, z: -0.04, ...S })
        for (let i = 0; i < 9; i++) k.box(L - 0.06, 0.03, 0.1, '#5e6b79', { x, y: 0.2 + i * 0.29, z: -0.03 })
        k.box(0.5, 0.12, 0.1, GOLD, { x, y: 1.0, z: 0.0, ...M })
      }
      if (kind === 'pass') {
        for (let i = 0; i < 9; i++) k.at(a + 0.7 + i * ((L - 1.4) / 8), 2.36, 0.12, 0, () => (k.box(0.04, 0.05, 0.03, RED, {}), k.box(0.2, 0.3, 0.006, '#fffdf4', { y: -0.17, r: 0.002, rz: ((i * 37) % 7) * 0.02 - 0.06 }), [0, 1, 2, 3].forEach((j) => k.box(0.12 - (j % 2) * 0.03, 0.01, 0.008, '#9aa3ad', { y: -0.1 - j * 0.045, r: 0.001 }))))
        k.box(L, 0.04, 0.04, STEEL, { x, y: 2.42, z: 0.12, ...M })
      }
    })
  }
}
