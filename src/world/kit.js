// The modelling kit: bevelled, vertex-coloured shapes merged into one geometry per object, all drawn
// with ONE material. Shine and glow are vertex data (surf.x = gloss, surf.y = glow), so every object
// in the game can sit in a single BatchedMesh, and a whole room is one or two meshes.
import { BoxGeometry, BufferAttribute, BufferGeometry, Color, ConeGeometry, CylinderGeometry, DoubleSide, Euler, LatheGeometry, Matrix3, Matrix4, MeshPhongMaterial, PlaneGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector2, Vector3 } from 'three'

const col = new Color()
const m4 = new Matrix4()
const q = new Quaternion()
const eu = new Euler()
const v = new Vector3()
const v2 = new Vector3()
const cache = new Map()
const cached = (key, make) => {
  let g = cache.get(key)
  if (!g) cache.set(key, (g = make()))
  return g
}

// A box with chamfered edges: 24 vertices, 44 triangles, face normals, so light rolls over the edges.
export function bevelBox(w, h, d, r) {
  const X = w / 2
  const Y = h / 2
  const Z = d / 2
  r = Math.min(r, X * 0.98, Y * 0.98, Z * 0.98)
  const pos = []
  const nor = []
  const idx = []
  const id = (sx, sy, sz, a) => (((sx > 0 ? 1 : 0) | (sy > 0 ? 2 : 0) | (sz > 0 ? 4 : 0)) * 3 + a)
  for (let c = 0; c < 8; c++) {
    const sx = c & 1 ? 1 : -1
    const sy = c & 2 ? 1 : -1
    const sz = c & 4 ? 1 : -1
    pos.push(sx * X, sy * (Y - r), sz * (Z - r), sx * (X - r), sy * Y, sz * (Z - r), sx * (X - r), sy * (Y - r), sz * Z)
    nor.push(sx, 0, 0, 0, sy, 0, 0, 0, sz)
  }
  const P = (i) => v.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).clone()
  const tri = (a, b, c) => {
    // Wind every triangle so that it faces outwards.
    const A = P(a)
    const n = P(b).sub(A).cross(P(c).sub(A))
    const m = A.add(P(b)).add(P(c))
    n.dot(m) >= 0 ? idx.push(a, b, c) : idx.push(a, c, b)
  }
  const quad = (a, b, c, d2) => (tri(a, b, c), tri(a, c, d2))
  for (const s of [-1, 1]) {
    quad(id(s, -1, -1, 0), id(s, 1, -1, 0), id(s, 1, 1, 0), id(s, -1, 1, 0))
    quad(id(-1, s, -1, 1), id(1, s, -1, 1), id(1, s, 1, 1), id(-1, s, 1, 1))
    quad(id(-1, -1, s, 2), id(1, -1, s, 2), id(1, 1, s, 2), id(-1, 1, s, 2))
    for (const t of [-1, 1]) {
      quad(id(s, t, -1, 0), id(s, t, 1, 0), id(s, t, 1, 1), id(s, t, -1, 1))
      quad(id(s, -1, t, 0), id(s, 1, t, 0), id(s, 1, t, 2), id(s, -1, t, 2))
      quad(id(-1, s, t, 1), id(1, s, t, 1), id(1, s, t, 2), id(-1, s, t, 2))
      for (const u of [-1, 1]) tri(id(s, t, u, 0), id(s, t, u, 1), id(s, t, u, 2))
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setIndex(idx)
  return g
}

// Low detail: plain boxes instead of bevelled ones, about half the segments on round shapes. Used for
// far objects everywhere and for the rooms on phones.
export const detail = { low: false }
const few = (n) => (detail.low ? Math.max(5, Math.round(n * 0.55)) : n)

export class Kit {
  constructor() {
    this.stack = [new Matrix4()]
    this.solid = [] // opaque pieces
    this.clear = [] // glass, balloons
    this.shade = 0.2
  }
  get m() {
    return this.stack[this.stack.length - 1]
  }
  // Runs fn with everything placed relative to (x, y, z), turned by ry and scaled by s.
  at(x, y, z, ry, fn, s = 1, rx = 0, rz = 0) {
    const local = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry || 0, rz)), Array.isArray(s) ? new Vector3(...s) : new Vector3(s, s, s))
    this.stack.push(this.m.clone().multiply(local))
    fn(this)
    this.stack.pop()
    return this
  }
  // o: x y z rx ry rz s | gloss (0..1) | glow (0..1) | up = stands on y | clear = see-through | shade
  add(src, color, o = {}) {
    eu.set(o.rx || 0, o.ry || 0, o.spin ?? (o.rz || 0))
    m4.compose(v.set(o.x || 0, o.y || 0, o.z || 0), q.setFromEuler(eu), Array.isArray(o.s) ? v2.set(...o.s) : v2.setScalar(o.s ?? 1))
    m4.premultiply(this.m)
    const g = new BufferGeometry()
    const pos = src.attributes.position.clone().applyMatrix4(m4)
    const nor = src.attributes.normal.clone()
    nor.applyNormalMatrix(new Matrix3().getNormalMatrix(m4))
    const n = pos.count
    let lo = 1e9
    let hi = -1e9
    for (let i = 0; i < n; i++) (lo = Math.min(lo, pos.getY(i))), (hi = Math.max(hi, pos.getY(i)))
    const h = Math.max(1e-3, hi - lo)
    const c = new Uint8Array(n * 3)
    const s = new Uint8Array(n * 2)
    const c2 = o.top ? new Color(o.top) : null
    const base = new Color(color)
    const shade = o.shade ?? this.shade
    for (let i = 0; i < n; i++) {
      const t = (pos.getY(i) - lo) / h
      col.copy(base)
      if (c2) col.lerp(c2, t)
      let k = 1
      if (!o.glow) {
        // Soft darkening toward the foot and on faces that look down: cheap baked shade.
        k = 1 - shade * (1 - t) * Math.min(1, h * 2.5)
        if (nor.getY(i) < -0.5) k *= 0.8
      }
      col.multiplyScalar(k)
      // Stored as sRGB bytes; the shader turns them back into linear light.
      col.convertLinearToSRGB()
      c[i * 3] = Math.min(255, col.r * 255)
      c[i * 3 + 1] = Math.min(255, col.g * 255)
      c[i * 3 + 2] = Math.min(255, col.b * 255)
      s[i * 2] = (o.gloss ?? 0.15) * 255
      s[i * 2 + 1] = (o.clear && o.thin ? 1 : o.glow ?? 0) * 255 // window panes: thinner than bottles
    }
    g.setAttribute('position', pos)
    g.setAttribute('normal', nor)
    g.setAttribute('tone', new BufferAttribute(c, 3, true))
    g.setAttribute('surf', new BufferAttribute(s, 2, true))
    const index = src.index ? src.index.array : Array.from({ length: n }, (_, i) => i)
    g.userData.index = index
    // A mirrored piece turns its triangles inside out: flip them back.
    g.userData.flip = m4.determinant() < 0
    ;(o.clear ? this.clear : this.solid).push(g)
    return this
  }

  // Runs fn with everything placed under a ready matrix (a hand, a head).
  under(matrix, fn) {
    this.stack.push(this.m.clone().multiply(matrix))
    fn(this)
    this.stack.pop()
    return this
  }
  // A finished model as one more piece. o: x y z rx ry rz s | matrix | center (turn round its middle) |
  // tint (colours it) | gloss | glow
  stamp(g, o = {}) {
    if (o.matrix) m4.copy(o.matrix)
    else {
      eu.set(o.rx || 0, o.ry || 0, o.rz || 0)
      m4.compose(v.set(o.x || 0, o.y || 0, o.z || 0), q.setFromEuler(eu), v2.setScalar(o.s ?? 1))
      if (o.center) {
        if (!g.boundingBox) g.computeBoundingBox()
        g.boundingBox.getCenter(v)
        m4.multiply(new Matrix4().makeTranslation(-v.x, -v.y, -v.z))
      }
    }
    m4.premultiply(this.m)
    const out = new BufferGeometry()
    const nor = g.attributes.normal.clone()
    nor.applyNormalMatrix(new Matrix3().getNormalMatrix(m4))
    const tone = g.attributes.tone.clone()
    if (o.tint) {
      const c = new Color(o.tint).convertLinearToSRGB()
      const a = tone.array
      for (let i = 0; i < a.length; i += 3) (a[i] *= c.r), (a[i + 1] *= c.g), (a[i + 2] *= c.b)
    }
    const surf = g.attributes.surf.clone()
    for (let i = 0; i < surf.array.length; i += 2) {
      if (o.gloss !== undefined) surf.array[i] = o.gloss * 255
      if (o.glow !== undefined) surf.array[i + 1] = o.glow * 255
    }
    out.setAttribute('position', g.attributes.position.clone().applyMatrix4(m4))
    out.setAttribute('normal', nor)
    out.setAttribute('tone', tone)
    out.setAttribute('surf', surf)
    out.userData.index = g.index.array
    out.userData.flip = m4.determinant() < 0
    this.solid.push(out)
    return this
  }

  box(w, h, d, color, o = {}) {
    const r = o.r ?? Math.min(0.02, Math.min(w, h, d) * 0.25)
    const g = detail.low ? cached(`f${w},${h},${d}`, () => new BoxGeometry(w, h, d)) : cached(`b${w},${h},${d},${r}`, () => bevelBox(w, h, d, r))
    return this.add(g, color, o.up ? { ...o, y: (o.y || 0) + h / 2 } : o)
  }
  cyl(rt, rb, h, color, o = {}) {
    const seg = few(o.seg ?? 14)
    const g = cached(`c${rt},${rb},${h},${seg},${!!o.open}`, () => new CylinderGeometry(rt, rb, h, seg, 1, !!o.open))
    return this.add(g, color, o.up ? { ...o, y: (o.y || 0) + h / 2 } : o)
  }
  // A cylinder with rounded rims.
  can(r, h, color, o = {}) {
    const b = Math.min(o.b ?? 0.02, r * 0.5, h * 0.45)
    return this.lathe([[0, 0], [r - b, 0], [r, b], [r, h - b], [r - b, h], [0, h]], color, { seg: 16, ...o, y: (o.y || 0) - (o.up ? 0 : h / 2) })
  }
  cone(r, h, color, o = {}) {
    const seg = (o.seg ?? 14) > 6 ? few(o.seg ?? 14) : o.seg
    const g = cached(`k${r},${h},${seg}`, () => new ConeGeometry(r, h, seg))
    return this.add(g, color, o.up ? { ...o, y: (o.y || 0) + h / 2 } : o)
  }
  ball(r, color, o = {}) {
    const seg = few(o.seg ?? 12)
    return this.add(cached(`s${r},${seg},${o.cut ?? 1}`, () => new SphereGeometry(r, seg, Math.max(4, Math.ceil(seg * 0.65)), 0, Math.PI * 2, 0, Math.PI * (o.cut ?? 1))), color, o)
  }
  ring(r, tube, color, o = {}) {
    const seg = few(o.seg ?? 16)
    const ts = detail.low ? 4 : o.ts ?? 6
    return this.add(cached(`t${r},${tube},${seg},${o.arc ?? 7},${ts}`, () => new TorusGeometry(r, tube, ts, seg, o.arc ?? Math.PI * 2)), color, o)
  }
  // Turned shape: points are [radius, height] pairs from bottom to top.
  lathe(points, color, o = {}) {
    const seg = few(o.seg ?? 14)
    return this.add(cached(`l${points.join(';')},${seg}`, () => new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), seg)), color, o)
  }
  plane(w, h, color, o = {}) {
    return this.add(cached(`p${w},${h}`, () => new PlaneGeometry(w, h)), color, { shade: 0, ...o })
  }
  // A thin rod between two points.
  rod(a, b, r, color, o = {}) {
    const d = v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    const l = d.length()
    const Q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d.normalize())
    const e = new Euler().setFromQuaternion(Q)
    return this.cyl(r, r, l, color, { seg: 7, ...o, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, z: (a[2] + b[2]) / 2, rx: e.x, ry: e.y, rz: e.z })
  }

  // One geometry of everything so far. which: 'solid' | 'clear'
  geometry(which = 'solid') {
    const list = this[which]
    return list.length ? merge(list) : null
  }
}

