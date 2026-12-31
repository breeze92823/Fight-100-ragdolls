// One ragdoll as the browser sees it: smooth movement from the stage's snapshots, animation with
// springy hit reactions on top, the face, visible damage, and the switch to a physics body and back.
import { Quaternion, Vector3 } from 'three'
import { INJ } from '../shared/combat.js'
import { hash01 } from '../shared/rng.js'
import { FACE } from './faces.js'
import { AT, Frame, HIP, J, NECK, PARENT, solve } from './parts.js'
import { ATTACK_POSE, POSES } from './poses.js'
import { makeLook } from './crowd.js'
import { GEAR } from './outfits.js'

const N = 33
const PI = Math.PI
export const PART_J = { head: J.head, body: J.torso, armL: J.armL, armR: J.armR, legL: J.legL, legR: J.legR }
const v = new Vector3()
const q = new Quaternion()
const q2 = new Quaternion()
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
const COVER = { ketchup: 1, hotsauce: 1, mustard: 2, cake: 3, cakeslice: 3, flour: 4, salt: 4, icecream: 3, milkshake: 3 }

export class Doll {
  constructor(info, crowd) {
    this.crowd = crowd
    this.id = info.id
    this.frame = new Frame()
    this.from = new Frame()
    this.pose = new Float32Array(N)
    this.want = new Float32Array(N)
    this.spring = new Float32Array(N) // angular offsets from hits
    this.vel = new Float32Array(N)
    this.stains = new Float32Array(80) // two per part: x y z radius
    this.stainN = new Uint8Array(10)
    this.flash = new Float32Array(10)
    this.squash = new Float32Array(10).fill(1)
    this.face = { a: new Float32Array(4), b: new Float32Array(4), c: new Float32Array(4) }
    this.gear = []
    this.phase = Math.random() * 6
    this.t = Math.random() * 20
    this.show = true
    this.rag = null
    this.mode = 'anim'
    this.look2 = [0, 0]
    this.blinkT = 2 + Math.random() * 3
    this.exprT = 0
    this.set(info)
    this.pos = new Vector3(info.x, info.y, info.z)
    this.yaw = info.a
    this.net = { x: info.x, y: info.y, z: info.z, a: info.a, vx: 0, vz: 0, t: 0 }
    this.speed = 0
    this.floor = info.y
  }
  set(i) {
    const first = !this.role
    Object.assign(this, { role: i.role, seed: i.seed, boss: i.boss, name: i.name, hp: i.hp, hpMax: i.hpMax, segs: i.segs, inj: i.inj, teeth: i.teeth, hits: i.hits, st: i.st, act: i.act, seat: i.seat, guard: i.guard, scale: i.scale * (0.97 + hash01(i.seed, 40) * 0.07), fresh: !!i.fresh, add: !!i.add, decoy: !!i.decoy, holdT: 0 })
    this.wear = i.wear || ''
    if (first) {
      this.look = makeLook(i.role, i.seed, i.boss && i.boss !== 'manager' ? i.boss : i.boss)
      for (const [id, color] of this.look.gear) this.addGear(id, color)
      this.bump = this.addGear('bump')
      this.bump.off = true
    }
    this.refresh()
  }
  addGear(id, color) {
    const g = { id, i: this.crowd.addGear(id, color), part: GEAR[id][0] === 'head' ? J.head : J.torso, on: false, off: false, color }
    this.gear.push(g)
    return g
  }
  // Visible damage from the injury bits.
  refresh() {
    const j = this.inj
    let gone = 0
    if (j & INJ.noHead) gone |= 1 << J.head
    if (j & INJ.noArmL) gone |= (1 << J.armL) | (1 << J.foreL)
    if (j & INJ.noArmR) gone |= (1 << J.armR) | (1 << J.foreR)
    if (j & INJ.noLegL) gone |= (1 << J.legL) | (1 << J.shinL)
    if (j & INJ.noLegR) gone |= (1 << J.legR) | (1 << J.shinR)
    this.gone = gone
    this.torn = j & INJ.torn ? 0.42 : 0
    if (this.bump) this.bump.off = !(j & INJ.bump)
  }
  get dead() {
    return this.st === 'ko'
  }
  headPos(out) {
    return out.copy(this.frame.p[J.head]).add(v.set(0, 0.22 * this.scale, 0).applyQuaternion(this.frame.q[J.head]))
  }
  center(out) {
    return out.copy(this.frame.p[J.torso]).add(v.set(0, 0.28 * this.scale, 0).applyQuaternion(this.frame.q[J.torso]))
  }

