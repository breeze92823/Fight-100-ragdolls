// Every sound in the game is computed here (no audio files). Pure functions on Float32Arrays, run in
// a worker so nothing stutters. `master` brings all of them to a similar loudness.
export const RATE = 22050
const TAU = Math.PI * 2
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1
const u = () => (rnd() + 1) / 2
export function reseed(n) {
  seed = (n % 2147483646) + 1
}
export function render(sec, fn) {
  const n = Math.floor(sec * RATE)
  const o = new Float32Array(n)
  for (let i = 0; i < n; i++) o[i] = fn(i / RATE, i)
  return o
}
export function lowpass(x, hz) {
  const k = 1 - Math.exp((-TAU * hz) / RATE)
  let y = 0
  for (let i = 0; i < x.length; i++) x[i] = y += (x[i] - y) * k
  return x
}
export function highpass(x, hz) {
  const k = 1 - Math.exp((-TAU * hz) / RATE)
  let y = 0
  for (let i = 0; i < x.length; i++) (y += (x[i] - y) * k), (x[i] -= y)
  return x
}
export function band(x, hz, q, gain = 1) {
  const w = (TAU * Math.min(hz, RATE * 0.45)) / RATE
  const a = Math.sin(w) / (2 * q)
  const b0 = a / (1 + a)
  const a1 = (-2 * Math.cos(w)) / (1 + a)
  const a2 = (1 - a) / (1 + a)
  const o = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const y = b0 * (x[i] - x2) - a1 * y1 - a2 * y2
    x2 = x1
    x1 = x[i]
    y2 = y1
    y1 = y
    o[i] = y * gain
  }
  return o
}
export function mix(...p) {
  const o = new Float32Array(Math.max(...p.map((x) => x.length)))
  for (const x of p) for (let i = 0; i < x.length; i++) o[i] += x[i]
  return o
}
export function norm(x, peak = 0.9) {
  let m = 1e-6
  for (const v of x) m = Math.max(m, Math.abs(v))
  const k = peak / m
  // Short fades so nothing clicks
  const f = Math.min(60, x.length >> 2)
  for (let i = 0; i < x.length; i++) x[i] *= k * Math.min(1, (i + 1) / 12, (x.length - i) / f)
  return x
}
const thump = (len, f0, f1, decay, g = 1, drop = 28) => {
  let p = 0
  return render(len, (t) => ((p += (f1 + (f0 - f1) * Math.exp(-t * drop)) / RATE), Math.sin(p * TAU) * Math.exp(-t * decay) * g))
}
const noise = (len, decay, g = 1) => render(len, (t) => rnd() * Math.exp(-t * decay) * g)
const tone = (len, hz, decay, g = 1) => render(len, (t) => Math.sin(t * hz * TAU) * Math.exp(-t * decay) * g)
const at = (x, s) => {
  const o = new Float32Array(x.length + Math.floor(s * RATE))
  o.set(x, Math.floor(s * RATE))
  return o
}
const ping = (list, len) => mix(...list.map(([f, d, g]) => tone(len, f, d, g)))
const crack = (hz, g, d = 160) => highpass(noise(0.05, d, g), hz)
const thud = (len, d, hz, g) => lowpass(noise(len, d, g), hz)
const sweep = (len, a, b, q = 1.2) => {
  // Air: noise through a moving band
  const n = render(len, (t) => rnd() * Math.sin((t / len) * Math.PI) ** 2)
  return mix(band(n.slice(), a, q), band(render(len, (t) => rnd() * Math.sin((t / len) * Math.PI) ** 2 * (t / len)), b, q, 1.3))
}

// A cartoon voice: a buzzing throat through moving vowel formants. syl = [[vowel, length, pitch bend], ...]
const VOWEL = { a: [760, 1200, 2500], o: [480, 850, 2400], u: [330, 780, 2300], e: [520, 1850, 2550], i: [300, 2250, 3000], m: [240, 900, 2200] }
function voice(syl, base, { rough = 0.05, breath = 0.05, vib = 0 } = {}) {
  const total = syl.reduce((n, s) => n + s[1], 0)
  const n = Math.floor(total * RATE)
  const src = new Float32Array(n)
  let ph = u()
  let i = 0
  const parts = []
  for (const [vw, len, bend = 0, g = 1] of syl) {
    const m = Math.floor(len * RATE)
    parts.push([vw, i, m])
    for (let k = 0; k < m && i < n; k++, i++) {
      const t = k / m
      const f = base * (1 + bend * t) * (1 + vib * Math.sin((i / RATE) * 38)) * (1 + rnd() * rough)
      ph += f / RATE
      const s = ph % 1
      const env = Math.min(1, t * 9, (1 - t) * 6) * g
      src[i] = ((s < 0.42 ? Math.sin((s / 0.42) * Math.PI) : 0) - 0.27 + rnd() * breath) * env
    }
  }
  const out = new Float32Array(n)
  for (const [vw, from, m] of parts) {
    const seg = src.slice(from, from + m)
    VOWEL[vw].forEach((f, k) => {
      const b = band(seg, f * (base > 260 ? 1.18 : 1), 5 + k * 2, [1, 0.75, 0.3][k])
      for (let q = 0; q < b.length; q++) out[from + q] += b[q]
    })
  }
  return norm(out)
}
const crowd = (len, n, base, bend, vowels = 'ao') => {
  const p = []
  for (let i = 0; i < n; i++) p.push(at(voice([[vowels[i % vowels.length], len * (0.6 + u() * 0.4), bend]], base * (0.7 + u() * 0.8), { breath: 0.15 }), u() * 0.12))
  return norm(mix(...p))
}

