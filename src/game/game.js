// Ties everything together: the stage's events in, the world, ragdolls, objects, players, sound and
// HUD out. The rules are not here (shared/), nor what a hit feels like (fight/combat.js).
import { Color, Vector3, Quaternion } from 'three'
import { inputState } from '../input.js'
import { GIFT_AFTER, PLAYER } from '../shared/balance.js'
import { applyHit, INJ } from '../shared/combat.js'
import { maxHp, walkBonus } from '../shared/classes.js'
import { COSMETICS, left, lookOf } from '../shared/economy.js'
import { EFFECTS, OBJ, OBJ_IDS } from '../shared/objects.js'
import { line } from '../shared/speech.js'
import { OBJ_STATES, readSnapshot } from '../shared/stage.js'
import * as audio from '../audio/audio.js'
import { camKick, camShake, camZoom, getPitch, getYaw, setPitch, setShot } from '../camera.js'
import { AVATARS, REDUCED_MOTION } from '../config.js'
import { goo, gooParty, MAX_DOLLS } from '../dolls/crowd.js'
import { Doll } from '../dolls/doll.js'
import { J } from '../dolls/parts.js'
import { Ragdoll } from '../dolls/ragdoll.js'
import { afterTick, G, RAPIER, setGravity, tune, world } from '../engine/physics.js'
import { Combat, DIR, EYE, vibrate } from '../fight/combat.js'
import { isBrittle, Things } from '../fight/things.js'
import { releaseLock } from '../input.js'
import { isFirstPerson } from '../modes.js'
import { placePlayer, player, shovePlayer } from '../player.js'
import { Avatar, hatOf } from './avatar.js'
import { Figures } from './figures.js'
import { ringAt } from '../shared/hubLayout.js'
import { TrapView } from './traps.js'
import { PaneView } from './panes.js'

const v = new Vector3()
const v2 = new Vector3()
const q = new Quaternion()
const STATUS_SOUND = { blind: 'splat', burn: 'fire', frozen: 'freeze', shock: 'zap', dizzy: 'boing', scald: 'sizzleup' }
const BAND = { drum: 'drums', bass: 'bass', guitar: 'guitar', keys: 'keys', sing: 'voice' }

// Goo is slime, never blood: a red from an event becomes bubblegum pink.
export function notBlood(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r > 60 && g < r * 0.5 && b < r * 0.55 ? '#ff8fcf' : hex
}

export class Game {
  constructor({ view, session, hud, platform }) {
    Object.assign(this, { view, session, hud, platform })
    this.scene = view.scene
    this.camera = view.camera
    this.fx = view.fx
    this.hands = view.hands
    this.crowd = view.crowd
    this.dolls = new Map()
    this.others = new Map() // player id -> { info, avatar, net }
    this.byN = new Map()
    this.shots = new Map()
    this.food = []
    this.me = { hp: PLAYER.hp, power: 0, hold: 0, holdE: 0, weapon: 'nunchucks', st: 'play', dur: 1 }
    this.profile = null
    this.locked = false // a window, an ad or a finisher has the controls
    this.freezeT = 0
    this.time = 0
    this.sendT = 0
    this.maxRag = 16
    this.practice = false
    this.values = {}
    this.usedKeys = new Set()
    this.combat = new Combat(this)
    this.things = new Things(this.scene, {
      dolls: () => this.dolls.values(),
      impact: (t, dv) => this.impact(t, dv),
      hitDoll: (t, d, part, sp, pt) => this.thrownHit(t, d, part, sp, pt),
      rest: (t) => this.rested(t),
      lost: (t) => this.things.remove(t.id),
      flying: (t, dt) => (this.panes.flying(t, dt), this.hooping(t)),
    })
    this.figures = new Figures(this.scene, this.crowd.blobs)
    this.traps = new TrapView(this)
    this.panes = new PaneView(this)
    this.peace = false // in the hub: nobody fights
    this.me3 = player.position
    this.board = { b: [], f: [] } // doors and fights with room, see Venue.board
    this.rests = []
    this.pushers = [] // kinematic capsules of nearby ragdolls: they shove chairs about
    afterTick((dt) => {
      for (const d of this.dolls.values()) d.rag?.tick(dt)
    })
  }
  floorAt() {
    return this.layout.floorY(player.position.x, player.position.z)
  }
  send(type, data) {
    this.session.send(type, data)
  }
  used(k) {
    if (this.usedKeys.has(k)) return
    this.usedKeys.add(k)
    this.hud.hintUsed(k)
  }
  freeze(ms) {
    this.freezeT = Math.max(this.freezeT, ms / 1000)
  }

  // --- Events from the stage ---------------------------------------------------------------------------------------
  on(type, d) {
    const own = this['e_' + type]
    const to = own ? this : this.traps['e_' + type] ? this.traps : this.panes
    const fn = to['e_' + type]
    if (!fn) return
    try {
      fn.call(to, d)
    } catch (err) {
      console.error('[game]', type, err)
    }
  }
  e_hello(h) {
    this.saved = h.saved
    this.uid = h.uid
    this.e_knobs(h)
    this.hello?.(h)
  }
  e_knobs(k) {
    const x = (this.values = k.values ?? {})
    tune.launch = Number(x.launchPower) || 1
    setGravity(Number(x.gravity) || 1)
    this.gooKnob = x.gooColor && x.gooColor !== '#a24bf0' ? notBlood(x.gooColor) : null
    this.paintGoo()
    this.view.setKnobs(x)
    this.hud.setEvents(k.events ?? [])
    if (this.session.offline) this.session.rewardMul = 1
  }
  // Everything of the place we leave goes: timers, effects, moves, food and stands on show.
  clearPlace() {
    if (this.fin) (this.fin.done = true), this.endFinisher()
    this.timers = []
    this.waves = []
    this.hole = null
    this.boss = null
    this.bossOn = this.cheering = false
    this.rests.length = 0
    this.aimed = this.ring = null
    this.heat = this.freezeT = 0
    for (const h of this.hats ?? []) this.crowd.removeGear(h.inst)
    this.hats = []
    const T = this.things
    for (const f of [...this.food, ...(this.stands ?? [])]) if (f?.inst >= 0) T.mesh.setVisibleAt(f.inst, false), T.free.push(f.inst), (f.inst = -1)
    this.food = []
    this.stands = null
    for (const b in this.bandBack) audio.band(b, true)
    this.bandBack = {}
    if (this.mine) this.mine.own = 0
    this.fx.clear()
    this.traps.clear()
    this.panes.clear()
    this.combat.reset()
    this.setPower(0)
    this.hud.clear()
  }
  e_world(w) {
    this.clearPlace()
    for (const d of this.dolls.values()) this.wearOff(d), d.dispose()
    this.dolls.clear()
    for (const o of this.others.values()) o.avatar?.dispose()
    this.others.clear()
    this.byN.clear()
    this.shots.clear()
    for (const id of [...this.things.list.keys()]) this.things.remove(id)
    this.id = w.you
    this.w = w.w
    if (w.bays) this.setBoard(w.bays)
    this.platform.enter?.(w.place)
    this.view.house.setBays?.(this.board.b)
    for (const o of w.objs) this.things.add(o)
    for (const e of w.enemies) this.addDoll(e)
    for (const p of w.players) this.addPlayer(p)
    this.food = this.layout.food.map((f, i) => ({ ...f, i, on: !!w.food[i], inst: -1, turn: i }))
    this.beamsDirty = true
    for (const z of w.zones) this.fx.zone(z)
    this.traps.world(w.traps)
    if (!this.peace) this.panes.world(w.panes)
    placePlayer(w.x, w.y + 0.02, w.z, w.a)
    Object.assign(this.me, { hp: w.hp, st: w.st === 'out' ? 'out' : 'play', hold: 0, holdE: 0 })
    if (w.hold === -1) (this.me.hold = -1), this.hands.hold(this.me.weapon)
    else if (w.hold) this.takeThing(w.hold)
    else this.hands.hold('')
    player.frozen = this.locked || this.me.st === 'out'
    this.hud.health(this.me.hp, true)
    for (const e of w.enemies) if (e.boss && e.st !== 'ko' && e.hpMax !== 100) this.boss = this.dolls.get(e.id)
    this.e_lift(w.lift ?? null, true)
    this.e_event({ id: w.event, on: w.event ? 1 : 0, quiet: true })
    this.worldReady?.()
  }
  e_profile(p) {
    this.profile = p
    this.me.weapon = p.weapon
    this.ownBack = this.time + p.own1.back
    this.ownDur = p.own1.dur
    this.cd = { nuke: this.time + p.cd.nuke, blackhole: this.time + p.cd.blackhole }
    this.hands.setGloves(COSMETICS.gloves[p.eq.gloves]?.v ?? '#f6eec0')
    this.paintGoo()
    this.avatar?.setHat(hatOf(lookOf(p)))
    this.view.places.get('hub')?.house?.setClass?.(p.cls)
    this.hud.setProfile(p, this)
    this.hud.count(left(p), true)
  }
  paintGoo() {
    const c = this.gooKnob ?? COSMETICS.goo[this.profile?.eq.goo]?.v ?? '#a24bf0'
    gooParty.value = c === 'rainbow' ? 1 : 0
    goo.value.set(c === 'rainbow' ? '#ff5fa8' : c)
  }

