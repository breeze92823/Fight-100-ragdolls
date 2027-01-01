// Panels, falling rows, stacks and the Cash for breaking: in the practice room, which has one of each.
import test from 'node:test'
import assert from 'node:assert/strict'
import { newProfile } from '../src/shared/economy.js'
import { GYM } from '../src/shared/maps/gym.js'
import { RESTAURANT } from '../src/shared/maps/restaurant.js'
import { crossing, PANE, panesOf } from '../src/shared/panes.js'
import { Stage } from '../src/shared/stage.js'
import { TICK } from '../src/shared/balance.js'

function fight(seed = 3) {
  const log = []
  const S = new Stage(GYM, { send: (id, t, d) => log.push([t, d]) }, { seed, now: () => 1.7e12, maxAlive: 0 })
  const p = S.join('a', { profile: newProfile(1.7e12) })
  const run = (sec) => { for (let t = 0; t < sec; t += TICK) S.tick(TICK) }
  const at = (x, z, a) => Object.assign(p, { x, z, a, budget: 20, safe: 1e9, room: S.L.roomAt(x, z) })
  const doll = (x, z, more = {}) => { const e = S.makeEnemy({ role: 'guest', x, z, ...more }); Object.assign(e, { st: 'dummy', until: 1e9 }); S.toughen(e, p); return e }
  const grab = (e) => (Object.assign(e, { st: 'dazed', until: S.t + 9, x: p.x, z: p.z }), S.message('a', 'grabE', { e: e.id }), assert.equal(p.holdE, e.id))
  const count = (t, f = () => true) => log.filter(([k, d]) => k === t && f(d)).length
  return { S, p, run, at, doll, grab, count, log }
}
const outer = (S) => S.panes.list.find((P) => P.d.out)
const inner = (S) => S.panes.list.find((P) => !P.d.out)