  // --- News from the stage --------------------------------------------------------------------------
  snap(s, t) {
    const n = this.net
    const dt = Math.max(0.03, Math.min(0.5, t - n.t))
    n.vx = (s.x - n.x) / dt
    n.vz = (s.z - n.z) / dt
    if (Math.abs(n.vx) + Math.abs(n.vz) > 26) n.vx = n.vz = 0
    n.x = s.x
    n.y = s.y
    n.z = s.z
    n.a = s.a
    n.t = t
    n.age = 0
    this.flags = s.f
    this.guard = !!(s.f & 1)
    this.angry = !!(s.f & 2)
    this.onMe = !!(s.f & 4)
    this.beg = !!(s.f & 128)
    this.setState(s.st)
  }
  setState(st) {
    if (st === this.st) return
    // The body may already fly while the news of an older state arrives.
    if (this.predT > 0 && st !== 'down' && st !== 'ko' && st !== 'held') return
    const was = this.st
    this.st = st
    this.stT = 0
    if (st !== 'calm' && st !== 'dummy') this.seat = 0
    if (this.rag && (st === 'getup' || st === 'dazed' || st === 'chase' || st === 'walk' || st === 'circle' || st === 'stun')) this.standUp()
    else if (st === 'down' && !this.rag && this.mode !== 'rag') this.wantRag = true
    if (st !== 'wind' && st !== 'dash' && st !== 'rest') this.atk = null
    void was
  }