  // Ragdolls
  addDoll(i) {
    if (this.dolls.size >= MAX_DOLLS) return
    let d = this.dolls.get(i.id)
    if (d) d.set(i)
    else this.dolls.set(i.id, (d = new Doll(i, this.crowd)))
    if (i.sp) this.traps.dress(d)
    if (i.hold) this.e_ehold({ e: i.id, o: i.hold })
    return d
  }
  e_spawn(i) {
    const d = this.addDoll(i)
    if (d && i.decoy) this.fx.cloud(i.x, 1, i.z, 0.8, '#ffffff', 8, 0.6)
  }
  e_e(i) {
    this.dolls.get(i.id)?.set(i)
  }
  e_gone({ e }) {
    const d = this.dolls.get(e)
    if (!d) return
    // Old bodies melt into goo.
    if (d.trap) this.traps.e_untrap({ e })
    const p = d.frame.p[0]
    this.fx.splat(p.x, p.z, 0.75)
    this.fx.splashAt(p, '#' + goo.value.getHexString(), 10, 1.4)
    this.wearOff(d)
    d.dispose()
    this.dolls.delete(e)
    if (this.boss === d) this.boss = null
  }
  e_eact({ e, act, seat }) {
    const d = this.dolls.get(e)
    if (d) (d.act = act), seat !== undefined && (d.seat = seat)
  }
  e_hpmax(h) {
    const d = this.dolls.get(h.e)
    if (d) (d.hp = h.hp), (d.hpMax = h.hpMax), h.segs && (d.segs = h.segs), (d.fresh = false)
  }
  e_s(buf) {
    const s = readSnapshot(buf)
    this.st = s.t
    for (const e of s.e) this.dolls.get(e.id)?.snap(e, s.t)
    for (const p of s.p) {
      const o = this.byN.get(p.n)
      if (o) Object.assign(o.net, p, { age: 0 })
    }
  }
  // Somebody was hit. Our own hits were shown already; only what differs is applied.
  e_hit(h) {
    const d = this.dolls.get(h.e)
    if (!d) return
    const mine = h.p === this.id && h.k !== 'x'
    const seen = mine && (d.mineN ?? -1) >= h.n
    if (!seen) {
      const r = { part: h.part, dmg: h.dmg, force: h.f, crit: h.crit, blocked: h.bl, ko: h.ko, down: h.down, lost: h.lost, pop: h.pop, bong: h.bong, inj: h.inj, teeth: h.teeth, hp: h.hp, n: h.n }
      if (h.k === 'x') this.effectHit(d, r, h)
      else applyHit(d, r), d.refresh(), this.combat.show(d, r, { k: h.k, mv: h.mv, o: h.o, dx: h.dx, dz: h.dz, hard: h.hard }, false)
    }
    applyHit(d, { hp: h.hp, inj: h.inj, teeth: h.teeth, n: Math.max(h.n, d.hits) })
    d.refresh()
    if (d.rag && h.land) d.rag.aim(h.land[0], h.land[1])
    if ((h.down || h.ko) && !d.rag && d.mode !== 'still') this.knock(d, { force: h.f, part: h.part, ko: h.ko }, h)
    if (d.rag && h.land) d.rag.aim(...h.land)
  }
  // Explosions, burns, dominoes: a smaller show
  effectHit(d, r, h) {
    applyHit(d, r)
    d.refresh()
    const pt = d.center(v).clone()
    if (r.dmg > 3) {
      d.react(r.part, h.dx, h.dz, r.force, r.dmg, null)
      if (r.dmg > 7) audio.pick('punch', 4, { at: pt, gain: 0.5 }), this.fx.goo(pt, h.dx, h.dz, 0.5)
    }
    if (r.ko) audio.play('ko', { at: pt, gain: 0.6 })
    if (r.pop) this.combat.pop(d, r.pop, pt, h)
  }
  // Turns a doll into a physics body and sends it flying.
  knock(d, r, i) {
    if (d.finish) return // the finisher lets go later
    if (d.trap) this.traps.e_untrap({ e: d.id })
    if (this.wantFinisher(d, r, i)) return this.startFinisher(d, r, i)
    d.predT = 0.7
    d.st = r.ko ? 'ko' : 'down'
    d.atk = null
    const n = [...this.dolls.values()].filter((x) => x.rag).length
    if (n >= this.maxRag) {
      // Too many bodies: the one that lies stillest stops being simulated.
      let s = null
      for (const x of this.dolls.values()) if (x.rag && x !== d && (!s || x.rag.still > s.rag.still || (x.st === 'ko' && s.st !== 'ko'))) s = x
      s?.freezeBody()
    }
    if (d.mode === 'still') return
    const fresh = !d.rag
    const rag = d.goLimp(Ragdoll, !!this.fx.zoneAt(d.pos.x, d.pos.z, ['water', 'slip', 'foam', 'ice']))
    const part = { head: J.head, body: 0, armL: J.armL, armR: J.armR, legL: J.legL, legR: J.legR }[r.part] ?? 0
    rag.launch(i.dx, i.dz, Math.max(3, r.force) * (r.ko ? 1.15 : 1), part, fresh ? 1 : 0.6)
    rag.slam = 0
    d.fell = false
  }
  e_ko(k) {
    const d = this.dolls.get(k.e)
    if (!d) return
    d.st = 'ko'
    d.predT = 0
    if (BAND[d.act] && d.role === 'band') audio.band(BAND[d.act], false), (this.bandBack ??= {})[BAND[d.act]] = this.time + 75
    const mine = k.by.includes(this.id)
    d.center(v)
    if (mine || k.boss) this.koFx(v, k.boss)
    if (k.boss) {
      if (this.boss === d) this.boss = null
      audio.duck(0.3, 1.1)
      audio.play('cheer', { gain: 0.6, group: 'voice' })
      this.fx.confetti(v, 60, 2.4)
      camShake(0.7)
    } else if (mine && Math.random() < 0.18) audio.play('gasp', { gain: 0.28, group: 'voice' })
  }
  koFx(p, big) {
    const k = this.profile?.eq.koFx ?? 'stars'
    const n = big ? 3 : 1
    if (k === 'stars') this.fx.stars(p, 9 * n, '#ffe04a', 3.6)
    else if (k === 'confetti') this.fx.confetti(p, 26 * n)
    else if (k === 'feathers') for (let i = 0; i < 14 * n; i++) this.fx.bit(p.x, p.y, p.z, (Math.random() - 0.5) * 4, 1.5 + Math.random() * 2.5, (Math.random() - 0.5) * 4, 0.03, 0.005, 0.11, '#ffffff', 2.4, 1)
    else if (k === 'coins') for (let i = 0; i < 12 * n; i++) this.fx.bit(p.x, p.y, p.z, (Math.random() - 0.5) * 3, 3 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.07, 0.07, 0.015, '#ffc531', 2)
    else if (k === 'snow') for (let i = 0; i < 22 * n; i++) this.fx.bit(p.x, p.y + 0.4, p.z, (Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4, 0.05, 0.05, 0.05, i % 3 ? '#ffffff' : '#9fe3ff', 2.6, 1)
    else for (let i = 0; i < 3 * n; i++) this.later(i * 0.14, () => (v2.set(p.x + (Math.random() - 0.5) * 2, p.y + 1 + Math.random(), p.z + (Math.random() - 0.5) * 2), this.fx.stars(v2, 14, ['#ff4f8b', '#4ec3ff', '#ffd23d'][i % 3], 5), this.fx.ring(v2, 1, '#ffffff'), audio.play('pop', { at: v2, gain: 0.6 })))
  }
  e_atk(a) {
    const d = this.dolls.get(a.e)
    if (!d) return
    d.atk = { mv: a.mv, t: 0, w: a.w }
    d.talkT = 0
    const me = a.p === this.id
    audio.pick('grr', 3, { at: d.headPos(v), group: 'voice', gain: me ? 0.75 : 0.4 })
    if (me) this.hud.warn(d, a.w)
    if (a.boss && me) audio.play('charged', { at: v, gain: 0.5, rate: 0.5 })
  }
  e_atkstop({ e, t }) {
    const d = this.dolls.get(e)
    if (!d) return
    d.atk = null
    d.express('dizzy', t)
    if (t > 1) audio.play('guardbreak', { at: d.pos, gain: 0.7 }), this.fx.stars(d.headPos(v), 7)
  }
  e_eswing({ e, r }) {
    const d = this.dolls.get(e)
    if (r === 'miss' && d) audio.play('swishM', { at: d.pos, gain: 0.5 })
  }
  e_status(s) {
    const d = this.dolls.get(s.e)
    if (!d) return
    d.wear = s.wear ?? ''
    this.wearOn(d)
    if (!s.k) return
    const at = d.headPos(v)
    audio.play(STATUS_SOUND[s.k] ?? 'splat', { at, gain: 0.7 })
    if (s.k === 'blind') d.splash(s.o, s.t), this.fx.splashAt(at, { ketchup: '#d8221f', mustard: '#f7cf2b', flour: '#fff8ea' }[s.o] ?? '#fff0f4', 16)
    if (s.k === 'frozen') this.fx.cloud(d.pos.x, 0.8, d.pos.z, 0.8, '#dff6ff', 10, 0.8)
    if (s.k === 'shock') this.fx.sparks(at, 16, '#9fe8ff')
    if (s.k === 'scald') this.fx.cloud(d.pos.x, 1.1, d.pos.z, 0.6, '#ffffff', 4, 0.7), audio.pick('scream', 4, { at: d.pos, group: 'voice', gain: 0.7 })
  }
  // A pot, bucket, bin, plunger or toilet seat stuck on the head
  wearOff(d) {
    if (!d.wearG) return
    this.things.mesh.setVisibleAt(d.wearG.i, false)
    this.things.free.push(d.wearG.i)
    d.wearG = null
  }
  wearOn(d) {
    if (d.wearG) {
      this.fx.stars(d.headPos(v), 3)
      this.wearOff(d)
    }
    if (d.wear && OBJ[d.wear]) d.wearG = { i: this.things.inst(this.things.gid[OBJ[d.wear].i]), t: d.wear }
  }
  e_say(s) {
    const d = this.dolls.get(s.e)
    if (!d) return
    const text = line(s.m, s.n, s.b)
    d.talkT = Math.min(2.4, 0.5 + text.length * 0.035)
    this.hud.say(d, text)
    if (Math.hypot(d.pos.x - player.position.x, d.pos.z - player.position.z) > 12) return
    const n = Math.min(9, 2 + (text.length / 7) | 0)
    const rate = (0.72 + ((d.seed % 11) / 11) * 0.75) * (d.boss ? 0.62 : 1)
    for (let i = 0; i < n; i++) audio.play('syl' + ((d.seed + i * 5 + s.n) % 8), { at: d.pos, group: 'voice', gain: 0.5, delay: i * 0.11, rate, vary: 0.25 })
  }
  e_boss(b) {
    const d = this.dolls.get(b.e)
    this.boss = d
    this.bossId = b.id
    this.hud.banner(b.name, 'boss')
    this.hud.marker(b)
    audio.play('boss', { gain: 0.8, group: 'ui' })
    audio.duck(0.3, 1)
  }
  e_bossmet({ e }) {
    if (this.dolls.get(e)) (this.boss = this.dolls.get(e)), (this.bossOn = true)
  }
  e_pop({ e, x, z }) {
    const d = this.dolls.get(e)
    v.set(x, 1.2, z)
    audio.play('b_balloon', { at: v })
    this.fx.confetti(v, 24)
    this.fx.ring(v, 0.9, '#ff8ed6')
    if (d) d.dispose(), this.dolls.delete(e)
  }
  e_puff({ x, z }) {
    this.fx.cloud(x, 1, z, 1, '#ffffff', 16, 0.8)
    audio.play('poof', { at: v.set(x, 1, z) })
  }
  e_leap({ e, t }) {
    const d = this.dolls.get(e)
    if (d) d.leapT = t
    audio.play('jump', { at: d?.pos ?? player.position, rate: 0.6 })
  }
  e_wave(w) {
    v.set(w.x, this.layout.floorY(w.x, w.z) + 0.12, w.z)
    this.waves = (this.waves ?? []).concat({ ...w, t: 0, y: v.y })
    audio.play(w.k === 'sound' ? 'sonic' : 'slam', { at: v, gain: 0.9 })
    camShake(0.25)
  }
  e_flame({ e }) {
    const d = this.dolls.get(e)
    if (!d) return
    audio.play('fire', { at: d.pos })
    for (let i = 0; i < 5; i++) this.later(i * 0.07, () => this.fx.jet(d.center(v), v2.set(Math.sin(d.yaw), 0, Math.cos(d.yaw)), '#ff9a2e', 8, 0.3, 6, 0.4))
  }
  e_crash({ e, x, z }) {
    const d = this.dolls.get(e)
    v.set(x, 0.6, z)
    audio.play('slam', { at: v })
    audio.breakSound('wood', v, 0.8)
    this.fx.dust(x, 0.1, z, 20, 1.6)
    this.things.bump(x, 1, z, 2.6, 6)
    camShake(0.4)
    d?.express('dizzy', 2.6)
    this.hud.pop('CRASH!', 'gold')
  }
  e_dodge() {
    this.hud.toast('The Manager hides in his panic room. He waits for the end.')
  }
  e_drop(d) {
    // Warning circle, then something comes down or shoots up.
    if (d.k === 'bolt' || d.k === 'money' || d.k === 'dust') {
      const [c, s] = { bolt: ['#9fe8ff', 'zap'], money: ['#ffd23d', 'coins'], dust: ['#ffe0b0', 'slam'] }[d.k]
      this.fx.ring(v.set(d.x, 0.06, d.z), d.k === 'dust' ? 1.5 : 1.1, c, d.t + 0.1, true)
      return void this.later(d.t, () => (audio.play(s, { at: v.set(d.x, 0.6, d.z) }), d.k === 'bolt' ? this.fx.sparks(v, 30, c) : d.k === 'money' ? this.fx.stars(v, 16, c, 4) : this.fx.dust(d.x, 0.1, d.z, 16, 1.4)))
    }
    if (d.k === 'ember') {
      this.fx.ring(v.set(d.x, 0.06, d.z), 1.3, '#ff9a3d', d.t + 0.1, true)
      return void this.later(d.t, () => (audio.play('fire', { at: v.set(d.x, 0.4, d.z) }), this.fx.sparks(v, 20)))
    }
    v.set(d.x, this.layout.floorY(d.x, d.z) + 0.05, d.z)
    this.fx.ring(v, 0.95, d.k === 'water' ? '#7fd0f0' : '#ff5a4a', d.t + 0.1, true)
    this.later(d.t, () => {
      v.set(d.x, 0.4, d.z)
      if (d.k === 'water') audio.play('splash', { at: v }), this.fx.splashAt(v, '#bfeaff', 40, 5)
      else audio.breakSound('ice', v), this.fx.shatter(v, 'ice', [0.4, 0.4, 0.4], 1)
    })
  }
  e_goop({ t }) {
    this.hud.splat('#b5281e', t)
    audio.play('boing')
  }

  // Objects
  e_obj(m) {
    const T = this.things
    if (m.gone) return this.forget(m.gone)
    const [id, , st] = m.o
    const t = T.list.get(id)
    if (m.fall) {
      if (!t) return
      const d = t.d
      T.fall(t, m.y0, m.dx, m.dz)
      audio.play(d.fx === 'zap' || d.fx === 'fan' ? 'zap' : 'b_wood', { at: t.p, gain: 0.8 })
      this.fx.sparks(t.p, 22)
      if (d.hang) audio.play('whistle', { at: t.p, gain: 0.3, rate: 1.4 })
      if (d.t === 'fan') this.freeze(40)
      return
    }
    if (m.rest) {
      if (t && m.by !== this.id) T.settle(t, m.o)
      return
    }
    if (this.me.hold === id && OBJ_STATES[st] !== 'held') this.me.hold = 0, this.hands.hold('')
    const n = T.add(m.o, { awake: !m.home && OBJ_STATES[st] === 'loose', exact: OBJ_STATES[st] === 'loose' })
    if (m.new && n.b) {
      n.b.setLinvel({ x: (Math.random() - 0.5) * 3, y: 2 + Math.random() * 2, z: (Math.random() - 0.5) * 3 }, true)
      n.b.setAngvel({ x: (Math.random() - 0.5) * 12, y: (Math.random() - 0.5) * 12, z: (Math.random() - 0.5) * 12 }, true)
      T.moving.add(n)
    }
  }
  forget(id) {
    if (this.me.hold === id) (this.me.hold = 0), this.hands.hold('')
    this.things.remove(id)
  }
  e_shake({ o, k }) {
    const t = this.things.list.get(o)
    if (!t) return
    this.things.shakeIt(t, k)
    this.fx.sparks(t.p, 5 + k * 10)
    if (t.d.fx === 'zap' || t.d.fx === 'fan') audio.play('zap', { at: t.p, gain: 0.35 })
    if (t.d.fx === 'burst') this.fx.splashAt(t.p, '#bfeaff', 10, 2)
  }
  e_phold(m) {
    if (m.id === this.id) {
      if (m.broke !== undefined) audio.breakSound(OBJ[OBJ_IDS[m.broke]].mat, player.position), this.fx.shatter(this.hands.worldPoint(this.camera, v), OBJ[OBJ_IDS[m.broke]].mat, [0.4, 0.4, 0.4], 1.4), this.hud.pop('BROKEN!', 'red')
      if (m.o === -1) (this.me.hold = -1), (this.me.weapon = m.w), this.hands.hold(m.w), audio.play('grab')
      else if (m.o) this.takeThing(m.o)
      else (this.me.hold = 0), this.hands.hold('')
      this.hud.slot(this)
      return
    }
    const o = this.others.get(m.id)
    if (!o) return
    o.hold = m.o
    if (m.o > 0) {
      const t = this.things.list.get(m.o)
      if (t) this.things.hold(t, o.avatar)
    }
    this.ownModel(o, m.o === -1 ? m.w : '')
    this.armed(o.avatar, m.o === -1 ? m.w : m.o ? this.things.list.get(m.o)?.t : '')
  }
  armed(a, t) {
    if (!a) return
    const d = OBJ[t]
    a.armed = !!d
    a.heavy = d?.cls === 'huge' || (d?.cls === 'heavy' && d.grip !== 'pole')
  }
  // The owned weapon in somebody's hand (not an object of the room)
  ownModel(o, w) {
    if (o.own) this.things.remove(o.own), (o.own = 0)
    if (!w || !o.avatar) return
    o.own = -(o.info?.n ?? 99) - 10
    const t = this.things.add([o.own, OBJ[w].i, 3, 0, 0, 0, 0])
    this.things.hold(t, o.avatar)
  }
  takeThing(id) {
    const t = this.things.list.get(id)
    if (!t) return
    this.me.hold = id
    this.me.dur = 1
    this.things.hold(t, 'me')
    this.hands.hold(t.t)
    this.hud.slot(this)
  }
  dropMine() {
    const t = this.things.list.get(this.me.hold)
    this.hands.worldPoint(this.camera, v)
    const y = getYaw()
    this.send('drop', { x: v.x, z: v.z, r: y })
    if (t) this.things.throwIt(t, v, v2.set(-Math.sin(y) * 1.5, 0.6, -Math.cos(y) * 1.5), null, {})
  }
  e_dur({ d }) {
    this.me.dur = d
    this.hud.slot(this)
  }
  e_ehold(m) {
    const d = this.dolls.get(m.e)
    const t = this.things.list.get(m.o) ?? (m.o && m.t !== undefined ? this.things.add([m.o, m.t, 3, 0, 0, 0, 0]) : null)
    if (!d) return
    d.armed = !!m.o
    d.item = m.o ? t : null
    d.hold2 = null
    if (t && m.o) this.things.hold(t, d)
  }
  e_throw(m) {
    let t = this.things.list.get(m.o)
    if (!t) t = this.things.add([m.o, m.t, 3, m.x, m.y, m.z, 0])
    this.things.throwIt(t, v.set(m.x, m.y, m.z), v2.set(m.vx, m.vy, m.vz), { x: 6, y: 8, z: 4 }, {})
    this.others.get(m.id)?.avatar?.play('throw', 0.3)
    audio.play('throw', { at: v })
  }
  e_break(m) {
    const id = OBJ_IDS[m.t]
    const d = OBJ[id]
    v.set(m.x, m.y, m.z)
    audio.breakSound(d.mat, v, 1)
    this.fx.shatter(v, d.mat, d.size, d.cls === 'light' ? 0.7 : 1.5)
    if (d.cls !== 'light') this.fx.dust(m.x, this.layout.floorY(m.x, m.z), m.z, 10, 0.9)
    this.breakFx(d, v.clone())
    if (this.me.hold === m.o) (this.me.hold = 0), this.hands.hold(''), this.hud.slot(this)
    this.things.remove(m.o)
    if (m.by === this.id) this.freeze(30)
  }
  breakFx(d, p) {
    const f = d.fx
    if (f === 'soda') this.fx.splashAt(p, d.id === 'milkshake' ? '#ffb3d1' : '#ffb347', 24), audio.play('fizz', { at: p, gain: 0.5 })
    else if (f === 'oil' || f === 'soapy') this.fx.splashAt(p, f === 'oil' ? '#ffd23d' : '#ffb3dc', 18), audio.play('splat', { at: p })
    else if (f === 'flour') this.fx.cloud(p.x, 0.6, p.z, 2, '#fffaf0', 40, 2.2), audio.play('poof', { at: p })
    else if (f === 'cake') this.fx.splashAt(p, '#ffc1dd', 34, 3.6), audio.play('splat', { at: p })
    else if (f === 'gumballs' || f === 'sweets') for (let i = 0; i < 26; i++) this.fx.bit(p.x, p.y, p.z, (Math.random() - 0.5) * 6, 1 + Math.random() * 4, (Math.random() - 0.5) * 6, 0.07, 0.07, 0.07, ['#ff4d5e', '#ffd23d', '#49c5ff', '#6be06b'][i % 4], 3.5)
    else if (f === 'marbles') for (let i = 0; i < 24; i++) this.fx.bit(p.x, p.y, p.z, (Math.random() - 0.5) * 5, 1 + Math.random() * 3, (Math.random() - 0.5) * 5, 0.045, 0.045, 0.045, '#7ed957', 4)
    else if (f === 'coins') this.fx.stars(p, 14, '#ffc531', 4), audio.play('coins', { at: p })
    else if (f === 'zap') this.fx.sparks(p, 26, '#9fe8ff'), audio.play('zap', { at: p })
    else if (f === 'freeze' || f === 'chill') this.fx.cloud(p.x, 0.5, p.z, 0.9, '#e4f8ff', 12, 0.9)
    else if (f === 'pop') this.fx.confetti(p, 14)
    else if (f === 'gift') this.fx.confetti(p, 30)
    else if (f === 'keys') audio.play('keys', { at: p })
    else if (f === 'cans') audio.breakSound('metal', p)
  }
  // The special touch of an object when it lands on a ragdoll
  objectFx(o, d, p, i) {
    const f = o.fx
    if (f === 'blind') audio.play('squirt', { at: p }), this.fx.splashAt(p, o.tint, 16)
    else if (f === 'cake') this.fx.splashAt(p, '#ffc1dd', 26), audio.play('splat', { at: p })
    else if (f === 'hot') this.later(0.35, () => d.st !== 'ko' && (audio.play('fire', { at: d.pos }), [0, 0.08, 0.16, 0.24].forEach((s) => this.later(s, () => this.fx.jet(d.headPos(v), v2.set(Math.sin(d.yaw), 0.1, Math.cos(d.yaw)), '#ff7a1f', 6, 0.2, 5, 0.3)))))
    else if (f === 'burn') this.fx.sparks(p, 8, '#ff9a3d'), audio.play('hiss', { at: p, gain: 0.3 })
    else if (f === 'paper' || f === 'wrap') for (let k = 0; k < 14; k++) this.fx.bit(p.x, p.y, p.z, (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3, 0.1, 0.004, 0.08, '#ffffff', 2.4, 1)
    else if (f === 'twang') audio.play('twang', { at: p, gain: 0.7 })
    else if (f === 'keys') audio.play('keys', { at: p, gain: 0.8 })
    else if (f === 'boomdrum') audio.play('drum', { at: p }), this.fx.ring(p, 1.6, '#ffffff')
    else if (f === 'cymbal') audio.play('cymbal', { at: p, gain: 0.8 })
    else if (f === 'feedback') audio.play('feedback', { at: p, gain: 0.5 })
    else if (f === 'zap') audio.play('zap', { at: p, gain: 0.8 }), this.fx.sparks(p, 18, '#9fe8ff')
    else if (f === 'slap') audio.play('splat', { at: p, gain: 0.8, rate: 1.5 })
    else if (f === 'stick') audio.play('pop', { at: p, rate: 0.7 })
    else if (f === 'toot') audio.play('toot', { at: p })
    else if (f === 'ringring') audio.play('ringring', { at: p, gain: 0.6 })
    else if (f === 'sonic' && i.k === 't') audio.play('sonic', { at: p }), this.fx.ring(v.set(p.x, 0.2, p.z), 3.6, '#ffe04a', 0.5, true), this.fx.ring(p, 2, '#ffffff', 0.4)
    else if (f === 'juke') this.jukebox(p)
    else if (f === 'yuck') this.fx.splashAt(p, '#9fd6c0', 10)
    else if (f === 'swinghook' || f === 'bounce') audio.play('boing', { at: p, gain: 0.5 })
    else if (f === 'quake' && i.hard) audio.play('slam', { at: p, gain: 0.8 })
  }
  jukebox(p) {
    // Punched: the song changes for a while.
    this.jukeT = this.time + 40
    this.jukeSong = this.jukeSong === 'victory' ? 'diner' : 'victory'
    audio.play('coins', { at: p })
  }
  // Knocks and scrapes of moving things
  impact(t, dv) {
    const near = Math.hypot(t.p.x - player.position.x, t.p.z - player.position.z)
    if (near > 16) return
    if (dv > 2.2) audio.impact(t.d.mat, t.p, Math.min(1, dv / 11) * (t.d.cls === 'light' ? 0.6 : 0.9), t.d.cls === 'huge' ? 0.7 : t.d.cls === 'heavy' ? 0.85 : 1)
    if (dv > 5 && t.d.cls !== 'light') this.fx.dust(t.p.x, t.p.y - t.h, t.p.z, 5, 0.6)
    if (t.fly?.own && dv > 4.4 && isBrittle(t.d) && !t.smashed) (t.smashed = true), this.later(0, () => this.send('smash', { o: t.id, x: t.p.x, y: t.p.y, z: t.p.z }))
    else if (t.fly?.own && dv > 7 && !t.bash) {
      // A throw can also knock lamps and fans down.
      const f = this.things.fixedNear(t.p, 0.5)
      if (f) (t.bash = true), this.send('bash', { o: f.id, dmg: t.d.dmg, dx: t.vv.x > 0 ? 1 : -1, dz: 0 })
    }
  }
  // A ball on its way down through a hoop
  hooping(t) {
    if (!this.layout.points?.hoops || (t.t !== 'basketball' && t.t !== 'dodgeball') || t.dunked === t.fly || t.b.linvel().y > 0 || t.p.y > 3.3 || t.p.y < 2.5) return
    for (const o of this.things.list.values()) if (o.t === 'hoop' && o.st === 'fixed' && Math.hypot(o.p.x - t.p.x, o.p.z - t.p.z) < 0.42) return (t.dunked = t.fly), this.send('dunk', { o: t.id })
  }
  thrownHit(t, d, part, sp, pt) {
    const l = t.vv ?? { x: 0, z: 1 }
    const n = Math.hypot(l.x, l.z) || 1
    this.combat.hit(d, { k: 't', o: t.t, th: t, part, dx: l.x / n, dz: l.z / n, spd: sp, point: pt })
    if (t.fly.hit.size === 5) this.hud.pop('STRIKE!', 'gold')
    const fx = EFFECTS[t.d.fx]
    return t.fly.curve || fx?.through || (t.d.cls === 'huge' && t.fly.hit.size < 8) || (t.d.cls === 'heavy' && t.fly.hit.size < 3) || (fx?.bounce && t.fly.hit.size < fx.bounce)
  }
  rested(t) {
    t.smashed = t.bash = false
    if (t.st === 'fly') t.st = 'loose'
    const f = 2 * Math.atan2(t.q.y, t.q.w)
    this.rests.push([t.id, +t.p.x.toFixed(2), +Math.max(-0.2, t.p.y - t.h).toFixed(2), +t.p.z.toFixed(2), +f.toFixed(2)])
  }
  // Thrown at us or at another player
  e_ethrow(m) {
    const d = this.dolls.get(m.e)
    let t = m.o ? this.things.list.get(m.o) : null
    const temp = !t
    if (temp) t = this.things.add([-(m.id + 1000), m.t, 3, m.x, m.y, m.z, 0])
    this.things.hold(t, null)
    this.things.show(t, true)
    this.shots.set(m.id, { ...m, thing: t, temp, time: 0, a: new Vector3(m.x, m.y, m.z), b: new Vector3(m.tx, m.ty, m.tz) })
    audio.play('throw', { at: v.set(m.x, m.y, m.z), gain: 0.9 })
    if (m.p === this.id && d) this.hud.warn(d, m.T, true)
  }
  e_eland(m) {
    const s = this.shots.get(m.id)
    this.shots.delete(m.id)
    if (s?.temp) {
      const d = s.thing.d
      v.set(m.x, m.r === 'miss' ? 0.2 : 1.2, m.z)
      if (d.mat === 'food') this.fx.splashAt(v, '#ffc1dd', 20), audio.play('splat', { at: v })
      else audio.impact(d.mat, v), this.fx.shatter(v, d.mat, d.size, 0.5)
      this.things.remove(s.thing.id)
    }
  }
  batShots(eye, dir) {
    for (const s of this.shots.values()) {
      if (s.p !== this.id || s.sent || s.time < s.T * 0.35) continue
      const p = s.pos ?? s.a
      if (p.distanceTo(eye) > 3 || v.copy(p).sub(eye).normalize().dot(dir) < 0.6) continue
      s.sent = true
      this.send('bat', { id: s.id })
      return true
    }
    return false
  }
  e_batted(m) {
    const s = this.shots.get(m.id)
    const d = this.dolls.get(m.e)
    if (m.p === this.id) this.freeze(70), camKick(0.6), audio.play('perfect', { gain: 0.8 }), this.hud.pop('RETURNED!', 'gold')
    if (!d) return
    const a = s?.pos?.clone() ?? new Vector3(m.x, 1.4, m.z)
    const b = d.headPos(new Vector3())
    if (s) Object.assign(s, { a, b, time: 0, T: m.T, back: 1, p: '' }), this.later(m.T, () => (this.shots.delete(m.id), s.temp && this.things.remove(s.thing.id)))
    this.fx.flash(a, 0.8, '#ffe04a')
  }
  e_zone(z) {
    this.fx.zone(z)
    if (z.k === 'water') audio.play('splash', { at: v.set(z.x, 0.2, z.z), gain: 0.7 })
    if (z.k === 'fire') audio.play('fire', { at: v.set(z.x, 0.2, z.z), gain: 0.6 })
  }
  e_zoneoff({ id, k }) {
    const z = this.fx.zones.get(id)
    if (z && k === 'steam') audio.play('hiss', { at: v.set(z.x, 0.3, z.z), gain: 0.8 })
    this.fx.dropZone(id, k)
  }
  e_shock({ id }) {
    const z = this.fx.zones.get(id)
    if (!z) return
    for (let i = 0; i < 6; i++) this.fx.sparks(v.set(z.x + (Math.random() - 0.5) * z.r * 1.6, 0.15, z.z + (Math.random() - 0.5) * z.r * 1.6), 8, '#9fe8ff')
    audio.play('zap', { at: v })
  }
  e_boom(b) {
    v.set(b.x, 0.6, b.z)
    const gas = b.k === 'gas'
    if (b.k === 'cans' || b.k === 'song') return audio.play(b.k === 'song' ? 'sonic' : 'fizz', { at: v }), audio.play('boom', { at: v, gain: 0.5, rate: 1.5 }), this.fx.splashAt(v.setY(1.2), b.k === 'song' ? '#ffe04a' : '#ffb347', 30, 5), this.fx.ring(v, 3, '#ffe04a', 0.4), camShake(0.4), this.hud.pop(b.k === 'song' ? 'LAST SONG!' : 'SODA ROCKET!', 'gold')
    if (b.k === 'dust') return audio.play('slam', { at: v, gain: 0.6 }), this.fx.dust(b.x, 0.1, b.z, 22, 1.6), camShake(0.25)
    audio.play(gas ? 'boom' : 'poof', { at: v, gain: 1 })
    if (b.k === 'foam') this.fx.cloud(b.x, 0.4, b.z, 2.4, '#ffffff', 44, 1.8), audio.play('hiss', { at: v })
    else for (let i = 0; i < (gas ? 40 : 14); i++) this.fx.fire(b.x, 0.4, b.z, gas ? 1.6 : 0.7, 1)
    if (b.k === 'present') this.fx.confetti(v, 40, 2.4)
    this.fx.flash(v, gas ? 5 : 2, '#ffd27a', 0.16)
    this.fx.ring(v, gas ? 4.4 : 2, '#fff0c0', 0.45, true)
    this.things.bump(b.x, 0.8, b.z, gas ? 4.6 : 2.4, gas ? 9 : 5)
    const near = Math.hypot(b.x - player.position.x, b.z - player.position.z)
    camShake(Math.max(0, (gas ? 1 : 0.5) * (1 - near / 14)))
    if (gas) audio.duck(0.25, 0.7)
  }
  e_rocket(r) {
    const t0 = this.time
    const step = () => {
      const u = (this.time - t0) / r.t
      if (u >= 1) return
      const w = Math.sin(u * 22) * 0.7
      v.set(r.x + (r.bx - r.x) * u + w, 0.6 + Math.abs(Math.sin(u * 13)) * 1.2, r.z + (r.bz - r.z) * u + Math.cos(u * 19) * 0.7)
      this.fx.jet(v, v2.set(0, 0.2, 0), '#ffd27a', 3, 0.5, 3, 0.3)
      this.later(0.03, step)
    }
    audio.play('hiss', { at: v.set(r.x, 1, r.z), gain: 1 })
    step()
  }

  // Ragdolls in the hand
  e_pgrabE(m) {
    const d = this.dolls.get(m.e || m.was)
    if (!d) return
    if (m.e) {
      d.rag?.dispose()
      d.rag = null
      d.mode = 'still'
      d.show = m.id !== this.id
      d.heldBy = m.id
      if (m.id === this.id) {
        this.me.holdE = m.e
        this.hands.hold('ragdoll')
        this.hud.slot(this)
        audio.play('grab')
        audio.play('ow3', { group: 'voice', gain: 0.6 })
      }
      return
    }
    this.releaseDoll(d, m.x, m.z)
  }
  releaseDoll(d, x, z, vel) {
    if (d.heldBy === this.id) (this.me.holdE = 0), this.hands.hold(''), this.hud.slot(this)
    d.heldBy = ''
    d.show = true
    for (let i = 0; i < 10; i++) d.frame.p[i].set(x + (Math.random() - 0.5) * 0.4, 0.9 + (i === 1 ? 0.5 : i > 5 ? -0.35 : 0.2), z + (Math.random() - 0.5) * 0.4)
    d.pos.set(x, 0, z)
    d.mode = 'anim'
    d.st = 'down'
    d.pose.fill(0)
    d.update(0.016, this.camera.position, this.layout.floorY)
    const r = d.goLimp(Ragdoll)
    if (vel) r.carry(vel.x, vel.y, vel.z)
  }
  e_ethrown(m) {
    const d = this.dolls.get(m.e)
    if (!d) return
    this.releaseDoll(d, m.x, m.z, { x: m.vx, y: m.vy + 1.5, z: m.vz })
    d.rag.aim(...m.land)
    d.predT = 0.5
    audio.play('scream' + (m.e % 4), { at: d.pos, group: 'voice', gain: 0.8 })
  }

  // The player
  e_hurt(h) {
    const block = h.k === 'block'
    this.me.hp = h.hp
    this.hud.health(h.hp)
    const a = Math.atan2(h.x - player.position.x, h.z - player.position.z)
    const rel = Math.atan2(Math.sin(a - getYaw() - Math.PI), Math.cos(a - getYaw() - Math.PI))
    if (block) audio.play('guard', { gain: 0.9 }), camKick(-0.3), this.hands.hitStop(1.2), this.fx.sparks(this.hands.worldPoint(this.camera, v), 6, '#ffffff')
    else {
      audio.pick('hurt', 2, { gain: 1 })
      camKick(0.7 * Math.cos(rel) + 0.2, Math.sin(rel) * 0.8, Math.sin(rel) * 1.6)
      camShake(Math.min(0.75, h.dmg / 40))
      this.hud.hurt(rel, h.dmg)
      vibrate(45)
      if (h.k === 'cake') this.hud.splat('#ffc1dd', 2.2), audio.play('splat')
      if (h.k === 'shock') audio.play('zap')
      if (h.k === 'fire') audio.play('hiss', { gain: 0.4 })
      if (h.k === 'cold') this.hud.splat('#dff6ff', 0.9), audio.play('freeze', { gain: 0.4 })
      if (h.k === 'gas' || h.k === 'steam') this.hud.splat(h.k === 'gas' ? '#c9ff9a' : '#ffe3e3', 0.9), audio.play('hiss', { gain: 0.4 })
    }
    if (h.push) {
      const d = Math.hypot(player.position.x - h.x, player.position.z - h.z) || 1
      shovePlayer((player.position.x - h.x) / d, (player.position.z - h.z) / d, h.push * (block ? 0.4 : 1), h.push > 8 ? 4.5 : 0)
    }
  }
  e_pperfect({ e }) {
    this.freeze(80)
    audio.play('perfect', { gain: 1 })
    this.hud.pop('PERFECT BLOCK!', 'gold')
    this.hands.hitStop(1.4)
    camKick(-0.4)
    const d = this.dolls.get(e)
    if (d) this.fx.flash(d.center(v).lerp(this.camera.position, 0.5), 1, '#ffe04a'), this.fx.stars(v, 8)
  }
  e_out(o) {
    this.me.st = 'out'
    this.me.hp = 0
    this.hud.health(0)
    player.frozen = true
    audio.play('out', { gain: 1 })
    audio.duck(0.2, 2)
    camShake(0.8)
    this.hands.hold('')
    this.me.hold = this.me.holdE = 0
    vibrate(200)
    releaseLock()
    this.hud.out(o, () => this.platform.mayReturn() && this.send('back'))
    this.platform.died?.(o)
  }
  e_backin(b) {
    this.me.st = 'play'
    this.me.hp = b.hp
    player.frozen = this.locked // a window may be open
    placePlayer(b.x, this.layout.floorY(b.x, b.z) + 0.02, b.z)
    setPitch(0)
    this.hud.health(b.hp, true)
    this.hud.outEnd()
    audio.play('revive', { gain: 0.7 })
    this.platform.alive?.()
  }
  e_fix(f) {
    if (f.w) (this.w = f.w), this.platform.stood?.()
    placePlayer(f.x, f.y + 0.02, f.z)
  }
  e_hp(h) {
    this.me.hp = h.hp
    this.hud.health(h.hp, false, h.heal)
    if (h.heal) audio.play('eat', { gain: 0.8 }), audio.play('heal', { gain: 0.6, delay: 0.25 }), this.hands.fist('eat')
  }
  e_me(m) {
    this.me.hp = m.hp
    if (Math.abs(m.pw - this.me.power) > 1 || m.pw >= 100) this.setPower(m.pw)
    this.hud.health(m.hp)
    this.hud.count(m.left, true)
  }
  setPower(p) {
    if (p >= 100 && this.me.power < 100) audio.play('power', { gain: 0.6, group: 'ui' })
    this.me.power = p
    this.hud.power(p)
  }
  e_count(c) {
    this.hud.count(c.left)
    this.hud.cash(c.cash, c.total)
    audio.play('count', { gain: 0.5, group: 'ui', vary: 0.02 })
    if (c.boss) this.hud.banner(`${this.map.bosses.find((b) => b.id === c.boss)?.name ?? 'BOSS'} IS OUT!`, 'win'), audio.play('goal', { group: 'ui', gain: 0.8 })
  }
  e_trick(t) {
    this.hud.pop(t.why, 'gold', t.cash)
  }
  e_goal(g) {
    this.hud.goal(g)
    audio.play('goal', { group: 'ui', gain: 0.7 })
  }
  e_book(b) {
    this.hud.toast(b.set ? `Set complete! +$${b.cash}` : `New in your object book: ${OBJ[b.o].name}  +$${b.cash}`)
  }
  e_levelup(u) {
    this.hud.banner(`LEVEL ${u.level}!`, 'win')
    if (u.keys) this.hud.toast(`Level ${u.level}! You got ${u.keys > 1 ? u.keys + ' keys' : 'a key'} for the class crate.`)
    audio.play('goal', { group: 'ui', gain: 0.8 })
  }
  e_gotkey() {
    this.hud.toast('Well fought! Here is a key for the class crate.')
    audio.play('goal', { group: 'ui', gain: 0.8 })
  }
  e_got(g) {
    if (g.weapon === 'knuckles') this.hud.toast('Brass Knuckles are yours! Fists hit 20% harder.'), audio.play('goal', { group: 'ui' })
  }
  e_acted(a) {
    audio.ui(a.do === 'daily' || a.do === 'spin' || a.do === 'gift' ? 'goal' : 'buy')
    this.hud.acted(a)
  }
  e_no(n) {
    audio.ui('denied')
    this.hud.no(n)
  }
  e_clear(r) {
    audio.music('victory')
    audio.play('clear', { group: 'ui' })
    this.later(1.8, () => this.platform.cleared?.(r))
  }
  e_food(f) {
    let o = this.food[f.i]
    if (!o) o = this.food[f.i] = { i: f.i, inst: -1, turn: f.i, once: true }
    if (f.on) Object.assign(o, { on: true, t: f.t ?? o.t, x: f.x ?? o.x, z: f.z ?? o.z, room: this.layout.roomAt(f.x ?? o.x, f.z ?? o.z) })
    else o.on = false
    this.beamsDirty = true
  }
  e_slam(s) {
    const me = s.id === this.id
    if (!me) this.others.get(s.id)?.avatar?.play('slam', 0.5)
    this.later(0.28, () => {
      v.set(s.x, this.layout.floorY(s.x, s.z) + 0.08, s.z)
      audio.play('slam', { at: v, gain: 1 })
      for (const [k, t] of [[1, 0.35], [0.7, 0.5], [0.4, 0.65]]) this.fx.ring(v, s.r * k * 1.15, '#d7a8ff', t, true)
      this.fx.dust(s.x, v.y, s.z, 34, 2.6)
      this.things.bump(s.x, 0.8, s.z, s.r, 8)
      if (me) this.freeze(110), camShake(0.9), camKick(1.2), vibrate(80), audio.duck(0.4, 0.4)
      else camShake(0.25)
    })
  }
  e_usepower(u) {
    v.set(u.x, 1, u.z)
    if (u.k === 'nuke') {
      audio.play('nukeFall', { at: v, gain: 0.9 })
      this.fx.ring(v2.set(u.x, 0.06, u.z), 2, '#ff5a1f', 1.25, true)
      this.later(1.25, () => {
        audio.play('nuke', { at: v2.set(u.x, 1, u.z), gain: 1 })
        audio.duck(0.12, 2)
        this.fx.flash(v2, 14, '#fff3d0', 0.35)
        for (let i = 0; i < 70; i++) this.fx.emit(u.x + (Math.random() - 0.5) * 1.6, 0.3 + (i / 70) * 3.4, u.z + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * (i > 45 ? 5 : 1.2), 0.6, (Math.random() - 0.5) * (i > 45 ? 5 : 1.2), 1, 0.45 + Math.random() * 0.4, 0.15, 0.8, 0.9 + Math.random(), 0.9 + Math.random() * 0.9, 0.4, 0, 0.7)
        for (const r of [3, 6, 9]) this.fx.ring(v2.set(u.x, 0.1, u.z), r * 1.1, '#ffb347', 0.3 + r * 0.07, true)
        this.things.bump(u.x, 0.8, u.z, 9, 13)
        camShake(1)
        vibrate(200)
      })
    } else {
      this.hole = { x: u.x, z: u.z, t: 3.2 }
      audio.play('hole', { at: v, gain: 1 })
      this.later(3.2, () => {
        this.hole = null
        this.fx.showHole(0, 0, 0, 0, 0)
        audio.play('boom', { at: v2.set(u.x, 1, u.z), gain: 0.9 })
        this.fx.ring(v2.set(u.x, 1.4, u.z), 6, '#b98bff', 0.5)
        this.things.bump(u.x, 0.8, u.z, 7, 11)
        camShake(0.8)
      })
    }
  }
  setBoard(b) {
    this.board = b
    this.boardAt = this.time
  }
  e_bays(b) {
    this.setBoard(b)
    this.view.house.setBays?.(b.b)
    this.platform.board?.(b)
  }
  e_doors(d) {
    this.platform.doors?.(d.bay)
  }
  e_bayoff(b) {
    this.platform.bayoff?.(b.why)
  }
  e_event(ev) {
    this.event = ev.on ? ev.id : ''
    this.view.dark = ev.on && ev.id === 'lightsout' ? 1 : 0
    if (ev.on && !ev.quiet) this.hud.banner(ev.name, 'event'), audio.play('event', { group: 'ui', gain: 0.8 })
  }
  // The lift of a map with floors: { open, t, in, all, f = this floor, n = how many }
  e_lift(l, quiet = false) {
    const was = this.lift
    this.lift = l && { ...l, until: this.time + l.t }
    if (!l?.open || (was?.open && !quiet)) return
    this.platform.soon?.(l.f + 1)
    if (!quiet) this.hud.banner('DING! THE LIFT IS OPEN!', 'win'), audio.play('ringring', { group: 'ui', gain: 0.9 })
  }
  e_ride({ to }) {
    this.hud.lesson(null)
    this.platform.ride?.(to)
  }
  e_notice(n) {
    this.hud.toast(n.text)
  }

  // --- Other players ------------------------------------------------------------------------------------------------------------
  addPlayer(i) {
    const o = { info: i, net: { x: i.x, y: i.y, z: i.z, a: i.a, pitch: 0, f: 0, age: 0 }, avatar: new Avatar(this.scene, undefined, this.platform.avatar), hold: 0, own: 0, dress: true }
    o.avatar.far = true // until it is known who is close
    this.nearT = 0
    o.avatar.pos.set(i.x, i.y, i.z)
    o.avatar.out = i.st === 'out'
    o.avatar.setHat(hatOf(i.eq))
    this.others.set(i.id, o)
    this.byN.set(i.n, o)
    if (i.hold) this.e_phold({ id: i.id, o: i.hold, w: i.weapon })
    return o
  }
  e_join(i) {
    this.addPlayer(i)
    if (i.fresh !== false) this.platform.playerJoined?.(i.name) // not when somebody only comes through a door
  }
  e_leave({ id }) {
    const o = this.others.get(id)
    if (!o) return
    this.ownModel(o, '')
    this.hud.drop(id)
    o.avatar.dispose()
    this.others.delete(id)
    this.byN.delete(o.info.n)
  }
  e_paway({ id, on }) {
    const o = this.others.get(id)
    if (o) o.away = on
  }
  e_pout({ id, on, x, z }) {
    const o = this.others.get(id)
    if (!o) return
    o.avatar.out = !!on
    if (!on) o.avatar.pos.set(x, 0, z), Object.assign(o.net, { x, z })
  }
  e_pswing({ id, mv, hard, s }) {
    const a = this.others.get(id)?.avatar
    if (a) a.swing(mv, hard, s), (a.hot = 3), audio.play('swishL', { at: a.pos, gain: 0.5 })
  }
  e_pblock({ id, on }) {
    const a = this.others.get(id)?.avatar
    if (a) a.block = on
  }
  e_phurt({ id }) {
    const a = this.others.get(id)?.avatar
    if (a) audio.pick('punch', 4, { at: a.pos, gain: 0.6 }), this.fx.flash(v.copy(a.pos).setY(a.pos.y + 1.2), 0.5)
  }
  e_plook({ id, look }) {
    const o = this.others.get(id)
    if (o) (o.info.look = look), (o.dress = true)
  }
  e_peq({ id, eq }) {
    const o = this.others.get(id)
    if (o) (o.info.eq = eq), o.avatar.setHat(hatOf(eq))
  }
  e_shoved({ id, dx, dz }) {
    if (id === this.id) shovePlayer(dx, dz, 6, 2), camShake(0.3), audio.play('boing', { gain: 0.6 })
  }
  e_emote({ id, k, on }) {
    if (id === this.id) this.avatar?.emote(k, on)
    else this.others.get(id)?.avatar.emote(k, on)
  }
  e_spark({ x, z }) {
    this.fx.sparks(v.set(x, 1.2, z), 10)
  }
  meSwing(mv, hard, side) {
    this.avatar?.swing(mv, hard, side ?? 0)
  }

  // --- Finishers: the last hit on a boss, now and then on somebody else --------------------------------------------------------------
  wantFinisher(d, r, i) {
    if (i.p !== undefined && i.p !== this.id) return false
    if (!r.ko || this.fin || REDUCED_MOTION || this.me.st !== 'play' || i.k === 'x' || i.k === 't') return false
    if (Math.hypot(d.pos.x - player.position.x, d.pos.z - player.position.z) > 3.6) return false
    if (d.boss) return true
    const others = [...this.dolls.values()].some((x) => x !== d && x.atk && x.onMe)
    if (others || this.time < (this.finT ?? 25) || r.force < 5 || Math.random() > 0.3) return false
    return true
  }
  startFinisher(d, r, i) {
    this.finT = this.time + 95
    const len = d.boss ? 1.5 : 1.15
    const kind = this.profile?.eq.finisher ?? 'classic'
    d.finish = true
    d.st = 'ko'
    d.atk = null
    this.fin = { d, r, i, t: 0, len, side: Math.random() < 0.5 ? 1 : -1, kind, hit: len * 0.42 }
    this.send('fin')
    player.frozen = true
    this.hud.cinema(true)
    const A = this.avatar
    if (A) {
      A.pos.set(player.position.x, player.position.y, player.position.z)
      A.yaw = Math.atan2(d.pos.x - player.position.x, d.pos.z - player.position.z)
      A.show = true
      A.clip = null
      A.play(kind === 'uppercut' ? 'fight' : 'overW', this.fin.hit)
      A.next = [kind === 'uppercut' ? 'upper' : kind === 'slam' ? 'slam' : kind === 'spin' ? 'swing' : this.combat.held ? 'over' : 'hard', 0.6]
      const w = this.combat.held
      if (w && w !== 'ragdoll') this.ownModel(this.mine, w), this.armed(A, w), (A.heavy = false)
    }
    const mid = new Vector3((d.pos.x + player.position.x) / 2, player.position.y + 1.15, (d.pos.z + player.position.z) / 2)
    const a = Math.atan2(d.pos.x - player.position.x, d.pos.z - player.position.z) + (Math.PI / 2) * this.fin.side
    // The clearer side of the two
    setShot((cam) => {
      const f = this.fin
      if (!f) return
      const u = f.t / f.len
      const dist = 3.3 - u * 0.7
      const b = a + (u - 0.4) * 0.5 * f.side
      cam.position.set(mid.x + Math.sin(b) * dist, mid.y + 0.15 - u * 0.25, mid.z + Math.cos(b) * dist)
      cam.up.set(0, 1, 0)
      cam.lookAt(mid.x, mid.y + (f.t > f.hit ? 0.25 : 0), mid.z)
      cam.rotateZ(0.05 * f.side + (f.t > f.hit ? Math.sin(f.t * 60) * 0.02 * Math.max(0, 1 - (f.t - f.hit) * 5) : 0))
    })
  }
  endFinisher() {
    const f = this.fin
    if (!f) return
    if (!f.done) this.finisherHit(f)
    this.fin = null
    setShot(null)
    this.hud.cinema(false)
    player.frozen = this.locked || this.me.st !== 'play'
    if (this.avatar) this.avatar.show = !isFirstPerson()
    this.ownModel(this.mine, isFirstPerson() ? '' : this.me.hold === -1 ? this.me.weapon : '')
  }
  finisherHit(f) {
    f.done = true
    f.d.finish = false
    const up = f.kind === 'uppercut'
    this.fin = null
    this.knock(f.d, { ...f.r, force: up ? 13 : 11 }, { ...f.i })
    this.fin = f
    if (up) f.d.rag?.carry(f.i.dx * 2, 9, f.i.dz * 2)
    f.d.center(v)
    this.fx.flash(v, 1.6, '#ffe04a', 0.16)
    this.fx.ring(v, 2.2, '#ffffff', 0.35)
    this.fx.goo(v, f.i.dx, f.i.dz, 3)
    this.fx.stars(v, 16, '#ffe04a', 5)
    this.koFx(v, true)
    audio.play('ko', { gain: 1 })
    audio.play('heavy1', { gain: 1 })
    audio.duck(0.25, 0.6)
    vibrate(70)
    this.freeze(90)
  }
  skip() {
    if (this.fin && this.fin.t > 0.2) this.endFinisher()
  }

  // --- Small helpers ------------------------------------------------------------------------------------------------------------------------
  later(s, fn) {
    ;(this.timers ??= []).push([this.time + s, fn])
  }
  dropGear(d, g, i) {
    // A hat flies off: a light body made of a few bits would look cheap, so the hat itself flies.
    const p = d.headPos(v)
    const h = { inst: this.crowd.addGear(g.id, g.color), t: 4, p: p.clone(), v: new Vector3(i.dx * 3 + Math.random() - 0.5, 3 + Math.random() * 1.5, i.dz * 3 + Math.random() - 0.5), q: d.frame.q[J.head].clone(), w: new Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4), s: d.scale }
    this.crowd.gear.setVisibleAt(h.inst, true)
    ;(this.hats ??= []).push(h)
  }
  setAvatar(look) {
    if (!this.avatar) (this.avatar = new Avatar(this.scene, look, this.platform.avatar)), (this.avatar.show = false), (this.mine = { avatar: this.avatar, info: { n: 98 } })
    else this.avatar.setLook(look)
    if (this.profile) this.avatar.setHat(hatOf(lookOf(this.profile)))
  }

  // --- Every frame ------------------------------------------------------------------------------------------------------------------------------
  update(dt) {
    // Hit freeze: only this player's picture nearly stops; the stage keeps running.
    let k = 1
    if (this.freezeT > 0) (this.freezeT -= dt), (k = 0.05)
    if (this.fin && this.session.offline) k = Math.min(k, 0.45)
    const w = dt * k
    this.time += dt
    if (this.timers?.length) {
      const due = this.timers.filter((t) => t[0] <= this.time)
      if (due.length) (this.timers = this.timers.filter((t) => t[0] > this.time)), due.forEach((t) => t[1]())
    }
    this.session.update(this.fin ? dt * 0.35 : dt)
    this.combat.update(dt)
    if (this.fin) {
      const f = this.fin
      f.t += dt
      if (!f.done && f.t >= f.hit) this.finisherHit(f)
      if (f.t >= f.len) this.endFinisher()
    }
    const held = this.combat.held
    const d = OBJ[held]
    const icy = this.layout.lock?.kind === 'cold' && this.room === this.layout.lock.room
    const cold = icy ? this.traps.fz.c : 0
    player.speedMul = (1 - cold * 0.35) * (d?.cls === 'huge' ? PLAYER.hugeMul : d?.cls === 'heavy' ? PLAYER.heavyMul : 1) * (this.combat.block ? PLAYER.blockMul : 1) * walkBonus(this.profile)
    const P = player.position
    const wet = player.grounded && this.fx.zoneAt(P.x, P.z, ['slip', 'water', 'foam', 'ice'])
    player.slippery = wet ? (wet.k === 'water' ? 0.75 : 0.95) : icy && player.grounded ? 0.55 : 0
    if (wet && wet !== this.wetWas && Math.hypot(player.velocity.x, player.velocity.z) > 3) audio.play('slip', { gain: 0.5 }), camKick(0.2, 0, 1.2)
    this.wetWas = wet
    return w
  }
  // After physics and camera: draw positions
  late(dt, w) {
    const cam = this.camera.position
    this.frameN = (this.frameN ?? 0) + 1
    const room = this.layout.roomAt(cam.x, cam.z)
    if (room) this.room = room
    if (this.view.house.look(room)) this.things.near = this.near
    const seen = this.view.house.seen
    const beat = audio.beat()
    this.panes.update(w)
    // Ragdolls
    let fighting = 0
    for (const d of this.dolls.values()) {
      const p = d.frame.p[0]
      if (d.heldBy) {
        if (d.heldBy !== this.id) this.carried(d)
        continue
      }
      const rm = this.layout.roomAt(p.x, p.z) || this.layout.rooms.at(-1).id
      const was = d.show
      d.show = !seen.size || seen.has(rm)
      if (!was && d.show) d.frame.p[0].set(d.pos.x, d.pos.y + 0.9, d.pos.z)
      d.beat = beat
      if (d.finish) {
        d.update(w * 0.2, cam, this.layout.floorY)
        continue
      }
      // Far ragdolls move at half rate; nobody can tell.
      const far = d.mode === 'anim' && !d.atk && Math.abs(d.pos.x - cam.x) + Math.abs(d.pos.z - cam.z) > 11
      d.owed = (d.owed ?? 0) + w
      if (!far || (this.frameN + d.id) % 2 === 0) d.update(d.owed, cam, this.layout.floorY), (d.owed = 0)
      if (d.wantRag && d.st === 'down') this.knock(d, { force: 4, part: 'body' }, { dx: -Math.sin(d.yaw), dz: -Math.cos(d.yaw) })
      if (d.angry && d.onMe && !d.dead) fighting++
      if (d.rag) {
        if (d.rag.slam > 0 && !d.fell) {
          d.fell = true
          const s = Math.min(1, d.rag.slam / 8)
          audio.pick('fall', 3, { at: p, gain: 0.5 + s * 0.5 })
          this.fx.dust(p.x, d.floor, p.z, 8 + s * 10, 0.9)
          if (d.dead || s > 0.6) this.fx.splat(p.x, p.z, 0.25 + s * 0.3)
        }
        if (d.dead && d.rag.still > 0.7 && d.rag.age > 1.4) this.fx.splat(p.x, p.z, 0.6 + Math.random() * 0.3), d.freezeBody()
      }
      if (d.flags & 8 && Math.random() < dt * 22) this.fx.fire(p.x, p.y + 0.2, p.z, 0.25, 1)
      if (d.flags & 64 && Math.random() < dt * 5) this.fx.stars(d.headPos(v), 1, '#ffe04a', 0.8)
      if (d.wearG) {
        d.headPos(v)
        q.copy(d.frame.q[J.head])
        const o = OBJ[d.wearG.t]
        const flip = d.wearG.t !== 'toiletseat' && d.wearG.t !== 'painting' && d.wearG.t !== 'plunger'
        this.view.placeWear(this.things.mesh, d.wearG.i, v, q, o, flip, d.scale)
      }
    }
    if (this.hats?.length) this.flyHats(w)
    this.crowd.draw(this.dolls.values())
    this.pushThings()
    // Other players
    this.whoIsNear(dt)
    for (const o of this.others.values()) this.moveOther(o, dt)
    this.figures.draw(this.others.values())
    this.figures.shadows(this.peace ? this.others.values() : null, this.avatar)
    this.view.house.update?.(this.time)
    if (this.avatar?.show) {
      const A = this.avatar
      if (!this.fin) A.pos.set(player.renderPosition.x, player.renderPosition.y, player.renderPosition.z), (A.yaw = player.facing), (A.speed = Math.hypot(player.velocity.x, player.velocity.z)), (A.air = !player.grounded), (A.block = this.combat.block), (A.out = this.me.st === 'out')
      else A.speed = 0
      A.update(this.fin ? dt : w)
    } else if (this.avatar) this.avatar.root.visible = false
    this.things.update(w, this.time, cam, seen, this.layout.roomAt)
    this.traps.update(w)
    this.moveShots(w)
    this.moveFood(dt)
    this.waveFx(dt)
    this.showStands(dt)
    this.peace ? this.hubAir(dt) : this.airs(dt)
    if (this.hole) this.holeFx(dt)
    this.aim()
    this.ambience(dt, fighting)
    this.report(dt)
    // Footsteps
    const sp = Math.hypot(player.velocity.x, player.velocity.z)
    if (player.grounded && sp > 1 && !player.frozen) {
      this.stepD = (this.stepD ?? 0) + sp * dt
      if (this.stepD > (sp > 5.5 ? 2.5 : 1.9)) (this.stepD = 0), audio.pick('step', 2, { gain: 0.22 + sp * 0.015 }), this.wetWas && this.fx.splashAt(v.set(player.position.x, 0.1, player.position.z), '#cfefff', 6, 1.4)
    }
    // Low health: heartbeat
    if (this.me.hp > 0 && this.me.hp < 55 && this.me.st === 'play' && (this.heartT = (this.heartT ?? 0) - dt) <= 0) (this.heartT = 0.65 + this.me.hp / 130), audio.play('heart', { gain: 0.7, vary: 0 })
    for (const b in this.bandBack) if (this.time > this.bandBack[b]) audio.band(b, true), delete this.bandBack[b]
  }
  carried(d) {
    const o = this.others.get(d.heldBy)
    if (!o) return
    d.show = true
    const a = o.avatar
    d.pos.set(a.pos.x + Math.sin(a.yaw) * 0.6, a.pos.y + 0.55, a.pos.z + Math.cos(a.yaw) * 0.6)
    d.net.x = d.pos.x
    d.net.z = d.pos.z
    d.net.y = d.pos.y
    d.yaw = a.yaw + Math.PI
    d.mode = 'anim'
    d.st = 'held'
    d.update(0.016, this.camera.position, this.layout.floorY)
  }
  flyHats(w) {
    for (const h of this.hats) {
      h.t -= w
      h.v.y -= 13 * w
      h.p.addScaledVector(h.v, w)
      const f = this.layout.floorY(h.p.x, h.p.z) + 0.1
      if (h.p.y < f) (h.p.y = f), (h.v.y *= -0.35), (h.v.x *= 0.6), (h.v.z *= 0.6), h.w.multiplyScalar(0.4)
      const l = h.w.length()
      if (l > 0.05) h.q.premultiply(q.setFromAxisAngle(v.copy(h.w).divideScalar(l), l * w))
      this.view.placeHat(this.crowd.gear, h)
      if (h.t <= 0) this.crowd.removeGear(h.inst)
    }
    this.hats = this.hats.filter((h) => h.t > 0)
  }
  // Ragdolls who walk push chairs and boxes out of the way.
  pushThings() {
    let n = 0
    for (const d of this.dolls.values()) {
      if (n >= 14) break
      if (d.mode !== 'anim' || d.seat || d.speed < 0.3 || Math.abs(d.pos.x - player.position.x) + Math.abs(d.pos.z - player.position.z) > 13) continue
      let b = this.pushers[n]
      if (!b) {
        b = this.pushers[n] = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
        world.createCollider(RAPIER.ColliderDesc.capsule(0.5, 0.27).setTranslation(0, 0.85, 0).setCollisionGroups(G.ENEMY), b)
      }
      const t = b.translation()
      if (Math.hypot(t.x - d.pos.x, t.z - d.pos.z) > 1) b.setTranslation({ x: d.pos.x, y: d.pos.y, z: d.pos.z }, false)
      b.setNextKinematicTranslation({ x: d.pos.x, y: d.pos.y, z: d.pos.z })
      n++
    }
    for (let i = n; i < this.pushers.length; i++) if (this.pushers[i].translation().y > -20) this.pushers[i].setTranslation({ x: i, y: -30, z: 0 }, false), this.pushers[i].setNextKinematicTranslation({ x: i, y: -30, z: 0 })
  }
  // Full avatars cost 6 draw calls each and more with accessories: only the nearest players get one.
  // Outfits load one at a time, the nearest first, and never while a door is closed.
  whoIsNear(dt) {
    if ((this.nearT = (this.nearT ?? 0) - dt) > 0) return
    this.nearT = 0.25
    const c = this.camera.position
    const list = [...this.others.values()]
    for (const o of list) o.d = o.avatar.pos.distanceTo(c) - (o.avatar.far ? 0 : 1.5) + (o.avatar.show ? 0 : 1000)
    list.sort((a, b) => a.d - b.d)
    const n = AVATARS - (this.avatar?.show ? 1 : 0)
    list.forEach((o, i) => ((o.avatar.far = i >= n), (o.rank = i)))
    if (this.dressing || this.platform.busy?.()) return
    const o = list.find((x) => x.dress)
    if (!o) return
    o.dress = false
    this.dressing = true
    o.avatar.setLook(o.info.look ?? null).finally(() => (this.dressing = false))
  }
  moveOther(o, dt) {
    const n = o.net
    const a = o.avatar
    n.age += dt
    const ox = a.pos.x
    const oz = a.pos.z
    const k = 1 - Math.exp(-12 * dt)
    if (Math.hypot(n.x - ox, n.z - oz) > 5) a.pos.set(n.x, n.y, n.z)
    else (a.pos.x += (n.x - ox) * k), (a.pos.y += (n.y - a.pos.y) * k), (a.pos.z += (n.z - oz) * k)
    a.yaw += Math.atan2(Math.sin(n.a - a.yaw), Math.cos(n.a - a.yaw)) * k
    a.speed += (Math.hypot(a.pos.x - ox, a.pos.z - oz) / Math.max(dt, 1e-3) - a.speed) * (1 - Math.exp(-9 * dt))
    a.air = !!(n.f & 2)
    a.show = !this.view.house.seen.size || this.view.house.seen.has(this.layout.roomAt(a.pos.x, a.pos.z) || this.layout.rooms.at(-1).id)
    // Simple figures move their limbs 15 times a second and glide in between.
    if (a.far && a.show) {
      o.owed = (o.owed ?? 0) + dt
      if ((this.frameN + o.info.n) % 4) return void a.root.updateMatrixWorld(true)
      a.update(o.owed)
      o.owed = 0
    } else a.update(dt)
  }
  moveShots(w) {
    for (const s of this.shots.values()) {
      s.time += w
      const u = Math.min(1.15, s.time / Math.max(0.05, s.T))
      s.pos ??= new Vector3()
      s.pos.lerpVectors(s.a, s.b, u)
      s.pos.y += Math.sin(Math.min(1, u) * Math.PI) * 0.16 * s.a.distanceTo(s.b) * (s.back ? 0.1 : 0.55)
      q.setFromAxisAngle(v.set(0.3, 1, 0.2).normalize(), s.time * 14)
      this.things.write(s.thing, s.pos, q)
    }
  }
  moveFood(dt) {
    const T = this.things
    for (const f of this.food) {
      if (!f) continue
      if (f.on && f.inst < 0 && T.foodId[f.t] !== undefined) f.inst = T.inst(T.foodId[f.t])
      if (!f.on && f.inst >= 0) T.mesh.setVisibleAt(f.inst, false), T.free.push(f.inst), (f.inst = -1)
      if (f.inst < 0) continue
      f.turn += dt
      this.view.placeFood(T.mesh, f.inst, f, this.layout.floorY(f.x, f.z))
      // Walking over food eats it when it helps.
      if (this.me.st === 'play' && this.me.hp < maxHp(this.profile) - 20 && Math.hypot(f.x - player.position.x, f.z - player.position.z) < 1 && this.time > (f.ask ?? 0)) (f.ask = this.time + 0.7), this.send('food', { i: f.i })
    }
    if (this.beamsDirty || this.room !== this.beamRoom) {
      this.beamsDirty = false
      this.beamRoom = this.room
      const seen = this.view.house.seen
      this.fx.setBeams(this.food.filter((f) => f?.on && (!seen.size || seen.has(f.room))).map((f) => ({ x: f.x, z: f.z, y: this.layout.floorY(f.x, f.z) })))
    }
  }
  // Weapons for sale float over their stands, turning in a warm beam.
  showStands(dt) {
    const T = this.things
    this.standT = (this.standT ?? 0) + dt
    this.stands ??= this.layout.stands.map((s) => ({ ...s, inst: -1 }))
    const near = this.view.house.seen
    for (const s of this.stands) {
      const on = (!near.size || near.has(s.room)) && Math.hypot(s.x - player.position.x, s.z - player.position.z) < 26
      if (on && s.inst < 0) s.inst = T.inst(T.gid[OBJ[s.id].i])
      if (!on && s.inst >= 0) T.mesh.setVisibleAt(s.inst, false), T.free.push(s.inst), (s.inst = -1)
      if (s.inst < 0) continue
      this.view.placeStand(T.mesh, s, OBJ[s.id], this.standT)
      if (Math.random() < dt * 7) this.fx.emit(s.x + (Math.random() - 0.5) * 0.5, 0.9, s.z + (Math.random() - 0.5) * 0.5, 0, 0.7 + Math.random() * 0.5, 0, 1, 0.6, 0.25, 0.8, 0.06, 1.3, 0, 3)
    }
  }
  // Steam over the stove, mist in the freezer, breath in the cold
  airs(dt) {
    if ((this.airT = (this.airT ?? 0) - dt) > 0) return
    this.airT = 0.12
    const p = player.position
    const F = this.fx
    const { steam, lock } = this.view.house.style ?? {}
    if (steam && this.room === steam.room && Math.hypot(p.x - steam.at[0], p.z - steam.at[1]) < steam.at[2]) {
      const [x, y, z] = steam.spots[(Math.random() * steam.spots.length) | 0]
      F.emit(x, y, z, (Math.random() - 0.5) * 0.2, 0.9, 0.1, 1, 1, 1, 0.2, 0.3, 1.5, 0.05, 0, 0.45)
    }
    const L = this.layout.lock
    if (lock && L?.kind === 'cold' && this.room === L.room) {
      const [x, z, w, d] = lock.mist
      F.emit(x + Math.random() * w, 0.12, z + Math.random() * d, (Math.random() - 0.5) * 0.5, 0.03, (Math.random() - 0.5) * 0.5, 0.85, 0.96, 1, 0.16, 1.1, 2.8, 0, 0, 0.35)
      for (const d of this.dolls.values()) if (d.show && !d.dead && Math.random() < 0.12 && this.layout.roomAt(d.pos.x, d.pos.z) === L.room) d.headPos(v), F.emit(v.x + Math.sin(d.yaw) * 0.25, v.y - 0.08, v.z + Math.cos(d.yaw) * 0.25, Math.sin(d.yaw) * 0.5, 0.15, Math.cos(d.yaw) * 0.5, 1, 1, 1, 0.3, 0.14, 0.9, 0, 0, 0.35)
    }
  }
  // Hub: snow at the event stand in winter, dust in the lamp light, sparks over the crate and the packs, green wisps round the Landlord
  hubAir(dt) {
    if ((this.airT = (this.airT ?? 0) - dt) > 0) return
    this.airT = 0.14
    const p = player.position
    const F = this.fx
    const r = (n) => (Math.random() - 0.5) * n
    if (this.view.house.event?.id === 'winter' && Math.hypot(p.x + 6, p.z - 7.2) < 18) for (let i = 0; i < 2; i++) F.emit(-6 + r(3), 3.6 + Math.random(), 7.2 + r(3), r(0.3), -0.7, r(0.3), 1, 1, 1, 0.8, 0.045, 4.5, 0)
    F.emit(p.x + r(14), 0.8 + Math.random() * 4, p.z + r(14), r(0.12), 0.05, r(0.12), 1, 0.92, 0.75, 0.35, 0.03, 4, 0)
    for (const [x, y, z, c, w] of [[-12.8, 2, -10.2, [1, 0.8, 0.25], 1.7], [6, 1.6, 7.2, [1, 0.6, 1], 1.5]]) if (Math.hypot(p.x - x, p.z - z) < 16) F.emit(x + r(w), y + r(1.2), z + r(w), 0, 0.35, 0, ...c, 0.9, 0.05, 1.2, 0, 3)
    if (Math.hypot(p.x - 12.8, p.z + 10.2) < 16) F.emit(12.8 + r(1.4), 0.5, -10.2 + r(1.4), r(0.2), 0.8, r(0.2), 0.3, 1, 0.55, 0.3, 0.22, 1.5, 0.1, 0, 0.25)
  }
  waveFx(dt) {
    if (!this.waves?.length) return
    for (const s of this.waves) {
      s.t += dt
      const r = s.t * 9
      for (let i = 0; i < 5; i++) {
        const a = Math.random() * 6.28
        const c = s.k === 'sound' ? [1, 0.85, 0.3] : [1, 0.95, 0.85]
        this.fx.emit(s.x + Math.sin(a) * r, s.y + 0.1, s.z + Math.cos(a) * r, 0, 1.6, 0, ...c, 0.9, 0.22, 0.3, -2)
      }
      if (!s.ring) (s.ring = true), this.fx.ring(v.set(s.x, s.y, s.z), s.r, s.k === 'sound' ? '#ffe04a' : '#ffffff', s.r / 9, true)
    }
    this.waves = this.waves.filter((s) => s.t * 9 < s.r)
  }
  holeFx(dt) {
    const h = this.hole
    h.t -= dt
    for (let i = 0; i < 5; i++) {
      const a = this.time * 5 + (i * 6.28) / 5
      const r = 2.6 * ((this.time * 1.4 + i * 0.2) % 1)
      const c = i % 2 ? [0.7, 0.45, 1] : [1, 0.7, 0.35]
      this.fx.emit(h.x + Math.sin(a) * (2.8 - r), 1.4, h.z + Math.cos(a) * (2.8 - r), -Math.sin(a) * 2.2, 0, -Math.cos(a) * 2.2, ...c, 0.9, 0.24, 0.4, 0)
    }
    this.fx.showHole(h.x, 1.4, h.z, Math.min(1, (3.2 - h.t) * 3, h.t * 5), this.time)
    for (const t of this.things.list.values()) {
      if (!t.b || t.st === 'fixed' || t.d.cls === 'huge') continue
      const dx = h.x - t.p.x
      const dz = h.z - t.p.z
      const l = Math.hypot(dx, dz)
      if (l > 6 || Math.random() > 0.3) continue
      t.b.setLinvel({ x: (dx / (l || 1)) * 4, y: 1.6 - t.p.y * 0.4, z: (dz / (l || 1)) * 4 }, true)
      this.things.moving.add(t)
    }
  }
  // What E would do right now
  aim() {
    this.aimed = null
    if (this.peace) {
      // The hub: the ring we stand in
      const p = player.position
      const s = this.locked ? null : ringAt(p.x, p.z)
      if (s !== this.ring && s) audio.play('ring', { gain: 0.5, group: 'ui', vary: 0.03 })
      this.ring = s
      if (s) this.aimed = { ring: s }
      return this.hud.prompt(s ? { ring: true, text: s.open || (s.id === 'event' && this.view.house.event) ? `OPEN ${s.id === 'event' ? this.view.house.event.name.toUpperCase() : s.name}` : s.name } : null)
    }
    if (!this.combat.can() || this.fin) return this.hud.prompt(null)
    this.combat.look()
    const eye = EYE
    const dir = DIR
    // A dazed or fallen ragdoll in reach
    let best = null
    let bs = 0.6
    if (!this.me.holdE) for (const d of this.dolls.values()) {
      if (d.boss || !d.show || !['down', 'dazed', 'stun', 'getup'].includes(d.st)) continue
      d.center(v).sub(eye)
      const l = v.length()
      if (l > 2.9) continue
      const s = Math.acos(Math.max(-1, Math.min(1, v.dot(dir) / l)))
      if (s < bs) (bs = s), (best = d)
    }
    this.things.easy = inputState.device === 'touch'
    const t = this.me.holdE ? null : this.things.aim(eye, dir, 2.9)
    // Doors and machines: first when both hands are full, else after what lies in front of us
    const op = this.traps.aim(eye, dir)
    if (op && (this.me.holdE || (!op.door && this.traps.vessel()) || op.s < 0.1 || (!t && (!best || op.s < bs)))) {
      this.aimed = op
      return this.hud.prompt({ thing: op.thing, text: op.text })
    }
    if (t && !(best && bs < 0.16)) {
      this.aimed = { thing: t }
      return this.hud.prompt({ thing: t, text: `${this.me.hold ? 'SWAP FOR' : 'GRAB'} ${t.d.name.toUpperCase()}` })
    }
    if (best) {
      this.aimed = { doll: best }
      return this.hud.prompt({ doll: best, text: 'GRAB RAGDOLL' })
    }
    for (const s of this.layout.stands) {
      if (Math.hypot(s.x - eye.x, s.z - eye.z) > 2.4 || v.set(s.x, 1.3, s.z).sub(eye).normalize().dot(dir) < 0.8) continue
      this.aimed = { stand: s }
      return this.hud.prompt({ stand: s })
    }
    this.hud.prompt(null)
  }
  ambience(dt, fighting) {
    const p = player.position
    audio.setEar(this.camera.position.x, this.camera.position.y, this.camera.position.z, getYaw())
    this.heat = (this.heat ?? 0) + ((fighting ? 1 : 0) - (this.heat ?? 0)) * (1 - Math.exp(-dt * (fighting ? 1.6 : 0.35)))
    audio.setEnergy(Math.round(this.heat * 5) / 5)
    const calm = 1 - this.heat * 0.8
    const near = (x, z, r) => Math.max(0, 1 - Math.hypot(p.x - x, p.z - z) / r)
    if ((this.ambT = (this.ambT ?? 0) - dt) <= 0) {
      this.ambT = 0.25
      const alive = Math.min(1, this.dolls.size / 24)
      audio.loop('hall', this.peace ? 0.5 : 0)
      audio.loop('arcade', this.peace ? 0.4 * near(-15.5, 7, 9) : 0)
      if (this.peace) {
        for (const l of ['sizzle', 'drip', 'wind']) audio.loop(l, 0)
        audio.loop('chatter', Math.min(0.16, this.others.size * 0.02))
        audio.loop('hum', 0.3 * near(p.x, -12.5, 6))
      } else {
        const l = this.view.house.style?.loops?.(this.room, near, alive, calm) ?? {}
        for (const k of ['chatter', 'sizzle', 'hum', 'drip', 'wind']) audio.loop(k, l[k] ?? 0)
      }
    }
    const boss = this.boss && !this.boss.dead && this.bossOn
    if (!boss) this.bossOn = false
    audio.music(this.cheering ? 'victory' : boss ? (this.boss.boss === this.map?.bosses.at(-1)?.id ? 'final' : 'boss') : this.time < (this.jukeT ?? 0) ? this.jukeSong : 'diner')
  }
  // Fifteen times a second: where we are, and what came to rest
  report(dt) {
    this.sendT -= dt
    if (this.sendT > 0) return
    this.sendT = 1 / 15
    const p = player.position
    // In the hub somebody who stands still says so once a second.
    const still = this.peace && Math.hypot(player.velocity.x, player.velocity.z) < 0.05 && player.grounded && Math.abs(getYaw() - (this.sentYaw ?? 9)) < 0.01
    if (!still) (this.stillN = 0), (this.sentYaw = getYaw())
    if (this.me.st === 'play' && (!still || this.stillN++ % 15 === 0)) this.send('pose', { w: this.w, x: +p.x.toFixed(2), y: +p.y.toFixed(2), z: +p.z.toFixed(2), a: +(getYaw() + Math.PI).toFixed(3), p: +getPitch().toFixed(2), f: (player.sprinting ? 1 : 0) | (player.grounded ? 0 : 2) | (this.combat.block ? 4 : 0) | (this.combat.charge > 0 ? 8 : 0) })
    if (this.rests.length) this.send('rest', { l: this.rests.splice(0, 12) })
  }
  giftReady() {
    return this.profile?.gift.t >= GIFT_AFTER
  }
}
void Color, INJ, camZoom
