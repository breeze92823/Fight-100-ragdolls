// The player's side of a fight: input to moves, moves to hits, hits to everything you feel. A hit is
// shown at once with the same resolver the stage uses; the stage's answer only corrects numbers.
import { Vector3 } from 'three'
import { CLASS, COMBO, GRAB_REACH, MOVES } from '../shared/balance.js'
import { applyHit, freshHp, resolveHit } from '../shared/combat.js'
import { left } from '../shared/economy.js'
import { EFFECTS, OBJ } from '../shared/objects.js'
import * as audio from '../audio/audio.js'
import { camKick, camShake, camZoom, getPitch, getYaw, nudge } from '../camera.js'
import { CAMERA, TOUCH } from '../config.js'
import { J } from '../dolls/parts.js'
import { PART_J } from '../dolls/doll.js'
import { segmentClear } from '../engine/physics.js'
import { inputState } from '../input.js'
import { leap, player } from '../player.js'
import { aimScore, covers, drift, turnsAway } from './aim.js'
import { HITS } from './things.js'

const eye = new Vector3()
const dir = new Vector3()
const v = new Vector3()
const p2 = new Vector3()
const BUFFER = 0.2 // s an early press is remembered
export const vibrate = (ms) => {
  try {
    if (inputState.device === 'touch') navigator.vibrate?.(ms)
  } catch {
    // Not allowed here.
  }
}

export class Combat {
  constructor(game) {
    this.g = game
    this.t = 0
    this.busy = 0 // until when the current move runs
    this.cn = 0
    this.cnT = -9
    this.side = 0
    this.attack = false
    this.charge = 0
    this.buffer = null
    this.pending = [] // [time, fn]
    this.throwing = false
    this.combo = 0
    this.comboT = -9
    this.gunT = 0
    this.moves = 0
    this.whiff = 0
    this.turnX = this.turnY = 0 // what the finger turned lately
    this.freeT = 0 // until when the finger alone aims
  }
  get held() {
    const me = this.g.me
    return me.holdE ? 'ragdoll' : me.hold === -1 ? me.weapon : me.hold ? this.g.things.list.get(me.hold)?.t ?? '' : ''
  }
  can() {
    return this.g.me.st === 'play' && !this.g.locked && !this.g.peace // peace: the hub
  }

  // Another place: nothing that was begun goes on.
  reset() {
    this.attack = this.throwing = this.block = false
    this.charge = this.combo = this.busy = 0
    this.buffer = null
    this.pending.length = 0
  }
  press(name, down) {
    const g = this.g
    if (name === 'attack') {
      this.attack = down
      if (down && this.can()) this.start(false)
      if (!down && this.charge > 0) {
        const c = this.charge
        this.charge = 0
        if (c >= 0.6 && this.can()) this.start(true)
      }
      return
    }
    if (name === 'block') return this.setBlock(down && this.can())
    if (name === 'grab' && !down) return this.g.traps.useUp()
    if (!this.can()) return
    if (name === 'throw') {
      if (down) this.held && !this.gun() && (this.throwing = true)
      else if (this.throwing) (this.throwing = false), this.doThrow()
    } else if (down && name === 'grab') this.grab()
    else if (down && name === 'power') this.power()
    else if (down && name === 'own') g.send('own')
  }
  setBlock(on) {
    if (this.block === on) return
    this.block = on
    if (on) this.charge = 0
    this.g.send('block', { on })
  }
  gun() {
    return OBJ[this.held]?.grip === 'gun'
  }

