// The local player: a kinematic capsule moved by Rapier's character controller, with our own gravity,
// jump and acceleration. Hits push it, wet floors make it slide.
import { inputState } from './input.js'
import { getYaw, syncYawToPlayer } from './camera.js'
import { isFirstPerson } from './modes.js'
import { alpha, G, onTick, RAPIER, world } from './engine/physics.js'
import { PHYSICS, PLAYER_DIMS } from './config.js'
import { PLAYER } from './shared/balance.js'

export const player = {
  position: { x: 0, y: 0, z: 0 },
  renderPosition: { x: 0, y: 0, z: 0 },
  velocity: { x: 0, y: 0, z: 0 },
  grounded: true,
  facing: Math.PI,
  dims: { ...PLAYER_DIMS },
  speedMul: 1, // carrying, blocking
  slippery: 0, // 0..1 how little grip the floor gives
  frozen: false, // knocked out, watching a finisher, in a window
  kick: 0, // s left of a move that carries the body forward
}
const HALF = PLAYER_DIMS.height / 2
const prev = { x: 0, y: 0, z: 0 }
const push = { x: 0, z: 0 }
let body = null
let collider = null
let controller = null
let sinceGrounded = 0
let jumpQueued = 0
let onLand = null
let onJump = null

export function createPlayerBody(hooks) {
  onLand = hooks.land
  onJump = hooks.jump
  const r = PLAYER_DIMS.radius
  body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased())
  collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF - r, r).setFriction(0).setCollisionGroups(G.PLAYER), body)
  controller = world.createCharacterController(0.02)
  controller.setUp({ x: 0, y: 1, z: 0 })
  controller.enableAutostep(PHYSICS.stepHeight, 0.12, true)
  controller.enableSnapToGround(PHYSICS.snapToGround)
  controller.setMaxSlopeClimbAngle((PHYSICS.maxSlope * Math.PI) / 180)
  controller.setApplyImpulsesToDynamicBodies(true)
  controller.setCharacterMass(60)
  onTick(step)
}
export function placePlayer(x, y, z, facing) {
  for (const p of [player.position, prev, player.renderPosition]) (p.x = x), (p.y = y), (p.z = z)
  player.velocity.x = player.velocity.y = player.velocity.z = push.x = push.z = 0
  player.grounded = true
  body?.setTranslation({ x, y: y + HALF, z }, true)
  body?.setNextKinematicTranslation({ x, y: y + HALF, z })
  if (facing !== undefined) (player.facing = facing), syncYawToPlayer()
}
export function shovePlayer(dx, dz, v, up = 0) {
  push.x += dx * v
  push.z += dz * v
  if (up && player.grounded) player.velocity.y = Math.max(player.velocity.y, up)
}
export function leap(up, forward) {
  const yaw = getYaw()
  if (up) player.velocity.y = up
  player.velocity.x += -Math.sin(yaw) * forward
  player.velocity.z += -Math.cos(yaw) * forward
}
function turnTo(from, to, max) {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return Math.abs(d) <= max ? to : from + Math.sign(d) * max
}

function step(dt) {
  Object.assign(prev, player.position)
  const yaw = getYaw()
  const mv = inputState.move
  const len = Math.hypot(mv.x, mv.z)
  const k = player.frozen ? 0 : len > 1 ? 1 / len : 1
  const wx = (-Math.sin(yaw) * mv.z + Math.cos(yaw) * mv.x) * k
  const wz = (-Math.cos(yaw) * mv.z - Math.sin(yaw) * mv.x) * k
  const sprint = inputState.sprint && mv.z > 0.2
  player.sprinting = sprint && len > 0.4 && !player.frozen
  const speed = (sprint ? PLAYER.sprint : PLAYER.walk) * player.speedMul
  const grip = 1 - player.slippery * 0.93
  const rate = (!player.grounded ? PHYSICS.airAccel : len > 0.01 ? PHYSICS.accel : PHYSICS.decel) * grip
  const v = player.velocity
  const dx = wx * speed - v.x
  const dz = wz * speed - v.z
  const d = Math.hypot(dx, dz)
  const m = Math.min(d, rate * dt)
  if (d > 1e-4) (v.x += (dx / d) * m), (v.z += (dz / d) * m)
  push.x *= Math.exp(-6.5 * dt)
  push.z *= Math.exp(-6.5 * dt)

  if (inputState.jump) {
    if (!player.frozen) jumpQueued = PHYSICS.jumpBuffer
    inputState.jump = false
  }
  sinceGrounded = player.grounded ? 0 : sinceGrounded + dt
  let jumped = false
  if (jumpQueued > 0 && sinceGrounded <= PHYSICS.coyoteTime) {
    v.y = PHYSICS.jumpSpeed
    jumpQueued = 0
    sinceGrounded = 9
    jumped = true
    onJump?.()
  }
  jumpQueued = Math.max(0, jumpQueued - dt)
  v.y += PHYSICS.gravity * dt
  if (player.grounded && !jumped && v.y < -2) v.y = -2
  const fall = v.y

  const want = { x: (v.x + push.x) * dt, y: v.y * dt, z: (v.z + push.z) * dt }
  controller.computeColliderMovement(collider, want, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, G.PLAYER)
  const moved = controller.computedMovement()
  const was = player.grounded
  player.grounded = !jumped && controller.computedGrounded()
  if (player.grounded && !was && fall < -4) onLand?.(-fall)
  if (v.y > 0 && moved.y < want.y * 0.5) v.y = 0
  if (player.grounded && v.y < 0) v.y = Math.max(v.y, -2)
  const t = body.translation()
  const n = { x: t.x + moved.x, y: t.y + moved.y, z: t.z + moved.z }
  body.setNextKinematicTranslation(n)
  player.position.x = n.x
  player.position.y = n.y - HALF
  player.position.z = n.z
  // Real speed against walls: running into one must not keep the sprint going.
  if (Math.hypot(moved.x, moved.z) < Math.hypot(want.x, want.z) * 0.3) (v.x *= 0.7), (v.z *= 0.7)
  if (isFirstPerson()) player.facing = yaw + Math.PI
  else if (Math.hypot(wx, wz) > 0.05) player.facing = turnTo(player.facing, Math.atan2(wx, wz), PHYSICS.turnSpeed * dt)
}
export function interpolate() {
  const p = player.position
  const r = player.renderPosition
  r.x = prev.x + (p.x - prev.x) * alpha
  r.y = prev.y + (p.y - prev.y) * alpha
  r.z = prev.z + (p.z - prev.z) * alpha
}
