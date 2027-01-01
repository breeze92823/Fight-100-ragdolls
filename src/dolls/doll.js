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
import { carry, gait, onHead, reach, secondHand, twoHanded } from './motion.js'

const N = 33
const PI = Math.PI
export const PART_J = { head: J.head, body: J.torso, armL: J.armL, armR: J.armR, legL: J.legL, legR: J.legR }
const v = new Vector3()
const q = new Quaternion()
const q2 = new Quaternion()
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x)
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
    Object.assign(this, { cyc: Math.random(), gw: 0, dirX: 0, dirZ: 1, bob: 0, shuffle: 0, acc: 0, turn: 0, item: null, itemP: new Vector3(), itemQ: new Quaternion(), holds: false })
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
    Object.assign(this, { role: i.role, seed: i.seed, boss: i.boss, name: i.name, hp: i.hp, hpMax: i.hpMax, segs: i.segs, inj: i.inj, teeth: i.teeth, hits: i.hits, st: i.st, act: i.act, seat: i.seat, guard: i.guard, scale: i.scale * (0.97 + hash01(i.seed, 40) * 0.07), fresh: !!i.fresh, add: !!i.add, decoy: !!i.decoy, holdT: 0, sp: i.sp || '' })
    this.wear = i.wear || ''
    if (first) {
      this.look = makeLook(i.role, i.seed)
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
    this.extra = s.g
    this.guard = !!(s.f & 1)
    this.angry = !!(s.f & 2)
    this.onMe = !!(s.f & 4)
    this.beg = !!(s.f & 128)
    this.setState(s.st)
  }
  setState(st) {
    if (st === this.st) return
    // The body may already fly while the news of an older state arrives.
    if (this.predT > 0 && st !== 'down' && st !== 'ko' && st !== 'held' && st !== 'trap') return
    if (this.trap && st !== 'trap' && st !== 'ko') return // until the stage lets go
    const was = this.st
    this.st = st
    this.stT = 0
    if (st !== 'calm' && st !== 'dummy') this.seat = 0
    if (this.rag && (st === 'getup' || st === 'dazed' || st === 'chase' || st === 'walk' || st === 'circle' || st === 'stun' || st === 'trap' || st === 'bang' || st === 'errand' || st === 'dodge')) this.standUp()
    else if (st === 'trap' && this.mode === 'still') this.standUp()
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
    if (this.dodgeT > 0) this.dodgeT -= dt
    if (this.flat > 0) {
      // Squashed by a door: flat as a pancake, then back into shape
      this.flat = Math.max(0, this.flat - dt * 2.2)
      const k = 1 - 0.55 * Math.min(1, this.flat * 1.4)
      for (let i = 0; i < 10; i++) this.squash[i] = Math.min(this.squash[i], k)
    }
    this.scald = this.extra & 1 ? Math.min(1, (this.scald ?? 0) + dt * 4) : Math.max(0, (this.scald ?? 0) - dt * 0.3)
    this.gold = this.extra & 32 ? 1 : Math.max(0, (this.gold ?? 0) - dt)
    const chill = this.flags & 16 ? 1 : [0, 0.08, 0.3, 0.5][(this.extra >> 1) & 3]
    if (chill < 1) this.ice = (this.ice ?? 0) + (chill - (this.ice ?? 0)) * Math.min(1, dt * 3)
    else this.ice = this.flags & 16 ? Math.min(1, (this.ice ?? 0) + dt * 6) : Math.max(0, (this.ice ?? 0) - dt * 3)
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
    const was = this.speed
    this.speed += (moved / Math.max(dt, 1e-3) - this.speed) * (1 - Math.exp(-10 * dt))
    const ease = 1 - Math.exp(-6 * dt)
    this.acc += ((this.speed - was) / Math.max(dt, 1e-3) - this.acc) * ease
    const yaw = wrap(n.a - this.yaw) * (1 - Math.exp(-(this.mode === 'blend' ? 4 : 9) * dt))
    this.yaw += yaw
    this.turn += (yaw / Math.max(dt, 1e-3) - this.turn) * ease
    // Turning on the spot takes small steps too.
    this.shuffle = this.speed < 0.3 && Math.abs(this.turn) > 0.9 ? Math.abs(yaw) * 0.2 : 0
    const mx = this.pos.x - ox
    const mz = this.pos.z - oz
    const ml = Math.hypot(mx, mz) || 1
    this.mvX = (mx * Math.cos(this.yaw) - mz * Math.sin(this.yaw)) / ml
    this.mvZ = (mx * Math.sin(this.yaw) + mz * Math.cos(this.yaw)) / ml
    this.floor = floorY(this.pos.x, this.pos.z)
    this.animate(dt, moved)
    let hop = 0
    if (this.leapT > 0) {
      this.leapT -= dt
      hop = Math.sin((1 - Math.max(0, this.leapT) / 0.55) * PI) * 1.7
    }
    hop += this.lift ?? 0
    EX.y = this.pose[30] + this.bob
    EX.rx = this.pose[31]
    EX.rz = this.pose[32]
    const seat = this.seat && (this.st === 'calm' || this.act === 'desk') ? this.seat - (HIP - 0.1) * this.scale : 0
    solve(this.frame, this.pos.x, this.pos.y + hop + seat, this.pos.z, this.yaw, this.scale, SUM(this.pose, this.spring), EX)
    this.holds = false
    if (this.item && this.mode === 'anim' && !this.boss && !this.wear) this.grip(dt)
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
    } else if (st === 'dummy') base = this.act === 'panic' ? POSES.taunt : this.act === 'hide' ? POSES.hide : POSES.stand
    else if (st === 'shock') base = POSES.shock
    else if (st === 'trap') (base = this.trapPose()), (rate = 14)
    else if (st === 'bang') base = this.speed > 0.7 ? POSES.panic : t % 3 > 2.5 ? POSES.ram : Math.sin(t * 13 + this.id) > 0 ? POSES.bangA : POSES.bangB, (rate = 20)
    else if (st === 'errand') base = this.speed > 0.6 ? POSES.stand : POSES.lift
    else if (st === 'dodge') (base = this.dodge === 'duck' ? POSES.duck : this.dodge === 'shield' ? POSES.guard : POSES.sidestep), (rate = 26)
    else if (st === 'flee') base = this.beg ? POSES.beg : POSES.panic
    else if (st === 'chase' || st === 'circle' || st === 'rest' || st === 'seek' || st === 'stagger') base = this.guard ? POSES.guard : this.armed ? POSES.hold1 : POSES.fight
    else if (st === 'dazed') base = POSES.dazed
    else if (st === 'getup') base = this.stT < 0.4 ? POSES.knee : POSES.dazed
    else if (st === 'stun') base = this.flags & 16 ? POSES.frozen : this.extra & 65 ? (this.extra & 64 ? POSES.shockwave : POSES.panic) : this.flags & 8 ? POSES.panic : this.flags & 32 ? POSES.blind : POSES.dazed
    if (this.beg && st === 'flee' && this.speed < 0.6) base = POSES.beg
    // Hugging themselves in the cold
    if ((this.extra & 6) >= 4 && !(this.flags & 16) && (st === 'calm' || st === 'walk' || st === 'dummy' || st === 'circle')) base = POSES.cold
    if (this.wear && st !== 'down' && st !== 'trap') base = POSES.blind
    // Attacks: the wind-up holds and trembles, the strike snaps.
    const A = this.atk
    if (A) {
      A.t += dt
      const [w, s] = ATTACK_POSE[A.mv] ?? ATTACK_POSE.punch
      if (A.t < A.w) (base = POSES[w]), (rate = 11)
      else if (A.t < A.w + 0.34 || st === 'dash') (base = POSES[s]), (rate = 34), (walk *= 0.3)
      else this.atk = null
    }
    if (this.mode === 'blend' && this.blendT < 0.5 && st !== 'trap') base = POSES.knee
    W.set(base)
    // The upper body goes with the steps: arms against the legs, shoulders against the hips, a lean into
    // starts and turns. The legs themselves are set after the easing (gait), so that feet stay planted.
    const legs = !this.seat && st !== 'trap' && !(this.flags & 16)
    const load = this.item && twoHanded(this.item.d) ? (onHead(this.item.d) ? 1 : 0.7) : 0
    if (legs) {
      const c1 = Math.cos(this.cyc * PI * 2) * this.gw
      const s1 = Math.sin(this.cyc * PI * 2) * this.gw
      if (base === POSES.stand || base === POSES.fight || base === POSES.hold1) {
        const free = base === POSES.stand ? 1 : 0.35
        const arm = (0.36 + run * 0.55) * walk * free
        W[J.armL * 3] += c1 * arm
        W[J.foreL * 3] -= (0.16 + run * 0.95) * walk * free
        if (base !== POSES.hold1) (W[J.armR * 3] -= c1 * arm), (W[J.foreR * 3] -= (0.16 + run * 0.95) * walk * free)
      }
      const twist = (0.1 + run * 0.1) * (1 - load * 0.6)
      W[J.torso * 3] += run * 0.24 * walk + clamp(this.acc * 0.045, -0.2, 0.24) - load * 0.13
      W[J.torso * 3 + 1] -= c1 * twist
      W[J.head * 3 + 1] += c1 * twist * 0.8 // the head looks straight on
      // Weight over the standing leg
      const sway = (0.045 + load * 0.06) * (1 - run * 0.5)
      W[32] += s1 * sway - clamp(this.turn * this.speed * 0.018, -0.2, 0.2)
      W[J.torso * 3 + 2] -= s1 * sway * 0.7
      W[30] -= load * 0.035
      // Too heavy: now and then a stagger
      if (load && Math.sin(t * 0.9 + this.id * 2) > 0.94) W[32] += Math.sin(t * 7) * 0.1, (W[J.torso * 3] -= 0.1)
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
    if ((st === 'dummy' && this.act === 'hide') || this.ice > 0.2) W[2] += Math.sin(t * 46) * (this.ice > 0.2 && this.ice < 0.9 ? 0.045 : 0.018)
    if (this.extra & 64 && !this.dead) for (let i = 0; i < 30; i += 3) W[i + (i % 2)] += Math.sin(t * 70 + i) * 0.16
    if (this.scald > 0.4 && st === 'stun') W[30] += Math.abs(Math.sin(t * 13)) * 0.16 // hopping
    if (st === 'trap' && !(this.flags & 16)) this.wriggle(W, t)
    if (st === 'flee' && base === POSES.panic) (W[J.armL * 3 + 2] += Math.sin(t * 15) * 0.3), (W[J.armR * 3 + 2] -= Math.sin(t * 15 + 1) * 0.3)
    if (A && A.t < A.w) (W[0] += Math.sin(t * 40) * 0.02 * (A.t / A.w)), (W[30] -= 0.05 * (A.t / A.w))
    if (this.flags & 16) rate = 0.6
    if (this.inj & (INJ.noLegL | INJ.noLegR) && st !== 'down') (W[30] -= 0.02), (W[32] += (this.inj & INJ.noLegL ? 1 : -1) * 0.14), (W[30] += Math.abs(Math.sin(this.cyc * PI * 2)) * 0.12 * walk)
    // The head follows the player.
    if (this.headYaw && !(this.flags & 16)) W[J.head * 3 + 1] += this.headYaw * 0.7, (W[J.head * 3] += this.headPitch ?? 0)
    const k = 1 - Math.exp(-rate * dt)
    const P = this.pose
    for (let i = 0; i < N; i++) P[i] += (W[i] - P[i]) * k
    if (legs) gait(this, P, dt, (moved > 0.0015 * Math.max(1, dt * 60) || this.speed > 0.25 ? moved : 0) / this.scale + this.shuffle, this.mvX, this.mvZ, run, load, this.inj & INJ.legL, this.inj & INJ.legR)
    else (this.gw = 0), (this.bob = 0)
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

  // Both hands on what is carried
  grip(dt) {
    const o = this.item.d
    if (this.gone & ((1 << J.armL) | (1 << J.armR) | (1 << J.foreL) | (1 << J.foreR))) return
    if (twoHanded(o)) return carry(this, this.item, dt), void (this.holds = true)
    if (o.hands !== 2 && o.grip !== 'pole') return
    // The right hand leads, the left one follows along the handle.
    const F = this.frame
    v.set(0, -0.32, 0.02).multiplyScalar(this.scale).applyQuaternion(F.q[J.foreR]).add(F.p[J.foreR])
    q.copy(F.q[J.foreR]).multiply(HAND)
    secondHand(this, HV.copy(v), v.set(0, 1, 0).applyQuaternion(q), Math.min(0.32, o.size[1] * 0.3))
  }
  trapPose() {
    const k = this.trap?.k
    if (k === 'wedge') return POSES.wedged
    if (k === 'bassdrum' || k === 'barrel') return POSES.drum
    if (k === 'ladder') return POSES.panic
    if (k === 'rail') return POSES.hung
    if (k === 'fryer' || k === 'pool') return POSES.dunk
    if (['cubicle', 'panic', 'oven', 'locker', 'benches', 'curtain', 'revolve', 'liftbox', 'winlift'].includes(k)) return Math.sin(this.t * 11) > 0 ? POSES.bangA : POSES.bangB
    return POSES.under
  }
  // Kicking, slapping the floor, waving: always moving, never the same twice.
  wriggle(W, t) {
    const k = this.trap?.k
    const i = this.id
    const a = (j, x, y = 0) => ((W[j * 3] += x), (W[j * 3 + 2] += y))
    if (k === 'rail') return (W[32] += Math.sin(t * 5 + i) * 0.22), a(J.legL, Math.sin(t * 9) * 0.5), a(J.legR, -Math.sin(t * 9 + 1) * 0.5)
    const fast = 0.6 + 0.4 * Math.sin(t * 1.3 + i) // tires, then tries again
    a(J.legL, Math.sin(t * 12 + i) * 0.55 * fast)
    a(J.legR, -Math.sin(t * 12 + i + 0.6) * 0.55 * fast)
    if (k === 'bassdrum' || k === 'barrel') return
    a(J.armL, Math.sin(t * 15 + i) * 0.3 * fast, Math.max(0, Math.sin(t * 8)) * 0.4)
    a(J.armR, Math.sin(t * 14 + i + 2) * 0.3 * fast, -Math.max(0, Math.sin(t * 8 + 2)) * 0.4)
    W[J.head * 3 + 1] += Math.sin(t * 6 + i) * 0.4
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
    else if (this.extra & 65) f = this.t % 0.4 < 0.2 ? FACE.shocked : FACE.scared
    else if (st === 'trap') f = this.t % 2 < 1.1 ? FACE.scared : FACE.yelling
    else if ((this.extra & 6) >= 4) f = FACE.freeze
    else if (st === 'dodge') f = FACE.shocked
    else if (st === 'bang') f = FACE.yelling
    else if (this.beg) f = this.id % 2 ? FACE.begging : FACE.crying
    else if (st === 'down' || st === 'held' || st === 'getup') f = this.t % 3 < 1.5 ? FACE.hurtL : FACE.dizzy
    else if (st === 'dazed' || st === 'stun' || this.flags & 64) f = FACE.dizzy
    else if (st === 'shock') f = FACE.shocked
    else if (st === 'flee' || (st === 'dummy' && this.act === 'hide')) f = FACE.scared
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
    this.trap = null
    this.rag?.dispose()
    this.rag = null
    for (const g of this.gear) this.crowd.removeGear(g.i)
    this.gear = []
  }
}
const EX = { y: 0, rx: 0, rz: 0 }
const HV = new Vector3()
const HAND = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), PI * 0.62) // as in fight/things.js
void reach
const sum = new Float32Array(N)
function SUM(a, b) {
  for (let i = 0; i < N; i++) sum[i] = a[i] + b[i]
  return sum
}
void AT, NECK, PARENT, q2