  // --- Hits: the part snaps first, then the body follows --------------------------------------------------
  react(part, dx, dz, force, dmg, point) {
    const j = PART_J[part] ?? 0
    // Strike direction in the doll's own frame
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    const lx = dx * c - dz * s
    const lz = dx * s + dz * c
    const k = Math.min(3.2, 0.7 + force * 0.24)
    const kick = (joint, x, y, z) => {
      this.vel[joint * 3] += x
      this.vel[joint * 3 + 1] += y
      this.vel[joint * 3 + 2] += z
    }
    if (j === J.head) kick(J.head, lz * 17 * k, lx * 12 * k, -lx * 15 * k), kick(J.torso, lz * 5 * k, lx * 3 * k, -lx * 4 * k)
    else if (j === J.torso) kick(J.torso, lz * 11 * k, lx * 7 * k, -lx * 9 * k), kick(J.head, -lz * 9 * k, 0, lx * 8 * k), kick(J.armL, -9 * k, 0, 6 * k), kick(J.armR, -9 * k, 0, -6 * k)
    else if (j === J.armL || j === J.armR) kick(j, -lz * 20 * k, 0, lx * 18 * k), kick(J.torso, lz * 4 * k, lx * 9 * k, 0)
    else kick(j, -lz * 18 * k, 0, lx * 10 * k), kick(J.torso, -lz * 6 * k, 0, 0)
    this.flash[j] = Math.min(1, 0.55 + force * 0.05)
    this.squash[j] = Math.max(0.72, 1 - force * 0.03)
    if (this.rag) {
      const b = this.rag.bodies[j] ? j : 0
      this.rag.push(b, dx * force * 7, force * 4.2, dz * force * 7)
    }
    this.stain(j, point, 0.055 + Math.min(0.09, dmg * 0.0018))
    // The face reacts before the body moves.
    const left = lx > 0
    this.express(dmg > 30 ? 'shocked' : left ? 'hurtL' : 'hurtR', 0.55)
  }
  // Purple marks where hits land; two places per part, growing when hit again.
  stain(j, point, r) {
    if (this.gone & (1 << j)) return
    q.copy(this.frame.q[j]).invert()
    if (point) v.copy(point).sub(this.frame.p[j]).applyQuaternion(q).divideScalar(this.scale)
    else v.set((Math.random() - 0.5) * 0.2, 0.2, 0.15)
    if (j === J.foreR || j === J.armR || j === J.legR || j === J.shinR) v.x = -v.x
    const S = this.stains
    let slot = -1
    for (let i = 0; i < 2; i++) {
      const k = j * 8 + i * 4
      if (S[k + 3] > 0 && Math.hypot(S[k] - v.x, S[k + 1] - v.y, S[k + 2] - v.z) < 0.13) slot = k
    }
    if (slot >= 0) return void (S[slot + 3] = Math.min(j === J.head ? 0.115 : j ? 0.15 : 0.2, S[slot + 3] + r * 0.4))
    slot = j * 8 + (this.stainN[j]++ % 2) * 4
    S[slot] = v.x
    S[slot + 1] = v.y
    S[slot + 2] = v.z
    S[slot + 3] = r + 0.025
  }
  express(name, time) {
    this.expr = FACE[name]
    this.exprT = time
  }
  // Knocks hats and glasses off; returns the pieces so they can fly.
  loseGear() {
    const out = []
    for (const g of this.gear) {
      if (g.off || g.id === 'bump' || g.part !== J.head) continue
      const hair = ['short', 'curls', 'bun', 'long', 'spiky', 'sidepart', 'mohawk', 'beard', 'tache', 'visorhair'].includes(g.id)
      const face = g.id === 'glasses' || g.id === 'shades'
      if (hair || (face && !(this.inj & INJ.glasses)) || (!face && !(this.inj & INJ.hat))) continue
      g.off = true
      out.push(g)
    }
    return out
  }

  // --- Physics body ------------------------------------------------------------------------------------------
  goLimp(Ragdoll, wet) {
    if (this.rag) return this.rag
    this.rag = new Ragdoll(this.frame, this.scale, this.gone, wet)
    this.mode = 'rag'
    this.wantRag = false
    return this.rag
  }
  // Keeps lying as it is without physics (too many bodies, or long asleep).
  freezeBody() {
    if (!this.rag) return
    this.rag.read(this.frame)
    this.rag.dispose()
    this.rag = null
    this.mode = 'still'
  }
  standUp() {
    if (this.mode === 'anim') return
    this.from.copy(this.frame)
    // Lying on the back or on the belly? Turn the animation the same way so nothing twists.
    const t = this.frame.q[J.torso]
    v.set(0, 0, 1).applyQuaternion(t)
    const faceUp = v.y > 0
    v.set(0, 1, 0).applyQuaternion(t) // from waist to neck
    this.yaw = faceUp ? Math.atan2(-v.x, -v.z) : Math.atan2(v.x, v.z)
    const p = this.frame.p[J.torso]
    this.pos.set(p.x, this.net.y, p.z)
    this.pose.set(faceUp ? POSES.lie : POSES.lieF)
    this.spring.fill(0)
    this.vel.fill(0)
    this.rag?.dispose()
    this.rag = null
    this.mode = 'blend'
    this.blendT = 0
    this.riseT = 0
  }

