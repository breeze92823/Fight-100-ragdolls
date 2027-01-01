// The one Rapier world: building, objects, ragdolls, the player's capsule. Fixed 60 Hz steps from an
// accumulator; drawing interpolates between ticks with `alpha`.
import RAPIER from '@dimforge/rapier3d-compat'
import { PHYSICS } from '../config.js'

export { RAPIER }
export let world = null
export const tune = { gravity: 1 } // event knob

// Who touches whom: member bits << 16 | bits it collides with.
const B = { STATIC: 1, PROP: 2, SMALL: 4, DOLL: 8, PLAYER: 16, ENEMY: 32 }
export const G = {
  STATIC: (B.STATIC << 16) | 0xffff,
  PROP: (B.PROP << 16) | B.STATIC | B.PROP | B.SMALL | B.DOLL | B.PLAYER | B.ENEMY,
  SMALL: (B.SMALL << 16) | B.STATIC | B.PROP | B.SMALL | B.DOLL,
  DOLL: (B.DOLL << 16) | B.STATIC | B.PROP | B.SMALL | B.DOLL,
  PLAYER: (B.PLAYER << 16) | B.STATIC | B.PROP,
  ENEMY: (B.ENEMY << 16) | B.PROP,
  RAIL: (B.STATIC << 16) | B.PLAYER, // felt by players only
  RAY: (B.PLAYER << 16) | B.STATIC,
}

const before = []
const after = []
let accumulator = 0
export let alpha = 0
export let ticks = 0

export async function initPhysics() {
  await RAPIER.init()
  world = new RAPIER.World({ x: 0, y: PHYSICS.gravity, z: 0 })
  world.timestep = PHYSICS.fixedStep
  return world
}
export function setGravity(k) {
  tune.gravity = k
  if (world) world.gravity = { x: 0, y: PHYSICS.gravity * k, z: 0 }
}
// fn(dt) before / after every physics tick
export const onTick = (fn) => void before.push(fn)
export const afterTick = (fn) => void after.push(fn)

// Advances by real frame time; scale < 1 = slow motion (hit freeze keeps the world almost still).
export function stepPhysics(frameDt) {
  accumulator = Math.min(accumulator + frameDt, PHYSICS.fixedStep * PHYSICS.maxSubSteps)
  let n = 0
  while (accumulator >= PHYSICS.fixedStep) {
    for (const fn of before) fn(PHYSICS.fixedStep)
    world.step()
    for (const fn of after) fn(PHYSICS.fixedStep)
    accumulator -= PHYSICS.fixedStep
    n++
    ticks++
  }
  alpha = accumulator / PHYSICS.fixedStep
  return n
}

// Fixed box from its corners
export function addBox(x0, y0, z0, x1, y1, z1, o = {}) {
  const c = RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2).setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  c.setFriction(o.friction ?? 0.8).setRestitution(o.bounce ?? 0.1).setCollisionGroups(G.STATIC)
  return world.createCollider(c)
}

// First fixed collider between two points, as a 0..1 fraction of the way (1 = clear).
const ray = { origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: 0 } }
let R = null
export function segmentClear(ax, ay, az, bx, by, bz, groups = G.RAY) {
  if (!world) return 1
  const dx = bx - ax
  const dy = by - ay
  const dz = bz - az
  const len = Math.hypot(dx, dy, dz)
  if (len < 1e-4) return 1
  R ??= new RAPIER.Ray(ray.origin, ray.dir)
  R.origin.x = ax
  R.origin.y = ay
  R.origin.z = az
  R.dir.x = dx / len
  R.dir.y = dy / len
  R.dir.z = dz / len
  const hit = world.castRay(R, len, true, undefined, groups)
  return hit ? (hit.timeOfImpact ?? hit.toi) / len : 1
}
export const bodyCount = () => (world ? world.bodies.len() : 0)
export function awakeBodies() {
  let n = 0
  world?.forEachActiveRigidBody(() => n++)
  return n
}
