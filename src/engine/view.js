// Renderer, the one Scene, lights with a mood per room, graphics presets and the automatic step-down.
import { Color, DirectionalLight, Fog, Group, HemisphereLight, Matrix4, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, Quaternion, Scene, SRGBColorSpace, Vector3, WebGLRenderer, Mesh, OrthographicCamera, WebGLRenderTarget } from 'three'
import { CAMERA, COARSE_POINTER, graphicsPreset } from '../config.js'
import { Crowd } from '../dolls/crowd.js'
import { Fx } from '../fight/fx.js'
import { Hands } from '../fight/hands.js'
import { kitMaterial, uniforms } from '../world/kit.js'
import { model } from '../world/models.js'
import { createPostFx } from './postfx.js'

// sky, ground colour and strength of the fill light; sun colour and strength; picture exposure
const MOOD = {
  dining: ['#fff6ea', '#8d8791', 1.75, '#ffe9cc', 1.75, 1], party: ['#fff1f2', '#a08a96', 1.7, '#ffe6d6', 1.6, 1], stage: ['#ffe9d8', '#6f5b66', 1.45, '#ffd2a0', 2.0, 1.02], corridor: ['#f3f7ff', '#8593a0', 1.6, '#fff1de', 1.3, 1],
  kitchen: ['#f6fbff', '#8fa2b5', 1.75, '#fff3e2', 1.6, 1], freezer: ['#cfeeff', '#6fa4c4', 1.75, '#bfe6ff', 1.2, 0.98], store: ['#f6efe0', '#857a6c', 1.6, '#ffe0b0', 1.35, 0.98], toilets: ['#f2ffff', '#8fb0b4', 1.75, '#fff8ea', 1.2, 0.98], office: ['#fff0da', '#9a7a68', 1.95, '#ffdca8', 1.7, 1.04], gym: ['#fff6ea', '#8d8791', 1.75, '#ffe9cc', 1.75, 1],
  hub: ['#fff2e6', '#b09a90', 1.6, '#ffe2bd', 1.45, 1.02],
}
const m = new Matrix4()
const q = new Quaternion()
const v = new Vector3()
const v2 = new Vector3()
const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)