  // --- Every frame ----------------------------------------------------------------------------------------------
  // cam: { x, y, z } where the player's eyes are; near = close enough for full detail
  update(dt, cam, floorY) {
    this.t += dt
    this.stT = (this.stT ?? 0) + dt
    if (this.predT > 0) this.predT -= dt
    for (let i = 0; i < 10; i++) {
      if (this.flash[i] > 0) this.flash[i] = Math.max(0, this.flash[i] - dt * 7)
      if (this.squash[i] < 1) this.squash[i] = Math.min(1, this.squash[i] + dt * 2.2)
    }
    this.ice = this.flags & 16 ? Math.min(1, (this.ice ?? 0) + dt * 6) : Math.max(0, (this.ice ?? 0) - dt * 3)
    this.burnt = this.flags & 8 ? Math.min(0.75, (this.burnt ?? 0) + dt * 0.8) : Math.max(0, (this.burnt ?? 0) - dt * 0.12)
    this.updateFace(dt, cam)
    if (this.mode === 'rag') {
      this.rag.read(this.frame)
      const p = this.frame.p[0]
      this.pos.set(p.x, this.net.y, p.z)
      this.floor = floorY(p.x, p.z)
      return
    }
    if (this.mode === 'still') return
    const n = this.net
    n.age = (n.age ?? 0) + dt
    // Follow the stage: last known place plus a little of the way it was going.
    const ahead = Math.min(n.age, 0.12)
    const tx = n.x + n.vx * ahead
    const tz = n.z + n.vz * ahead
    const k = 1 - Math.exp(-(this.leapT > 0 ? 20 : 13) * dt)
    const ox = this.pos.x
    const oz = this.pos.z
    if (Math.hypot(tx - ox, tz - oz) > 6) this.pos.set(tx, n.y, tz)
    else {
      this.pos.x += (tx - ox) * k
      this.pos.z += (tz - oz) * k
      this.pos.y += (n.y - this.pos.y) * (1 - Math.exp(-12 * dt))
    }
    const moved = Math.hypot(this.pos.x - ox, this.pos.z - oz)
    // Never inside the player's face
    if (cam && this.st !== 'calm') {
      const cx = this.pos.x - cam.x
      const cz = this.pos.z - cam.z
      const cd = Math.hypot(cx, cz)
      const min = 0.92 * this.scale
      if (cd < min && cd > 0.01 && Math.abs(cam.y - this.pos.y - 1.6) < 1) (this.pos.x = cam.x + (cx / cd) * min), (this.pos.z = cam.z + (cz / cd) * min)
    }
    this.speed += (moved / Math.max(dt, 1e-3) - this.speed) * (1 - Math.exp(-10 * dt))
    this.yaw += wrap(n.a - this.yaw) * (1 - Math.exp(-(this.mode === 'blend' ? 4 : 11) * dt))
    this.floor = floorY(this.pos.x, this.pos.z)
    this.animate(dt, moved)
    let hop = 0
    if (this.leapT > 0) {
      this.leapT -= dt
      hop = Math.sin((1 - Math.max(0, this.leapT) / 0.55) * PI) * 1.7
    }
    EX.y = this.pose[30]
    EX.rx = this.pose[31]
    EX.rz = this.pose[32]
    const seat = this.seat && (this.st === 'calm' || this.act === 'desk') ? this.seat - (HIP - 0.1) * this.scale : 0
    solve(this.frame, this.pos.x, this.pos.y + hop + seat, this.pos.z, this.yaw, this.scale, SUM(this.pose, this.spring), EX)
    if (this.mode === 'blend') {
      this.blendT += dt / 0.42
      if (this.blendT >= 1) this.mode = 'anim'
      else {
        const u = this.blendT
        this.frame.blend(this.from, this.frame, u * u * (3 - 2 * u))
      }
    }
  }

