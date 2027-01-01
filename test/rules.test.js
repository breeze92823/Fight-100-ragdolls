import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { sharedHash } from '../scripts/sync-shared.mjs'
import { fileURLToPath } from 'node:url'
import { applyHit, freshHp, INJ, resolveHit, teethCount } from '../src/shared/combat.js'
import { act, CHALLENGES, COSMETICS, dailyChallenges, left, newProfile, readProfile, WEAPONS } from '../src/shared/economy.js'
import { MAP_DATA } from '../src/shared/maps/index.js'
import { GYM } from '../src/shared/maps/gym.js'
import { mapReady } from '../src/shared/maps.js'
import { RESTAURANT } from '../src/shared/maps/restaurant.js'
import { Nav } from '../src/shared/nav.js'
import { EFFECTS, OBJ, OBJ_IDS, PLACEABLE, SETS, SET_MAP, setItems } from '../src/shared/objects.js'
import { lineCount } from '../src/shared/speech.js'
import { readSnapshot, Stage } from '../src/shared/stage.js'
import { MOVE } from '../src/shared/bosses.js'
import { TICK } from '../src/shared/balance.js'

const dir = fileURLToPath(new URL('../src/shared/', import.meta.url))
const { bosses: BOSSES, floors: [{ places: PLACES, stations: STATIONS }] } = RESTAURANT
const stage = (on = () => {}, seed = 3) => new Stage(RESTAURANT, { send: (id, t, d) => on(t, d, id) }, { seed, now: () => 1.7e12 })

