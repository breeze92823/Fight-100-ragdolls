// The player's own arms and whatever they hold, drawn over the world with their own camera so they
// never poke through walls. Moves are key poses with springy lag, so weight can be felt.
import { AmbientLight, DirectionalLight, Euler, Group, HemisphereLight, Mesh, MeshPhongMaterial, PerspectiveCamera, Quaternion, Scene, Vector3 } from 'three'
import { CLASS, HARD_MUL } from '../shared/balance.js'
import { OBJ } from '../shared/objects.js'
import { Kit, kitMaterial } from '../world/kit.js'
import { model } from '../world/models.js'

const H = Math.PI / 2
const P = (x, y, z, rx = 0, ry = 0, rz = 0) => [x, y, z, rx, ry, rz]
// Fists: rest, guard, attacks. Right hand; the left one is mirrored. x right, y up, -z forward.
const REST = P(0.3, -0.3, -0.56, -1.02, 0.12, 0.3)
const FIST = {
  rest: REST,
  block: P(0.13, -0.13, -0.46, -0.35, 0.25, 0.42),
  jab: [[0, REST], [0.04, P(0.36, -0.27, -0.4, -1.0, 0.1, 0.35)], [0.09, P(0.05, -0.115, -1.02, -1.5, 0.02, 0.05)], [0.13, P(0.04, -0.12, -0.98, -1.5, 0.02, 0.05)], [0.27, REST]],
  upper: [[0, REST], [0.07, P(0.3, -0.56, -0.42, -1.0, 0, 0.2)], [0.13, P(0.06, -0.02, -0.8, -0.35, 0, 0.1)], [0.2, P(0.03, 0.12, -0.7, 0.05, 0, 0)], [0.44, REST]],
  hard: [[0, P(0.46, -0.2, -0.2, -0.95, -0.25, 0.4)], [0.07, P(0.02, -0.09, -1.18, -1.54, 0, -0.1)], [0.2, P(0, -0.11, -1.1, -1.52, 0, -0.2)], [0.5, REST]],
  charge: P(0.47, -0.2, -0.22, -0.95, -0.25, 0.4),
  shove: [[0, REST], [0.08, P(0.17, -0.16, -0.95, -1.25, 0.1, 0.2)], [0.2, P(0.17, -0.16, -0.93, -1.25, 0.1, 0.2)], [0.45, REST]],
  kick: [[0, REST], [0.1, P(0.5, -0.42, -0.4, -0.7, 0, 0.9)], [0.5, P(0.48, -0.4, -0.42, -0.7, 0, 0.9)], [0.8, REST]],
  shoulder: [[0, REST], [0.06, P(0.1, -0.24, -0.5, -0.5, 0.9, 1.0)], [0.4, P(0.06, -0.22, -0.55, -0.5, 1, 1.05)], [0.8, REST]],
  slam: [[0, REST], [0.14, P(0.24, 0.24, -0.5, -0.4, 0, 0.1)], [0.28, P(0.16, -0.5, -0.72, -2.1, 0, 0)], [0.5, P(0.16, -0.48, -0.7, -2.1, 0, 0)], [0.8, REST]],
  grab: [[0, REST], [0.1, P(0.1, -0.2, -0.95, -1.4, 0, 0.1)], [0.26, REST]],
  eat: [[0, REST], [0.12, P(0.06, -0.12, -0.42, -0.2, 0.4, 0.3)], [0.5, P(0.05, -0.1, -0.4, -0.2, 0.4, 0.3)], [0.7, REST]],
}
// Weapons: the grip in the hand (origin of the model) with the model's y axis up.
const HOLD = {
  handle: P(0.33, -0.3, -0.6, -0.42, 0, -0.16), bottle: P(0.31, -0.3, -0.56, -0.25, 0, -0.1), disc: P(0.33, -0.2, -0.6, -0.5, -0.5, 0.25), pole: P(0.24, -0.62, -0.62, -0.5, 0, 0.32),
  two: P(0.2, -0.62, -0.86, -0.12, -0.3, -0.05), over: P(0, -0.98, -1.35, -0.22, 0.35, 0), palm: P(0.28, -0.32, -0.62, -0.1, -0.2, 0), gun: P(0.26, -0.33, -0.5, 0, Math.PI, 0),
}
const add = (a, b) => a.map((x, i) => x + b[i])
const SWING = {
  slash: (h) => [[0, h], [0.34, P(0.56, -0.02, -0.42, 0.05, 0.3, -1.05)], [1, P(0.06, -0.2, -0.86, -1.35, 0.1, 0.55)], [1.35, P(-0.5, -0.38, -0.62, -1.25, 0.2, 1.65)], [2.4, h]],
  slashB: (h) => [[0, h], [0.34, P(-0.4, -0.02, -0.5, 0.05, -0.3, 1.25)], [1, P(0.04, -0.2, -0.86, -1.35, -0.1, -0.35)], [1.35, P(0.62, -0.36, -0.6, -1.2, -0.2, -1.5)], [2.4, h]],
  over: (h) => [[0, h], [0.42, P(0.16, 0.22, -0.4, 0.85, 0, -0.1)], [1, P(0.05, -0.26, -0.84, -1.75, 0, 0.05)], [1.4, P(0.03, -0.5, -0.8, -2.0, 0, 0.05)], [2.5, h]],
  stab: (h) => [[0, h], [0.35, P(0.34, -0.26, -0.3, -1.4, 0, 0)], [1, P(0.06, -0.15, -1.05, -1.5, 0, 0)], [1.3, P(0.06, -0.16, -1.0, -1.5, 0, 0)], [2.4, h]],
  push: (h) => [[0, h], [0.4, add(h, [0, 0.05, 0.34, 0.2, 0, 0])], [1, add(h, [-0.1, 0.34, -0.5, -0.3, 0.2, 0])], [1.35, add(h, [-0.1, 0.32, -0.46, -0.3, 0.2, 0])], [2.4, h]],
  spin: (h) => [[0, h], [0.4, add(h, [0.4, 0.16, 0.1, 0, 0, -0.5])], [1, add(h, [-0.2, 0.26, -0.3, -0.2, 0, 0.3])], [1.4, add(h, [-0.6, 0.16, 0, 0, 0, 0.7])], [2.4, h]],
  golf: (h) => [[0, h], [0.4, P(0.5, -0.1, -0.35, -2.6, 0, -1.2)], [1, P(0.05, -0.32, -0.8, -2.5, 0, 0.4)], [1.4, P(-0.35, 0.05, -0.7, -0.6, 0, 1.4)], [2.4, h]],
  throw: () => [[0, P(0.42, 0.02, -0.28, 0.5, 0, -0.3)], [1, P(0.12, -0.06, -0.95, -1.5, 0, 0.1)], [1.6, P(0, -0.3, -0.9, -2.0, 0, 0.1)], [2.6, REST]],
}
SWING.flail = SWING.slash
const SCALE = { light: 0.86, medium: 0.72, heavy: 0.62, huge: 0.52 }

