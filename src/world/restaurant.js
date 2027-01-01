// How the Restaurant looks: colours of its rooms, its furniture, the stage, the car park, light and sounds.
import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry } from 'three'
import { RESTAURANT } from '../shared/maps/restaurant.js'
import { rng } from '../shared/rng.js'
import { mapSteps } from './build.js'

const STAGE_H = 0.6
const PI = Math.PI
const H = PI / 2
const RED = '#e0201f'
const DRED = '#a30f14'
const WHITE = '#f6f4ef'
const STEEL = '#c3ccd6'
const DARK = '#262b36'
const GOLD = '#f3bf33'
const S = { gloss: 0.55 }
const M = { gloss: 0.9 }

// How each room is finished. lower/upper wall colours, rail, floor tiles (two tones + size), ceiling.
const DINER = { lower: '#1f5668', groove: '#174452', rail: WHITE, upper: '#e9e1d3', h: 1.25, ceil: '#2b4a80', ceil2: '#1f3866' }
const STYLE = {
  dining: { ...DINER, floor: ['#8fafbd', '#7899a9'], tile: 1.5, joint: '#5f8090' },
  party: { ...DINER, floor: ['#dccdd3', '#cbaebb'], tile: 1.25, joint: '#cdb3bf' },
  stage: { ...DINER, floor: ['#c98d4e', '#bd7f42'], tile: 0.5, joint: '#8a5a2c', planks: true },
  corridor: { ...DINER, floor: ['#a9c3cf', '#9bb8c6'], tile: 1.5, joint: '#7593a3' },
  kitchen: { ...DINER, upper: '#dfe3e2', floor: ['#a9c3d0', '#a0bbc9'], tile: 0.8, joint: '#8fb0c2' },
  freezer: { lower: '#a9d4ea', groove: '#8fc0da', rail: '#e8f7ff', upper: '#c6e6f5', h: 5, ceil: '#7fb0cc', ceil2: '#739fba', floor: ['#cfeefa', '#bfe4f4'], tile: 2, joint: '#a3d2e6', icy: true },
  store: { lower: '#8a7f74', groove: '#7a6f65', rail: '#6b6058', upper: '#b5aa9c', h: 1.4, ceil: '#6d675f', ceil2: '#5d5850', floor: ['#9c9a95', '#93918c'], tile: 3, joint: '#7c7a76' },
  toilets: { lower: '#f1f6f8', groove: '#cfe0e6', rail: '#2f8f95', upper: '#bfe0e2', h: 1.7, ceil: '#e9f0f2', ceil2: '#d6e2e6', floor: ['#dfe9ec', '#5fb0b5'], tile: 0.6, joint: '#aac4ca' },
  office: { lower: '#5a3420', groove: '#472818', rail: GOLD, upper: '#3f8a68', h: 1.45, ceil: '#5b3b29', ceil2: '#4a2f20', floor: ['#9c3238', '#942d34'], tile: 3, joint: '#7e161d' },
  gym: { ...DINER, floor: ['#c4dbe6', '#b2ccd9'], tile: 1.5, joint: '#8fb0c2' },
}