// --- Impacts: every material rings differently. v = variation 0..3 ---------------------------------------------------
const K = (v) => [1, 1.12, 0.9, 1.22][v]
const IMPACT = {
  glass: (v) => mix(crack(3800, 0.8), ping([[2600 * K(v), 26, 0.5], [4100 * K(v), 34, 0.35], [5700 * K(v), 44, 0.2]], 0.22)),
  metal: (v) => mix(crack(2200, 0.7), thump(0.1, 260, 120, 34, 0.6), ping([[620 * K(v), 9, 0.5], [1480 * K(v), 12, 0.4], [2330 * K(v), 15, 0.3], [3650 * K(v), 22, 0.16]], 0.5)),
  wood: (v) => mix(crack(1400, 0.6), thump(0.12, 420 * K(v), 190 * K(v), 32, 1), band(noise(0.14, 34), 900 * K(v), 3, 1.6)),
  plastic: (v) => mix(crack(1800, 0.5), band(noise(0.1, 48), 1500 * K(v), 4, 2), thump(0.08, 520 * K(v), 280, 44, 0.7)),
  food: (v) => mix(thud(0.16, 24, 900 * K(v), 1.2), band(render(0.2, (t) => rnd() * Math.exp(-t * 18) * (0.5 + 0.5 * Math.sin(t * 190))), 620 * K(v), 2, 1.5)),
  ceramic: (v) => mix(crack(3000, 0.9), ping([[1750 * K(v), 24, 0.6], [2900 * K(v), 30, 0.4], [4300 * K(v), 40, 0.2]], 0.2), thump(0.06, 380, 200, 50, 0.4)),
  body: (v) => mix(crack(1500, 0.5), thud(0.12, 34, 1500 * K(v), 1), thump(0.17, 230 * K(v), 72, 21, 1.1)),
  ice: (v) => mix(crack(4200, 0.9), ping([[3100 * K(v), 38, 0.4], [4700 * K(v), 46, 0.3]], 0.14), thump(0.08, 500, 260, 44, 0.5)),
  paper: (v) => mix(thud(0.12, 30, 1900 * K(v), 1), highpass(noise(0.1, 40, 0.5), 3000)),
  cloth: (v) => mix(thud(0.18, 20, 500 * K(v), 1.2), thump(0.12, 130, 70, 24, 0.7)),
  rubber: (v) => mix(thump(0.2, 210 * K(v), 130, 14, 1, 10), thud(0.07, 60, 700, 0.6)),
  balloon: (v) => mix(crack(1200, 1.4, 90), thump(0.1, 700 * K(v), 120, 40, 0.8)),
}
const shards = (len, n, lo, hi, d) => {
  const p = []
  for (let i = 0; i < n; i++) p.push(at(tone(0.14, lo + u() * (hi - lo), d * (0.7 + u()), 0.25 + u() * 0.3), u() * u() * len))
  return mix(...p)
}
const BREAK = {
  glass: () => mix(crack(2600, 1.6, 40), shards(0.4, 26, 2400, 7200, 40), thump(0.1, 300, 120, 30, 0.6)),
  ceramic: () => mix(crack(2000, 1.6, 50), shards(0.3, 20, 1500, 4600, 48), thump(0.12, 340, 130, 30, 0.8)),
  wood: () => mix(...[0, 0.04, 0.09, 0.15].map((s) => at(IMPACT.wood(Math.floor(u() * 4)), s)), crack(1000, 1.6, 26)),
  metal: () => mix(...[0, 0.06, 0.15, 0.27].map((s) => at(IMPACT.metal(Math.floor(u() * 4)), s))),
  plastic: () => mix(...[0, 0.03, 0.08].map((s) => at(IMPACT.plastic(Math.floor(u() * 4)), s)), crack(1700, 1.2, 40)),
  food: () => mix(thud(0.34, 11, 800, 1.6), band(noise(0.35, 11), 520, 1.6, 2), thump(0.2, 160, 60, 14)),
  ice: () => mix(crack(3000, 1.8, 40), shards(0.32, 24, 3000, 7600, 52), thump(0.1, 400, 200, 34, 0.6)),
  paper: () => mix(highpass(render(0.35, (t) => rnd() * Math.exp(-t * 9) * (0.4 + 0.6 * Math.abs(Math.sin(t * 90)))), 1500), thud(0.14, 24, 900, 1)),
  cloth: () => mix(render(0.4, (t) => rnd() * Math.exp(-t * 8) * 0.8), thump(0.25, 120, 50, 12)),
}
BREAK.rubber = BREAK.cloth
BREAK.balloon = () => mix(crack(900, 2, 60), thump(0.12, 800, 90, 34, 1))
BREAK.body = BREAK.food

