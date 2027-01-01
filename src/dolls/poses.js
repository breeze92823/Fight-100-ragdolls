// Poses in degrees per joint: +x swings a limb back and bends the body forward, z spreads (left arm
// out = +z, right arm out = -z). Missing joints rest at zero. `y` lowers the hips, rx / rz tilt all.
import { J } from './parts.js'

const D = Math.PI / 180
const def = (o) => {
  const a = new Float32Array(33)
  for (const k in o) {
    if (k === 'y') a[30] = o.y
    else if (k === 'rx') a[31] = o.rx * D
    else if (k === 'rz') a[32] = o.rz * D
    else o[k].forEach((v, i) => (a[J[k] * 3 + i] = v * D))
  }
  return a
}
const SIT = { legL: [-88, 0, 6], legR: [-88, 0, -6], shinL: [84], shinR: [84], y: -0.02 }
const FEET = { legL: [-10, 0, 6], legR: [14, 0, -7], shinL: [12], shinR: [14], y: -0.03 }
export const POSES = {
  stand: def({ armL: [4, 0, 12], armR: [4, 0, -12], foreL: [-14], foreR: [-14], legL: [0, 0, 3], legR: [0, 0, -3] }),
  sit: def({ ...SIT, armL: [-34, 0, 14], armR: [-34, 0, -14], foreL: [-52], foreR: [-52] }),
  eat: def({ ...SIT, torso: [10], armL: [-46, 0, 10], armR: [-70, 0, -6], foreL: [-60], foreR: [-92], head: [8] }),
  clapA: def({ armL: [-66, 0, 26], armR: [-66, 0, -26], foreL: [-62, 0, 0], foreR: [-62, 0, 0] }),
  clapB: def({ armL: [-70, 0, -6], armR: [-70, 0, 6], foreL: [-62, 0, 0], foreR: [-62, 0, 0] }),
  talk: def({ armL: [-20, 0, 20], armR: [-46, 0, -20], foreL: [-60], foreR: [-88], legL: [0, 0, 4], legR: [0, 0, -4] }),
  danceA: def({ torso: [0, 14, 10], head: [0, -10, -8], armL: [-150, 0, 24], armR: [-30, 0, -40], foreL: [-30], foreR: [-80], legL: [-16, 0, 10], legR: [6, 0, -14], shinL: [30], shinR: [10], y: -0.05 }),
  danceB: def({ torso: [0, -14, -10], head: [0, 10, 8], armL: [-30, 0, 40], armR: [-150, 0, -24], foreL: [-80], foreR: [-30], legL: [6, 0, 14], legR: [-16, 0, -10], shinL: [10], shinR: [30], y: -0.05 }),
  cook: def({ torso: [14], head: [10], armL: [-52, 0, 8], armR: [-58, 0, -10], foreL: [-40], foreR: [-46] }),
  work: def({ torso: [22], head: [6], armL: [-60, 0, 6], armR: [-60, 0, -6], foreL: [-30], foreR: [-30], legL: [-8, 0, 5], legR: [8, 0, -5] }),
  carry: def({ armL: [-58, 0, 12], armR: [-76, 0, -16], foreL: [-70], foreR: [-78] }),
  guitar: def({ torso: [4, 14, 0], armL: [-46, 0, 42], armR: [-28, 0, -20], foreL: [-94, 0, 0], foreR: [-82, 60, 0], legL: [-6, 0, 10], legR: [6, 0, -10] }),
  sing: def({ torso: [-4], armL: [-92, 0, 8], armR: [-98, 0, -4], foreL: [-88], foreR: [-86], legL: [-6, 0, 8], legR: [8, 0, -8] }),
  drumA: def({ ...SIT, torso: [8], armL: [-60, 0, 20], armR: [-96, 0, -16], foreL: [-40], foreR: [-66] }),
  drumB: def({ ...SIT, torso: [8], armL: [-96, 0, 16], armR: [-60, 0, -20], foreL: [-66], foreR: [-40] }),
  keys: def({ torso: [10], armL: [-52, 0, 12], armR: [-52, 0, -12], foreL: [-42], foreR: [-42] }),
  hide: def({ torso: [44], head: [30], armL: [-150, 0, -10], armR: [-150, 0, 10], foreL: [-110], foreR: [-110], legL: [-100, 0, 8], legR: [-100, 0, -8], shinL: [130], shinR: [130], y: -0.42 }),
  shock: def({ torso: [-12], head: [-10], armL: [-120, 0, 40], armR: [-120, 0, -40], foreL: [-80], foreR: [-80], legL: [-8, 0, 10], legR: [6, 0, -10] }),
  beg: def({ torso: [8], head: [-14], armL: [-64, 0, -14], armR: [-64, 0, 14], foreL: [-94], foreR: [-94], legL: [4, 0, 4], legR: [4, 0, -4], shinL: [88], shinR: [88], y: -0.42 }),
  panic: def({ torso: [-6], armL: [-168, 0, 22], armR: [-168, 0, -22], foreL: [-24], foreR: [-24] }),
  fight: def({ ...FEET, torso: [10, 16, 0], head: [-6, -14, 0], armL: [-58, 0, 16], armR: [-44, 0, -20], foreL: [-96], foreR: [-106] }),
  guard: def({ ...FEET, torso: [16, 0, 0], head: [6], armL: [-84, 0, -8], armR: [-84, 0, 8], foreL: [-116, 0, 0], foreR: [-116, 0, 0] }),
  taunt: def({ torso: [-8], head: [-10], armL: [-74, 0, 34], armR: [-74, 0, -34], foreL: [-104], foreR: [-104], legL: [0, 0, 8], legR: [0, 0, -8] }),
  dazed: def({ torso: [16, 0, 8], head: [18, 0, 16], armL: [6, 0, 8], armR: [2, 0, -8], foreL: [-8], foreR: [-8], legL: [-10, 0, 8], legR: [8, 0, -8], shinL: [18], shinR: [14], y: -0.04 }),
  blind: def({ torso: [8], head: [10], armL: [-96, 0, 18], armR: [-112, 0, 4], foreL: [-60], foreR: [-120] }),
  frozen: def({ torso: [6], head: [0, 0, 6], armL: [-40, 0, 40], armR: [-70, 0, -34], foreL: [-70], foreR: [-40], legL: [-14, 0, 6], legR: [12, 0, -8], shinL: [12], shinR: [10] }),
  shockwave: def({ torso: [-10], head: [-20], armL: [-30, 0, 88], armR: [-30, 0, -88], foreL: [-20], foreR: [-20], legL: [0, 0, 18], legR: [0, 0, -18] }),
  // Attacks: wind-up (w) and strike (s)
  punchW: def({ ...FEET, torso: [2, -46, 0], head: [0, 40, 0], armL: [-70, 0, 10], armR: [38, 0, -28], foreL: [-90], foreR: [-116] }),
  punchS: def({ ...FEET, torso: [16, 46, 0], head: [-6, -36, 0], armL: [-30, 0, 16], armR: [-92, 0, 4], foreL: [-100], foreR: [-4], y: -0.06 }),
  hookW: def({ ...FEET, torso: [4, 58, 0], head: [0, -48, 0], armL: [-20, 0, 86], armR: [-60, 0, -10], foreL: [-90], foreR: [-100] }),
  hookS: def({ ...FEET, torso: [12, -50, 0], head: [0, 40, 0], armL: [-88, 0, 10], armR: [-40, 0, -14], foreL: [-60], foreR: [-100], y: -0.05 }),
  kickW: def({ torso: [-10, -10, 0], armL: [-50, 0, 40], armR: [-30, 0, -50], foreL: [-60], foreR: [-60], legR: [30, 0, -4], shinR: [96], legL: [4, 0, 4], shinL: [12] }),
  kickS: def({ torso: [-26, 14, 0], armL: [-20, 0, 60], armR: [10, 0, -60], foreL: [-40], foreR: [-40], legR: [-98, 0, -4], shinR: [6], legL: [10, 0, 4], shinL: [6] }),
  tackleW: def({ torso: [40], head: [-34], armL: [30, 0, 40], armR: [30, 0, -40], foreL: [-60], foreR: [-60], legL: [-60, 0, 8], legR: [20, 0, -8], shinL: [70], shinR: [60], y: -0.2 }),
  tackleS: def({ torso: [58], head: [-46], armL: [-120, 0, 24], armR: [-120, 0, -24], foreL: [-20], foreR: [-20], legL: [-40, 0, 6], legR: [44, 0, -6], shinL: [40], shinR: [30], y: -0.14 }),
  headbuttW: def({ ...FEET, torso: [-28], head: [-30], armL: [30, 0, 30], armR: [30, 0, -30], foreL: [-40], foreR: [-40] }),
  headbuttS: def({ ...FEET, torso: [46], head: [30], armL: [40, 0, 24], armR: [40, 0, -24], foreL: [-30], foreR: [-30], y: -0.06 }),
  swingW: def({ ...FEET, torso: [-10, -52, 0], head: [0, 44, 0], armL: [-120, 0, -10], armR: [-150, 0, -30], foreL: [-70], foreR: [-60] }),
  swingS: def({ ...FEET, torso: [30, 48, 0], head: [-10, -36, 0], armL: [-60, 0, 10], armR: [-62, 0, 14], foreL: [-30], foreR: [-14], y: -0.08 }),
  overW: def({ ...FEET, torso: [-22], head: [-6], armL: [-172, 0, 12], armR: [-172, 0, -12], foreL: [-34], foreR: [-34] }),
  overS: def({ ...FEET, torso: [44], head: [-20], armL: [-66, 0, 8], armR: [-66, 0, -8], foreL: [-10], foreR: [-10], y: -0.1 }),
  hold1: def({ armR: [-40, 0, -18], foreR: [-88] }),
  charge: def({ torso: [46], head: [-38], armL: [-40, 0, 26], armR: [-40, 0, -26], foreL: [-90], foreR: [-90] }),
  lie: def({ armL: [-20, 0, 60], armR: [-20, 0, -60], foreL: [-20], foreR: [-20], legL: [-6, 0, 12], legR: [-6, 0, -12], shinL: [10], shinR: [16], y: -0.74, rx: -88 }),
  lieF: def({ armL: [-60, 0, 60], armR: [-60, 0, -60], foreL: [-40], foreR: [-40], legL: [6, 0, 12], legR: [6, 0, -12], y: -0.74, rx: 86 }),
  knee: def({ torso: [34], head: [10], armL: [-60, 0, 10], armR: [-30, 0, -20], foreL: [-20], foreR: [-20], legL: [-92, 0, 6], legR: [4, 0, -6], shinL: [92], shinR: [94], y: -0.42 }),
  // Held by a trap
  under: def({ torso: [-6], head: [-24], armL: [-70, 0, 62], armR: [-70, 0, -62], foreL: [-30], foreR: [-30], legL: [-34, 0, 14], legR: [-20, 0, -14], shinL: [40], shinR: [30], y: -0.74, rx: -88 }),
  wedged: def({ torso: [14, 10, 6], head: [-10, 0, -8], armL: [-128, 0, 50], armR: [-112, 0, -54], foreL: [-40], foreR: [-50], legL: [-24, 0, 14], legR: [18, 0, -12], shinL: [40], shinR: [20], y: -0.02 }),
  drum: def({ torso: [4], head: [-8], armL: [2, 0, 4], armR: [2, 0, -4], foreL: [-118], foreR: [-118], legL: [-6, 0, 10], legR: [8, 0, -10], shinL: [14], shinR: [14], y: -0.04 }),
  hung: def({ torso: [-6], head: [16], armL: [-176, 0, 14], armR: [-176, 0, -14], foreL: [-10], foreR: [-10], legL: [-10, 0, 8], legR: [8, 0, -8], shinL: [20], shinR: [12], y: 0.62 }),
  dunk: def({ torso: [-14], head: [-18], armL: [-158, 0, 34], armR: [-158, 0, -34], foreL: [-30], foreR: [-30], legL: [-40, 0, 10], legR: [-40, 0, -10], shinL: [70], shinR: [70], y: 0.16 }),
  bangA: def({ torso: [12, 18, 0], armL: [-150, 0, 6], armR: [-88, 0, -8], foreL: [-50], foreR: [-70], legL: [-12, 0, 6], legR: [18, 0, -6], shinL: [14], shinR: [16] }),
  bangB: def({ torso: [12, -18, 0], armL: [-88, 0, 8], armR: [-150, 0, -6], foreL: [-70], foreR: [-50], legL: [-12, 0, 6], legR: [18, 0, -6], shinL: [14], shinR: [16] }),
  ram: def({ torso: [30, 40, 0], head: [-16, -30, 0], armL: [-40, 0, 20], armR: [20, 0, -20], foreL: [-90], foreR: [-60], legL: [-40, 0, 6], legR: [30, 0, -6], shinL: [40], shinR: [20], y: -0.08 }),
  lift: def({ torso: [48], head: [-24], armL: [-52, 0, 10], armR: [-52, 0, -10], foreL: [-14], foreR: [-14], legL: [-54, 0, 12], legR: [-54, 0, -12], shinL: [74], shinR: [74], y: -0.2 }),
  cold: def({ torso: [18], head: [14], armL: [-42, 0, -16], armR: [-42, 0, 16], foreL: [-112, -40, 0], foreR: [-112, 40, 0], legL: [-8, 0, -1], legR: [-8, 0, 1], shinL: [18], shinR: [18], y: -0.05 }),
  duck: def({ torso: [58], head: [20], armL: [-150, 0, -10], armR: [-150, 0, 10], foreL: [-100], foreR: [-100], legL: [-92, 0, 10], legR: [-92, 0, -10], shinL: [118], shinR: [118], y: -0.4 }),
  sidestep: def({ torso: [0, 0, 28], head: [0, 0, -16], armL: [-60, 0, 84], armR: [-40, 0, -70], legL: [-10, 0, 40], legR: [-20, 0, -4], shinL: [10], shinR: [50], y: -0.1 }),
  desk: def({ ...SIT, torso: [12], armL: [-54, 0, 14], armR: [-54, 0, -14], foreL: [-60], foreR: [-60] }),
  leap: def({ torso: [20], armL: [-160, 0, 20], armR: [-160, 0, -20], legL: [-70, 0, 8], legR: [-50, 0, -8], shinL: [100], shinR: [90], y: 0.1 }),
}
// Seconds of the strike part of each enemy move, and which poses it uses
export const ATTACK_POSE = {
  punch: ['punchW', 'punchS'], hook: ['hookW', 'hookS'], kick: ['kickW', 'kickS'], tackle: ['tackleW', 'tackleS'], headbutt: ['headbuttW', 'headbuttS'], swing: ['swingW', 'swingS'], throw: ['swingW', 'swingS'],
  swipe: ['hookW', 'hookS'], slam: ['overW', 'overS'], charge: ['tackleW', 'charge'], trays: ['swingW', 'swingS'], trayspin: ['hookW', 'hookS'], flambe: ['overW', 'swingS'], panclap: ['shockwave', 'clapB'], hamspin: ['swingW', 'swingS'],
  slide: ['tackleW', 'charge'], icicles: ['overW', 'overS'], plunge: ['punchW', 'punchS'], burst: ['overW', 'overS'], parcels: ['overW', 'overS'], ram: ['tackleW', 'charge'], decoys: ['shock', 'taunt'], bombs: ['swingW', 'swingS'], cakes: ['punchW', 'punchS'],
  soundwave: ['shockwave', 'guitar'], guitarslam: ['overW', 'overS'], hop: ['tackleW', 'leap'], grab: ['shockwave', 'clapB'], guards: ['taunt', 'taunt'], golf: ['swingW', 'swingS'], deskflip: ['tackleW', 'overW'], tantrum: ['overW', 'swingS'], overtime: ['tackleW', 'charge'],
}
// Moves of the other maps look like one of those above.
for (const [k, v] of Object.entries({ whistle: 'guards', gravy: 'trayspin', flasks: 'trays', books: 'trays', shhh: 'deskflip', casepush: 'slam', dodgeballs: 'trays', trophies: 'golf', detention: 'guards', onemore: 'deskflip', papers: 'trays', keyboards: 'trays', whip: 'swipe', floorsparks: 'icicles', spin: 'trayspin', laser: 'soundwave', stones: 'trays', steam: 'slam', suitcases: 'parcels', bellring: 'deskflip', rotorwind: 'soundwave', golds: 'golf', moneyrain: 'guards' })) ATTACK_POSE[k] = ATTACK_POSE[v]
