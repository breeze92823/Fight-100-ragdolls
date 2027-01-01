// An automatic player for the shared rules: walks, aims with a human delay, misses sometimes, grabs
// what is near, blocks part of the attacks, eats when hurt. Used by the balance runs, the tests and
// the server load test.
import { CLASS, MOVES, PLAYER } from '../src/shared/balance.js'
import { left } from '../src/shared/economy.js'
import { EFFECTS, OBJ } from '../src/shared/objects.js'
import { rng } from '../src/shared/rng.js'

// How good the player is: share of swings that land, attacks blocked, seconds lost between decisions.
export const SKILL = {
  slow: { land: 0.5, block: 0.25, think: 1.3, idle: 0.3, look: 0.2 },
  average: { land: 0.6, block: 0.4, think: 0.9, idle: 0.22, look: 0.13 },
  good: { land: 0.78, block: 0.65, think: 0.45, idle: 0.1, look: 0.05 },
}
export class Bot {
  // windows: throws everybody out of a window whenever that is possible (Tower)
  constructor(stage, id, skill = 'average', seed = 1, windows = false) {
    this.windows = windows
    this.S = stage
    this.id = id
    this.k = SKILL[skill]
    this.r = rng(seed)
    this.wait = 1
    this.next = 0
    this.tgt = 0
    this.log = { deaths: 0, idle: 0, walk: 0, fight: 0, kinds: new Set() }
    this.out = { x: 0, z: 0 }
    this.threat = null
    this.lastDone = 0
  }
  send(type, data) {
    this.S.message(this.id, type, data)
  }
  // What the player sees and hears.
  hear(type, d) {
    if (type === 'atk' && d.p === this.id) this.threat = { e: d.e, at: this.S.t + d.w, will: this.r() < this.k.block, on: false }
    if (type === 'fix') this.fix = d
    if (type === 'clear') this.done = d
  }
  tick(dt) {
    const S = this.S
    const p = S.players.get(this.id)
    if (!p) return
    if (p.st === 'out') {
      if (S.t - p.outT > PLAYER.outTime + 1.2) this.send('back', {}), this.log.deaths++, (this.wait = 1.5)
      return
    }
    // People look around, enjoy the mess, turn the wrong way.
    if (S.t > (this.lookT ?? 6)) (this.lookT = S.t + 8 + this.r() * 8), (this.wait += this.k.look * 12 * (0.5 + this.r()))
    if (this.wait > 0) return void ((this.wait -= dt), (this.log.idle += dt))
    // Block when the strike is close.
    const th = this.threat
    if (th) {
      if (!th.on && th.will && S.t > th.at - 0.22 - this.r() * 0.2) (th.on = true), this.send('block', { on: true })
      const e = S.enemies.get(th.e)
      if (S.t > th.at + 0.2 || !e) {
        if (th.on) this.send('block', { on: false })
        this.threat = null
      } else if (th.on) return this.pose(p, e.x, e.z, 0, dt)
    }
    if (p.holdE && this.pane) {
      const { d } = this.pane
      const [x, z] = d.axis === 'x' ? [d.x, d.z - d.s * 1.5] : [d.x - d.s * 1.5, d.z]
      const to = d.axis === 'x' ? [0, d.s] : [d.s, 0]
      if (S.t > this.goT || Math.hypot(x - p.x, z - p.z) < 0.7) {
        this.pane = null
        this.log.out = (this.log.out ?? 0) + 1
        this.pose(p, p.x + to[0], p.z + to[1], 0, dt)
        return this.send('throw', { vx: to[0] * 9, vy: 3, vz: to[1] * 9 }), void (this.wait = 0.5)
      }
      return this.pose(p, x, z, PLAYER.walk * PLAYER.hugeMul, dt)
    }
    // Carrying somebody to a machine
    if (p.holdE && this.goTo) {
      const M = this.goTo
      const x = M.m.x + Math.sin(M.m.a) * 1.2
      const z = M.m.z + Math.cos(M.m.a) * 1.2
      if (S.t > this.goT) return this.send('throw', { vx: Math.sin(p.a) * 8, vy: 3, vz: Math.cos(p.a) * 8 }), (this.goTo = null), void (this.wait = 0.5)
      if (Math.hypot(x - p.x, z - p.z) < 1.3) return this.send('operate', { id: M.id, do: 'use' }), (this.goTo = null), (this.log.traps = (this.log.traps ?? 0) + 1), void (this.wait = 0.6)
      return this.pose(p, x, z, PLAYER.walk * PLAYER.hugeMul, dt)
    }
    // The lift is open: in, and wait
    if (S.lift?.open) {
      const r = S.L.rooms.find((q) => q.id === 'lift')
      const x = (r.x0 + r.x1) / 2
      const z = (r.z0 + r.z1) / 2
      if (Math.hypot(x - p.x, z - p.z) < 0.9) return void (this.wait = 0.3)
      return this.pose(p, x, z, PLAYER.sprint, dt)
    }
    // Hungry?
    if (p.hp < 85) {
      let f = null
      let bd = 22
      for (const q of S.food) if (!(q.back > S.t)) {
        const d = Math.hypot(q.x - p.x, q.z - p.z)
        if (d < bd) (bd = d), (f = q)
      }
      if (f) {
        if (bd < 1.6) return this.send('food', { i: f.i }), void (this.wait = 0.4)
        return this.pose(p, f.x, f.z, PLAYER.sprint * 0.9, dt)
      }
    }
    if (p.power >= 100 && [...S.enemies.values()].filter((e) => e.st !== 'ko' && Math.hypot(e.x - p.x, e.z - p.z) < 3.8).length >= 2) return this.send('power', {}), void (this.wait = 0.7)
    // Who next? The boss once he is there, then those who fight, then anybody.
    let e = S.enemies.get(this.tgt)
    if (!e || e.st === 'ko' || e.immune || S.t > this.next) {
      this.next = S.t + 4
      let best = 1e9
      const was = this.tgt
      e = null
      for (const q of S.enemies.values()) {
        if (q.st === 'ko' || q.immune) continue
        let s = Math.hypot(q.x - p.x, q.z - p.z) * (S.nav.ray(p.x, p.z, q.x, q.z) > 0.98 ? 1 : 1.9)
        if (q.tgt === this.id && q.anger) s -= 5
        if (q.boss) s -= p.prof.run.boss === q.bossN && left(p.prof) <= S.M.bosses[q.bossN].at ? 40 : -60
        if (q.id === was) s -= 2
        if (s < best) (best = s), (e = q)
      }
      this.tgt = e?.id ?? 0
      if (was !== this.tgt) return void (this.wait = this.k.think * (0.4 + this.r()))
    }
    if (!e) return void (this.wait = 0.5)
    const d = Math.hypot(e.x - p.x, e.z - p.z)
    const o = p.own ? OBJ[p.prof.weapon] : OBJ[S.objs.get(p.hold)?.t]
    // Pick something up on the way.
    if (!o && S.t > (this.grabT ?? 0)) {
      this.grabT = S.t + 1.2
      if (p.ownBack <= S.t && this.r() < 0.25) return this.send('own', {}), void (this.wait = 0.4)
      let q = null
      let bd = Math.min(4.5, d + 1)
      for (const x of S.objs.values()) if ((x.st === 'placed' || x.st === 'loose') && OBJ[x.t].cls !== 'huge') {
        const l = Math.hypot(x.x - p.x, x.z - p.z)
        if (l < bd && this.r() < 0.5) (bd = l), (q = x)
      }
      if (q && this.r() < 0.75) (this.want = q.id), (this.wantT = S.t + 2.5)
    }
    const w = !o && S.objs.get(this.want)
    if (w && S.t < this.wantT && (w.st === 'placed' || w.st === 'loose')) {
      if (Math.hypot(w.x - p.x, w.z - p.z) < 1.9) return this.send('grab', { o: w.id }), (this.want = 0), void (this.wait = 0.35)
      return this.pose(p, w.x, w.z, PLAYER.walk, dt)
    }
    // Throw light things from a distance, sometimes others.
    if (o && !p.own && d > 3 && d < 9 && S.t > (this.throwT ?? 0) && S.nav.ray(p.x, p.z, e.x, e.z) > 0.98) {
      this.throwT = S.t + 1.5
      if (this.r() < (o.cls === 'light' ? 0.8 : 0.25)) {
        const v = CLASS[o.cls].throwSpeed
        const id = p.hold
        this.pose(p, e.x, e.z, 0, dt)
        this.send('throw', { x: p.x, y: 1.5, z: p.z, vx: ((e.x - p.x) / d) * v, vy: 1, vz: ((e.z - p.z) / d) * v })
        const eid = e.id
        const hit = this.r() < this.k.land * 0.85
        S.later(d / v, () => {
          const q = S.enemies.get(eid)
          if (hit && q && q.st !== 'ko') this.send('hit', { k: 't', o: id, e: eid, part: this.part(), dx: q.x - p.x, dz: q.z - p.z, spd: v })
          if (S.objs.has(id)) this.send('smash', { o: id, x: e.x, y: 0.2, z: e.z }), this.send('rest', { l: [[id, e.x + 0.6, 0.1, e.z, 0]] })
        })
        this.log.kinds.add(o.id)
        return void (this.wait = 0.55)
      }
    }
    const reach = o ? CLASS[o.cls].reach : 1.95
    if (d > reach - 0.35) return this.pose(p, e.x, e.z, d > 5 ? PLAYER.sprint : PLAYER.walk, dt)
    if (this.windows && !p.holdE && !e.boss && e.sp !== 'big' && (e.st === 'dazed' || e.st === 'down')) {
      const P = S.panes.list.filter((q) => q.d.out && q.s !== 3).sort((a, b) => Math.hypot(a.d.x - p.x, a.d.z - p.z) - Math.hypot(b.d.x - p.x, b.d.z - p.z))[0]
      if (P && Math.hypot(P.d.x - p.x, P.d.z - p.z) < 13) {
        this.send('grabE', { e: e.id })
        if (p.holdE) return (this.pane = P), (this.goT = S.t + 6), void (this.wait = 0.2)
      }
    }
    // Sometimes a fallen one goes into a machine close by.
    if (!p.holdE && !e.boss && e.sp !== 'big' && (e.st === 'dazed' || e.st === 'down') && S.t > (this.trapT ?? 0)) {
      this.trapT = S.t + 5
      const M = [...S.traps.mach.values()].find((m) => m.m.in && m.m.k !== 'panic' && m.cd <= S.t && !m.e && Math.hypot(m.m.x - p.x, m.m.z - p.z) < 9)
      if (M && this.r() < 0.5) {
        this.send('grabE', { e: e.id })
        if (p.holdE) return (this.goTo = M), (this.goT = S.t + 7), void (this.wait = 0.3)
      }
    }
    // Most players step back or turn to the next one while somebody lies on the floor.
    if ((e.st === 'down' || e.st === 'getup') && this.r() < 0.08) return void ((this.next = 0), (this.swingT = S.t + 0.6))
    this.pose(p, e.x, e.z, 0, dt)
    this.log.fight += dt
    if (S.t < (this.swingT ?? 0)) return
    if (e.guard && this.r() < 0.5) return void (this.swingT = S.t + 0.3)
    if (this.r() < this.k.idle) return void (this.swingT = S.t + this.k.think)
    const land = this.r() < this.k.land
    if (o) {
      const c = CLASS[o.cls]
      const hard = this.r() < (e.guard ? 0.7 : 0.3)
      this.swingT = S.t + c.time * (hard ? 1.5 : 1.08) + 0.05
      this.log.kinds.add(o.id)
      if (land) {
        this.send('hit', { k: 'w', e: e.id, part: this.part(), hard, dx: e.x - p.x, dz: e.z - p.z })
        let n = 1
        for (const q of S.enemies.values()) {
          if (n >= c.max || q === e || q.st === 'ko' || q.immune) continue
          const l = Math.hypot(q.x - p.x, q.z - p.z)
          if (l < c.reach && Math.cos(Math.atan2(q.x - p.x, q.z - p.z) - p.a) > 0.75) n++, this.send('hit', { k: 'w', e: q.id, part: 'body', hard, dx: q.x - p.x, dz: q.z - p.z })
        }
      }
      if (EFFECTS[o.fx]?.aoe && o.fx !== 'quake') this.want = 0
    } else {
      this.cn = ((this.cn ?? 0) + 1) % 4
      const mv = this.r() < (e.guard ? 0.7 : 0.15) ? 'hard' : this.cn === 3 ? 'upper' : 'jab'
      this.swingT = S.t + MOVES[mv].time * 1.12 + (mv === 'hard' ? 0.4 : 0.03)
      if (land) this.send('hit', { k: 'f', mv, e: e.id, part: this.part(), dx: e.x - p.x, dz: e.z - p.z })
    }
  }
  part() {
    const r = this.r()
    return r < 0.45 ? 'head' : r < 0.78 ? 'body' : r < 0.85 ? 'armL' : r < 0.92 ? 'armR' : r < 0.96 ? 'legL' : 'legR'
  }
  pose(p, x, z, speed, dt) {
    if (this.fix) this.fix = null
    const d = Math.hypot(x - p.x, z - p.z) || 1
    let dx = (x - p.x) / d
    let dz = (z - p.z) / d
    const a = Math.atan2(dx, dz)
    if (speed && (d > 1.4 || speed > 0)) {
      const nav = this.S.nav
      if (nav.ray(p.x, p.z, x, z) < 0.98) {
        if (nav.at(x, z) !== this.goalC || !this.field) (this.goalC = nav.at(x, z)), (this.field = nav.flow(nav.nearest(x, z), this.field))
        if (nav.dir(this.field, p.x, p.z, this.out) >= 65535) {
          // A shut door: open the nearest one. The field is worked out again afterwards.
          this.goalC = -1
          const D = this.S.traps.doors.filter((q) => q.s === 1 || q.s === 2).sort((a, b) => Math.hypot(a.d.x - p.x, a.d.z - p.z) - Math.hypot(b.d.x - p.x, b.d.z - p.z))[0]
          if (D) {
            const l = Math.hypot(D.d.x - p.x, D.d.z - p.z)
            if (l < 2.2) return this.send('operate', { id: D.d.id, do: 'use' }), void (this.wait = 0.5)
            this.out.x = (D.d.x - p.x) / l
            this.out.z = (D.d.z - p.z) / l
          }
        }
        dx = this.out.x
        dz = this.out.z
      }
      this.log.walk += dt
      const s = Math.min(speed * dt, d)
      this.send('pose', { x: p.x + dx * s, y: this.S.L.floorY(p.x, p.z), z: p.z + dz * s, a, p: 0, f: speed > 5 ? 1 : 0 })
    } else this.send('pose', { x: p.x, y: p.y, z: p.z, a, p: 0, f: 0 })
  }
}