  animate(dt, moved) {
    const t = this.t
    const W = this.want
    const st = this.st
    let base = POSES.stand
    let rate = 9
    let walk = Math.min(1, this.speed / 1.2)
    const run = Math.min(1, Math.max(0, (this.speed - 1.6) / 2.4))
    const beat = (this.beat ?? t * 2) * PI // music beats
    if (st === 'calm' || (st === 'walk' && this.act === 'dance')) {
      const a = this.act
      if (a === 'clap') base = Math.sin(beat * 2) > 0 ? POSES.clapA : POSES.clapB, (rate = 22)
      else if (a === 'dance') base = Math.sin(beat) > 0 ? POSES.danceA : POSES.danceB
      else if (a === 'guitar' || a === 'bass') base = POSES.guitar
      else if (a === 'sing') base = POSES.sing
      else if (a === 'drum') (base = Math.sin(beat * 2) > 0 ? POSES.drumA : POSES.drumB), (rate = 24)
      else if (a === 'keys' || a === 'cashier') base = POSES.keys
      else if (a === 'cook') base = POSES.cook
      else if (a === 'work') base = POSES.work
      else if (a === 'desk') base = POSES.desk
      else if (a === 'talk') base = Math.sin(t * 0.8 + this.id) > -0.2 ? POSES.talk : POSES.stand
      else if (a === 'serve') base = POSES.carry
      else if (this.seat) base = Math.sin(t * 0.5 + this.id * 2) > 0.45 ? POSES.eat : POSES.sit
    } else if (st === 'dummy') base = this.act === 'panic' ? POSES.taunt : POSES.hide
    else if (st === 'shock') base = POSES.shock
    else if (st === 'flee') base = this.beg ? POSES.beg : POSES.panic
    else if (st === 'chase' || st === 'circle' || st === 'rest' || st === 'seek' || st === 'stagger') base = this.guard ? POSES.guard : this.armed ? POSES.hold1 : POSES.fight
    else if (st === 'dazed') base = POSES.dazed
    else if (st === 'getup') base = this.stT < 0.4 ? POSES.knee : POSES.dazed
    else if (st === 'stun') base = this.flags & 16 ? POSES.frozen : this.flags & 8 ? POSES.panic : this.flags & 32 ? POSES.blind : POSES.dazed
    if (this.beg && st === 'flee' && this.speed < 0.6) base = POSES.beg
    if (this.wear && st !== 'down') base = POSES.blind
    // Attacks: the wind-up holds and trembles, the strike snaps.
    const A = this.atk
    if (A) {
      A.t += dt
      const [w, s] = ATTACK_POSE[A.mv] ?? ATTACK_POSE.punch
      if (A.t < A.w) (base = POSES[w]), (rate = 11)
      else if (A.t < A.w + 0.34 || st === 'dash') (base = POSES[s]), (rate = 34), (walk *= 0.3)
      else this.atk = null
    }
    if (this.mode === 'blend' && this.blendT < 0.5) base = POSES.knee
    W.set(base)
    // Walking and running: phase follows the distance, so feet stay planted.
    if (walk > 0.02 && !this.seat) {
      this.phase += (moved / (0.95 + run * 0.75)) * PI
      const s1 = Math.sin(this.phase)
      const c1 = Math.cos(this.phase)
      const hip = (0.42 + run * 0.42) * walk
      const legs = (g, sh, sw, li, hurt) => {
        const h = hurt ? 0.45 : 1
        W[g * 3] = -sw * hip * h
        W[sh * 3] = Math.max(0, li) * (0.7 + run * 0.7) * walk * h + 0.05
      }
      legs(J.legL, J.shinL, s1, c1, this.inj & INJ.legL)
      legs(J.legR, J.shinR, -s1, -c1, this.inj & INJ.legR)
      if (base === POSES.stand || base === POSES.fight || base === POSES.hold1) {
        const arm = (0.35 + run * 0.6) * walk * (base === POSES.stand ? 1 : 0.35)
        W[J.armL * 3] += s1 * arm
        W[J.armR * 3] -= base === POSES.hold1 ? 0 : s1 * arm
        W[J.foreL * 3] -= run * 0.8 * walk
        W[J.foreR * 3] -= base === POSES.hold1 ? 0 : run * 0.8 * walk
      }
      W[J.torso * 3] += run * 0.2 * walk
      W[J.torso * 3 + 1] += s1 * 0.1 * walk
      W[30] += Math.abs(c1) * 0.035 * walk - 0.02
      // Limping
      if (this.inj & (INJ.legL | INJ.legR)) W[32] += (this.inj & INJ.legL ? 1 : -1) * Math.max(0, s1) * 0.16, (W[30] -= 0.03)
    }
    // Hurt arms hang and swing; the other one does the work.
    for (const [bit, a, f, sg] of [[INJ.armL, J.armL, J.foreL, 1], [INJ.armR, J.armR, J.foreR, -1]]) {
      if (!(this.inj & bit) || this.seat) continue
      W[a * 3] = 0.05 + Math.sin(t * 2.1 + a) * 0.08 - this.speed * 0.05
      W[a * 3 + 1] = 0
      W[a * 3 + 2] = sg * 0.1
      W[f * 3] = -0.05
    }
    // Breathing, small life, dizzy circles, shivers
    const br = Math.sin(t * 1.8 + this.id)
    W[0] += br * 0.02
    W[J.head * 3] -= br * 0.015
    if (st === 'dazed' || this.flags & 64) (W[2] += Math.sin(t * 3.2) * 0.16), (W[0] += Math.cos(t * 3.2) * 0.12), (W[J.head * 3 + 2] += Math.sin(t * 3.2 + 1) * 0.2)
    if (st === 'dummy' || this.ice > 0.2) W[2] += Math.sin(t * 46) * 0.018
    if (st === 'flee' && base === POSES.panic) (W[J.armL * 3 + 2] += Math.sin(t * 15) * 0.3), (W[J.armR * 3 + 2] -= Math.sin(t * 15 + 1) * 0.3)
    if (A && A.t < A.w) (W[0] += Math.sin(t * 40) * 0.02 * (A.t / A.w)), (W[30] -= 0.05 * (A.t / A.w))
    if (this.flags & 16) rate = 0.6
    if (this.inj & (INJ.noLegL | INJ.noLegR) && st !== 'down') (W[30] -= 0.02), (W[32] += (this.inj & INJ.noLegL ? 1 : -1) * 0.14), (W[30] += Math.abs(Math.sin(this.phase * 1.4)) * 0.12 * walk)
    // The head follows the player.
    if (this.headYaw && !(this.flags & 16)) W[J.head * 3 + 1] += this.headYaw * 0.7, (W[J.head * 3] += this.headPitch ?? 0)
    const k = 1 - Math.exp(-rate * dt)
    const P = this.pose
    for (let i = 0; i < N; i++) P[i] += (W[i] - P[i]) * k
    // Springs: stiff enough to come back in about a third of a second
    const S = this.spring
    const V = this.vel
    const h = Math.min(dt, 0.033)
    for (let i = 0; i < 30; i++) {
      if (S[i] === 0 && V[i] === 0) continue
      V[i] += (-190 * S[i] - 15 * V[i]) * h
      S[i] += V[i] * h
      if (S[i] > 1.5) (S[i] = 1.5), (V[i] = 0)
      if (S[i] < -1.5) (S[i] = -1.5), (V[i] = 0)
      if (Math.abs(S[i]) + Math.abs(V[i]) < 1e-3) S[i] = V[i] = 0
    }
  }

