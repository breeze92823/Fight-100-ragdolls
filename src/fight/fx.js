// Goo, stars, sparks, teeth, splinters, puddles, rings, light beams. Everything is allocated once
// here and reused; nothing is created while a fight runs. About eight draw calls for all of it.
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, Points, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, TorusGeometry, Vector3,
} from 'three'
import { goo, gooParty } from '../dolls/crowd.js'
import { bevelBox, kitMaterial } from '../world/kit.js'

const MAXP = 700
const BITS = 220
const SPLATS = 110
const v = new Vector3()
const v2 = new Vector3()
const q = new Quaternion()
const m = new Matrix4()
const c = new Color()
const UP = new Vector3(0, 1, 0)
const canvas = (s, fn) => {
  const e = document.createElement('canvas')
  e.width = e.height = s
  fn(e.getContext('2d'), s)
  return new CanvasTexture(e)
}
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a
export const PARTY = ['#ff4f8b', '#ffd23d', '#4ec3ff', '#6fe07a', '#b58cff']

export class Fx {
  constructor(scene, floorY) {
    this.scene = scene
    this.floorY = floorY
    this.quality = 1
    this.calm = false // reduced motion: fewer flashes
    this.particles(scene)
    this.bitsInit(scene)
    this.splatInit(scene)
    this.ringInit(scene)
    this.zones = new Map()
    this.beams = []
  }