// --- Furniture --------------------------------------------------------------------------------------------
const cabinet = (k, w, d, h, o = {}) => {
  // Pale blue steel counters with handles and red knobs, as in the kitchen references.
  k.box(w, h - 0.05, d, '#a9bfd6', { y: (h - 0.05) / 2, r: 0.01, ...S })
  k.box(w + 0.06, 0.06, d + 0.08, '#d6e3ee', { y: h - 0.03, r: 0.015, ...M })
  k.box(w - 0.02, 0.1, d - 0.1, '#1d2a44', { y: 0.05, z: 0 })
  const n = Math.max(1, Math.round(w / 0.8))
  for (const s of o.both ? [-1, 1] : [1]) for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n)
    k.box(w / n - 0.06, h - 0.28, 0.03, '#bccfe2', { x, y: h / 2 + 0.01, z: s * (d / 2 + 0.005), r: 0.01, ...S })
    k.box(w / n - 0.4, 0.045, 0.04, WHITE, { x, y: h - 0.24, z: s * (d / 2 + 0.03), r: 0.012 })
  }
}
export const FIXTURES = {
  counter(k, w, d, h) {
    k.box(w, h - 0.06, d, RED, { y: (h - 0.06) / 2, r: 0.02, gloss: 0.8 })
    for (const s of [-1, 1]) for (const [y, t, c] of [[0.62, 0.11, '#15171d'], [0.42, 0.11, '#15171d'], [0.7, 0.025, WHITE], [0.52, 0.025, WHITE], [0.34, 0.025, WHITE]]) k.box(w + 0.02, t, 0.02, c, { y, z: s * (d / 2 + 0.006), r: 0.004, ...S })
    k.box(w + 0.16, 0.09, d + 0.2, '#fbfaf6', { y: h - 0.045, r: 0.035, gloss: 0.9 })
    k.box(w, 0.12, d + 0.04, DARK, { y: 0.06 })
  },
  backbar(k, w, d, h) {
    cabinet(k, w, d, h)
    for (let i = 0; i < 3; i++) k.at(-3.6 + i * 3.4, h, 0, 0, () => {
      k.box(0.55, 0.5, 0.4, STEEL, { y: 0.27, r: 0.03, ...M }) // drink machines
      for (const x of [-0.15, 0, 0.15]) k.box(0.07, 0.12, 0.05, ['#e0201f', '#ffa21f', '#7ac23a'][Math.round((x + 0.15) / 0.15)], { x, y: 0.36, z: 0.2 })
      k.box(0.45, 0.03, 0.12, DARK, { y: 0.05, z: 0.2 })
    })
  },
  booth(k, w, d) {
    for (const s of [-1, 1]) k.at(s * (w / 2 - 0.42), 0, 0, s > 0 ? PI : 0, () => {
      k.box(0.7, 0.16, d - 0.04, DARK, { x: 0.06, y: 0.08 })
      for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) k.plane(d / 12, 0.075, (i + j) % 2 ? WHITE : '#15171d', { x: 0.42, z: -d / 2 + (i + 0.5) * (d / 12), y: 0.055 + j * 0.075, ry: H })
      k.box(0.74, 0.3, d, RED, { x: 0.06, y: 0.34, r: 0.05, gloss: 0.7 })
      k.box(0.24, 0.72, d, RED, { x: -0.24, y: 0.76, r: 0.05, gloss: 0.7 })
      for (let i = 0; i < 4; i++) k.box(0.025, 0.5, 0.012, DRED, { x: -0.115, y: 0.78, z: -d / 2 + (i + 1) * (d / 5), r: 0.004 })
      k.box(0.28, 0.09, d + 0.04, WHITE, { x: -0.24, y: 1.13, r: 0.04, ...S })
      for (const z of [-1, 1]) k.box(0.3, 1.12, 0.05, WHITE, { x: -0.24, y: 0.56, z: z * (d / 2 + 0.005), r: 0.02, ...S }), k.box(0.72, 0.42, 0.04, WHITE, { x: 0.08, y: 0.25, z: z * (d / 2 + 0.005), r: 0.02, ...S })
    })
    k.lathe([[0, 0], [0.24, 0], [0.24, 0.02], [0.06, 0.06], [0.05, 0.72]], WHITE, S)
    k.box(0.95, 0.06, d - 0.06, '#fbfaf6', { y: 0.75, r: 0.028, gloss: 0.85 })
    k.box(0.96, 0.02, d - 0.05, STEEL, { y: 0.735, ...M })
  },
  boothwall(k, w, d, h) {
    k.box(w, h, d, '#e2cf96', { y: h / 2, r: 0.12, gloss: 0.4 })
    k.box(w + 0.04, 0.09, d + 0.04, WHITE, { y: h, r: 0.04, ...S })
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) k.box(0.02, h - 0.2, 0.03, '#cdb877', { x: s * (w / 2), z: -d / 2 + (i + 0.5) * (d / 7), y: h / 2, r: 0.008 })
  },
  partytable(k, w, d, h) {
    k.box(w, 0.06, d, '#fbfaf6', { y: h - 0.03, r: 0.025, gloss: 0.8 })
    k.box(w + 0.02, 0.025, d + 0.02, STEEL, { y: h - 0.05, ...M })
    for (const s of [-1, 0, 1]) k.at(s * (w / 2 - 0.7), 0, 0, 0, () => {
      k.cyl(0.06, 0.07, h - 0.1, WHITE, { y: h / 2, ...S })
      k.box(0.09, 0.05, d - 0.3, WHITE, { y: 0.045, ...S })
      for (const q of [-1, 1]) k.ball(0.045, RED, { y: 0.04, z: q * (d / 2 - 0.15), s: [1, 0.7, 1] })
    })
    for (let i = 0; i < 40; i++) k.box(0.05, 0.004, 0.03, ['#ffb3d9', '#8fe0ff', '#fff0a8', '#c7f2c0'][i % 4], { x: Math.sin(i * 12.9) * (w / 2 - 0.2), z: Math.cos(i * 78.2) * (d / 2 - 0.12), y: h + 0.002, ry: i, r: 0.001 })
  },
  balloons(k) {
    const c = ['#5fe39a', '#5fe39a', '#f07ae8', '#f6ea6a']
    c.forEach((col, i) => {
      const x = Math.sin(i * 1.7) * 0.34
      const z = Math.cos(i * 1.7) * 0.34
      const y = 2.5 + (i % 3) * 0.34
      k.ball(0.27, col, { x, y, z, s: [1, 1.1, 1], clear: true, gloss: 1, seg: 16 })
      k.ball(0.03, col, { x: x * 0.95, y: y - 0.3, z: z * 0.95, seg: 6 })
      k.rod([0, 0.12, 0], [x * 0.95, y - 0.3, z * 0.95], 0.006, WHITE, { seg: 4 })
    })
    k.box(0.2, 0.2, 0.2, '#ffd23d', { y: 0.1, ...S })
  },
  riser(k, w, d, h) {
    k.box(w, h, d, '#3b2a22', { y: h / 2 - 0.01 })
    k.box(w + 0.02, 0.05, d + 0.02, GOLD, { y: h - 0.03, ...M })
    k.box(w - 0.06, 0.02, d - 0.06, DRED, { y: h, gloss: 0.05 })
  },
  amp(k, w, d, h) {
    k.box(w, h, d, '#23262e', { y: h / 2, r: 0.03 })
    k.box(0.02, h * 0.62, d - 0.12, '#565d6a', { x: -w / 2, y: h * 0.38, r: 0.004 })
    k.box(0.03, 0.16, d - 0.12, '#c9b27a', { x: -w / 2, y: h * 0.84, r: 0.006 })
    for (let i = 0; i < 6; i++) k.cyl(0.022, 0.022, 0.03, DARK, { x: -w / 2 - 0.02, y: h * 0.84, z: -d / 2 + 0.18 + i * 0.14, rz: H, seg: 8 })
  },
  stove(k, w, d, h) {
    cabinet(k, w, d, h)
    k.box(w - 0.1, 0.05, d - 0.12, '#1d222c', { y: h + 0.015, ...S })
    k.box(w, 0.5, 0.08, '#20263a', { y: h + 0.25, z: -d / 2 + 0.05, ...S })
    const n = Math.round(w / 0.9)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i + 0.5) * (w / n)
      k.cyl(0.24, 0.24, 0.012, '#ff8b1f', { x, y: h + 0.045, z: 0.1, seg: 20, glow: 1 })
      k.ring(0.25, 0.018, '#3a414e', { x, y: h + 0.05, z: 0.1, rx: H, seg: 18 })
      k.ball(0.045, RED, { x, y: h - 0.13, z: d / 2 + 0.05, seg: 8, gloss: 0.8 })
      if (i % 2) k.cyl(0.13, 0.13, 0.02, '#f1f3f6', { x, y: h + 0.27, z: -d / 2 + 0.1, rx: H, seg: 16 }), k.cyl(0.05, 0.05, 0.03, RED, { x, y: h + 0.27, z: -d / 2 + 0.105, rx: H, seg: 12 })
    }
  },
  fryer(k, w, d, h) {
    cabinet(k, w, d, h)
    for (const s of [-1, 1]) {
      k.box(0.8, 0.09, 0.7, '#eef3f8', { x: s * 0.52, y: h + 0.02, r: 0.02, ...M })
      k.box(0.66, 0.02, 0.54, '#e0a52e', { x: s * 0.52, y: h + 0.07, gloss: 1 })
    }
    k.box(w, 0.5, 0.08, '#20263a', { y: h + 0.25, z: -d / 2 + 0.05, ...S })
  },
  kcounter: (k, w, d, h) => cabinet(k, w, d, h),
  hood(k, w, d, h) {
    k.box(w, 0.3, d, '#93add0', { y: 0.15, r: 0.02, ...S })
    k.box(w + 0.02, 0.06, d + 0.02, RED, { y: 0.02, ...S })
    k.box(w - 0.6, h - 0.3, d - 0.7, '#a6bddb', { y: 0.3 + (h - 0.3) / 2, z: -0.3, r: 0.03, ...S })
    for (let i = 0; i < 3; i++) k.cyl(0.28, 0.28, 1.4, '#b9cde4', { x: -w / 3 + (i * w) / 3, y: h + 0.6, z: -0.3, seg: 16, ...S })
    for (let i = 0; i < 6; i++) k.box(1.1, 0.03, 0.5, '#fff6da', { x: -w / 2 + 1 + i * ((w - 2) / 5), y: -0.02, z: 0.1, glow: 0.8 })
  },
  prep(k, w, d, h) {
    cabinet(k, w, d, h, { both: true })
    k.box(w + 0.08, 0.05, d + 0.1, RED, { y: h - 0.09, ...S })
    for (let i = 0; i < 16; i++) k.box(0.16, 0.006, 0.1, '#fdf8ea', { x: Math.sin(i * 7.1) * (w / 2 - 0.4), z: Math.cos(i * 3.3) * (d / 2 - 0.25), y: h + 0.002, ry: i, r: 0.002 })
  },
  passcounter: (k, w, d, h) => k.at(0, 0, 0, PI, () => cabinet(k, w, d, h)),
  lockers(k, w, d, h) {
    const n = 5
    for (let i = 0; i < n; i++) {
      const z = -d / 2 + (i + 0.5) * (d / n)
      k.box(w, h, d / n - 0.02, '#9fb8d6', { y: h / 2, z, r: 0.015, ...S })
      k.box(0.03, h - 0.25, d / n - 0.12, '#adc4de', { x: w / 2, y: h / 2, z, r: 0.01, ...S })
      k.box(0.04, 0.12, 0.34, WHITE, { x: w / 2 + 0.01, y: h * 0.78, z, r: 0.015 })
      k.box(0.05, 0.16, 0.03, DARK, { x: w / 2 + 0.015, y: h * 0.45, z: z + 0.2 })
    }
    k.box(w + 0.03, 0.08, d, '#1d2a44', { y: 0.04 })
    k.box(w + 0.12, 0.09, d + 0.08, '#bcd0e6', { y: h + 0.03, ...S })
  },
  fridge(k, w, d, h) {
    k.box(w, h, d, '#dbe4ee', { y: h / 2, r: 0.04, ...S })
    for (const s of [-1, 1]) k.box(0.04, h - 0.2, d / 2 - 0.05, '#e9f0f7', { x: -w / 2, y: h / 2, z: (s * d) / 4, r: 0.015, ...S }), k.box(0.05, 0.6, 0.04, RED, { x: -w / 2 - 0.03, y: h * 0.52, z: s * 0.08, r: 0.015 })
    k.box(0.03, 0.08, 0.3, '#7dffb0', { x: -w / 2 - 0.02, y: h - 0.2, glow: 0.7 })
  },
  ksink(k, w, d, h) {
    k.at(0, 0, 0, -H, () => (cabinet(k, d, w, h), k.box(d - 0.5, 0.05, w - 0.35, '#8fa3b5', { y: h + 0.005, ...M }), k.cyl(0.025, 0.03, 0.35, STEEL, { y: h + 0.18, z: -0.3, ...M }), k.rod([0, h + 0.35, -0.3], [0, h + 0.3, -0.02], 0.02, STEEL, M)))
  },
  frack(k, w, d, h) {
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.05, h, 0.05, '#dff3fc', { x: x * (w / 2 - 0.03), z: z * (d / 2 - 0.03), y: h / 2, ...M })
    for (const y of [0.12, 0.93, 1.48]) k.box(w, 0.04, d, '#e8f7ff', { y, ...M }), k.box(w - 0.2, 0.05, 0.05, '#ffffff', { y: y - 0.03, z: d / 2, gloss: 1 })
    const n = Math.floor(w / 0.5)
    for (let i = 0; i < n; i++) k.box(0.36, 0.28, 0.5, ['#ffffff', '#58b8ff', '#ff8ea0'][i % 3], { x: -w / 2 + 0.3 + i * 0.48, y: 0.29, r: 0.02 })
    for (let i = 0; i < n * 2; i++) k.cone(0.03, 0.12 + (i % 3) * 0.05, '#dff6ff', { x: -w / 2 + 0.15 + i * 0.25, y: 0.86, z: d / 2 - 0.01, rx: PI, seg: 5, gloss: 1 })
  },
  chest(k, w, d, h) {
    k.box(w, h - 0.06, d, '#eaf4fb', { y: (h - 0.06) / 2, r: 0.05, ...S })
    k.box(w - 0.08, 0.05, d - 0.08, '#bfeaff', { y: h - 0.03, gloss: 1 })
    k.box(0.03, 0.3, d - 0.6, '#58b8ff', { x: -w / 2, y: 0.5 })
  },
  meatrail(k, w) {
    k.box(w, 0.07, 0.1, STEEL, { ...M })
    for (const s of [-1, 0, 1]) k.cyl(0.02, 0.02, 1.8, STEEL, { x: s * (w / 2 - 0.2), y: 0.9, seg: 6, ...M })
  },
  pallet(k, w, d) {
    for (const x of [-1, 0, 1]) k.box(0.1, 0.09, d, '#a8773f', { x: x * (w / 2 - 0.1), y: 0.045 })
    for (let i = 0; i < 5; i++) k.box(w, 0.035, d / 5 - 0.05, '#c9955a', { y: 0.11, z: -d / 2 + (i + 0.5) * (d / 5), r: 0.005 })
  },
  rack(k, w, d, h) {
    for (const z of [-1, 0, 1]) for (const x of [-1, 1]) k.box(0.05, h, 0.05, '#c2542a', { x: x * (w / 2 - 0.03), z: z * (d / 2 - 0.03), y: h / 2, ...S })
    for (const y of [0.42, 0.97, 1.56, 2.14]) k.box(w, 0.045, d, '#8f9dad', { y, ...S })
    for (let i = 0; i < 5; i++) k.box(0.5, 0.36, 0.55, ['#c99a63', '#d8b27e'][i % 2], { y: 2.35, z: -d / 2 + 0.45 + i * 0.85, ry: (i % 3) * 0.1 })
  },
  bench(k, w, d, h) {
    k.box(w, 0.07, d, '#c9955a', { y: h - 0.035, r: 0.02 })
    for (const s of [-1, 1]) k.box(w - 0.1, h - 0.07, 0.07, DARK, { y: (h - 0.07) / 2, z: s * (d / 2 - 0.25) })
  },
  noticeboard(k, w, d, h) {
    k.box(0.05, h, d, '#c48a4d', { y: h / 2, gloss: 0 })
    for (const s of [-1, 1]) k.box(0.07, 0.07, d + 0.06, '#7a4a28', { y: h / 2 + (s * h) / 2 }), k.box(0.07, h, 0.07, '#7a4a28', { y: h / 2, z: (s * d) / 2 })
    for (let i = 0; i < 7; i++) k.box(0.02, 0.3, 0.24, ['#fffdf4', '#fff0a8', '#b9ecff', '#ffb3d9'][i % 4], { x: 0.03, y: 0.35 + (i % 2) * 0.48, z: -0.78 + i * 0.26, rx: (i % 3) * 0.08 - 0.08, r: 0.002 }), k.ball(0.018, RED, { x: 0.05, y: 0.46 + (i % 2) * 0.48, z: -0.78 + i * 0.26, seg: 6 })
  },
  cubicle(k, w, d, h, f) {
    for (const s of f.n === 3 ? [-1, 1] : [-1]) k.box(w, h - 0.2, 0.05, '#3aa0a8', { y: 0.2 + (h - 0.2) / 2, z: (s * d) / 2, r: 0.01, ...S }), k.box(0.05, 0.2, 0.05, STEEL, { x: w / 2 - 0.1, y: 0.1, z: (s * d) / 2, ...M })
    for (const s of [-1, 1]) k.box(0.05, h - 0.1, (d - 0.9) / 2, '#3aa0a8', { x: w / 2 + 0.02, y: 0.1 + h / 2, z: s * (0.45 + (d - 0.9) / 4), r: 0.01, ...S })
    k.box(0.05, 0.12, d, WHITE, { x: w / 2 + 0.02, y: h - 0.02 })
    k.box(0.05, 0.02, 0.02, STEEL, { x: -w / 2 + 0.1, y: 1.0, z: 0.62 })
  },
  vanity(k, w, d, h) {
    k.box(w - 0.12, 0.1, d, '#46b4bb', { x: 0.06, y: h - 0.12, r: 0.02, ...S })
    k.box(w - 0.3, h - 0.18, d - 0.3, '#2f8f95', { x: 0.14, y: (h - 0.18) / 2, ...S })
  },
  desk(k, w, d, h) {
    k.box(w, 0.06, d, '#8a5330', { y: h - 0.03, r: 0.02, ...S })
    k.box(w - 0.14, 0.012, d - 0.14, '#2f7f5a', { y: h + 0.002, gloss: 0.1 })
    for (const [x, z, a, b] of [[0, 1, w - 0.1, 0.02], [0, -1, w - 0.1, 0.02]]) k.box(a, 0.016, b, GOLD, { x, y: h + 0.003, z: z * (d / 2 - 0.06), ...M })
    for (const s of [-1, 1]) {
      k.box(0.95, h - 0.06, d - 0.1, '#7a4727', { x: s * (w / 2 - 0.52), y: (h - 0.06) / 2, r: 0.015, ...S })
      for (let i = 0; i < 3; i++) for (const q of [-1, 1]) k.box(0.8, 0.19, 0.03, '#94592f', { x: s * (w / 2 - 0.52), y: 0.16 + i * 0.23, z: q * (d / 2 - 0.045), r: 0.012, ...S }), k.box(0.34, 0.035, 0.04, GOLD, { x: s * (w / 2 - 0.52), y: 0.17 + i * 0.23, z: q * (d / 2 - 0.02), ...M })
    }
    k.box(w - 1.9, h - 0.25, 0.05, '#7a4727', { y: h / 2 + 0.08, z: 0.2 })
    k.box(0.6, 0.012, 0.42, '#fffdf4', { x: -0.1, y: h + 0.01, z: 0.3, ry: 0.1, r: 0.002 })
  },
  bookshelf(k, w, d, h) {
    k.box(w, h, 0.06, '#5a3420', { y: h / 2, z: -d / 2 + 0.03 })
    for (const s of [-1, 0, 1]) k.box(0.09, h, d, '#7a4727', { x: s * (w / 2 - 0.045), y: h / 2, ...S })
    const R = rng(77)
    for (let r = 0; r < 5; r++) {
      const y = 0.08 + r * 0.6
      k.box(w, 0.07, d, '#7a4727', { y: Math.min(y, h - 0.04), ...S })
      if (r > 3) break
      let x = -w / 2 + 0.12
      while (x < w / 2 - 0.16) {
        const bw = 0.05 + R() * 0.05
        const bh = 0.32 + R() * 0.14
        if (Math.abs(x) > 0.08 && R() < 0.9) k.box(bw, bh, 0.3, ['#c9302a', '#2f7fd6', '#ffc93d', '#3f9b4a', '#8c3fd6', '#e8d9b0', '#d86a2a'][Math.floor(R() * 7)], { x: x + bw / 2, y: y + 0.035 + bh / 2, z: 0.02, r: 0.006, shade: 0.05 })
        x += bw + 0.006
      }
    }
  },
  cabinets(k, w, d, h) {
    for (let i = 0; i < 3; i++) k.at(-w / 2 + 0.4 + i * 0.8, 0, 0, 0, () => {
      k.box(0.74, h, d, '#a7b3c1', { y: h / 2, r: 0.02, ...S })
      for (const y of [0.24, 0.62, 1.2]) k.box(0.64, 0.33, 0.03, '#c0cbd6', { y, z: d / 2, r: 0.012, ...S }), k.box(0.2, 0.035, 0.05, GOLD, { y: y + 0.03, z: d / 2 + 0.03, ...M })
    })
  },
  safe(k, w, d, h) {
    k.box(w, h, d, '#3d4756', { y: h / 2, r: 0.05, ...S })
    k.at(-w / 2, h / 2, 0, -H, () => {
      k.box(d - 0.2, h - 0.2, 0.05, '#56637a', { r: 0.02, ...S })
      k.cyl(0.13, 0.13, 0.06, STEEL, { z: 0.05, rx: H, seg: 18, ...M })
      for (let i = 0; i < 3; i++) k.box(0.4, 0.03, 0.03, STEEL, { z: 0.09, rz: (i * PI) / 3, ...M })
      k.box(0.2, 0.1, 0.03, '#7dffb0', { x: 0.25, y: 0.3, z: 0.03, glow: 0.7 })
    })
  },
  panicroom(k, w, d, h) {
    k.box(w, 0.2, d, '#4a5566', { y: h, r: 0.02 })
    k.box(0.12, h, 1.0, '#56637a', { x: -w / 2, y: h / 2, z: -d / 2 + 0.5, ...S })
    k.box(0.12, h, 0.9, '#56637a', { x: -w / 2, y: h / 2, z: d / 2 - 0.45, ...S })
    k.box(0.12, 0.9, 1.6, '#56637a', { x: -w / 2, y: 0.45, z: 0.05, ...S })
    k.box(0.12, 0.9, 1.6, '#56637a', { x: -w / 2, y: h - 0.45, z: 0.05, ...S })
    k.box(0.05, 1.4, 1.6, '#aee9ff', { x: -w / 2, y: 1.6, z: 0.05, clear: true, thin: true, gloss: 1 })
    k.box(w, h, 0.12, '#56637a', { y: h / 2, z: d / 2, ...S })
    k.at(0.2, h / 2 - 0.2, d / 2 + 0.07, 0, () => {
      k.box(1.5, 2.4, 0.1, '#6d7b90', { r: 0.05, ...S })
      k.cyl(0.3, 0.3, 0.1, STEEL, { z: 0.08, rx: H, seg: 24, ...M })
      for (let i = 0; i < 4; i++) k.box(0.85, 0.05, 0.05, STEEL, { z: 0.15, rz: (i * PI) / 4, ...M })
      for (let i = 0; i < 6; i++) k.ball(0.05, '#8fa0b5', { x: (i % 2 ? 1 : -1) * 0.62, y: -0.9 + Math.floor(i / 2) * 0.9, z: 0.06, ...M })
      k.box(0.8, 0.22, 0.04, '#ffd23d', { y: 0.85, z: 0.07 })
      for (let i = 0; i < 6; i++) k.box(0.06, 0.22, 0.044, DARK, { x: -0.33 + i * 0.13, y: 0.85, z: 0.07, rz: -0.5, r: 0.002 })
    })
  },
  sofa(k, w, d) {
    k.at(0, 0, 0, PI, () => {
      k.box(w, 0.3, d - 0.1, '#6b2f22', { y: 0.27, r: 0.05, ...S })
      for (const s of [-1, 1]) k.box(w / 2 - 0.2, 0.17, d - 0.25, '#7f3a2a', { x: (s * w) / 4 - s * 0.05, y: 0.47, z: 0.05, r: 0.06, ...S }), k.box(0.22, 0.62, d, '#6b2f22', { x: s * (w / 2 - 0.11), y: 0.36, r: 0.08, ...S })
      k.box(w, 0.75, 0.22, '#6b2f22', { y: 0.55, z: -d / 2 + 0.12, r: 0.08, ...S })
    })
  },
  stand(k) {
    k.can(0.5, 0.16, '#3a4152', { up: true, seg: 26, b: 0.03, ...S })
    k.cyl(0.36, 0.36, 0.56, '#14161d', { y: 0.44, seg: 26, ...S })
    k.can(0.47, 0.13, '#3a4152', { y: 0.72, up: true, seg: 26, b: 0.03, ...S })
    k.ring(0.34, 0.05, '#ff5a1f', { y: 0.85, rx: H, s: [1, 1, 0.4], seg: 28, glow: 1 })
    k.cyl(0.3, 0.3, 0.01, '#14161d', { y: 0.855, seg: 24 })
  },
}

