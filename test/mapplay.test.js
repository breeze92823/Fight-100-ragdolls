// Plays with everything on every map: each object, machine, boss move and event, all broken at once.
import test from 'node:test'
import assert from 'node:assert/strict'
import { TICK } from '../src/shared/balance.js'
import { MOVE } from '../src/shared/bosses.js'
import { newProfile } from '../src/shared/economy.js'
import { MAP_DATA } from '../src/shared/maps/index.js'
import { EFFECTS, OBJ, SET_MAP, SETS, setItems } from '../src/shared/objects.js'
import { Stage } from '../src/shared/stage.js'
import { COMBOS } from '../src/shared/trapdata.js'
import { SPEECH } from '../src/shared/speech.js'

export function play(map, { floor = 0, seed = 3, alive = 0 } = {}) {
  const log = []
  const S = new Stage(MAP_DATA[map], { send: (id, t, d) => log.push([t, d]) }, { seed, now: () => 1.7e12, maxAlive: alive, floor })
  const p = S.join('a', { profile: newProfile(1.7e12) })
  S.eventT = 1e9
  const run = (sec) => { for (let t = 0; t < sec; t += TICK) S.tick(TICK) }
  const at = (x, z, a = 0) => Object.assign(p, { x, z, a, budget: 20, safe: 1e9, room: S.L.roomAt(x, z), st: 'play', hp: 200 })
  const doll = (x, z, more = {}) => { const e = S.makeEnemy({ role: 'guest', x, z }); S.toughen(e, p); Object.assign(e, { st: 'dummy', until: 1e9, hp: 900, hpMax: 900, mood: 1, ...more }); return e }
  const grab = (e) => (Object.assign(e, { st: 'dazed', until: S.t + 9, x: p.x, z: p.z }), S.message('a', 'grabE', { e: e.id }), assert.equal(p.holdE, e.id))
  const got = (t, f = () => true) => log.filter(([k, d]) => k === t && f(d))
  const combo = (id) => got('combo', (d) => d.id === id).length
  return { S, p, run, at, doll, grab, got, combo, log }
}
const others = Object.keys(MAP_DATA).filter((m) => m !== 'restaurant')
const floorsOf = (m) => MAP_DATA[m].floors.map((_, i) => i)