  // --- Soft particles: one Points object, two looks (puff, star) picked per particle ----------------------
  particles(scene) {
    const g = (this.geo = new BufferGeometry())
    const a = (n, s) => {
      const b = new BufferAttribute(new Float32Array(MAXP * s), s).setUsage(DynamicDrawUsage)
      g.setAttribute(n, b)
      return b
    }
    this.pos = a('position', 3)
    this.tint = a('tint', 4)
    this.info = a('info', 3) // size, kind, spin
    this.pv = new Float32Array(MAXP * 3)
    this.pl = new Float32Array(MAXP * 4) // life, max, gravity, grow
    this.pn = 0
    const tex = canvas(128, (x) => {
      const r = x.createRadialGradient(32, 32, 0, 32, 32, 31)
      r.addColorStop(0, 'rgba(255,255,255,1)')
      r.addColorStop(0.6, 'rgba(255,255,255,.75)')
      r.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = r
      x.fillRect(0, 0, 64, 64)
      const star = (cx, cy, R, k, n) => {
        x.beginPath()
        for (let i = 0; i < n * 2; i++) x.lineTo(cx + Math.sin((i * Math.PI) / n) * (i % 2 ? R * k : R), cy - Math.cos((i * Math.PI) / n) * (i % 2 ? R * k : R))
        x.closePath()
        x.fillStyle = '#fff'
        x.fill()
      }
      star(96, 32, 29, 0.45, 5) // star
      x.beginPath() // drop
      x.arc(32, 98, 20, 0, 7)
      x.fill()
      star(96, 96, 30, 0.28, 4) // glint
    })
    this.pmat = new ShaderMaterial({
      uniforms: { map: { value: tex }, scale: { value: 600 } },
      vertexShader: `attribute vec4 tint; attribute vec3 info; varying vec4 vT; varying vec2 vI; uniform float scale;
        void main(){ vT=tint; vI=info.yz; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=min(info.x*scale/max(.15,-p.z), 420.); gl_Position=projectionMatrix*p; if(tint.a<=0.) gl_Position=vec4(2.,2.,2.,1.); }`,
      fragmentShader: `uniform sampler2D map; varying vec4 vT; varying vec2 vI;
        void main(){ vec2 p=gl_PointCoord-.5; float s=sin(vI.y),k=cos(vI.y); p=mat2(k,-s,s,k)*p; if(max(abs(p.x),abs(p.y))>.5) discard; p+=.5;
          vec2 cell=vec2(mod(vI.x,2.),floor(vI.x/2.)); float a=texture2D(map,vec2((cell.x+p.x)*.5,1.-(cell.y+p.y)*.5)).a*vT.a; if(a<.02) discard; gl_FragColor=vec4(vT.rgb,a);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false,
    })
    const pts = (this.points = new Points(g, this.pmat))
    pts.frustumCulled = false
    pts.renderOrder = 6
    scene.add(pts)
  }
  emit(x, y, z, vx, vy, vz, r, g, b, a, size, life, grav = -9, kind = 0, grow = 0) {
    const i = this.pn
    this.pn = (i + 1) % MAXP
    this.pos.setXYZ(i, x, y, z)
    this.pv[i * 3] = vx
    this.pv[i * 3 + 1] = vy
    this.pv[i * 3 + 2] = vz
    this.tint.setXYZW(i, r, g, b, a)
    this.info.setXYZ(i, size, kind, kind ? Math.random() * 6 : 0)
    this.pl[i * 4] = this.pl[i * 4 + 1] = life
    this.pl[i * 4 + 2] = grav
    this.pl[i * 4 + 3] = grow
  }
  count(n) {
    return Math.max(1, Math.round(n * this.quality))
  }
  gooColor() {
    return gooParty.value ? c.set(PARTY[Math.floor(Math.random() * 5)]) : c.copy(goo.value)
  }
  // Goo thrown along the strike, some of it lands as stains.
  goo(p, dx, dz, k = 1) {
    for (let i = this.count(4 + 9 * k); i > 0; i--) {
      const s = 1 + Math.random() * 3.6 * (0.6 + k * 0.5)
      const g = this.gooColor()
      const l = 0.75 + Math.random() * 0.35
      this.emit(p.x, p.y, p.z, dx * s + rnd(1.3), 0.6 + Math.random() * 2.6, dz * s + rnd(1.3), g.r * l, g.g * l, g.b * l, 0.95, 0.05 + Math.random() * 0.08 * (0.7 + k * 0.4), 0.5 + Math.random() * 0.35, -11, 2)
    }
    if (Math.random() < 0.35 + k * 0.4) this.splat(p.x + dx * (0.4 + Math.random()), p.z + dz * (0.4 + Math.random()), 0.12 + Math.random() * 0.16 * (0.6 + k))
  }
  stars(p, n = 5, color = '#ffe04a', speed = 2.6) {
    c.set(color)
    for (let i = this.count(n); i > 0; i--) this.emit(p.x, p.y, p.z, rnd(speed), 0.6 + Math.random() * speed, rnd(speed), c.r, c.g, c.b, 1, 0.12 + Math.random() * 0.12, 0.45 + Math.random() * 0.4, -5, 1)
  }
  sparks(p, n = 14, color = '#ffd27a') {
    c.set(color)
    for (let i = this.count(n); i > 0; i--) this.emit(p.x, p.y, p.z, rnd(4), rnd(3) + 1, rnd(4), c.r * 1.4, c.g * 1.4, c.b, 1, 0.05 + Math.random() * 0.05, 0.25 + Math.random() * 0.35, -9, 3)
  }
  dust(x, y, z, n = 12, r = 1, color = '#e9e3da') {
    c.set(color)
    for (let i = this.count(n); i > 0; i--) {
      const a = Math.random() * 6.28
      const s = r * (0.8 + Math.random() * 1.6)
      this.emit(x, y + 0.08, z, Math.sin(a) * s, 0.25 + Math.random() * 0.7, Math.cos(a) * s, c.r, c.g, c.b, 0.42, 0.22 + Math.random() * 0.25, 0.5 + Math.random() * 0.4, -0.4, 0, 0.7)
    }
  }
  splashAt(p, color, n = 18, speed = 3) {
    c.set(color)
    for (let i = this.count(n); i > 0; i--) this.emit(p.x, p.y, p.z, rnd(speed), Math.random() * speed, rnd(speed), c.r, c.g, c.b, 0.95, 0.05 + Math.random() * 0.1, 0.5 + Math.random() * 0.3, -10, 2)
  }
  cloud(x, y, z, r, color, n = 26, life = 1.6) {
    c.set(color)
    for (let i = this.count(n); i > 0; i--) this.emit(x + rnd(r * 0.4), y + Math.random() * r * 0.6, z + rnd(r * 0.4), rnd(r * 0.9), Math.random() * 0.9, rnd(r * 0.9), c.r, c.g, c.b, 0.5, 0.6 + Math.random() * 0.7, life * (0.6 + Math.random() * 0.6), -0.1, 0, 0.8)
  }
  fire(x, y, z, r, n = 3) {
    for (let i = this.count(n); i > 0; i--) {
      const a = Math.random() * 6.28
      const d = Math.sqrt(Math.random()) * r
      const h = Math.random()
      this.emit(x + Math.sin(a) * d, y + 0.05, z + Math.cos(a) * d, rnd(0.3), 1.2 + Math.random() * 1.6, rnd(0.3), 1, 0.35 + h * 0.5, 0.05 + h * 0.1, 0.85, 0.22 + Math.random() * 0.22, 0.35 + Math.random() * 0.35, 0.5, 0, -0.5)
    }
  }
  jet(p, d, color, n = 5, spread = 0.12, speed = 9, size = 0.2) {
    c.set(color)
    for (let i = this.count(n); i > 0; i--) this.emit(p.x, p.y, p.z, (d.x + rnd(spread)) * speed, (d.y + rnd(spread)) * speed, (d.z + rnd(spread)) * speed, c.r, c.g * (0.7 + Math.random() * 0.5), c.b, 0.8, size * (0.5 + Math.random()), 0.45 + Math.random() * 0.25, 0.8, 0, 1.6)
  }
  confetti(p, n = 40, spread = 1.6) {
    for (let i = this.count(n); i > 0; i--) this.bit(p.x + rnd(0.3), p.y, p.z + rnd(0.3), rnd(spread * 1.8), 2 + Math.random() * 3, rnd(spread * 1.8), 0.05, 0.004, 0.035, PARTY[i % 5], 1.6 + Math.random(), 0.25)
  }

  // --- Solid bits: teeth, shards, splinters, sweets. Simple bounces on the floor --------------------------------
  bitsInit(scene) {
    const mat = kitMaterial({ key: 'bits', vertexPars: 'attribute vec3 aCol; varying vec3 vCol;', vertex: 'vCol=aCol;', fragmentPars: 'varying vec3 vCol;', fragment: 'diffuseColor.rgb *= vCol;' })
    const g = bevelBox(1, 1, 1, 0.16)
    const n = g.attributes.position.count
    g.setAttribute('tone', new BufferAttribute(new Float32Array(n * 3).fill(1), 3))
    g.setAttribute('surf', new BufferAttribute(new Float32Array(n * 2).fill(0.4).map((x, i) => (i % 2 ? 0 : x)), 2))
    this.bits = new InstancedMesh(g, mat, BITS)
    this.bitCol = new InstancedBufferAttribute(new Float32Array(BITS * 3), 3).setUsage(DynamicDrawUsage)
    g.setAttribute('aCol', this.bitCol)
    this.bits.frustumCulled = false
    this.bits.instanceMatrix.setUsage(DynamicDrawUsage)
    scene.add(this.bits)
    this.B = Array.from({ length: BITS }, () => ({ p: new Vector3(), v: new Vector3(), q: new Quaternion(), w: new Vector3(), s: new Vector3(), t: 0, drag: 0, tick: null, floor: 0 }))
    this.bn = 0
    m.makeScale(0, 0, 0)
    for (let i = 0; i < BITS; i++) this.bits.setMatrixAt(i, m)
  }
  bit(x, y, z, vx, vy, vz, sx, sy, sz, color, life = 2.4, drag = 0, tick = null) {
    const i = this.bn
    this.bn = (i + 1) % BITS
    const b = this.B[i]
    b.p.set(x, y, z)
    b.v.set(vx, vy, vz)
    b.w.set(rnd(9), rnd(9), rnd(9))
    b.q.set(Math.random(), Math.random(), Math.random(), 1).normalize()
    b.s.set(sx, sy, sz)
    b.t = life
    b.drag = drag
    b.tick = tick
    b.floor = this.floorY(x, z)
    c.set(color)
    this.bitCol.setXYZ(i, c.r, c.g, c.b)
    this.bitCol.needsUpdate = true
  }
  teeth(p, dx, dz, n, onTick) {
    for (let i = 0; i < n; i++) this.bit(p.x, p.y, p.z, dx * 2.4 + rnd(1.6), 1.8 + Math.random() * 1.8, dz * 2.4 + rnd(1.6), 0.036, 0.045, 0.028, '#fffbea', 5, 0, onTick)
  }
  // An object bursts into pieces of its own colours.
  shatter(p, mat, size, k = 1) {
    const L = { glass: ['#d8f4ff', '#aee3f5', '#ffa21f'], ceramic: ['#ffffff', '#e8e4da', '#e0201f'], wood: ['#b87a42', '#d9a566', '#7a4a28'], metal: ['#c3ccd6', '#7d8894', '#e8eef4'], plastic: ['#e0201f', '#ffd23d', '#f6f4ef'], food: ['#ff9ccb', '#fff4e4', '#c98a4b'], ice: ['#cdf1ff', '#ffffff', '#9fe2ff'], paper: ['#c99a63', '#fffdf4', '#ff4f6b'], cloth: ['#e8cf9d', '#ffffff', '#e8cf9d'], rubber: ['#33363e', '#24262c', '#33363e'], balloon: ['#ff8ed6', '#ff8ed6', '#ff8ed6'], body: ['#eef1f7', '#eef1f7', '#a24bf0'] }[mat] ?? ['#ffffff', '#dddddd', '#bbbbbb']
    const n = this.count(8 + 10 * k)
    const s = Math.min(0.16, Math.max(...size) * 0.16)
    for (let i = 0; i < n; i++) {
      const flat = mat === 'glass' || mat === 'ceramic' || mat === 'ice' ? 0.25 : mat === 'wood' ? 0.3 : 0.7
      const a = s * (0.4 + Math.random())
      this.bit(p.x + rnd(size[0] * 0.4), p.y + rnd(0.15), p.z + rnd(size[2] * 0.4), rnd(3.4), 1 + Math.random() * 3.4, rnd(3.4), a, a * (mat === 'wood' ? 2.4 : 1), a * flat, L[i % 3], 1.5 + Math.random() * 1.4)
    }
  }

  // --- Flat marks on the floor ---------------------------------------------------------------------------------------
  splatInit(scene) {
    const tex = canvas(128, (x) => {
      x.fillStyle = '#fff'
      x.beginPath()
      x.arc(64, 64, 34, 0, 7)
      x.fill()
      for (let i = 0; i < 15; i++) {
        const a = i * 0.419 + Math.sin(i * 5) * 0.2
        const d = 30 + Math.abs(Math.sin(i * 7.3)) * 22
        x.beginPath()
        x.arc(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 4 + Math.abs(Math.cos(i * 3.1)) * 9, 0, 7)
        x.fill()
      }
    })
    this.splats = new InstancedMesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.92 }), SPLATS)
    this.splats.frustumCulled = false
    this.splats.renderOrder = 1
    m.makeScale(0, 0, 0)
    for (let i = 0; i < SPLATS; i++) this.splats.setMatrixAt(i, m), this.splats.setColorAt(i, c.set('#fff'))
    this.S = Array.from({ length: SPLATS }, () => ({ t: 0 }))
    this.sn = 0
    scene.add(this.splats)
  }
  splat(x, z, r, color = null, life = 26) {
    const i = this.sn
    this.sn = (i + 1) % SPLATS
    const s = this.S[i]
    Object.assign(s, { x, z, r, t: life, a: Math.random() * 6.28, y: this.floorY(x, z) + 0.014 + (i % 24) * 0.0005, g: 0 })
    this.splats.setColorAt(i, color ? c.set(color) : this.gooColor().multiplyScalar(0.8))
    this.splats.instanceColor.needsUpdate = true
  }

  // --- Rings, flashes ---------------------------------------------------------------------------------------------------
  // The yellow box round the object that E would take: twelve thin bars.
  boxInit(scene) {
    const g = bevelBox(1, 1, 1, 0.02)
    this.box = new InstancedMesh(g, new MeshBasicMaterial({ color: '#ffd800', depthTest: false, transparent: true, toneMapped: false }), 12)
    this.box.frustumCulled = false
    this.box.renderOrder = 9
    this.box.visible = false
    scene.add(this.box)
  }
  outline(t) {
    this.box.visible = !!t
    if (!t) return
    const [w, h, d] = t.d.size
    const s = [w * 1.12 + 0.02, h * 1.08 + 0.02, d * 1.12 + 0.02]
    const k = 0.012 + Math.min(0.012, Math.max(...s) * 0.008)
    let n = 0
    for (let a = 0; a < 3; a++) for (let i = 0; i < 4; i++) {
      const p = [0, 0, 0]
      p[(a + 1) % 3] = (i & 1 ? 0.5 : -0.5) * s[(a + 1) % 3]
      p[(a + 2) % 3] = (i & 2 ? 0.5 : -0.5) * s[(a + 2) % 3]
      const z = [k, k, k]
      z[a] = s[a] + k
      this.box.setMatrixAt(n++, m.compose(v.set(...p).applyQuaternion(t.q).add(t.p), t.q, v2.set(...z)))
    }
    this.box.instanceMatrix.needsUpdate = true
  }

  // The black hole: a dark core with a burning rim and a tilted ring.
  holeInit(scene) {
    const g = (this.hole = new Group())
    const core = new Mesh(new SphereGeometry(0.62, 24, 16), new MeshBasicMaterial({ color: '#050308' }))
    const rim = new Mesh(new SphereGeometry(0.8, 24, 16), new MeshBasicMaterial({ color: '#ff9a3d', transparent: true, opacity: 0.85, side: BackSide }))
    const ring = new Mesh(new TorusGeometry(1.25, 0.07, 8, 40), new MeshBasicMaterial({ color: '#ffd58a' }))
    ring.rotation.set(1.25, 0.25, 0)
    g.add(core, rim, ring)
    g.visible = false
    scene.add(g)
  }
  showHole(x, y, z, s, t) {
    this.hole.visible = s > 0.01
    this.hole.position.set(x, y, z)
    this.hole.scale.setScalar(Math.max(0.01, s) * (1 + Math.sin(t * 17) * 0.04))
    this.hole.children[2].rotation.z = t * 5
  }

  ringInit(scene) {
    this.boxInit(scene)
    this.holeInit(scene)
    const g = new RingGeometry(0.82, 1, 40)
    this.rings = Array.from({ length: 8 }, () => {
      const r = new Mesh(g, new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide }))
      r.visible = false
      r.renderOrder = 7
      scene.add(r)
      return { r, t: 1, len: 0.3 }
    })
    const tex = canvas(128, (x) => {
      x.translate(64, 64)
      x.fillStyle = '#fff'
      x.beginPath()
      for (let i = 0; i < 22; i++) x.lineTo(Math.sin(i * 0.2856) * (i % 2 ? 24 : 44 + (i % 3) * 9), Math.cos(i * 0.2856) * (i % 2 ? 24 : 44 + (i % 3) * 9))
      x.fill()
    })
    this.flashes = Array.from({ length: 6 }, () => {
      const s = new Sprite(new SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }))
      s.visible = false
      s.renderOrder = 8
      scene.add(s)
      return { s, t: 1, len: 0.1 }
    })
    this.beamMat = new ShaderMaterial({
      uniforms: { color: { value: new Color('#3dff9a') }, time: { value: 0 } }, transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
      vertexShader: 'varying vec2 u; varying float vR; void main(){ u=uv; vR=instanceMatrix[3].x; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 color; uniform float time; varying vec2 u; varying float vR;
        void main(){ float s=.5+.5*sin(u.x*50.+vR+sin(u.x*17.)*2.); float a=pow(1.-u.y,1.7)*(.28+.32*s*(.7+.3*sin(time*2.+u.x*30.))); gl_FragColor=vec4(color,a*.75);
        #include <colorspace_fragment>
        }`,
    })
    this.beamMesh = new InstancedMesh(new CylinderGeometry(0.62, 0.62, 2.3, 20, 1, true).translate(0, 1.15, 0), this.beamMat, 16)
    this.beamMesh.frustumCulled = false
    this.beamMesh.count = 0
    scene.add(this.beamMesh)
    void CircleGeometry
  }
  ring(p, size, color = '#ffffff', len = 0.32, flat = false) {
    const r = this.rings.reduce((a, b) => (b.t / b.len > a.t / a.len ? b : a))
    r.t = 0
    r.len = len
    r.size = size
    r.flat = flat
    r.r.position.copy(p)
    r.r.material.color.set(color)
    r.r.visible = true
  }
  flash(p, size, color = '#ffffff', len = 0.1) {
    if (this.calm) size *= 0.6
    const f = this.flashes.reduce((a, b) => (b.t / b.len > a.t / a.len ? b : a))
    f.t = 0
    f.len = len
    f.size = size
    f.s.position.copy(p)
    f.s.material.color.set(color)
    f.s.material.rotation = Math.random() * 3
    f.s.visible = true
  }
  setBeams(list) {
    this.beamMesh.count = Math.min(16, list.length)
    list.slice(0, 16).forEach((p, i) => this.beamMesh.setMatrixAt(i, m.makeTranslation(p.x, p.y ?? 0, p.z)))
    this.beamMesh.instanceMatrix.needsUpdate = true
  }

