import test from 'node:test'
import assert from 'node:assert/strict'
import { MAP_DATA } from '../src/shared/maps/index.js'
import { OBJ_IDS, OBJ } from '../src/shared/objects.js'
import { NEWS, newsDue, newsMaps, newsSeen } from '../src/ui/news.js'

test('the news is shown once per update, also without storage', () => {
  assert.equal(newsDue(), true)
  newsSeen()
  assert.equal(newsDue(), false)
})
test('what the news promises is true', () => {
  assert.deepEqual(newsMaps().map((m) => m.id), ['school', 'tower'])
  assert.equal(NEWS.maps.reduce((n, m) => n + MAP_DATA[m.id].bosses.length, 0), Number(NEWS.lines[0].split(' ')[0]))
  assert.equal(OBJ_IDS.filter((id) => OBJ[id].map && !OBJ[id].piece).length, Number(NEWS.lines[1].split(' ')[0]))
  assert.ok(!/gem|robux/i.test(JSON.stringify(NEWS)))
})
