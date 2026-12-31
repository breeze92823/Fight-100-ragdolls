// Client-side tunables: identity, camera, graphics, the Bloxity settings and the avatar rig.
// Game rules and balance live in src/shared/balance.js (identical on the server).

// --- Identity: the one place the slug is written -----------------------------------
export const GAME_SLUG = 'fight-100-ragdolls'
export const GAME_TITLE = 'Fight 100 Ragdolls'

const E = import.meta.env ?? {}
// Treats the Bloxity SDK and avatar CDN as unavailable (see .env.example).
export const DEV_MODE = E.VITE_DEV_MODE === 'true'
// Dev only: a game server to talk to without the matchmaker (ws://localhost:2567).
export const DEV_SERVER = E.DEV ? E.VITE_DEV_SERVER || '' : ''

// --- Player modes (modes.js): 'player' = first person (the main view), 'character' = third person.
export const MODES = ['character', 'player']
export const START_MODE = 'player'

// --- Physics (engine/physics.js, player.js) ---------------------------------------------
export const PHYSICS = {
  gravity: -20, // m/s^2 for dynamic bodies and the player
  fixedStep: 1 / 60, // 1/45 on phones, see below
  maxSubSteps: 4, // a long frame never runs more ticks than this
  accel: 60, // m/s^2 toward the target velocity on the ground
  airAccel: 20,
  decel: 48,
  turnSpeed: 12, // rad/s the body turns toward its heading (third person)
  jumpSpeed: 7.4,
  coyoteTime: 0.1,
  jumpBuffer: 0.14,
  stepHeight: 0.42, // the stage steps are 0.3
  maxSlope: 50,
  snapToGround: 0.35,
  killY: -6,
}

// --- Camera (camera.js) -------------------------------------------------------
export const CAMERA = {
  fov: 72, // vertical, landscape
  fovPortrait: 86,
  near: 0.04,
  far: 160,
  startPitch: 0.2,
  minPitch: -0.35,
  maxPitch: 1.25,
  firstPersonPitch: 1.42,
  eyeHeight: 0.9, // fraction of player height
  distance: 4.6, // third-person boom, m
  minDistance: 1.6,
  maxDistance: 8,
  followLerp: 16,
  targetHeight: 0.95,
  lookSensitivity: 0.0024, // rad per pixel of mouse movement
  zoomStep: 0.6,
  zoomEase: 12,
  speedFov: 7, // degrees the FOV widens at sprint speed
  speedEase: 6,
  clearEase: 6,
}

// --- Graphics presets, picked by the Bloxity graphics_quality setting ----------------------
// ragdolls / movers = full ragdolls and moving objects simulated at once.
export const GRAPHICS_PRESETS = {
  Low: { shadows: false, shadowMap: 512, antialias: false, dpr: 1, bloom: false, particles: 0.45, ragdolls: 6, movers: 40 },
  Medium: { shadows: false, shadowMap: 1024, antialias: true, dpr: 1.25, bloom: false, particles: 0.7, ragdolls: 10, movers: 70 },
  High: { shadows: true, shadowMap: 2048, antialias: true, dpr: 1.5, bloom: false, particles: 1, ragdolls: 16, movers: 120 },
  Ultra: { shadows: true, shadowMap: 4096, antialias: true, dpr: 2, bloom: true, particles: 1, ragdolls: 20, movers: 140 },
}
export const BLOOM = { strength: 0.32, radius: 0.5, threshold: 1.05 }

export const COARSE_POINTER = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches
export const REDUCED_MOTION = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
export const DEFAULT_GRAPHICS = COARSE_POINTER ? 'Medium' : 'High'
// Bloxity sends "High" by itself, so any preset is capped on phones and tablets.
export const MOBILE_GRAPHICS_CAP = { dpr: 1.5, particles: 0.7, ragdolls: 6, movers: 40 }

export function graphicsPreset(name) {
  const p = GRAPHICS_PRESETS[name] ?? GRAPHICS_PRESETS[DEFAULT_GRAPHICS]
  if (!COARSE_POINTER) return { ...p }
  const cap = MOBILE_GRAPHICS_CAP
  return { ...p, shadows: false, bloom: false, dpr: Math.min(p.dpr, cap.dpr), particles: Math.min(p.particles, cap.particles), ragdolls: Math.min(p.ragdolls, cap.ragdolls), movers: Math.min(p.movers, cap.movers) }
}

if (COARSE_POINTER) PHYSICS.fixedStep = 1 / 45
// Players drawn with their full avatar, ourselves included; the others are simple figures.
// The leaderboards in the hub's 3D world. Bloxity's docs forbid a leaderboard button and say nothing about
// boards in the world: set to false to take them (and the statue) away.
export const HUB_BOARDS = true
export const AVATARS = COARSE_POINTER ? 4 : 10

// --- Touch controls (touch.js) --------------------------------------------------
export const TOUCH = {
  deadZone: 0.12,
  sprintAt: 0.92, // joystick pushed this far = sprint
  lookScale: 1.9, // touch drag pixels -> look, relative to a mouse pixel
  pinchPixelsPerNotch: 30,
  aimAssist: 0.32, // rad: how far from the crosshair a gentle pull starts while hitting
  aimPull: 2.6, // rad/s at most
  aimFree: 0.8, // s without any pull after the finger turned away
}