const S = {
  // Swings
  swishL: () => sweep(0.16, 1700, 2600), swishM: () => sweep(0.24, 1000, 1600), swishH: () => mix(sweep(0.4, 480, 900, 0.9), sweep(0.36, 1200, 700, 1)),
  punch0: () => mix(crack(2100, 1), thud(0.1, 42, 2100, 1), thump(0.16, 290, 104, 25, 0.9)), punch1: () => mix(crack(2400, 0.9), thud(0.09, 48, 2400, 1), thump(0.15, 330, 118, 27, 0.9)),
  punch2: () => mix(crack(1900, 1), thud(0.11, 40, 1800, 1), thump(0.17, 262, 96, 23, 1)), punch3: () => mix(crack(2300, 1), thud(0.1, 44, 2200, 1), thump(0.16, 310, 110, 25, 0.9)),
  heavy0: () => mix(crack(1300, 1.5, 90), thud(0.24, 20, 1100, 1.3), thump(0.42, 200, 44, 9.5, 1.5)), heavy1: () => mix(crack(1200, 1.5, 90), thud(0.26, 19, 1000, 1.3), thump(0.44, 180, 40, 9, 1.5)), heavy2: () => mix(crack(1500, 1.4, 90), thud(0.22, 22, 1250, 1.3), thump(0.4, 220, 48, 10, 1.5)),
  crit: () => mix(crack(1600, 1.4, 60), thump(0.5, 260, 40, 8, 1.4), ping([[880, 9, 0.4], [1320, 10, 0.35], [1760, 12, 0.25]], 0.45)),
  ko: () => mix(crack(1700, 1.2, 50), thud(0.45, 9, 1300, 1.1), thump(1.0, 240, 30, 4, 1.6)),
  guard: () => mix(thud(0.12, 40, 850, 1.1), thump(0.14, 170, 100, 26)), perfect: () => mix(ping([[1568, 6, 0.8], [2349, 8, 0.55], [3136, 11, 0.35]], 0.6), crack(3000, 0.8)),
  guardbreak: () => mix(BREAK.wood(), thump(0.35, 320, 50, 11)),
  slam: () => mix(thump(1.1, 120, 28, 3.6, 1.7), thud(0.6, 8, 500, 1.3), crack(900, 1.4, 40)), slamUp: () => norm(render(0.3, (t) => Math.sin(TAU * (140 * t + 900 * t * t)) * Math.min(1, t * 14) * 0.6 + rnd() * t * 0.8)),
  step0: () => mix(thud(0.06, 70, 520, 1), thump(0.07, 110, 70, 50)), step1: () => mix(thud(0.06, 74, 600, 1), thump(0.07, 122, 76, 50)),
  land: () => mix(thud(0.14, 30, 480, 1), thump(0.18, 120, 55, 20)), jump: () => sweep(0.18, 700, 1200),
  fall0: () => mix(thud(0.22, 18, 600, 1), thump(0.3, 130, 46, 13, 1.1)), fall1: () => mix(thud(0.2, 20, 700, 1), thump(0.26, 146, 52, 14, 1.1)), fall2: () => mix(thud(0.24, 17, 520, 1), thump(0.32, 116, 42, 12, 1.1)),
  // Cartoon bits
  tooth: () => ping([[3300, 40, 0.8], [5200, 52, 0.4]], 0.08), toothpop: () => mix(crack(2600, 0.8), ping([[1900, 30, 0.6], [2850, 36, 0.4]], 0.12)),
  pop: () => mix(thump(0.16, 900, 170, 24, 1.2, 36), crack(900, 0.8, 70)), limb: () => mix(thump(0.2, 700, 110, 18, 1.2, 30), at(BREAK.food(), 0.03), crack(700, 1, 50)),
  boing: () => { let p = 0; return render(0.5, (t) => ((p += (180 + 130 * Math.sin(t * 42) * Math.exp(-t * 5) + 160 * t) / RATE), Math.sin(p * TAU) * Math.exp(-t * 6))) },
  bong: () => mix(ping([[392, 2.6, 0.9], [784, 3.4, 0.5], [1180, 4.4, 0.45], [1960, 6, 0.3]], 1.3), crack(1500, 0.6)),
  squirt: () => band(render(0.42, (t) => rnd() * Math.min(1, t * 20) * Math.exp(-t * 5) * (0.55 + 0.45 * Math.sin(t * 140))), 1100, 1.4, 2), splat: () => mix(thud(0.2, 18, 1000, 1.4), band(noise(0.24, 16), 640, 2, 2)),
  slip: () => { let p = 0; return render(0.4, (t) => ((p += (500 + 1500 * t) / RATE), Math.sin(p * TAU) * Math.sin((t / 0.4) * Math.PI))) },
  whistle: () => { let p = 0; return render(0.7, (t) => ((p += (1900 - 1500 * t) / RATE), Math.sin(p * TAU) * 0.6 * Math.min(1, t * 20) * (1 - t / 0.7))) },
  grab: () => mix(thud(0.08, 50, 900, 0.8), thump(0.1, 240, 330, 34, 0.7, 6)), drop: () => mix(thud(0.1, 40, 700, 0.8), thump(0.1, 260, 140, 34, 0.6)), throw: () => mix(sweep(0.26, 900, 2000), thump(0.12, 180, 90, 26, 0.4)),
  zap: () => highpass(render(0.4, (t) => (Math.sign(Math.sin(t * 118 * TAU)) * 0.5 + rnd() * 0.8) * (u() > 0.35 ? 1 : 0.1) * Math.exp(-t * 6)), 500), fizz: () => highpass(noise(0.7, 5, 0.8), 3000),
  freeze: () => mix(shards(0.5, 22, 2400, 6000, 18), highpass(render(0.6, (t) => rnd() * Math.exp(-t * 6) * 0.5), 3500)), splash: () => mix(band(noise(0.5, 8), 900, 0.8, 2), highpass(noise(0.4, 10, 0.5), 2200)),
  fire: () => mix(lowpass(render(0.9, (t) => rnd() * Math.min(1, t * 8) * Math.exp(-t * 3)), 900), crack(500, 0.6, 20)), hiss: () => highpass(render(1.2, (t) => rnd() * Math.min(1, t * 10) * Math.exp(-t * 1.6)), 2200),
  boom: () => mix(thump(1.6, 110, 24, 2.6, 1.8), lowpass(noise(1.4, 3.6, 1.6), 700), crack(700, 1.6, 22)), poof: () => mix(lowpass(noise(0.4, 9, 1.2), 1100), thump(0.2, 200, 80, 18, 0.6)),
  sonic: () => mix(thump(0.9, 90, 38, 4, 1.6), render(0.9, (t) => (((t * 74) % 1) - 0.5) * Math.exp(-t * 4))), twang: () => mix(ping([[196, 5, 0.7], [294, 5.5, 0.5], [392, 6, 0.5], [587, 7, 0.3]], 0.8), crack(1500, 0.6)),
  drum: () => mix(thump(0.4, 190, 80, 12, 1.4), crack(1500, 0.5)), cymbal: () => highpass(mix(noise(1.2, 3.4, 0.8), ping([[3200, 4, 0.2], [4700, 5, 0.2], [6100, 5, 0.15]], 1.2)), 2500), keys: () => mix(...[262, 294, 311, 370, 415].map((f, i) => at(tone(0.5, f, 6, 0.4), i * 0.012))),
  feedback: () => render(0.8, (t) => Math.sin(TAU * (2100 + 60 * Math.sin(t * 31)) * t) * Math.sin((t / 0.8) * Math.PI) * 0.6), ringring: () => render(0.7, (t) => (Math.sin(t * 1320 * TAU) + Math.sin(t * 1690 * TAU)) * (Math.sin(t * 24 * TAU) > 0 ? 0.5 : 0.1) * Math.exp(-t * 1.5)),
  toot: () => { let p = 0; return render(0.5, (t) => ((p += (330 + 90 * t) / RATE), ((p % 1) - 0.5) * Math.min(1, t * 24) * Math.min(1, (0.5 - t) * 9))) }, coins: () => mix(...Array.from({ length: 9 }, (_, i) => at(ping([[2400 + u() * 1400, 20, 0.5], [3900 + u() * 1000, 26, 0.3]], 0.2), i * 0.045))),
  hole: () => { let p = 0; return render(3.2, (t) => ((p += (46 + 60 * (t / 3.2) ** 2) / RATE), (Math.sin(p * TAU) + 0.5 * ((p * 2) % 1 - 0.5) + rnd() * 0.25 * (t / 3.2)) * Math.min(1, t * 3))) },
  nukeFall: () => { let p = 0; return render(1.25, (t) => ((p += (1500 - 1050 * t) / RATE), Math.sin(p * TAU) * 0.55 * Math.min(1, t * 8))) }, nuke: () => mix(thump(2.8, 90, 20, 1.4, 1.9), lowpass(noise(2.6, 1.7, 1.7), 520), crack(500, 1.8, 14)),
  // The player
  hurt0: () => mix(thud(0.16, 26, 900, 1.2), thump(0.24, 170, 60, 15, 1.2)), hurt1: () => mix(thud(0.16, 28, 1000, 1.2), thump(0.24, 190, 66, 15, 1.2)), out: () => mix(thump(1.3, 200, 26, 3, 1.5), voice([['o', 0.5, -0.5]], 130)), heart: () => mix(thump(0.5, 72, 40, 12, 1.2), at(thump(0.3, 62, 36, 14, 0.9), 0.19)),
  eat: () => mix(...[0, 0.13, 0.27].map((s) => at(mix(crack(1800, 0.7, 60), thud(0.08, 40, 1300, 0.9)), s))), heal: () => mix(...[523, 659, 784].map((f, i) => at(tone(0.5, f, 6, 0.5), i * 0.07))), charged: () => mix(tone(0.25, 660, 14), at(tone(0.3, 990, 12), 0.05)), revive: () => mix(...[392, 523, 659, 784, 1047].map((f, i) => at(tone(0.8, f, 4, 0.45), i * 0.07))),
  // Interface
  hover: () => tone(0.05, 900, 70), press: () => mix(thump(0.09, 420, 180, 40), noise(0.02, 220, 0.4)), release: () => tone(0.07, 640, 55), denied: () => render(0.22, (t) => Math.sign(Math.sin(t * 130 * TAU)) * Math.exp(-t * 14)), open: () => mix(sweep(0.2, 900, 1700), tone(0.14, 520, 22, 0.4)), close: () => mix(sweep(0.16, 1500, 800), tone(0.1, 380, 26, 0.4)),
  coin: () => mix(tone(0.2, 1320, 18), at(tone(0.24, 1980, 16), 0.05)), buy: () => mix(S.coins(), at(ping([[1047, 6, 0.6], [1568, 7, 0.5]], 0.6), 0.1)), tick: () => tone(0.04, 1500, 90), combo: () => tone(0.12, 880, 24), power: () => mix(...[330, 440, 554, 659].map((f, i) => at(tone(0.7, f, 5, 0.5), i * 0.05))),
  goal: () => mix(...[523, 659, 784, 1047].map((f, i) => at(mix(tone(0.9, f, 4, 0.6), tone(0.9, f * 2, 6, 0.2)), i * 0.085))), count: () => mix(tone(0.16, 740, 20, 0.7), thump(0.12, 300, 150, 30, 0.6)), boss: () => mix(...[110, 131, 165, 220].map((f) => render(1.6, (t) => (((t * f) % 1) - 0.5) * Math.exp(-t * 2) * Math.min(1, t * 40))), thump(0.9, 130, 34, 5, 1.6)),
  event: () => mix(...[0, 0.16, 0.32].map((s) => at(ping([[988, 9, 0.7], [1319, 10, 0.5]], 0.3), s))), clear: () => mix(...[523, 659, 784, 1047, 1319, 1568].map((f, i) => at(mix(tone(1.6, f, 2.2, 0.5), render(1.6, (t) => (((t * f) % 1) - 0.5) * Math.exp(-t * 3) * 0.25)), i * 0.1))),
  cheer: () => crowd(1.7, 14, 240, 0.2, 'aeo'), gasp: () => crowd(0.8, 12, 260, -0.2, 'oa'), laugh: () => mix(...[0, 0.13, 0.26, 0.39].map((s) => at(voice([['a', 0.12, -0.2]], 210), s))),
}
for (const mat in IMPACT) for (let v = 0; v < 4; v++) S[`i_${mat}${v}`] = () => IMPACT[mat](v)
for (const mat in BREAK) S[`b_${mat}`] = BREAK[mat]
// Voice reactions: a few throats, several moods
const OW = [[['a', 0.1, 0.1], ['u', 0.14, -0.3]], [['u', 0.2, -0.35]], [['e', 0.08, 0.2], ['a', 0.16, -0.3]], [['o', 0.22, -0.4]], [['a', 0.16, -0.2]], [['i', 0.12, 0.2], ['a', 0.12, -0.4]]]
OW.forEach((s, i) => (S['ow' + i] = () => voice(s, [170, 130, 230, 115, 200, 290][i], { rough: 0.08 })))
const SCREAM = [[['a', 0.7, -0.35]], [['i', 0.2, 0.3], ['a', 0.5, -0.3]], [['o', 0.6, -0.5]], [['u', 0.15, 0.4], ['a', 0.6, -0.45]]]
SCREAM.forEach((s, i) => (S['scream' + i] = () => voice(s, [260, 340, 190, 300][i], { rough: 0.06, vib: 0.05 })))
const GRR = [[['m', 0.12, 0], ['a', 0.24, 0.1]], [['o', 0.3, 0.15]], [['e', 0.1, 0], ['a', 0.22, 0.2]]]
GRR.forEach((s, i) => (S['grr' + i] = () => voice(s, [105, 92, 128][i], { rough: 0.28, breath: 0.16 })))
for (let i = 0; i < 8; i++) S['syl' + i] = () => voice([['aeiouaoe'[i], 0.085 + (i % 3) * 0.02, (i % 2 ? 1 : -1) * 0.12]], 190)
// Loops for the rooms
const loop = (x, f = 0.4) => {
  const n = Math.floor(f * RATE)
  const o = x.slice(0, x.length - n)
  for (let i = 0; i < n; i++) o[i] = o[i] * (i / n) + x[x.length - n + i] * (1 - i / n)
  return o
}
const LOOPS = {
  chatter: () => { const p = []; for (let i = 0; i < 90; i++) p.push(at(voice([['aeiou'[i % 5], 0.09 + u() * 0.1, rnd() * 0.2], ['oaeui'[i % 5], 0.08 + u() * 0.1, rnd() * 0.2]], 110 + u() * 190), u() * 6).map((x) => x * (0.3 + u() * 0.02))); return lowpass(mix(...p).slice(0, 6.4 * RATE), 1300) },
  sizzle: () => highpass(render(3, () => rnd() * (u() > 0.985 ? 1 : 0.32)), 2400), hum: () => render(3, (t) => Math.sin(t * 50 * TAU) * 0.7 + Math.sin(t * 100 * TAU) * 0.35 + Math.sin(t * 151 * TAU) * 0.12 + rnd() * 0.05), drip: () => { const o = new Float32Array(4 * RATE); for (const [s, f] of [[0.3, 1500], [1.7, 1250], [2.9, 1700]]) { const d = thump(0.14, f, f * 1.7, 30, 0.8, 10); d.forEach((x, i) => (o[Math.floor(s * RATE) + i] += x)) } return o },
  wind: () => lowpass(render(4, (t) => rnd() * (0.6 + 0.4 * Math.sin((t / 4) * TAU))), 420), flameloop: () => lowpass(render(1.2, () => rnd()), 1100), rayloop: () => render(1, (t) => Math.sin(t * 420 * TAU + Math.sin(t * 60 * TAU) * 2) * 0.5 + rnd() * 0.1),
}
// The hub: a garage door running down its rails, the ring of a stand, the air of a big hall, the machine
S.shutter = () => mix(band(render(0.5, (t) => rnd() * (0.35 + 0.65 * Math.abs(Math.sin(t * 74))) * Math.min(1, t * 14) * (1 - t / 0.55)), 1500, 0.8, 1.6), ...[0.02, 0.09, 0.16, 0.23, 0.3].map((s, i) => at(ping([[410 + i * 23, 26, 0.3], [930 + i * 31, 34, 0.2]], 0.16), s)), at(mix(thump(0.22, 120, 50, 18, 1.3), ping([[300, 14, 0.4], [710, 18, 0.3]], 0.3)), 0.36))
S.ring = () => mix(ping([[784, 7, 0.6], [1175, 9, 0.35]], 0.4), at(ping([[1175, 8, 0.4]], 0.35), 0.06))
// Traps: doors, the dial, frying, flattening
S.doorshut = () => mix(thump(0.4, 150, 42, 11, 1.6), crack(900, 1.3, 50), at(ping([[340, 16, 0.4], [820, 22, 0.25]], 0.24), 0.05))
S.dooropen = () => { let p = 0; return mix(render(0.42, (t) => ((p += (210 + 160 * t + 40 * Math.sin(t * 60)) / RATE), ((p % 1) - 0.5) * 0.35 * Math.sin((t / 0.42) * Math.PI))), at(thud(0.1, 40, 700, 0.8), 0.28)) }
S.doorbang = () => mix(thump(0.3, 135, 50, 15, 1.4), thud(0.14, 30, 620, 1.1), at(mix(thump(0.2, 150, 60, 18, 0.9), crack(1300, 0.4)), 0.11))
S.dial = () => mix(...[0, 0.06, 0.12, 0.2].map((s) => at(mix(crack(2200, 0.7), tone(0.05, 700, 70, 0.4)), s)), at(thump(0.3, 90, 50, 10, 0.9), 0.26))
S.glug = () => mix(...[0, 0.12, 0.22, 0.34, 0.44].map((s, i) => at(thump(0.13, 240 + i * 60, 420 + i * 80, 22, 0.8, 9), s)), highpass(noise(0.6, 5, 0.3), 2600))
S.sizzleup = () => highpass(render(1.1, (t) => rnd() * (u() > 0.93 ? 1 : 0.4) * Math.min(1, t * 18) * Math.exp(-t * 2.6)), 2100)
S.squash = () => mix(thud(0.24, 14, 520, 1.3), thump(0.3, 300, 60, 13, 1), at(band(noise(0.16, 20), 760, 2, 1.4), 0.06))
LOOPS.freezer = () => mix(render(3, (t) => Math.sin(t * 62 * TAU) * 0.5 + Math.sin(t * 124 * TAU) * 0.3 + Math.sin(t * 187 * TAU) * 0.12), lowpass(render(3, (t) => rnd() * (0.6 + 0.4 * Math.sin((t / 3) * TAU))), 700))
LOOPS.fry = () => highpass(render(2, () => rnd() * (u() > 0.965 ? 1 : 0.36)), 1700)
LOOPS.hall = () => lowpass(render(5, (t) => rnd() * (0.7 + 0.3 * Math.sin((t / 5) * TAU)) + Math.sin(t * 60 * TAU) * 0.05), 260)
LOOPS.arcade = () => { const o = new Float32Array(Math.floor(4 * RATE)); [523, 659, 784, 1047, 784, 659, 587, 880].forEach((f, i) => { const p = ping([[f, 7, 0.4], [f * 2, 10, 0.16]], 0.45); const s = Math.floor(i * 0.5 * RATE); for (let k = 0; k < p.length && s + k < o.length; k++) o[s + k] += p[k] }); return o }
for (const k in LOOPS) S['l_' + k] = () => loop(LOOPS[k](), k === 'drip' || k === 'arcade' ? 0.05 : 0.35)

