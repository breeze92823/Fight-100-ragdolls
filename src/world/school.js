// How the School looks: bright halls, squeaky floors, and the view of a playing field.
import { detail } from './kit.js'
import { FIXTURES as R, makeSky } from './restaurant.js'

const PI = Math.PI
const H = PI / 2
const RED = '#e0201f'
const WHITE = '#f6f4ef'
const STEEL = '#c3ccd6'
const DARK = '#262b36'
const WOOD = '#b87a42'
const LWOOD = '#d9a566'
const DWOOD = '#7a4a28'
const GOLD = '#f3bf33'
const S = { gloss: 0.55 }
const M = { gloss: 0.9 }

const BASE = { lower: '#4fa39a', groove: '#459087', rail: WHITE, upper: '#f3ecd8', h: 1.3, ceil: '#f0f0ea', ceil2: '#d5d8d6' }
const STYLE = {
  hall: { ...BASE, floor: ['#dfe6ea', '#cfd9df'], tile: 1.5, joint: '#b3c0c8', lower: '#3f7fb5', groove: '#366f9f' },
  lab: { ...BASE, lower: '#7fb7a4', groove: '#70a693', floor: ['#dfeee8', '#cfe3da'], tile: 1, joint: '#b5cdc3' },
  class: { ...BASE, lower: '#e2a94e', groove: '#d09a42', floor: ['#d3a468', '#c8975b'], tile: 0.5, joint: '#a5773f', planks: true },
  library: { ...BASE, lower: '#7a4a28', groove: '#693e20', rail: GOLD, upper: '#e9dcc0', floor: ['#8a4b4b', '#814545'], tile: 3, joint: '#6b3737' },
  head: { ...BASE, lower: '#5a3420', groove: '#472818', rail: GOLD, upper: '#5f6fa8', h: 1.45, ceil: '#5b3b29', ceil2: '#4a2f20', floor: ['#4f5f95', '#49588b'], tile: 3, joint: '#3b4874' },
  wash: { lower: '#f1f6f8', groove: '#cfe0e6', rail: '#e88a2f', upper: '#ffe3c2', h: 1.7, ceil: '#e9f0f2', ceil2: '#d6e2e6', floor: ['#f2f5f6', '#f0b878'], tile: 0.6, joint: '#c9d3d8' },
  janitor: { lower: '#8a7f74', groove: '#7a6f65', rail: '#6b6058', upper: '#b5aa9c', h: 1.4, ceil: '#6d675f', ceil2: '#5d5850', floor: ['#9c9a95', '#93918c'], tile: 3, joint: '#7c7a76' },
  canteen: { ...BASE, lower: '#e8735a', groove: '#d4654d', floor: ['#f5e6c8', '#9fd0c5'], tile: 1.2, joint: '#c9bfa5' },
  gym: { ...BASE, lower: '#2f5fa8', groove: '#28539a', h: 2, upper: '#e9edf2', floor: ['#dca45c', '#d39a52'], tile: 0.5, joint: '#a9763a', planks: true },
  show: { ...BASE, lower: '#5b2a3a', groove: '#4d2230', upper: '#3a2340', ceil: '#2a1d33', ceil2: '#21162a', floor: ['#8a5a34', '#7f5230'], tile: 0.5, joint: '#5f3b20', planks: true },
}
const cabinet = (k, w, d, h, body, top) => {
  k.box(w, h - 0.06, d, body, { y: (h - 0.06) / 2, r: 0.01, ...S }), k.box(w + 0.08, 0.06, d + 0.08, top, { y: h - 0.03, r: 0.012, ...M })
  const n = Math.max(1, Math.round(w / 1.0))
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) k.box(w / n - 0.08, h - 0.3, 0.02, '#cfe0dc', { x: -w / 2 + (i + 0.5) * (w / n), y: h / 2, z: s * (d / 2 + 0.005), r: 0.008, ...S })
}
const FIXTURES = {
  ...R,
  labbench(k, w, d, h, f) {
    cabinet(k, w, d, h, '#8fb9ac', '#2c3440')
    for (const x of [-2, 0, 2]) {
      k.cyl(0.02, 0.02, 0.28, STEEL, { x, y: h + 0.14, z: 0.2, seg: 8, ...M }), k.cyl(0.015, 0.015, 0.14, STEEL, { x, y: h + 0.27, z: 0.27, rx: H, seg: 8, ...M })
      if (f.gas) k.cyl(0.03, 0.03, 0.05, '#ffd23d', { x: x + 0.3, y: h + 0.03, z: 0.35, seg: 8 }), k.cone(0.03, 0.1, '#58b8ff', { x: x + 0.3, y: h + 0.11, z: 0.35, seg: 7, glow: 1 })
    }
  },
  chemicals(k, w, d, h) {
    for (const z of [-d / 2 + 0.03, 0, d / 2 - 0.03]) k.box(w, h, 0.05, '#e6ecef', { y: h / 2, z, ...S })
    k.box(0.04, h, d, '#dfe6ea', { x: -w / 2 + 0.02, y: h / 2 })
    for (const y of [0.06, 0.5, 0.97, 1.47, 2.06]) k.box(w, 0.045, d, '#e6ecef', { y, ...S })
    const c = ['#6be03a', '#ff8a1f', '#c07bff', '#58b8ff', '#ffd23d']
    for (let i = 0; i < 9; i++) k.cyl(0.07, 0.07, 0.24, c[i % 5], { x: -0.12, y: 0.65 + (i > 5 ? -0.46 : 0), z: -1.7 + (i % 6) * 0.68, seg: 10, gloss: 1 })
    k.box(0.02, 0.3, 0.3, '#ffd23d', { x: w / 2, y: 0.3, z: 0, rx: PI / 4 })
  },
  tdesk(k, w, d, h) {
    k.box(w, 0.06, d, LWOOD, { y: h - 0.03, r: 0.015, ...S }), k.box(w - 0.1, h - 0.1, 0.05, WOOD, { y: (h - 0.1) / 2, z: d / 2 - 0.08, ...S })
    for (const s of [-1, 1]) k.box(0.5, h - 0.08, d - 0.12, WOOD, { x: s * (w / 2 - 0.3), y: (h - 0.08) / 2, r: 0.012, ...S })
    k.ball(0.055, '#e0262b', { x: 0.9, y: h + 0.05, z: 0.1, seg: 10, gloss: 0.8 }), k.rod([0.9, h + 0.1, 0.1], [0.91, h + 0.14, 0.1], 0.006, DWOOD)
  },
  cupboard(k, w, d, h) {
    k.box(w, h, d, LWOOD, { y: h / 2, r: 0.015, ...S })
    for (const s of [-1, 1]) k.box(0.03, h - 0.14, d / 2 - 0.05, WOOD, { x: -w / 2, y: h / 2, z: (s * d) / 4, r: 0.01, ...S }), k.ball(0.03, GOLD, { x: -w / 2 - 0.03, y: 1, z: s * 0.1, seg: 7, gloss: 1 })
  },
  lending(k, w, d, h) {
    k.box(w, h - 0.05, d, DWOOD, { y: (h - 0.05) / 2, r: 0.02, ...S }), k.box(w + 0.1, 0.06, d + 0.1, LWOOD, { y: h - 0.03, r: 0.015, ...M })
    for (let i = 0; i < 4; i++) k.box(0.62, 0.66, 0.02, WOOD, { x: -1.2 + i * 0.8, y: 0.46, z: d / 2 + 0.005, r: 0.01, ...S })
  },
  boiler(k, w, d, h) {
    k.cyl(0.85, 0.85, h - 0.3, '#c2542a', { y: h / 2, seg: 24, ...M }), k.ball(0.85, '#c2542a', { y: h - 0.2, s: [1, 0.35, 1], seg: 20, ...M })
    for (const y of [0.5, 1.2, 1.9]) k.ring(0.86, 0.03, GOLD, { y, rx: H, seg: 26, ...M })
    k.cyl(0.24, 0.24, 0.08, WHITE, { x: 0.84, y: 1.5, rz: H, seg: 20 }), k.box(0.02, 0.18, 0.025, RED, { x: 0.9, y: 1.54, rx: 0.6 })
    k.box(0.1, 0.45, 0.55, DARK, { x: 0.8, y: 0.62, r: 0.02 }), k.box(0.03, 0.25, 0.35, '#ff8a2e', { x: 0.86, y: 0.62, glow: 1 })
    k.rod([0, h, 0], [0, 4.9, 0], 0.16, '#8fa0b0', M), k.rod([-0.6, 1.9, -0.5], [-0.6, 4.9, -0.5], 0.07, '#8fa0b0', M)
  },
  workbench(k, w, d, h) {
    k.box(w, 0.08, d, WOOD, { y: h - 0.04, r: 0.01, ...S })
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.09, h - 0.08, 0.09, DWOOD, { x: x * (w / 2 - 0.1), y: (h - 0.08) / 2, z: z * (d / 2 - 0.08) })
    k.box(w - 0.3, 0.04, d - 0.2, DWOOD, { y: 0.25 }), k.box(0.24, 0.18, 0.2, '#4b6b8a', { x: w / 2 - 0.3, y: h + 0.09, r: 0.02, ...M })
  },
  longtable(k, w, d, h) {
    k.box(w, 0.06, 0.9, '#f5f1e4', { y: h - 0.03, r: 0.02, ...M }), k.box(w + 0.02, 0.03, 0.92, RED, { y: h - 0.05, r: 0.01 })
    for (const s of [-1, 1]) {
      k.box(w, 0.06, 0.34, '#3f9b8a', { y: 0.44, z: s * (d / 2 - 0.2), r: 0.02, ...S })
      for (const x of [-1, 1]) k.rod([x * (w / 2 - 0.5), h - 0.05, 0], [x * (w / 2 - 0.5), 0, s * 0.5], 0.03, STEEL, M), k.rod([x * (w / 2 - 0.5), 0.42, s * (d / 2 - 0.2)], [x * (w / 2 - 0.5), 0.2, 0], 0.022, STEEL, M)
    }
  },
  serving(k, w, d, h) {
    k.box(w, h - 0.06, d, '#e8735a', { y: (h - 0.06) / 2, r: 0.015, ...S }), k.box(w + 0.06, 0.06, d + 0.12, STEEL, { y: h - 0.03, r: 0.01, ...M })
    for (let i = 0; i < 9; i++) k.box(0.7, 0.5, 0.02, i % 2 ? '#f5e6c8' : '#9fd0c5', { x: -4 + i, y: 0.5, z: -d / 2 - 0.005, r: 0.01, ...S })
    for (const x of [-3, 0, 3]) k.rod([x, h, 0.25], [x, h + 0.5, 0.25], 0.02, STEEL, M)
    k.box(w - 1, 0.02, 0.5, '#cfeefa', { y: h + 0.5, z: 0.05, rx: -0.25, clear: true, gloss: 1 })
  },
  folding(k, w, d, h) {
    for (let i = 0; i < 3; i++) {
      const y = 0.43 * (i + 1)
      k.box(w, 0.07, 0.5, LWOOD, { y: y - 0.04, z: 0.55 - i * 0.53, r: 0.01, ...S }), k.box(w, 0.38, 0.04, '#2f5fa8', { y: y - 0.24, z: 0.78 - i * 0.53 })
    }
    for (const s of [-1, 1]) k.box(0.06, h, d, '#4b5568', { x: s * (w / 2), y: h / 2, ...S })
    k.box(1.2, 0.2, 0.05, '#ffd23d', { y: 0.2, z: 0.81 })
  },
  ballrack(k, w, d, h) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod([x * (w / 2 - 0.04), 0, z * (d / 2 - 0.06)], [x * (w / 2 - 0.04), h, z * (d / 2 - 0.06)], 0.02, STEEL, M)
    for (const y of [0.45, 0.95]) for (const z of [-0.14, 0.14]) k.rod([-w / 2, y, z], [w / 2, y, z], 0.016, STEEL, M)
  },
  weights(k, w, d, h) {
    for (const s of [-1, 1]) k.box(w, 0.06, 0.06, DARK, { y: 0.03, z: s * (d / 2 - 0.1) }), k.box(0.06, h, 0.06, DARK, { y: h / 2, z: s * (d / 2 - 0.1) })
    for (const y of [0.4, 0.85]) k.box(0.4, 0.04, d - 0.1, '#4b5568', { y, rz: -0.12, ...S })
  },
  cannon(k) {
    k.box(1.0, 0.3, 1.0, '#2f5fa8', { y: 0.25, r: 0.05, ...S })
    for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) k.cyl(0.14, 0.14, 0.1, DARK, { x, y: 0.14, z, rz: H, seg: 14 })
    k.cyl(0.26, 0.34, 0.9, '#e0262b', { y: 0.85, z: -0.25, rx: -1.15, seg: 20, ...M }), k.ring(0.28, 0.04, GOLD, { y: 1.03, z: -0.66, rx: 0.42, seg: 20, ...M })
    k.cyl(0.36, 0.22, 0.45, STEEL, { y: 1.15, z: 0.2, seg: 18, open: true, ...M })
    for (const [x, z] of [[-0.12, 0.15], [0.12, 0.25], [0, 0.05]]) k.ball(0.13, '#e2462f', { x, y: 1.38, z, seg: 10 })
  },
  drumriser(k, w, d) {
    k.box(w, 0.03, d, '#a02c33', { y: 0.015, r: 0.005 })
  },
}