export function merge(list) {
  let nv = 0
  let ni = 0
  for (const g of list) (nv += g.attributes.position.count), (ni += g.userData.index.length)
  const pos = new Float32Array(nv * 3)
  const nor = new Float32Array(nv * 3)
  const tone = new Uint8Array(nv * 3)
  const surf = new Uint8Array(nv * 2)
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni)
  let a = 0
  let b = 0
  for (const g of list) {
    pos.set(g.attributes.position.array, a * 3)
    nor.set(g.attributes.normal.array, a * 3)
    tone.set(g.attributes.tone.array, a * 3)
    surf.set(g.attributes.surf.array, a * 2)
    const src = g.userData.index
    for (let i = 0; i < src.length; i += 3) {
      idx[b++] = src[i] + a
      idx[b++] = src[g.userData.flip ? i + 2 : i + 1] + a
      idx[b++] = src[g.userData.flip ? i + 1 : i + 2] + a
    }
    a += g.attributes.position.count
  }
  const out = new BufferGeometry()
  out.setAttribute('position', new BufferAttribute(pos, 3))
  out.setAttribute('normal', new BufferAttribute(nor, 3))
  out.setAttribute('tone', new BufferAttribute(tone, 3, true))
  out.setAttribute('surf', new BufferAttribute(surf, 2, true))
  out.setIndex(new BufferAttribute(idx, 1))
  return out
}