const e = new Euler()
const q = new Quaternion()
const v = new Vector3()
function sample(keys, t, out) {
  let i = 0
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++
  const a = keys[i]
  const b = keys[Math.min(i + 1, keys.length - 1)]
  let u = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 1
  u = u * u * (3 - 2 * u)
  for (let k = 0; k < 6; k++) out[k] = a[1][k] + (b[1][k] - a[1][k]) * u
  return out
}

function armGeometry() {
  // Elbow at the origin, the fist at the end of +y, knuckles forward, thumb on the inside.
  const k = new Kit()
  k.shade = 0.1
  const W = '#ffffff'
  const o = { gloss: 0.3 }
  // One smooth shape: forearm, wrist, back of the hand; four knuckles that only just show.
  k.lathe([[0.115, -0.62], [0.118, -0.4], [0.112, -0.2], [0.09, -0.02], [0.074, 0.07], [0.074, 0.12], [0.088, 0.17], [0.098, 0.22], [0.096, 0.27], [0.075, 0.305], [0.04, 0.322], [0, 0.326]], W, { ...o, s: [1.06, 1, 0.8], seg: 26 })
  for (let i = 0; i < 4; i++) {
    const x = -0.072 + i * 0.048
    const y = 0.292 - Math.abs(i - 1.4) * 0.012
    k.ball(0.036, W, { ...o, x, y, z: 0.026, s: [0.92, 0.86, 1.15], seg: 14 })
    k.box(0.046, 0.085, 0.075, W, { ...o, x, y: y - 0.022, z: -0.052, r: 0.022 })
  }
  k.ball(0.044, W, { ...o, x: -0.098, y: 0.2, z: -0.035, s: [0.72, 1.7, 1.05], rz: -0.32, seg: 16 })
  return k.geometry()
}