  // --- Moves ------------------------------------------------------------------------------------------------
  start(hard) {
    if (this.block) this.setBlock(false)
    if (this.t < this.busy) {
      this.buffer = { hard, t: this.t }
      return
    }
    this.buffer = null
    this.moves++
    const g = this.g
    const held = this.held
    g.used('punch')
    if (held) {
      if (this.gun()) return
      if (g.traps.fillOf()) {
        // A full pot is poured over somebody instead of swung.
        this.busy = this.t + 0.55
        return g.traps.splash()
      }
      const d = OBJ[held]
      const c = CLASS[d.cls]
      const at = c.at * (hard ? 1.25 : 1)
      this.busy = this.t + c.time * (hard ? 1.25 : 1)
      g.hands.swing(hard)
      g.send('swing', { mv: d.swing, hard })
      g.meSwing(d.swing, hard)
      this.after(at * 0.35, () => audio.play(d.cls === 'light' ? 'swishL' : d.cls === 'medium' ? 'swishM' : 'swishH', { gain: 0.5 }))
      if (d.cls === 'heavy' || d.cls === 'huge') camKick(-0.25)
      this.after(at, () => this.connect({ k: 'w', o: held, hard, reach: c.reach + Math.min(0.5, d.size[1] * 0.2), arc: d.swing === 'spin' ? 3.2 : c.arc, max: d.swing === 'spin' ? 5 : c.max }))
      return
    }
    // Fists: jump = drop kick, sprint = shoulder charge, else left, right, left, uppercut
    let mv = hard ? 'hard' : 'jab'
    if (!player.grounded && player.position.y - g.floorAt() > 0.25) mv = 'kick'
    else if (player.sprinting && !hard) mv = 'shoulder'
    else if (!hard) {
      if (this.t - this.cnT > 0.9) this.cn = 0
      if (++this.cn % 4 === 0) mv = 'upper'
      this.cnT = this.t
    }
    const m = MOVES[mv]
    this.side ^= 1
    const side = mv === 'jab' ? this.side : 0
    this.busy = this.t + m.time
    g.hands.fist(mv, side)
    g.send('swing', { mv, hard, s: side })
    g.meSwing(mv, hard, side)
    audio.play(hard || mv === 'kick' || mv === 'shoulder' ? 'swishM' : 'swishL', { gain: hard ? 0.6 : 0.34, rate: 1.1 })
    if (mv === 'kick') leap(2.2, 4.5)
    if (mv === 'shoulder') leap(0, 3.5)
    if (hard) camKick(-0.3, 0, 0.3)
    this.after(m.at, () => this.connect({ k: 'f', mv, reach: m.reach, arc: m.arc, max: m.max ?? 1 }))
    if (mv === 'shoulder' || mv === 'kick') this.after(m.at + 0.14, () => !this.landed && this.connect({ k: 'f', mv, reach: m.reach, arc: m.arc, max: m.max ?? 1 }, true))
  }
  after(s, fn) {
    this.pending.push([this.t + s, fn])
  }