  // --- Puddles, fires, smoke left on the floor ------------------------------------------------------------------------------
  zone(z) {
    const y = this.floorY(z.x, z.z)
    const o = { ...z, left: z.t, y, marks: [] }
    this.zones.set(z.id, o)
    const col = z.oil ? '#c98a1e' : { water: '#7fd0f0', slip: '#e0a94a', foam: '#ffffff', ice: '#dff6ff' }[z.k]
    if (col) for (let i = 0; i < 5; i++) o.marks.push(this.sn), this.splat(z.x + rnd(z.r * 0.35), z.z + rnd(z.r * 0.35), z.r * (0.5 + Math.random() * 0.3), col, z.t)
  }
  // Put out, frozen or burnt up before its time
  dropZone(id, k) {
    const z = this.zones.get(id)
    if (!z) return
    this.zones.delete(id)
    for (const i of z.marks) if (this.S[i].x !== undefined && Math.hypot(this.S[i].x - z.x, this.S[i].z - z.z) < z.r) this.S[i].t = Math.min(this.S[i].t, 0.6)
    if (k === 'steam') this.cloud(z.x, 0.5, z.z, z.r, '#ffffff', 22, 1.8)
  }
  zoneAt(x, z, kinds) {
    for (const k of this.zones.values()) if (kinds.includes(k.k) && Math.hypot(k.x - x, k.z - z) < k.r) return k
    return null
  }

