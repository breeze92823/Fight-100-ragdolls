// The hub and the venue: who is where, what stays with a player, and a floor plan people can walk.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ROOM } from '../src/shared/balance.js'
import { newProfile, newRun, readProfile, runOf, unlocked } from '../src/shared/economy.js'
import { bayAt, HUB, HUB_BAYS, HUB_PROPS, HUB_STANDS, hubSpawn, ringAt } from '../src/shared/hubLayout.js'
import { readSnapshot } from '../src/shared/stage.js'
import { Venue } from '../src/shared/venue.js'

function open() {
  const box = new Map()
  const V = new Venue({ send: (id, t, d) => (box.get(id) ?? box.set(id, []).get(id)).push([t, d]), save: () => {} }, { seed: 3 })
  const got = (id, t) => (box.get(id) ?? []).filter((m) => m[0] === t).map((m) => m[1])
  const enter = (id, profile = newProfile(1)) => V.join(id, { name: id, profile })
  const run = (s) => {
    for (let t = 0; t < s; t += 1 / 30) V.tick(1 / 30)
  }
  return { V, got, enter, run }
}

const solo = (V, id, level = 0) => V.message(id, 'start', { map: 'restaurant', level, size: 1 })
const states = (V) => V.bays.map((b) => b.st + b.who.length)
// Walks onto the pad of a door
const step = (V, id, bay) => Object.assign(V.hub.players.get(id), { x: HUB_BAYS[bay].x, z: HUB_BAYS[bay].z })
const clear = (prof, level) => (prof.cleared['restaurant:' + level] = 1)

test('a leader opens a door, others walk in, the fight starts by itself and the door is free again', () => {
  const { V, got, enter, run } = open()
  for (const id of ['a', 'b', 'c']) enter(id)
  assert.deepEqual(got('a', 'world').map((w) => w.place), ['hub'])
  assert.equal(got('b', 'world')[0].players.length, 1)
  V.message('a', 'bay', {}) // PLAY: the first free door
  assert.deepEqual(states(V), ['setup1', 'free0', 'free0', 'free0'])
  step(V, 'b', 0)
  V.message('b', 'bay', { bay: 0 })
  assert.equal(got('b', 'no')[0].why, 'setup')
  V.message('a', 'start', { map: 'restaurant', level: 0, size: 3 })
  assert.ok(V.onPad('a', V.bays[0])) // the leader stands where the others can see it
  V.message('c', 'bay', { bay: 0 })
  assert.equal(got('c', 'no')[0].why, 'far') // nobody joins from the other end of the hall
  V.message('b', 'bay', { bay: 0 })
  assert.deepEqual(V.bays[0].who, ['a', 'b'])
  run(ROOM.wait - 1)
  assert.equal(V.fights.size, 0)
  run(2)
  assert.deepEqual(got('b', 'world').map((w) => w.place), ['hub', 'restaurant'])
  assert.equal(got('b', 'world')[1].players[0].id, 'a')
  assert.equal(got('a', 'doors').length, 1)
  assert.deepEqual(states(V), ['free0', 'free0', 'free0', 'free0'])
  assert.deepEqual(V.board().f.map((q) => [q.n, q.max]), [[2, 3]])
  run(1)
  assert.ok(readSnapshot(got('a', 's').at(-1)).e.length > 5)
  // Somebody joins the running fight, everybody comes home, the fight is gone.
  V.message('c', 'go', { fight: V.board().f[0].id })
  assert.equal(V.inFight('c'), true)
  assert.deepEqual(V.board().f, []) // full: not listed any more
  for (const id of ['a', 'b', 'c']) V.message(id, 'home')
  assert.equal(V.fights.size, 0)
  assert.deepEqual(got('a', 'world').map((w) => w.place), ['hub', 'restaurant', 'hub'])
})

