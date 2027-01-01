// Rules every map has to keep, and what is counted per map.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { bestTime, challenge, clearsOf, moreOf, newProfile, newTime, passGoals, readProfile } from '../src/shared/economy.js'
import { FREE_GAPS, wallBoxes } from '../src/shared/geo.js'
import { MAP_DATA } from '../src/shared/maps/index.js'
import { MAPS } from '../src/shared/maps.js'
import { MOVE } from '../src/shared/bosses.js'
import { Nav } from '../src/shared/nav.js'
import { OBJ } from '../src/shared/objects.js'
import { TACTICS } from '../src/shared/trapdata.js'

const floors = Object.values(MAP_DATA).flatMap((m) => m.floors.map((L, floor) => ({ m, L, floor })))

test('every map that is ready has data, and its bosses come at the fixed counts', () => {
  for (const m of MAPS) if (m.ready) assert.ok(MAP_DATA[m.id], m.id)
  for (const m of Object.values(MAP_DATA)) {
    assert.deepEqual(m.bosses.map((b) => b.at), [93, 84, 75, 65, 55, 45, 35, 25, 12, 1], m.id)
    assert.equal(new Set(m.bosses.map((b) => b.id)).size, 10, m.id)
    for (const b of m.bosses) {
      assert.ok(b.weak in TACTICS, `${b.id} is weak to ${b.weak}`)
      for (const k of b.moves) assert.ok(MOVE[k]?.wind >= 0.7 && MOVE[k].fire, `${b.id} ${k}`)
    }
  }
})
test('everybody and everything on every floor can be reached on foot', () => {
  for (const { m, L, floor } of floors) {
    const n = new Nav(L)
    const f = n.flow(n.nearest(L.spawn.x, L.spawn.z))
    const ok = (x, z, what) => assert.notEqual(f[n.nearest(x, z)], 65535, `${L.id}: ${what} at ${x}, ${z}`)
    for (const s of L.stations) ok(s.x, s.z, `${s.role} ${s.act}`), assert.equal(L.roomAt(s.x, s.z), s.room, `${L.id}: station ${s.i}`)
    for (const b of m.bosses) if ((b.floor ?? 0) === floor) ok(b.x, b.z, b.name), assert.equal(L.roomAt(b.x, b.z), b.room, b.name)
    for (const q of L.food) ok(q.x, q.z, 'food'), assert.equal(L.roomAt(q.x, q.z), q.room)
    for (const q of L.machines) ok(q.x + Math.sin(q.a) * 1.1, q.z + Math.cos(q.a) * 1.1, q.name)
    for (const e of L.entries) ok(e.inX, e.inZ, 'entry ' + e.id)
  }
})
test('every object is known, stands in its room and not in a wall', () => {
  for (const { L } of floors) {
    const walls = L.walls.flatMap((w) => wallBoxes(w, L.height))
    for (const p of L.places) {
      assert.ok(OBJ[p.t], p.t)
      assert.ok(L.rooms.some((r) => r.id === p.room), `${p.t}: ${p.room}`)
      assert.equal(L.roomAt(p.x, p.z), p.room, `${L.id}: ${p.t} at ${p.x}, ${p.z}`)
      assert.ok(!walls.some((b) => p.x > b[0] && p.x < b[3] && p.z > b[2] && p.z < b[5] && p.y + 0.2 > b[1] && p.y < b[4]), `${L.id}: ${p.t} in a wall at ${p.x}, ${p.z}`)
    }
  }
})
test('the client blocks no opening that ragdolls walk through', () => {
  for (const { L } of floors) for (const w of L.walls) for (const [, , kind, sill, top] of w.gaps) {
    if (w.sides.includes('out')) continue
    assert.ok(FREE_GAPS.includes(kind), `${L.id}: ${kind} between ${w.sides}`)
    assert.ok(top > sill)
  }
})
test('goals a map has nothing for are passed over for free', () => {
  const p = newProfile(1)
  p.cash = 7
  p.chal = { i: 1, n: 3, kinds: [] } // 8 knockouts with kitchen items
  assert.equal(passGoals(p, () => true), false)
  assert.equal(p.chal.n, 3)
  assert.equal(passGoals(p, (ev) => !ev.startsWith('koSet:')), true)
  assert.equal(challenge(p).id, 'throw6')
  assert.equal(p.cash, 7)
  passGoals(p, () => false) // never an endless loop
})
test('best times and bosses of other maps are kept apart, old saves are unchanged', () => {
  const p = newProfile(1)
  assert.equal('more' in p, false)
  newTime(p, 'restaurant', 3000.4)
  assert.equal('more' in p, false)
  newTime(p, 'school', 900.2)
  newTime(p, 'school', 1200)
  moreOf(p).bosses = 4
  p.cleared['school:0'] = 2
  const q = readProfile(JSON.parse(JSON.stringify(p)), 1)
  assert.deepEqual([bestTime(q, 'restaurant'), bestTime(q, 'school'), bestTime(q, 'tower'), q.more.bosses], [3000, 900, 0, 4])
  assert.deepEqual([clearsOf(q, 'restaurant'), clearsOf(q, 'school')], [0, 2])
  assert.deepEqual(readProfile({ more: { times: { nowhere: 5, school: 'x' } } }, 1).more, { bosses: 0, times: {} })
})
test('no rule knows a room or a boss of one map', () => {
  const dir = new URL('../src/shared/', import.meta.url)
  const words = new Set(floors.flatMap(({ L }) => L.rooms.map((r) => r.id)).concat(Object.values(MAP_DATA).flatMap((m) => m.bosses.map((b) => b.id))))
  for (const k of ['freezer', 'party', 'office', 'stage', 'head', 'class', 'pool', 'deck']) words.delete(k) // also a trap, a role, a role, a word
  for (const f of readdirSync(dir).filter((f) => ['stage.js', 'ai.js', 'traps.js', 'nav.js', 'bosses.js', 'trapdata.js', 'place.js'].includes(f))) {
    const s = readFileSync(new URL(f, dir), 'utf8')
    for (const w of words) assert.ok(!new RegExp(`(===|!==|includes\\() ?'${w}'`).test(s), `${f}: ${w}`)
  }
})