// --- The material ------------------------------------------------------------------------------------
// Phong light plus a soft sky reflection on glossy parts. `patch` lets the ragdolls add their own code.
export const uniforms = { uTime: { value: 0 }, uTint: { value: new Color(1, 1, 1) }, uGlow: { value: 1 } }
export function kitMaterial(o = {}) {
  const mat = new MeshPhongMaterial({ shininess: 48, specular: 0xffffff, ...o.params })
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = uniforms.uTime
    s.uniforms.uTint = uniforms.uTint
    s.uniforms.uGlow = uniforms.uGlow
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec3 tone;\nattribute vec2 surf;\nvarying vec3 vTone;\nvarying vec2 vSurf;\n${o.vertexPars ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvTone = pow(tone, vec3(2.2));\nvSurf = surf;\n${o.vertex ?? ''}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vTone;\nvarying vec2 vSurf;\nuniform float uTime;\nuniform vec3 uTint;\nuniform float uGlow;\n${o.fragmentPars ?? ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\ndiffuseColor.rgb *= vTone;\n${o.fragment ?? ''}`)
      .replace('#include <specularmap_fragment>', 'float specularStrength = vSurf.x * 0.55;')
      .replace('#include <opaque_fragment>', `
        vec3 rN = normalize(normal);
        vec3 rV = normalize(vViewPosition);
        float fres = pow(1.0 - clamp(dot(rN, rV), 0.0, 1.0), 3.0);
        vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        float sky = smoothstep(0.1, 0.9, dot(reflect(-rV, rN), up));
        outgoingLight += vSurf.x * (0.10 * sky + 0.16 * fres) * uTint;
        ${o.clear ? '' : 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * 1.25 * uGlow, vSurf.y);'}
        ${o.end ?? ''}
        #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey = () => o.key ?? 'kit'
  return mat
}
let solidMat = null
let clearMat = null
// One material per kind of mesh: sharing it between plain and batched meshes would make Three.js look
// up the shader again on every draw.
export const batchMaterial = (key, clear) => (clear ? kitMaterial({ key: 'clear' + key, ...CLEAR }) : kitMaterial({ key }))
export const solidMaterial = () => (solidMat ??= kitMaterial())
const CLEAR = { end: 'diffuseColor.a *= mix(1.0, 0.34, vSurf.y);', clear: true, params: { transparent: true, opacity: 0.42, depthWrite: false, side: DoubleSide } }
export const clearMaterial = () => (clearMat ??= kitMaterial({ key: 'kitclear', ...CLEAR }))
