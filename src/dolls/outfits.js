// Clothes: colours painted on the body by the shader, plus small modelled pieces (hats, hair, aprons)
// that ride on the head or the chest. Mixed from a seed so no two guests look alike.
import { COARSE_POINTER } from '../config.js'
import { detail, Kit } from '../world/kit.js'
import { hash01 } from '../shared/rng.js'

const W = '#ffffff'
const RED = '#e0201f'
const DARK = '#262b36'
const GOLD = '#f3bf33'
const H = Math.PI / 2
const PI = Math.PI
const S = { gloss: 0.5 }
const cut = 0.085 // hair sits just outside the head (radius 0.2)

// The head is a rounded block, so hats and hair are too: a lid over the top and panels round the back.
const lid = (k, c, y = 0.355, h = 0.125, o = {}) => k.lathe([[0.206, 0], [0.216, 0.012], [0.217, h * 0.45], [0.198, h * 0.8], [0.14, h], [0, h * 1.03]], c, { y, seg: 20, ...o })
const nape = (k, c, y0 = 0.14, y1 = 0.39, n = 2.4, o = {}) => {
  for (let a = -n; a <= n + 0.01; a += 0.6) k.box(0.135, y1 - y0, 0.036, c, { x: Math.sin(Math.PI + a * 0.75) * 0.203, z: Math.cos(Math.PI + a * 0.75) * 0.203, y: (y0 + y1) / 2, ry: Math.PI + a * 0.75, r: 0.016, ...o })
}
// Pieces in head space (0 = neck, 0.42 = top of the head, +z = face) or chest space (0 = waist).
// White pieces take the colour given by the outfit.
export const GEAR = {
  chefhat: ['head', (k) => { k.cyl(0.205, 0.205, 0.12, W, { y: 0.42, seg: 18 }); for (let i = 0; i < 7; i++) k.ball(0.115, W, { x: Math.sin(i * 0.9) * 0.13, z: Math.cos(i * 0.9) * 0.13, y: 0.56 + (i % 2) * 0.03, seg: 8 }); k.ball(0.15, W, { y: 0.61, seg: 10 }) }],
  cap: ['head', (k) => { lid(k, W); k.box(0.27, 0.024, 0.19, W, { y: 0.362, z: 0.255, rx: 0.1, r: 0.011 }); k.ball(0.022, W, { y: 0.485 }); k.box(0.11, 0.07, 0.02, '#fff6e2', { y: 0.415, z: 0.21, rx: -0.12 }) }],
  visorhair: ['head', (k) => { lid(k, '#5b3420'); nape(k, '#5b3420'); k.ball(0.1, '#5b3420', { y: 0.36, z: -0.24, seg: 9 }); k.box(0.3, 0.03, 0.2, W, { y: 0.37, z: 0.25, rx: 0.1, r: 0.012 }); k.ring(0.214, 0.018, W, { y: 0.375, rx: H, seg: 20 }) }],
  partyhat: ['head', (k) => { k.lathe([[0.13, 0], [0.09, 0.11]], '#ff86cd', { y: 0.41, seg: 14 }); k.lathe([[0.09, 0.11], [0.045, 0.22]], '#ffe04a', { y: 0.41, seg: 14 }); k.lathe([[0.045, 0.22], [0, 0.33]], '#58d0ff', { y: 0.41, seg: 14 }); k.ball(0.04, W, { y: 0.75, seg: 8 }) }],
  bandana: ['head', (k) => { lid(k, W, 0.35, 0.13); k.cyl(0.219, 0.219, 0.05, W, { y: 0.365, seg: 20 }); for (const s of [-1, 1]) k.cone(0.045, 0.17, W, { x: s * 0.05, y: 0.29, z: -0.27, rx: -2.5, rz: s * 0.3, seg: 5 }) }],
  beret: ['head', (k) => { k.ball(0.24, W, { y: 0.425, x: 0.03, s: [1.05, 0.36, 1.02], seg: 18 }); k.cyl(0.21, 0.21, 0.04, W, { y: 0.375, seg: 20 }); k.ball(0.02, W, { y: 0.52, x: 0.03 }) }],
  headset: ['head', (k) => { k.ring(0.222, 0.018, DARK, { y: 0.235, arc: PI, seg: 16 }); for (const s of [-1, 1]) k.cyl(0.058, 0.058, 0.055, '#4b5568', { x: s * 0.222, y: 0.23, rz: H, seg: 12 }); k.rod([0.225, 0.2, 0.03], [0.12, 0.1, 0.215], 0.008, DARK); k.ball(0.022, DARK, { x: 0.11, y: 0.095, z: 0.222 }) }],
  glasses: ['head', (k) => { for (const s of [-1, 1]) k.ring(0.052, 0.011, DARK, { x: s * 0.07, y: 0.245, z: 0.195, ry: s * 0.3, seg: 14 }), k.rod([s * 0.12, 0.25, 0.165], [s * 0.2, 0.25, 0], 0.007, DARK); k.box(0.04, 0.012, 0.012, DARK, { y: 0.25, z: 0.21 }) }],
  shades: ['head', (k) => { for (const s of [-1, 1]) k.box(0.125, 0.08, 0.02, '#15171d', { x: s * 0.07, y: 0.245, z: 0.2, ry: s * 0.3, r: 0.02, gloss: 1 }), k.rod([s * 0.13, 0.26, 0.17], [s * 0.2, 0.25, 0], 0.008, DARK); k.box(0.06, 0.014, 0.014, DARK, { y: 0.265, z: 0.212 }) }],
  short: ['head', (k) => { lid(k, W); nape(k, W, 0.2); for (let i = 0; i < 6; i++) k.ball(0.052, W, { x: -0.13 + i * 0.052, y: 0.385 - Math.abs(i - 2.5) * 0.006, z: 0.175 - Math.abs(i - 2.5) * 0.02, s: [1, 0.75, 0.75], seg: 7 }) }],
  curls: ['head', (k) => { for (let i = 0; i < 22; i++) { const a = i * 2.4; const r = 0.19 * Math.min(1, 0.35 + (i % 11) / 11); if (Math.cos(a) * r > 0.05 && (i % 11) > 4) continue; k.ball(0.07, W, { x: Math.sin(a) * r, z: Math.cos(a) * r - 0.03, y: 0.47 - (i % 11) * 0.018, seg: 7 }) } }],
  bun: ['head', (k) => { lid(k, W); nape(k, W, 0.16); k.ball(0.095, W, { y: 0.52, z: -0.05, seg: 9 }); k.ring(0.06, 0.014, RED, { y: 0.465, z: -0.04, rx: H, seg: 12 }) }],
  long: ['head', (k) => { lid(k, W); nape(k, W, -0.04, 0.39, 2.4); for (const s of [-1, 1]) k.box(0.045, 0.32, 0.12, W, { x: s * 0.212, y: 0.2, z: 0.02, r: 0.02 }) }],
  spiky: ['head', (k) => { lid(k, W, 0.36, 0.09); nape(k, W, 0.24); for (let i = 0; i < 13; i++) k.cone(0.06, 0.17, W, { x: Math.sin(i * 2.4) * 0.047 * Math.sqrt(i), z: Math.cos(i * 2.4) * 0.047 * Math.sqrt(i) - 0.01, y: 0.5 - i * 0.004, rx: Math.cos(i * 2.4) * 0.11 * Math.sqrt(i), rz: -Math.sin(i * 2.4) * 0.11 * Math.sqrt(i), seg: 5 }) }],
  mohawk: ['head', (k) => { for (let i = 0; i < 7; i++) k.cone(0.062, 0.36, W, { y: 0.52 - Math.abs(i - 2.5) * 0.025, z: 0.13 - i * 0.055, rx: 0.35 - i * 0.18, s: [0.6, 1, 1.2], seg: 6 }) }],
  sidepart: ['head', (k) => { lid(k, W); nape(k, W, 0.2); k.ball(0.17, W, { x: 0.045, y: 0.455, z: 0.07, s: [1.2, 0.42, 1], rz: -0.2, seg: 12 }) }],
  tache: ['head', (k) => { for (const s of [-1, 1]) k.ball(0.045, W, { x: s * 0.04, y: 0.175, z: 0.205, s: [1.25, 0.55, 0.6], rz: -s * 0.35, seg: 8 }) }],
  beard: ['head', (k) => { for (let i = 0; i < 9; i++) k.ball(0.06, W, { x: Math.sin(i * 0.36 - 1.44) * 0.19, z: Math.cos(i * 0.36 - 1.44) * 0.19, y: 0.05 - Math.cos(i * 0.36 - 1.44) * 0.02, s: [1, 1.2, 0.8], seg: 7 }) }],
  clownwig: ['head', (k) => { for (const s of [-1, 1]) for (let i = 0; i < 7; i++) k.ball(0.085, ['#ff4f8b', '#4ec3ff', '#ffd23d'][i % 3], { x: s * (0.2 + (i % 3) * 0.05), y: 0.2 + i * 0.035, z: -0.06 + (i % 2) * 0.06, seg: 7 }) }],
  clownnose: ['head', (k) => k.ball(0.052, RED, { y: 0.2, z: 0.225, gloss: 1, seg: 12 })],
  tinyhat: ['head', (k) => { k.cyl(0.09, 0.09, 0.012, DARK, { x: 0.05, y: 0.43, seg: 14, rz: -0.2 }); k.cyl(0.06, 0.055, 0.1, DARK, { x: 0.06, y: 0.48, seg: 14, rz: -0.2 }); k.cyl(0.062, 0.062, 0.02, RED, { x: 0.055, y: 0.445, seg: 14, rz: -0.2 }) }],
  workcap: ['head', (k) => { lid(k, W); k.box(0.28, 0.024, 0.17, W, { y: 0.36, z: 0.25, r: 0.01 }); k.box(0.12, 0.06, 0.02, GOLD, { y: 0.41, z: 0.212, rx: -0.12 }) }],
  hornhat: ['head', (k) => { lid(k, '#8f9dad', 0.35, 0.14, { gloss: 0.9 }); k.ring(0.216, 0.02, '#5d6877', { y: 0.36, rx: H, seg: 20 }); for (const s of [-1, 1]) k.cone(0.045, 0.18, W, { x: s * 0.235, y: 0.47, rz: -s * 0.45, seg: 8 }) }],
  crown: ['head', (k) => { k.cyl(0.2, 0.19, 0.08, GOLD, { y: 0.44, seg: 18, gloss: 1 }); for (let i = 0; i < 7; i++) k.cone(0.045, 0.12, GOLD, { x: Math.sin(i * 0.9) * 0.18, z: Math.cos(i * 0.9) * 0.18, y: 0.53, seg: 4, gloss: 1 }), k.ball(0.022, i % 2 ? RED : '#4ec3ff', { x: Math.sin(i * 0.9) * 0.2, z: Math.cos(i * 0.9) * 0.2, y: 0.44, glow: 0.3 }) }],
  bump: ['head', (k) => { k.ball(0.075, '#c58af5', { x: 0.08, y: 0.42, z: 0.05, s: [1, 1.25, 1], seg: 10 }); k.ball(0.04, '#ff9ec0', { x: 0.08, y: 0.495, z: 0.05, seg: 8 }) }],
  headband: ['head', (k) => { k.cyl(0.224, 0.224, 0.06, W, { y: 0.335, seg: 18 }); k.box(0.05, 0.03, 0.22, W, { x: 0.05, y: 0.3, z: -0.3, rx: 0.5 }); k.box(0.05, 0.03, 0.2, W, { x: -0.05, y: 0.27, z: -0.28, rx: 0.8 }) }],
  tophat: ['head', (k) => { k.cyl(0.33, 0.33, 0.03, W, { y: 0.41, seg: 22 }); k.lathe([[0.2, 0], [0.205, 0.05], [0.23, 0.42], [0, 0.43]], W, { y: 0.41, seg: 20 }); k.cyl(0.212, 0.207, 0.075, GOLD, { y: 0.465, seg: 20, gloss: 1 }) }],
  santa: ['head', (k) => { k.lathe([[0.215, 0], [0.2, 0.1], [0.13, 0.24], [0.05, 0.36], [0, 0.38]], '#e0262b', { y: 0.36, z: -0.02, rx: -0.18, seg: 16 }); k.ring(0.205, 0.045, '#ffffff', { y: 0.37, rx: H, seg: 18 }); k.ball(0.065, '#ffffff', { y: 0.72, z: -0.1, seg: 9 }) }],
  // Chest
  apron: ['torso', (k) => { k.box(0.3, 0.3, 0.02, W, { y: 0.27, z: 0.178, rx: -0.08, r: 0.02 }); k.cyl(0.215, 0.27, 0.46, W, { y: -0.12, z: 0.015, s: [1.05, 1, 0.78], seg: 16, open: true }); k.cyl(0.205, 0.205, 0.045, W, { y: 0.08, s: [1.06, 1, 0.76], seg: 16 }); for (const s of [-1, 1]) k.rod([s * 0.13, 0.41, 0.16], [s * 0.08, 0.55, 0.02], 0.012, W) }],
  skirt: ['torso', (k) => { k.lathe([[0.185, 0.1], [0.2, 0.05], [0.36, -0.36]], W, { s: [1.02, 1, 0.86], seg: 18 }); k.lathe([[0.36, -0.36], [0.35, -0.4]], '#ffffff', { s: [1.02, 1, 0.86], seg: 18 }) }],
  pocket: ['torso', (k) => { k.box(0.17, 0.11, 0.03, '#ffffff', { y: -0.1, z: 0.235, rx: -0.35, r: 0.012 }); k.box(0.004, 0.09, 0.034, RED, { y: -0.1, z: 0.236, rx: -0.35 }) }],
  bowtie: ['torso', (k) => { for (const s of [-1, 1]) k.cone(0.05, 0.075, DARK, { x: s * 0.045, y: 0.5, z: 0.125, rz: s * H, s: [1, 1, 0.5], seg: 6 }); k.ball(0.02, DARK, { y: 0.5, z: 0.13 }) }],
  tie: ['torso', (k) => { k.cone(0.03, 0.05, W, { y: 0.5, z: 0.13, rx: PI, seg: 5 }); k.box(0.06, 0.28, 0.014, W, { y: 0.33, z: 0.178, rx: -0.12, r: 0.006 }); k.cone(0.035, 0.06, W, { y: 0.17, z: 0.17, rx: PI, s: [1, 1, 0.3], seg: 4 }) }],
  neckerchief: ['torso', (k) => { k.ring(0.1, 0.032, RED, { y: 0.52, rx: H, s: [1.1, 0.9, 1], seg: 12 }); k.cone(0.065, 0.13, RED, { y: 0.45, z: 0.125, rx: PI - 0.2, s: [1, 1, 0.5], seg: 5 }) }],
  vest: ['torso', (k) => { for (const s of [-1, 1]) { k.box(0.15, 0.44, 0.05, W, { x: s * 0.15, y: 0.25, z: 0.15, ry: s * 0.45, rx: -0.05, r: 0.02 }); k.box(0.07, 0.4, 0.3, W, { x: s * 0.245, y: 0.24, r: 0.03 }); for (let i = 0; i < 3; i++) k.ball(0.012, '#d9dfe8', { x: s * 0.12, y: 0.12 + i * 0.12, z: 0.185, seg: 6, gloss: 1 }) } k.box(0.42, 0.46, 0.05, W, { y: 0.25, z: -0.15, r: 0.02 }); k.ball(0.07, '#ffd23d', { y: 0.28, z: -0.175, s: [1.2, 1, 0.2] }) }],
  jacket: ['torso', (k) => { for (const s of [-1, 1]) { k.box(0.17, 0.5, 0.05, W, { x: s * 0.155, y: 0.21, z: 0.155, ry: s * 0.42, r: 0.02 }); k.box(0.07, 0.48, 0.3, W, { x: s * 0.25, y: 0.21, r: 0.03 }); k.box(0.06, 0.2, 0.02, '#eef2f8', { x: s * 0.075, y: 0.4, z: 0.182, rz: s * 0.35, ry: s * 0.4, r: 0.006 }) } k.box(0.44, 0.52, 0.05, W, { y: 0.21, z: -0.15, r: 0.02 }) }],
  toolbelt: ['torso', (k) => { k.cyl(0.215, 0.215, 0.07, '#7a4a28', { y: 0.02, s: [1.05, 1, 0.8], seg: 16 }); for (const s of [-1, 1]) k.box(0.1, 0.13, 0.07, '#8f5a30', { x: s * 0.2, y: -0.04, z: 0.06, r: 0.015 }), k.cyl(0.012, 0.012, 0.14, '#c3ccd6', { x: s * 0.2, y: 0.04, z: 0.06, seg: 6 }); k.box(0.06, 0.06, 0.03, GOLD, { y: 0.02, z: 0.175, gloss: 1 }) }],
  hivis: ['torso', (k) => { k.box(0.5, 0.44, 0.38, '#ff8b1f', { y: 0.25, r: 0.08 }); for (const y of [0.16, 0.33]) k.box(0.505, 0.045, 0.385, '#f2f6a0', { y, r: 0.02, glow: 0.2 }) }],
  ruff: ['torso', (k) => { for (let i = 0; i < 12; i++) k.ball(0.055, i % 2 ? W : '#ff8ed0', { x: Math.sin(i * 0.524) * 0.15, z: Math.cos(i * 0.524) * 0.13, y: 0.53, s: [1, 0.55, 1], seg: 7 }) }],
  chain: ['torso', (k) => { k.ring(0.13, 0.014, GOLD, { y: 0.43, z: 0.07, rx: 1.0, s: [1, 1.1, 1], gloss: 1, seg: 16 }); k.cyl(0.045, 0.045, 0.015, GOLD, { y: 0.31, z: 0.18, rx: H, gloss: 1, seg: 14 }) }],
  badge: ['torso', (k) => { k.box(0.06, 0.075, 0.015, GOLD, { x: 0.11, y: 0.38, z: 0.185, gloss: 1, r: 0.01 }); k.ball(0.02, '#fff6d0', { x: 0.11, y: 0.38, z: 0.195, s: [1, 1, 0.4] }) }],
  handbag: ['torso', (k) => { k.rod([-0.2, 0.5, 0.05], [0.24, 0.02, 0.1], 0.012, W); k.box(0.06, 0.16, 0.2, W, { x: 0.27, y: -0.04, z: 0.06, r: 0.025, ...S }) }],
}
void cut