test('the shared rules and the server copy carry the same hash', () => {
  assert.equal(readFileSync(dir + 'HASH', 'utf8').trim(), sharedHash(dir), 'run: npm run sync:shared')
})
test('at least 80 usable objects, each placed in the restaurant or made in a fight, all complete', () => {
  assert.ok(PLACEABLE.length >= 80, String(PLACEABLE.length))
  const used = new Set([...Object.values(MAP_DATA), GYM].flatMap((m) => m.floors.flatMap((L) => [...L.places.map((p) => p.t), ...L.stations.map((s) => s.hold)])))
  for (const id of PLACEABLE) assert.ok(used.has(id), id + ' is nowhere')
  for (const id of OBJ_IDS) {
    const o = OBJ[id]
    assert.ok(o.size.length === 3 && o.kg > 0 && o.dmg > 0 && o.dur > 0 && o.name && o.mat, id)
    for (const [t] of o.to ?? []) assert.ok(OBJ[t], `${id} breaks into unknown ${t}`)
  }
  for (const s in SETS) if (!SET_MAP[s] || mapReady(SET_MAP[s])) assert.ok(setItems(s).length >= 7, s)
  assert.ok(Object.keys(EFFECTS).length >= 35)
})
test('speech: at least 80 lines', () => assert.ok(lineCount >= 80))
test('every station and every door can be reached on foot', () => {
  const n = new Nav(RESTAURANT.floors[0])
  const f = n.flow(n.nearest(-3, 14))
  for (const s of STATIONS) assert.notEqual(f[n.nearest(s.x, s.z)], 65535, `${s.role} ${s.act} at ${s.x},${s.z}`)
  for (const b of BOSSES) assert.notEqual(f[n.nearest(b.x, b.z)], 65535, b.name)
})
test('every boss move exists and warns the player', () => {
  assert.deepEqual(BOSSES.map((b) => b.at), [93, 84, 75, 65, 55, 45, 35, 25, 12, 1])
  for (const b of BOSSES) for (const m of b.moves) assert.ok(MOVE[m]?.wind >= 0.7 && MOVE[m].fire, `${b.id} ${m}`)
})
test('something visible changes at least every four hits', () => {
  for (const l of [100, 90, 60, 30, 5]) for (let seed = 1; seed < 40; seed++) {
    const e = { id: seed, hits: 0, teeth: 255, inj: 0, st: 'chase', ...freshHp(seed, l) }
    let same = 0
    for (let i = 0; i < 80 && e.hp > 0; i++) {
      const r = resolveHit(e, { k: 'w', o: 'pan', part: ['head', 'body', 'armL', 'legR'][i % 4] })
      const changed = r.inj !== e.inj || r.teeth !== e.teeth || r.down
      applyHit(e, r)
      same = changed ? 0 : same + 1
      assert.ok(same < 5 || e.inj > 60000, `left ${l} seed ${seed}: ${same} hits without a change`)
    }
    assert.ok(e.hp <= 0)
  }
})
test('losing the head always means a knockout, and teeth never come back', () => {
  for (let seed = 1; seed < 300; seed++) {
    const e = { id: seed, hits: 0, teeth: 255, inj: 0, st: 'chase', hp: 300, hpMax: 300, segs: 3 }
    while (e.hp > 0) {
      const was = teethCount(e.teeth)
      const r = resolveHit(e, { k: 'w', o: 'ham', hard: true, part: 'head' })
      applyHit(e, r)
      assert.ok(teethCount(e.teeth) <= was)
      if (e.inj & INJ.noHead) assert.ok(r.ko)
    }
  }
})
test("the browser's prediction equals the stage's result", () => {
  const seen = []
  const S = stage((t, d) => t === 'hit' && seen.push(d))
  const prof = newProfile(1)
  const p = S.join('a', { profile: prof })
  S.setCount(60, 2)
  p.safe = 1e9
  const e = [...S.enemies.values()].find((q) => !q.boss)
  const copy = { id: e.id, hits: 0, teeth: 255, inj: 0, ...freshHp(e.seed, left(prof), 0, false) }
  for (let i = 0; i < 12 && e.st !== 'ko'; i++) {
    Object.assign(p, { x: e.x + 0.9, z: e.z, next: 0, combo: 0, budget: 20 })
    S.tickN++
    copy.st = e.st
    const part = ['head', 'body', 'armR'][i % 3]
    const r = resolveHit(copy, { k: 'f', mv: 'hard', part, cls: prof.cls })
    S.message('a', 'hit', { k: 'f', mv: 'hard', e: e.id, part, dx: -1, dz: 0 })
    applyHit(copy, r)
    const h = seen.filter((x) => x.e === e.id && x.k === 'f').at(-1)
    assert.deepEqual([h.down, h.ko, h.inj, h.teeth, h.pop, Math.round(h.hp)], [r.down, r.ko, r.inj, r.teeth, r.pop, Math.round(r.hp)])
  }
})
test('a grabbed object can be swung, thrown and comes back later; a second player cannot take it', () => {
  const S = stage()
  const a = S.join('a', { profile: newProfile(1) })
  const b = S.join('b', { profile: newProfile(1) })
  const pan = [...S.objs.values()].find((o) => o.t === 'pan')
  Object.assign(a, { x: pan.x, z: pan.z + 1 })
  Object.assign(b, { x: pan.x, z: pan.z + 1 })
  S.message('a', 'grab', { o: pan.id })
  S.message('b', 'grab', { o: pan.id })
  assert.deepEqual([a.hold, b.hold], [pan.id, 0])
  S.message('a', 'throw', { x: a.x, y: 1.5, z: a.z, vx: 0, vy: 0, vz: 99 })
  assert.equal(pan.st, 'fly')
  assert.ok(a.thrown.get(pan.id).v <= 20)
  S.message('a', 'rest', { l: [[pan.id, a.x, 0, a.z + 3, 0]] })
  assert.equal(pan.st, 'loose')
  Object.assign(a, { x: 20, z: 12, room: 'party' })
  Object.assign(b, { x: 20, z: 12, room: 'party' })
  for (let t = 0; t < 130; t += TICK) S.tick(TICK)
  assert.equal(pan.st, 'placed')
  assert.equal(pan.x, pan.home.x)
})
test('blocking in time is perfect, blocking late only softens, not blocking hurts', () => {
  const S = stage()
  const p = S.join('a', { profile: newProfile(1) })
  S.t = 100
  Object.assign(p, { safe: 0, a: 0, x: 0, z: 0, rtt: 0 })
  const from = { x: 0, z: 1 }
  p.block = 1
  p.blockAt = 99.9
  assert.equal(S.judge(p, null, 20, from), 'perfect')
  p.blockAt = 98
  assert.equal(S.judge(p, null, 20, from), 'block')
  assert.ok(p.hp > 195)
  p.a = Math.PI // looking away
  assert.equal(S.judge(p, null, 20, from), 'hit')
  assert.ok(p.hp < 192)
})
test('snapshots survive the trip and stay small', () => {
  let s
  const S = stage((t, d) => t === 's' && (s = d))
  S.join('a', { profile: newProfile(1) })
  for (let i = 0; i < 5; i++) S.tick(TICK)
  const r = readSnapshot(s)
  assert.ok(r.e.length >= 10 && s.length < 460, `${r.e.length} ragdolls, ${s.length} bytes`)
  for (const e of r.e) assert.ok(Math.abs(S.enemies.get(e.id).x - e.x) < 0.02)
})
test('nothing can be bought without the Cash, and wild saves are cleaned', () => {
  const p = newProfile(1)
  for (const id in WEAPONS) if (WEAPONS[id].price) assert.equal(act(p, { do: 'weapon', id }), 'cash')
  for (const k in COSMETICS) for (const id in COSMETICS[k]) if (COSMETICS[k][id].price) assert.equal(act(p, { do: 'cosmetic', kind: k, id }), 'cash')
  assert.equal(act(p, { do: 'gift' }), 'later')
  assert.equal(act(p, { do: 'daily' }, 9e12), '')
  assert.equal(act(p, { do: 'daily' }, 9e12), 'later')
  const q = readProfile({ cash: Infinity, own: ['nuke', 'hammer', 7], weapon: 'flamethrower', run: { normals: -5, boss: 99 }, book: { pan: 'x', evil: 3 }, eq: { hat: 'crown' }, stats: { kos: NaN } })
  assert.deepEqual([q.cash, q.own, q.weapon, q.run.normals, q.eq.hat, q.stats.kos, q.book.evil], [0, ['nunchucks', 'hammer'], 'nunchucks', 90, 'none', 0, undefined])
  assert.equal(new Set(dailyChallenges(5).map((c) => c.ev)).size >= 2, true)
  assert.ok(CHALLENGES.length >= 18)
})
test('nothing is sold for premium currency', () => {
  for (const f of ['economy.js', 'balance.js']) {
    const code = readFileSync(dir + f, 'utf8').replace(/\/\/.*/g, '')
    assert.ok(!/gems|robux/i.test(code), f)
  }
})
test('a revive video that arrives too late is kept for the next knockout, once', () => {
  const s = stage()
  s.join('a', { name: 'A', profile: newProfile() })
  const p = s.players.get('a')
  const put = () => (p.st = 'out', p.outT = s.t)
  assert.equal(s.revive('a'), false, 'on their feet: nothing to revive')
  assert.equal(p.owed, true)
  put()
  s.message('a', 'owed', {})
  assert.equal(p.st, 'out', 'waits for the pause like the normal button')
  p.outT = s.t - 60
  s.message('a', 'owed', {})
  assert.notEqual(p.st, 'out')
  put()
  p.outT = s.t - 60
  s.message('a', 'owed', {})
  assert.equal(p.st, 'out', 'used up')
})