// --- One-off details ---------------------------------------------------------------------------------------------
function details(k) {
  const st = k.stage
  const { x1, z0, z1 } = RESTAURANT.floors[0].rooms.find((r) => r.id === 'stage')
  // Steps with gold edges, right across the front
  const len = z1 - z0
  k.party.box(0.66, STAGE_H / 2, len, '#4a2416', { x: 19.68, y: STAGE_H / 4, z: 5, r: 0.01 })
  k.party.box(0.62, 0.02, len, '#c98d4e', { x: 19.68, y: STAGE_H / 2, z: 5, r: 0.004, ...S })
  k.party.box(0.05, 0.07, len, GOLD, { x: 19.34, y: STAGE_H / 2 - 0.02, z: 5, ...M })
  st.box(0.03, STAGE_H / 2, len, '#4a2416', { x: 20.0, y: STAGE_H * 0.75, z: 5 })
  st.box(0.06, 0.08, len, GOLD, { x: 20.01, y: STAGE_H - 0.03, z: 5, ...M })
  // Star backdrop: navy folds with small gold crosses
  for (let i = 0; i < 46; i++) st.box(0.06 + (i % 2) * 0.06, 4.4, len / 46 + 0.02, i % 2 ? '#0d1a4d' : '#0a1440', { x: x1 - 0.28, y: STAGE_H + 2.2, z: z0 + (i + 0.5) * (len / 46), r: 0.02, gloss: 0.05 })
  const R = rng(12)
  for (let i = 0; i < 120; i++) {
    const s = 0.05 + R() * 0.07
    st.at(x1 - 0.36, STAGE_H + 0.5 + R() * 3.4, z0 + 1 + R() * (len - 2), -H, () => (st.plane(s, s * 0.28, '#ffe08a', { glow: 0.9 }), st.plane(s * 0.28, s, '#ffe08a', { glow: 0.9, z: 0.002 })))
  }
  // Red curtains: gathered at the sides, a scalloped pelmet on top with gold trim
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
    const z = s > 0 ? z1 - 0.25 - i * 0.24 : z0 + 0.25 + i * 0.24
    const h = 3.7 - i * 0.12
    st.cyl(0.13, 0.17 - i * 0.008, h, i % 2 ? '#c4141c' : '#dd1c22', { x: 21 + (i % 2) * 0.05, y: STAGE_H + 4.2 - h / 2, z: z + s * i * 0.02, seg: 9, gloss: 0.25 })
  }
  for (const s of [-1, 1]) st.rod([20.9, STAGE_H + 1.7, s > 0 ? z1 - 0.1 : z0 + 0.1], [20.85, STAGE_H + 1.75, s > 0 ? z1 - 2.3 : z0 + 2.3], 0.035, GOLD, M)
  for (let i = 0; i < 12; i++) {
    const z = z0 + (i + 0.5) * (len / 12)
    st.cyl(len / 24, len / 24, 0.14, i % 2 ? '#c4141c' : '#d41a20', { x: 20.85, y: 4.35, z, rz: H, s: [0.6, 1, 1], seg: 18, gloss: 0.3 })
    st.ring(len / 24, 0.035, GOLD, { x: 20.76, y: 4.35, z, ry: H, s: [1, 0.62, 1], seg: 18, arc: PI, rz: 0, rx: PI, ...M })
  }
  st.box(0.2, 0.7, len, '#d41a20', { x: 20.87, y: 4.7, z: 5, r: 0.03, gloss: 0.3 })
  // Drum hardware and the keyboard's X stand
  for (const z of [3.6, 6.4]) st.cyl(0.014, 0.016, 1.3, STEEL, { x: 24.7, y: STAGE_H + 0.87, z, seg: 7, ...M })
  for (const z of [4.1, 5.9]) st.cyl(0.02, 0.02, 0.5, STEEL, { x: 24.6, y: STAGE_H + 0.47, z, seg: 7, ...M }), st.cyl(0.18, 0.18, 0.02, STEEL, { x: 24.6, y: STAGE_H + 0.7, z, seg: 14, ...M })
  st.lathe([[0, 0], [0.18, 0], [0.18, 0.02], [0.03, 0.05], [0.03, 0.44], [0.17, 0.46], [0.18, 0.5], [0, 0.52]], DARK, { x: 25.55, y: STAGE_H + 0.22, z: 5, ...S })
  for (const s of [-1, 1]) for (const x of [22.45, 22.75]) st.rod([x, STAGE_H, 11.2 - s * 0.4], [x, STAGE_H + 0.9, 11.2 + s * 0.36], 0.022, DARK), st.ball(0.035, RED, { x, y: STAGE_H + 0.03, z: 11.2 - s * 0.4, seg: 7 })
  for (const [x, z] of [[22.25, -3.2]]) st.rod([x + 0.18, STAGE_H, z - 0.18], [x + 0.05, STAGE_H + 0.7, z], 0.014, DARK), st.rod([x + 0.18, STAGE_H, z + 0.18], [x + 0.05, STAGE_H + 0.7, z], 0.014, DARK)
  st.box(0.12, 0.12, len, DARK, { x: 20.95, y: 4.72, z: 5 })

  // Crossing bunting under the party ceiling, round lights
  const flags = ['#ffb3d9', '#b9ecff', '#fff0a8', '#c7f2c0', '#d9c8ff']
  const line = (ax, az, bx, bz, n) => {
    let last = null
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const p = [ax + (bx - ax) * t, 4.55 - Math.sin(t * PI) * 0.75, az + (bz - az) * t]
      if (last) k.party.rod(last, p, 0.006, WHITE, { seg: 4 })
      if (i && i < n) k.party.cone(0.085, 0.17, flags[i % 5], { x: p[0], y: p[1] - 0.09, z: p[2], rx: PI, ry: Math.atan2(bx - ax, bz - az) + H, s: [1, 1, 0.12], seg: 4, shade: 0 })
      last = p
    }
  }
  line(4, -5, 19.6, 13, 34)
  line(4, 14, 19.6, -5, 34)
  line(10.4, 5, 20.6, 5, 18)
  for (const [x, z] of [[12.4, -3.4], [17.4, -3.4], [12.4, 9.6], [17.4, 9.6], [15, 3]]) k.party.cyl(0.28, 0.32, 0.08, '#fffdf2', { x, y: 4.95, z, seg: 18, glow: 1 })
  for (const [r, list] of [['kitchen', [[-11, -14], [-11, -10], [-5, -10.4], [1.5, -14]]], ['corridor', [[-22, -4], [-22, 1]]], ['store', [[-24, -13], [-18, -13]]], ['toilets', [[-21, 8], [-21, 13.4]]], ['office', [[17, -12.6], [23, -12.6]]], ['freezer', [[9, -16.4], [9, -9.4]]]]) for (const [x, z] of list) k[r].box(1.2, 0.08, 0.5, r === 'office' ? GOLD : WHITE, { x, y: 4.94, z }), k[r].box(1.08, 0.06, 0.38, r === 'freezer' ? '#dff6ff' : r === 'office' ? '#ffe9b0' : '#fffdf0', { x, y: 4.9, z, glow: 1 })
  // Cords for the hanging lamps
  for (const [x, z] of [[-13.4, 9.5], [-8.8, 9.8], [-3.6, 9.2], [1.2, 8.8], [6, 9.6], [-10.2, 4.3], [-5.4, 4.3], [6.8, 3.9]]) k.dining.cyl(0.012, 0.012, 1.25, DARK, { x, y: 4.38, z, seg: 5 }), k.dining.cyl(0.07, 0.07, 0.04, WHITE, { x, y: 4.97, z })
  // Office: carpet with a gold frame and a green diamond, framed window
  const o = k.office
  o.box(8.6, 0.012, 7.2, GOLD, { x: 20.4, y: 0.004, z: -12.4, r: 0.002, gloss: 0 })
  o.box(8.2, 0.014, 6.8, '#a02c33', { x: 20.4, y: 0.005, z: -12.4, r: 0.002, gloss: 0 })
  o.box(6.6, 0.016, 5.2, GOLD, { x: 20.4, y: 0.006, z: -12.4, r: 0.002, gloss: 0 })
  o.box(6.3, 0.018, 4.9, '#a02c33', { x: 20.4, y: 0.007, z: -12.4, r: 0.002, gloss: 0 })
  o.box(1.5, 0.02, 1.5, '#2f8f5a', { x: 20.4, y: 0.008, z: -10.6, ry: PI / 4, r: 0.002, gloss: 0 })
  o.box(0.9, 0.022, 0.9, GOLD, { x: 20.4, y: 0.009, z: -10.6, ry: PI / 4, r: 0.002, gloss: 0 })
  // A round sign with our own burger mark over the counter
  k.dining.at(-4.3, 3.6, -6.84, 0, () => {
    k.dining.box(5.4, 0.9, 0.08, RED, { r: 0.04, ...S })
    k.dining.box(5.1, 0.62, 0.1, '#fff6e2', { r: 0.03, glow: 0.35 })
    'FLOPPYS'.split('').forEach((c, i) => letter(k.dining, c, -1.62 + i * 0.54, 0, 0.07, 0.4, RED))
  })
  // Toilet signs, menus over the counter
  k.dining.at(-16.86, 3.1, 13.6, H, () => (k.dining.box(1.0, 0.42, 0.05, '#2f8f95', { r: 0.03 }), k.dining.ball(0.07, WHITE, { x: -0.22, y: 0.1, z: 0.03 }), k.dining.box(0.12, 0.2, 0.03, WHITE, { x: -0.22, y: -0.07, z: 0.03 }), k.dining.ball(0.07, WHITE, { x: 0.22, y: 0.1, z: 0.03 }), k.dining.cone(0.12, 0.22, WHITE, { x: 0.22, y: -0.07, z: 0.03, s: [1, 1, 0.3] })))
}
// Plain block letters for our own signs (5x7 dots would look cheap: strokes from bars).
const STROKES = {
  F: [[0, 0.5, 0, 1], [0.5, 1, 1, 0], [0.4, 0.55, 0.8, 0]], L: [[0, 0.5, 0, 1], [0.5, 0, 1, 0]], O: [[0, 0.5, 0, 1], [1, 0.5, 0, 1], [0.5, 1, 1, 0], [0.5, 0, 1, 0]],
  P: [[0, 0.5, 0, 1], [0.5, 1, 1, 0], [0.5, 0.5, 1, 0], [1, 0.75, 0, 0.5]], Y: [[0, 0.78, 0, 0.45], [1, 0.78, 0, 0.45], [0.5, 0.55, 1, 0], [0.5, 0.27, 0, 0.55]], S: [[0.5, 1, 1, 0], [0.5, 0.5, 1, 0], [0.5, 0, 1, 0], [0, 0.75, 0, 0.5], [1, 0.25, 0, 0.5]],
}
function letter(k, c, x, y, z, h, color) {
  const w = h * 0.62
  for (const [sx, sy, lw, lh] of STROKES[c] ?? []) k.box(lw ? lw * w + 0.07 : 0.085, lh ? lh * h + 0.07 : 0.085, 0.05, color, { x: x + (sx - 0.5) * w, y: y + (sy - 0.5) * h, z, r: 0.012, ...S })
}