export class View {
  constructor(quality, layout) {
    this.preset = graphicsPreset(quality)
    const r = (this.renderer = new WebGLRenderer({ antialias: this.preset.antialias, powerPreference: 'high-performance', stencil: false }))
    r.outputColorSpace = SRGBColorSpace
    r.toneMapping = NeutralToneMapping
    r.shadowMap.type = PCFShadowMap
    r.shadowMap.autoUpdate = false
    r.info.autoReset = false
    r.autoClear = false
    r.domElement.id = 'view'
    document.body.prepend(r.domElement)
    this.scene = new Scene()
    this.scene.background = new Color('#0c1730')
    this.scene.fog = new Fog('#c9dcec', 60, 200)
    this.camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)
    this.hemi = new HemisphereLight('#ffffff', '#888888', 1.7)
    this.sun = new DirectionalLight('#ffffff', 1.7)
    const s = this.sun.shadow.camera
    s.left = s.bottom = -11
    s.right = s.top = 11
    s.near = 1
    s.far = 26
    this.sun.shadow.bias = -0.0012
    this.sun.shadow.normalBias = 0.03
    this.scene.add(this.hemi, this.sun, this.sun.target)
    this.mood = { sky: new Color('#fff'), ground: new Color('#888'), h: 1.7, sun: new Color('#fff'), s: 1.7, e: 1 }
    this.places = new Map() // id -> { group, steps, house }
    this.house = { rooms: {}, seen: new Set(), look: () => false }
    this.crowd = new Crowd(this.scene)
    this.fx = new Fx(this.scene, layout.floorY)
    this.hands = new Hands()
    this.post = createPostFx(r, this.scene, this.camera)
    this.dark = 0
    this.darkNow = 0
    this.level = 0
    this.frames = { n: 0, t: 0, fps: 60, slow: 0, cpu: 0, hist: [] }
    this.setQuality(quality)
    window.addEventListener('resize', () => this.resize())
    window.visualViewport?.addEventListener('resize', () => this.resize())
    r.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault())
  }
  // --- Places: the hub and the restaurant. Only one is shown; both stay in memory. `steps` is a generator
  // that builds into the group it is given, a slice at a time.
  addPlace(id, steps, layout) {
    const group = new Group()
    group.visible = false
    this.scene.add(group)
    this.places.set(id, { group, steps: steps(group, layout), house: null })
  }
  // Builds for at most `ms`. Returns true when everything is ready.
  buildSome(ms) {
    const end = performance.now() + ms
    for (const [id, p] of this.places) {
      while (!p.house) {
        const r = p.steps.next()
        if (r.done) (p.house = r.value), (p.steps = null), this.onBuilt?.(id)
        else if (performance.now() > end) return false
      }
    }
    return true
  }
  isBuilt(id) {
    return !!this.places.get(id)?.house
  }
  finish(id) {
    const p = this.places.get(id)
    while (!p.house) {
      const r = p.steps.next()
      if (r.done) (p.house = r.value), (p.steps = null), this.onBuilt?.(id)
    }
  }
  // Shaders of everything that a fight needs, before the first fight.
  warmUp() {
    try {
      this.renderer.compileAsync(this.scene, this.camera).catch(() => {})
      this.renderer.compileAsync(this.hands.scene, this.hands.cam).catch(() => {})
    } catch {
      // Only a help: they are compiled when first drawn.
    }
  }
  showPlace(id) {
    this.finish(id)
    for (const [k, p] of this.places) p.group.visible = k === id
    this.house = this.places.get(id).house
    this.dark = this.darkNow = 0
    this.snapMood = true
    this.fitShadows()
    // The first seconds in a new place say nothing about this device.
    Object.assign(this.frames, { n: 0, t: 0, warm: 0, slow: 0 })
  }
  // A place where nothing moves gets one shadow map for the whole room, drawn once. Players there have
  // soft blobs instead (figures.js).
  fitShadows() {
    const e = this.house.still ?? 11
    const s = this.sun.shadow.camera
    if (s.right !== e) {
      s.left = s.bottom = -e
      s.right = s.top = e
      s.far = this.house.still ? 60 : 26
      s.updateProjectionMatrix()
    }
    this.shadowDue = true
  }
  // Everything outside the place (players, effects) is left out of the shadow that stays.
  stillShadow(draw) {
    const off = []
    const keep = this.places.get(this.shown)?.group
    for (const o of this.scene.children) if (o !== keep) o.traverse((m) => m.isMesh && m.castShadow && (off.push(m), (m.castShadow = false)))
    draw()
    for (const m of off) m.castShadow = true
  }
  setQuality(name) {
    this.quality = name
    this.preset = graphicsPreset(name)
    this.level = 0
    this.apply()
  }
  // Steps down in this order: pixels, bloom, particles and pieces, shadows. Never hit feedback.
  apply() {
    const p = this.preset
    const L = this.level
    const now = (this.now = { ...p, dpr: Math.max(0.6, p.dpr * [1, 0.85, 0.72, 0.62, 0.55][L]), bloom: p.bloom && L < 1, particles: p.particles * [1, 1, 0.7, 0.5, 0.35][L], shadows: p.shadows && L < 3, shadowMap: L > 1 ? Math.min(1024, p.shadowMap) : p.shadowMap, ragdolls: Math.max(4, Math.round(p.ragdolls * [1, 1, 0.8, 0.6, 0.5][L])), movers: Math.round(p.movers * [1, 1, 0.8, 0.6, 0.5][L]) })
    const r = this.renderer
    const had = r.shadowMap.enabled
    r.shadowMap.enabled = this.sun.castShadow = now.shadows
    if (this.sun.shadow.mapSize.x !== now.shadowMap) {
      this.sun.shadow.mapSize.set(now.shadowMap, now.shadowMap)
      this.sun.shadow.map?.dispose()
      this.sun.shadow.map = null
    }
    if (had !== now.shadows) this.scene.traverse((o) => o.material && [].concat(o.material).forEach((x) => (x.needsUpdate = true)))
    this.fx.quality = now.particles
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, now.dpr))
    this.post.configure({ bloom: now.bloom, antialias: now.antialias })
    this.onApply?.(now)
    this.shadowDue = true
    this.resize()
  }
  resize() {
    const w = window.innerWidth
    const h = window.innerHeight
    this.renderer.setSize(w, h)
    this.post.setSize(w, h)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.hands.resize(w, h)
    this.size = [w, h]
  }
  setKnobs(k) {
    // Only partly: every colour stays readable, and purple goo never turns blood red under a red light.
    this.tint = new Color('#ffffff').lerp(new Color(k.lightTint && /^#[0-9a-f]{6}$/i.test(k.lightTint) ? k.lightTint : '#ffffff'), 0.4)
    this.weather = k.weather && k.weather !== 'none' ? k.weather : ''
  }
  light(dt, room, focus, time) {
    const w = MOOD[room] ?? MOOD.dining
    const M = this.mood
    const k = this.snapMood ? 1 : 1 - Math.exp(-4 * dt)
    this.snapMood = false
    M.sky.lerp(C.set(w[0]), k)
    M.ground.lerp(C.set(w[1]), k)
    M.sun.lerp(C.set(w[3]), k)
    M.h += (w[2] - M.h) * k
    M.s += (w[4] - M.s) * k
    M.e += (w[5] - M.e) * k
    this.darkNow += (this.dark - this.darkNow) * (1 - Math.exp(-3 * dt))
    // Lights out: the emergency lights blink a little
    const d = 1 - this.darkNow * (0.8 + 0.05 * Math.sin(time * 13) * Math.sin(time * 3.1))
    this.hemi.color.copy(M.sky)
    this.hemi.groundColor.copy(M.ground)
    if (this.tint) this.hemi.color.multiply(this.tint)
    this.hemi.intensity = M.h * 1.72 * d
    this.sun.color.copy(M.sun)
    this.sun.intensity = M.s * 1.45 * d
    uniforms.uTint.value.copy(M.sky).multiplyScalar(d)
    uniforms.uGlow.value = 0.35 + 0.65 * d
    uniforms.uTime.value = time
    this.renderer.toneMappingExposure = M.e
    if (this.house.still) this.sun.target.position.set(0, 0, 0), this.sun.position.set(7.4, 30, 10.4)
    else this.sun.target.position.set(focus.x, 0, focus.z), this.sun.position.set(focus.x + 3.2, 13, focus.z + 4.5)
    const H = this.hands
    H.hemi.color.copy(this.hemi.color)
    H.hemi.intensity = M.h * 1.7 * d
    H.sun.color.copy(M.sun)
    H.sun.intensity = 2 * d
  }
  render(dt, showHands) {
    const r = this.renderer
    r.info.reset()
    this.tick = (this.tick ?? 0) + 1
    // Shadows every second frame: nobody sees it, and it halves their cost.
    r.shadowMap.needsUpdate = this.house.still ? this.shadowDue : this.tick % 2 === 0
    const t0 = performance.now()
    this.fx.setViewport(this.size[1] * r.getPixelRatio(), this.camera.fov)
    r.clear()
    if (this.house.still && this.shadowDue && r.shadowMap.enabled) this.stillShadow(() => this.post.render())
    else this.post.render()
    this.shadowDue = false
    if (showHands) r.clearDepth(), r.render(this.hands.scene, this.hands.cam)
    const f = this.frames
    f.cpu += (performance.now() - t0 - f.cpu) * 0.05
    f.n++
    f.t += dt
    if (f.t < 1) return
    f.fps = f.n / f.t
    f.n = f.t = 0
    if (document.hidden || f.fps < 4 || (f.warm = (f.warm ?? 0) + 1) < 5) return
    const want = COARSE_POINTER ? 48 : 50
    f.slow = f.fps < want ? f.slow + 1 : Math.max(0, f.slow - 0.5)
    if (f.slow < 3 || this.level >= 4) return
    f.slow = 0
    f.hist.push(f.fps)
    // Two steps that changed nothing: the screen itself is capped, give the quality back.
    if (f.hist.length >= 3 && f.hist.at(-1) < f.hist.at(-3) * 1.05 && this.level >= 2) {
      this.level = Math.max(0, this.level - 2)
      f.warm = -60
      f.hist.length = 0
    } else this.level++
    this.apply()
  }
  stats() {
    const i = this.renderer.info
    return { fps: Math.round(this.frames.fps), renderMs: +this.frames.cpu.toFixed(2), calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, level: this.level, ratio: +this.renderer.getPixelRatio().toFixed(2) }
  }

  // A pot on somebody's head: upside down over the eyes
  placeWear(mesh, i, head, quat, o, flip, s) {
    q.copy(quat)
    if (o.id === 'plunger') m.compose(v.set(0, 0, 0.62).applyQuaternion(q).multiplyScalar(s).add(head), q.multiply(Q.setFromAxisAngle(X, -Math.PI / 2)), v2.set(1, 1, 1))
    else if (flip) m.compose(v.set(0, 0.27, 0).applyQuaternion(q).multiplyScalar(s).add(head), q.multiply(Q.setFromAxisAngle(X, Math.PI)), v2.set(1.45, 1, 1.45))
    else m.compose(v.set(0, -0.2, 0.22).applyQuaternion(q).multiplyScalar(s).add(head), q.multiply(Q.setFromAxisAngle(X, -Math.PI / 2 + 0.3)), v2.set(1.1, 1, 1.1))
    mesh.setMatrixAt(i, m)
  }
  placeHat(mesh, h) {
    m.compose(v.set(0, -0.35, 0).applyQuaternion(h.q).add(h.p), h.q, v2.setScalar(h.s * Math.min(1, h.t)))
    mesh.setMatrixAt(h.inst, m)
  }
  placeFood(mesh, i, f, y) {
    m.compose(v.set(f.x, y + 0.72 + Math.sin(f.turn * 1.8) * 0.07, f.z), q.setFromAxisAngle(Y, f.turn * 0.9), v2.setScalar(1.05))
    mesh.setMatrixAt(i, m)
  }

  placeStand(mesh, s, o, t) {
    const long = o.size[1] > 0.8 || o.grip === 'handle' ? 1 : 0
    q.setFromAxisAngle(Y, t * 0.8).multiply(Q.setFromAxisAngle(Z, long ? -0.7 : 0))
    m.compose(v.set(0, -o.size[1] / 2, 0).applyQuaternion(q).add(v2.set(s.x, 1.55 + Math.sin(t * 1.6) * 0.06, s.z)), q, v2.setScalar(0.95))
    mesh.setMatrixAt(s.inst, m)
  }

  // A small picture of an object for buttons and the book, drawn once and kept.
  thumb(id, size = 96) {
    this.thumbs ??= new Map()
    if (this.thumbs.has(id)) return this.thumbs.get(id)
    let g
    try {
      g = model(id).solid
    } catch {
      return ''
    }
    const T = (this.tstage ??= (() => {
      const s = new Scene()
      const l = new DirectionalLight('#fff4e0', 2.4)
      l.position.set(1, 2, 3)
      s.add(new HemisphereLight('#ffffff', '#99a0b5', 2.1), l)
      const mesh = new Mesh(undefined, kitMaterial({ key: 'thumb' }))
      s.add(mesh)
      return { s, mesh, cam: new OrthographicCamera(-1, 1, 1, -1, 0.01, 20), rt: new WebGLRenderTarget(size, size, { samples: 4, colorSpace: SRGBColorSpace }) }
    })())
    g.computeBoundingSphere()
    const b = g.boundingSphere
    T.mesh.geometry = g
    T.mesh.rotation.set(0.35, -0.6, -0.5)
    T.mesh.position.copy(b.center).multiplyScalar(-1).applyEuler(T.mesh.rotation)
    const R = b.radius * 0.98
    Object.assign(T.cam, { left: -R, right: R, top: R, bottom: -R })
    T.cam.position.set(0, 0, 6)
    T.cam.updateProjectionMatrix()
    const r = this.renderer
    const old = r.getClearAlpha()
    const tm = r.toneMapping
    r.toneMapping = 0
    r.setRenderTarget(T.rt)
    r.setClearAlpha(0)
    r.clear()
    r.render(T.s, T.cam)
    const px = new Uint8Array(size * size * 4)
    r.readRenderTargetPixels(T.rt, 0, 0, size, size, px)
    r.setRenderTarget(null)
    r.setClearAlpha(old)
    r.toneMapping = tm
    const c = document.createElement('canvas')
    c.width = c.height = size
    const x = c.getContext('2d')
    const img = x.createImageData(size, size)
    // Render targets hold linear light and start at the bottom.
    for (let y = 0; y < size; y++) for (let i = 0; i < size; i++) {
      const s = ((size - 1 - y) * size + i) * 4
      const d = (y * size + i) * 4
      for (let k = 0; k < 3; k++) img.data[d + k] = 255 * (px[s + k] / 255) ** (1 / 2.2)
      img.data[d + 3] = px[s + 3]
    }
    x.putImageData(img, 0, 0)
    const url = c.toDataURL()
    this.thumbs.set(id, url)
    return url
  }
}
const C = new Color()
const Q = new Quaternion()
