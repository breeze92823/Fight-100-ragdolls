// Every object in the room: one BatchedMesh for all solid models (one draw call), one for see-through
// ones, and a Rapier body each (asleep until something touches it). Thrown objects are followed tick
// by tick so that they hit ragdolls reliably.
import { BatchedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import { CLASS } from '../shared/balance.js'
import { EFFECTS, OBJ, OBJ_IDS } from '../shared/objects.js'
import { afterTick, alpha, G, onTick, RAPIER, world } from '../engine/physics.js'
import { batchMaterial } from '../world/kit.js'
import { FOOD_MODELS, foodModel, model, POSE } from '../world/models.js'
import { J } from '../dolls/parts.js'

const MAX = 760
const v = new Vector3()
const v2 = new Vector3()
const q = new Quaternion()
const m = new Matrix4()
const ONE = new Vector3(1, 1, 1)
const X = new Vector3(1, 0, 0)
const Y = new Vector3(0, 1, 0)
const LAY = new Quaternion().setFromAxisAngle(X, -Math.PI / 2)
const LEAN = new Quaternion().setFromAxisAngle(X, -0.2)
const ROUND = new Set(['plate', 'cymbal', 'cheese', 'tyre', 'table', 'stool', 'barrel', 'can', 'pot', 'bucket', 'glass', 'drum', 'woodstool', 'soda', 'bin', 'gasbottle', 'globe', 'head', 'extinguisher', 'jelly', 'gravypot', 'schoolbell', 'skull', 'flaskgreen', 'flaskorange', 'flaskpurple', 'stanchion', 'robot', 'coolant', 'dome', 'waterbottle', 'wheel', 'mailsack', 'bathbomb', 'patioheater'])
const BALLS = new Set(['dodgeball', 'basketball', 'bowlingball'])
const BRITTLE = ['glass', 'ceramic', 'ice', 'food', 'balloon']
export const STATE = ['placed', 'fixed', 'loose', 'held', 'fly', 'gone']

export class Things {
  constructor(scene, hooks) {
    this.hooks = hooks // { impact(thing, speed), hitDoll(thing, doll, part, speed, point), dolls(), smash(thing, p) }
    this.list = new Map()
    const geos = OBJ_IDS.map((id) => model(id))
    const foods = Object.keys(FOOD_MODELS).map((id) => foodModel(id))
    const sum = (l, f) => l.reduce((n, g) => n + (g ? f(g) : 0), 0)
    const lows = OBJ_IDS.map((id) => model(id, true).solid)
    const solid = [...geos.map((g) => g.solid), ...lows, ...foods]
    this.mesh = new BatchedMesh(MAX, sum(solid, (g) => g.attributes.position.count), sum(solid, (g) => g.index.count), batchMaterial('things'))
    this.mesh.castShadow = this.mesh.receiveShadow = true
    this.mesh.sortObjects = false
    this.mesh.frustumCulled = false
    this.gid = geos.map((g) => this.mesh.addGeometry(g.solid))
    this.lid = lows.map((g) => this.mesh.addGeometry(g))
    this.foodId = Object.fromEntries(Object.keys(FOOD_MODELS).map((id, i) => [id, this.mesh.addGeometry(foods[i])]))
    const clears = geos.map((g) => g.clear)
    this.glass = new BatchedMesh(60, sum(clears, (g) => g.attributes.position.count), sum(clears, (g) => g.index.count), batchMaterial('glass', true))
    this.glass.sortObjects = false
    this.glass.frustumCulled = false
    this.glass.renderOrder = 4
    this.cid = clears.map((g) => (g ? this.glass.addGeometry(g) : -1))
    this.free = []
    this.cfree = []
    this.flying = new Set()
    this.moving = new Set()
    this.maxMoving = 120
    this.main = '' // the room that counts when none fits
    this.sharp = 13 // farther things use the low-detail model
    this.reach = 13 // metres round the player in which things have a body
    this.near = 99 // small things farther away than this are not drawn
    scene.add(this.mesh, this.glass)
    onTick((dt) => this.before(dt))
    afterTick((dt) => this.after(dt))
  }
  inst(g) {
    const i = this.free.pop() ?? this.mesh.addInstance(g)
    this.mesh.setGeometryIdAt(i, g)
    this.mesh.setVisibleAt(i, true)
    return i
  }

  // --- Life of a thing ----------------------------------------------------------------------------------------
  add([id, ti, st, x, y, z, r], x2 = {}) {
    let t = this.list.get(id)
    const d = OBJ[OBJ_IDS[ti]]
    if (t) this.unbody(t)
    else {
      t = { id, t: d.id, d, p: new Vector3(), q: new Quaternion(), pp: new Vector3(), pq: new Quaternion(), ti, i: this.inst(this.gid[ti]), low: false, c: -1, h: d.size[1] / 2, wob: 0, wobV: 0, shown: true, big: Math.max(...d.size) }
      if (this.cid[ti] >= 0) {
        t.c = this.cfree.pop() ?? this.glass.addInstance(this.cid[ti])
        this.glass.setGeometryIdAt(t.c, this.cid[ti])
        this.glass.setVisibleAt(t.c, true)
      }
      this.list.set(id, t)
    }
    t.st = STATE[st]
    t.holder = null
    t.mine = null
    t.fly = null
    this.flying.delete(t)
    this.moving.delete(t)
    t.shake = 0
    this.placeAt(t, x, y, z, r, !!x2.exact)
    if (t.st !== 'held' && t.st !== 'gone') this.body(t, x2)
    this.show(t, t.st !== 'gone' && t.st !== 'held')
    this.write(t)
    return t
  }
  // Resting place: y is the bottom, r the turn.
  placeAt(t, x, y, z, r, loose) {
    const pose = POSE[t.t]
    t.q.setFromAxisAngle(Y, r)
    let up = t.h
    if (pose === 'lay' || (loose && t.d.size[1] > 1.2)) (up = t.d.size[2] / 2), t.q.multiply(LAY)
    else if (pose === 'lean' && !loose) t.q.multiply(LEAN)
    t.p.set(x, y + up, z)
    t.pp.copy(t.p)
    t.pq.copy(t.q)
    t.base = y
  }
  body(t, x2 = {}) {
    const [w, h, d] = t.d.size
    if (t.st === 'fixed' && t.d.hang) return
    const fixed = t.st === 'fixed'
    const desc = fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic()
    desc.setTranslation(t.p.x, t.p.y + 0.004, t.p.z).setRotation({ x: t.q.x, y: t.q.y, z: t.q.z, w: t.q.w }).setLinearDamping(0.15).setAngularDamping(0.6)
    if (!fixed && !x2.awake) desc.setSleeping(true)
    const b = world.createRigidBody(desc)
    const k = 0.96
    const c = BALLS.has(t.t) ? RAPIER.ColliderDesc.ball(h / 2) : ROUND.has(t.t) ? RAPIER.ColliderDesc.cylinder((h / 2) * 0.99, (Math.min(w, d) / 2) * k) : RAPIER.ColliderDesc.cuboid((w / 2) * k, (h / 2) * 0.99, (d / 2) * k)
    const small = t.big < 0.75 && t.d.cls !== 'huge'
    c.setMass(Math.max(0.2, t.d.kg)).setFriction(t.d.mat === 'ice' ? 0.05 : 0.7).setRestitution(EFFECTS[t.d.fx]?.ball ? 0.72 : t.d.mat === 'rubber' || t.d.mat === 'plastic' ? 0.4 : 0.18).setCollisionGroups(small ? G.SMALL : G.PROP)
    world.createCollider(c, b)
    b.userData = t
    t.b = b
  }
  unbody(t) {
    if (!t.b) return
    world.removeRigidBody(t.b)
    t.b = null
    this.flying.delete(t)
    this.moving.delete(t)
  }
  remove(id) {
    const t = this.list.get(id)
    if (!t) return
    this.unbody(t)
    this.mesh.setVisibleAt(t.i, false)
    this.free.push(t.i)
    if (t.twin !== undefined) this.mesh.setVisibleAt(t.twin, false), this.free.push(t.twin)
    if (t.c >= 0) this.glass.setVisibleAt(t.c, false), this.cfree.push(t.c)
    this.list.delete(id)
  }
  show(t, on) {
    if (t.shown === on) return
    t.shown = on
    this.mesh.setVisibleAt(t.i, on)
    if (t.c >= 0) this.glass.setVisibleAt(t.c, on)
  }
  // Matrix from the body's centre
  write(t, p = t.p, r = t.q, s = ONE) {
    m.compose(v.set(0, -t.h * s.y, 0).applyQuaternion(r).add(p), r, s)
    this.mesh.setMatrixAt(t.i, m)
    if (t.c >= 0) this.glass.setMatrixAt(t.c, m)
  }
  wake(t) {
    if (!t.b || t.st === 'fixed') return
    t.b.wakeUp()
    this.moving.add(t)
  }

  // --- Physics ticks ---------------------------------------------------------------------------------------------------
  before(dt) {
    for (const t of this.moving) if (t.b) t.pp.copy(t.p), t.pq.copy(t.q)
    for (const t of this.flying) if (t.b && t.fly?.own) this.hooks.flying(t, dt)
  }
  after(dt) {
    world.forEachActiveRigidBody((b) => {
      const t = b.userData
      if (t?.d && !this.moving.has(t)) this.moving.add(t), t.pp.copy(t.p), t.pq.copy(t.q), (t.vv = null)
    })
    for (const t of this.moving) {
      if (!t.b) {
        this.moving.delete(t)
        continue
      }
      const p = t.b.translation()
      const r = t.b.rotation()
      const l = t.b.linvel()
      t.p.set(p.x, p.y, p.z)
      t.q.set(r.x, r.y, r.z, r.w)
      const sp = Math.hypot(l.x, l.y, l.z)
      // A sudden change of speed is a knock: sound, dust, breaking.
      if (t.vv) {
        const dv = Math.hypot(l.x - t.vv.x, l.y - t.vv.y + 20 * dt, l.z - t.vv.z)
        if (dv > 1.6) this.hooks.impact(t, dv)
      }
      t.vv = l
      if (t.fly) this.follow(t, sp, dt)
      if (t.b?.isSleeping()) {
        this.moving.delete(t)
        t.pp.copy(t.p)
        t.pq.copy(t.q)
        this.write(t)
        if (t.told) (t.told = false), this.hooks.rest(t)
      }
      if (p.y < -4) this.hooks.lost(t)
    }
    // Too much is moving: the farthest come to rest at once.
    if (this.moving.size > this.maxMoving) {
      let n = this.moving.size - this.maxMoving
      for (const t of this.moving) if (n > 0 && !t.fly) t.b.sleep(), n--
    }
  }
  // A thrown thing on its way.
  follow(t, sp, dt) {
    const f = t.fly
    f.t += dt
    if (f.curve) {
      const l = t.vv
      const a = f.curve * dt * 1.5
      t.b.setLinvel({ x: l.x * Math.cos(a) + l.z * Math.sin(a), y: l.y + 14 * dt, z: -l.x * Math.sin(a) + l.z * Math.cos(a) }, true)
      t.b.setAngvel({ x: 0, y: 22, z: 0 }, true)
    }
    if (f.mine && sp > 2.4) {
      for (const d of this.hooks.dolls()) {
        if (f.hit.has(d.id) || d.st === 'ko' || !d.show) continue
        const part = this.touch(t, d)
        if (!part) continue
        f.hit.add(d.id)
        const keep = this.hooks.hitDoll(t, d, part, sp, HP)
        if (!t.b) return
        if (keep && EFFECTS[t.d.fx]?.ball) {
          this.toNext(t, d)
          break
        }
        if (!keep) {
          // Bounces off
          const l = t.b.linvel()
          t.b.setLinvel({ x: -l.x * 0.22 + (Math.random() - 0.5) * 2, y: 2.2 + Math.random() * 1.4, z: -l.z * 0.22 + (Math.random() - 0.5) * 2 }, true)
          t.b.setAngvel({ x: (Math.random() - 0.5) * 16, y: (Math.random() - 0.5) * 16, z: (Math.random() - 0.5) * 16 }, true)
          f.mine = false
          break
        }
      }
    }
    if (f.t > 0.12 && sp < 1.1) f.slow = (f.slow ?? 0) + dt
    if (f.t > 3.5 || (f.slow ?? 0) > 0.25) {
      t.told = f.own
      t.fly = null
      this.flying.delete(t)
      if (f.own) this.hooks.rest(t)
    }
  }
  // A ball goes on to the nearest one it has not hit yet, in a low arc.
  toNext(t, from) {
    let best = null
    let bd = 7
    for (const d of this.hooks.dolls()) {
      if (d === from || t.fly.hit.has(d.id) || d.st === 'ko' || !d.show || d.mode === 'rag') continue
      const l = Math.hypot(d.pos.x - t.p.x, d.pos.z - t.p.z)
      if (l > 0.5 && l < bd) (bd = l), (best = d)
    }
    const a = Math.random() * 6.28
    const [dx, dz] = best ? [(best.pos.x - t.p.x) / bd, (best.pos.z - t.p.z) / bd] : [Math.sin(a), Math.cos(a)]
    const sp = best ? 11 : 4
    const T = bd / sp
    t.b.setLinvel({ x: dx * sp, y: best ? (best.pos.y + 1.15 - t.p.y) / T + 9.8 * T * 0.5 : 3, z: dz * sp }, true)
    t.fly.t = Math.min(t.fly.t, 1.5)
  }
  // Did the path of this tick touch the doll? Returns the part, HP = the point.
  touch(t, d) {
    const F = d.frame
    const r = Math.min(0.5, Math.max(t.d.size[0], t.d.size[2]) * 0.5 + 0.06) + (t.d.size[1] > 1 ? 0.15 : 0)
    const a = t.pp
    const b = t.p
    if (Math.abs(b.x - F.p[0].x) > 2.4 || Math.abs(b.z - F.p[0].z) > 2.4) return ''
    let best = ''
    let bd = 1e9
    for (const [part, j, len, rad] of HITS) {
      if (d.gone & (1 << j)) continue
      v.set(0, len, 0).applyQuaternion(F.q[j]).multiplyScalar(d.scale)
      const c = v2.copy(F.p[j]).addScaledVector(v, 0.5)
      const dist = segPoint(a, b, c) - rad * d.scale - r
      if (dist < 0 && dist < bd) (bd = dist), (best = part), HP.copy(c)
    }
    if (best) {
      v.copy(b).sub(HP)
      HP.addScaledVector(v.normalize(), 0.16)
    }
    return best
  }
  throwIt(t, p, vel, spin, o = {}) {
    const st = t.st
    void st
    this.unbody(t)
    t.st = 'fly'
    t.holder = null
    t.p.copy(p)
    t.pp.copy(p)
    if (o.q) t.q.copy(o.q)
    t.pq.copy(t.q)
    this.body(t, { awake: true })
    t.b.enableCcd(true)
    t.b.setLinvel({ x: vel.x, y: vel.y, z: vel.z }, true)
    t.b.setAngvel(spin ?? { x: 0, y: 0, z: 0 }, true)
    t.fly = { t: 0, mine: !!o.mine, own: !!o.mine, hit: new Set(), curve: EFFECTS[t.d.fx]?.curve || t.t === 'fanblade' ? 1 : 0 }
    t.vv = null
    this.flying.add(t)
    this.moving.add(t)
    this.show(t, true)
    this.write(t)
  }
  // Comes loose from the ceiling or the wall.
  fall(t, y0, dx, dz) {
    this.unbody(t)
    t.st = 'loose'
    t.p.y = y0 + t.h
    this.body(t, { awake: true })
    t.b.setLinvel({ x: dx * 2.4, y: t.d.hang ? -0.5 : 1.5, z: dz * 2.4 }, true)
    t.b.setAngvel(t.t === 'fan' ? { x: 1.2, y: 14, z: 0.8 } : { x: dz * 4 + Math.random() - 0.5, y: Math.random() * 3, z: -dx * 4 + Math.random() - 0.5 }, true)
    this.moving.add(t)
    this.show(t, true)
  }
  // Another player told where it came to rest.
  settle(t, [, , , x, y, z, r]) {
    if (t.st === 'held') return
    if (t.shown === false) this.show(t, true)
    const far = Math.hypot(t.p.x - x, t.p.z - z)
    t.st = 'loose'
    if (t.fly || far < 0.35) {
      if (t.fly) t.fly.own = false
      return
    }
    this.unbody(t)
    this.placeAt(t, x, y, z, r, true)
    this.body(t)
    this.write(t)
  }
  hold(t, holder) {
    this.unbody(t)
    if (t.low) (t.low = false), this.mesh.setGeometryIdAt(t.i, this.gid[t.ti])
    t.st = 'held'
    t.holder = holder
    t.fly = null
    this.flying.delete(t)
    this.show(t, !!holder && holder !== 'me')
  }
  bump(x, y, z, r, k) {
    // Pushes loose things away from an explosion or a slam.
    for (const t of this.list.values()) {
      if (!t.b || t.st === 'fixed') continue
      const d = Math.hypot(t.p.x - x, t.p.z - z)
      if (d > r || Math.abs(t.p.y - y) > 2.6) continue
      const f = (1 - d / r) * k
      t.b.setLinvel({ x: ((t.p.x - x) / (d || 1)) * f, y: f * 0.8, z: ((t.p.z - z) / (d || 1)) * f }, true)
      t.b.setAngvel({ x: (Math.random() - 0.5) * f * 2, y: (Math.random() - 0.5) * f * 2, z: (Math.random() - 0.5) * f * 2 }, true)
      this.moving.add(t)
    }
  }
  shakeIt(t, k) {
    t.shake = 0.5
    t.loose = k
    t.wobV += 5
  }

  // --- What is the player looking at? -----------------------------------------------------------------------------------------
  // The nearest grabbable thing to the middle of the view. eye, dir: Vector3
  aim(eye, dir, reach) {
    let best = null
    let bs = 1
    for (const t of this.list.values()) {
      if (t.st !== 'placed' && t.st !== 'loose') continue
      v.copy(t.p).sub(eye)
      const d = v.length()
      if (d > reach + t.big * 0.4 || d < 0.05) continue
      const along = v.dot(dir)
      if (along < 0.1) continue
      const off = Math.sqrt(Math.max(0, d * d - along * along))
      const size = Math.min(0.75, 0.16 + t.big * 0.42) * (this.easy ? 1.7 : 1) // easy: aiming with a thumb
      const s = off / size + d * 0.07
      if (s < bs) (bs = s), (best = t)
    }
    return best
  }
  // Fixed things in the way of a swing or a throw (lamps, fans, sinks).
  fixedNear(p, r) {
    let best = null
    let bd = r
    for (const t of this.list.values()) {
      if (t.st !== 'fixed') continue
      const [w, h, d] = t.d.size
      const dx = Math.max(0, Math.abs(t.p.x - p.x) - w / 2)
      const dy = Math.max(0, Math.abs(t.p.y - p.y) - h / 2)
      const dz = Math.max(0, Math.abs(t.p.z - p.z) - d / 2)
      const l = Math.hypot(dx, dy, dz)
      if (l < bd) (bd = l), (best = t)
    }
    return best
  }

  // --- Every frame ----------------------------------------------------------------------------------------------------------------
  update(dt, time, cam, seen, roomAt) {
    for (const t of this.moving) {
      if (!t.b) continue
      v2.lerpVectors(t.pp, t.p, alpha)
      q.slerpQuaternions(t.pq, t.q, alpha)
      this.write(t, v2, q)
    }
    const n = (this.k = ((this.k ?? 0) + 1) % 8)
    let i = 0
    for (const t of this.list.values()) {
      if (t.st === 'held') {
        if (t.holder && t.holder !== 'me') this.inHand(t)
        continue
      }
      if (t.st === 'fixed') {
        const swing = t.d.hang
        if (t.t === 'fan' && t.shown) {
          // Turning; sparks and tilts when damaged
          t.turn = (t.turn ?? 0) + dt * (3.4 - (t.loose ?? 0) * 1.6)
          t.wob += ((t.loose ?? 0) * 0.2 * Math.sin(time * 9) - t.wob) * Math.min(1, dt * 9)
          q.setFromAxisAngle(X, t.wob).multiply(Q3.setFromAxisAngle(Y, t.turn))
          this.write(t, t.p, q)
        } else if (t.shake > 0 || Math.abs(t.wob) > 0.002) {
          t.shake -= dt
          t.wobV += (-t.wob * 60 - t.wobV * 2.2) * dt
          t.wob += t.wobV * dt
          q.setFromAxisAngle(X, t.wob * (swing ? 0.35 : 0.05)).multiply(t.q)
          v2.copy(t.p)
          if (swing) v2.y += t.h, v2.add(v.set(0, -t.h, 0).applyQuaternion(Q3.setFromAxisAngle(X, t.wob * 0.35)))
          this.write(t, v2, q)
          if (t.shake <= 0 && Math.abs(t.wob) < 0.01) (t.wob = t.wobV = 0), this.write(t)
        }
      }
      // Hidden rooms and small things far away are not drawn.
      if (i++ % 8 === n) {
        const far = t.big < 0.62 && Math.hypot(t.p.x - cam.x, t.p.z - cam.z) > this.near * (t.big < 0.3 ? 0.6 : 1)
        // Bodies exist only near the player: far things rest where they are and cost nothing.
        const low = Math.hypot(t.p.x - cam.x, t.p.z - cam.z) > this.sharp
        if (low !== t.low) (t.low = low), this.mesh.setGeometryIdAt(t.i, (low ? this.lid : this.gid)[t.ti])
        const away = Math.max(Math.abs(t.p.x - cam.x), Math.abs(t.p.z - cam.z))
        if (t.b && away > this.reach + 2 && !t.fly && !this.moving.has(t)) this.unbody(t)
        else if (!t.b && away < this.reach && t.st !== 'gone' && t.st !== 'fly') this.body(t)
        this.show(t, !far && (!seen.size || seen.has(roomAt(t.p.x, t.p.z) || this.main)))
      }
    }
  }
  // Carried by a ragdoll or another player: in the right hand, big things over the head.
  inHand(t) {
    const F = t.holder.frame
    if (!F || t.holder.show === false) return this.show(t, false)
    this.show(t, true)
    // Ragdolls grip heavy things with both hands (dolls/motion.js).
    if (t.holder.holds) return this.write(t, t.holder.itemP, t.holder.itemQ)
    const over = !t.holder.boss && (t.d.cls === 'huge' || (t.d.cls === 'heavy' && t.d.grip !== 'pole'))
    if (over && !t.holder.atk && F.p[J.foreR]) {
      v2.copy(F.p[J.head]).y += 0.62 * t.holder.scale + t.h
      q.setFromAxisAngle(Y, t.holder.yaw ?? 0)
      return this.write(t, v2, q)
    }
    const s = t.holder.scale ?? 1
    v2.set(0, -0.32, 0.02).multiplyScalar(s).applyQuaternion(F.q[J.foreR]).add(F.p[J.foreR])
    q.copy(F.q[J.foreR]).multiply(HAND)
    if (t.d.grip === 'disc' || t.d.grip === 'palm') v2.add(v.set(0, 0.06, 0))
    // Covering up: the weapon stands upright in front of the face.
    if (t.holder.guard && !t.holder.atk) q.setFromAxisAngle(Y, (t.holder.yaw ?? 0) + 0.25)
    v2.add(v.set(0, t.h * 0.86, 0).applyQuaternion(q))
    this.write(t, v2, q)
    // The Head Chef fights with two pans.
    if (t.holder.boss !== 'chef') return
    t.twin ??= this.inst(this.gid[t.ti])
    v2.set(0, -0.32, 0.02).multiplyScalar(s).applyQuaternion(F.q[J.foreL]).add(F.p[J.foreL])
    if (!t.holder.guard || t.holder.atk) q.copy(F.q[J.foreL]).multiply(HAND)
    else q.setFromAxisAngle(Y, (t.holder.yaw ?? 0) - 0.25)
    this.mesh.setMatrixAt(t.twin, m.compose(v2, q, ONE))
  }
}
const Q3 = new Quaternion()
const HAND = new Quaternion().setFromAxisAngle(X, Math.PI * 0.62)
const HP = new Vector3()
// part, joint, direction to its middle, radius
export const HITS = [['head', J.head, 0.42, 0.2], ['body', J.torso, 0.6, 0.26], ['armL', J.armL, -0.4, 0.1], ['armR', J.armR, -0.4, 0.1], ['armL', J.foreL, -0.4, 0.1], ['armR', J.foreR, -0.4, 0.1], ['legL', J.legL, -0.5, 0.13], ['legR', J.legR, -0.5, 0.13], ['legL', J.shinL, -0.5, 0.12], ['legR', J.shinR, -0.5, 0.12]]
const ab = new Vector3()
export function segPoint(a, b, p) {
  ab.copy(b).sub(a)
  const l = ab.lengthSq()
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / l)) : 0
  return Math.hypot(a.x + ab.x * t - p.x, a.y + ab.y * t - p.y, a.z + ab.z * t - p.z)
}
export const isBrittle = (d) => BRITTLE.includes(d.mat) || EFFECTS[d.fx]?.onBreak || d.dur <= 2
void CLASS