export class Hands {
  constructor() {
    this.scene = new Scene()
    this.cam = new PerspectiveCamera(58, 1, 0.01, 12)
    this.hemi = new HemisphereLight('#ffffff', '#8f8878', 2.1)
    this.sun = new DirectionalLight('#fff4e0', 1.7)
    this.sun.position.set(-0.6, 2, 0.8)
    this.scene.add(this.hemi, this.sun, new AmbientLight('#ffffff', 0.2))
    this.root = new Group()
    this.scene.add(this.root)
    this.skin = kitMaterial({ key: 'arms', params: { color: '#f6eec0' } })
    const g = armGeometry()
    this.arms = [1, -1].map((s) => {
      const m = new Mesh(g, this.skin)
      m.scale.x = s
      this.root.add(m)
      return { m, s, cur: [...REST], tgt: [...REST], keys: null, t: 0, k: 1 }
    })
    this.objMat = kitMaterial({ key: 'heldobj' })
    this.clearMat = new MeshPhongMaterial({ transparent: true, opacity: 0.4 })
    this.item = new Group()
    this.mesh = new Mesh(undefined, this.objMat)
    this.item.add(this.mesh)
    this.item.visible = false
    this.root.add(this.item)
    this.cur = [...HOLD.handle]
    this.tgt = [...HOLD.handle]
    this.held = null
    this.lag = { x: 0, y: 0, vx: 0, vy: 0, z: 0, vz: 0, r: 0, vr: 0 }
    this.bob = 0
    this.punch = 0
    this.spinV = 0
    this.spinA = 0
    this.bend = 0
    this.side = 0
    this.fade = 1
  }
  setGloves(color) {
    this.skin.color.set(color)
  }
  resize(w, h) {
    this.cam.aspect = w / h
    // Narrow screens: a wider view, so both hands stay visible at the sides.
    this.cam.fov = w >= h ? 58 : 74
    this.cam.updateProjectionMatrix()
    this.narrow = Math.min(1, w / h / 1.5)
  }
  hold(id) {
    this.held = id ? OBJ[id] : null
    this.item.visible = !!id
    this.keys = null
    this.wear = 0
    if (!id) return
    const d = this.held
    this.mesh.geometry = model(id === 'ragdoll' ? 'leg' : id).solid
    const s = SCALE[d.cls] * (d.size[1] > 1.3 ? 0.8 : 1)
    this.mesh.scale.setScalar(s)
    this.mesh.position.set(0, 0, 0)
    this.mesh.rotation.set(0, 0, 0)
    const h = d.size[1] * s
    if (d.grip === 'handle' || d.grip === 'pole') this.mesh.position.y = -0.04 - (d.grip === 'pole' ? 0.18 : 0)
    else if (d.grip === 'bottle') this.mesh.position.y = -h * 0.42
    else if (d.grip === 'disc') this.mesh.position.set(0, h, -d.size[2] * s * 0.42)
    else if (d.grip === 'palm') this.mesh.position.set(0, 0.03, -0.06)
    else if (d.grip === 'gun') this.mesh.position.set(0, -0.06, 0)
    if (id === 'fan') (this.mesh.rotation.x = -H), this.mesh.position.set(0, 0.2, 0.1)
    if (id === 'curtainpole' || id === 'ladder') this.mesh.position.y = -h * 0.4
    if (id === 'bassdrum' || id === 'jukebox' || id === 'vending') this.mesh.rotation.y = Math.PI
    this.base = HOLD[d.grip] ?? HOLD.handle
    this.cur = [this.base[0], this.base[1] - 0.5, this.base[2], ...this.base.slice(3)]
    this.spinV = id === 'fan' ? 9 : 0
  }
  // Fist moves. side: 0 right, 1 left
  fist(name, side = 0, speed = 1) {
    const both = name === 'shove' || name === 'slam' || name === 'kick'
    for (let i = 0; i < 2; i++) if (both || i === side) Object.assign(this.arms[i], { keys: FIST[name], t: 0, k: speed })
  }
  swing(hard) {
    const d = this.held
    const c = CLASS[d.cls]
    let s = d.swing
    if (s === 'slash' || s === 'flail') (s = this.side ? 'slashB' : 'slash'), (this.side ^= 1)
    this.keys = SWING[s](this.base)
    this.unit = c.at * (hard ? 1.25 : 1) // 1 on the key line = the moment it connects
    this.t = 0
    this.hardS = hard
  }
  throwPose() {
    this.keys = SWING.throw()
    this.unit = 0.09
    this.t = 0
  }
  // Resistance when a hit lands: the weapon stops, shakes, bends.
  hitStop(k) {
    this.lag.vz += 2.4 * k
    this.lag.vr += (Math.random() - 0.5) * 5 * k
    this.bend = Math.min(1, this.bend + 0.5 * k)
  }
  kick(z, y = 0) {
    this.lag.vz += z
    this.lag.vy += y
  }