for (const map of others) for (const floor of floorsOf(map)) test(`${map} ${floor}: everything broken at once stays under the limits, and it all comes back`, () => {
  const { S, p, run, at } = play(map, { floor })
  at(S.L.spawn.x, S.L.spawn.z)
  const home = [...S.objs.values()].filter((o) => o.home)
  for (const o of home) {
    if (o.st === 'fixed') S.comeLoose(o, p, 1, 0)
    if (o.st !== 'gone') S.breakObj(o, p, o.x, 0.5, o.z)
  }
  run(2)
  const here = [...S.objs.values()].filter((o) => o.st !== 'gone')
  assert.ok(here.length < 700, `${here.length} objects`)
  // Far outside, so that nobody looks.
  Object.assign(p, { x: 900, z: 900, away: true })
  run(240)
  for (const o of home) assert.ok(o.st === 'placed' || o.st === 'fixed', `${o.t} is ${o.st}`)
  assert.ok([...S.objs.values()].every((o) => o.home), 'pieces are left over')
})
test('every object of a new map hits, flies, breaks, and its pieces exist', () => {
  for (const map of others) {
    const kinds = new Set(MAP_DATA[map].floors.flatMap((L) => L.places.map((q) => q.t)))
    for (const t of kinds) {
      const { S, p, run, at, doll } = play(map)
      const { x, z } = S.L.spawn
      at(x, z, 0)
      const d = OBJ[t]
      const o = S.spawnObj(t, x, 0.5, z)
      S.message('a', 'grab', { o: o.id })
      assert.equal(p.hold, o.id, `${t} cannot be picked up`)
      const e = doll(x, z + 1.4)
      p.next = 0
      S.message('a', 'hit', { k: 'w', e: e.id, part: 'body', hard: true, dx: 0, dz: 1 })
      assert.ok(e.hp < 900, `${t} does nothing in the hand`)
      if (p.hold) {
        const q = doll(x, z + 1.5)
        S.message('a', 'throw', { x, y: 1.4, z, vx: 0, vy: 1, vz: 9 })
        run(0.3)
        S.message('a', 'hit', { k: 't', o: o.id, e: q.id, part: 'body', dx: 0, dz: 1, spd: 9 })
        assert.ok(q.hp < 900, `${t} does nothing when thrown`)
      }
      if (S.objs.has(o.id)) S.breakObj(o, p, x, 0.5, z)
      run(1.5)
      for (const [k] of [...(d.to ?? []), ...(d.spill ?? [])]) assert.ok(OBJ[k], k)
      assert.ok(!d.map || !d.fx || EFFECTS[d.fx] || d.fx === 'twang' || d.fx === 'keys', `${t}: ${d.fx}`)
    }
  }
})
test('a set of a new map has at least seven things, all to be found on its map', () => {
  for (const s in SETS) if (SET_MAP[s] && MAP_DATA[SET_MAP[s]]) {
    const on = new Set(MAP_DATA[SET_MAP[s]].floors.flatMap((L) => L.places.map((q) => q.t)))
    assert.ok(setItems(s).length >= 7, `${s}: ${setItems(s).length}`)
    for (const id of setItems(s)) assert.ok(on.has(id), `${id} is not on ${SET_MAP[s]}`)
  }
})
for (const map of others) test(`${map}: every boss does every move, says its lines and can be beaten`, () => {
  const M = MAP_DATA[map]
  M.bosses.forEach((b, i) => {
    assert.ok(SPEECH.boss[b.id]?.length >= 3, `${b.id} says nothing`)
    for (const mv of b.moves) {
      const { S, p, run, at, got } = play(map, { floor: b.floor ?? 0 })
      S.setCount(b.at - (10 - i), i)
      const e = S.brain.spawnBoss(i)
      at(b.x + 2.6, b.z + 0.1)
      if (S.nav.ray(b.x, b.z, p.x, p.z) < 1) at(b.x - 2.6, b.z)
      p.safe = 0
      Object.assign(e, { met: true, phase: 2, tgt: 'a' })
      MOVE[mv].fire(S, e, p, S.brain)
      p.hp = 1e6
      run(4)
      assert.ok(Number.isFinite(e.x + e.z + p.hp), `${b.id} ${mv}`)
      assert.ok(p.hp < 1e6 || got('spawn').length > 1 || got('obj').length || got('drop').length || got('wave').length || got('locked').length || got('crash').length || mv === 'decoys' || got('eswing').length, `${b.id}: ${mv} does nothing`)
      for (let k = 0; k < 9 && e.st !== 'ko'; k++) S.strike(p, e, { k: 'x', part: 'body', dmg: 1e7, force: 1, dx: 1, dz: 0 })
      assert.equal(e.st, 'ko', b.id)
    }
  })
})
for (const map of others) for (const floor of floorsOf(map)) test(`${map} ${floor}: every event runs its time without an error`, () => {
  for (const ev of MAP_DATA[map].events) {
    if (ev.floor !== undefined && ev.floor !== floor) continue
    const { S, run, at, got } = play(map, { alive: 20, floor })
    at(S.L.spawn.x, S.L.spawn.z)
    S.brain.startEvent(ev)
    run(ev.time + 2)
    assert.equal(S.event, null, ev.id)
    assert.equal(got('event', (d) => d.id === ev.id).length, 2, ev.id)
  }
})
for (const map of others) for (const floor of floorsOf(map)) test(`${map} ${floor}: every machine works and is ready again`, () => {
  const L = MAP_DATA[map].floors[floor]
  for (const m of L.machines) {
    const { S, p, run, at, doll, grab, got } = play(map, { floor })
    const M = S.traps.mach.get(m.id)
    M.cd = 0
    at(m.x + Math.sin(m.a) * 1.1, m.z + Math.cos(m.a) * 1.1)
    if (m.hp) {
      for (let i = 0; i < 12 && M.stage < 3; i++) (p.budget = 20), S.message('a', 'operate', { id: m.id, do: 'bash', dmg: 45, hard: true }), run(0.3)
      assert.equal(M.stage, 3, m.id)
      continue
    }
    if (m.k === 'dial' || m.k === 'sink') continue
    const e = doll(p.x, p.z)
    if (m.in || m.k === 'copier' || m.k === 'belt') grab(e)
    else Object.assign(e, m.area ? { x: (m.area[0] + m.area[2]) / 2, z: (m.area[1] + m.area[3]) / 2 } : m.at ? { x: m.at[0] - 4, z: m.at[1] } : { x: p.x + Math.sin(m.a) * 0.6 })
    S.message('a', 'operate', { id: m.id, do: 'use' })
    run(14)
    assert.ok(got('mach', (d) => d.id === m.id).length, `${m.id} says nothing`)
    assert.ok(m.k === 'fuse' || got('hit', (d) => d.e === e.id).length, `${m.id} does nothing`)
    assert.ok(e.st !== 'trap', `${m.id} never lets go`)
  }
})
for (const map of others) for (const floor of floorsOf(map)) test(`${map} ${floor}: behind shut doors ragdolls break out`, () => {
  const { S, run, at, got } = play(map, { alive: 16, floor })
  at(S.L.spawn.x, S.L.spawn.z)
  if (!S.traps.doors.length) return
  for (const e of S.enemies.values()) if (!e.immune) S.brain.rise(e), S.brain.anger(e, S.players.get('a')), Object.assign(e, { anger: 1, calmT: 1e9, st: 'chase', tgt: 'a' })
  for (const D of S.traps.doors) if (D.s === 0) S.traps.shut(D, null)
  run(45)
  assert.ok(got('door', (d) => d.k === 'burst').length > 0)
})
test('the lock-in rooms: shut, turned on, and all inside get it', () => {
  for (const map of others) for (const floor of floorsOf(map)) {
    const { S, run, at, doll, got } = play(map, { floor })
    if (!S.L.lock) continue
    const r = S.L.rooms.find((q) => q.id === S.L.lock.room)
    const list = [-1, 0, 1].map((k) => doll((r.x0 + r.x1) / 2 + k * 1.4, (r.z0 + r.z1) / 2 + 0.4))
    const D = S.L.machines.find((m) => m.k === 'dial')
    at(D.x + Math.sin(D.a), D.z + Math.cos(D.a))
    S.message('a', 'operate', { id: D.id, do: 'use' })
    assert.equal(S.traps.fz.on, false, 'works with open doors')
    for (const q of S.traps.doors) if (q.d.cold) S.traps.shut(q, null)
    run(0.5)
    S.message('a', 'operate', { id: D.id, do: 'use' })
    assert.equal(S.traps.fz.on, true)
    run(22)
    assert.ok(list.every((e) => e.hp < 900), `${map} ${floor}`)
    assert.ok(S.L.lock.kind === 'cold' || got('full').length >= 3)
  }
})
test('School: each of its combos can be made for real', () => {
  const need = Object.keys(COMBOS).filter((id) => COMBOS[id].map === 'school')
  const done = []
  {
    const { S, p, at, doll, grab, combo, run } = play('school')
    at(14, 5.4, Math.PI), grab(doll(14, 5.4)), S.message('a', 'throw', { vx: 0, vy: 4, vz: -9 })
    if (combo('slamdunk')) done.push('slamdunk')
    p.thrown.set(77, { t: S.t, x: 14, z: 4, v: 9, ty: 'basketball', hit: new Set() })
    S.traps.comboT = {}, run(0.1), S.message('a', 'dunk', { o: 77 }), S.message('a', 'dunk', { o: 77 })
    assert.equal(combo('slamdunk'), 2)
  }
  {
    const { S, p, at, combo } = play('school')
    at(-20, -13.5)
    for (const t of ['flaskgreen', 'flaskgreen', 'flaskpurple']) S.breakObj(S.spawnObj(t, -20, 0.5, -13.4), p, -20, 0.5, -13.4)
    if (combo('chemistry') === 1) done.push('chemistry')
  }
  {
    const { S, at, doll, grab, combo, run } = play('school')
    for (const id of ['lock0', 'lock1']) {
      const m = S.traps.mach.get(id).m
      at(m.x, m.z + 1), grab(doll(m.x, m.z + 1)), S.message('a', 'operate', { id, do: 'use' }), run(0.5)
    }
    if (combo('detention')) done.push('detention')
  }
  {
    const { S, p, at, doll, combo } = play('school')
    at(-8, 10)
    const e = doll(-8, 11, { gold: 1e9 })
    S.strike(p, e, { k: 'w', o: 'jelly', part: 'head', dx: 0, dz: 1 })
    if (combo('schooldinner')) done.push('schooldinner')
  }
  {
    const { S, p, at, combo, run } = play('school')
    at(2, -12)
    S.comeLoose([...S.objs.values()].find((o) => o.t === 'bookcase' && o.x < 4), p, 1, 0), run(3)
    if (combo('dominoday')) done.push('dominoday')
  }
  assert.deepEqual(done.sort(), need.sort())
})
