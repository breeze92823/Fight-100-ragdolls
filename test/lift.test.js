// The Tower's lift: when it opens, who rides, and what stays.
import test from 'node:test'
import assert from 'node:assert/strict'
import { TICK } from '../src/shared/balance.js'
import { newProfile } from '../src/shared/economy.js'
import { LIFT } from '../src/shared/lift.js'
import { TOWER } from '../src/shared/maps/tower.js'
import { Stage } from '../src/shared/stage.js'

function fight(n = 1) {
  const log = []
  const S = new Stage(TOWER, { send: (id, t, d) => log.push([t, d, id]) }, { seed: 2, now: () => 1.7e12, maxAlive: 0 })
  S.eventT = 1e9
  const add = (id) => Object.assign(S.join(id, { profile: newProfile(1.7e12) }), { safe: 1e9 })
  const ps = Array.from({ length: n }, (_, i) => add('p' + i))
  const run = (sec) => { for (let t = 0; t < sec; t += TICK) S.tick(TICK) }
  const at = (p, x, z) => Object.assign(p, { x, z, room: S.L.roomAt(x, z) })
  const done = (i) => (S.setCount([75, 58, 40, 22, 0][i], [2, 4, 6, 8, 10][i]), run(0.6))
  const got = (t) => log.filter((l) => l[0] === t)
  return { S, ps, run, at, done, got, add, log }
}
test('the floors share 90 ragdolls, and the bosses come where the plan says', () => {
  assert.equal(TOWER.floors.reduce((n, L) => n + L.normals, 0), 90)
  let left = 100
  TOWER.floors.forEach((L, i) => {
    left -= L.normals
    const bosses = TOWER.bosses.filter((b) => b.floor === i)
    assert.equal(bosses.length, 2)
    left -= 2
    assert.equal(bosses[1].at, left + 1, L.id)
  })
  assert.equal(left, 0)
})
test('ragdolls of later floors cannot be used up early', () => {
  const { S, ps: [p], run } = fight()
  for (let i = 0; i < 40; i++) {
    const e = S.makeEnemy({ role: 'visitor', x: 0, z: 5 })
    S.toughen(e, p)
    for (let k = 0; k < 5 && e.st !== 'ko'; k++) S.strike(p, e, { k: 'f', mv: 'hard', part: 'body', dx: 1, dz: 0, dmg: 9999 }), e.hp > 0 && S.strike(p, e, { k: 'x', part: 'body', dmg: 1e6, force: 1, dx: 1, dz: 0 })
    run(0.1)
  }
  assert.equal(S.team.normals, 75)
  assert.equal(S.lift.open, false)
})
test('the door stays shut until the floor is done; nobody can open it', () => {
  const { S, ps: [p], at, done, got } = fight()
  const D = S.traps.doors.find((q) => q.d.lift)
  at(p, -14, 0)
  S.message('p0', 'operate', { id: D.d.id, do: 'use' })
  assert.equal(D.s, 1)
  assert.equal(got('no').at(-1)[1].why, 'lift')
  done(0)
  assert.equal(D.s, 0)
  assert.equal(S.lift.open, true)
})
test('six ride up together: one inside starts the clock, and nobody is left behind', () => {
  const { S, ps, run, at, done, got } = fight(6)
  ps[3].st = 'out'
  ps[3].hp = 0
  ps[3].outT = S.t
  ps[4].away = true
  for (const p of ps) p.prof.cash = 500
  ps[1].hp = 80
  done(0)
  at(ps[0], -16.8, 0)
  run(1)
  assert.ok(S.lift.t > LIFT.wait - 2 && S.lift.t < LIFT.wait)
  run(LIFT.wait + LIFT.ride + 0.3)
  assert.equal(S.floor, 1)
  assert.equal(S.L.id, 'tower2')
  assert.equal(got('world').filter((l) => l[1].place === 'tower2').length, 6)
  for (const p of ps) {
    assert.equal(p.st, 'play')
    assert.equal(p.room, 'lift')
    assert.ok(p.hp > 0 && p.prof.cash >= 500)
    assert.ok(S.nav.free(p.x, p.z) || Math.abs(p.x + 16.8) < 1.8)
  }
  assert.equal(new Set(ps.map((p) => p.x + ',' + p.z)).size, 6)
  assert.ok(ps[1].hp >= 130 && ps[1].hp < 160)
  assert.equal(S.left(), 83)
})
test('everybody inside: it leaves at once; stepping out stops the clock', () => {
  const { S, ps, run, at, done } = fight(2)
  done(0)
  at(ps[0], -16.8, 0)
  run(3)
  at(ps[0], 0, 5)
  run(0.3)
  assert.equal(S.lift.t, 0)
  at(ps[0], -16.8, 0), at(ps[1], -16.2, 0.6)
  run(1 + LIFT.ride)
  assert.equal(S.floor, 1)
})
test('arriving: the door is open, and shuts behind the last one', () => {
  const { S, ps: [p], run, at, done } = fight()
  done(0), at(p, -16.8, 0), run(3)
  const D = S.traps.doors.find((q) => q.d.lift)
  run(0.5)
  assert.equal(D.s, 0)
  at(p, -8, 2), run(1)
  assert.equal(D.s, 1)
})
test('steps sent on the old floor do not move anybody on the new one', () => {
  const { S, ps: [p], run, at, done } = fight()
  const w = p.w
  done(0), at(p, -16.8, 0), run(3)
  const x = p.x
  S.message('p0', 'pose', { w, x: 3, y: 0, z: 3, a: 0 })
  assert.equal(p.x, x)
  assert.notEqual(p.w, w)
})
test('late and returning players start at the lift of the current floor', () => {
  const { S, ps: [p], run, at, done, add } = fight()
  done(0), at(p, -16.8, 0), run(3)
  done(1)
  const q = add('late')
  assert.equal(q.room, 'lift')
  assert.equal(q.prof.run.normals + 10 - q.prof.run.boss, S.left())
  S.leave('late')
  assert.equal(add('late').room, 'lift')
})
test('from lobby to roof the count ends at exactly 0, and the next 100 starts in the lobby', () => {
  const { S, ps: [p], run, at, done, got } = fight()
  for (let i = 0; i < 4; i++) {
    done(i)
    assert.ok(S.lift.open, 'floor ' + i)
    at(p, -16.8, 0), run(3.2)
    assert.equal(S.floor, i + 1)
  }
  S.setCount(0, 9)
  run(0.5)
  assert.equal(S.left(), 1)
  const e = S.bosses[0] ?? S.brain.spawnBoss(9)
  for (let k = 0; k < 9 && e.st !== 'ko'; k++) S.strike(p, e, { k: 'x', part: 'body', dmg: 1e7, force: 1, dx: 1, dz: 0 })
  assert.equal(S.team.done, 1)
  assert.equal(got('count').at(-1)[1].left, 0)
  assert.equal(got('clear').length, 1)
  assert.equal(p.prof.cleared['tower:0'], 1)
  S.message('p0', 'run', { level: 0 })
  assert.equal(S.floor, 0)
  assert.equal(S.left(), 100)
  assert.equal(p.room, 'lobby')
})
