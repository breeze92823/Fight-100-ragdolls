// node scripts/sees.mjs school [floor]   Which rooms can be seen from which, through doors, openings and
// glass: samples points in every room and looks along straight lines. Paste the result into the map.
import { MAP_DATA } from '../src/shared/maps/index.js'
const [, , id = 'school', floor = 0] = process.argv
const L = (MAP_DATA[id] ?? (await import(`../src/shared/maps/${id}.js`))[id.toUpperCase()]).floors[floor]
const pts = (r) => { const o = []; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) o.push([r.x0 + 0.3 + ((r.x1 - r.x0 - 0.6) * i) / 8, r.z0 + 0.3 + ((r.z1 - r.z0 - 0.6) * j) / 8]); return o }
const open = (w, v) => w.gaps.some((g) => g[2] !== 'backdoor' && g[2] !== 'entrance' && g[3] < 1.7 && g[4] > 1.7 && v > g[0] && v < g[1])
const clear = (a, b) => L.walls.every((w) => {
  const [p, q, s, t] = w.axis === 'x' ? [a[1], b[1], a[0], b[0]] : [a[0], b[0], a[1], b[1]]
  if ((p - w.at) * (q - w.at) >= 0) return true
  const v = s + ((t - s) * (w.at - p)) / (q - p)
  return v < w.a || v > w.b || open(w, v)
})
for (const r of L.rooms) console.log(`  ${r.id}: [${L.rooms.filter((q) => q !== r && pts(r).some((a) => pts(q).some((b) => clear(a, b)))).map((q) => `'${q.id}'`).join(', ')}],`)
