import assert from 'node:assert/strict'
import test from 'node:test'
import { run } from '../scripts/sim-run.mjs'

for (const seed of [1, 2, 3]) test(`the automatic player clears the restaurant from 100 to 0 (seed ${seed})`, () => {
  const r = run('average', seed)
  assert.ok(r.done, `stuck at ${r.left}`)
  assert.equal(r.done.kos, 100)
  assert.equal(Object.keys(r.boss).length, 10)
  assert.ok(r.min > 40 && r.min < 110, r.min + ' min')
})
test('the Night Shift can be cleared too', () => assert.ok(run('good', 9, 1).done))
