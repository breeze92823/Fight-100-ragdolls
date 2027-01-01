// Every text and picture of the hub on one 1024 x 1024 canvas, every sign in one mesh (one draw call),
// and the four leaderboards on a second canvas that can be drawn again.
import { MAPS } from '../shared/maps.js'
import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'

const FONT = 'Mont, sans-serif'
const PX = 92 // canvas pixels per metre

export function words(x, text, cx, cy, maxW, px, o = {}) {
  x.save()
  x.translate(cx, cy)
  if (o.lean) x.transform(1, 0, -o.lean, 1, 0, 0)
  x.textAlign = o.align ?? 'center'
  x.textBaseline = 'middle'
  x.lineJoin = 'round'
  do x.font = `${o.weight ?? 900} ${px}px ${FONT}`
  while (x.measureText(text).width > maxW && (px -= 2) > 9)
  if (o.stroke) (x.strokeStyle = o.stroke), (x.lineWidth = px * (o.line ?? 0.2)), x.strokeText(text, 0, px * 0.05)
  x.fillStyle = o.fill ?? '#fff'
  x.fillText(text, 0, px * 0.05)
  x.restore()
}
const INK = '#12141d'
const panel = (x, w, h, border) => {
  x.fillStyle = INK
  x.beginPath()
  x.roundRect(4, 4, w - 8, h - 8, 12)
  x.fill()
  x.lineWidth = 7
  x.strokeStyle = border
  x.stroke()
}
// The next map that is not open yet, or the newest one when all are: a tower at sunset, or a school. No
// date, no promise.
function nextMap(x, w, h) {
  const next = MAPS.find((m) => !m.ready)
  const g = x.createLinearGradient(0, 0, 0, h)
  g.addColorStop(0, '#3d2a6b')
  g.addColorStop(0.55, '#d8583f')
  g.addColorStop(1, '#ffb347')
  x.fillStyle = g
  x.fillRect(0, 0, w, h)
  x.fillStyle = '#2a1a3c'
  const school = next?.id === 'school'
  for (const [a, b, c, d] of school ? [[0.04, 0.5, 0.92, 0.5], [0.14, 0.3, 0.14, 0.3], [0.72, 0.36, 0.2, 0.2]] : [[0.02, 0.62, 0.18, 0.4], [0.1, 0.5, 0.1, 0.5], [0.24, 0.66, 0.14, 0.4], [0.7, 0.26, 0.2, 0.74], [0.77, 0.08, 0.06, 0.2], [0.9, 0.56, 0.09, 0.44]]) x.fillRect(a * w, b * h, c * w, d * h)
  x.fillStyle = '#ffd98a'
  for (let i = 0; i < 9; i++) x.fillRect((0.05 + (i % 3) * 0.07 + (i > 5 ? 0.7 : 0)) * w, (0.58 + ((i * 7) % 3) * 0.1) * h, 0.03 * w, 0.045 * h)
  // The shadow: round shoulders, two lights for eyes
  x.fillStyle = '#0e0b18'
  x.beginPath()
  x.ellipse(w * 0.55, h * 0.46, w * 0.085, h * 0.17, 0, 0, 7)
  x.ellipse(w * 0.55, h * 0.92, w * 0.19, h * 0.34, 0, 0, 7)
  x.fill()
  x.fillStyle = '#ff4552'
  for (const s of [-1, 1]) x.beginPath(), x.arc(w * (0.55 + s * 0.03), h * 0.43, h * 0.022, 0, 7), x.fill()
  words(x, next ? 'NEXT MAP' : 'NEW MAP', w / 2, h * 0.17, w * 0.8, h * 0.17, { stroke: INK, lean: 0.12 })
  words(x, next ? next.name : MAPS.at(-1).name, w / 2, h * 0.86, w * 0.86, h * 0.19, { fill: '#ffd23d', stroke: INK, lean: 0.12 })
}
const CELLS = {
  play: [3.3, 1, (x, w, h) => (panel(x, w, h, '#45f58d'), words(x, 'PLAY', w / 2, h / 2, w * 0.8, h * 0.62, { lean: 0.14 }))],
  setup: [3.3, 1, (x, w, h) => (panel(x, w, h, '#ff4552'), words(x, 'SETTING UP', w / 2, h / 2, w * 0.86, h * 0.5, { lean: 0.14 }))],
  join: [3.3, 1, (x, w, h) => (panel(x, w, h, '#45f58d'), words(x, 'JOIN!', w / 2, h / 2, w * 0.8, h * 0.62, { lean: 0.14, fill: '#45f58d' }))],
  crate: [3.8, 0.72, (x, w, h) => words(x, 'CLASS CRATE', w / 2, h / 2, w * 0.95, h * 0.8, { fill: '#ffb52e', stroke: INK })],
  showcase: [3.6, 0.72, (x, w, h) => words(x, 'THE LANDLORD', w / 2, h / 2, w * 0.95, h * 0.74, { fill: '#6fe07a', stroke: INK })],
  class: [4.4, 0.86, (x, w, h) => words(x, 'YOUR CLASS', w / 2, h / 2, w * 0.95, h * 0.92, { stroke: INK, lean: 0.1 })],
  weapons: [4.4, 1.25, (x, w, h) => (words(x, 'WEAPONS', w / 2, h * 0.36, w * 0.95, h * 0.7, { lean: 0.1 }), words(x, 'PICK A WEAPON', w / 2, h * 0.86, w * 0.7, h * 0.23, { fill: '#cfe4ff' }))],
  spin: [3.9, 2.1, (x, w, h) => (words(x, 'DAILY', w / 2, h * 0.27, w * 0.96, h * 0.52, { fill: '#45f58d', stroke: INK, lean: 0.16, line: 0.14 }), words(x, 'SPIN', w / 2, h * 0.75, w * 0.96, h * 0.56, { fill: '#45f58d', stroke: INK, lean: 0.16, line: 0.14 }))],
  shop: [3.4, 1.35, (x, w, h) => words(x, 'SHOP', w / 2, h / 2, w * 0.95, h * 0.94, { fill: '#ff3d7a', stroke: INK, lean: 0.1, line: 0.16 })],
  winter: [3.6, 0.72, (x, w, h) => words(x, 'WINTER BUNDLE', w / 2, h / 2, w * 0.95, h * 0.74, { fill: '#8fe0ff', stroke: INK })],
  packs: [2.6, 0.78, (x, w, h) => words(x, 'PACKS', w / 2, h / 2, w * 0.95, h * 0.86, { fill: '#ff7cf0', stroke: INK })],
  q: [0.85, 0.85, (x, w, h) => ((x.fillStyle = '#e06a12'), x.fillRect(0, 0, w, h), words(x, '?', w / 2, h / 2, w, h * 0.92, { fill: '#ffe04a', stroke: '#7a3300', line: 0.12 }))],
  week: [1.9, 0.62, (x, w, h) => (panel(x, w, h, '#ffc531'), words(x, 'WEEK NO. 1', w / 2, h / 2, w * 0.84, h * 0.5, { fill: '#ffd23d' }))],
  map: [2.9, 1.75, nextMap],
}