function carPark(k) {
  k.plane(120, 60, '#6f8296', { x: 0, y: -0.06, z: 47, rx: -H, gloss: 0.1 })
  k.box(60, 0.12, 2.6, '#cfd8de', { x: 0, y: -0.03, z: 18.6, r: 0.03 })
  k.plane(140, 40, '#8fcf6a', { x: 0, y: -0.09, z: 95, rx: -H })
  for (let i = 0; i < 12; i++) k.plane(0.12, 5, WHITE, { x: -18 + i * 3.4, y: -0.05, z: 25.5, rx: -H })
  for (let i = 0; i < 14; i++) k.plane(2, 0.16, '#ffe08a', { x: -40 + i * 6, y: -0.05, z: 35, rx: -H })
  const car = (x, z, r, c, c2) => k.at(x, 0, z, r, () => {
    k.box(1.75, 0.45, 4.6, c, { y: 0.55, r: 0.16, gloss: 0.9 })
    k.box(1.8, 0.1, 4.7, STEEL, { y: 0.42, r: 0.04, ...M })
    k.box(1.5, 0.52, 2.1, c2, { y: 0.98, z: -0.15, r: 0.2, gloss: 0.9 })
    k.box(1.53, 0.32, 1.7, '#bfe6f7', { y: 1.0, z: -0.15, r: 0.08, gloss: 1 }), k.box(1.3, 0.34, 2.13, '#bfe6f7', { y: 1.0, z: -0.15, r: 0.08, gloss: 1 })
    for (const s of [-1, 1]) k.box(0.12, 0.3, 1.5, c, { x: s * 0.8, y: 0.86, z: -1.6, rx: 0.12, r: 0.05, gloss: 0.9 }), k.ball(0.12, '#fff6cf', { x: s * 0.62, y: 0.6, z: 2.28, glow: 0.4 }), k.cone(0.09, 0.22, RED, { x: s * 0.8, y: 0.85, z: -2.36, rx: -H, glow: 0.4 })
    for (const sx of [-1, 1]) for (const sz of [-1.45, 1.4]) k.cyl(0.36, 0.36, 0.22, '#20242c', { x: sx * 0.8, y: 0.34, z: sz, rz: H, seg: 16 }), k.cyl(0.2, 0.2, 0.24, WHITE, { x: sx * 0.8, y: 0.34, z: sz, rz: H, seg: 14, ...M })
    k.box(1.2, 0.16, 0.06, STEEL, { y: 0.52, z: 2.33, ...M })
  })
  car(-15.8, 25.4, 0, '#58c7c0', WHITE)
  car(-9, 25.2, PI, '#f2a0b8', '#fff3f6')
  car(1.2, 25.6, 0, '#f1df7d', '#fff9df')
  car(8, 25.2, PI, '#7fb7ec', WHITE)
  car(14.8, 25.4, 0, '#e2574c', '#ffe9e4')
  for (const x of [-20, -7, 6, 19]) k.at(x, 0, 30.5, 0, () => {
    k.cyl(0.07, 0.11, 6, '#38465c', { y: 3, seg: 8 })
    for (const s of [-1, 1]) k.rod([0, 5.9, 0], [s * 1.1, 6.05, 0], 0.05, '#38465c'), k.lathe([[0.36, 0], [0.2, 0.16], [0, 0.2]], '#38465c', { x: s * 1.1, y: 5.85 }), k.cyl(0.3, 0.3, 0.04, '#fff6cf', { x: s * 1.1, y: 5.84, glow: 0.5 })
  })
  // The diner's own sign on a pole
  k.at(-8.2, 0, 21.5, 0, () => {
    k.cyl(0.13, 0.15, 7, WHITE, { y: 3.5, ...S })
    k.box(3.4, 1.2, 0.3, RED, { y: 6.3, r: 0.12, ...S })
    k.box(3.1, 0.9, 0.34, '#fff6e2', { y: 6.3, r: 0.08, glow: 0.3 })
  })
  for (let i = 0; i < 9; i++) k.at(-36 + i * 9, 0, 62 + (i % 3) * 5, 0, () => (k.cyl(0.4, 0.6, 3, '#8a5a34', { y: 1.5, seg: 7 }), k.ball(3, i % 2 ? '#5fae4a' : '#74c05a', { y: 5, seg: 9 }), k.ball(2.2, '#83cd66', { x: 1.6, y: 6, seg: 8 })))
}

