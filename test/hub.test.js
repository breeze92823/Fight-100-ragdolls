// The hub and the venue: who is where, what stays with a player, and a floor plan people can walk.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ROOM } from '../src/shared/balance.js'
import { newProfile } from '../src/shared/economy.js'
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

test('players start in the hub, go through a door together and come back', () => {
  const { V, got, enter, run } = open()
  enter('a')
  enter('b')
  enter('c')
  assert.deepEqual(got('a', 'world').map((w) => w.place), ['hub'])
  assert.equal(got('b', 'world')[0].players.length, 1)
  V.message('a', 'go', { bay: 2 })
  V.message('b', 'go', { bay: 2 })
  V.message('c', 'go', {})
  assert.deepEqual(got('a', 'world').map((w) => w.place), ['hub', 'restaurant'])
  assert.equal(got('b', 'world')[1].players[0].id, 'a')
  assert.deepEqual(V.counts(), [1, 0, 2, 0]) // no door named: an empty one
  assert.equal(V.fights.size, 2)
  run(2)
  assert.ok(readSnapshot(got('a', 's').at(-1)).e.length > 5)
  V.message('a', 'home')
  V.message('b', 'home')
  assert.equal(V.fights.size, 1)
  assert.deepEqual(got('a', 'world').map((w) => w.place), ['hub', 'restaurant', 'hub'])
  assert.deepEqual(got('b', 'world').map((w) => w.w), [1, 2, 3])
})

test('a fight takes six players, the seventh stays in the hub and is told', () => {
  const { V, got, enter } = open()
  for (let i = 0; i < ROOM.fight + 1; i++) enter('p' + i), V.message('p' + i, 'go', { bay: 0 })
  assert.equal(V.counts()[0], ROOM.fight)
  assert.equal(got('p6', 'no')[0].why, 'bay')
  assert.equal(V.inFight('p6'), false)
  for (const bay of [-1, 99, 1.5, '0', null, NaN]) V.message('p6', 'go', { bay })
  assert.deepEqual(V.counts(), [6, 1, 0, 0])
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
  V.message('a', 'go', { bay: 0 })
  const p = V.player('a')
  p.prof.run.normals = 62
  p.ownBack = seat.place.t + 40
  p.ownDur = 0
  V.message('a', 'use', { id: 'nuke' })
  assert.equal(prof.powers.nuke, 0)
  V.message('a', 'home')
  assert.equal(V.player('a').prof, prof)
  V.message('a', 'go', { bay: 1 })
  const q = V.player('a')
  assert.equal(q.prof.run.normals, 62)
  assert.ok(q.ownBack - seat.place.t > 38 && q.cd.nuke - seat.place.t > 100)
  run(1)
})

test('nobody leaves while knocked out, and a finished run starts again', () => {
  const { V, got, enter } = open()
  const seat = enter('a')
  V.message('a', 'go', {})
  const p = V.player('a')
  p.st = 'out'
  V.message('a', 'home')
  assert.equal(got('a', 'no')[0].why, 'out')
  p.st = 'play'
  p.lastRun = { cash: 500, doubled: false }
  p.prof.run.done = 1
  p.prof.run.normals = 0
  V.message('a', 'home')
  assert.equal(V.doubleRun('a'), 500) // still possible in the hub
  assert.equal(V.doubleRun('a'), 0)
  V.message('a', 'go', {})
  assert.equal(seat.prof.run.normals, 90)
  assert.equal(V.doubleRun('a'), 0)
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
  V.message('a', 'go', { bay: 3 })
  const fight = seat.place
  V.leave('a', 10)
  assert.ok(V.fights.has(fight))
  V.join('a', { profile: newProfile(1) }, fight)
  assert.equal(V.seats.get('a').place, fight)
  V.leave('a')
  assert.equal(V.fights.size, 0)
  assert.deepEqual(V.counts(), [0, 0, 0, 0])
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