test('a full door starts at once, the leader can start early, and nobody else can', () => {
  const { V, got, enter, run } = open()
  for (let i = 0; i < 8; i++) enter('p' + i)
  V.message('p0', 'bay', { bay: 2 })
  V.message('p0', 'start', { map: 'restaurant', level: 0, size: 6 })
  for (let i = 1; i < 7; i++) step(V, 'p' + i, 2), V.message('p' + i, 'bay', { bay: 2 })
  assert.equal(got('p6', 'no')[0].why, 'full') // the seventh
  run(1)
  assert.equal(V.fights.size, 1)
  assert.equal([...V.fights][0].players.size, ROOM.fight)
  V.message('p7', 'start', { map: 'restaurant', level: 0, size: 2 })
  step(V, 'p6', 0)
  V.message('p6', 'bay', { bay: 0 })
  assert.equal(V.fights.size, 1)
  V.message('p6', 'now')
  assert.equal(V.bays[0].st, 'doors') // two of two: already closing
  run(1)
  assert.equal(V.fights.size, 2)
  V.message('p7', 'home')
  V.message('p7', 'start', { map: 'restaurant', level: 0, size: 4 })
  V.message('p7', 'now')
  run(1)
  assert.equal(V.inFight('p7'), true)
})

test('a door never stays taken: slow leaders, leavers, lost connections, and the next one leads', () => {
  const { V, got, enter, run } = open()
  for (const id of ['a', 'b', 'c']) enter(id)
  V.message('a', 'bay', { bay: 1 })
  run(ROOM.setup + 1)
  assert.equal(got('a', 'bayoff')[0].why, 'slow')
  assert.deepEqual(states(V), ['free0', 'free0', 'free0', 'free0'])
  V.message('a', 'start', { map: 'restaurant', level: 0, size: 4 })
  for (const id of ['b', 'c']) step(V, id, 0), V.message(id, 'bay', { bay: 0 })
  V.setAway('a', true) // the line drops
  assert.deepEqual(V.bays[0].who, ['b', 'c'])
  V.message('c', 'now')
  assert.equal(V.bays[0].st, 'open') // c does not lead
  Object.assign(V.hub.players.get('c'), { x: 0, z: 5 }) // walks away
  run(0.2)
  assert.deepEqual(V.bays[0].who, ['b'])
  V.message('b', 'now')
  assert.equal(V.bays[0].st, 'doors')
  V.leave('b')
  run(1)
  assert.equal(V.fights.size, 0)
  assert.deepEqual(states(V), ['free0', 'free0', 'free0', 'free0'])
})

test('two players step on the same pad at once: one leads, the other is told', () => {
  const { V, got, enter } = open()
  enter('a')
  enter('b')
  for (const id of ['a', 'b']) step(V, id, 3), V.message(id, 'bay', { bay: 3 })
  assert.deepEqual(V.bays[3].who, ['a'])
  assert.equal(got('b', 'no')[0].why, 'setup')
  // All four doors taken: still possible to fight alone
  for (let i = 0; i < 3; i++) enter('q' + i), V.message('q' + i, 'bay', {})
  V.message('b', 'bay', {})
  assert.equal(got('b', 'no').at(-1).why, 'bays')
  solo(V, 'b')
  assert.equal(V.inFight('b'), true)
})

test('only real maps, levels and sizes start, and a level must be unlocked by everybody', () => {
  const { V, got, enter } = open()
  const a = enter('a')
  enter('b')
  for (const m of [{ map: 'school', level: 0, size: 1 }, { map: 'x', level: 0, size: 1 }, { map: 'restaurant', level: 0, size: 5 }, { map: 'restaurant', level: 0, size: 16 }, { map: 'restaurant', level: 0.5, size: 1 }, { map: 'restaurant', level: 1, size: 1 }, { map: 'restaurant', level: 9, size: 1 }, { map: 'restaurant', level: -1, size: 1 }, {}, null]) V.message('a', 'start', m), V.tick(0.2)
  assert.equal(V.fights.size, 0)
  clear(a.prof, 0)
  V.message('a', 'start', { map: 'restaurant', level: 1, size: 2 })
  step(V, 'b', 0)
  V.message('b', 'bay', { bay: 0 })
  assert.equal(got('b', 'no').at(-1).why, 'locked')
  V.message('a', 'now')
  for (let i = 0; i < 20; i++) V.tick(0.1)
  V.message('b', 'go', { fight: V.board().f[0].id })
  assert.equal(got('b', 'no').at(-1).why, 'locked')
  V.message('b', 'go', { fight: 999 })
  assert.equal(got('b', 'no').at(-1).why, 'gone')
})