// --- Music ------------------------------------------------------------------------------------------------------------------
const N = (n) => 440 * 2 ** ((n - 69) / 12)
const SONG = {
  // "Flop Around the Clock": eight bars of swinging diner rock and roll in A. All layers share one grid.
  diner: { bpm: 148, bars: 8, roots: [45, 45, 50, 45, 52, 50, 45, 52], swing: 0.16 },
  boss: { bpm: 164, bars: 4, roots: [40, 40, 43, 39], swing: 0 },
  final: { bpm: 176, bars: 4, roots: [38, 41, 36, 37], swing: 0 },
  victory: { bpm: 132, bars: 4, roots: [48, 53, 55, 48], swing: 0.1 },
}
export const TRACKS = SONG
function put(out, t, src, g) {
  const o = Math.floor(t * RATE)
  for (let i = 0; i < src.length; i++) out[(o + i) % out.length] += src[i] * g
}
const pluck = (hz, len, bright, d) => {
  // Karplus-Strong string
  const n = Math.max(2, Math.round(RATE / hz))
  const b = Float32Array.from({ length: n }, () => rnd())
  for (let k = 0; k < 2; k++) for (let i = 1; i < n; i++) b[i] = b[i] * bright + b[i - 1] * (1 - bright)
  const o = new Float32Array(Math.floor(len * RATE))
  let p = 0
  for (let i = 0; i < o.length; i++) {
    const q = (p + 1) % n
    o[i] = b[p]
    b[p] = (b[p] + b[q]) * 0.5 * d
    p = q
  }
  return o
}
const drive = (x, k) => {
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k)
  return x
}
export function stem(track, part) {
  const D = SONG[track]
  const beat = 60 / D.bpm
  const len = beat * 4 * D.bars
  const out = new Float32Array(Math.floor(len * RATE))
  const T = (bar, eighth) => (bar * 4 + Math.floor(eighth / 2)) * beat + (eighth % 2 ? beat * (0.5 + D.swing) : 0)
  const kick = thump(0.22, 170, 48, 15, 1)
  const snare = mix(highpass(noise(0.16, 22, 0.9), 1100), thump(0.1, 250, 180, 30, 0.7))
  const hat = highpass(noise(0.05, 80, 0.6), 5200)
  const crashy = highpass(noise(0.9, 4, 0.5), 3000)
  const hard = track === 'boss' || track === 'final'
  if (part === 'drums') {
    for (let b = 0; b < D.bars; b++) {
      if (b % 4 === 0) put(out, T(b, 0), crashy, 0.45)
      for (let e = 0; e < 8; e++) {
        put(out, T(b, e), hat, e % 2 ? 0.55 : 0.4)
        if (e % 4 === 0 || (hard && e % 2 === 0) || e === 5) put(out, T(b, e), kick, 0.95)
        if (e % 4 === 2) put(out, T(b, e), snare, 0.75)
      }
      if (b % 4 === 3) for (let i = 0; i < 4; i++) put(out, T(b, 6) + (i * beat) / 4, snare, 0.35 + i * 0.12)
    }
  } else if (part === 'bass') {
    const walk = hard ? [0, 0, 12, 0, 0, 10, 0, 7] : [0, 4, 7, 9, 10, 9, 7, 4]
    for (let b = 0; b < D.bars; b++) for (let e = 0; e < 8; e++) put(out, T(b, e), lowpass(drive(pluck(N(D.roots[b] - 12 + walk[e]), beat * 0.52, 0.55, 0.994), 1.6), 900), 0.95)
  } else if (part === 'guitar') {
    for (let b = 0; b < D.bars; b++) for (let e = 0; e < 8; e++) {
      const r = D.roots[b]
      if (hard) {
        if (e % 8 !== 3 && e !== 6) for (const n of [0, 7, 12]) put(out, T(b, e), drive(pluck(N(r + n), beat * 0.5, 0.8, 0.99), 3.4), 0.3)
      } else {
        for (const n of [0, 7 + (e % 4 < 2 ? 0 : 2)]) put(out, T(b, e), drive(pluck(N(r + n), beat * 0.42, 0.85, 0.985), 2.4), 0.32)
        if (e % 4 === 3) for (const n of [16, 19, 22]) put(out, T(b, e), drive(pluck(N(r + n), beat * 0.25, 0.9, 0.97), 2), 0.2)
      }
    }
  } else if (part === 'keys') {
    const chord = hard ? [12, 15, 19] : [12, 16, 19, 21]
    const key = (f, l) => render(l, (t) => (Math.sin(t * f * TAU) + 0.5 * Math.sin(t * f * 2 * TAU) * Math.exp(-t * 6) + 0.25 * Math.sin(t * f * 4 * TAU) * Math.exp(-t * 12)) * Math.exp(-t * 5))
    for (let b = 0; b < D.bars; b++) {
      for (const e of [1, 3, 5, 7]) for (const n of chord) put(out, T(b, e), key(N(D.roots[b] + n), beat * 0.6), 0.16)
      const lick = [24, 28, 31, 33, 31, 28, 24, 26]
      if (b % 2) for (let e = 0; e < 8; e++) put(out, T(b, e), key(N(D.roots[b] + lick[(e + b) % 8]), beat * 0.4), 0.2)
    }
  } else if (part === 'voice') {
    // Sung nonsense: "wop bop a doo", our own tune
    const tune = [[0, 0, 24, 'o'], [0, 2, 24, 'a'], [0, 3, 28, 'a'], [0, 4, 31, 'u'], [1, 0, 33, 'a'], [1, 3, 31, 'o'], [2, 0, 31, 'o'], [2, 2, 28, 'a'], [2, 3, 31, 'a'], [2, 4, 33, 'u'], [3, 2, 28, 'e'], [3, 4, 24, 'a'], [4, 0, 28, 'i'], [4, 1, 28, 'a'], [4, 2, 31, 'i'], [4, 4, 33, 'a'], [5, 0, 33, 'o'], [5, 2, 31, 'a'], [5, 4, 28, 'u'], [6, 0, 24, 'a'], [6, 3, 26, 'a'], [6, 4, 28, 'o'], [7, 0, 24, 'a'], [7, 4, 24, 'e']]
    for (const [b, e, n, vw] of tune) if (b < D.bars) put(out, T(b, e), voice([[vw, beat * 0.85, 0]], N(45 + n - 12), { vib: 0.018, breath: 0.05 }), 0.5)
  } else if (part === 'energy') {
    // Rises when the fighting starts: tambourine, handclaps, a driving riff
    for (let b = 0; b < D.bars; b++) for (let e = 0; e < 8; e++) {
      put(out, T(b, e), highpass(noise(0.07, 45, 0.6), 6000), 0.6)
      if (e % 4 === 2) for (const s of [0, 0.012, 0.026]) put(out, T(b, e) + s, band(noise(0.1, 40), 1500, 1.4, 1.6), 0.5)
      if (e % 2 === 0) put(out, T(b, e), drive(pluck(N(D.roots[b] + 24 + [0, 3, 4, 7][e / 2]), beat * 0.6, 0.9, 0.99), 3), 0.24)
    }
  }
  return norm(out, 0.8)
}
export const STEMS = { diner: ['drums', 'bass', 'guitar', 'keys', 'voice', 'energy'], boss: ['drums', 'bass', 'guitar', 'keys'], final: ['drums', 'bass', 'guitar', 'keys', 'energy'], victory: ['drums', 'bass', 'guitar', 'keys', 'voice'] }

export const NAMES = Object.keys(S)
let salt = 0
export function make(name) {
  reseed(1000 + salt++ * 97)
  return master(S[name]())
}
// Similar loudness for all: measured on the loudest 50 ms.
export function master(x) {
  norm(x)
  const w = Math.floor(0.05 * RATE)
  let best = 1e-6
  for (let i = 0; i < x.length; i += w) {
    let s = 0
    const e = Math.min(x.length, i + w)
    for (let k = i; k < e; k++) s += x[k] * x[k]
    best = Math.max(best, Math.sqrt(s / w))
  }
  const k = Math.min(1 / 0.9, 0.24 / best)
  for (let i = 0; i < x.length; i++) x[i] *= k
  return x
}