  updateFace(dt, cam) {
    const st = this.st
    let f = FACE.calm
    if (this.exprT > 0) this.exprT -= dt
    if (this.exprT > 0 && this.expr) f = this.expr
    else if (this.dead) f = this.id % 2 ? FACE.out : FACE.outTongue
    else if (this.wear || this.flags & 32) f = FACE.blinded
    else if (this.flags & 16) f = FACE.freeze
    else if (this.flags & 8) f = FACE.scared
    else if (this.beg) f = this.id % 2 ? FACE.begging : FACE.crying
    else if (st === 'down' || st === 'held' || st === 'getup') f = this.t % 3 < 1.5 ? FACE.hurtL : FACE.dizzy
    else if (st === 'dazed' || st === 'stun' || this.flags & 64) f = FACE.dizzy
    else if (st === 'shock') f = FACE.shocked
    else if (st === 'flee' || (st === 'dummy' && this.act !== 'panic')) f = FACE.scared
    else if (this.atk) f = this.atk.t < this.atk.w ? FACE.attacking : FACE.yelling
    else if (st === 'circle') f = this.id % 3 ? FACE.angry : FACE.taunt
    else if (st === 'chase' || st === 'wind' || st === 'dash' || st === 'rest' || st === 'seek' || st === 'stagger') f = FACE.angry
    else if (this.act === 'sing') f = Math.sin(this.t * 7) > -0.3 ? FACE.sing : FACE.happy
    else if (this.act === 'clap' || this.act === 'dance') f = FACE.happy
    else if (this.act === 'panic') f = FACE.taunt
    if (this.talkT > 0) {
      this.talkT -= dt
      if (!this.dead && this.exprT <= 0) f = Math.sin(this.t * 19) > 0 ? (this.angry ? FACE.yelling : FACE.talking) : f
    } else if (st === 'calm' && this.id % 4 === 0 && f === FACE.calm) f = FACE.smirk
    const { a, b, c } = this.face
    a[0] = f[0]
    a[1] = f[1]
    a[2] = f[2]
    a[3] = this.teeth
    const j = this.inj
    // Swollen eyes stay nearly shut whatever the mood.
    if (j & INJ.eyeL && a[0] < 4) a[0] = 11
    if (j & INJ.eyeR && a[1] < 4) a[1] = 11
    if (j & INJ.tongue && !this.atk && this.exprT <= 0 && (a[2] === 4 || a[2] === 0 || a[2] === 1)) a[2] = 9
    this.blinkT -= dt
    if (this.blinkT < 0.12) {
      if (a[0] < 4) a[0] = 4
      if (a[1] < 4) a[1] = 4
      if (this.blinkT < 0) this.blinkT = 1.8 + Math.random() * 4
    }
    const kk = 1 - Math.exp(-20 * dt)
    for (let i = 0; i < 4; i++) b[i] += (f[i + 3] - b[i]) * kk
    // Eyes follow the player when close enough.
    const p = this.frame.p[J.head]
    v.set(cam.x - p.x, cam.y - p.y - 0.2, cam.z - p.z)
    const d = v.length()
    let lx = Math.sin(this.t * 0.6 + this.id) * 0.4
    let ly = 0
    this.headYaw = this.headPitch = 0
    if (d < 9 && !this.dead) {
      q.copy(this.frame.q[J.head])
      const world = Math.atan2(v.x, v.z)
      const rel = wrap(world - this.yaw)
      if (Math.abs(rel) < 1.7 && st !== 'flee' && st !== 'dummy' && !(this.act === 'cook' || this.act === 'drum')) this.headYaw = Math.max(-0.9, Math.min(0.9, rel))
      v.applyQuaternion(q.invert()).normalize()
      if (v.z > 0) (lx = Math.max(-1, Math.min(1, v.x * 1.8))), (ly = Math.max(-1, Math.min(1, v.y * 1.8)))
    }
    c[0] += (lx - c[0]) * kk
    c[1] += (-ly - c[1]) * kk
    c[2] = (j & INJ.eyeL ? 1 : 0) + (j & INJ.eyeR ? 2 : 0) + (j & INJ.nose ? 4 : 0)
    c[3] = this.coverT > 0 ? COVER[this.cover] ?? 3 : 0
    if (this.coverT > 0) this.coverT -= dt
  }
  splash(o, time) {
    this.cover = o
    this.coverT = time
  }

  dispose() {
    this.rag?.dispose()
    this.rag = null
    for (const g of this.gear) this.crowd.removeGear(g.i)
    this.gear = []
  }
}
const EX = { y: 0, rx: 0, rz: 0 }
const sum = new Float32Array(N)
function SUM(a, b) {
  for (let i = 0; i < N; i++) sum[i] = a[i] + b[i]
  return sum
}
void AT, NECK, PARENT, q2