test('every map and level keeps its own run', () => {
  const { V, enter } = open()
  const { prof } = enter('a')
  clear(prof, 0), clear(prof, 1), clear(prof, 2)
  solo(V, 'a')
  prof.run.normals = 55
  V.message('a', 'home')
  solo(V, 'a', 3)
  assert.deepEqual([prof.run.night, prof.run.normals], [3, 90])
  prof.run.normals = 80
  V.message('a', 'home')
  const back = readProfile(JSON.parse(JSON.stringify(prof))) // through the database
  assert.deepEqual([back.run.night, back.run.normals, back.runs['restaurant:0'].normals], [3, 80, 55])
  solo(V, 'a', 0)
  assert.deepEqual([prof.run.night, prof.run.normals], [0, 55])
  assert.equal(runOf(prof, 'restaurant', 3).normals, 80)
  assert.equal(runOf(prof, 'restaurant', 1), null)
})

test('an old save keeps its run, and what was cleared stays unlocked', () => {
  const old = { ...newProfile(1), run: { ...newRun(1), normals: 40, boss: 3 }, stats: { ...newProfile(1).stats, clears: 3, nightClears: 1 } }
  for (const k of ['runs', 'cleared']) delete old[k]
  delete old.run.map
  const p = readProfile(old)
  assert.deepEqual([p.run.map, p.run.night, p.run.normals, p.run.boss], ['restaurant', 1, 40, 3])
  assert.deepEqual(p.cleared, { 'restaurant:0': 2, 'restaurant:1': 1 })
  assert.deepEqual([0, 1, 2, 3].map((l) => unlocked(p, 'restaurant', l)), [true, true, true, false])
  const wild = readProfile({ run: { night: 99, map: '__proto__' }, runs: { 'restaurant:0': 5, 'restaurant:2': { night: 1, normals: 3 }, evil: {} }, cleared: { 'restaurant:0': 'x', evil: 4 } })
  assert.deepEqual([wild.run.night, wild.run.map, wild.runs, wild.cleared], [3, 'restaurant', {}, {}])
})

test('Cash, count, a broken weapon and cooldowns stay with the player', () => {
  const { V, enter, run } = open()
  const prof = newProfile(1)
  const seat = enter('a', prof)
  prof.cash = 5000
  V.message('a', 'act', { do: 'weapon', id: 'hammer' })
  assert.equal(prof.cash, 5000) // too expensive
  V.message('a', 'act', { do: 'power', id: 'nuke' })
  assert.deepEqual([prof.cash, prof.powers.nuke], [3500, 1])
  solo(V, 'a')
  const p = V.player('a')
  p.prof.run.normals = 62
  p.ownBack = seat.place.t + 40
  p.ownDur = 0
  V.message('a', 'use', { id: 'nuke' })
  assert.equal(prof.powers.nuke, 0)
  V.message('a', 'home')
  assert.equal(V.player('a').prof, prof)
  solo(V, 'a')
  const q = V.player('a')
  assert.equal(q.prof.run.normals, 62)
  assert.ok(q.ownBack - seat.place.t > 38 && q.cd.nuke - seat.place.t > 100)
  run(1)
})

