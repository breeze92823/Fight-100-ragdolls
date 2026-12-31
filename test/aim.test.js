import assert from 'node:assert/strict'
import test from 'node:test'
import { aimScore, drift, turnsAway } from '../src/fight/aim.js'

test('a close ragdoll beside the crosshair does not take the aim from a far one', () => {
  assert.ok(aimScore(0.02, 8, 0.16) < aimScore(0.32, 1, 0.16))
  assert.equal(aimScore(0.42, 1, 0.16), Infinity)
})
test('under the crosshair the nearest ragdoll is meant', () => assert.ok(aimScore(0.15, 1.2, 0.16) < aimScore(0.01, 6, 0.16)))
test('a slow turn away stops the help, a trembling thumb or a turn towards it does not', () => {
  let slow = 0
  let shaky = 0
  for (let i = 0; i < 20; i++) (slow = drift(slow, 0.0046, 1 / 60)), (shaky = drift(shaky, i % 2 ? 0.0046 : -0.0046, 1 / 60))
  assert.ok(turnsAway(slow, -0.2))
  assert.ok(!turnsAway(slow, 0.2))
  assert.ok(!turnsAway(shaky, -0.2) && !turnsAway(shaky, 0.2))
})
