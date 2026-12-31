import assert from 'node:assert/strict'
import { test } from 'node:test'
import { GIFT_AFTER } from '../src/shared/balance.js'
import { act, DAY, newProfile, newRun } from '../src/shared/economy.js'
import { HUB_STANDS } from '../src/shared/hubLayout.js'
import { badges, nextStep } from '../src/ui/nextstep.js'

const now = 20_000 * DAY + 5
test('the next step follows what the player can really do, one thing at a time', () => {
  const p = newProfile(now)
  const ids = []
  const step = () => (ids.push(nextStep(p, now).id), nextStep(p, now))
  assert.equal(step().tile, 'play') // a new player only hears about PLAY
  p.stats.kos = 3
  p.run.normals = 87
  p.keys = 1
  assert.equal(step().to, 'crate')
  p.keys = 0
  assert.deepEqual(step().open, ['star', 'daily'])
  act(p, { do: 'daily' }, now)
  p.gift.t = GIFT_AFTER
  step()
  act(p, { do: 'gift' }, now)
  assert.equal(step().to, 'spin')
  for (let i = 0; i < 3; i++) act(p, { do: 'spin' }, now, () => 0)
  p.cash = 8000
  assert.match(step().text.join(''), /FREEZE RAY/)
  assert.equal(nextStep(p, now, new Set(['buy-freezeray'])).id, 'on') // looked at: not again
  p.cash = 0
  assert.match(step().text.join(''), /97 LEFT/)
  p.run = newRun()
  step()
  assert.deepEqual(ids, ['first', 'key', 'daily', 'gift', 'spin', 'buy-freezeray', 'on', 'new'])
})
test('a badge shows only while there is something to collect', () => {
  const p = newProfile(now)
  assert.deepEqual(badges(p, now), { star: true, gift: false })
  act(p, { do: 'daily' }, now)
  act(p, { do: 'spin' }, now, () => 0)
  assert.deepEqual(badges(p, now), { star: false, gift: false })
  assert.equal(badges(p, now + DAY).star, true)
  p.gift.t = GIFT_AFTER
  assert.equal(badges(p, now).gift, true)
})
test('every place a hint leads to exists', () => {
  for (const id of ['spin', 'weapons', 'crate']) assert.ok(HUB_STANDS.some((s) => s.id === id && s.ring && s.open), id)
})