  // Which part of a doll does the view ray pass closest to?
  partAt(d, reach) {
    let best = 'body'
    let bs = 1e9
    let far = 1e9
    for (const [part, j, len, rad] of HITS) {
      if (d.gone & (1 << j)) continue
      v.set(0, len * 0.5, 0).applyQuaternion(d.frame.q[j]).multiplyScalar(d.scale).add(d.frame.p[j]).sub(eye)
      const along = Math.max(0, Math.min(reach + 0.6, v.dot(dir)))
      const off = Math.sqrt(Math.max(0, v.lengthSq() - 2 * along * v.dot(dir) + along * along))
      const s = off / (rad + 0.12) - (part === 'head' ? 0.25 : part === 'body' ? 0.12 : 0)
      if (s < bs) (bs = s), (best = part), (far = v.length())
    }
    this.off = bs
    this.dist = far
    return best
  }
  targets(o) {
    const g = this.g
    const list = []
    const yaw = getYaw() + Math.PI
    for (const d of g.dolls.values()) {
      if (d.st === 'ko' || !d.show || d.id === g.me.holdE || d.st === 'held') continue
      const c = d.center(p2)
      const dx = c.x - eye.x
      const dz = c.z - eye.z
      const dist = Math.hypot(dx, dz)
      if (dist > o.reach + 0.25 * d.scale) continue
      const a = dist < 0.45 ? 0 : Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - yaw), Math.cos(Math.atan2(dx, dz) - yaw)))
      if (a > o.arc) continue
      const part = this.partAt(d, o.reach)
      if (segmentClear(eye.x, eye.y, eye.z, c.x, c.y, c.z) < 0.92) continue
      const lying = d.mode === 'rag' || d.mode === 'still'
      // Someone on the floor is only hit when the player looks down at them.
      if (lying && this.off > 3.2 && getPitch() < 0.35) continue
      list.push({ d, part, s: a * 1.4 + this.off * 0.16 + dist * 0.12 + (lying ? 0.35 : 0) })
    }
    return list.sort((a, b) => a.s - b.s).slice(0, o.max)
  }
  look() {
    const cam = this.g.camera
    eye.set(player.renderPosition.x, player.renderPosition.y + 1.66, player.renderPosition.z)
    if (Math.abs(cam.position.x - eye.x) + Math.abs(cam.position.z - eye.z) < 0.3) eye.copy(cam.position)
    const p = getPitch()
    const y = getYaw()
    dir.set(-Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p))
  }
  connect(o, second) {
    if (!this.can()) return
    this.look()
    this.landed = false
    const g = this.g
    // Knock back something flying at us
    if (g.batShots(eye, dir)) return
    const list = this.targets(o)
    if (!list.length) return second ? null : this.missed(o)
    this.landed = true
    let n = 0
    for (const { d, part } of list) {
      v.copy(d.center(p2)).sub(eye)
      const l = Math.hypot(v.x, v.z) || 1
      const spread = o.max > 1 ? 0.55 : 0.2
      const dx = (v.x / l) * (1 - spread) + dir.x * spread + (o.max > 2 && n ? (n % 2 ? 0.3 : -0.3) * dir.z : 0)
      const dz = (v.z / l) * (1 - spread) + dir.z * spread - (o.max > 2 && n ? (n % 2 ? 0.3 : -0.3) * dir.x : 0)
      const k = Math.hypot(dx, dz) || 1
      this.hit(d, { k: o.k, mv: o.mv, o: o.o, hard: o.hard, part, side: n > 0, dx: dx / k, dz: dz / k })
      n++
    }
    if (n >= 3) g.hud.pop('STRIKE!', 'gold'), audio.play('crit', { gain: 0.6 })
    if (o.o === 'hammer' && o.hard) camShake(0.5), g.fx.ring(v.set(list[0].d.pos.x, 0.08, list[0].d.pos.z), 2.8, '#ffe9b0', 0.4, true)
  }
  // Air, a wall, a lamp or loose things
  missed(o) {
    const g = this.g
    this.whiff++
    const reach = o.reach
    v.copy(eye).addScaledVector(dir, Math.min(reach, 1.7))
    if (g.traps.struck(v, o, eye, dir)) return
    const pane = g.panes.near(v, o.k === 'w' ? 0.7 : 0.5)
    if (pane) {
      g.send('pane', { i: pane.d.i })
      audio.impact('glass', v, 0.9)
      g.hands.hitStop(0.5)
      return camKick(0.2)
    }
    const f = g.things.fixedNear(v, o.k === 'w' ? 0.75 : 0.45)
    if (f) {
      const dmg = o.k === 'w' ? OBJ[o.o].dmg * 0.6 : MOVES[o.mv].dmg
      g.send('bash', { o: f.id, dmg, dx: dir.x, dz: dir.z })
      audio.impact(f.d.mat, f.p, 0.9)
      g.fx.sparks(v, 8)
      g.hands.hitStop(0.6)
      g.freeze(35)
      return camKick(0.2)
    }
    const wall = segmentClear(eye.x, eye.y, eye.z, eye.x + dir.x * reach * 0.8, eye.y + dir.y * reach * 0.8, eye.z + dir.z * reach * 0.8)
    if (wall < 1) {
      v.copy(eye).addScaledVector(dir, reach * 0.8 * wall)
      audio.impact(o.k === 'w' ? OBJ[o.o].mat : 'wood', v, 0.5)
      g.fx.dust(v.x, v.y - 0.1, v.z, 4, 0.4)
      g.hands.hitStop(0.4)
      return camKick(0.12)
    }
    g.things.bump(v.x, v.y, v.z, 0.8, o.k === 'w' ? 5 : 3.4)
  }

  // --- A hit ---------------------------------------------------------------------------------------------------------
  // info: { k, mv, o, hard, part, side, dx, dz, spd, th (thrown thing), point }
  hit(d, info) {
    const g = this.g
    const P = g.profile
    if (d.decoy) {
      g.send('hit', this.msg(d, info))
      return
    }
    if (d.fresh) Object.assign(d, freshHp(d.seed, g.practice ? 90 : left(P), P.run.night, d.add)), (d.fresh = false)
    const h = { ...info, combo: this.t - this.comboT < COMBO.keep ? this.combo : 0, knuckles: P.knuckles, cls: P.cls, behind: d.guard && Math.cos(Math.atan2(eye.x - d.pos.x, eye.z - d.pos.z) - d.yaw) < 0.25 }
    const r = resolveHit({ id: d.id, hp: d.hp, hpMax: d.hpMax, segs: d.segs, hits: d.hits, teeth: d.teeth, inj: d.inj, st: d.st, boss: d.boss, guard: d.guard, frozen: d.flags & 16, wear: d.wear }, h)
    applyHit(d, r)
    d.mineN = r.n
    d.refresh()
    this.combo = (this.t - this.comboT < COMBO.keep ? this.combo : 0) + 1
    this.comboT = this.t
    this.show(d, r, info, true)
    g.send('hit', this.msg(d, info))
    return r
  }
  msg(d, i) {
    return { e: d.id, k: i.k, mv: i.mv, hard: i.hard, part: i.part, dx: i.dx, dz: i.dz, o: i.th?.id, spd: i.spd }
  }
  // Everything a hit looks, sounds and feels like. mine = the player's own (freeze, camera, vibration).
  show(d, r, i, mine) {
    const g = this.g
    const j = PART_J[r.part] ?? 0
    const F = d.frame
    const at = i.point ? v.copy(i.point) : v.set(0, r.part === 'head' ? 0.22 : r.part === 'body' ? 0.3 : -0.18, 0).applyQuaternion(F.q[j]).multiplyScalar(d.scale).add(F.p[j]).addScaledVector(p2.set(i.dx, 0, i.dz), -0.17)
    const pt = at.clone()
    const obj = i.o ? OBJ[i.o] : null
    const heavy = r.force > 6.5
    const tier = r.ko ? 4 : r.crit ? 3 : heavy ? 2 : r.force > 3.4 ? 1 : 0
    const near = Math.hypot(pt.x - player.position.x, pt.z - player.position.z)

    if (r.blocked) {
      audio.play('guard', { at: pt, gain: 0.9 })
      g.fx.flash(pt, 0.5, '#bcd8ff')
      g.fx.sparks(pt, 6, '#dfeaff')
      if (mine) g.freeze(40), camKick(-0.25), g.hands.hitStop(1), g.hud.pop('BLOCKED', 'blue')
      return
    }
    // Sound: the object, the body, the voice
    if (obj) audio.impact(obj.mat, pt, 0.55 + tier * 0.12)
    if (tier >= 2) audio.pick('heavy', 3, { at: pt, gain: 0.95 })
    else audio.pick('punch', 4, { at: pt, gain: 0.72 + tier * 0.16, rate: r.part === 'head' ? 1.08 : 0.95 })
    if (r.crit) audio.play('crit', { at: pt, gain: 0.85 })
    if (r.ko) audio.play('ko', { at: pt, gain: 0.9 })
    if (r.bong) audio.play('bong', { at: pt, gain: 0.8, vary: 0.05 })
    if (i.o === 'pan') audio.play('bong', { at: pt, gain: 0.55, rate: 1.7, vary: 0.1 })
    if (Math.random() < 0.55 || tier > 1) audio.play(r.ko && Math.random() < 0.5 ? 'scream' + ((Math.random() * 4) | 0) : 'ow' + ((d.id + (Math.random() * 2) | 0) % 6), { at: pt, group: 'voice', gain: 0.8, delay: 0.03, rate: 0.85 + ((d.seed % 7) / 7) * 0.4 })
    // Body, goo, stars, teeth
    d.react(r.part, i.dx, i.dz, r.force, r.dmg, pt)
    g.fx.goo(pt, i.dx, i.dz, Math.min(2.4, 0.35 + r.dmg / 32))
    g.fx.flash(pt, 0.42 + tier * 0.17, tier >= 3 ? '#ffe04a' : '#ffffff', 0.09 + tier * 0.012)
    if (tier >= 1) g.fx.stars(pt, 2 + tier * 3)
    if (tier >= 2) g.fx.ring(pt, 0.42 + tier * 0.14, tier >= 3 ? '#ffe04a' : '#ffffff', 0.26)
    if (r.lost) g.fx.teeth(pt, i.dx, i.dz, r.lost, (p) => audio.play('tooth', { at: p, gain: 0.5 })), audio.play('toothpop', { at: pt, gain: 0.8 })
    for (const gear of d.loseGear()) g.dropGear(d, gear, i)
    if (r.pop) this.pop(d, r.pop, pt, i)
    if (obj?.fx && !r.blocked) g.objectFx(obj, d, pt, i, r)
    if (r.down || r.ko) g.knock(d, r, i)
    if (!mine) return
    // What the player feels
    g.freeze([32, 48, 82, 95, 110][tier] + (obj?.cls === 'heavy' ? 14 : 0))
    const s = i.k === 't' ? 0.35 : 1
    camKick((0.22 + tier * 0.2) * s, (Math.random() - 0.5) * 0.4 * s, (this.side ? 0.35 : -0.35) * (0.6 + tier * 0.3) * s)
    if (tier >= 2) camShake(0.18 + tier * 0.09), camZoom(2 + tier * 1.3)
    if (i.k !== 't') g.hands.hitStop(0.35 + tier * 0.3)
    vibrate([12, 18, 32, 38, 55][tier])
    if (tier >= 3) audio.duck(0.55, 0.25)
    const H = g.hud
    H.combo(this.combo)
    if (r.crit) H.pop('CRITICAL!', 'gold')
    else if (r.part === 'head' && r.dmg > 24) H.pop('HEADSHOT!', 'red')
    if (i.k === 't' && obj?.trick) H.pop(obj.trick, 'blue')
    else if (i.k === 't' && near > 9) H.pop('LONG SHOT!', 'blue')
    if (r.pop) H.pop({ head: 'HEADS OFF!', arm: 'DISARMED!', leg: 'LEGLESS!' }[r.pop.slice(0, 4).replace(/[LR]$/, '')] ?? 'POP!', 'purple')
    else if (r.lost >= 2) H.pop(`${r.lost} TEETH!`, 'white')
  }
  pop(d, part, pt, i) {
    const g = this.g
    audio.play('limb', { at: pt, gain: 1 })
    audio.play('pop', { at: pt, gain: 0.7, delay: 0.02 })
    g.fx.goo(pt, i.dx, i.dz, 2.4)
    g.fx.ring(pt, 0.9, '#c98bff', 0.28)
    d.refresh()
    d.rag?.drop(part === 'head' ? J.head : PART_J[part])
  }

  // --- Throwing ------------------------------------------------------------------------------------------------------------
  doThrow() {
    const g = this.g
    const held = this.held
    if (!held || this.gun()) return
    if (this.t < this.busy - 0.12) return void (this.buffer = { throw: true, t: this.t })
    g.used('throw')
    const own = g.me.hold === -1
    const d = OBJ[held]
    if (own) return g.send('drop')
    this.look()
    const sp = CLASS[d.cls].throwSpeed
    // Gentle aim help: towards the doll nearest to the crosshair
    const help = this.aimHelp(inputState.device === 'touch' ? 0.16 : 0.055, 15)
    const a = help ? v.copy(help).sub(eye).normalize().clone() : dir.clone()
    const from = eye.clone().addScaledVector(a, 0.55).add(p2.set(0, -0.12, 0))
    const time = help ? help.distanceTo(eye) / sp : 0.6
    const vel = a.multiplyScalar(sp)
    vel.y += Math.min(3.2, 20 * time * 0.5 * (d.cls === 'light' ? 0.75 : 1)) * (help || d.cls !== 'light' ? 1 : 0.35)
    vel.x += player.velocity.x * 0.35
    vel.z += player.velocity.z * 0.35
    g.hands.throwPose()
    audio.play('throw', { gain: 0.7 })
    camKick(0.25, 0, 0.25)
    this.busy = this.t + 0.3
    g.meSwing('throw')
    if (g.me.holdE) {
      g.send('throw', { vx: vel.x * 1.1, vy: 3, vz: vel.z * 1.1 })
      return
    }
    const thing = g.things.list.get(g.me.hold)
    g.me.hold = 0
    this.after(0.05, () => g.hands.hold(''))
    if (!thing) return
    const flat = d.grip === 'disc'
    g.things.throwIt(thing, from, vel, flat ? { x: 0, y: 26, z: 0 } : { x: dir.z * 10 + Math.random() * 3, y: Math.random() * 5, z: -dir.x * 10 }, { mine: true, q: flat ? undefined : g.camera.quaternion })
    g.send('throw', { x: from.x, y: from.y, z: from.z, vx: vel.x, vy: vel.y, vz: vel.z })
  }
  // The body centre of the doll the player means (see aim.js), or null. tall: any height from the knees
  // to the head counts as on them, and the point at the height of the crosshair is returned.
  aimHelp(cone, reach, tall) {
    let best = null
    let bs = Infinity
    for (const d of this.g.dolls.values()) {
      if (d.st === 'ko' || !d.show || d.mode !== 'anim') continue
      const c = d.center(p2)
      c.y += 0.18
      if (tall) {
        const ray = eye.y + (dir.y / Math.max(0.2, Math.hypot(dir.x, dir.z))) * Math.hypot(c.x - eye.x, c.z - eye.z)
        c.y = Math.max(c.y - 0.6 * d.scale, Math.min(c.y + 0.45 * d.scale, ray))
      }
      v.copy(c).sub(eye)
      const l = v.length()
      if (l > reach || l < 0.6) continue
      const a = Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / l)))
      const s = aimScore(a, l, cone)
      if (s < bs && segmentClear(eye.x, eye.y, eye.z, c.x, c.y, c.z) > 0.93) (bs = s), (best = c.clone())
    }
    return best
  }
  // Touch: while hitting, the view turns gently towards an enemy who is nearly in the middle. Never when
  // just looking round, and not for a moment after the finger turned away from them.
  assist(dt) {
    if (inputState.device !== 'touch' || this.g.locked) return
    this.turnX = drift(this.turnX, -inputState.look.dx * CAMERA.lookSensitivity, dt)
    this.turnY = drift(this.turnY, inputState.look.dy * CAMERA.lookSensitivity, dt)
    if (!this.attack && this.t >= this.busy) return
    this.look()
    const t = this.aimHelp(TOUCH.aimAssist, 4.2, true)
    if (!t) return
    v.copy(t).sub(eye)
    const wy = Math.atan2(-v.x, -v.z) - getYaw()
    const dy = Math.atan2(Math.sin(wy), Math.cos(wy))
    const dp = -Math.atan2(v.y, Math.hypot(v.x, v.z)) - getPitch()
    if (turnsAway(this.turnX, dy) || turnsAway(this.turnY, dp)) this.freeT = this.t + TOUCH.aimFree
    // Already on them: head or body is the player's choice.
    if (this.t < this.freeT || covers(Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / v.length()))), v.length())) return
    const k = TOUCH.aimPull * dt
    nudge(Math.max(-k, Math.min(k, dy * 6 * dt)), Math.max(-k, Math.min(k, dp * 3 * dt)))
  }

  // --- Grab, power -----------------------------------------------------------------------------------------------------------
  grab() {
    const g = this.g
    const a = g.aimed
    g.used('grab')
    if (a?.op) return g.traps.use(a)
    if (a?.food !== undefined) return g.send('food', { i: a.food })
    if (a?.doll) return g.send('grabE', { e: a.doll.id })
    if (a?.thing) {
      const t = a.thing
      g.hands.fist('grab', 0)
      audio.play('grab', { gain: 0.8 })
      if (t.d.cls === 'heavy' || t.d.cls === 'huge') audio.play('grr1', { group: 'voice', gain: 0.25, rate: 1.3 })
      g.send('grab', { o: t.id })
      return
    }
    if (g.me.hold || g.me.holdE) {
      if (g.me.hold > 0) g.dropMine()
      else g.send('drop')
      audio.play('drop', { gain: 0.6 })
    }
  }
  power() {
    const g = this.g
    if (g.me.power < 100) return audio.ui('denied')
    g.used('power')
    g.me.power = 0
    g.hands.fist('slam')
    leap(4, 0)
    audio.play('slamUp', { gain: 0.8 })
    this.busy = this.t + 0.75
    g.send('power')
  }

  // Flamethrower and freeze ray: a stream while the button is held
  stream(dt) {
    const g = this.g
    const on = this.attack && this.gun() && this.can() && g.me.hold === -1
    audio.loop('flameloop', on && this.held === 'flamethrower' ? 0.8 : 0, 'hits')
    audio.loop('rayloop', on && this.held === 'freezeray' ? 0.35 : 0, 'hits')
    if (!on) return
    this.look()
    const fire = this.held === 'flamethrower'
    p2.copy(eye).addScaledVector(dir, 0.75).add(v.set(Math.cos(getYaw()) * 0.2, -0.16, -Math.sin(getYaw()) * 0.2))
    g.fx.jet(p2, dir, fire ? '#ff9a2e' : '#bff2ff', fire ? 3 : 2, fire ? 0.11 : 0.05, fire ? 9 : 13, fire ? 0.2 : 0.13)
    g.hands.kick(0.25 * dt * 30)
    if ((this.gunT -= dt) > 0) return
    this.gunT = 0.22
    if (fire) g.traps.burn(eye, dir)
    for (const { d, part } of this.targets({ reach: 6.2, arc: 0.26, max: 3 })) {
      v.copy(d.pos).sub(eye)
      const l = Math.hypot(v.x, v.z) || 1
      this.hit(d, { k: 'w', o: this.held, part, dx: v.x / l, dz: v.z / l })
    }
  }

  update(dt) {
    this.t += dt
    if (this.pending.length) {
      const due = this.pending.filter((x) => x[0] <= this.t)
      if (due.length) (this.pending = this.pending.filter((x) => x[0] > this.t)), due.forEach((x) => x[1]())
    }
    if (this.buffer && this.t >= this.busy) {
      const b = this.buffer
      this.buffer = null
      if (this.t - b.t < BUFFER + 0.15 && this.can()) b.throw ? this.doThrow() : this.start(b.hard)
    }
    if (!this.can() && (this.block || this.throwing || this.charge)) this.setBlock(false), (this.throwing = false), (this.charge = 0)
    // Holding the button after a quick hit charges a hard one.
    if (this.attack && this.t >= this.busy && this.can() && !this.block && !this.gun()) {
      const before = this.charge
      this.charge = Math.min(1, this.charge + dt / MOVES.hard.charge)
      if (before < 1 && this.charge >= 1) audio.play('charged', { gain: 0.4, group: 'ui' })
    } else if (!this.attack) this.charge = 0
    if (this.combo && this.t - this.comboT > COMBO.keep) (this.combo = 0), this.g.hud.combo(0)
    this.stream(dt)
    this.assist(dt)
  }
}
export { eye as EYE, dir as DIR, GRAB_REACH, EFFECTS }