  // Another place: nothing of the old one stays.
  clear() {
    for (const s of this.S) s.t = Math.min(s.t, 0.001)
    for (const b of this.B) b.t = Math.min(b.t, 0.001)
    for (let i = 0; i < MAXP; i++) if (this.pl[i * 4] > 0) this.pl[i * 4] = 0.0001
    for (const r of this.rings) r.r.visible = false
    for (const f of this.flashes) f.s.visible = false
    this.zones.clear()
    this.setBeams([])
    this.showHole(0, 0, 0, 0, 0)
  }
  update(dt, camera, near) {
    // Particles
    const P = this.pos.array
    const T = this.tint.array
    const I = this.info.array
    let live = false
    for (let i = 0; i < MAXP; i++) {
      const L = i * 4
      if (this.pl[L] <= 0) continue
      live = true
      this.pl[L] -= dt
      const k = i * 3
      if (this.pl[L] <= 0) {
        T[L + 3] = 0
        continue
      }
      this.pv[k + 1] += this.pl[L + 2] * dt
      P[k] += this.pv[k] * dt
      P[k + 1] += this.pv[k + 1] * dt
      P[k + 2] += this.pv[k + 2] * dt
      if (P[k + 1] < 0.02) (P[k + 1] = 0.02), (this.pv[k] *= 0.5), (this.pv[k + 1] *= -0.15), (this.pv[k + 2] *= 0.5)
      I[k] = Math.max(0.01, I[k] + this.pl[L + 3] * dt)
      const u = this.pl[L] / this.pl[L + 1]
      if (u < 0.45) T[L + 3] = Math.min(T[L + 3], u * 2.1)
    }
    if (live || this.wasLive) this.pos.needsUpdate = this.tint.needsUpdate = this.info.needsUpdate = true
    this.wasLive = live
    this.points.visible = live
    // Bits
    let any = false
    for (let i = 0; i < BITS; i++) {
      const b = this.B[i]
      if (b.t <= 0) continue
      any = true
      b.t -= dt
      if (b.t <= 0) {
        this.bits.setMatrixAt(i, m.makeScale(0, 0, 0))
        continue
      }
      if (!b.rest || b.p.y > b.floor + 0.1) {
        b.v.y -= (b.drag ? 5 : 13) * dt
        if (b.drag) b.v.multiplyScalar(Math.exp(-2.6 * dt)), (b.v.y = Math.max(b.v.y, -1.3))
        b.p.addScaledVector(b.v, dt)
        const f = b.floor + b.s.z * 0.5
        if (b.p.y < f) {
          b.p.y = f
          if (b.v.y < -1.2) b.tick?.(b.p, -b.v.y)
          b.v.y *= -0.42
          b.v.x *= 0.6
          b.v.z *= 0.6
          b.w.multiplyScalar(0.5)
          b.rest = Math.abs(b.v.y) < 0.4
        }
        const w = b.w.length()
        if (w > 0.05 && !b.rest) b.q.premultiply(q.setFromAxisAngle(v.copy(b.w).divideScalar(w), w * dt))
      }
      const s = Math.min(1, b.t * 3)
      this.bits.setMatrixAt(i, m.compose(b.p, b.q, v.copy(b.s).multiplyScalar(s)))
    }
    this.bits.visible = any
    if (any) this.bits.instanceMatrix.needsUpdate = true
    // Marks
    let marks = false
    for (let i = 0; i < SPLATS; i++) {
      const s = this.S[i]
      if (s.t <= 0) continue
      marks = true
      s.t -= dt
      s.g = Math.min(1, s.g + dt * 7)
      const r = s.t <= 0 ? 0 : s.r * (0.35 + 0.65 * s.g) * Math.min(1, s.t * 0.8)
      this.splats.setMatrixAt(i, m.compose(v.set(s.x, s.y, s.z), q.setFromAxisAngle(v2.set(1, 0, 0), -Math.PI / 2).premultiply(Q2.setFromAxisAngle(UP, s.a)), v2.set(r, r, r)))
    }
    this.splats.visible = marks
    if (marks) this.splats.instanceMatrix.needsUpdate = true
    for (const r of this.rings) {
      if (!r.r.visible) continue
      r.t += dt
      const u = r.t / r.len
      if (u >= 1) r.r.visible = false
      else {
        r.r.scale.setScalar(r.size * (0.12 + Math.sqrt(u) * 0.88))
        r.r.material.opacity = (1 - u) ** 1.5 * 0.8
        r.flat ? r.r.rotation.set(-Math.PI / 2, 0, 0) : r.r.quaternion.copy(camera.quaternion)
      }
    }
    for (const f of this.flashes) {
      if (!f.s.visible) continue
      f.t += dt
      const u = f.t / f.len
      if (u >= 1) f.s.visible = false
      else f.s.scale.setScalar(f.size * (0.7 + 0.5 * u)), (f.s.material.opacity = 1 - u * u)
    }
    for (const [id, z] of this.zones) {
      z.left -= dt
      if (z.left <= 0) this.zones.delete(id)
      else if (z.k === 'fire' && Math.hypot(z.x - near.x, z.z - near.z) < 20) (z.acc = (z.acc ?? 0) + dt * 26 * z.r) > 1 && (this.fire(z.x, z.y, z.z, z.r, Math.min(4, z.acc) | 0), (z.acc = 0))
      else if (z.k === 'gas' && Math.hypot(z.x - near.x, z.z - near.z) < 18 && (z.acc = (z.acc ?? 0) + dt) > 0.12) (z.acc = 0), this.cloud(z.x + rnd(z.r * 0.6), 0.3, z.z + rnd(z.r * 0.6), z.r * 0.5, '#9be04a', 1, 1.8)
      else if (z.k === 'smoke' && (z.acc = (z.acc ?? 0) + dt) > 0.16) (z.acc = 0), this.cloud(z.x, 0.4, z.z, z.r, '#f7f3ea', 2, 1.8)
    }
    this.beamMat.uniforms.time.value += dt
  }
  setViewport(h, fov) {
    this.pmat.uniforms.scale.value = h / (2 * Math.tan((fov * Math.PI) / 360))
  }
}
const Q2 = new Quaternion()
