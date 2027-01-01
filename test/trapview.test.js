import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { MAP_DATA } from '../src/shared/maps/index.js'

const MACHINES = Object.values(MAP_DATA).flatMap((m) => m.floors.flatMap((f) => f.machines))

// The yellow outline is drawn round every machine the player looks at: a missing size stops the picture.
test('every kind of machine has an outline', () => {
  const src = readFileSync(new URL('../src/game/traps.js', import.meta.url), 'utf8')
  const sizes = src.match(/const size = \{([^}]+)\}/)[1]
  for (const k of new Set(MACHINES.map((m) => m.k))) assert.ok(new RegExp(`\\b${k}: \\[`).test(sizes), k)
})
