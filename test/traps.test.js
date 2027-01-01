import assert from 'node:assert/strict'
import test from 'node:test'
import { TICK } from '../src/shared/balance.js'
import { act, newProfile, readProfile } from '../src/shared/economy.js'
import { RESTAURANT } from '../src/shared/maps/restaurant.js'
import { readSnapshot, Stage } from '../src/shared/stage.js'
import { freezerLesson } from '../src/game/lessons.js'
import { COMBOS, twistOf, UPGRADES } from '../src/shared/trapdata.js'

const [LAYOUT] = RESTAURANT.floors
const { doors: DOORS, machines: MACHINES } = LAYOUT
const FREEZER = DOORS.filter((d) => d.cold).map((d) => d.i)
function setup({ alive = 0, seed = 5, left = 80 } = {}) {
  const log = []
  const S = new Stage(RESTAURANT, { send: (id, t, d) => log.push([t, d, id]) }, { seed, now: () => 1.7e12, maxAlive: alive })
  for (const e of [...S.enemies.values()]) if (!e.boss) S.enemies.delete(e.id)
  S.maxAlive = 0
  const p = S.join('a', { profile: newProfile(1) })
  S.setCount(left, 2)
  p.safe = 1e9
  for (const m of S.traps.mach.values()) (m.cd = 0), (m.sup = false)
  const enemy = (x, z, st = 'dazed', more = {}) => {
    const e = S.makeEnemy({ role: 'guest', x, z, mood: 0.99, ...more })
    e.st = st
    e.until = 1e9
    return e
  }
  const stand = (x, z, a = 0) => Object.assign(p, { x, z, a, room: LAYOUT.roomAt(x, z), budget: 20 })
  const run = (s) => { for (let t = 0; t < s; t += TICK) S.tick(TICK) }
  const op = (id, x = {}) => ((p.budget = 20), S.message('a', 'operate', { id, do: 'use', ...x }))
  const got = (t) => log.filter((l) => l[0] === t).map((l) => l[1])
  return { S, p, log, enemy, stand, run, op, got, T: S.traps }
}
const hold = (S, p, t) => {
  const o = S.spawnObj(t, p.x, 1, p.z)
  S.message('a', 'grab', { o: o.id })
  return o
}
const carry = (S, p, e) => (Object.assign(p, { budget: 20 }), Object.assign(e, { x: p.x, z: p.z, st: 'dazed' }), S.message('a', 'grabE', { e: e.id }))