// Quads that show a part of a canvas: [x, y, z, angle, width, height, u0, v0, u1, v1]
function quads(list, material) {
  const pos = new Float32Array(list.length * 12)
  const uv = new Float32Array(list.length * 8)
  const idx = []
  list.forEach(([x, y, z, a, w, h, u0, v0, u1, v1], i) => {
    ;[[-1, -1, u0, v1], [1, -1, u1, v1], [1, 1, u1, v0], [-1, 1, u0, v0]].forEach(([sx, sy, u, v], k) => {
      pos.set([x + (Math.cos(a) * sx * w) / 2, y + (sy * h) / 2, z - (Math.sin(a) * sx * w) / 2], (i * 4 + k) * 3)
      uv.set([u, 1 - v], (i * 4 + k) * 2)
    })
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3)
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(pos, 3))
  g.setAttribute('uv', new BufferAttribute(uv, 2))
  g.setIndex(idx)
  const m = new Mesh(g, material)
  m.matrixAutoUpdate = false
  return m
}
function texture(c) {
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

// list: [cell, x, y, z, angle, scale = 1, both sides = false]
export function buildSigns(list) {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const x = c.getContext('2d')
  const at = {}
  let px = 0
  let py = 0
  let row = 0
  for (const [id, [w, h, draw]] of Object.entries(CELLS).sort((a, b) => b[1][1] - a[1][1])) {
    const W = Math.round(w * PX)
    const H = Math.round(h * PX)
    if (px + W > 1024) (px = 0), (py += row + 6), (row = 0)
    if (py + H > 1024) throw new Error('hub signs: canvas full at ' + id)
    x.save()
    x.translate(px, py)
    x.beginPath()
    x.rect(0, 0, W, H)
    x.clip()
    draw(x, W, H)
    x.restore()
    at[id] = [px / 1024, py / 1024, (px + W) / 1024, (py + H) / 1024]
    px += W + 6
    row = Math.max(row, H)
  }
  const q = []
  for (const [id, sx, sy, sz, a, s = 1, both] of list) {
    const [w, h] = CELLS[id]
    q.push([sx, sy, sz, a, w * s, h * s, ...at[id]])
    if (both) q.push([sx - Math.sin(a) * 0.03, sy, sz - Math.cos(a) * 0.03, a + Math.PI, w * s, h * s, ...at[id]])
  }
  const m = quads(q, new MeshBasicMaterial({ map: texture(c), alphaTest: 0.45, toneMapped: false, fog: false }))
  m.name = 'signs'
  // Another picture of the same size on sign number i
  m.swap = (i, id) => {
    const [u0, v0, u1, v1] = at[id]
    const uv = m.geometry.attributes.uv
    ;[[u0, v1], [u1, v1], [u1, v0], [u0, v0]].forEach(([u, v], k) => uv.setXY(i * 4 + k, u, 1 - v))
    uv.needsUpdate = true
  }
  return m
}

// The leaderboards, and the name under the statue. draw({ kos: [{ name, score }], ... }) may be called whenever new numbers arrive.
export const BOARD_TITLES = { kos: 'KNOCKOUTS', week: 'THIS WEEK', teeth: 'TEETH', fastest: 'FASTEST' }
export function buildBoards(places, plate) {
  const W = 400
  const H = 512
  const ids = places.map((p) => p.id)
  const c = document.createElement('canvas')
  c.width = W * 2
  const P = 96 // the strip for the plate
  c.height = H * 2 + P
  const x = c.getContext('2d')
  const t = texture(c)
  const draw = (data = {}) => {
    ids.forEach((id, i) => {
      x.save()
      x.translate((i % 2) * W, Math.floor(i / 2) * H)
      x.fillStyle = '#141a2b'
      x.fillRect(0, 0, W, H)
      x.fillStyle = '#ffc531'
      x.fillRect(0, 0, W, 74)
      words(x, BOARD_TITLES[id], W / 2, 38, W * 0.88, 50, { fill: '#1a1408' })
      const rows = data[id]?.slice(0, 8) ?? []
      for (let r = 0; r < 8; r++) {
        x.fillStyle = r % 2 ? '#1b2338' : '#222c46'
        x.fillRect(10, 86 + r * 52, W - 20, 47)
        const e = rows[r]
        words(x, `#${r + 1}`, 20, 110 + r * 52, 60, 24, { align: 'left', fill: ['#ffd23d', '#dfe6f2', '#ff9a4d'][r] ?? '#8b97b5' })
        if (e) words(x, e.name, 76, 110 + r * 52, 190, 24, { align: 'left' }), words(x, e.score, W - 22, 110 + r * 52, 110, 24, { align: 'right', fill: '#ffd23d' })
      }
      if (!rows.length) {
        x.fillStyle = 'rgba(12, 16, 28, 0.72)'
        x.fillRect(10, 86, W - 20, H - 96)
        words(x, 'NO SCORES YET', W / 2, H / 2 + 20, W * 0.8, 42, { fill: '#cfd9f0' })
        words(x, 'Be the first!', W / 2, H / 2 + 66, W * 0.8, 26, { fill: '#8b97b5', weight: 800 })
      }
      x.restore()
    })
    x.fillStyle = INK
    x.fillRect(0, H * 2, W * 2, P)
    x.strokeStyle = '#ffc531'
    x.lineWidth = 8
    x.strokeRect(5, H * 2 + 5, W * 2 - 10, P - 10)
    words(x, data.week?.[0]?.name.toUpperCase() ?? 'THIS COULD BE YOU', W, H * 2 + P / 2, W * 1.8, 58, { fill: '#ffd23d' })
    t.needsUpdate = true
  }
  draw()
  const v = H / c.height
  const m = quads([...places.map((p, i) => [p.x, p.y, p.z, p.a, p.w, p.h, (i % 2) / 2, Math.floor(i / 2) * v, (i % 2) / 2 + 0.5, (Math.floor(i / 2) + 1) * v]), [plate.x, plate.y, plate.z, plate.a, plate.w, plate.h, 0, 2 * v, 1, 1]], new MeshBasicMaterial({ map: t, toneMapped: false, fog: false }))
  m.name = 'boards'
  return { mesh: m, draw }
}
