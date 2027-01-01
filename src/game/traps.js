// What traps look, sound and feel like, for the player who set them off and for everybody else in the
// fight. The stage decides (shared/traps.js) and tells everybody the same; this file draws it. All
// moving parts are one BatchedMesh, the ice another: two draw calls. Far or hidden effects are thinned out.
import { BatchedMesh, Color, Matrix4, Quaternion, Vector3 } from 'three'
import * as audio from '../audio/audio.js'
import { camKick, camShake, getYaw } from '../camera.js'
import { COARSE_POINTER } from '../config.js'
import { J } from '../dolls/parts.js'
import { addBox, segmentClear, world } from '../engine/physics.js'
import { player, shovePlayer } from '../player.js'
import { DOOR_H } from '../shared/geo.js'
import { Nav } from '../shared/nav.js'
import { OBJ } from '../shared/objects.js'
import { COMBOS, DSTATE, FIRST_COMBO, PINS, SPECIALS, STANDING, TIPS, TWISTS } from '../shared/trapdata.js'
import { batchMaterial, Kit } from '../world/kit.js'
import { freezerLesson } from './lessons.js'

const PI = Math.PI
const H = PI / 2
const v = new Vector3()
const v2 = new Vector3()
const s1 = new Vector3()
const q = new Quaternion()
const q2 = new Quaternion()
const m = new Matrix4()
const c = new Color()
const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const Z = new Vector3(0, 0, 1)
const ZERO = new Matrix4().makeScale(0, 0, 0)
const STEEL = '#c3ccd6'
const DARK = '#262b36'
const WHITE = '#f6f4ef'
const RED = '#e0201f'
const M = { gloss: 0.9 }
const S = { gloss: 0.55 }
const EYES = 10
const COLD_WORDS = { sink: 'FILL WITH WATER', stove: 'HEAT THE WATER' }
const NAME = { water: 'WATER', hot: 'HOT WATER', oil: 'HOT OIL' }
const INTO = { fryer: 'INTO THE FRYER', oven: 'INTO THE OVEN', cubicle: 'LOCK IN THE CUBICLE', rail: 'HANG ON THE HOOK', panic: 'INTO THE PANIC ROOM', locker: 'LOCK IN THE LOCKER', benches: 'FOLD INTO THE BENCHES', revolve: 'INTO THE REVOLVING DOOR', belt: 'ONTO THE PARCEL BELT', copier: 'FACE ON THE COPIER', pool: 'THROW INTO THE POOL', winlift: 'ONTO THE WINDOW LIFT', liftbox: 'SEND HIM FOR A RIDE' }
const ALONE = { bunsen: ['LIGHT ALL THE BURNERS', 'GAS REFILLING'], cannon: ['FIRE THE BALL CANNON', 'RELOADING'], benches: ['FOLD THE BENCHES', 'UNFOLDING'], curtain: ['DROP THE CURTAIN', 'WINDING UP'], belt: ['START THE BELT', 'BELT COOLING'], heli: ['START THE ROTOR', 'ENGINE COOLING'] } // what it does with empty hands, and while it waits

// --- Models: a door leaf is one metre wide with its hinge at the origin ----------------------------------------------
const MODELS = {
  leaf(k, body = '#b5472f', rim = WHITE) {
    const h = DOOR_H - 0.03
    k.box(1, 1.2, 0.06, body, { x: 0.5, y: 0.6, ...S })
    k.box(1, h - 2.05, 0.06, body, { x: 0.5, y: 2.05 + (h - 2.05) / 2, ...S })
    for (const x of [0.13, 0.87]) k.box(0.26, 0.87, 0.06, body, { x, y: 1.62, ...S })
    for (const z of [-1, 1]) {
      k.box(0.94, 0.26, 0.015, STEEL, { x: 0.5, y: 0.17, z: z * 0.034, ...M })
      for (const x of [0.25, 0.75]) k.box(0.03, 0.86, 0.02, rim, { x, y: 1.62, z: z * 0.03 })
      for (const y of [1.19, 2.05]) k.box(0.53, 0.03, 0.02, rim, { x: 0.5, y, z: z * 0.03 })
      k.rod([0.92, 0.95, z * 0.08], [0.92, 1.35, z * 0.08], 0.018, STEEL, M)
    }
  },
  cold(k) {
    MODELS.leaf(k, '#dfeaf2', '#7fb0cc')
    for (const z of [-1, 1]) k.box(0.3, 0.12, 0.01, '#58b8ff', { x: 0.5, y: 2.3, z: z * 0.034, glow: 0.4 })
  },
  dial(k) {
    k.box(0.46, 0.6, 0.08, '#dfeaf2', { ...S, r: 0.03 })
    k.cyl(0.18, 0.18, 0.03, WHITE, { y: 0.06, z: 0.05, rx: H, seg: 20 })
    for (let i = 0; i < 7; i++) k.box(0.018, 0.045, 0.012, ['#ff7a3d', '#ffb03d', '#ffe08a', '#c9ecff', '#8fd6ff', '#58b8ff', '#2f7bff'][i], { x: Math.sin(-2 + i * 0.66) * 0.145, y: 0.06 + Math.cos(-2 + i * 0.66) * 0.145, z: 0.068, rz: 2 - i * 0.66, glow: 0.4 })
    k.box(0.36, 0.1, 0.02, '#2f7bff', { y: -0.21, z: 0.045, glow: 0.35 })
  },
  needle(k) {
    k.box(0.05, 0.2, 0.05, RED, { y: 0.05, z: 0.02, r: 0.015, ...S })
    k.cyl(0.05, 0.05, 0.06, DARK, { z: 0.02, rx: H, seg: 12 })
  },
  fuse(k) {
    k.box(0.5, 0.7, 0.14, '#8b97a5', { ...S, r: 0.02 })
    k.box(0.42, 0.6, 0.02, '#ffd23d', { z: 0.075, r: 0.02 })
    k.box(0.1, 0.2, 0.02, DARK, { x: 0.02, y: 0.08, z: 0.09, rz: -0.35 })
    k.box(0.1, 0.2, 0.02, DARK, { x: -0.02, y: -0.08, z: 0.09, rz: -0.35 })
    k.rod([0, 0.35, 0], [0, 3.1, -0.02], 0.025, DARK)
  },
  fuseoff(k) {
    k.box(0.5, 0.7, 0.14, '#4c5562', { r: 0.02 })
    k.box(0.4, 0.58, 0.02, '#1b1f28', { z: 0.075 })
    for (let i = 0; i < 5; i++) k.rod([-0.14 + i * 0.07, 0.2, 0.08], [-0.18 + i * 0.09, -0.12, 0.22], 0.012, ['#ff4d5e', '#ffd23d', '#49c5ff', '#6be06b', '#ff9a3d'][i])
    k.rod([0, 0.35, 0], [0, 3.1, -0.02], 0.025, DARK)
  },
  hook(k) {
    k.rod([0, 1.35, 0], [0, 0.35, 0], 0.014, STEEL, M)
    k.ring(0.11, 0.022, STEEL, { y: 0.24, arc: 4.4, rz: -2.4, ...M })
  },
  button(k) {
    k.box(0.3, 0.5, 0.06, '#56637a', { r: 0.03, ...S })
    for (const [y, c] of [[0.1, '#ffd23d'], [-0.1, '#ff5a4f']]) k.cyl(0.07, 0.07, 0.04, c, { y, z: 0.04, rx: H, seg: 14, glow: 0.8 })
  },
  steel(k) {
    MODELS.leaf(k, '#c3a24a', '#8b97a5')
  },
  winch(k) {
    k.box(0.34, 0.44, 0.1, '#3c4657', { r: 0.02 })
    k.cyl(0.1, 0.1, 0.2, '#c9a26a', { z: 0.1, rx: H, seg: 14 })
    k.rod([0, 0, 0.22], [0.2, 0.14, 0.22], 0.016, STEEL, M)
    k.ball(0.035, RED, { x: 0.2, y: 0.14, z: 0.24 })
    k.rod([0, 0.1, 0.1], [0, 2.7, 0.02], 0.012, '#c9a26a')
  },
  cub(k) {
    k.box(0.05, 1.8, 0.88, '#3aa0a8', { y: 1.1, ...S })
    k.ball(0.04, STEEL, { x: 0.05, y: 1.05, z: 0.32, ...M })
    k.box(0.02, 0.12, 0.26, RED, { x: 0.03, y: 1.6, glow: 0.4 })
  },
  lamp(k) {
    k.ball(0.055, WHITE, { glow: 1, seg: 10 })
    k.cyl(0.065, 0.065, 0.02, DARK, { z: -0.03, rx: H, seg: 12 })
  },
  eye(k) {
    k.ball(0.15, '#ffffff', { s: [1.3, 0.8, 0.25], glow: 0.9, seg: 12 })
    k.ball(0.07, '#2f7bff', { z: 0.035, s: [1, 1, 0.4], glow: 0.8, seg: 10 })
    k.ball(0.035, '#101420', { z: 0.062, s: [1, 1, 0.4], glow: 0.6, seg: 8 })
  },
}
const build = (id, which = 'solid', fn = MODELS[id]) => {
  const k = new Kit()
  fn(k)
  return k.geometry(which)
}