test('every doorway has floor to close, and every machine can be reached', () => {
  const { S, T } = setup()
  assert.equal(T.doors.length, 11)
  for (const d of T.doors) assert.ok(d.cells.length >= 6, `door ${d.i}`)
  const f = S.nav.flow(S.nav.nearest(-3, 14))
  for (const m of MACHINES) {
    const c = S.nav.nearest(m.x + Math.sin(m.a) * 0.9, m.z + Math.cos(m.a) * 0.9)
    assert.notEqual(f[c], 65535, m.id)
    assert.ok(Math.hypot(S.nav.cx(c % S.nav.w) - m.x, S.nav.cz((c / S.nav.w) | 0) - m.z) < 2.6, m.id + ' is too far from the floor')
  }
})
test('a door closes, blocks the way, opens again; never through a player', () => {
  const { S, T, stand, op, run } = setup()
  stand(8, -5)
  op('d3')
  assert.equal(T.doors[3].s, 1)
  assert.ok(S.nav.ray(8, -5, 8, -9) < 1)
  run(0.5)
  op('d3')
  assert.equal(T.doors[3].s, 0)
  assert.equal(S.nav.ray(8, -5, 8, -9), 1)
  run(0.5)
  S.join('b', { profile: newProfile(1) })
  Object.assign(S.players.get('b'), { x: 8, z: -7 })
  op('d3')
  assert.equal(T.doors[3].s, 0)
})
test('doors of one fight do not touch another fight', () => {
  const a = setup()
  const b = setup()
  a.stand(8, -5)
  a.op('d3')
  assert.equal(b.T.doors[3].s, 0)
  assert.equal(b.S.nav.ray(8, -5, 8, -9), 1)
})
test('slam, wedge and door sandwich', () => {
  const { S, T, stand, op, run, enemy, got } = setup()
  stand(8, -4.6)
  const e = enemy(8.1, -7.05)
  const q = enemy(7.6, -8)
  op('d3')
  assert.equal(T.doors[3].s, 2)
  assert.equal(e.st, 'trap')
  assert.ok(q.hp < q.hpMax)
  run(0.5)
  const hp = e.hp
  op('d3')
  assert.ok(e.hp < hp)
  assert.ok(got('combo').some((c) => c.id === 'sandwich'))
  run(9)
  assert.notEqual(e.st, 'trap')
  assert.ok(S.nav.free(e.x, e.z))
  assert.notEqual(T.doors[3].s, 2)
})
test('locked-in ragdolls break the door: about 20 s alone, 12 s with three', () => {
  for (const [n, lo, hi] of [[1, 17, 27], [3, 9, 18]]) {
    const { S, T, stand, enemy } = setup()
    stand(-10, 10)
    for (const i of FREEZER) T.shut(T.doors[i], null)
    const list = Array.from({ length: n }, (_, i) => enemy(7.4 + i * 0.7, -9, 'walk'))
    for (const e of list) T.stuck(e)
    let t = 0
    while (t < 60 && !T.doors.some((d) => d.s === 3)) S.tick(TICK), (t += TICK)
    assert.ok(t > lo && t < hi, `${n}: ${t.toFixed(1)} s`)
    assert.ok([...S.objs.values()].some((o) => o.t === 'bigdoor'))
  }
})
test('holding the door shut and a barricade buy time', () => {
  const time = (help) => {
    const { S, T, stand, enemy, p } = setup()
    stand(8, -5.6)
    for (const i of FREEZER) T.shut(T.doors[i], null)
    T.stuck(enemy(8, -9, 'walk'))
    if (help === 'hold') p.holdDoor = 4
    if (help === 'table') Object.assign(S.spawnObj('table', 8, 0, -6), {})
    let t = 0
    while (t < 60 && !T.doors.some((d) => d.s === 3)) S.tick(TICK), (t += TICK)
    return t
  }
  const plain = time('')
  assert.ok(time('hold') > plain + 6)
  assert.ok(time('table') > plain + 6)
})
test('a thrown table pins; friends lift it; bosses are only held up', () => {
  const { S, T, p, stand, run, enemy } = setup()
  stand(-6, 1)
  const e = enemy(-6, 3)
  const o = S.spawnObj('table', -6, 0, 3)
  assert.ok(T.pin(p, e, o))
  assert.deepEqual([e.st, o.st], ['trap', 'held'])
  const before = e.until
  const friend = enemy(-3.5, 3, 'walk')
  run(3)
  assert.ok(before - S.t > e.until - S.t || e.st !== 'trap', 'lifted sooner')
  void friend
  run(6)
  assert.notEqual(e.st, 'trap')
  assert.equal(o.st, 'loose')
  const b = enemy(-6, 3, 'chase', { boss: 'biker', bossN: 0 })
  assert.equal(T.pin(p, b, o), false)
})
test('the freezer needs shut doors, freezes in about 12 s, and a heavy hit shatters', () => {
  const { S, T, p, stand, op, run, enemy, got } = setup()
  stand(9.6, -5.6)
  op('dial2')
  assert.ok(got('no').some((n) => n.why === 'doors' && n.n === 3))
  for (const i of FREEZER) T.shut(T.doors[i], null)
  const e = enemy(9, -13, 'dazed')
  run(0.5)
  op('dial2')
  assert.ok(T.fz.on)
  let t = 0
  while (t < 30 && !(e.solid > S.t)) S.tick(TICK), (t += TICK)
  assert.ok(t > 9 && t < 15, `${t.toFixed(1)} s`)
  let snap
  S.io.send = (id, k, d) => k === 's' && (snap = d)
  S.tick(TICK)
  const g = readSnapshot(snap).e.find((x) => x.id === e.id).g
  assert.equal(g & 128, 128)
  stand(9, -12)
  const hp = e.hp
  S.message('a', 'hit', { k: 'f', mv: 'hard', e: e.id, part: 'body', dx: 0, dz: -1 })
  run(0.3)
  assert.ok(e.hp < hp - 60 || e.st === 'ko')
  assert.ok(p.prof.recipes.shattered)
})
test('hot water and oil: fill, heat, splash; oil burns and the fire stops spreading', () => {
  const { S, p, stand, op, run, enemy, got } = setup()
  stand(3, -16.4)
  hold(S, p, 'pot')
  op('sink')
  assert.equal(S.objs.get(p.hold).fill, 'water')
  stand(-8, -16.8)
  op('stove')
  run(2.6)
  assert.equal(S.objs.get(p.hold).fill, 'hot')
  const e = enemy(-8, -14.4)
  p.a = 0
  op('', { do: 'splash' })
  assert.ok(e.scald > S.t && e.hp < e.hpMax)
  assert.equal(S.objs.get(p.hold).fill, '')
  for (let i = 0; i < 8; i++) S.zone('slip', -10 + i * 2, 1.5, 1.6, 40, p, { oil: 1 })
  S.traps.ignite(-10, 1.5, 0.3, p)
  run(3)
  const fires = got('zone').filter((z) => z.k === 'fire').length
  assert.ok(fires >= 3 && fires < 8, `${fires} fires`)
  assert.ok(p.prof.recipes.flambe)
})
test('somebody who looks at the splash may dodge, somebody who looks away never does', () => {
  const count = (a) => {
    let n = 0
    for (let seed = 1; seed < 160; seed++) {
      const { S, T, p, stand, enemy } = setup({ seed })
      stand(0, 0)
      if (T.dodge(p, enemy(0, 2, 'chase', { a }))) n++
      void S
    }
    return n
  }
  const seen = count(Math.PI)
  assert.ok(seen > 8 && seen < 45, String(seen))
  assert.equal(count(0), 0)
})
test('ragdolls learn a trap, forget it again, and are never sure', () => {
  const { T, p, run } = setup()
  for (let i = 0; i < 20; i++) T.used(p, 'hot')
  assert.equal(T.chance('hot'), 0.35)
  run(95)
  assert.equal(T.chance('hot'), 0)
})
test('fryer, oven, cubicle, hook and panic room take a ragdoll and give it back', () => {
  for (const id of ['fryer', 'oven', 'cub1', 'rail', 'panic']) {
    const { S, T, p, stand, op, run, enemy } = setup()
    const m = MACHINES.find((q) => q.id === id)
    stand(m.x + Math.sin(m.a) * 1.4, m.z + Math.cos(m.a) * 1.4)
    if (id === 'panic') S.enemies.clear()
    const e = enemy(p.x, p.z)
    carry(S, p, e)
    op(id)
    assert.equal(e.st, 'trap', id)
    assert.equal(p.holdE, 0)
    if (id === 'rail') run(0.5), op('rail')
    run(13)
    assert.notEqual(e.st, 'trap', id)
    assert.equal(T.mach.get(id).e, 0, id)
    if (e.st !== 'ko') assert.ok(S.nav.free(e.x, e.z), id)
  }
})
test('machines break in stages, give parts, and work again later; gas explodes', () => {
  const { S, T, p, stand, run, got } = setup()
  stand(-8, -16.8)
  for (let i = 0; i < 12; i++) S.tickN++, (S.t += 0.3), (p.budget = 20), S.message('a', 'operate', { id: 'stove', do: 'bash', dmg: 40 })
  assert.equal(T.mach.get('stove').stage, 3)
  assert.ok([...S.objs.values()].some((o) => o.t === 'burner'))
  run(1.2)
  const gas = S.zones.find((z) => z.k === 'gas')
  assert.ok(gas)
  T.ignite(gas.x, gas.z, 0.3, p)
  assert.ok(got('boom').some((b) => b.k === 'gas'))
  run(95)
  assert.equal(T.mach.get('stove').stage, 0)
})
test('water, foam, flour, cold and a live cable make their combos', () => {
  const { S, T, p, stand, run, enemy } = setup()
  stand(0, 4)
  S.zone('fire', 0, 0, 1.2, 9, p)
  S.zone('foam', 0.5, 0, 2, 9, p)
  assert.equal(S.zones.some((z) => z.k === 'fire'), false)
  S.zone('smoke', 5, 0, 2.4, 7, p, { flour: 1 })
  T.ignite(5, 0, 0.2, p)
  S.zone('water', -5, 0, 2, 20, p)
  enemy(-5, 0.4)
  S.settle(S.spawnObj('cable', -5, 0, 0), -5, 0, 0, 0, 'a')
  for (const i of FREEZER) T.shut(T.doors[i], null)
  T.fz.cold = 0.9
  T.fz.on = true
  T.fz.by = 'a'
  T.fz.until = 1e9
  S.zone('water', 9, -13, 1.4, 20, p)
  run(0.3)
  const e = enemy(-6, 5)
  T.pin(p, e, S.spawnObj('table', -6, 0, 5))
  S.status(e, 'shock', 1, p, 'cable')
  assert.deepEqual(['steambath', 'dustboom', 'shocking', 'icerink', 'tableforone'].filter((id) => !p.prof.recipes[id]), [])
})
test('all ten combos can be made and pay once for the discovery', () => {
  const { T, p, got } = setup()
  const here = Object.keys(COMBOS).filter((id) => !COMBOS[id].map) // the others belong to other maps
  for (const id of here) T.combo(p, id, 0, 0), T.combo(p, id, 0, 0)
  assert.equal(here.length, 10)
  assert.equal(got('recipe').length, 10)
  assert.equal(p.prof.recipes.flambe, 1)
})
test('different knockouts in a row pay more, repeating pays as always', () => {
  const { T, p } = setup()
  assert.deepEqual([{ k: 'f', mv: 'jab' }, { k: 'w', o: 'pan' }, { k: 't', o: 'pan' }, { k: 't', o: 'pan' }].map((h) => T.variety(p, h)), [0, 2, 4, 0])
})
test('special ragdolls: the big one cannot be carried, the fireman puts out fires, a leader leaves panic', () => {
  const { S, p, stand, run, enemy } = setup()
  stand(0, 4)
  const big = enemy(0, 4.5, 'dazed', { sp: 'big' })
  S.message('a', 'grabE', { e: big.id })
  assert.equal(p.holdE, 0)
  enemy(-4, 1.5, 'walk', { sp: 'fireman' })
  S.zone('fire', 0, 1.5, 1, 60, null)
  run(9)
  assert.equal(S.zones.some((z) => z.k === 'fire'), false)
  const boss = enemy(2, 8, 'dazed', { sp: 'leader' })
  const q = enemy(3, 8, 'chase', { anger: 1, tgt: 'a' })
  S.knockout(boss, p, { k: 'f', mv: 'jab' })
  assert.equal(q.st, 'flee')
})
test('three acts, and the wrecked room announces its fires and floods', () => {
  const { S, run, got } = setup({ left: 100 })
  run(1.2)
  S.setCount(50, 5)
  S.queue.length = 0
  run(1.2)
  S.setCount(15, 8)
  S.queue.length = 0
  S.bosses.length = 0
  run(30)
  assert.deepEqual(got('act').map((a) => a.n), [2, 3])
  assert.ok(got('drop').some((d) => d.t >= 1.5))
})
test('trap upgrades cost Cash only, saves keep them, old saves load', () => {
  const p = newProfile(1)
  assert.equal(act(p, { do: 'upgrade', id: 'cold' }), 'cash')
  p.cash = 5000
  assert.equal(act(p, { do: 'upgrade', id: 'cold' }), '')
  assert.equal(act(p, { do: 'upgrade', id: 'cold' }), 'owned')
  assert.equal(p.cash, 5000 - UPGRADES.cold.price)
  assert.equal(act(p, { do: 'upgrade', id: 'toString' }), 'unknown')
  p.recipes.flambe = 3
  p.mast.pin = 12
  const q = readProfile({ ...JSON.parse(JSON.stringify(p)), recipes: { flambe: 3, evil: 9 }, ups: ['cold', 'x'] })
  assert.deepEqual([q.ups, q.recipes, q.mast.pin], [['cold'], { flambe: 3 }, 12])
  const old = readProfile({ cash: 10 })
  assert.deepEqual([old.ups, old.recipes, old.mast], [[], {}, {}])
})
test('the twist changes once a week, on Mondays', () => {
  const mon = Date.UTC(2027, 0, 4)
  assert.equal(twistOf(mon).id, twistOf(mon + 6.9 * 864e5).id)
  assert.notEqual(twistOf(mon).id, twistOf(mon - 1).id)
})
test('the first lesson leads through the freezer one step at a time and keeps quiet in a boss fight', () => {
  const doors = [[8, -7], [5, -12.6], [13, -10]].map(([x, z]) => ({ x, z, open: true }))
  const w = { left: 90, boss: false, busy: false, inside: 0, solid: 0, on: 0, cold: 0, cd: 0, doors, dials: [{ x: 9.6, z: -6 }], me: { x: 8, z: -4, cold: false } }
  const say = (x) => freezerLesson({ ...w, ...x })?.text[1] ?? null
  const shut = doors.map((d) => ({ ...d, open: false }))
  assert.equal(say({}), 'FREEZER')
  assert.equal(say({ inside: 1 }), 'SHUT THE DOORS')
  assert.equal(say({ inside: 1, me: { x: 8, z: -9, cold: true } }), 'STEP OUT')
  assert.equal(say({ inside: 1, doors: shut }), 'DIAL')
  assert.equal(say({ inside: 1, doors: shut, on: 1 }), 'COLD')
  assert.equal(say({ inside: 1, on: 1 }), 'SHUT THE DOOR')
  assert.equal(say({ solid: 2, on: 1, doors: shut }), 'SOLID ICE')
  assert.equal(say({ boss: true }), null)
  assert.equal(say({ busy: true }), null)
})
