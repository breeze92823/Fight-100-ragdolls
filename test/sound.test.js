import assert from 'node:assert/strict'
import test from 'node:test'
import { make, NAMES, stem, STEMS } from '../src/audio/synth.js'

const ok = (x, n) => {
  let m = 0
  for (const v of x) {
    if (!Number.isFinite(v)) assert.fail(n + ' is not a number')
    m = Math.max(m, Math.abs(v))
  }
  assert.ok(m > 0.05 && m <= 1.001, `${n} peak ${m}`)
}
test('every sound renders, is audible and never clips', () => NAMES.forEach((n) => ok(make(n), n)))
test('every material has four impact variations', () => {
  for (const m of ['glass', 'metal', 'wood', 'plastic', 'food', 'ceramic', 'body']) for (let v = 0; v < 4; v++) assert.ok(NAMES.includes(`i_${m}${v}`))
})
test('all layers of a song have the same length', () => {
  for (const t in STEMS) assert.equal(new Set(STEMS[t].map((p) => (ok(stem(t, p), t + p), stem(t, p).length))).size, 1, t)
})