export class TrapView {
  constructor(game) {
    this.g = game
    const ids = Object.keys(MODELS)
    const geos = ids.map((id) => build(id))
    const sum = (f) => geos.reduce((n, g) => n + f(g), 0)
    const mesh = (this.mesh = new BatchedMesh(96, sum((g) => g.attributes.position.count), sum((g) => g.index.count), batchMaterial('traps')))
    mesh.frustumCulled = false
    mesh.sortObjects = false
    mesh.castShadow = mesh.receiveShadow = true
    this.geo = Object.fromEntries(ids.map((id, i) => [id, mesh.addGeometry(geos[i])]))
    const ice = build('', 'clear', (k) => {
      k.box(0.95, 1.95, 0.75, '#bfeaff', { y: 0.98, r: 0.12, clear: true, gloss: 1 })
      k.box(0.6, 0.5, 0.5, '#e4f8ff', { x: 0.2, y: 0.35, z: 0.12, ry: 0.5, r: 0.1, clear: true, gloss: 1 })
    })
    this.iceN = COARSE_POINTER ? 8 : 16
    this.ice = new BatchedMesh(this.iceN, ice.attributes.position.count, ice.index.count, batchMaterial('trapice', true))
    this.ice.frustumCulled = false
    this.ice.sortObjects = false
    this.ice.renderOrder = 4
    const id = this.ice.addGeometry(ice)
    this.iceI = Array.from({ length: this.iceN }, () => this.ice.addInstance(id))
    this.iceI.forEach((i) => (this.ice.setMatrixAt(i, ZERO), this.ice.setVisibleAt(i, false)))
    game.scene.add(mesh, this.ice)
    mesh.visible = this.ice.visible = false
    this.doors = []
    this.mach = new Map()
    this.lock = null
    this.eyes = Array.from({ length: EYES }, () => this.inst('eye'))
    this.fill = new Map()
    this.held = new Set() // dolls held by something
    this.puffed = new Set() // dolls full of gas
    this.fz = { on: 0, c: 0, cd: 0 }
    this.on = false
    this.t = 0
    this.lessonT = 0
    this.path = []
    this.kitAim = { d: { size: [1, 1, 1] }, p: new Vector3(), q: new Quaternion() }
    try {
      this.learned = new Set(JSON.parse(localStorage.getItem('f100-lessons') || '[]'))
    } catch {
      this.learned = new Set()
    }
  }
  inst(g, color) {
    const i = this.mesh.addInstance(this.geo[g])
    this.mesh.setColorAt(i, c.set(color ?? '#ffffff'))
    this.mesh.setMatrixAt(i, ZERO)
    return i
  }
  // The doors and machines of this floor. Those of the last one go, with their colliders.
  setLayout(layout) {
    if (this.layout === layout) return
    this.layout = layout
    for (const D of this.doors ?? []) D.i.forEach((i) => this.mesh.deleteInstance(i)), D.box && world.removeCollider(D.box, false)
    for (const A of this.mach?.values() ?? []) for (const i of [A.i, A.needle, A.lamp]) if (i >= 0) this.mesh.deleteInstance(i)
    const inst = (g, color) => this.inst(g, color)
    this.doors = layout.doors.map((d) => ({ d, s: 0, hp: 100, ang: 1, av: 0, shake: 0, i: [0, 1].map(() => inst(d.lift ? 'steel' : d.cold && layout.lock.kind === 'cold' ? 'cold' : 'leaf')), bang: -9, box: null, shown: true }))
    this.mach = new Map(layout.machines.map((x) => [x.id, { m: x, stage: 0, cd: 0, e: 0, sup: 0, t: 0, i: { dial: () => inst('dial'), fuse: () => inst('fuse'), rail: () => inst('hook'), winch: () => inst('winch'), curtain: () => inst('winch'), liftbox: () => inst('button'), winlift: () => inst('winch'), cubicle: () => inst('cub') }[x.k]?.() ?? -1, needle: x.k === 'dial' ? inst('needle') : -1, lamp: x.k === 'sink' || x.k === 'cubicle' ? -1 : inst('lamp') }]))
    this.lock = layout.lock ?? null
    this.nav = null
    this.cell = -1
    this.field = undefined
  }
  // Colliders are made with the first fight; closed doors switch theirs on.
  boxes() {
    for (const D of this.doors) {
      const { d } = D
      D.box ??= d.axis === 'x' ? addBox(d.a, 0, d.at - 0.05, d.b, DOOR_H, d.at + 0.05) : addBox(d.at - 0.05, 0, d.a, d.at + 0.05, DOOR_H, d.b)
      D.box.setEnabled(false)
    }
  }
  clear() {
    this.on = false
    this.mesh.visible = this.ice.visible = false
    for (const D of this.doors) D.box?.setEnabled(false)
    this.fill.clear()
    this.held.clear()
    this.puffed.clear()
    this.guide = null
    this.path.length = 0
    this.holding = -1
    this.g.hud.lesson(null)
    audio.loop('freezer', 0)
    audio.loop('fry', 0)
  }
  world(w) {
    if (!w) return
    this.setLayout(this.g.layout)
    this.on = true
    this.boxes()
    this.nav ??= new Nav(this.g.layout)
    this.mesh.visible = true
    w.d.forEach(([s, hp], i) => {
      const D = this.doors[i]
      Object.assign(D, { s, hp, av: 0, shake: 0, bang: -9 })
      D.ang = this.want(D)
      this.solid(D)
    })
    for (const x of w.m) this.setMach(x)
    this.setFz(w.fz)
    for (const [o, f] of w.f) this.fill.set(o, f)
    for (const x of w.t) this.e_trap(x, true)
    const tw = TWISTS.find((x) => x.id === w.tw)
    if (tw) this.g.later(3.5, () => this.on && this.g.hud.toast(`${tw.name}: ${tw.text}`))
  }
  want(D) {
    return D.s === 0 ? 1 : D.s === 2 ? 0.24 : 0
  }
  solid(D) {
    D.box?.setEnabled(D.s === 1 || D.s === 2)
  }
  setMach(x) {
    const A = this.mach.get(x.id)
    if (!A) return
    Object.assign(A, { stage: x.s, cd: this.g.time + x.cd, sup: x.sup, e: x.e })
    if (A.m.k === 'fuse') this.mesh.setGeometryIdAt(A.i, this.geo[x.s === 3 ? 'fuseoff' : 'fuse'])
    return A
  }
  setFz(f) {
    this.fz = { on: f.on, c: f.c, cd: this.g.time + f.cd }
  }

  // How much of an effect is worth drawing there: 0 when hidden or far, 1 up close.
  see(x, z) {
    const g = this.g
    const seen = g.view.house.seen
    if (seen.size && !seen.has(g.layout.roomAt(x, z) || g.layout.main)) return 0
    const d = Math.hypot(x - player.position.x, z - player.position.z)
    return d > 24 ? 0 : d > 12 ? 0.4 : 1
  }
  // The hand of whoever did it moves too.
  act(by, clip = 'grab') {
    if (!by || by === this.g.id) return
    const a = this.g.others.get(by)?.avatar
    if (a) clip === 'throw' ? a.play('throw', 0.35) : clip === 'kick' ? a.swing('kick', true, 0) : a.swing('jab', false, 0)
  }

