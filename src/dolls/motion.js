// How a ragdoll moves its weight: steps whose standing foot stays where it was put down, and arms that
// really hold what they carry. Small closed formulas per frame, nothing is allocated.
import { Quaternion, Vector3 } from 'three'
import { HIP, J, THIGH, UPPER } from './parts.js'

const PI2 = Math.PI * 2
const SHIN = 0.48 // knee to sole
const FORE = 0.34 // elbow to the middle of the hand
const LEG = THIGH + SHIN - 0.008
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)

// --- Steps ------------------------------------------------------------------------------------------------------------
// While a foot stands (share `on` of a cycle) it travels backwards under the body exactly as fast as the
// body moves on; then it swings forward in an arc. Two-bone legs reach for these places.
// d: { cyc, gw, dirX, dirZ, bob, gaitP }, P: pose array (radians), len: metres moved / scale, run 0..1
export function gait(d, P, dt, len, dx, dz, run, load, hurtL, hurtR) {
  const go = len > 0.0012 || d.shuffle > 0
  d.gw += ((go ? 1 : 0) - d.gw) * (1 - Math.exp(-(go ? 14 : 7) * dt))
  if (d.gw < 0.01) return void (d.bob = 0)
  if (len > 1e-4) {
    // Which way the steps go, seen from the body: sideways when circling
    const k = 1 - Math.exp(-10 * dt)
    d.dirX += (dx - d.dirX) * k
    d.dirZ += (dz - d.dirZ) * k
  }
  const n = Math.hypot(d.dirX, d.dirZ) || 1
  const fx = d.dirX / n
  const fz = d.dirZ / n
  const side = Math.abs(fx)
  const cycle = (0.98 + run * 1.15) * (1 - load * 0.28) * (1 - side * 0.35)
  const on = 0.62 - run * 0.24
  const half = (cycle * on) / 2
  const lift = (0.1 + run * 0.16) * (1 - load * 0.35)
  d.cyc = (d.cyc + len / cycle) % 1
  const c2 = Math.cos(d.cyc * PI2 * 2)
  // Lowest with both feet down; when running, lowest in the middle of a stand
  const low = Math.max(0.02, LEG - Math.sqrt(Math.max(0.2, LEG * LEG - half * half))) * 0.86
  d.bob = (-low + (run > 0.5 ? 0.045 * c2 * run : -0.016 * c2) - load * 0.03) * d.gw
  for (let i = 0; i < 2; i++) {
    const hurt = i ? hurtR : hurtL
    const p = (d.cyc + i * 0.5) % 1
    let s
    let up = 0
    if (p < on) s = half * (1 - (2 * p) / on)
    else {
      const u = (p - on) / (1 - on)
      s = half * (-1 + 2 * u * u * (3 - 2 * u))
      up = Math.sin(u * Math.PI) * (hurt ? lift * 0.35 : lift)
    }
    if (hurt) s *= 0.7
    const h = HIP + 0.02 + P[30] + d.bob - up
    const z = s * fz
    const r = clamp(Math.hypot(h, z), 0.3, LEG)
    const a = Math.acos(clamp((THIGH * THIGH + r * r - SHIN * SHIN) / (2 * THIGH * r), -1, 1))
    const k = Math.PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - r * r) / (2 * THIGH * SHIN), -1, 1))
    const g = (i ? J.legR : J.legL) * 3
    const sh = (i ? J.shinR : J.shinL) * 3
    const w = d.gw
    P[g] += (-Math.atan2(z, h) - a - P[g]) * w
    P[g + 1] += (0 - P[g + 1]) * w
    P[g + 2] += (Math.atan2(s * fx, h) + (i ? -0.035 : 0.035) - P[g + 2]) * w
    P[sh] += (k - P[sh]) * w
  }
}

// --- Arms that hold -----------------------------------------------------------------------------------------------------------
const A = new Vector3()
const B = new Vector3()
const C = new Vector3()
const D = new Vector3()
const E = new Vector3()
const q = new Quaternion()
const DOWN = new Vector3(0, -1, 0)
const aim = (rot, dir) => {
  // The smallest turn that points the limb along dir keeps the shape of the arm natural.
  A.copy(DOWN).applyQuaternion(rot)
  rot.premultiply(q.setFromUnitVectors(A, dir))
}
// Bends one arm so that the hand is at `at`. out: which way the elbow points
export function reach(F, arm, fore, at, out, s) {
  const p = F.p[arm]
  const u = UPPER * s
  const f = FORE * s
  B.copy(at).sub(p)
  const l = clamp(B.length(), 0.08, (u + f) * 0.995)
  B.normalize()
  C.copy(out).addScaledVector(B, -out.dot(B))
  if (C.lengthSq() < 1e-5) C.set(0, -1, 0)
  C.normalize()
  const x = (u * u + l * l - f * f) / (2 * l)
  const y = Math.sqrt(Math.max(0, u * u - x * x))
  E.copy(p).addScaledVector(B, x).addScaledVector(C, y) // the elbow
  aim(F.q[arm], D.copy(E).sub(p).normalize())
  F.p[fore].copy(E)
  aim(F.q[fore], D.copy(p).addScaledVector(B, l).sub(E).normalize())
}

