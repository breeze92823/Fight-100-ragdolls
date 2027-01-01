// How Infinity Tower looks: five floors, each its own world, above a city.
import { detail } from './kit.js'
import { FIXTURES as R, makeSky } from './restaurant.js'

const PI = Math.PI
const H = PI / 2
const WHITE = '#f6f4ef'
const STEEL = '#c3ccd6'
const DARK = '#262b36'
const GOLD = '#f3bf33'
const DWOOD = '#5f3b24'
const LWOOD = '#d9a566'
const S = { gloss: 0.55 }
const M = { gloss: 0.9 }

const LIFT = { lower: '#8b97a5', groove: '#7a8694', rail: GOLD, upper: '#b9c3ce', h: 1.1, ceil: '#fff3cf', ceil2: '#d9c58f', floor: ['#3a4252', '#333a49'], tile: 0.9, joint: '#22272f' }
const LUX = { lower: '#6b4a34', groove: '#5c3e2a', rail: GOLD, upper: '#efe4cf', h: 1.2, ceil: '#f6efe0', ceil2: '#d9ceb8' }
const OFFICE = { lower: '#dfe5ec', groove: '#cdd5de', rail: '#4f7fb5', upper: '#f4f6f8', h: 0.9, ceil: '#eef1f4', ceil2: '#cbd2d9' }
const TECH = { lower: '#39465a', groove: '#303c4e', rail: '#4fb4ff', upper: '#56657a', h: 1.1, ceil: '#2a3342', ceil2: '#202836' }
const SPA = { lower: '#8fc7b8', groove: '#7fb7a8', rail: WHITE, upper: '#f6efe2', h: 1.3, ceil: '#fbf6ea', ceil2: '#dcd3c0' }
const STYLE = {
  lift: LIFT,
  lobby: { ...LUX, floor: ['#f0ebe0', '#3f4656'], tile: 1.6, joint: '#b8ae9a' }, lounge: { ...LUX, floor: ['#7a2f3a', '#722a35'], tile: 2, joint: '#5f222c' },
  mail: { ...OFFICE, lower: '#b98a52', groove: '#a87b46', rail: DWOOD, upper: '#efe3cb', floor: ['#a9a59c', '#a09c93'], tile: 2, joint: '#888479' }, guard: { ...TECH, upper: '#8fa2b5', ceil: '#8a97a6', ceil2: '#748191', floor: ['#6b7686', '#64707f'], tile: 1.5, joint: '#515c6a' },
  office: { ...OFFICE, floor: ['#7f93ab', '#778ba3'], tile: 1, joint: '#65788f' }, meeting: { ...OFFICE, lower: '#63a889', groove: '#589a7c', rail: WHITE, floor: ['#a5bfae', '#9cb7a5'], tile: 2, joint: '#86a08f' },
  it: { ...OFFICE, lower: '#7d6bb5', groove: '#705fa6', rail: '#ffd23d', floor: ['#8a86a8', '#827e9f'], tile: 1.5, joint: '#6c6889' }, print: { ...OFFICE, lower: '#f0b04a', groove: '#dea03e', rail: WHITE, floor: ['#f2eadb', '#e6dcc8'], tile: 1, joint: '#cabfa8' },
  ops: { ...TECH, floor: ['#4a5568', '#434d60'], tile: 1.2, joint: '#343d4d' }, servers: { ...TECH, floor: ['#3c4658', '#364051'], tile: 1, joint: '#4fb4ff' }, power: { ...TECH, rail: '#ffd23d', lower: '#5a5238', groove: '#4e4730', floor: ['#5f6672', '#585f6b'], tile: 1.5, joint: '#454b55' },
  cool: { lower: '#9fd0ea', groove: '#86bdd9', rail: '#e8f7ff', upper: '#c6e6f5', h: 5, ceil: '#7fb0cc', ceil2: '#739fba', floor: ['#cfeefa', '#bfe4f4'], tile: 2, joint: '#a3d2e6', icy: true },
  foyer: { ...LUX, lower: '#3a5f7a', groove: '#32546d', floor: ['#c94f5f', '#bf4857'], tile: 2.4, joint: '#a53a48' }, suite: { ...LUX, lower: '#8a7fb5', groove: '#7c71a6', floor: ['#cdb795', '#c4ad8a'], tile: 0.5, joint: '#a08a68', planks: true },
  steam: { lower: '#c9814f', groove: '#b87344', rail: LWOOD, upper: '#d99a63', h: 2.4, ceil: '#b87344', ceil2: '#9c5f35', floor: ['#b0784a', '#a56f43'], tile: 0.5, joint: '#855532', planks: true },
  massage: { ...SPA, floor: ['#d9e6d2', '#cddcc5'], tile: 1.5, joint: '#b3c4aa' }, pool: { ...SPA, lower: '#4fb3d0', groove: '#43a4c1', floor: ['#e6f6fa', '#bfe6f0'], tile: 0.8, joint: '#9fd0de' },
  living: { ...LUX, lower: '#2f2a3d', groove: '#282335', floor: ['#8a5a3a', '#7f5234'], tile: 0.5, joint: '#5f3b24', planks: true }, study: { ...LUX, lower: '#4a2f22', groove: '#3d261b', upper: '#2f5f4a', floor: ['#2f4a3d', '#2a4338'], tile: 3, joint: '#213830' },
  roof: { ...OFFICE, lower: '#9aa3ad', groove: '#8b949e', rail: '#ffd23d', h: 0.9, floor: ['#7f8893', '#78818c'], tile: 2, joint: '#666f79' }, deck: { ...OFFICE, lower: '#9aa3ad', groove: '#8b949e', rail: '#ffd23d', h: 0.9, floor: ['#c98d5a', '#bf8350'], tile: 0.5, joint: '#8f5f38', planks: true },
}
const block = (k, w, d, h, body, top) => (k.box(w, h - 0.06, d, body, { y: (h - 0.06) / 2, r: 0.02, ...S }), k.box(w + 0.08, 0.06, d + 0.08, top, { y: h - 0.03, r: 0.015, ...M }))
const pane = (k, w, h, c, o) => k.box(w, h, 0.03, c, { r: 0.006, ...o })
const FIXTURES = {
  ...R,
  tdesk: (k, w, d, h) => (k.box(w, 0.06, d, '#aab4c0', { y: h - 0.03, r: 0.01, ...M }), [-1, 1].forEach((s) => k.box(0.08, h - 0.06, d - 0.1, DARK, { x: s * (w / 2 - 0.1), y: (h - 0.06) / 2 }))),
  itdesk: (k, w, d, h) => (k.box(w, 0.06, d, '#56637a', { y: h - 0.03, r: 0.01, ...S }), [-1, 0, 1].forEach((s) => k.box(0.08, h - 0.06, d - 0.1, DARK, { x: s * (w / 2 - 0.1), y: (h - 0.06) / 2 })), k.box(w - 0.3, 0.35, 0.04, '#39424e', { y: 0.5, z: -d / 2 + 0.06 })),
  reception(k, w, d, h) {
    block(k, w, d, h, DWOOD, '#e8e0d0')
    for (let i = 0; i < 8; i++) k.box(w / 8 - 0.06, h - 0.25, 0.03, i % 2 ? '#7a4e30' : '#6b4329', { x: -w / 2 + (i + 0.5) * (w / 8), y: h / 2, z: d / 2 + 0.01, r: 0.008, ...S })
    k.box(w * 0.4, 0.2, 0.04, GOLD, { y: 0.62, z: d / 2 + 0.03, ...M })
  },
  belt(k, w, d, h) {
    k.box(w, 0.1, d - 0.2, DARK, { y: h - 0.05, r: 0.02 })
    for (let i = 0; i < 16; i++) k.cyl(0.05, 0.05, d - 0.25, i % 2 ? '#56637a' : '#4b5568', { x: -w / 2 + 0.2 + i * ((w - 0.4) / 15), y: h - 0.03, rx: H, seg: 8, ...M })
    for (const s of [-1, 1]) k.box(w, 0.14, 0.06, '#ffd23d', { y: h - 0.02, z: s * (d / 2 - 0.05), ...S })
    for (const x of [-1, 0, 1]) for (const s of [-1, 1]) k.box(0.1, h - 0.1, 0.1, STEEL, { x: x * (w / 2 - 0.3), y: (h - 0.1) / 2, z: s * 0.4, ...M })
  },
  scanner(k, w, d, h) {
    for (const s of [-1, 1]) k.box(w, h, 0.25, '#dfe6ee', { y: h / 2, z: s * (d / 2 - 0.12), r: 0.04, ...S })
    k.box(w, 0.5, d, '#dfe6ee', { y: h - 0.25, r: 0.05, ...S }), k.box(0.03, 0.2, 0.6, '#6bff9a', { x: -w / 2 - 0.01, y: h - 0.25, glow: 1 }), k.box(0.8, 0.3, 0.02, '#ff4d5e', { y: h - 0.25, z: d / 2 + 0.01, glow: 0.5 })
    for (let i = 0; i < 6; i++) k.box(0.02, 0.5, 0.15, DARK, { x: -w / 2, y: 1, z: -0.45 + i * 0.18 })
  },
  pigeonholes(k, w, d, h) {
    k.box(w, h, 0.04, DWOOD, { y: h / 2, z: -d / 2 + 0.03 })
    const nx = Math.round(w / 0.55)
    for (let i = 0; i <= nx; i++) k.box(0.03, h, d, LWOOD, { x: -w / 2 + (i * w) / nx, y: h / 2, ...S })
    for (const y of [0.03, 0.5, 1.0, 1.48, h - 0.02]) k.box(w, 0.035, d, LWOOD, { y, ...S })
  },
  coffeebar(k, w, d, h) {
    block(k, w, d, h, '#3f8f7a', '#e8e0d0')
    for (let i = 0; i < 4; i++) k.box(0.03, h - 0.3, d / 4 - 0.1, '#357a68', { x: -w / 2 - 0.01, y: h / 2, z: -d / 2 + (i + 0.5) * (d / 4), r: 0.008, ...S })
  },
  bar: (k, w, d, h) => (block(k, w, d, h, '#2a2533', '#1b1822'), k.box(w - 0.2, 0.05, 0.02, GOLD, { y: 0.3, z: d / 2 + 0.01, glow: 0.5 }), k.box(w - 0.2, 0.05, 0.02, '#ff7ac0', { y: h - 0.18, z: d / 2 + 0.01, glow: 1 })),
  desks(k, w, d, h) {
    for (const s of [-1, 1]) k.box(w, 0.05, d / 2 - 0.06, '#e6d3b0', { y: h - 0.025, z: (s * d) / 4, r: 0.012, ...S })
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.box(0.05, h - 0.05, 0.05, STEEL, { x: x * (w / 2 - 0.06), y: (h - 0.05) / 2, z: z * (d / 2 - 0.08), ...M })
  },
  meetingtable: (k, w, d, h) => (k.box(w, 0.08, d, '#6b4329', { y: h - 0.04, r: 0.05, ...M }), [-1, 1].forEach((s) => k.box(1.1, h - 0.08, 0.3, DARK, { y: (h - 0.08) / 2, z: s * (d / 2 - 0.9), r: 0.02 }))),
  screen(k, w, d, h) {
    k.box(0.08, 1.4, d, DARK, { x: 0.02, y: 1.75, r: 0.02, ...S }), k.box(0.02, 1.25, d - 0.15, '#eaf6ff', { x: 0.07, y: 1.75, glow: 0.8 })
    for (let i = 0; i < 5; i++) k.box(0.01, 0.2 + i * 0.16, 0.22, ['#ff7a3d', '#4f9be0', '#63b86a', '#ffd23d', '#e0262b'][i], { x: 0.085, y: 1.3 + (0.2 + i * 0.16) / 2, z: -0.8 + i * 0.38, glow: 0.8 })
    void w, h
  },
  console(k, w, d, h) {
    k.box(w, h - 0.06, d, '#39424e', { y: (h - 0.06) / 2, r: 0.03, ...S }), k.box(w + 0.05, 0.05, d + 0.05, '#56657a', { y: h - 0.025, r: 0.01, ...M })
    for (let i = 0; i < 6; i++) k.box(0.02, 0.08, 0.3, ['#4fb4ff', '#6bff9a', '#ffb03d'][i % 3], { x: -w / 2 - 0.01, y: 0.65, z: -d / 2 + 0.4 + i * 0.64, glow: 1 })
  },
  wallscreens(k, w, d) {
    for (let i = 0; i < 3; i++) for (const y of [1.5, 2.4]) k.box(0.06, 0.8, 1.35, DARK, { y, z: -1.5 + i * 1.5, r: 0.01 }), k.box(0.02, 0.7, 1.25, [['#123a5c', '#0f4a3a', '#4a2a12'], ['#3a1240', '#123a5c', '#0f4a3a']][y > 2 ? 1 : 0][i], { x: -0.04, y, z: -1.5 + i * 1.5, glow: 0.7 }), k.box(0.01, 0.05, 0.9, '#6bff9a', { x: -0.055, y: y - 0.1 + i * 0.1, z: -1.5 + i * 1.5, rx: 0.3 - i * 0.25, glow: 1 })
    void w, d
  },
  dock: (k, w, d) => (k.box(w, 0.05, d, '#56657a', { y: 0.025, r: 0.01, ...S }), k.box(0.08, 0.3, 0.7, WHITE, { x: -w / 2 + 0.06, y: 0.16, r: 0.02, ...S }), k.box(0.02, 0.06, 0.4, '#4fb4ff', { x: -w / 2 + 0.11, y: 0.22, glow: 1 })),
  cooler(k, w, d, h) {
    k.box(w, h, d, '#dfeaf2', { y: h / 2, r: 0.03, ...S })
    for (const x of [-1, 0, 1]) k.cyl(0.45, 0.45, 0.05, '#39424e', { x: x * 1.25, y: h / 2 + 0.1, z: d / 2, rx: H, seg: 20 }), [0, 1, 2].forEach((i) => k.box(0.8, 0.12, 0.03, STEEL, { x: x * 1.25, y: h / 2 + 0.1, z: d / 2 + 0.03, rz: (i * PI) / 3, ...M })), k.ring(0.45, 0.03, '#58b8ff', { x: x * 1.25, y: h / 2 + 0.1, z: d / 2 + 0.02, seg: 20, glow: 0.5 })
  },
  batteryrack(k, w, d, h) {
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) k.box(0.05, h, 0.05, '#ffd23d', { x: x * (w / 2 - 0.03), y: h / 2, z: z * (d / 2 - 0.03), ...S })
    for (const y of [0.47, 0.97, 1.47, h - 0.03]) k.box(w, 0.045, d, '#56637a', { y, ...S })
  },
  bedframe: (k, w, d, h) => (k.box(w, h - 0.02, d, DWOOD, { y: (h - 0.02) / 2, r: 0.03, ...S }), k.box(w + 0.1, 1.1, 0.1, '#7a4e30', { y: 0.55, z: d / 2 - 0.05, r: 0.05, ...S }), k.box(w - 0.3, 0.5, 0.06, '#8a7fb5', { y: 0.75, z: d / 2 - 0.1, r: 0.04 })),
  wardrobe(k, w, d, h) {
    k.box(w, h, d, '#7a4e30', { y: h / 2, r: 0.02, ...S })
    for (let i = 0; i < 3; i++) k.box(w / 3 - 0.05, h - 0.16, 0.03, i === 1 ? '#dff1fa' : '#8a5a38', { x: (i - 1) * (w / 3), y: h / 2, z: d / 2 + 0.005, r: 0.01, ...M }), k.ball(0.03, GOLD, { x: (i - 1) * (w / 3) + 0.35, y: 1.05, z: d / 2 + 0.04, seg: 7, gloss: 1 })
  },
  hotbench(k, w, d, h) {
    for (const [y, z, dd] of [[h, 0, d], [h / 2, d / 2 + 0.2, 0.5]]) for (let i = 0; i < 4; i++) k.box(w, 0.05, dd / 4 - 0.03, i % 2 ? '#d9a06a' : '#cf955e', { y: y - 0.025, z: z - dd / 2 + (i + 0.5) * (dd / 4), r: 0.008, ...S })
    for (let i = 0; i < 6; i++) k.box(0.1, h - 0.06, d - 0.1, '#a5683a', { x: -w / 2 + 0.2 + i * ((w - 0.4) / 5), y: (h - 0.06) / 2 })
  },
  massagebed: (k, w, d, h) => (k.box(w, 0.14, d, WHITE, { y: h - 0.07, r: 0.05 }), k.box(w - 0.5, 0.03, d + 0.03, '#4fc0b5', { x: 0.2, y: h, r: 0.01 }), [-1, 1].forEach((x) => [-1, 1].forEach((z) => k.box(0.07, h - 0.12, 0.07, LWOOD, { x: x * (w / 2 - 0.15), y: (h - 0.12) / 2, z: z * (d / 2 - 0.1) })))),
  stoneoven(k, w, d, h) {
    k.box(w, h - 0.15, d, '#56505a', { y: (h - 0.15) / 2, r: 0.04, ...S }), k.box(0.03, 0.3, 0.6, '#ff6a2e', { x: -w / 2 - 0.005, y: 0.4, glow: 1 })
    for (let i = 0; i < 9; i++) k.ball(0.16, i % 3 ? '#3a3f49' : '#5f3a33', { x: -0.36 + (i % 3) * 0.36, y: h - 0.1, z: -0.36 + Math.floor(i / 3) * 0.36, s: [1, 0.6, 1], seg: 8 })
  },
  spapool(k, w, d, h) {
    for (const s of [-1, 1]) k.box(w, h, 0.4, '#f2ead8', { y: h / 2, z: s * (d / 2 - 0.2), r: 0.04, ...M }), k.box(0.4, h, d - 0.8, '#f2ead8', { x: s * (w / 2 - 0.2), y: h / 2, r: 0.04, ...M })
    k.box(w - 0.8, 0.02, d - 0.8, '#3fb8dc', { y: h - 0.12, gloss: 1, glow: 0.25 })
    for (let i = 0; i < 14; i++) k.cyl(0.14, 0.14, 0.01, '#bff0ff', { x: Math.sin(i * 2.4) * (w / 2 - 0.9) * ((i % 5) / 5), y: h - 0.105, z: Math.cos(i * 2.4) * (d / 2 - 0.9) * ((i % 7) / 7), seg: 10, glow: 0.4 })
  },
  fishtank(k, w, d, h) {
    k.box(w, 0.7, d, '#2a2533', { y: 0.35, r: 0.02, ...S }), k.box(w - 0.06, h - 0.76, d - 0.06, '#4fc0e8', { y: 0.7 + (h - 0.76) / 2, clear: true, gloss: 1 }), k.box(w, 0.06, d, '#2a2533', { y: h - 0.03 }), k.box(w - 0.1, 0.06, d - 0.1, '#f0d28a', { y: 0.74 })
    for (const [x, y, c] of [[-0.5, 1.1, '#ff8a2e'], [0.1, 1.25, '#ffd23d'], [0.5, 1.0, '#ff4d7a']]) k.ball(0.07, c, { x, y, s: [1.5, 1, 0.6], seg: 8 }), k.cone(0.05, 0.08, c, { x: x - 0.13, y, rz: -H, seg: 4 })
  },
  goldshelf(k, w, d, h) {
    for (const s of [-1, 0, 1]) k.box(0.05, h, d, '#2a2533', { x: s * (w / 2 - 0.03), y: h / 2, ...M })
    for (const y of [0.06, 0.7, 1.35, h - 0.03]) k.box(w, 0.05, d, '#2a2533', { y, ...M }), k.box(w - 0.1, 0.015, 0.02, '#fff3c0', { y: y + 0.03, z: d / 2 - 0.02, glow: 1 })
  },
  // Nose to the south; the rotor is drawn by the game while it turns
  helicopter(k) {
    const C = '#c9262f'
    k.ball(1.0, C, { y: 1.15, z: 0.9, s: [0.95, 0.9, 1.35], seg: 20, ...M }), k.ball(0.94, '#bfe6f7', { y: 1.3, z: 1.35, s: [0.86, 0.72, 1.0], seg: 18, gloss: 1 })
    k.rod([0, 1.35, -0.2], [0, 1.6, -2.35], 0.2, C, M), k.box(0.07, 0.8, 0.5, C, { y: 1.85, z: -2.3, r: 0.02, ...M }), k.cyl(0.34, 0.34, 0.03, STEEL, { x: 0.12, y: 1.75, z: -2.3, rz: H, seg: 14, ...M })
    k.cyl(0.09, 0.14, 0.35, DARK, { y: 2.15, z: 0.5, seg: 10 }), k.box(0.9, 0.06, 2, '#f6f4ef', { y: 1.0, z: 0.6, r: 0.01 })
    for (const a of [0.5, 0.5 + H]) k.box(5.4, 0.03, 0.22, DARK, { y: 2.34, z: 0.5, ry: a, r: 0.01 })
    for (const s of [-1, 1]) k.rod([s * 0.95, 0.06, -0.9], [s * 0.95, 0.06, 2.1], 0.05, STEEL, M), k.rod([s * 0.95, 0.06, 0], [s * 0.5, 0.5, 0], 0.04, STEEL, M), k.rod([s * 0.95, 0.06, 1.3], [s * 0.5, 0.5, 1.3], 0.04, STEEL, M)
  },
  windowlift(k, w, d) {
    k.box(w, 0.08, d, '#ffd23d', { y: 0, r: 0.01, ...S })
    for (const z of [-d / 2, d / 2]) k.box(w, 0.05, 0.05, '#ff7a3d', { y: 0.9, z }), k.box(w, 0.05, 0.05, '#ff7a3d', { y: 0.5, z })
    for (const x of [-1, 1]) for (const z of [-1, 1]) k.rod([x * (w / 2), 0, z * (d / 2)], [x * (w / 2), 6, z * (d / 2)], 0.025, STEEL)
  },
}
void pane