function details(k) {
  // Hall: a yellow line on the floor, clocks, a banner
  k.hall.box(50, 0.006, 0.12, '#ffd23d', { y: 0.004, z: -4, gloss: 0.5 })
  for (const x of [-9, 10.5]) k.hall.cyl(0.02, 0.02, 0.9, STEEL, { x, y: 4.5, z: -4, seg: 6 })
  for (const [r, x, z, ry] of [['hall', -12.9, -6.84, 0], ['class', 0.84, -15, -H], ['gym', 20.3, -0.84, 0]]) k[r].at(x, 3, z, ry, () => (k[r].cyl(0.26, 0.26, 0.05, WHITE, { rx: H, seg: 22 }), k[r].ring(0.26, 0.025, DARK, { z: 0.02, seg: 22 }), k[r].box(0.02, 0.17, 0.01, DARK, { y: 0.07, z: 0.035 }), k[r].box(0.02, 0.12, 0.01, RED, { x: 0.05, y: 0.02, z: 0.037, rz: -1.1 })))
  const few = detail.low ? 2 : 1 // phones: every second small thing
  for (let i = 0; i < 22; i += few) k.hall.cone(0.16, 0.3, ['#e8604c', '#ffd23d', '#4fa39a', '#4f9be0'][i % 4], { x: -25 + i * 2.38, y: 4.25, z: -6.75, rx: PI, s: [1, 1, 0.1], seg: 4, shade: 0 })
  // Lights
  const lamps = { hall: [-23, -15, -2, 5, 14, 22].map((x) => [x, -4]), lab: [[-23, -15], [-17, -15], [-23, -10], [-17, -10]], class: [[-9.5, -15], [-2.5, -15], [-9.5, -10], [-2.5, -10]], library: [[4.5, -12], [11.5, -12]], head: [[21, -13]], wash: [[-21, 1], [-21, 6]], janitor: [[-21, 12.5]], canteen: [[-13, 3], [-4, 3], [-13, 11], [-4, 11]], gym: [[6, 3], [15, 4], [6, 13], [15, 13]] }
  for (const r in lamps) for (const [x, z] of lamps[r]) k[r].box(1.5, 0.06, 0.4, '#fffdf2', { x, y: 4.95, z, glow: 1 })
  // Classroom and lab walls: letters, the table of elements
  for (let i = 0; i < 9; i++) k.class.box(0.5, 0.42, 0.02, ['#e8604c', '#ffd23d', '#63b86a', '#4f9be0'][i % 4], { x: -11.6 + i * 1.28, y: 3.55, z: -18.84, rz: (i % 2 ? 1 : -1) * 0.05 })
  if (!detail.low) for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) if (j > 0 || i === 0 || i === 8) k.lab.box(0.24, 0.22, 0.02, ['#ff9a8a', '#ffd98a', '#a8e08a', '#8ac6ff', '#d0a8ff'][(i + j) % 5], { x: -13.16, y: 3.2 - j * 0.26, z: -16.4 + i * 0.28, ry: -H, s: [1, 1, 1] })
  // Sports hall: lines on the floor, ropes from the ceiling, wall bars
  const g = k.gym
  const line = (x, z, w, d) => g.box(w, 0.006, d, '#ffffff', { x, y: 0.004, z, gloss: 0.6 })
  line(11, 0.4, 17, 0.07), line(11, 14.4, 17, 0.07), line(2.5, 7.4, 0.07, 14), line(19.5, 7.4, 0.07, 14), line(11, 7.4, 17, 0.07)
  g.ring(2, 0.035, RED, { x: 11, y: 0.006, z: 7.4, rx: H, s: [1, 1, 0.1], seg: 36, ts: 4 })
  for (const x of [16.9, 17.5, 18.1]) g.cyl(0.03, 0.03, 1.1, '#d9b779', { x, y: 4.45, z: 11, seg: 6 })
  for (let i = 0; i < 9; i++) g.rod([1.22, 0.5 + i * 0.3, 4.9], [1.22, 0.5 + i * 0.3, 6.3], 0.02, LWOOD)
  for (const z of [4.9, 5.6, 6.3]) g.box(0.08, 3, 0.06, WOOD, { x: 1.18, y: 1.6, z })
  // Stage: steps, curtains gathered at the sides, backdrop with stars
  const t = k.show
  const len = 18
  g.box(0.64, 0.3, len, '#5f3b20', { x: 20.68, y: 0.15, z: 8, r: 0.01 }), g.box(0.05, 0.06, len, GOLD, { x: 20.36, y: 0.28, z: 8, ...M })
  t.box(0.04, 0.3, len, '#5f3b20', { x: 21, y: 0.45, z: 8 }), t.box(0.07, 0.07, len, GOLD, { x: 21, y: 0.57, z: 8, ...M })
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) t.cyl(0.13, 0.17, 3.9 - i * 0.1, i % 2 ? '#7a2fa0' : '#8c3ab5', { x: 21.5, y: 2.6, z: 8 + s * (8.7 - i * 0.26), seg: 9, gloss: 0.25 })
  for (let i = 0; i < 11; i++) t.cyl(0.8, 0.8, 0.12, i % 2 ? '#7a2fa0' : '#8c3ab5', { x: 21.45, y: 4.55, z: 0 + i * 1.6, rz: H, s: [0.6, 1, 1], seg: 16, gloss: 0.25 })
  for (let i = 0; i < 24; i += few) t.box(0.06 + (i % 2) * 0.05, 4.2, 0.72 * few, i % 2 ? '#2a3f7a' : '#243669', { x: 26.78, y: 2.7, z: -0.7 + i * 0.75, r: 0.02 })
  for (let i = 0; i < 30; i += few) t.at(26.68, 1.6 + ((i * 37) % 27) / 10, -0.4 + ((i * 53) % 170) / 10, -H, () => t.plane(0.16, 0.16, '#ffe08a', { glow: 0.9, rz: PI / 4 }))
  t.box(0.12, 0.12, len, DARK, { x: 21.95, y: 4.75, z: 8 })
  // Head's office carpet
  const o = k.head
  for (const [w, d, c, y] of [[7.6, 5.6, GOLD, 0.004], [7.2, 5.2, '#7a2433', 0.006], [5.8, 3.8, GOLD, 0.008], [5.5, 3.5, '#7a2433', 0.01]]) o.box(w, 0.01, d, c, { x: 21.5, y, z: -13.4, r: 0.002, gloss: 0 })
}
// The playing field and the street, seen through the windows and the entrance
function outside(k) {
  const few = detail.low ? 2 : 1
  k.plane(200, 200, '#7cc464', { x: 0, y: -0.09, z: 0, rx: -H })
  k.plane(16, 9, '#8d99a6', { x: -35, y: -0.05, z: -4, rx: -H }), k.plane(7, 60, '#6f7b88', { x: -45, y: -0.04, z: -4, rx: -H })
  for (let i = 0; i < 9; i++) k.plane(0.18, 3, '#ffe08a', { x: -45, y: -0.03, z: -32 + i * 7, rx: -H })
  const bus = (x, z) => k.at(x, 0, z, 0, () => {
    k.box(2.6, 2.4, 8.5, '#ffb81f', { y: 1.7, r: 0.25, gloss: 0.9 }), k.box(2.64, 0.75, 7.2, '#bfe6f7', { y: 2.15, r: 0.05, gloss: 1 }), k.box(2.66, 0.12, 8.5, DARK, { y: 1.35 })
    for (const sx of [-1, 1]) for (const sz of [-2.8, 2.8]) k.cyl(0.5, 0.5, 0.3, DARK, { x: sx * 1.2, y: 0.5, z: sz, rz: H, seg: 16 })
  })
  bus(-41, 6), bus(-41, -15)
  for (let i = 0; i < 12; i += few) k.at(-36 + i * 7, 0, -38 - (i % 3) * 5, 0, () => (k.cyl(0.35, 0.5, 3, '#8a5a34', { y: 1.5, seg: 7 }), k.ball(2.7, i % 2 ? '#5fae4a' : '#74c05a', { y: 4.8, seg: 9 })))
  for (const x of [-6, 6]) k.rod([x, 0, -30], [x, 3.4, -30], 0.08, WHITE)
  k.rod([-6, 3.4, -30], [6, 3.4, -30], 0.08, WHITE)
}
const light = (sky, ground, h, sun, s, e = 1) => [sky, ground, h, sun, s, e]
export const LOOK = {
  styles: STYLE, fixtures: FIXTURES, details, outside, sky: makeSky, trim: { head: DWOOD, library: DWOOD },
  views: ['hall', 'lab', 'class', 'head', 'gym', 'canteen', 'library'],
  mood: {
    hall: light('#f6faff', '#8d9aa6', 1.75, '#fff3de', 1.45), lab: light('#f0fff8', '#8fb0a4', 1.75, '#fffbe8', 1.35), class: light('#fff8e8', '#a8937a', 1.75, '#ffecc4', 1.6), library: light('#fff0dc', '#8d7360', 1.6, '#ffdcaa', 1.5, 1.02),
    head: light('#ffeeda', '#7a6a80', 1.75, '#ffd9a4', 1.6, 1.03), wash: light('#fbffff', '#b0a594', 1.75, '#fff8ea', 1.2, 0.98), janitor: light('#f6ead6', '#857a6c', 1.5, '#ffd9a0', 1.35, 0.98), canteen: light('#fff8ec', '#a08f84', 1.75, '#ffeccf', 1.5), gym: light('#fbfdff', '#a98f6c', 1.8, '#fff3da', 1.55), show: light('#ffe4f4', '#5f4566', 1.45, '#ffc8a0', 2.0, 1.03),
  },
  steam: { room: 'canteen', at: [-9, 15, 15], spots: [-12, -10.7, -9.3, -7.9].map((x) => [x, 1.3, 16.2]) },
  loops: (room, near, alive, calm) => ({ chatter: 0.4 * alive * calm * (['canteen', 'hall', 'class'].includes(room) ? 1 : 0.35), sizzle: 0.45 * near(-7, 16, 12), hum: 0.35 * near(-25, 15, 9), drip: room === 'wash' ? 0.5 : 0, wind: 0 }),
  lock: { at: [-20, -13], air: [-26.6, -18.6, 13.2, 11.2], mist: [-26.6, -18.6, 13.2, 11.2], color: [0.62, 1, 0.45] },
  fry: [-5.3, 16],
}