  update(dt, o) {
    // o: { dx, dy look movement, speed, air, block, charge 0..1, aimThrow, hide, dur }
    const L = this.lag
    const h = Math.min(dt, 0.033)
    L.vx += (-o.dx * 0.5 - L.x * 150 - L.vx * 16) * h
    L.vy += (o.dy * 0.4 - L.y * 150 - L.vy * 16) * h
    L.vz += (-L.z * 170 - L.vz * 15) * h
    L.vr += (-L.r * 160 - L.vr * 14) * h
    L.x += L.vx * h
    L.y += L.vy * h
    L.z += L.vz * h
    L.r += L.vr * h
    L.x = Math.max(-0.14, Math.min(0.14, L.x))
    L.y = Math.max(-0.14, Math.min(0.14, L.y))
    this.bob += dt * (o.air ? 2 : 1.6 + o.speed * 1.75)
    const w = Math.min(1, o.speed / 5) * (o.air ? 0.2 : 1)
    const bx = Math.sin(this.bob) * 0.018 * w
    const by = -Math.abs(Math.cos(this.bob)) * 0.026 * w + Math.sin(this.bob * 0.5) * 0.004
    const run = Math.max(0, (o.speed - 5) / 2.4)
    this.fade += ((o.hide ? 0 : 1) - this.fade) * Math.min(1, dt * 12)
    this.root.visible = this.fade > 0.02
    this.root.position.set(L.x + bx, L.y + by - (1 - this.fade) * 0.7 + (o.air ? 0.02 : 0), L.z)
    this.root.rotation.set(L.y * 0.5, -L.x * 0.6, L.r * 0.4 + bx * 0.5)
    const nx = this.narrow < 0.7 ? 0.72 : 1

    // Arms without a weapon
    const free = !this.held
    for (const a of this.arms) {
      a.t += dt * a.k
      if (a.keys && a.t > a.keys.at(-1)[0]) a.keys = null
      const left = a.s < 0
      let rate = 16
      if (a.keys) (sample(a.keys, a.t, a.tgt), (rate = 60))
      else if (free && o.block) a.tgt = [...FIST.block]
      else if (free && o.charge > 0 && left === !!o.chargeSide) {
        a.tgt = [...FIST.charge]
        const sh = o.charge * 0.012
        a.tgt[0] += Math.sin(this.bob * 40 + performance.now() * 0.05) * sh
        a.tgt[1] += Math.cos(performance.now() * 0.06) * sh
      } else {
        a.tgt = [...REST]
        a.tgt[1] += Math.sin(this.bob * 0.5 + (left ? 1.4 : 0)) * 0.006 - run * 0.03
        if (run > 0) (a.tgt[1] += Math.sin(this.bob + (left ? Math.PI : 0)) * 0.05 * run), (a.tgt[2] += Math.cos(this.bob + (left ? Math.PI : 0)) * 0.06 * run)
      }
      const k = 1 - Math.exp(-rate * dt)
      for (let i = 0; i < 6; i++) a.cur[i] += (a.tgt[i] - a.cur[i]) * k
      a.m.visible = true
      if (free || a.keys) this.place(a.m, a.cur, a.s, nx)
    }

    // Weapon
    const d = this.held
    if (!d) return
    let rate = 14
    if (this.keys) {
      this.t += dt
      const u = this.t / this.unit
      if (u > this.keys.at(-1)[0]) this.keys = null
      else sample(this.keys, u, this.tgt), (rate = 55)
    }
    if (!this.keys) {
      this.tgt = [...this.base]
      if (o.block) (this.tgt[0] *= 0.25), (this.tgt[1] += 0.16), (this.tgt[5] += 0.9)
      else if (o.aimThrow) (this.tgt[0] += 0.12), (this.tgt[1] += 0.2), (this.tgt[2] += 0.22), (this.tgt[3] += 0.7)
      else if (o.charge > 0) {
        const s = d.swing === 'over' ? [0.02, 0.4, 0.2, 1.1, 0, 0] : d.swing === 'push' ? [0, 0.05, 0.25, 0.1, 0, 0] : [0.2, 0.22, 0.18, 0.4, 0.2, -0.7]
        this.tgt = this.tgt.map((x, i) => x + s[i] * o.charge)
        this.tgt[0] += Math.sin(performance.now() * 0.05) * 0.008 * o.charge
      }
      this.tgt[1] -= run * 0.05
    }
    const k = 1 - Math.exp(-rate * dt)
    for (let i = 0; i < 6; i++) this.cur[i] += (this.tgt[i] - this.cur[i]) * k
    const c = this.cur
    this.item.position.set(c[0] * nx, c[1], c[2])
    this.item.rotation.set(c[3], c[4], c[5], 'YXZ')
    // Bends when it hits, hangs crooked when nearly broken
    this.bend *= Math.exp(-9 * dt)
    const worn = 1 - (o.dur ?? 1)
    this.item.rotateZ(this.bend * 0.25 + worn * 0.1)
    if (d.id === 'fan') {
      this.spinA += this.spinV * dt
      this.spinV += (9 - this.spinV) * dt
      this.mesh.rotation.set(-H, this.spinA, 0)
    }
    if (d.id === 'nunchucks') this.mesh.rotation.z = Math.sin(this.bob * 0.7) * 0.1 + this.lag.r
    if (d.id === 'ragdoll') this.mesh.rotation.x = Math.sin(performance.now() * 0.02) * 0.12
    // Hands on the grip
    const [R, Lh] = this.arms
    const two = d.hands === 2 || d.cls === 'heavy'
    e.set(c[3], c[4], c[5], 'YXZ')
    q.setFromEuler(e)
    const grip = (a, off, twist) => {
      v.set(...off).applyQuaternion(q)
      const p = [c[0] * nx + v.x, c[1] + v.y, c[2] + v.z]
      // The forearm comes from the lower corner of the view toward the grip.
      const ex = a.s * (0.62 + Math.abs(p[0]) * 0.2)
      const from = v.set(ex, -0.86, -0.12)
      const dir = from.multiplyScalar(-1).add(W.set(...p)).normalize()
      a.m.quaternion.setFromUnitVectors(UP, dir)
      a.m.rotateY(twist)
      a.m.position.set(...p).addScaledVector(dir, -0.215)
    }
    const S = SCALE[d.cls]
    const wide = Math.min(0.32, d.size[0] * S * 0.5 + 0.03)
    if (d.grip === 'two' || d.grip === 'over' || (d.grip === 'palm' && d.hands === 2)) {
      const y = Math.min(0.3, d.size[1] * S * 0.45)
      grip(R, [wide, y, 0.02], 0.5)
      grip(Lh, [-wide, y, 0.02], -0.5)
    } else if (d.grip === 'gun') {
      grip(R, [0, 0.02, -0.16], 0)
      grip(Lh, [0, 0.12, 0.16], 0)
    } else {
      grip(R, [0, 0.03, 0], 0.3)
      if (two || d.grip === 'pole') grip(Lh, [0, d.grip === 'pole' ? 0.42 : 0.2, 0], -0.3)
      else {
        const a = Lh
        this.place(a.m, a.cur, a.s, nx)
      }
    }
  }
  place(m, c, s, nx) {
    m.position.set(c[0] * s * nx, c[1], c[2])
    m.rotation.set(c[3], c[4] * s, c[5] * s, 'YXZ')
    m.translateY(-0.2)
  }
  // Where the held thing is in the world (for throwing and for effects)
  worldPoint(camera, out) {
    const c = this.held ? this.cur : this.arms[0].cur
    return out.set(c[0] * 0.8, c[1] * 0.6, c[2]).applyQuaternion(camera.quaternion).add(camera.position)
  }
}
const UP = new Vector3(0, 1, 0)
const W = new Vector3()
void HARD_MUL