const pick = (seed, n, list) => list[Math.floor(hash01(seed, n) * list.length) % list.length]
const SHIRTS = ['#e8604c', '#4f9be0', '#f2c14e', '#63b86a', '#b27be0', '#f08fb5', '#f2f2ee', '#3f4c6b', '#ef8a3c', '#4fc0b5', '#93a7bd', '#c94f6d']
const PANTS = ['#33415f', '#6b5744', '#2f3440', '#7f8ea3', '#8a5a3a', '#4c6b8a', '#e3dcc8']
const HAIR = ['#3a2618', '#6b4021', '#a8682f', '#e0b04c', '#20202a', '#c9502a', '#d8dce2', '#7a3f8f']
const HAIRS = ['short', 'curls', 'bun', 'long', 'spiky', 'sidepart', '']
// cut = height on the part above which cloth covers it (sleeves, trouser legs); 9 = bare
const outfit = (o) => ({ shirt: null, sleeve: 9, sleeveC: null, pants: null, pantsCut: -9, shoes: null, gear: [], ...o })

export function dress(role, seed, boss = '') {
  const p = (n, l) => pick(seed, n, l)
  const hair = (n = 1) => {
    const h = p(n, HAIRS)
    return h ? [[h, p(n + 1, HAIR)]] : []
  }
  // Most ragdolls are plain white cloth, as they left the factory; colour comes from their things.
  const bare = (n) => hash01(seed, n) < 0.55
  const some = (n, chance, g) => (hash01(seed, n) < chance ? [g] : [])
  switch (boss || role) {
    case 'waitress': return outfit({ shirt: '#ffffff', sleeve: -0.1, sleeveC: '#ffffff', gear: [['skirt', RED], ['pocket'], ['bowtie'], [p(3, ['cap', 'visorhair']), RED], ...some(4, 0.4, ['bun', p(5, HAIR)])].slice(0, 5) })
    case 'chef': return outfit({ shirt: '#f3f5fa', sleeve: -0.35, sleeveC: '#f3f5fa', pants: null, gear: [['chefhat', '#ffffff'], ['neckerchief'], ['apron', '#ffffff'], ...some(4, 0.35, ['tache', p(5, HAIR)])] })
    case 'worker': return outfit({ shirt: bare(8) ? null : p(1, ['#5a7ba5', '#6a8f5a', '#a5764a']), sleeve: bare(8) ? 9 : -0.12, sleeveC: p(1, ['#5a7ba5', '#6a8f5a', '#a5764a']), pants: bare(8) ? null : '#4a5570', gear: [[p(2, ['headset', 'workcap', 'headset'])], ...some(3, 0.5, ['toolbelt']), ...some(4, 0.4, ['hivis'])].map((g) => (g[0] === 'workcap' ? ['workcap', '#4f7fc0'] : g)) })
    case 'band': return outfit({ shirt: bare(8) ? null : p(1, ['#2a2c38', '#7a1f33', '#2f4b8a']), sleeve: bare(8) ? 9 : 0, pants: null, gear: [[p(2, ['spiky', 'long', 'mohawk', 'curls']), p(3, HAIR)], ...some(4, 0.5, ['shades']), ...some(5, 0.6, ['chain'])] })
    case 'party': return outfit({ shirt: bare(8) ? null : p(1, SHIRTS), sleeve: bare(8) ? 9 : -0.14, sleeveC: p(1, SHIRTS), pants: null, gear: [['partyhat'], ...some(3, 0.3, ['bowtie']), ...some(4, 0.3, ['glasses'])] })
    case 'office': return outfit({ shirt: '#eef2f8', sleeve: -0.35, sleeveC: p(1, ['#5fa8e0', '#8f9dad', '#3f4c6b']), pants: '#3a4358', gear: [['jacket', p(1, ['#5fa8e0', '#8f9dad', '#3f4c6b'])], ['tie', p(2, [RED, '#ffd23d', '#63b86a'])], ...hair(3), ...some(5, 0.5, ['glasses'])] })
    case 'biker': return outfit({ pants: null, shoes: '#15171d', gear: [['vest', '#23252e'], ['bandana', p(1, ['#15171d', RED])], ...some(2, 0.7, ['beard', p(3, HAIR)])] })
    case 'family': return outfit({ shirt: p(1, SHIRTS), sleeve: -0.16, sleeveC: p(1, SHIRTS), pants: bare(8) ? null : p(2, PANTS), gear: [...hair(3), ...some(5, 0.25, ['handbag', p(6, SHIRTS)])] })
    case 'guard': return outfit({ shirt: '#2a2f3d', sleeve: -0.35, sleeveC: '#2a2f3d', pants: '#20232d', shoes: '#15171d', gear: [['badge'], ['shades'], ['headset'], ['tie', '#15171d']] })
    case 'inspector': return outfit({ shirt: '#d9c79a', sleeve: -0.35, sleeveC: '#c9b482', pants: '#6b5744', gear: [['jacket', '#c9b482'], ['tie', '#63b86a'], ['glasses'], ['sidepart', '#d8dce2']] })
    case 'waiter': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#ffffff', pants: '#15171d', shoes: '#15171d', gear: [['vest', '#7a1f33'], ['bowtie'], ['sidepart', '#20202a'], ['tache', '#20202a']] })
    case 'headchef': return outfit({ shirt: '#f3f5fa', sleeve: -0.2, sleeveC: '#f3f5fa', pants: '#20232d', gear: [['chefhat', '#ffe04a'], ['apron', '#c9252b'], ['neckerchief'], ['tache', '#20202a'], ['beard', '#20202a']] })
    case 'butcher': return outfit({ shirt: '#c9d8e6', sleeve: 0, pants: '#3a4358', shoes: '#ffffff', gear: [['apron', '#f3d3d3'], ['hornhat'], ['beard', '#c9502a']] })
    case 'plumber': return outfit({ shirt: '#4f9be0', sleeve: -0.1, sleeveC: '#4f9be0', pants: '#8a5a3a', shoes: '#3f9b4a', gear: [['workcap', '#3f9b4a'], ['toolbelt'], ['tache', '#6b4021']] })
    case 'driver': return outfit({ shirt: '#8a5a30', sleeve: -0.12, sleeveC: '#8a5a30', pants: '#6b4524', shoes: '#15171d', gear: [['workcap', '#8a5a30'], ['hivis'], ['headset']] })
    case 'clown': return outfit({ shirt: '#ffd23d', sleeve: -0.35, sleeveC: '#4ec3ff', pants: '#ff4f8b', shoes: RED, gear: [['clownwig'], ['clownnose'], ['ruff'], ['tinyhat']] })
    case 'rockstar': return outfit({ pants: '#c9252b', shoes: GOLD, gear: [['vest', '#15171d'], ['mohawk', '#ff4f8b'], ['shades'], ['chain']] })
    case 'security': return outfit({ shirt: '#15171d', sleeve: -0.35, sleeveC: '#15171d', pants: '#15171d', shoes: '#15171d', gear: [['jacket', '#20232d'], ['shades'], ['headset'], ['badge'], ['tie', RED]] })
    case 'manager': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#58b0e8', pants: '#3a4358', shoes: '#5a3420', gear: [['jacket', '#58b0e8'], ['tie', RED], ['sidepart', '#7a4a28'], ['glasses']] })
    // The School: all grown-ups
    case 'parent': return outfit({ shirt: bare(8) ? null : p(1, SHIRTS), sleeve: bare(8) ? 9 : -0.3, sleeveC: p(1, SHIRTS), pants: bare(9) ? null : p(2, PANTS), gear: [...hair(3), ...some(5, 0.3, ['handbag', p(6, SHIRTS)]), ...some(7, 0.25, ['glasses']), ...some(8, 0.2, ['tache', p(4, HAIR)])] })
    case 'teacher': return outfit({ shirt: '#f2f2ee', sleeve: -0.35, sleeveC: p(1, ['#8a6f4e', '#5f7f6a', '#7d6a8f']), pants: '#5d5046', gear: [['jacket', p(1, ['#8a6f4e', '#5f7f6a', '#7d6a8f'])], ...hair(3), ['glasses'], ...some(5, 0.5, ['tie', p(6, ['#c9252b', '#ffd23d', '#4f9be0'])])] })
    case 'cook': return outfit({ shirt: '#e8f2f4', sleeve: -0.1, sleeveC: '#e8f2f4', pants: null, gear: [['beret', '#ffffff'], ['apron', '#8fd0d6'], ...some(4, 0.4, ['bun', p(5, HAIR)])] })
    case 'coach': return outfit({ shirt: p(1, ['#e0262b', '#2f7bff', '#3f9b4a']), sleeve: 0, pants: p(1, ['#e0262b', '#2f7bff', '#3f9b4a']), shoes: '#ffffff', gear: [['headband', '#ffffff'], ['chain'], ...some(3, 0.4, ['tache', p(4, HAIR)])] })
    case 'monitor': return outfit({ shirt: '#2f4b8a', sleeve: -0.35, sleeveC: '#2f4b8a', pants: '#33415f', shoes: '#15171d', gear: [['hivis'], ['cap', '#ffd23d'], ['glasses'], ['badge']] })
    case 'dinnerlady': return outfit({ shirt: '#f2b8cf', sleeve: -0.05, sleeveC: '#f2b8cf', pants: null, shoes: '#ffffff', gear: [['apron', '#ffffff'], ['bun', '#b9bdc6'], ['glasses'], ['neckerchief']] })
    case 'scientist': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#ffffff', pants: '#3a4358', shoes: '#15171d', gear: [['jacket', '#ffffff'], ['spiky', '#f2f4f8'], ['glasses'], ['tie', '#63b86a']] })
    case 'librarian': return outfit({ shirt: '#7d5a8f', sleeve: -0.35, sleeveC: '#7d5a8f', pants: null, shoes: '#5a3420', gear: [['skirt', '#4a3a5a'], ['bun', '#8a8f9a'], ['glasses'], ['chain']] })
    case 'caretaker': return outfit({ shirt: '#6a7f5a', sleeve: -0.1, sleeveC: '#6a7f5a', pants: '#4a5570', shoes: '#15171d', gear: [['workcap', '#4a5570'], ['toolbelt'], ['beard', '#a8a29a']] })
    case 'musicteacher': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#20202a', pants: '#20202a', shoes: '#15171d', gear: [['jacket', '#20202a'], ['bowtie'], ['long', '#d8dce2'], ['glasses']] })
    case 'busdriver': return outfit({ shirt: '#4f9be0', sleeve: -0.1, sleeveC: '#4f9be0', pants: '#33415f', shoes: '#15171d', gear: [['vest', '#2f3d5c'], ['workcap', '#2f3d5c'], ['tache', '#5b3420'], ['shades']] })
    case 'coachboss': return outfit({ shirt: '#e0262b', sleeve: 0, pants: '#e0262b', shoes: '#ffffff', gear: [['headband', '#ffd23d'], ['chain'], ['beard', '#3a2618']] })
    case 'deputy': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#5a5f6b', pants: '#3f434d', shoes: '#15171d', gear: [['jacket', '#5a5f6b'], ['tie', '#3f9b4a'], ['sidepart', '#20202a'], ['tache', '#20202a']] })
    case 'headteacher': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#1f2430', pants: '#1f2430', shoes: '#15171d', gear: [['jacket', '#1f2430'], ['tophat', '#1f2430'], ['glasses'], ['tie', '#8f1f2a']] })
    // Infinity Tower
    case 'visitor': return outfit({ shirt: bare(8) ? null : p(1, SHIRTS), sleeve: bare(8) ? 9 : -0.35, sleeveC: p(1, SHIRTS), pants: p(2, PANTS), gear: [...hair(3), ...some(5, 0.4, ['handbag', p(6, SHIRTS)]), ...some(7, 0.3, ['shades'])] })
    case 'clerk': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#7a1f33', pants: '#3a2a33', gear: [['vest', '#7a1f33'], ['tie', GOLD], ...hair(3)] })
    case 'courier': return outfit({ shirt: '#e8842e', sleeve: -0.1, sleeveC: '#e8842e', pants: '#4a5570', shoes: '#15171d', gear: [['cap', '#e8842e'], ...some(2, 0.5, ['toolbelt']), ...some(3, 0.4, ['beard', p(4, HAIR)])] })
    case 'geek': return outfit({ shirt: p(1, ['#3f4c6b', '#4fa39a', '#6b4f8f']), sleeve: -0.12, sleeveC: p(1, ['#3f4c6b', '#4fa39a', '#6b4f8f']), pants: '#4c5a6b', gear: [['glasses'], ...hair(3), ...some(5, 0.5, ['headset'])] })
    case 'tourist': return outfit({ shirt: p(1, ['#ff8a5a', '#5fc0e0', '#ffd23d', '#8fd06a']), sleeve: -0.08, sleeveC: p(1, ['#ff8a5a', '#5fc0e0', '#ffd23d', '#8fd06a']), pants: '#e3dcc8', gear: [[p(2, ['cap', 'beret', 'shades']), W], ...some(3, 0.6, ['handbag', p(4, SHIRTS)]), ...some(5, 0.4, ['shades'])] })
    case 'porter': return outfit({ shirt: '#a3122a', sleeve: -0.35, sleeveC: '#a3122a', pants: '#2b2230', shoes: '#15171d', gear: [['vest', '#a3122a'], ['tinyhat'], ['badge']] })
    case 'bather': return outfit({ shirt: null, pants: p(1, ['#ff8a5a', '#4fc0b5', '#ffd23d', '#b27be0']), pantsCut: -0.1, gear: [...some(2, 0.6, ['bandana', '#ffffff']), ...hair(4).slice(0, 1)].slice(0, 1) })
    case 'masseur': return outfit({ shirt: '#e6f4ee', sleeve: 0, sleeveC: '#e6f4ee', pants: '#e6f4ee', gear: [['headband', '#4fc0b5'], ...some(3, 0.5, ['bun', p(4, HAIR)])] })
    case 'rich': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: p(1, ['#3a2f5f', '#1f2430', '#6b1f3a']), pants: '#1f2430', shoes: '#15171d', gear: [['jacket', p(1, ['#3a2f5f', '#1f2430', '#6b1f3a'])], [p(2, ['bowtie', 'chain', 'chain'])], ...hair(3), ...some(5, 0.3, ['tophat', '#1f2430'])] })
    case 'butler': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#15171d', pants: '#15171d', shoes: '#15171d', gear: [['jacket', '#15171d'], ['bowtie'], ['sidepart', '#8a8f9a'], ...some(3, 0.5, ['tache', '#8a8f9a'])] })
    case 'doorman': return outfit({ shirt: '#8f1f2a', sleeve: -0.35, sleeveC: '#8f1f2a', pants: '#1f2430', shoes: '#15171d', gear: [['jacket', '#8f1f2a'], ['tophat', '#8f1f2a'], ['badge'], ['tache', '#3a2618']] })
    case 'meetingmaker': return outfit({ shirt: '#ffffff', sleeve: -0.2, sleeveC: '#ffffff', pants: '#4c5a6b', shoes: '#5a3420', gear: [['tie', '#ff7a3d'], ['headset'], ['sidepart', '#6b4021'], ['glasses']] })
    case 'itguy': return outfit({ shirt: '#2f7a4a', sleeve: -0.1, sleeveC: '#2f7a4a', pants: '#33415f', shoes: '#ffffff', gear: [['curls', '#6b4021'], ['glasses'], ['beard', '#6b4021'], ['chain']] })
    case 'engineer': return outfit({ shirt: '#33415f', sleeve: -0.1, sleeveC: '#33415f', pants: '#33415f', shoes: '#15171d', gear: [['hivis'], ['workcap', '#ffd23d'], ['toolbelt']] })
    case 'prototype': return outfit({ shirt: '#c3ccd6', sleeve: -0.35, sleeveC: '#8b97a5', pants: '#56637a', shoes: '#4fb4ff', gear: [['hornhat'], ['shades'], ['vest', '#56637a']] })
    case 'spamaster': return outfit({ shirt: '#4fc0b5', sleeve: 0, sleeveC: '#4fc0b5', pants: '#e6f4ee', shoes: '#ffffff', gear: [['headband', '#ffffff'], ['bun', '#20202a'], ['beard', '#20202a'], ['neckerchief']] })
    case 'concierge': return outfit({ shirt: '#3a2f5f', sleeve: -0.35, sleeveC: '#3a2f5f', pants: '#15171d', shoes: '#15171d', gear: [['jacket', '#3a2f5f'], ['tie', GOLD], ['sidepart', '#15171d'], ['tache', '#15171d'], ['badge']] })
    case 'pilot': return outfit({ shirt: '#ffffff', sleeve: -0.1, sleeveC: '#ffffff', pants: '#1f2a44', shoes: '#15171d', gear: [['workcap', '#1f2a44'], ['shades'], ['tie', '#1f2a44'], ['headset']] })
    case 'tycoon': return outfit({ shirt: '#ffffff', sleeve: -0.35, sleeveC: '#4a4f5f', pants: '#4a4f5f', shoes: '#f3bf33', gear: [['jacket', '#4a4f5f'], ['tophat', '#2a2e3a'], ['tie', '#f3bf33'], ['chain'], ['tache', '#d8dce2']] })
    default: return outfit({ shirt: bare(8) ? null : p(1, SHIRTS), sleeve: bare(8) ? 9 : p(4, [0.0, -0.14, -0.35]), sleeveC: p(1, SHIRTS), pants: bare(8) || bare(11) ? null : p(2, PANTS), shoes: null, gear: [...hair(3), ...some(5, 0.2, ['glasses']), ...some(7, 0.15, ['handbag', p(8, SHIRTS)]), ...some(9, 0.12, ['beard', p(4, HAIR)])] })
  }
}
// What a class wears on the head of the player's own avatar, unless a hat was chosen: [gear, colour]
export const CLASS_HAT = { brawler: ['headband', '#ff7a1a'], waiter: ['beret', '#2a2f3c'], chef: ['chefhat', '#ffffff'], pitcher: ['cap', '#2f7bff'], bouncer: ['shades', '#ffffff'], rocker: ['mohawk', '#e0262b'], dentist: ['short', '#d8dce2'], landlord: ['tophat', '#1f5f3c'] }
export function gearGeometry(id) {
  const k = new Kit()
  k.shade = 0.12
  detail.low = COARSE_POINTER
  GEAR[id][1](k)
  detail.low = false
  return k.geometry()
}