test('nobody leaves while knocked out; a cleared level opens the next one and starts again', () => {
  const { V, got, enter } = open()
  const seat = enter('a')
  solo(V, 'a')
  const p = V.player('a')
  p.st = 'out'
  V.message('a', 'home')
  assert.equal(got('a', 'no')[0].why, 'out')
  p.st = 'play'
  Object.assign(p.prof.run, { normals: 0, boss: 10, cash: 500 })
  assert.equal(unlocked(seat.prof, 'restaurant', 1), false)
  seat.place.fullClear(p)
  assert.equal(unlocked(seat.prof, 'restaurant', 1), true)
  V.message('a', 'run', { level: 2 }) // not unlocked yet: the same level again
  assert.deepEqual([seat.prof.run.night, seat.prof.run.normals], [0, 90])
  Object.assign(p.prof.run, { normals: 0, boss: 10 })
  seat.place.fullClear(p)
  V.message('a', 'run', { level: 1 })
  assert.deepEqual([seat.prof.run.night, seat.prof.run.normals, seat.place.lv], [1, 90, 1])
  assert.ok(V.doubleRun('a') > 0)
  V.message('a', 'home')
  assert.equal(V.doubleRun('a'), 0) // once per run, also in the hub
})

test('the hub sends only players who moved, and ignores positions meant for another place', () => {
  const { V, got, enter, run } = open()
  enter('a')
  enter('b')
  run(1)
  assert.equal(got('b', 's').length, 0)
  const p = V.player('a')
  V.message('a', 'pose', { x: p.x + 0.3, y: 0, z: p.z, a: 1, w: 1 })
  run(0.3)
  assert.equal(got('b', 's').length, 1)
  assert.equal(got('a', 's').length, 0)
  assert.equal(readSnapshot(got('b', 's')[0]).p[0].n, 1)
  const x = p.x
  V.message('a', 'pose', { x: 5, y: 0, z: 5, a: 1, w: 7 })
  assert.equal(p.x, x)
})

test('an emptied fight waits for a player who signs in', () => {
  const { V, enter } = open()
  const seat = enter('a')
  solo(V, 'a')
  const fight = seat.place
  V.leave('a', 10)
  assert.ok(V.fights.has(fight))
  V.join('a', { profile: newProfile(1) }, fight)
  assert.equal(V.seats.get('a').place, fight)
  V.leave('a')
  assert.equal(V.fights.size, 0)
})

// --- The floor plan ------------------------------------------------------------------------------
const rect = (x, z, a, b, w, d) => Math.hypot(Math.max(0, Math.abs(x - a) - w / 2), Math.max(0, Math.abs(z - b) - d / 2))
const all = [...HUB_STANDS, ...HUB_PROPS.map(([id, ...r]) => ({ id, solid: [r] })), ...HUB_BAYS.map((b) => ({ id: b.name, solid: [], pad: b }))]
const dist = (s, x, z) => Math.min(...s.solid.map((r) => rect(x, z, ...r)), s.ring ? Math.max(0, Math.hypot(x - s.ring[0], z - s.ring[1]) - s.ring[2]) : 1e9, s.pad ? rect(x, z, s.pad.x, s.pad.z, s.pad.w, s.pad.d) : 1e9)

test('every stand can be reached on a way three metres wide', () => {
  const [x0, z0, x1, z1] = HUB.bounds
  for (const t of all.filter((s) => s.ring || s.pad)) {
    const seen = new Set()
    const todo = [[0, 2]]
    let ok = false
    while (todo.length && !ok) {
      const [x, z] = todo.pop()
      const key = x * 1000 + z
      if (seen.has(key)) continue
      seen.add(key)
      ok = dist(t, x, z) <= 1.5
      if (Math.min(x - x0, x1 - x, z - z0, z1 - z) < 1.5 || all.some((s) => s !== t && dist(s, x, z) < 1.5)) continue
      todo.push([x + 0.25, z], [x - 0.25, z], [x, z + 0.25], [x, z - 0.25])
    }
    assert.ok(ok, t.id)
  }
})
test('sixteen players start apart, clear of every stand', () => {
  const at = Array.from({ length: 16 }, (_, i) => hubSpawn(i + 1))
  assert.equal(new Set(at.map((p) => `${p.x},${p.z}`)).size, 16)
  for (const p of at) {
    assert.ok(all.every((s) => dist(s, p.x, p.z) > 1.5))
    assert.ok(!bayAt(p.x, p.z) && !ringAt(p.x, p.z))
  }
})
