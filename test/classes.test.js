import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLASSES, crateOdds, hitBonus, KEY_CASH, KEY_PRICE, levelOf, maxHp, openCrate, xpFor } from '../src/shared/classes.js'
import { act, COSMETICS, gainXp, newProfile, POWERUPS, readProfile, WEAPONS } from '../src/shared/economy.js'
import { EVENTS, eventNow, PACKS } from '../src/shared/offers.js'
import { Venue } from '../src/shared/venue.js'

const now = Date.UTC(2026, 11, 31, 12)
test('the crate: chances add up to 100%, no class twice, no key no opening', () => {
  const p = newProfile(now)
  assert.equal(act(p, { do: 'crate' }, now), 'key')
  p.keys = 6
  for (let i = 0; i < 6; i++) {
    const odds = crateOdds(p.classes)
    assert.ok(Math.abs(odds.reduce((n, o) => n + o[1], 0) - 100) < 1e-9)
    const m = { do: 'crate' }
    assert.equal(act(p, m, now, () => (i * 0.37) % 1), '')
    assert.ok(odds.some((o) => o[0] === m.got.cls))
  }
  assert.equal(new Set(p.classes).size, 7)
  assert.equal(p.keys, 0)
  p.keys = 1
  assert.equal(act(p, { do: 'crate' }, now), 'owned')
  assert.equal(p.keys, 1)
  p.cash = 9000
  assert.equal(act(p, { do: 'key' }, now), 'owned') // keys cannot be bought any more
  assert.equal(act(p, { do: 'keycash' }, now), '')
  assert.deepEqual([p.keys, p.cash], [0, 9000 + KEY_CASH])
})
test('the crate really gives what it says', () => {
  const n = {}
  for (let i = 0; i < 20000; i++) {
    const id = openCrate(['brawler'], () => (i + 0.5) / 20000)
    n[id] = (n[id] ?? 0) + 1
  }
  for (const id in n) assert.ok(Math.abs(n[id] / 200 - CLASSES[id].odds) < 0.1, id)
  assert.equal(Object.keys(n).length, 6)
})
test('packs and the event bundle can be bought once, for Cash, and only while the event runs', () => {
  const p = newProfile(now)
  p.cash = 6500
  assert.equal(act(p, { do: 'pack', id: 'starter' }, now), '')
  assert.deepEqual([p.cash, p.keys, p.own.includes('hammer')], [0, 1, true])
  p.cash = 50000
  assert.equal(act(p, { do: 'pack', id: 'starter' }, now), 'owned')
  assert.equal(act(p, { do: 'pack', id: 'pro' }, now), '')
  assert.deepEqual([p.keys, p.powers.nuke, p.powers.blackhole], [4, 1, 1])
  assert.equal(act(p, { do: 'cosmetic', kind: 'hat', id: 'santa' }, now), 'event') // not for $0 in the shop
  assert.equal(act(p, { do: 'event', id: 'winter' }, Date.UTC(2027, 1, 1)), 'over')
  assert.equal(act(p, { do: 'event', id: 'winter' }, now), '')
  assert.equal(p.eq.hat, 'santa')
  const cash = p.cash
  assert.equal(act(p, { do: 'event', id: 'winter' }, now), 'owned')
  assert.equal(p.cash, cash)
  assert.equal(act(p, { do: 'cosmetic', kind: 'hat', id: 'none' }, now), '')
  assert.equal(act(p, { do: 'cosmetic', kind: 'hat', id: 'santa' }, Date.UTC(2027, 5, 1)), '') // stays for ever
  const other = newProfile(now)
  other.own.push('hammer')
  other.cash = 1e6
  assert.equal(act(other, { do: 'pack', id: 'starter' }, now), 'owned')
})
test('the event has a real end', () => {
  assert.equal(eventNow(now).id, 'winter')
  assert.equal(eventNow(now).end, Date.UTC(2027, 0, 8))
  assert.equal(eventNow(Date.UTC(2027, 0, 7, 23, 59)).id, 'winter')
  assert.equal(eventNow(Date.UTC(2027, 0, 8)), null)
  assert.equal(eventNow(Date.UTC(2027, 11, 15)).end, Date.UTC(2028, 0, 8))
})
test('levels: 220 XP, then 60 more each time, a key at every second level', () => {
  assert.deepEqual([levelOf(0).level, levelOf(219).level, levelOf(220).level, levelOf(499).level, levelOf(500).level], [1, 1, 2, 2, 3])
  assert.deepEqual([xpFor(1), xpFor(2)], [220, 280])
  const p = newProfile(now)
  assert.equal(gainXp(p, 100), null)
  assert.deepEqual(gainXp(p, 120), { level: 2, keys: 1 })
  const { level, keys } = gainXp(p, 5000)
  assert.equal(level, levelOf(5220).level)
  assert.equal(p.keys, 1 + keys)
  assert.equal(p.keys, Math.floor(level / 2))
})
test('old saves get their XP once, and wild values are dropped', () => {
  const old = newProfile(1)
  Object.assign(old.stats, { kos: 100, bosses: 10, clears: 1 })
  for (const k of ['xp', 'keys', 'classes', 'cls', 'packs', 'welcome']) delete old[k]
  const p = readProfile(old)
  assert.deepEqual([p.xp, p.keys, p.cls], [2000, 0, 'brawler'])
  assert.equal(readProfile(JSON.parse(JSON.stringify(p))).xp, 2000)
  const w = readProfile({ xp: 5, keys: -3, classes: ['chef', 'god', '__proto__', 'toString', 4], cls: 'god', packs: [1, 'pro', 'pro', '<x>'] })
  assert.deepEqual([w.xp, w.keys, w.classes, w.cls, w.packs], [5, 0, ['brawler', 'chef'], 'brawler', ['pro']])
  assert.equal(act(p, { do: 'class', id: 'toString' }, now), 'unknown')
  assert.equal(act(p, { do: 'pack', id: 'constructor' }, now), 'unknown')
})
test('every price is Cash, and nothing names premium currency', () => {
  const all = JSON.stringify([CLASSES, PACKS, EVENTS, WEAPONS, POWERUPS, COSMETICS, KEY_PRICE])
  assert.ok(!/gem|robux|\bR\$|€|£/i.test(all))
  for (const c of Object.values(CLASSES)) assert.ok(Number.isInteger(c.price) && c.price >= 0)
})
test('class bonuses, and a class is changed only in the hub', () => {
  assert.equal(hitBonus('brawler', { k: 'f' }), 1.05)
  assert.equal(hitBonus('chef', { k: 'w', o: 'pan' }), 1.1)
  assert.equal(hitBonus('chef', { k: 'w', o: 'guitar' }), 1)
  assert.equal(hitBonus('pitcher', { k: 't', o: 'plate' }), 1.1)
  assert.equal(hitBonus(undefined, { k: 'f' }), 1)
  let t = now
  const V = new Venue({ send: () => {}, save: () => {} }, { seed: 1, now: () => t })
  const prof = newProfile(now)
  prof.cash = 20000
  V.join('a', { profile: prof })
  V.message('a', 'act', { do: 'class', id: 'bouncer' })
  assert.deepEqual([prof.cls, prof.cash, maxHp(prof)], ['bouncer', 14000, 220])
  V.message('a', 'start', { map: 'restaurant', level: 0, size: 1 })
  assert.equal(V.player('a').hp, 220)
  V.message('a', 'act', { do: 'class', id: 'brawler' })
  assert.equal(prof.cls, 'bouncer')
  // The Landlord's 8% add up even for one $ at a time.
  prof.cls = 'landlord'
  const s = V.seats.get('a').place
  const before = prof.cash
  for (let i = 0; i < 100; i++) s.cash(V.player('a'), 1)
  assert.equal(prof.cash - before, 216) // 8% more, and alone everything pays double
  // The first way back gives a key, once. A double tap opens one crate.
  prof.stats.kos = 1
  V.message('a', 'home')
  assert.equal(prof.keys, 1)
  prof.keys = 5
  V.message('a', 'act', { do: 'crate' })
  V.message('a', 'act', { do: 'crate' })
  assert.equal(prof.keys, 4)
  t += 500
  V.message('a', 'act', { do: 'crate' })
  assert.equal(prof.keys, 3)
  V.message('a', 'start', { map: 'restaurant', level: 0, size: 1 })
  V.message('a', 'home')
  assert.equal(prof.keys, 3)
})
