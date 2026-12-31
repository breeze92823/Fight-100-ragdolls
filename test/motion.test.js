import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { carry, gait } from '../src/dolls/motion.js'
import { Frame, J, solve } from '../src/dolls/parts.js'
import { OBJ } from '../src/shared/objects.js'

const doll = () => ({ cyc: 0, gw: 1, dirX: 0, dirZ: 1, bob: 0, shuffle: 0, frame: new Frame(), scale: 1, itemP: new Vector3(), itemQ: new Quaternion() })
const sole = (F, shin, out) => out.set(0, -0.48, 0).applyQuaternion(F.q[shin]).add(F.p[shin])

for (const [name, speed, run] of [['walking', 1.35, 0], ['jogging', 2.8, 0.5], ['running', 4, 1]]) test(`${name}: the standing foot stays where it is`, () => {
  const d = doll()
  const P = new Float32Array(33)
  const dt = 1 / 60
  const was = [new Vector3(), new Vector3()]
  const now = new Vector3()
  let z = 0
  let slip = 0
  let n = 0
  let high = 0
  for (let i = 0; i < 400; i++) {
    z += speed * dt
    gait(d, P, dt, speed * dt, 0, 1, run, 0, 0, 0)
    solve(d.frame, 0, 0, z, 0, 1, P, { y: P[30] + d.bob, rx: 0, rz: 0 })
    ;[J.shinL, J.shinR].forEach((s, k) => {
      sole(d.frame, s, now)
      const p = (d.cyc + k * 0.5) % 1
      const on = 0.62 - run * 0.24
      if (i > 60 && p > 0.06 && p < on - 0.03) (slip += Math.abs(now.z - was[k].z) / dt), n++, assert.ok(now.y < 0.07, `foot ${now.y.toFixed(2)} m up while standing`)
      if (p > on) high = Math.max(high, now.y)
      was[k].copy(now)
    })
  }
  assert.ok(slip / n < speed * 0.12, `slides at ${(slip / n).toFixed(2)} of ${speed} m/s`)
  assert.ok(high > 0.06, 'the other foot is lifted')
})
test('both hands are on the chair, before, during and after a blow', () => {
  for (const id of ['chair', 'crate', 'stool', 'table']) {
    const d = doll()
    const P = new Float32Array(33)
    const t = { d: OBJ[id], h: OBJ[id].size[1] / 2 }
    const hand = new Vector3()
    for (let i = 0; i < 160; i++) {
      if (i === 60) d.atk = { t: 0, w: 0.8 }
      if (d.atk) d.atk.t += 1 / 60
      if (d.atk?.t > 1.3) d.atk = null
      solve(d.frame, 0, 0, 0, 0, 1, P, { y: 0, rx: 0, rz: 0 })
      carry(d, t, 1 / 60)
      if (i < 30) continue
      for (const f of [J.foreL, J.foreR]) {
        hand.set(0, -0.34, 0).applyQuaternion(d.frame.q[f]).add(d.frame.p[f]).sub(d.itemP).applyQuaternion(d.itemQ.clone().invert())
        const [w, h] = t.d.size
        assert.ok(Math.abs(hand.x) < w / 2 + 0.16 && Math.abs(hand.y) < h / 2 + 0.16, `${id} ${i}: hand ${hand.toArray().map((x) => x.toFixed(2))}`)
      }
    }
    assert.ok(Number.isFinite(d.itemP.y))
  }
})