test('a way through the glass is found, one beside it is not', () => {
  const L = panesOf(GYM.floors[0].walls)
  assert.equal(L.length, 2)
  assert.equal(crossing(L, -7, -5, -11, -5).P.out, true)
  assert.equal(crossing(L, -7, 0, -11, 0), null)
  assert.equal(crossing(L, -7, -5, -8, -5), null)
})
test('thrown against a window: it cracks, then breaks, and he is out', () => {
  const { S, p, run, at, doll, grab, count } = fight()
  at(-7.6, -5, -Math.PI / 2)
  grab(doll(-7.6, -5))
  S.message('a', 'throw', { vx: -9, vy: 3, vz: 0 })
  assert.equal(outer(S).s, 1)
  assert.equal(count('fall'), 0)
  run(1)
  const kos = p.prof.stats.kos
  const e = doll(-7.6, -5)
  grab(e)
  S.message('a', 'throw', { vx: -9, vy: 3, vz: 0 })
  assert.equal(outer(S).s, 2)
  assert.equal(count('fall'), 1)
  assert.equal(e.st, 'ko')
  assert.equal(count('pgrabE', (d) => d.was === e.id), 0) // let go once only
  assert.equal(p.prof.stats.kos, kos + 1)
  assert.equal(count('combo', (d) => d.id === 'goingdown'), 1)
  assert.ok(p.prof.chal.n >= 0)
})
test('the gap gets a shutter, then new glass; the shutter lets nobody out', () => {
  const { S, p, run, at, doll, grab, count } = fight()
  const P = outer(S)
  S.panes.hurt(P, 99, p)
  run(PANE.open + 0.5)
  assert.equal(P.s, 3)
  at(-7.6, -5, -Math.PI / 2)
  grab(doll(-7.6, -5))
  S.message('a', 'throw', { vx: -9, vy: 3, vz: 0 })
  assert.equal(count('fall'), 0)
  run(PANE.shutter + 0.5)
  assert.deepEqual([P.s, P.hp], [0, PANE.hp])
})
test('a boss holds on to the edge, climbs back and loses 120', () => {
  const { S, p, run, at, doll, count } = fight()
  S.M = { ...GYM, bosses: [{ ...RESTAURANT.bosses[0], room: 'gym', x: 0, z: 0 }] }
  S.panes.hurt(outer(S), 99, p)
  at(-6.5, -5, -Math.PI / 2)
  const b = doll(-8, -5, { hp: 1000, hpMax: 1000, segs: 1, boss: 'biker', bossN: 0, fresh: false })
  Object.assign(b, { hp: 1000, hpMax: 1000, segs: 1 })
  S.strike(p, b, { k: 'f', mv: 'kick', part: 'body', hard: true, dmg: 30, force: 9, dx: -1, dz: 0 })
  const open = S.panes.flies(p, b, b.x, b.z, -1, 0, 3, 1)
  assert.ok(open || count('edge') > 0)
  const hp = b.hp
  run(3)
  assert.notEqual(b.st, 'ko')
  assert.equal(S.L.roomAt(b.x, b.z), 'gym')
  assert.ok(hp - b.hp >= PANE.boss * 0.4, `${hp} -> ${b.hp}`)
})
test('ragdolls learn to hold on; the second shove gets them out', () => {
  const { S, p, at, doll, grab, count, run } = fight()
  S.panes.hurt(outer(S), 99, p)
  S.traps.mem.window = 1
  S.r = () => 0 // always remembers
  at(-7.6, -5, -Math.PI / 2)
  const e = doll(-7.6, -5)
  grab(e)
  S.message('a', 'throw', { vx: -9, vy: 3, vz: 0 })
  assert.equal(count('fall'), 0)
  assert.equal(count('evade', (d) => d.k === 'frame'), 1)
  run(0.5)
  p.budget = 20
  S.message('a', 'grabE', { e: e.id })
  S.message('a', 'throw', { vx: -9, vy: 3, vz: 0 })
  assert.equal(count('fall'), 1)
})
test('glass inside is a wall for ragdolls until it breaks, and comes back while nobody is near', () => {
  const { S, p, run, at } = fight()
  const P = inner(S)
  const way = () => S.nav.flow(S.nav.nearest(0, 0))[S.nav.nearest(13, 0)]
  assert.equal(way(), 65535)
  S.panes.hurt(P, 99, p)
  assert.notEqual(way(), 65535)
  at(8, 0, 0)
  run(PANE.inner + 1)
  assert.equal(P.s, 2)
  at(0, 0, 0)
  run(0.2)
  assert.equal(P.s, 0)
  assert.equal(way(), 65535)
})
test('messages about panels are checked: too far, unknown, and a fist takes its time', () => {
  const { S, p, at, run } = fight()
  const P = outer(S)
  at(8, 8, 0)
  S.message('a', 'pane', { i: P.d.i })
  S.message('a', 'pane', { i: 77 })
  S.message('a', 'pane', { i: P.d.i, o: 12345 })
  assert.equal(P.hp, PANE.hp)
  at(-8, -5, 0)
  for (let i = 0; i < 9; i++) S.message('a', 'pane', { i: P.d.i })
  assert.equal(P.hp, PANE.hp - 6)
  run(0.3)
  S.message('a', 'pane', { i: P.d.i })
  assert.equal(P.hp, PANE.hp - 12)
})
test('four bookcases fall like dominoes, drop at most six books each, and stand again later', () => {
  const { S, p, run, at, count } = fight()
  const row = [...S.objs.values()].filter((o) => o.t === 'bookcase')
  at(-5, 7, Math.PI / 2)
  S.comeLoose(row[0], p, 1, 0)
  run(3)
  assert.ok(row.every((o) => o.st === 'loose'), row.map((o) => o.st).join())
  assert.equal(count('combo', (d) => d.id === 'dominoday'), 1)
  const books = [...S.objs.values()].filter((o) => o.t === 'book').length
  assert.ok(books > 6 && books <= 24, String(books))
  at(13, 0, 0)
  run(260)
  assert.ok(row.every((o) => o.st === 'fixed'))
  assert.equal([...S.objs.values()].filter((o) => o.t === 'book').length, 0)
})
test('the first break of each kind pays once, and only on maps made for it', () => {
  const { S, p, at } = fight()
  at(0, 0, 0)
  const cash = p.prof.cash
  for (let i = 0; i < 3; i++) S.breakObj(S.spawnObj('plate', 0, 0, 0), p, 0, 0, 0)
  assert.equal(p.prof.cash - cash, 4) // $2, doubled for playing alone
})
