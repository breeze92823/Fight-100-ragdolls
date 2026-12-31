// First person (the main view) and an optional third-person chase view, plus everything that makes
// hits felt: kick, shake, a short zoom. `setShot` hands the camera to a finisher.
import { inputState } from './input.js'
import { player } from './player.js'
import { segmentClear } from './engine/physics.js'
import { isFirstPerson, onModeChanged, setMode } from './modes.js'
import { CAMERA, REDUCED_MOTION } from './config.js'
import { PLAYER } from './shared/balance.js'

const state = { yaw: 0, pitch: 0 }
let sensitivity = 1
export const setCameraSensitivity = (v) => (sensitivity = v)
export const getYaw = () => state.yaw
export const getPitch = () => state.pitch
export function syncYawToPlayer() {
  state.yaw = player.facing + Math.PI
}
export function setPitch(p) {
  state.pitch = p
}
// Gentle help on touch: turns a little towards the target.
export function nudge(dyaw, dpitch) {
  state.yaw += dyaw
  state.pitch += dpitch
}
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

const REST = { p: 0, y: 0, r: 0 }
const kick = { p: 0, y: 0, r: 0, vp: 0, vy: 0, vr: 0 }
let trauma = 0
let punch = 0
let shot = null
const amount = REDUCED_MOTION ? 0.25 : 1
export function camKick(pitch, yaw = 0, roll = 0) {
  kick.vp += pitch * amount
  kick.vy += yaw * amount
  kick.vr += roll * amount
}
export function camShake(k) {
  trauma = Math.min(1, trauma + k * amount)
}
export function camZoom(deg) {
  punch = Math.max(punch, deg * amount)
}
export const setShot = (fn) => (shot = fn) // fn(camera, dt) drives the camera while set
export const inShot = () => !!shot

const eye = { x: 0, y: 0, z: 0 }
let started = false
let zoomTarget = CAMERA.distance
let zoom = CAMERA.distance
let rush = 0
let clear = 1
let time = 0
let low = 0
let modeSeen = false
onModeChanged((mode) => {
  if (!modeSeen) return void (modeSeen = true)
  if (mode === 'player') state.pitch *= 0.5
  else (state.pitch = CAMERA.startPitch), (zoomTarget = zoom = CAMERA.distance)
})

export function update(camera, dt, o = {}) {
  time += dt
  if (o.still) inputState.zoom = 0 // a window has the mouse
  else if (!player.frozen) {
    state.yaw -= inputState.look.dx * CAMERA.lookSensitivity * sensitivity
    state.pitch += inputState.look.dy * CAMERA.lookSensitivity * sensitivity
  }
  inputState.look.dx = inputState.look.dy = 0
  const fp = isFirstPerson()
  state.pitch = fp ? clamp(state.pitch, -CAMERA.firstPersonPitch, CAMERA.firstPersonPitch) : clamp(state.pitch, CAMERA.minPitch, CAMERA.maxPitch)
  if (inputState.zoom) {
    if (fp) inputState.zoom > 2 && setMode('character')
    else {
      const n = zoomTarget + inputState.zoom * CAMERA.zoomStep
      if (n < CAMERA.minDistance) setMode('player')
      else zoomTarget = Math.min(n, CAMERA.maxDistance)
    }
    inputState.zoom = 0
  }
  // Springs of the kick
  const h = Math.min(dt, 0.033)
  for (const [a, va] of [['p', 'vp'], ['y', 'vy'], ['r', 'vr']]) {
    kick[va] += (-kick[a] * 220 - kick[va] * 20) * h
    kick[a] += kick[va] * h
  }
  trauma = Math.max(0, trauma - dt * 1.9)
  punch *= Math.exp(-9 * dt)
  const s = trauma * trauma
  const sp = Math.sin(time * 71) * 0.028 * s
  const sy = Math.sin(time * 59 + 2) * 0.028 * s
  const sr = Math.sin(time * 47 + 4) * 0.04 * s

  const p = player.renderPosition
  const snap = !started || Math.hypot(p.x - eye.x, p.z - eye.z) > 5
  started = true
  const f = snap ? 1 : fp ? 1 - Math.exp(-28 * dt) : 1 - Math.exp(-CAMERA.followLerp * dt)
  eye.x = fp ? p.x : eye.x + (p.x - eye.x) * f
  eye.z = fp ? p.z : eye.z + (p.z - eye.z) * f
  eye.y += (p.y - eye.y) * f

  const speed = Math.hypot(player.velocity.x, player.velocity.z)
  rush += (clamp((speed - PLAYER.walk) / (PLAYER.sprint - PLAYER.walk), 0, 1) - rush) * (1 - Math.exp(-CAMERA.speedEase * dt))
  const base = camera.aspect >= 1.25 ? CAMERA.fov : CAMERA.fov + (CAMERA.fovPortrait - CAMERA.fov) * Math.min(1, (1.25 - camera.aspect) / 0.75)
  const fov = base + CAMERA.speedFov * rush * amount - punch
  if (Math.abs(camera.fov - fov) > 0.01) (camera.fov = fov), camera.updateProjectionMatrix()

  if (shot) return void shot(camera, dt)
  const pitch = state.pitch + kick.p + sp
  const yaw = state.yaw + kick.y + sy
  if (fp) {
    // Knocked out: the head sinks to the floor and tips over.
    low += ((o.down ? 1 : 0) - low) * (1 - Math.exp(-(o.down ? 6 : 9) * dt))
    const y = eye.y + player.dims.height * CAMERA.eyeHeight * (1 - low * 0.8)
    const cp = Math.cos(pitch)
    camera.position.set(eye.x, y, eye.z)
    camera.up.set(0, 1, 0)
    camera.lookAt(eye.x - Math.sin(yaw) * cp, y - Math.sin(pitch), eye.z - Math.cos(yaw) * cp)
    camera.rotateZ(REST.r + kick.r + sr + low * 1.1)
    return
  }
  zoom += (zoomTarget - zoom) * (1 - Math.exp(-CAMERA.zoomEase * dt))
  const ly = eye.y + player.dims.height * CAMERA.targetHeight
  const cp = Math.cos(pitch)
  const side = 0.45 // over the right shoulder
  const lx = eye.x + Math.cos(yaw) * side
  const lz = eye.z - Math.sin(yaw) * side
  const x = lx + Math.sin(yaw) * cp * zoom
  const y = ly + Math.sin(pitch) * zoom
  const z = lz + Math.cos(yaw) * cp * zoom
  const hit = segmentClear(lx, ly, lz, x, y, z)
  const want = hit < 1 ? Math.max(0.1, hit - 0.06) : 1
  clear = want < clear ? want : clear + (want - clear) * (1 - Math.exp(-CAMERA.clearEase * dt))
  camera.position.set(lx + (x - lx) * clear, ly + (y - ly) * clear, lz + (z - lz) * clear)
  camera.lookAt(lx, ly, lz)
  camera.rotateZ(kick.r + sr)
}
