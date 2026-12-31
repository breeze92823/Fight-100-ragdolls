// The ragdoll's body: seven shared part shapes, joint positions, and the forward kinematics that
// turns a pose (27 angles) into ten part matrices. Metres; the doll faces +z, its left is +x.
import { Matrix4, Quaternion, Vector3, Euler } from 'three'
import { COARSE_POINTER } from '../config.js'
import { Kit } from '../world/kit.js'

export const HIP = 0.88
export const NECK = 0.56 // above the waist
export const SHOULDER = [0.3, 0.455]
export const UPPER = 0.29
export const THIGH = 0.4
export const HIP_X = 0.125
export const TALL = 1.86
// order of joints in a pose array, three angles each
export const J = { torso: 0, head: 1, armL: 2, foreL: 3, armR: 4, foreR: 5, legL: 6, shinL: 7, legR: 8, shinR: 9 }
export const JOINTS = Object.keys(J)
export const PARENT = [-1, 0, 0, 2, 0, 4, -1, 6, -1, 8]
// Where a joint sits in its parent (root = waist)
export const AT = [
  [0, 0, 0], [0, NECK, 0.01], [SHOULDER[0], SHOULDER[1], 0], [0, -UPPER, 0], [-SHOULDER[0], SHOULDER[1], 0], [0, -UPPER, 0],
  [HIP_X, 0.02, 0], [0, -THIGH, 0], [-HIP_X, 0.02, 0], [0, -THIGH, 0],
]
// joint -> shape. The right hand has its own mirrored shape: a negative scale would turn it inside out.
export const SHAPE = [['torso'], ['head'], ['upper'], ['fore'], ['upper'], ['foreR'], ['thigh'], ['shin'], ['thigh'], ['shin']]
export const SHAPES = ['torso', 'head', 'upper', 'fore', 'foreR', 'thigh', 'shin']

const LOW = COARSE_POINTER // phones: about half the triangles per ragdoll
const W = '#ffffff'
const o = { shade: 0.06, gloss: 0.35 }
function forearm(k) {
  k.lathe([[0, 0.05], [0.066, 0.03], [0.085, -0.05], [0.074, -0.17], [0.054, -0.25], [0, -0.25]], W, { ...o, seg: LOW ? 7 : 11 })
  // A big hand, half closed
  k.box(0.12, 0.12, 0.085, W, { ...o, y: -0.305, r: 0.034 })
  if (LOW) k.box(0.115, 0.075, 0.07, W, { ...o, y: -0.372, z: 0.018, rx: -0.4, r: 0.028 })
  else for (let i = 0; i < 4; i++) k.ball(0.028, W, { ...o, x: -0.045 + i * 0.03, y: -0.372 + Math.abs(i - 1.5) * 0.006, z: 0.018, s: [0.95, 1.45, 1.3], rx: -0.5, seg: 7 })
  k.ball(0.029, W, { ...o, x: -0.068, y: -0.3, z: 0.045, s: [0.9, 1.7, 1], rz: -0.5, seg: LOW ? 5 : 7 })
}
export function partGeometry(name) {
  if (name === 'foreR') {
    const r = new Kit()
    return r.at(0, 0, 0, 0, () => forearm(r), [-1, 1, 1]).geometry()
  }
  const k = new Kit()
  if (name === 'torso') {
    k.lathe([[0, -0.15], [0.075, -0.14], [0.14, -0.09], [0.172, -0.01], [0.166, 0.1], [0.215, 0.26], [0.245, 0.38], [0.22, 0.47], [0.11, 0.54], [0.085, 0.6], [0, 0.6]], W, { ...o, s: [1.12, 1, 0.7], seg: LOW ? 11 : 16 })
  } else if (name === 'head') {
    k.lathe([[0, 0], [0.13, 0], [0.18, 0.022], [0.2, 0.075], [0.2, 0.345], [0.18, 0.4], [0.13, 0.42], [0, 0.42]], W, { ...o, seg: LOW ? 16 : 22 })
  } else if (name === 'upper') {
    k.lathe([[0, 0.075], [0.07, 0.06], [0.1, 0], [0.098, -0.08], [0.082, -0.2], [0.074, -0.3], [0, -0.33]], W, { ...o, seg: LOW ? 7 : 11 })
  } else if (name === 'fore') {
    forearm(k)
  } else if (name === 'thigh') {
    k.lathe([[0, 0.09], [0.075, 0.08], [0.12, 0], [0.122, -0.1], [0.1, -0.28], [0.086, -0.4], [0, -0.44]], W, { ...o, seg: LOW ? 7 : 11 })
  } else if (name === 'shin') {
    k.lathe([[0, 0.05], [0.07, 0.04], [0.086, -0.02], [0.094, -0.12], [0.074, -0.28], [0.068, -0.38], [0, -0.4]], W, { ...o, seg: LOW ? 7 : 11 })
    k.box(0.155, 0.11, 0.3, W, { ...o, y: -0.425, z: 0.06, r: 0.045 })
  }
  return k.geometry()
}

const q = new Quaternion()
const qp = new Quaternion()
const e = new Euler()
const v = new Vector3()
const ONE = new Vector3(1, 1, 1)

// World transforms of the ten joints, reused for every doll.
export class Frame {
  constructor() {
    this.p = Array.from({ length: 10 }, () => new Vector3())
    this.q = Array.from({ length: 10 }, () => new Quaternion())
  }
  copy(f) {
    for (let i = 0; i < 10; i++) this.p[i].copy(f.p[i]), this.q[i].copy(f.q[i])
    return this
  }
  // this = from -> to by t, joint by joint
  blend(from, to, t) {
    for (let i = 0; i < 10; i++) this.p[i].lerpVectors(from.p[i], to.p[i], t), this.q[i].slerpQuaternions(from.q[i], to.q[i], t)
  }
}
// root: { x, y, z } feet, yaw, pitch, roll, sink (hips lowered); pose: Float32Array(30)
export function solve(frame, x, y, z, yaw, scale, pose, extra) {
  e.set(extra.rx, yaw, extra.rz, 'YXZ')
  qp.setFromEuler(e)
  const hy = (HIP + extra.y) * scale
  for (let i = 0; i < 10; i++) {
    const p = PARENT[i]
    const a = AT[i]
    v.set(a[0] * scale, a[1] * scale, a[2] * scale)
    if (p < 0) {
      v.applyQuaternion(qp) // tilting turns the body around the hips
      frame.p[i].set(x + v.x, y + hy + v.y, z + v.z)
      e.set(pose[i * 3], pose[i * 3 + 1], pose[i * 3 + 2], 'YXZ')
      frame.q[i].copy(qp).multiply(q.setFromEuler(e))
    } else {
      frame.p[i].copy(v.applyQuaternion(frame.q[p])).add(frame.p[p])
      e.set(pose[i * 3], pose[i * 3 + 1], pose[i * 3 + 2], 'YXZ')
      frame.q[i].copy(frame.q[p]).multiply(q.setFromEuler(e))
    }
  }
}
const m = new Matrix4()
const sc = new Vector3()
export function partMatrix(frame, i, scale, out, squash = 1) {
  sc.set(scale * (squash === 1 ? 1 : 2 - squash), scale * squash, scale * (squash === 1 ? 1 : 2 - squash))
  return out.compose(frame.p[i], frame.q[i], sc)
}
export { m, ONE }