// Where both hands are and how far the thing leans (0 upright, 1.57 pointing forward), from the waist:
// carried before the chest, on the head, wound up behind it, and at the end of a blow.
const CARRY = [0.2, 0.4, 0.22]
const HEAD = [1.0, 0.05, 0]
const WIND = [0.98, -0.02, -0.95]
const STRIKE = [0.26, 0.5, 1.75]
const T = new Vector3()
const O = new Vector3()
const X = new Vector3(1, 0, 0)

export const twoHanded = (o) => (o.cls === 'heavy' || o.cls === 'huge') && o.grip !== 'pole'
export const onHead = (o) => o.cls === 'huge' || Math.min(o.size[0], o.size[2]) > 0.85

// The heavy thing `t` in both hands of doll d. Writes d.itemP (its middle) and d.itemQ.
export function carry(d, t, dt) {
  const o = t.d
  const s = d.scale
  const c = (d.hold2 ??= { y: 0.1, z: 0.3, r: 0.2, vy: 0, vz: 0, vr: 0 })
  const atk = d.atk
  const rest = onHead(o) ? HEAD : CARRY
  let to = rest
  let k = 90 // stiffness: heavy things lag behind and swing on
  let damp = 13
  if (atk) {
    if (atk.t < atk.w) (to = WIND), (k = 60), (damp = 14)
    else if (atk.t < atk.w + 0.42) (to = STRIKE), (k = 420), (damp = 24)
  }
  const h = Math.min(dt, 0.03)
  const sway = atk ? 0 : Math.sin(d.cyc * PI2) * 0.09 * d.gw
  c.vy += ((to[0] + (atk ? 0 : Math.abs(Math.sin(d.cyc * PI2)) * -0.03 * d.gw) - c.y) * k - c.vy * damp) * h
  c.vz += ((to[1] - c.z) * k - c.vz * damp) * h
  c.vr += ((to[2] + sway * 0.6 - c.r) * k - c.vr * damp) * h
  c.y += c.vy * h
  c.z += c.vz * h
  c.r += c.vr * h
  const F = d.frame
  const Q = F.q[J.torso]
  const gx = Math.min(0.42, o.size[0] / 2 + 0.01)
  const gy = rest === HEAD ? 0.03 : clamp(o.size[1] * 0.42, 0.1, 0.46)
  const thick = Math.min(0.24, o.size[2] * 0.35)
  O.set(0, c.y * s, (c.z + (atk || rest === HEAD ? 0 : thick)) * s).applyQuaternion(Q).add(F.p[J.torso])
  d.itemQ.copy(Q).multiply(q.setFromAxisAngle(X, c.r))
  if (sway) d.itemQ.multiply(q.setFromAxisAngle(Z, sway))
  // The middle of the thing lies above or below the place where it is held.
  d.itemP.set(0, t.h - gy, 0).applyQuaternion(d.itemQ).add(O)
  for (const side of [1, -1]) {
    T.set(side * gx, 0, rest === HEAD ? 0 : -thick * 0.5).applyQuaternion(d.itemQ).add(O)
    OUT.set(side * 0.8, atk ? 0.1 : -0.7, -0.35).applyQuaternion(Q)
    reach(F, side > 0 ? J.armL : J.armR, side > 0 ? J.foreL : J.foreR, T, OUT, s)
  }
}
// The second hand on brooms, guitars and clubs. axis: along the handle, from the right hand
export function secondHand(d, hand, axis, far) {
  T.copy(hand).addScaledVector(axis, far * d.scale)
  OUT.set(0.7, -0.6, -0.1).applyQuaternion(d.frame.q[J.torso])
  reach(d.frame, J.armL, J.foreL, T, OUT, d.scale)
}
const Z = new Vector3(0, 0, 1)
const OUT = new Vector3()