  // --- News from the stage -------------------------------------------------------------------------------------------------
  e_door(n) {
    const D = this.doors[n.i]
    if (!D) return
    const was = D.s
    D.s = n.s
    D.hp = n.hp
    this.solid(D)
    const { x, z } = D.d
    const at = v.set(x, 1.2, z)
    const k = this.see(x, z)
    const mine = n.by === this.g.id
    this.act(n.by, n.k === 'kick' ? 'kick' : 'jab')
    const F = this.g.fx
    if (n.k === 'stop') D.av = 3, D.ang = Math.min(D.ang, 0.6), audio.play('boing', { at, gain: 0.5 })
    else if (n.k === 'shut') {
      audio.play('doorshut', { at, gain: 0.95 })
      D.av = -9
      if (k) F.dust(x, 0.1, z, 8 * k, 0.8)
      if (n.hit) audio.play('heavy1', { at }), camShake(mine ? 0.45 : 0.15 * k), this.stars(x, z, k)
      // Whoever stands in the frame is set down on their own side.
      const r = D.d.axis === 'x' ? player.position.z - z : player.position.x - x
      const l = D.d.axis === 'x' ? player.position.x - x : player.position.z - z
      if (Math.abs(r) < 0.5 && Math.abs(l) < D.d.w / 2) shovePlayer(D.d.nx * Math.sign(r || 1), D.d.nz * Math.sign(r || 1), 5)
    } else if (n.k === 'slam') {
      D.av = -8
      D.ang = 0.6
      audio.play('doorshut', { at, gain: 1, rate: 0.85 })
      audio.play('boing', { at, gain: 0.7, delay: 0.05 })
      this.stars(x, z, k)
      if (mine) this.g.freeze(90), camShake(0.5), camKick(0.5)
    } else if (n.k === 'open') audio.play('dooropen', { at, gain: 0.6 })
    else if (n.k === 'kick') {
      D.av = 16
      audio.play('heavy0', { at })
      audio.breakSound('wood', at, 0.6)
      if (k) F.dust(x, 0.1, z, 14 * k, 1.4)
      if (mine) camKick(0.5), camShake(0.35), this.g.hud.pop('KICKED OPEN!', 'white')
    } else if (n.k === 'bang') {
      D.bang = this.g.time
      D.side = n.side
      D.shake = 0.35 + 0.15 * Math.min(3, n.n)
      audio.play('doorbang', { at, gain: 0.55 + 0.1 * Math.min(3, n.n) })
      if (k && n.hp < 70) this.splinters(x, z, D.d.cold, Math.ceil(4 * k))
      if (n.hp < 30 && !D.warned) (D.warned = true), k && this.g.hud.pop('THE DOOR IS CRACKING!', 'red')
    } else if (n.k === 'barricade') audio.breakSound('wood', at, 0.9), k && this.g.hud.pop('BARRICADE HOLDS!', 'gold')
    else if (n.k === 'burst') {
      audio.play('slam', { at })
      audio.breakSound('wood', at)
      audio.pick('grr', 3, { at, group: 'voice' })
      if (k) this.splinters(x, z, D.d.cold, 18 * k), F.dust(x, 0.1, z, 24 * k, 2), F.ring(at, 1.8, '#ffffff'), camShake(0.6 * k), this.g.hud.pop('THEY BROKE OUT!', 'red')
    }
    if (n.k !== 'bang') D.warned = false
    if (was === 3 && n.s === 0) D.ang = 1
  }
  stars(x, z, k) {
    if (k) this.g.fx.stars(v2.set(x, 1.4, z), 8 * k), this.g.fx.flash(v2, 1, '#ffffff', 0.1)
  }
  splinters(x, z, cold, n) {
    for (let i = 0; i < n; i++) this.g.fx.bit(x + (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 1.2, z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 4, 1 + Math.random() * 2, (Math.random() - 0.5) * 4, 0.04, 0.16, 0.03, cold ? ['#dfeaf2', '#7fb0cc', '#ffffff'][i % 3] : ['#b5472f', '#d9a566', '#7a4a28'][i % 3], 1.8)
  }
  e_mach(n) {
    const A = this.setMach(n)
    if (!A) return
    const { x, y, z, k: kind } = A.m
    const at = v.set(x, y, z)
    const k = this.see(x, z)
    const F = this.g.fx
    this.act(n.by)
    if (n.k === 'hit' || n.k === 'stage') {
      A.shake = 0.3
      audio.impact('metal', at, 0.9)
      if (k) F.sparks(at, (n.k === 'stage' ? 26 : 7) * k)
      if (n.k === 'stage' && n.s < 3) audio.play('zap', { at, gain: 0.6 }), k && this.g.hud.pop(n.s === 1 ? 'DENTED!' : 'SPARKING!', 'gold')
      if (n.s === 3) audio.breakSound('metal', at), k && this.g.hud.pop(`${A.m.name} BURST!`, 'gold')
    } else if (n.k === 'pour') audio.play('glug', { at, gain: 0.8 }), k && F.splashAt(at, '#bfeaff', 10 * k, 1.6)
    else if (n.k === 'heat') (A.heat = n.t), audio.play('hiss', { at, gain: 0.4 })
    else if (n.k === 'dip') audio.play('sizzleup', { at }), k && F.splashAt(at, '#ffc94d', 14 * k, 2)
    else if (n.k === 'in') {
      if (kind === 'fryer') audio.play('sizzleup', { at }), k && F.splashAt(at, '#ffc94d', 30 * k, 3.4)
      else if (kind === 'rail') audio.play('boing', { at })
      else audio.play('doorshut', { at, gain: 0.8, rate: 1.2 })
      if (n.by === this.g.id) camShake(0.25)
    } else if (n.k === 'out') {
      if (kind === 'fryer') audio.play('sizzleup', { at, gain: 0.6 }), k && F.cloud(x, 1.2, z + 1, 1, '#ffffff', 12 * k, 1.1)
      else if (kind === 'panic') audio.play('poof', { at }), k && F.cloud(x - 0.8, 0.8, z, 1.8, '#ffffff', 26 * k, 1.6)
      else if (kind === 'cubicle') audio.breakSound('wood', at, 0.7)
      else if (kind === 'locker') audio.breakSound('metal', at, 0.8)
      else if (kind === 'liftbox') audio.play('ringring', { at, gain: 0.8 })
      else if (kind === 'pool') audio.play('splash', { at }), F.splashAt(at, '#bfeaff', 40, 4)
      else if (kind === 'revolve') audio.play('boing', { at, rate: 1.4 })
    } else if (n.k === 'run') audio.play('whistle', { at, rate: 0.6 }), audio.play('scream1', { at, group: 'voice' })
    else if (n.k === 'charge') audio.play('feedback', { at, gain: 0.7 }), (A.shake = 1.1)
    else if (n.k === 'drop') {
      audio.play('dooropen', { at, rate: 1.5 })
      if (kind === 'curtain') this.g.later(0.45, () => { const [x0, z0, x1, z1] = A.m.area; audio.play('fall0', { at: v.set((x0 + x1) / 2, 1, (z0 + z1) / 2), gain: 1, rate: 0.6 }); for (let i = 0; i < 14; i++) F.cloud((x0 + x1) / 2, 0.9, z0 + ((i + 0.5) * (z1 - z0)) / 14, 0.9, i % 2 ? '#8c3ab5' : '#7a2fa0', 4, 0.9) })
    }
    else if (n.k === 'break') audio.play('zap', { at }), audio.breakSound('metal', at), k && F.sparks(at, 40 * k, '#9fe8ff'), camShake(0.3 * k)
    else if (n.k === 'fixed' && k) audio.play('charged', { at, gain: 0.4 })
  }
  e_freezer(n) {
    this.setFz(n)
    const { at: where = [9, -9] } = this.g.view.house.style?.lock ?? {}
    const at = v.set(where[0], 1, where[1])
    const kind = this.lock?.kind ?? 'cold'
    if (n.k === 'on') this.act(n.by), audio.play('dial', { at, gain: 1 }), audio.play(kind === 'cold' ? 'freeze' : 'hiss', { at, gain: 0.7 }), this.g.hud.pop({ cold: 'FREEZER ON!', gas: 'GAS ON!', steam: 'STEAM ON!' }[kind], 'blue')
    if (n.k === 'off') audio.play('dial', { at, gain: 0.7, rate: 0.7 })
  }
  // The lock-in room did its work: puffed up like a balloon, or cooked pink.
  e_full({ e, k, t }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    if (k === 'gas') {
      d.puff = { t: 0, len: t, scale: d.scale }
      audio.play('squirt', { at: d.pos, rate: 0.6 })
      this.puffed.add(d)
    } else audio.play('hiss', { at: d.pos }), this.g.fx.cloud(d.pos.x, 0.8, d.pos.z, 1, '#ffd9e4', 12, 1.2)
  }
  drawPuffed(dt) {
    for (const d of this.puffed) {
      const f = d.puff
      f.t += dt
      const u = Math.min(1, f.t / f.len)
      d.scale = f.scale * (1 + 0.34 * Math.sin(Math.min(1, u * 1.3) * PI * 0.5) * (u < 0.97 ? 1 : 0))
      d.lift = u < 1 ? Math.sin(u * PI * 0.55) * 1.1 : 0
      if (u < 1 && this.g.dolls.has(d.id) && !d.dead && d.mode !== 'rag') continue
      d.scale = f.scale
      d.lift = 0
      this.puffed.delete(d)
      audio.play('b_balloon', { at: d.pos, rate: 0.7 })
    }
  }
  e_shotball({ m: id, x, z, t }) {
    const A = this.mach.get(id)
    if (!A) return
    const F = this.g.fx
    audio.play('boom', { at: v.set(A.m.x, 1, A.m.z), gain: 0.5, rate: 1.8 })
    const from = [A.m.x + Math.sin(A.m.a) * 0.7, A.m.z + Math.cos(A.m.a) * 0.7]
    for (let i = 0; i < 5; i++) this.g.later((t * i) / 5, () => F.emit(from[0] + ((x - from[0]) * i) / 5, 1.1 + Math.sin((i / 5) * PI) * 0.5, from[1] + ((z - from[1]) * i) / 5, 0, 0, 0, 0.9, 0.28, 0.18, 1, 0.14, 0.16, 0))
    this.g.later(t, () => audio.play('boing', { at: v.set(x, 1, z), gain: 0.6, rate: 1.3 }))
  }
  e_dunk({ x, z }) {
    this.g.fx.confetti(v.set(x, 2.6, z), 50, 2)
    audio.play('cheer', { at: v, gain: 0.8, group: 'voice' })
  }
  e_whistle({ e }) {
    audio.play('whistle', { at: this.g.dolls.get(e)?.pos ?? player.position, gain: 1 })
  }
  e_ring() {
    audio.play('ringring', { gain: 0.9, group: 'ui' })
  }
  e_locked({ t }) {
    this.g.hud.pop(`DOORS LOCKED  ${t} s`, 'red')
    audio.play('doorshut', { gain: 0.9 })
  }
  // A line on the floor, then the beam
  e_laser(n) {
    const F = this.g.fx
    const dot = (k, big) => { for (let u = 0.6; u < n.l; u += big ? 0.35 : 0.7) F.emit(n.x + Math.sin(n.a) * u, big ? 1.1 : 0.08, n.z + Math.cos(n.a) * u, 0, 0, 0, 1, big ? 0.35 : 0.2, 0.25, 1, big ? 0.3 : 0.14, k, 0) }
    for (let i = 0; i < 4; i++) this.g.later((n.t * i) / 4, () => dot(0.3, false))
    audio.play('charged', { at: v.set(n.x, 1, n.z), gain: 0.6 })
    this.g.later(n.t, () => (dot(0.28, true), audio.play('zap', { at: v.set(n.x, 1, n.z), gain: 1, rate: 0.7 })))
  }
  e_gust({ x, z }) {
    const F = this.g.fx
    audio.play('swishL', { at: v.set(x, 1.5, z), gain: 1, rate: 0.5 })
    for (let i = F.count(40); i > 0; i--) { const a = Math.random() * 6.28; F.emit(x + Math.sin(a) * 1.5, 0.3 + Math.random() * 1.8, z + Math.cos(a) * 1.5, Math.sin(a) * 11, 0.3, Math.cos(a) * 11, 1, 1, 1, 0.5, 0.12, 0.7, 0) }
    F.ring(v.set(x, 0.1, z), 7, '#ffffff', 0.6, true)
  }
  e_scan({ x, z }) {
    audio.play('zap', { at: v.set(x, 1, z), gain: 0.7, rate: 1.5 })
    this.g.fx.flash(v, 2, '#6bff9a', 0.2)
  }
  e_copy({ e, by }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    this.act(by)
    this.g.fx.flash(d.center(v), 2.4, '#dfffe8', 0.25)
    audio.play('coin', { at: d.pos, rate: 0.6 })
    for (let i = 0; i < 10; i++) this.g.fx.bit(d.pos.x, 1.1, d.pos.z, (Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.14, 0.004, 0.1, '#ffffff', 2.6, 1)
    if (by === this.g.id) this.g.hud.pop('SAY CHEESE!', 'gold')
  }
  e_trap(n, quiet) {
    const g = this.g
    const d = g.dolls.get(n.e)
    if (!d) return
    const o = n.o ? g.things.list.get(n.o) : null
    if (o) {
      if (g.me.hold === n.o) (g.me.hold = 0), g.hands.hold(''), g.hud.slot(g)
      g.things.hold(o, null)
      o.pinning = true
      g.things.show(o, true)
    }
    Object.assign(d.net, { x: n.x, z: n.z, a: n.a, vx: 0, vz: 0 })
    d.trap = { k: n.k, o, t: n.t, t0: g.time, by: n.by }
    d.predT = 0
    d.heldBy = ''
    d.setState('trap')
    d.yaw = n.a
    this.held.add(d)
    if (quiet) return
    const k = this.see(n.x, n.z)
    if (PINS[n.k]) {
      audio.play('heavy2', { at: d.pos })
      if (k) g.fx.dust(n.x, 0.05, n.z, 14 * k, 1.3), g.hud.pop(STANDING.includes(n.k) ? 'STUCK!' : 'PINNED!', 'gold')
      if (n.by === g.id) camShake(0.4)
    }
    d.express('shocked', 0.6)
  }
  e_untrap({ e }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    this.held.delete(d)
    const o = d.trap?.o
    if (o) (o.pinning = false), (o.st = 'loose')
    d.trap = null
  }
  e_squash({ e, by }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    d.flat = 1
    audio.play('squash', { at: d.pos, gain: 0.8 })
    if (by && by === this.g.id) camKick(0.3), this.g.freeze(50), this.g.fx.stars(d.center(v), 7)
  }
  e_fill({ o, f, by }) {
    f ? this.fill.set(o, f) : this.fill.delete(o)
    if (by === this.g.id && f) this.g.hud.pop(NAME[f] + '!', f === 'water' ? 'blue' : 'gold'), this.g.hud.hint(this.g, 'splash')
    this.g.hud.slot(this.g)
  }
  e_splash(n) {
    const F = this.g.fx
    const k = this.see(n.x, n.z)
    const mine = n.by === this.g.id
    this.act(n.by, 'throw')
    const at = v.set(n.x, 1.3, n.z)
    audio.play('splash', { at, gain: 0.9 })
    if (n.f !== 'water') audio.play('sizzleup', { at, gain: 0.8, delay: 0.12 })
    if (!k) return
    const col = c.set({ water: '#bfeaff', hot: '#dff4ff', oil: '#ffb52e' }[n.f])
    const [r, gg, b] = [col.r, col.g, col.b]
    const N = F.count(64 * k)
    for (let i = 0; i < N; i++) {
      const a = (Math.random() - 0.5) * 0.7
      const s = 4 + Math.random() * 5.5
      const still = !n.dx && !n.dz
      const w = still ? Math.random() * 6.28 : Math.atan2(n.dx, n.dz) + a
      const t = still ? 1 + Math.random() * 3 : s
      F.emit(n.x + n.dx * 0.5, 1.2 + Math.random() * 0.3, n.z + n.dz * 0.5, Math.sin(w) * t, 1.4 + Math.random() * 1.8, Math.cos(w) * t, r, gg, b, 0.95, 0.07 + Math.random() * 0.13, 0.55 + Math.random() * 0.3, -11, 2)
    }
    if (n.f !== 'water') F.cloud(n.x + n.dx * 2.4, 0.5, n.z + n.dz * 2.4, 1, '#ffffff', 6 * k, 0.9)
    if (mine) camKick(0.35), this.g.hands.fist('shove')
  }
  e_evade({ e, k }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    d.dodge = k
    d.dodgeT = 0.6
    const word = { side: 'DODGED!', duck: 'DUCKED!', shield: 'SHIELDED!', fail: 'WHOOPS!', frame: 'HOLDS ON!', push: 'PUSHED BACK!' }[k]
    if (Math.hypot(d.pos.x - player.position.x, d.pos.z - player.position.z) < 9) this.g.hud.pop(word, 'blue')
    audio.play(k === 'shield' ? 'guard' : 'swishL', { at: d.pos })
  }
  e_combo(n) {
    const C = COMBOS[n.id]
    if (!C) return
    v.set(n.x, 1.3, n.z)
    const k = this.see(n.x, n.z)
    audio.play('crit', { at: v, gain: 0.8 })
    audio.play('combo', { at: v, gain: 0.6, rate: 1.3 })
    if (k) this.g.fx.ring(v, 2.2, '#ffe04a', 0.45), this.g.fx.stars(v, 14 * k, '#ffe04a', 4)
    // The one who made it gets the name together with the Cash.
    if (n.by !== this.g.id && k) this.g.hud.pop(C.name, 'purple')
  }
  e_recipe({ id, cash }) {
    this.g.hud.toast(`New in your recipe book: ${COMBOS[id].name}  +$${cash}`)
    audio.play('goal', { group: 'ui', gain: 0.6 })
    void FIRST_COMBO
  }
  e_variety({ n }) {
    this.g.hud.pop(`${n} DIFFERENT KNOCKOUTS!`, 'gold')
  }
  e_shatter({ e }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    d.center(v)
    const k = this.see(v.x, v.z)
    audio.breakSound('ice', v, 1)
    audio.play('freeze', { at: v, gain: 0.8 })
    if (!k) return
    this.g.fx.shatter(v, 'ice', [0.9, 1.6, 0.9], 2.4 * k)
    this.g.fx.cloud(v.x, 0.8, v.z, 1.2, '#e4f8ff', 14 * k, 0.9)
    this.g.fx.flash(v, 1.6, '#dff6ff', 0.14)
    camShake(0.4 * k)
  }
  e_crunch({ e }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    audio.play('eat', { at: d.pos, gain: 1 })
    this.g.fx.splashAt(d.center(v), '#e0a24c', 8, 2.4)
  }
  e_weak({ e }) {
    const d = this.g.dolls.get(e)
    if (d && this.g.time > (this.weakT ?? 0)) (this.weakT = this.g.time + 1.5), this.g.hud.pop('WEAK SPOT!', 'gold'), this.g.fx.flash(d.center(v), 1.4, '#ffe04a')
  }
  e_leader({ e }) {
    const d = this.g.dolls.get(e)
    this.g.hud.pop('THE LEADER IS OUT!', 'gold')
    if (d) this.g.fx.confetti(d.center(v), 20)
  }
  e_tip({ o, dx, dz }) {
    const t = this.g.things.list.get(o)
    if (!t) return
    t.tip = { t: 0, dx, dz }
    audio.play('dooropen', { at: t.p, rate: 0.7 })
    audio.play('slam', { at: t.p, delay: 0.34, gain: 0.7 })
  }
  e_act({ n }) {
    this.g.hud.banner(n === 2 ? 'ALARM! THEY SHUT THE DOORS!' : 'THE PLACE IS FALLING APART!', 'event')
    audio.play('event', { group: 'ui', gain: 0.8 })
  }
  e_dark({ t }) {
    const g = this.g
    g.view.dark = 1
    this.darkT = g.time + t
    audio.play('zap', { gain: 0.5 })
  }

  // --- What E would do ---------------------------------------------------------------------------------------------------------
  vessel() {
    const t = this.g.things.list.get(this.g.me.hold)
    return t && (t.t === 'pot' || t.t === 'bucket') ? t : null
  }
  fillOf() {
    return this.fill.get(this.g.me.hold) ?? ''
  }
  text(A) {
    const me = this.g.me
    const { k } = A.m
    const wait = Math.ceil(A.cd - this.g.time)
    if (k === 'dial') {
      const K = { cold: ['TURN THE COLD OFF', 'DEFROSTING', 'FREEZER', 'TURN TO FREEZING'], gas: ['SHUT THE GAS TAP', 'AIRING THE LAB', 'LAB', 'OPEN THE GAS TAP'], steam: ['TURN THE STEAM OFF', 'COOLING DOWN', 'STEAM ROOM', 'FULL STEAM!'] }[this.lock.kind]
      if (this.fz.on) return K[0]
      const cd = Math.ceil(this.fz.cd - this.g.time)
      if (cd > 0) return `${K[1]}  ${cd} s`
      const n = this.doors.filter((D) => D.d.cold && D.s === 0).length
      return n ? `SHUT ${n} ${this.g.layout.rooms.find((r) => r.id === this.lock.room).name.toUpperCase()} DOOR${n > 1 ? 'S' : ''} FIRST` : K[3]
    }
    if (A.stage === 3) return `BROKEN  ${Math.max(1, wait)} s`
    if (me.holdE) return INTO[k] && !(k === 'rail' && A.e) ? (wait > 0 ? `NOT READY  ${wait} s` : INTO[k]) : ''
    if (k === 'rail') return A.e ? 'SEND IT DOWN THE RAIL!' : ''
    const f = this.fillOf()
    if (this.vessel()) {
      if (k === 'sink') return f === 'water' ? '' : COLD_WORDS.sink
      if (k === 'stove') return f === 'water' ? COLD_WORDS.stove : ''
      if (k === 'fryer') return f === 'oil' ? '' : 'DIP INTO THE HOT OIL'
    }
    if (ALONE[k]) return wait > 0 ? `${ALONE[k][1]}  ${wait} s` : ALONE[k][0]
    if (k === 'locker' && A.e) return 'KICK THE LOCKER!'
    if (k === 'fuse') return 'BREAK THE FUSE BOX'
    if (k === 'amp') return wait > 0 ? `COOLING DOWN  ${wait} s` : 'TURN IT TO THE MAXIMUM'
    if (k === 'winch') return wait > 0 ? `WINDING UP  ${wait} s` : 'DROP THE STAGE LIGHTS'
    return ''
  }
  // The machine or door in front of the player: { op, text, s, thing } or null
  aim(eye, dir) {
    if (!this.on) return null
    let best = null
    let bs = 0.62
    for (const A of this.mach.values()) {
      v.set(A.m.x, A.m.y, A.m.z).sub(eye)
      const l = v.length()
      if (l > 3) continue
      const s = Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / l)))
      if (s >= bs) continue
      const text = this.text(A)
      if (text) (bs = s), (best = { op: A.m.id, text, s, A })
    }
    if (best) {
      const { m: x } = best.A
      const size = { dial: [0.5, 0.64, 0.12], fuse: [0.54, 0.74, 0.18], winch: [0.4, 0.5, 0.3], rail: [0.5, 0.7, 0.5], amp: [1.1, 1, 0.6], sink: [1, 0.3, 0.5], stove: [1.6, 0.3, 0.8], fryer: [2.2, 0.3, 0.8], oven: [0.8, 0.6, 0.12], cubicle: [0.9, 1.9, 0.1], locker: [0.6, 1.9, 0.1], bunsen: [5.6, 0.35, 0.6], boiler: [1.8, 1.8, 0.2], cannon: [1.1, 0.8, 1], benches: [9.8, 1.2, 0.3], curtain: [0.4, 0.5, 0.3], revolve: [2.6, 2.4, 0.3], belt: [6.8, 0.3, 1.1], copier: [1.5, 0.3, 0.9], pool: [0.3, 0.5, 5.6], winlift: [0.4, 0.5, 0.3], liftbox: [0.34, 0.54, 0.12], heli: [0.3, 1.4, 1.2], panic: [1.2, 2, 0.2], fridge: [1.9, 2.1, 0.5] }[x.k] ?? [0.8, 0.8, 0.8]
      const o = this.kitAim
      o.d.size = size
      o.p.set(x.x, x.y, x.z)
      o.q.setFromAxisAngle(Y, x.a)
      best.thing = o
      return best
    }
    for (const D of this.doors) {
      if (D.s === 3 || D.d.lift) continue
      v.set(D.d.x, 1.35, D.d.z).sub(eye)
      const l = v.length()
      if (l > 3) continue
      const s = Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / l)))
      if (s > 0.7 || s >= bs + 0.1) continue
      const under = this.g.time - D.bang < 1.6 && D.s === 1
      bs = s
      best = { op: D.d.id, s, door: D, text: D.s === 0 ? 'SHUT THE DOOR' : D.s === 2 ? 'SLAM IT AGAIN!' : under ? 'HOLD THE DOOR SHUT!' : 'OPEN THE DOOR' }
    }
    return best
  }
  // E went down on something of ours.
  use(a) {
    const g = this.g
    g.hands.fist('grab', 0)
    audio.play('grab', { gain: 0.5 })
    if (a.door && a.text.startsWith('HOLD')) {
      this.holding = a.door.d.i
      this.holdT = g.time
      return g.send('operate', { id: a.op, do: 'hold', on: true })
    }
    g.send('operate', { id: a.op, do: 'use' })
  }
  useUp() {
    if (!(this.holding >= 0)) return
    const id = 'd' + this.holding
    this.holding = -1
    this.g.send('operate', { id, do: 'hold', on: false })
    // Only a tap: it was meant to open.
    if (this.g.time - this.holdT < 0.22) this.g.send('operate', { id, do: 'use' })
  }
  splash() {
    this.g.hud.hintDone('splash')
    this.g.send('operate', { do: 'splash' })
  }
  // A swing that met no ragdoll: a door, a machine, a vending machine? p = the point reached.
  struck(p, o, eye, dir) {
    if (!this.on) return false
    const g = this.g
    const dmg = o.k === 'w' ? OBJ[o.o].dmg * (o.hard ? 0.9 : 0.6) : { hard: 24, kick: 24, shoulder: 20 }[o.mv] ?? 10
    const hard = !!o.hard || o.mv === 'hard' || o.mv === 'kick' || o.mv === 'shoulder'
    const feel = (mat) => (audio.impact(mat, p, 0.9), g.hands.hitStop(0.7), g.freeze(35), camKick(0.2), true)
    for (const D of this.doors) {
      const { d } = D
      if (d.lift) continue
      const across = d.axis === 'x' ? [eye.z - d.z, dir.z, eye.x - d.x, dir.x] : [eye.x - d.x, dir.x, eye.z - d.z, dir.z]
      if (D.s === 1 || D.s === 2) {
        const t = -across[0] / (across[1] || 1e-6)
        if (t < 0 || t > 2.1 || Math.abs(across[2] + across[3] * t) > d.w / 2) continue
        if (!hard && D.s === 1) return D.shake = 0.25, feel('wood')
        g.send('operate', { id: d.id, do: 'bash' })
        return feel('wood')
      }
      // An open leaf in the way of a hard hit slams shut.
      if (D.s === 0 && hard && Math.abs(across[0]) < 1.6) for (const s of [-1, 1]) {
        const e = d.axis === 'x' ? [d.x + (s * d.w) / 2, d.z + d.s * 0.6] : [d.x + d.s * 0.6, d.z + (s * d.w) / 2]
        if (Math.hypot(p.x - e[0], p.z - e[1]) < 0.55) return g.send('operate', { id: d.id, do: 'bash' }), feel('wood')
      }
    }
    for (const A of this.mach.values()) {
      if ((!A.m.hp && !(A.m.k === 'locker' && A.e)) || A.stage === 3) continue
      const w = { stove: 2.8, fryer: 1.2, fridge: 1, boiler: 1.1, locker: 0.5 }[A.m.k]
      const dx = Math.abs(p.x - A.m.x)
      const dz = Math.abs(p.z - A.m.z)
      const side = Math.abs(Math.sin(A.m.a)) > 0.5 // stands across
      if ((side ? dz : dx) > w || (side ? dx : dz) > 0.75 || p.y > 2.4) continue
      g.send('operate', { id: A.m.id, do: 'bash', dmg, hard })
      return feel('metal')
    }
    for (const t of g.things.list.values()) {
      if (!TIPS.includes(t.t) || (t.st !== 'placed' && t.st !== 'loose') || Math.hypot(t.p.x - p.x, t.p.z - p.z) > 0.85) continue
      g.send('operate', { id: 'o' + t.id, do: 'bash', dmg, hard })
      g.things.shakeIt(t, 0.5)
      return feel('metal')
    }
    return false
  }
  // The player came down on somebody who is pinned.
  landed() {
    for (const d of this.held) {
      if (!PINS[d.trap?.k] || STANDING.includes(d.trap.k) || Math.hypot(d.pos.x - player.position.x, d.pos.z - player.position.z) > 1.15) continue
      return this.g.send('operate', { do: 'stomp', e: d.id })
    }
  }
  // The flamethrower sweeps over oil, gas or flour.
  burn(eye, dir) {
    for (let k = 1.5; k < 6.2; k += 0.8) {
      const z = this.g.fx.zoneAt(eye.x + dir.x * k, eye.z + dir.z * k, ['slip', 'gas', 'smoke'])
      if (z && (z.oil || z.k !== 'slip') && segmentClear(eye.x, 1, eye.z, z.x, 1, z.z) > 0.9) return this.g.send('operate', { do: 'light', x: z.x, z: z.z })
    }
  }

  // --- Every frame ------------------------------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.on) return
    const g = this.g
    this.t += dt
    const seen = g.view.house.seen
    const hid = (rooms) => seen.size && !rooms.some((r) => seen.has(r))
    for (const D of this.doors) {
      const { d } = D
      const off = D.s === 3 || hid(d.rooms)
      if (off) {
        if (D.shown) (D.shown = false), D.i.forEach((i) => this.mesh.setVisibleAt(i, false))
        continue
      }
      if (!D.shown) (D.shown = true), (D.still = false), D.i.forEach((i) => this.mesh.setVisibleAt(i, true))
      const to = this.want(D)
      if (D.still && Math.abs(D.ang - to) < 0.002 && D.shake <= 0) continue
      D.av += ((to - D.ang) * 130 - D.av * 13) * Math.min(dt, 0.033)
      D.ang += D.av * Math.min(dt, 0.033)
      if (D.ang < 0) (D.ang = 0), (D.av *= -0.25)
      if (D.ang > 1.12) (D.ang = 1.12), (D.av *= -0.3)
      if (D.shake > 0) D.shake -= dt * 1.4
      D.still = Math.abs(D.av) < 0.01 && Math.abs(D.ang - to) < 0.002 && D.shake <= 0
      const a = (D.ang * 1.75 + (D.shake > 0 ? Math.sin(this.t * 55) * 0.05 * D.shake : 0)) * d.s
      const w = d.w / 2 - 0.02
      const hurt = 1 - D.hp / 100
      for (let i = 0; i < 2; i++) {
        const along = i ? d.b : d.a
        const ry = d.axis === 'x' ? (i ? PI + a : -a) : i ? H - a : -H + a
        q.setFromAxisAngle(Y, ry)
        if (hurt > 0.3) q.multiply(q2.setFromAxisAngle(Z, (i ? 1 : -1) * hurt * 0.03))
        d.axis === 'x' ? v.set(along, 0.01, d.at) : v.set(d.at, 0.01, along)
        this.mesh.setMatrixAt(D.i[i], m.compose(v, q, s1.set(w, 1, 1)))
      }
    }
    for (const A of this.mach.values()) this.drawMach(A, dt, seen)
    this.drawHeld(dt)
    if (this.puffed.size) this.drawPuffed(dt)
    this.drawIce()
    this.drawEyes()
    this.air(dt)
    if (this.darkT && g.time > this.darkT) (this.darkT = 0), g.event !== 'lightsout' && (g.view.dark = 0)
    if ((this.lessonT -= dt) <= 0) (this.lessonT = 0.25), this.teach()
  }
  drawMach(A, dt, seen) {
    const { m: x } = A
    const show = !seen.size || seen.has(x.room)
    if (A.shown !== show) {
      A.shown = show
      for (const i of [A.i, A.needle, A.lamp]) if (i >= 0) this.mesh.setVisibleAt(i, show)
    }
    if (!show) return
    if (A.shake > 0) A.shake -= dt
    q.setFromAxisAngle(Y, x.a)
    const wob = A.shake > 0 ? Math.sin(this.t * 60) * 0.012 : 0
    if (A.i >= 0) {
      if (x.k === 'cubicle') this.mesh.setMatrixAt(A.i, A.e ? m.compose(v.set(x.x + 0.04, 0.02, x.z), q.identity(), s1.setScalar(1)) : ZERO)
      else this.mesh.setMatrixAt(A.i, m.compose(v.set(x.x + wob, x.y, x.z), q, s1.setScalar(1)))
      q.setFromAxisAngle(Y, x.a)
    }
    if (A.needle >= 0) {
      const a = this.fz.on ? 2 : this.fz.cd > this.g.time ? 0.3 : -2
      A.na = (A.na ?? -2) + (a - (A.na ?? -2)) * Math.min(1, dt * 6)
      v.set(0, 0.06, 0.055).applyQuaternion(q)
      v.x += x.x
      v.y += x.y
      v.z += x.z
      this.mesh.setMatrixAt(A.needle, m.compose(v, q2.copy(q).multiply(Q3.setFromAxisAngle(Z, -A.na)), s1.setScalar(1)))
    }
    if (A.lamp >= 0) {
      // Green: ready. Red: not yet. Blue: running. Gold: supercharged.
      const cd = x.k === 'dial' ? this.fz.cd : A.cd
      const now = x.k === 'dial' && this.fz.on ? '#4fb4ff' : cd > this.g.time || A.stage === 3 ? '#ff3b30' : A.sup ? '#ffd23d' : '#46e07a'
      if (now !== A.col) (A.col = now), this.mesh.setColorAt(A.lamp, c.set(now))
      const up = { stove: 0.62, oven: 0.45, fryer: 0.62, fridge: 1.15, rail: 1.45, panic: 1, amp: 0.4 }[x.k] ?? 0.44
      const back = { stove: -0.9, oven: 0.02, fryer: -0.9 }[x.k] ?? 0.03
      this.mesh.setMatrixAt(A.lamp, m.compose(v.set(x.x + Math.sin(x.a) * back, x.y + up, x.z + Math.cos(x.a) * back), q, s1.setScalar(A.sup ? 1.35 + Math.sin(this.t * 6) * 0.15 : 1)))
    }
    if (A.heat > 0) A.heat -= dt
    const busy = (x.k === 'stove' && A.heat > 0) || (x.k === 'fryer' && A.e) || (x.k === 'oven' && A.e)
    if (busy && Math.random() < dt * 24 * this.see(x.x, x.z)) this.g.fx.emit(x.x + (Math.random() - 0.5), x.y + 0.3, x.z + 0.2, 0, 1.2, 0.2, 1, 1, 1, 0.24, 0.25, 0.9, 0.1, 0, 0.6)
    if (A.stage === 2 && Math.random() < dt * 3 * this.see(x.x, x.z)) this.g.fx.sparks(v.set(x.x, x.y + 0.2, x.z), 5)
    if (A.sup && A.stage < 3 && Math.random() < dt * 5 * this.see(x.x, x.z)) this.g.fx.emit(x.x + (Math.random() - 0.5) * 0.8, x.y + 0.2, x.z + Math.cos(x.a) * 0.3, 0, 0.8, 0, 1, 0.8, 0.25, 0.9, 0.07, 0.9, 0, 3)
  }
  // Tables, shelves, drums and ladders on top of or around somebody
  drawHeld(dt) {
    const T = this.g.things
    for (const d of this.held) {
      const t = d.trap?.o
      if (!this.g.dolls.has(d.id) || !d.trap) {
        this.held.delete(d)
        continue
      }
      if (!t?.pinning) continue
      T.show(t, d.show)
      if (!d.show) continue
      const age = this.g.time - d.trap.t0
      const fall = Math.max(0, 1 - age * 7) * 1.1
      const wob = Math.sin(this.t * 9 + d.id) * 0.04
      const F = d.frame
      const k = d.trap.k
      if (k === 'ladder') q.setFromAxisAngle(Y, d.yaw).multiply(q2.setFromAxisAngle(Z, H)), v.copy(F.p[J.head]).y -= 0.02
      else if (k === 'bassdrum') q.setFromAxisAngle(Y, d.yaw).multiply(q2.setFromAxisAngle(X, H)), v.copy(F.p[J.torso]).y += 0.34 * d.scale
      else if (k === 'barrel') q.setFromAxisAngle(Y, d.yaw).multiply(q2.setFromAxisAngle(X, wob)), v.copy(F.p[J.torso]).y += 0.34 * d.scale
      else {
        const flat = t.d.size[1] > 1.2
        q.setFromAxisAngle(Y, d.yaw + 0.4).multiply(q2.setFromAxisAngle(X, (flat ? -H : 0) + wob))
        v.set(d.pos.x, d.floor + 0.34 + (flat ? t.d.size[2] / 2 : t.h) + Math.abs(wob) * 0.6, d.pos.z)
      }
      v.y += fall
      t.p.copy(v)
      t.q.copy(q)
      T.write(t, v, q)
    }
    // Vending machines on their way over
    for (const t of T.list.values()) {
      if (!t.tip) continue
      t.tip.t += dt
      const u = Math.min(1, t.tip.t / 0.35)
      const a = u < 1 ? u * u * 0.9 : Math.max(0, 1 - (t.tip.t - 0.35) * 5) * 0.9
      v2.set(t.tip.dz, 0, -t.tip.dx)
      q.setFromAxisAngle(v2, a).multiply(t.q)
      v.copy(t.p)
      v.x += t.tip.dx * a * 0.5
      v.z += t.tip.dz * a * 0.5
      if (!t.pinning) T.write(t, v, q)
      if (t.tip.t > 0.6 || t.pinning) (t.tip = null), !t.pinning && T.write(t)
    }
  }
  drawIce() {
    let n = 0
    for (const d of this.g.dolls.values()) {
      if (n >= this.iceN) break
      if (!d.show || d.dead || !(d.extra & 128)) continue
      const p = d.frame.p[0]
      const lying = d.mode !== 'anim' || p.y < d.floor + 0.6
      q.setFromAxisAngle(Y, d.yaw)
      if (lying) q.multiply(q2.setFromAxisAngle(X, -H))
      v.set(p.x, d.floor + (lying ? 0.36 : 0), p.z)
      if (lying) v.x += Math.sin(d.yaw) * 0.95, v.z += Math.cos(d.yaw) * 0.95
      this.ice.setMatrixAt(this.iceI[n], m.compose(v, q, s1.setScalar(d.scale)))
      this.ice.setVisibleAt(this.iceI[n++], true)
    }
    for (let i = n; i < (this.iceWas ?? 0); i++) this.ice.setVisibleAt(this.iceI[i], false)
    this.iceWas = n
    this.ice.visible = n > 0
  }
  // An eye over those who have learned your favourite trap
  drawEyes() {
    let n = 0
    const cam = this.g.camera
    for (const d of this.g.dolls.values()) {
      if (n >= EYES) break
      if (!d.show || d.dead || !(d.extra & 8) || d.mode !== 'anim' || Math.hypot(d.pos.x - cam.position.x, d.pos.z - cam.position.z) > 11) continue
      d.headPos(v).y += 0.46 * d.scale + Math.sin(this.t * 3 + d.id) * 0.03
      this.mesh.setMatrixAt(this.eyes[n++], m.compose(v, cam.quaternion, s1.setScalar(0.5)))
    }
    for (let i = n; i < (this.eyeWas ?? EYES); i++) this.mesh.setMatrixAt(this.eyes[i], ZERO)
    this.eyeWas = n
  }
  // Steam from pots, shivering breath, cold fog, gas, wriggling feet
  air(dt) {
    const g = this.g
    const F = g.fx
    const p = player.position
    const near = (x, z, r) => Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / r)
    const { lock, fry } = g.view.house.style ?? {}
    audio.loop('freezer', this.fz.on && lock ? 0.25 + 0.5 * near(...lock.at, 14) * (0.4 + this.fz.c) : 0)
    audio.loop('fry', fry && this.mach.get('fryer')?.e ? 0.7 * near(...fry, 14) : 0)
    if ((this.airT = (this.airT ?? 0) - dt) > 0) return
    this.airT = 0.1
    const f = this.fillOf()
    if (f && f !== 'water') g.hands.worldPoint(g.camera, v), F.emit(v.x, v.y + 0.12, v.z, 0, 0.5, 0, 1, 1, 1, 0.16, 0.05, 0.5, 0, 0, 0.16)
    for (const o of g.others.values()) {
      const x = o.hold > 0 && this.fill.get(o.hold)
      if (!x || x === 'water' || !o.avatar.show || !this.see(o.avatar.pos.x, o.avatar.pos.z)) continue
      const t = g.things.list.get(o.hold)
      if (t && Math.random() < 0.5) F.emit(o.avatar.pos.x + Math.sin(o.avatar.yaw) * 0.4, o.avatar.pos.y + 1.4, o.avatar.pos.z + Math.cos(o.avatar.yaw) * 0.4, 0, 0.6, 0, 1, 1, 1, 0.4, 0.15, 0.8, 0, 0, 0.4)
    }
    if (this.fz.c > 0.05 && lock && g.view.house.seen.has(this.lock?.room)) for (let i = F.count(1 + this.fz.c * 3); i > 0; i--) F.emit(lock.air[0] + Math.random() * lock.air[2], 0.15 + Math.random() * 1.6, lock.air[1] + Math.random() * lock.air[3], (Math.random() - 0.5) * 1.6, -0.1, (Math.random() - 0.5) * 1.6, ...(lock.color ?? [0.88, 0.97, 1]), 0.26, i % 2 ? 0.05 : 0.8, 1.6, 0, 0, i % 2 ? 0 : 0.5)
    for (const D of this.doors) if (D.d.cold && D.s === 1 && this.fz.c > 0.2 && Math.random() < 0.3 * this.see(D.d.x, D.d.z)) F.emit(D.d.x + (D.d.nz ? (Math.random() - 0.5) * 2 : 0), 0.08, D.d.z + (D.d.nx ? (Math.random() - 0.5) * 2 : 0), D.d.nx * (Math.random() - 0.5), 0.05, D.d.nz * (Math.random() - 0.5), 0.9, 0.98, 1, 0.3, 0.5, 1.6, 0, 0, 0.4)
    for (const d of g.dolls.values()) {
      if (!d.show || d.dead) continue
      const x = d.extra
      if (!x) continue
      const k = this.see(d.pos.x, d.pos.z)
      if (k && x & 1 && Math.random() < 0.7 * k) d.center(v), F.emit(v.x + (Math.random() - 0.5) * 0.4, v.y + 0.2, v.z + (Math.random() - 0.5) * 0.4, 0, 1, 0, 1, 1, 1, 0.4, 0.22, 0.8, 0, 0, 0.5)
      if (k && x & 64 && Math.random() < 0.8 * k) F.sparks(d.center(v), 3, '#9fe8ff')
      if (k && x & 16 && Math.random() < 0.15) F.emit(d.pos.x, 0.9, d.pos.z, 0, 0, 0, 1, 0.72, 0.2, 0.9, 0.06, 0.6, -9, 2)
    }
  }
  // --- The first lesson ------------------------------------------------------------------------------------------------------------------
  teach() {
    const g = this.g
    const show = (l) => (g.hud.lesson(l?.text ?? null), (this.guide = l?.to ?? null), this.trace())
    const L = g.lift
    if (L?.open && g.me.st === 'play') {
      const r = g.layout.rooms.find((q) => q.id === 'lift')
      const left = Math.ceil(L.until - g.time)
      const text = L.t > 0 ? ['The lift leaves in ', String(Math.max(0, left)), L.all > 1 ? `   ${L.in} of ${L.all} inside` : ''] : ['Floor done! Get into the ', 'LIFT', '']
      return show({ text, to: g.layout.roomAt(player.position.x, player.position.z) === 'lift' ? undefined : { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, r: 0.8 } })
    }
    if (this.lock?.kind !== 'cold' || this.learned.has('freezer') || !g.profile || g.me.st !== 'play') return show(null)
    let inside = 0
    let solid = 0
    let busy = 0
    for (const d of g.dolls.values()) {
      if (d.dead) continue
      if (d.angry && d.onMe) busy++
      if (g.layout.roomAt(d.pos.x, d.pos.z) !== this.lock.room || d.boss) continue
      inside++
      if (d.extra & 128) solid++
    }
    if (this.wasSolid && !solid && this.fz.cd > g.time) return this.learn('freezer')
    this.wasSolid ||= solid > 0
    const p = player.position
    const kos = g.profile.run.kos ?? 0
    const l = kos < 4 ? null : freezerLesson({
      left: 100 - kos, boss: g.bossOn, busy: busy > 1 && !g.me.holdE, inside, solid, on: this.fz.on, cold: this.fz.c, cd: Math.max(0, this.fz.cd - g.time),
      doors: this.doors.filter((D) => D.d.cold).map((D) => ({ x: D.d.x, z: D.d.z, open: D.s === 0 || D.s === 3 })), dials: this.layout.machines.filter((x) => x.k === 'dial').map((x) => ({ x: x.x + Math.sin(x.a), z: x.z + Math.cos(x.a) })), me: { x: p.x, z: p.z, cold: g.layout.roomAt(p.x, p.z) === this.lock.room }, out: this.lock.out,
    })
    show(l)
  }
  learn(id) {
    this.learned.add(id)
    this.g.hud.lesson(null)
    this.guide = null
    this.path.length = 0
    this.g.hud.toast('You know the freezer now. The book lists more traps to try!')
    try {
      localStorage.setItem('f100-lessons', JSON.stringify([...this.learned]))
    } catch {
      // No storage: it is shown again next time.
    }
  }
  // Points on the floor along the way, for the arrows
  trace() {
    this.path.length = 0
    if (!this.guide || !this.nav) return
    const p = player.position
    const cell = this.nav.nearest(this.guide.x, this.guide.z)
    if (cell !== this.cell) (this.cell = cell), (this.field = this.nav.flow(cell, this.field))
    let { x, z } = p
    for (let i = 0; i < 16; i++) {
      if (Math.hypot(this.guide.x - x, this.guide.z - z) < (this.guide.r ?? 1.4)) break
      if (this.nav.dir(this.field, x, z, OUT) <= 1) break
      x += OUT.x * 0.5
      z += OUT.z * 0.5
      this.path.push([x, z, Math.atan2(OUT.x, OUT.z)])
    }
  }
  // What a special ragdoll wears
  dress(d) {
    const g = { leader: ['crown'], fireman: ['workcap', '#e0201f'], electrician: ['workcap', '#ffd23d'], coward: ['bandana', '#9fd6ff'], big: ['headband', '#e0201f'], trickster: ['tophat', '#7a3df0'] }[d.sp]
    if (!g || d.dressed) return
    d.dressed = true
    for (const x of d.gear) if (x.part === J.head && x.id !== 'bump' && x.id !== 'glasses') x.off = true
    d.addGear(...g)
    void SPECIALS
  }
}
const OUT = { x: 0, z: 0 }
const Q3 = new Quaternion()
void DSTATE, getYaw