// --- Bloxity settings this game listens for (registering makes the control appear) -----------
export const SETTINGS = {
  master_volume: { def: '80', type: 'number', min: 0, max: 100 },
  music_volume: { def: '70', type: 'number', min: 0, max: 100 },
  graphics_quality: { def: DEFAULT_GRAPHICS, type: 'enum', values: ['Low', 'Medium', 'High', 'Ultra'] },
  camera_sensitivity: { def: '1', type: 'number', min: 0.1, max: 5 },
  show_fps: { def: 'false', type: 'bool' },
  fullscreen: { def: 'false', type: 'bool' },
}

// --- The Bloxity base rig (public/avatars/player.glb): feet at the origin, 6.4 units tall -----
export const RIG_HEIGHT = 6.4
export const PLAYER_DIMS = { radius: 0.38, height: 1.85 }
export const RIG = { armOffsetX: 2, legOffsetX: 0.6, neckOffsetY: 0.6 }
export const PROPORTIONS = {
  height: { def: 1, min: 0.5, max: 1.6 },
  shoulderWidth: { def: 1, min: 0.5, max: 1.5 },
  armLength: { def: 1, min: 0.05, max: 3 },
  legOffsetX: { def: 1, min: -0.7, max: 5 },
  torsoScaleX: { def: 1, min: 0.3, max: 2 },
  neckHeight: { def: 1, min: 0.94, max: 1.2 },
  headScale: { def: 1, min: 0.3, max: 2.6 },
}
export const CHARACTER_COLORS = { skin: '#f6e7a6', suit: '#2f6fd0', hair: '#4a2f1c' }
export const MATERIAL_PBR = { PLAYER: { roughness: 0.7, metalness: 0 } }

// Procedural animation (avatar/animator.js), ported from Clean Leaves for Loot.
// Rotations are radians in CHARACTER space: +X swings a limb backward, +Y yaws, +Z rolls.
const deg = (d) => (d * Math.PI) / 180
export const ANIM = {
  airborneDelay: 0.07, // s off the ground before the air pose (ignores a step down a ledge)
  // Walk -> run is one cycle at two depths; phase advances with distance travelled.
  locomotion: {
    minFrequency: 0.7,
    maxFrequency: 3.6,
    strideDistance: 2.6, // m per cycle
    idleSpeed: 0.6,
    walkSpeed: 1.8,
    runSpeed: 4.6,
    sprintSpeed: 7.4,
    hipSwing: { walk: deg(22), run: deg(42), sprint: deg(56) },
    kneeBend: { walk: deg(30), run: deg(58), sprint: deg(72) },
    armSwing: { walk: deg(18), run: deg(36), sprint: deg(52) },
    elbowBend: { walk: deg(14), run: deg(44), sprint: deg(70) },
    torsoTwist: { walk: deg(4), run: deg(7), sprint: deg(9) },
    torsoLean: { walk: deg(3), run: deg(10), sprint: deg(18) },
    headCounterTwist: { walk: deg(2), run: deg(4), sprint: deg(5) },
    torsoRoll: { walk: deg(2), run: deg(3), sprint: deg(3) },
    bob: { walk: 0.03, run: 0.07, sprint: 0.09 }, // m, on the avatar root
    bankAngle: deg(9),
    bankRate: 8,
  },
  idle: {
    breathFrequency: 0.35,
    breathAmount: deg(1.8),
    breathBob: 0.007,
    basePose: {
      ArmL1: { x: deg(-4), z: deg(8) },
      ArmL2: { x: deg(12) },
      ArmR1: { x: deg(-4), z: deg(-8) },
      ArmR2: { x: deg(12) },
      LegL1: { x: deg(-4) },
      LegR1: { x: deg(4) },
    },
  },
  airborne: {
    rise: {
      LegL1: { x: deg(-38) }, LegR1: { x: deg(8) }, LegL2: { x: deg(62) }, LegR2: { x: deg(40) },
      ArmL1: { x: deg(-40), z: deg(34) }, ArmR1: { x: deg(-30), z: deg(-34) },
      ArmL2: { x: deg(30) }, ArmR2: { x: deg(30) }, Spine1: { x: deg(6) },
    },
    fall: {
      LegL1: { x: deg(-14) }, LegR1: { x: deg(10) }, LegL2: { x: deg(22) }, LegR2: { x: deg(18) },
      ArmL1: { x: deg(-70), z: deg(40) }, ArmR1: { x: deg(-60), z: deg(-40) },
      ArmL2: { x: deg(20) }, ArmR2: { x: deg(20) }, Spine1: { x: deg(-4) },
    },
    velocityReference: 8, // m/s vertical speed that reads as fully rising / falling
  },
  landing: {
    duration: 0.16,
    pose: {
      LegL1: { x: deg(-34) }, LegR1: { x: deg(-34) }, LegL2: { x: deg(58) }, LegR2: { x: deg(58) },
      ArmL1: { x: deg(-18), z: deg(20) }, ArmR1: { x: deg(-18), z: deg(-20) }, Spine1: { x: deg(14) },
    },
    bobY: -0.2,
  },
  transitions: { toLocomotion: 0.14, toAirborne: 0.12, toLanding: 0.06 }, // s to blend a pose change
}

export function clamp(n, min, max) {
  return n < min ? min : n > max ? max : n
}

// Coerce one raw SDK string against its SETTINGS entry.
export function coerceSetting(key, raw) {
  const spec = SETTINGS[key]
  if (!spec) return raw
  const value = raw === '' || raw == null ? spec.def : raw
  if (spec.type === 'bool') return value === 'true' || value === true
  if (spec.type === 'enum') return spec.values.includes(value) ? value : spec.def
  const n = Number(value)
  return clamp(Number.isFinite(n) ? n : Number(spec.def), spec.min, spec.max)
}