export function makeSky() {
  const m = new Mesh(
    new SphereGeometry(120, 24, 14),
    new ShaderMaterial({
      side: BackSide, depthWrite: false, fog: false,
      uniforms: { a: { value: new Color('#2f8fe8') }, b: { value: new Color('#c9ecff') } },
      vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 a; uniform vec3 b;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ vec3 c=mix(b,a,smoothstep(0.,.55,d.y)); vec2 p=d.xz/(.25+max(d.y,0.))*1.6;
          float k=n(p)*.55+n(p*2.1)*.28+n(p*4.3)*.17; c=mix(c,vec3(1.),smoothstep(.5,.72,k)*smoothstep(0.,.12,d.y)); gl_FragColor=vec4(c,1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  m.renderOrder = -5
  m.userData.own = true // its material is thrown away with the map
  m.frustumCulled = false
  return m
}

// Sky, ground colour and strength of the fill light; sun colour and strength; picture exposure
const MOOD = {
  dining: ['#fff6ea', '#8d8791', 1.75, '#ffe9cc', 1.75, 1], party: ['#fff1f2', '#a08a96', 1.7, '#ffe6d6', 1.6, 1], stage: ['#ffe9d8', '#6f5b66', 1.45, '#ffd2a0', 2.0, 1.02], corridor: ['#f3f7ff', '#8593a0', 1.6, '#fff1de', 1.3, 1],
  kitchen: ['#f6fbff', '#8fa2b5', 1.75, '#fff3e2', 1.6, 1], freezer: ['#cfeeff', '#6fa4c4', 1.75, '#bfe6ff', 1.2, 0.98], store: ['#f6efe0', '#857a6c', 1.6, '#ffe0b0', 1.35, 0.98], toilets: ['#f2ffff', '#8fb0b4', 1.75, '#fff8ea', 1.2, 0.98], office: ['#fff0da', '#9a7a68', 1.95, '#ffdca8', 1.7, 1.04], gym: ['#fff6ea', '#8d8791', 1.75, '#ffe9cc', 1.75, 1],
}
export const LOOK = {
  styles: STYLE, fixtures: FIXTURES, details, outside: carPark, sky: makeSky, mood: MOOD, trim: { office: '#7a4a28' },
  views: ['dining', 'party', 'stage', 'kitchen', 'corridor', 'toilets', 'office'],
  // Steam over the stove: where it is seen from, and the spots
  steam: { room: 'kitchen', at: [-6, -17, 17], spots: [-9.7, -7.9, -6.1, -4.3].map((x) => [x, 1.25, -18.1]) },
  // Sounds of the place: near(x, z, metres) is 1 there and 0 that far away
  loops: (room, near, alive, calm) => ({
    chatter: 0.4 * alive * calm * (room === 'dining' || room === 'party' ? 1 : 0.35), sizzle: 0.5 * near(-6, -17, 13), hum: room === 'freezer' ? 0.35 : 0.4 * near(9, -13, 7), drip: room === 'toilets' ? 0.5 : 0, wind: room === 'store' ? 0.25 : 0,
  }),
  lock: { at: [9, -13], air: [5.4, -18.6, 7.2, 11.2], mist: [5.6, -18.4, 7, 11] }, // the freezer's hum and fog: x, z, width, depth
  fry: [-1.4, -17],
}
export const GYM_LOOK = { styles: STYLE, fixtures: FIXTURES, mood: MOOD }
export const restaurantSteps = (scene, layout) => mapSteps(scene, layout, LOOK)