// The same on every floor: the lift's buttons and light, lamps, floor numbers
const common = (n, lamps, more) => (k) => {
  const L = k.lift
  L.box(2.6, 0.05, 2.6, '#fff6da', { x: -16.8, y: 4.9, z: 0, glow: 1 }), L.box(0.06, 0.9, 0.4, DARK, { x: -15.2, y: 1.4, z: 1.5, r: 0.02 })
  for (let i = 0; i < 5; i++) L.cyl(0.05, 0.05, 0.03, i === n - 1 ? '#ffd23d' : '#8b97a5', { x: -15.25, y: 1.1 + i * 0.15, z: 1.5, rz: H, seg: 12, glow: i === n - 1 ? 1 : 0.1 })
  for (const s of [-1, 1]) L.rod([-18.3, 1, s * 1.6], [-15.4, 1, s * 1.6], 0.03, GOLD, M)
  for (const [r, list] of Object.entries(lamps)) for (const [x, z] of list) k[r].box(1.3, 0.05, 0.5, '#fffdf2', { x, y: 4.95, z, glow: 1 })
  more?.(k)
}
// The city far below, clouds under the windows. Floor 1 has a street instead.
const city = (n) => (k) => {
  if (n === 1) {
    k.plane(160, 160, '#8d99a6', { x: 0, y: -0.09, z: 0, rx: -H }), k.plane(160, 9, '#56606c', { x: 0, y: -0.06, z: 21, rx: -H })
    for (let i = 0; i < 20; i++) k.plane(2.4, 0.18, '#ffe08a', { x: -48 + i * 5, y: -0.05, z: 21, rx: -H })
    // An awning and a laundry cart under each window: nobody gets hurt
    for (const x of [-11, 2.6, 11]) k.box(3.4, 0.08, 1.8, '#e0201f', { x, y: 0.9, z: 13, rx: 0.3, r: 0.02 }), k.box(1.6, 0.9, 1.1, '#f6f4ef', { x, y: 0.45, z: 15, r: 0.05 }), k.ball(0.6, '#dfe9f5', { x, y: 0.95, z: 15, s: [1.2, 0.5, 0.8], seg: 10 })
  }
  const few = detail.low ? 2 : 1
  const down = n === 1 ? 0 : -26 - n * 9
  for (let i = 0; i < 46; i += few) {
    const a = i * 2.399
    const r = 34 + ((i * 17) % 40)
    const h = 18 + ((i * 29) % 34)
    const c = ['#7f93ab', '#8fa2b5', '#a59a8f', '#6f86a5'][i % 4]
    k.box(7 + (i % 3) * 2, h, 7 + (i % 4), c, { x: Math.sin(a) * r, y: down + h / 2, z: Math.cos(a) * r, r: 0.05 })
    k.box(7.1 + (i % 3) * 2, h * 0.8, 1.2, '#ffe9a8', { x: Math.sin(a) * r, y: down + h / 2, z: Math.cos(a) * r, r: 0.02, glow: 0.25 })
  }
  if (n > 1) for (let i = 0; i < 26; i += few) { const a = i * 2.1; const r = 24 + ((i * 13) % 44); k.ball(4 + (i % 4), '#ffffff', { x: Math.sin(a) * r, y: -9 - (i % 5) * 1.6, z: Math.cos(a) * r, s: [1.9, 0.38, 1.2], seg: 9, glow: 0.35 }) }
}
const light = (sky, ground, h, sun, s, e = 1) => [sky, ground, h, sun, s, e]
const DAY = light('#fbfcff', '#98a0aa', 1.75, '#fff1d8', 1.55)
const look = (n, mood, lamps, more, x = {}) => ({
  styles: STYLE, fixtures: FIXTURES, details: common(n, lamps, more), outside: city(n), sky: makeSky, trim: { lobby: '#8a6a3a', study: DWOOD, living: '#2f2a3d', lift: '#56637a' }, mood: { lift: light('#fff4da', '#8a8070', 1.8, '#ffe4b0', 1.2), ...mood },
  views: ['lobby', 'mail', 'guard', 'lounge', 'office', 'it', 'meeting', 'print', 'ops', 'servers', 'cool', 'power', 'foyer', 'suite', 'steam', 'massage', 'pool', 'living', 'study', 'roof', 'deck', 'lift'],
  loops: (room, near, alive, calm) => ({ chatter: 0.35 * alive * calm, hum: n === 3 ? 0.4 : 0.1, wind: room === 'roof' || room === 'deck' ? 0.5 : 0.06, drip: room === 'pool' || room === 'steam' ? 0.45 : 0, sizzle: 0 }), ...x,
})
export const LOOKS_TOWER = [
  look(1, { lobby: light('#fff6e6', '#a59a88', 1.75, '#ffe6bd', 1.65, 1.02), mail: DAY, guard: light('#eef4ff', '#7f8b99', 1.5, '#dfe9ff', 1.2), lounge: light('#ffeede', '#9a7a78', 1.65, '#ffd9ae', 1.6) }, { mail: [[-11, -7], [-3, -9], [-3, -4]], guard: [[9, -7]], lounge: [[9.4, 1], [12, 8]], lobby: [[-11, 6], [2.5, 7.5]] }, (k) => {
    k.lobby.box(5.4, 0.02, 11, '#a3122a', { x: -4, y: 0.005, z: 5, r: 0.004, gloss: 0 }), k.lobby.cyl(0.02, 0.02, 0.9, GOLD, { x: -5, y: 4.9, z: 2.4, seg: 6 })
    k.lobby.at(-4, 0, 10.2, 0, () => { for (let i = 0; i < 4; i++) k.lobby.box(1.1, 2.5, 0.03, '#cfeefc', { x: Math.cos(i * H + 0.5) * 0.58, y: 1.3, z: Math.sin(i * H + 0.5) * 0.58, ry: -i * H - 0.5, clear: true, thin: true, gloss: 1 }); k.lobby.cyl(0.05, 0.05, 2.6, GOLD, { y: 1.3, seg: 10, ...M }), k.lobby.cyl(1.25, 1.25, 0.1, GOLD, { y: 2.65, seg: 24, ...M }) })
  }),
  look(2, { office: DAY, it: light('#f2eeff', '#8d86a5', 1.65, '#e9e4ff', 1.3), meeting: DAY, print: light('#fff8ea', '#a59a88', 1.75, '#ffecc8', 1.5) }, { office: [[-10, -4], [-3, -4], [-10, 2.6], [-3, 2.6]], it: [[10, -7.5]], meeting: [[7.4, 8.6], [13, 2]], print: [[-10, 8], [1, 8]] }, (k) => {
    for (const [x, c] of [[-13, '#ff7a3d'], [-12, '#63b86a'], [-11, '#4f9be0']]) k.office.box(0.7, 0.9, 0.03, c, { x, y: 2.6, z: 4.82, r: 0.01 })
  }),
  look(3, { ops: light('#dfeaff', '#5f6c80', 1.35, '#cfe0ff', 1.15, 1.05), servers: light('#d4e6ff', '#566478', 1.3, '#bcd9ff', 1.2, 1.06), cool: light('#cfeeff', '#6fa4c4', 1.7, '#bfe6ff', 1.2, 0.98), power: light('#fff2cf', '#7a7460', 1.4, '#ffe08a', 1.3, 1.03) }, { ops: [[-12, 1], [-12, 8]], servers: [[-2.6, 2], [4.4, -3], [4.4, 7.4], [12, 3]], cool: [[-10, -8], [-3, -8]], power: [[5, -8], [11, -8]] }, (k) => {
    for (const x of [-1.5, 1.45, 4.35, 7.25, 10.2]) k.servers.box(0.06, 0.008, 6.5, '#4fb4ff', { x, y: 0.005, z: 2.9, glow: 1 })
    for (const z of [-2.2, 7]) k.servers.rod([-4.8, 4.4, z], [14.8, 4.4, z], 0.12, '#8b97a5', M)
  }, { lock: { at: [-7, -8], air: [-14.6, -10.6, 15.2, 5.2], mist: [-14.6, -10.6, 15.2, 5.2] } }),
  look(4, { foyer: light('#fff0e0', '#9a8088', 1.7, '#ffdcb0', 1.6, 1.02), suite: light('#fff2ee', '#8f86a0', 1.7, '#ffe2c4', 1.5), steam: light('#ffe4cc', '#9a6a4a', 1.55, '#ffc890', 1.3), massage: light('#f4fff4', '#93a890', 1.65, '#fff4d8', 1.35), pool: light('#eefcff', '#8fb6c0', 1.8, '#fff6e0', 1.55) }, { foyer: [[-11, 0.5], [1, 0.5]], suite: [[-11, 7.4], [-1.6, 7.4]], steam: [[-9, -6.4]], massage: [[1, -7], [11, -7]], pool: [[10.2, -1], [10.2, 8.8]] }, (k) => {
    k.foyer.box(18, 0.012, 2.2, '#8f1f2a', { x: -5, y: 0.004, z: -0.4, r: 0.002, gloss: 0 }), k.foyer.cyl(0.02, 0.02, 0.9, GOLD, { x: -5, y: 4.9, z: 0, seg: 6 })
  }, { lock: { at: [-9, -7], air: [-14.6, -10.6, 11.2, 7.2], mist: [-14.6, -10.6, 11.2, 7.2], color: [1, 0.96, 0.94] } }),
  look(5, { living: light('#ffe9d4', '#7a6a78', 1.55, '#ffcf98', 1.7, 1.04), study: light('#ffeacc', '#6f7a6a', 1.5, '#ffd59a', 1.5, 1.04), roof: light('#fff0e2', '#9a9aa8', 1.85, '#ffdcae', 2.0, 1.02), deck: light('#fff0e2', '#a8968a', 1.85, '#ffd9a8', 2.0, 1.02) }, { living: [[-12, 1], [-3, 7.6]], study: [[-11, -8], [-2.4, -6]] }, (k) => {
    for (const [r, x, z] of [['living', -7, 1.6], ['study', -7, -5.4]]) k[r].cyl(0.02, 0.02, 0.9, GOLD, { x, y: 4.9, z, seg: 6 })
    k.living.box(6, 0.014, 4.6, '#3a2f5f', { x: -7, y: 0.005, z: 4, r: 0.004, gloss: 0 })
    const r = k.roof
    r.ring(3.6, 0.09, '#ffd23d', { x: 8.6, y: 0.01, z: -4.4, rx: H, s: [1, 1, 0.08], seg: 40, ts: 4 })
    for (const [x, z, w, d] of [[7.9, -4.4, 0.3, 2.2], [9.3, -4.4, 0.3, 2.2], [8.6, -4.4, 1.2, 0.3]]) r.box(w, 0.012, d, WHITE, { x, y: 0.008, z })
    for (const x of [1.6, 6, 10.4, 14.5]) for (const z of [-10.6]) r.cyl(0.06, 0.06, 0.25, '#ff4d5e', { x, y: 1.38, z, seg: 8, glow: 1 })
    for (let i = 0; i < 9; i++) k.deck.ball(0.07, ['#ffd23d', '#ff7ac0', '#4fc0e8'][i % 3], { x: 2 + i * 1.5, y: 2.6 - Math.sin((i / 8) * PI) * 0.35, z: 10.6, seg: 7, glow: 1 })
    k.deck.rod([1.6, 0, 10.6], [1.6, 2.7, 10.6], 0.04, DARK), k.deck.rod([14.4, 0, 10.6], [14.4, 2.7, 10.6], 0.04, DARK)
  }),
]
