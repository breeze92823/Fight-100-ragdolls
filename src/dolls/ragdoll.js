// A full Rapier ragdoll on the doll's own joints: ten bodies whose origins are the joints, limits in
// readable degrees. Purely visual: the stage says where it should land and it is steered there.
import { G, RAPIER, tune, world } from '../engine/physics.js'
import { AT, PARENT } from './parts.js'

const RAD = Math.PI / 180
const ANG = 3 // Rapier's index of the first angular joint axis
// centre and half size of the box, mass, limits (ball: x y z | hinge: x)
const PARTS = [
  { c: [0, 0.25, 0], h: [0.19, 0.27, 0.12], m: 30 },
  { c: [0, 0.21, 0], h: [0.17, 0.2, 0.17], m: 7, ball: [[-45, 42], [-55, 55], [-35, 35]] },
  { c: [0, -0.12, 0], h: [0.07, 0.15, 0.07], m: 3.4, ball: [[-170, 55], [-50, 45], [-20, 130]] },
  { c: [0, -0.18, 0], h: [0.06, 0.2, 0.06], m: 3, hinge: [-140, 3] },
  { c: [0, -0.12, 0], h: [0.07, 0.15, 0.07], m: 3.4, ball: [[-170, 55], [-45, 50], [-130, 20]] },
  { c: [0, -0.18, 0], h: [0.06, 0.2, 0.06], m: 3, hinge: [-140, 3] },
  { c: [0, -0.16, 0], h: [0.085, 0.2, 0.085], m: 9, ball: [[-115, 35], [-28, 28], [-12, 50]] },
  { c: [0, -0.22, 0.03], h: [0.07, 0.23, 0.09], m: 5, hinge: [-3, 135] },
  { c: [0, -0.16, 0], h: [0.085, 0.2, 0.085], m: 9, ball: [[-115, 35], [-28, 28], [-50, 12]] },
  { c: [0, -0.22, 0.03], h: [0.07, 0.23, 0.09], m: 5, hinge: [-3, 135] },
]

export class Ragdoll {
  // frame: where every joint is now. gone: bits of popped-off parts.
  constructor(frame, scale, gone = 0, wet = false) {
    this.age = 0
    this.bodies = []
    this.scale = scale
    this.still = 0
    this.slam = 0
    for (let i = 0; i < 10; i++) {
      if (gone & (1 << i)) {
        this.bodies.push(null)
        continue
      }
      const d = PARTS[i]
      const p = frame.p[i]
      const q = frame.q[i]
      const b = world.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, Math.max(p.y, 0.06), p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setLinearDamping(0.12).setAngularDamping(1.9).setCcdEnabled(i < 2),
      )
      const s = scale * 0.92
      const c = RAPIER.ColliderDesc.roundCuboid(d.h[0] * s - 0.02, d.h[1] * s - 0.02, d.h[2] * s - 0.02, 0.02).setTranslation(d.c[0] * scale, d.c[1] * scale, d.c[2] * scale)
      c.setMass(d.m).setFriction(wet ? 0.12 : 0.75).setRestitution(0.16).setCollisionGroups(G.DOLL)
      world.createCollider(c, b)
      this.bodies.push(b)
    }
    for (let i = 1; i < 10; i++) {
      const a = this.bodies[PARENT[i] < 0 ? 0 : PARENT[i]]
      const b = this.bodies[i]
      if (!a || !b) continue
      const d = PARTS[i]
      const at = AT[i]
      const pa = { x: at[0] * scale, y: at[1] * scale, z: at[2] * scale }
      const zero = { x: 0, y: 0, z: 0 }
      const data = d.hinge ? RAPIER.JointData.revolute(pa, zero, { x: 1, y: 0, z: 0 }) : RAPIER.JointData.spherical(pa, zero)
      const j = world.createImpulseJoint(data, a, b, true)
      j.setContactsEnabled(false)
      if (d.hinge) j.setLimits(d.hinge[0] * RAD, d.hinge[1] * RAD)
      else d.ball.forEach(([lo, hi], k) => j.rawSet.jointSetLimits(j.handle, ANG + k, lo * RAD, hi * RAD))
    }
  }

  // The body flies the way the strike went; the part that was hit snaps first.
  launch(dx, dz, force, part = 0, up = 1) {
    const k = Math.min(10.5, 1.4 + force * 0.62) * tune.launch
    const lift = Math.min(6.4, 1.3 + force * 0.36) * up * Math.sqrt(tune.launch)
    this.bodies.forEach((b, i) => {
      if (!b) return
      const own = i === part ? 1.75 : i === 0 ? 1.1 : 0.75
      b.setLinvel({ x: dx * k * own, y: lift * (i === part ? 1.3 : 0.9) + Math.random() * 0.5, z: dz * k * own }, true)
    })
    const s = (part === 1 ? -5.5 : part >= 6 ? 5.5 : -3) * Math.min(1.6, force / 6)
    // Around the axis across the strike: head hits flip backwards, leg hits forwards.
    this.bodies[0].setAngvel({ x: -dz * s, y: (Math.random() - 0.5) * 5, z: dx * s }, true)
  }
  aim(x, z) {
    this.land = [x, z]
  }
  carry(vx, vy, vz) {
    for (const b of this.bodies) b?.setLinvel({ x: vx, y: vy, z: vz }, true)
  }

  tick(dt) {
    this.age += dt
    const t = this.bodies[0]
    const v = t.linvel()
    if (this.land && this.age < 1.3) {
      const p = t.translation()
      const k = dt * (this.age < 0.35 ? 2.5 : 6)
      t.setLinvel({ x: v.x + (this.land[0] - p.x - v.x * 0.25) * k, y: v.y, z: v.z + (this.land[1] - p.z - v.z * 0.25) * k }, true)
    }
    if (this.vy < -2.2 && v.y - this.vy > 1.4) this.slam = -this.vy
    this.vy = v.y
    this.still = Math.hypot(v.x, v.y, v.z) < 0.25 ? this.still + dt : 0
  }
  read(frame) {
    for (let i = 0; i < 10; i++) {
      const b = this.bodies[i]
      if (!b) continue
      const p = b.translation()
      const q = b.rotation()
      frame.p[i].set(p.x, p.y, p.z)
      frame.q[i].set(q.x, q.y, q.z, q.w)
    }
  }
  push(i, x, y, z) {
    this.bodies[i]?.applyImpulse({ x, y, z }, true)
  }
  // Limb pops off: its bodies vanish here (the object flies instead).
  drop(i) {
    for (const k of [i, PARENT.indexOf(i)]) {
      if (k > 0 && this.bodies[k]) {
        world.removeRigidBody(this.bodies[k])
        this.bodies[k] = null
      }
    }
  }
  dispose() {
    for (const b of this.bodies) if (b) world.removeRigidBody(b)
    this.bodies = []
  }
}
tune.launch = 1
