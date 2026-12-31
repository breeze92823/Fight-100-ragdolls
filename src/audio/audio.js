// The one Web Audio manager: groups for hits, voices, surroundings, interface and music, a voice
// limit, distance and direction, a limiter at the end, and the band whose players are the layers.
import { COARSE_POINTER } from '../config.js'
import { NAMES, RATE, STEMS, TRACKS } from './synth.js'

const LEVEL = { hits: 1, voice: 0.62, world: 0.55, ui: 0.55, music: 0.4 }
const MAX = COARSE_POINTER ? 14 : 24
let ctx = null
let master = null
let limiter = null
let duckG = null
let sfxG = null // everything but the music
const groups = {}
const vol = { master: 0.8, music: 0.7 } // from Bloxity's settings
// The player's own sliders (0..1), on top of those. Music starts well below the hits.
const STORE = 'f100-sound'
const own = { music: 0.6, sfx: 1 }
try {
  const s = JSON.parse(localStorage.getItem(STORE)) ?? {}
  for (const k in own) if (s[k] >= 0 && s[k] <= 1) own[k] = s[k]
} catch {
  // No storage.
}
const curve = (k) => k * k // half way sounds about half as loud
const musicGain = () => LEVEL.music * vol.music * curve(own.music)
const buffers = new Map()
const active = []
const recent = new Map()
const pauses = new Set()
const ear = { x: 0, y: 0, z: 0, yaw: 0 }
let worker = null
let dropped = 0
let peakVoices = 0

export function initAudio() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }) => {
    const key = data.track ? `${data.track}/${data.part}` : data.name
    buffers.set(key, data.x)
    if (data.track) musicReady(data.track)
  }
  worker.onerror = (e) => console.warn('[audio] worker', e.message)
  // What the first minute needs comes first.
  const first = ['punch0', 'punch1', 'punch2', 'punch3', 'swishL', 'swishM', 'swishH', 'heavy0', 'heavy1', 'heavy2', 'ow0', 'ow1', 'ow2', 'ow3', 'ow4', 'ow5', 'fall0', 'fall1', 'fall2', 'crit', 'ko', 'grab', 'throw', 'toothpop', 'tooth', 'press', 'release', 'hover', 'step0', 'step1', 'count', 'gasp']
  for (const name of [...first, ...NAMES.filter((n) => !first.includes(n))]) worker.postMessage({ name })
  for (const track of ['diner', 'boss', 'victory', 'final']) for (const part of STEMS[track]) worker.postMessage({ track, part })
  const go = () => unlock()
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, go, { capture: true, passive: true })
  document.addEventListener('visibilitychange', () => setPaused('hidden', document.hidden))
}
function unlock() {
  if (ctx) {
    if (ctx.state !== 'running' && !pauses.size) ctx.resume().catch(() => {})
    return
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return
  ctx = new AC({ latencyHint: 'interactive' })
  limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 6
  limiter.ratio.value = 14
  limiter.attack.value = 0.002
  limiter.release.value = 0.16
  master = ctx.createGain()
  master.gain.value = vol.master
  master.connect(limiter).connect(ctx.destination)
  duckG = ctx.createGain()
  duckG.connect(master)
  sfxG = ctx.createGain()
  sfxG.gain.value = curve(own.sfx)
  sfxG.connect(master)
  for (const g in LEVEL) {
    groups[g] = ctx.createGain()
    groups[g].gain.value = g === 'music' ? musicGain() : LEVEL[g]
    groups[g].connect(g === 'music' ? duckG : sfxG)
  }
  if (pauses.size) ctx.suspend()
  startMusic()
}
export function setVolumes(v) {
  Object.assign(vol, v)
  applyVolumes()
}
function applyVolumes() {
  if (!ctx) return
  master.gain.setTargetAtTime(vol.master, ctx.currentTime, 0.03)
  groups.music.gain.setTargetAtTime(musicGain(), ctx.currentTime, 0.03)
  sfxG.gain.setTargetAtTime(curve(own.sfx), ctx.currentTime, 0.03)
}
// kind: music | sfx, k: 0..1
export const ownVolume = (kind) => own[kind]
export function setOwnVolume(kind, k) {
  own[kind] = Math.max(0, Math.min(1, k))
  applyVolumes()
  try {
    localStorage.setItem(STORE, JSON.stringify(own))
  } catch {
    // No storage.
  }
}
// Reasons for silence: hidden tab, ad break.
export function setPaused(why, on) {
  on ? pauses.add(why) : pauses.delete(why)
  if (!ctx) return
  if (pauses.size) ctx.suspend().catch(() => {})
  else ctx.resume().catch(() => {})
}
export function setEar(x, y, z, yaw) {
  ear.x = x
  ear.y = y
  ear.z = z
  ear.yaw = yaw
}
function buffer(name) {
  const b = buffers.get(name)
  if (!b) return null
  if (b instanceof Float32Array) {
    const a = ctx.createBuffer(1, b.length, RATE)
    a.copyToChannel(b, 0)
    buffers.set(name, a)
    return a
  }
  return b
}

// play('punch0', { at: {x,y,z}, gain, rate, group, delay })
export function play(name, o = {}) {
  if (!ctx || ctx.state !== 'running') return null
  const b = buffer(name)
  if (!b) return null
  const now = ctx.currentTime
  let g = o.gain ?? 1
  let pan = 0
  let dull = 0
  if (o.at) {
    const dx = o.at.x - ear.x
    const dz = o.at.z - ear.z
    const d = Math.hypot(dx, (o.at.y ?? 1) - ear.y, dz)
    g *= 1 / (1 + (d / 4.5) ** 1.7)
    if (d > 0.4) pan = Math.max(-0.75, Math.min(0.75, ((dx * Math.cos(ear.yaw) - dz * Math.sin(ear.yaw)) / d) * Math.min(1, d / 3)))
    dull = d > 9 ? 1 : 0
  }
  if (g < 0.02) return null
  // The same sound again within 25 ms adds nothing but noise.
  const last = recent.get(name) ?? -1
  if (now - last < 0.025) return null
  recent.set(name, now)
  // Full: drop the quietest, oldest one, or this one when it is quieter still.
  for (let i = active.length - 1; i >= 0; i--) if (active[i].end < now) active.splice(i, 1)
  if (active.length >= MAX && !o.loop) {
    let w = active[0]
    for (const a of active) if (!a.loop && a.g - (now - a.t0) * 0.5 < w.g - (now - w.t0) * 0.5) w = a
    if (w.g > g + 0.15) return dropped++, null
    try {
      w.gain.gain.setTargetAtTime(0, now, 0.01)
      w.src.stop(now + 0.05)
    } catch {
      // Already over.
    }
    active.splice(active.indexOf(w), 1)
    dropped++
  }
  const src = ctx.createBufferSource()
  src.buffer = b
  src.playbackRate.value = (o.rate ?? 1) * (o.vary === 0 ? 1 : 1 + (Math.random() - 0.5) * (o.vary ?? 0.12))
  src.loop = !!o.loop
  const gain = ctx.createGain()
  gain.gain.value = g
  let node = src
  if (dull) {
    const f = ctx.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.value = 1500
    node = node.connect(f)
  }
  node = node.connect(gain)
  if (pan && ctx.createStereoPanner) {
    const p = ctx.createStereoPanner()
    p.pan.value = pan
    node = node.connect(p)
  }
  node.connect(groups[o.group ?? 'hits'])
  const t0 = now + (o.delay ?? 0)
  src.start(t0)
  const a = { src, gain, g, t0: now, end: o.loop ? 1e12 : t0 + b.duration / src.playbackRate.value + 0.05, loop: !!o.loop }
  active.push(a)
  peakVoices = Math.max(peakVoices, active.length)
  return a
}
export const pick = (base, n, o) => play(base + Math.floor(Math.random() * n), o)
export const ui = (name, o = {}) => play(name, { group: 'ui', vary: 0.04, ...o })
export function impact(mat, at, gain = 1, rate = 1) {
  return play(`i_${mat}${Math.floor(Math.random() * 4)}`, { at, gain, rate, vary: 0.16 })
}
export const breakSound = (mat, at, gain = 1) => play(`b_${mat}`, { at, gain, vary: 0.14 })

// Loops that follow the game (flamethrower, room sounds): gain 0..1, created on demand
const loops = new Map()
export function loop(name, gain, group = 'world') {
  if (!ctx || ctx.state !== 'running') return
  let l = loops.get(name)
  if (!l) {
    if (gain <= 0.01) return
    const b = buffer('l_' + name)
    if (!b) return
    const src = ctx.createBufferSource()
    src.buffer = b
    src.loop = true
    const g = ctx.createGain()
    g.gain.value = 0
    src.connect(g).connect(groups[group])
    src.start(0, Math.random() * b.duration)
    loops.set(name, (l = { src, g, v: 0 }))
  }
  if (Math.abs(l.v - gain) < 0.01) return
  l.v = gain
  l.g.gain.setTargetAtTime(gain, ctx.currentTime, 0.18)
  if (gain <= 0.01) {
    // Quiet loops are removed, so an hour of play never piles them up.
    l.src.stop(ctx.currentTime + 1.2)
    loops.delete(name)
  }
}

// --- Music: one song at a time, its layers on one clock ------------------------------------------------------
let song = null // { name, layers: {part: {src, g}}, t0 }
let want = 'diner'
let energy = 0
const muted = new Set() // band members who are knocked out
function musicReady(track) {
  if (ctx && track === want && (!song || song.name !== track) && STEMS[track].every((p) => buffers.has(`${track}/${p}`))) startMusic()
}
function startMusic() {
  if (!ctx || (song && song.name === want)) return
  if (!STEMS[want].every((p) => buffers.has(`${want}/${p}`))) return
  const now = ctx.currentTime + 0.05
  stopSong(now, 0.7)
  const layers = {}
  for (const part of STEMS[want]) {
    const src = ctx.createBufferSource()
    src.buffer = buffer(`${want}/${part}`)
    src.loop = true
    const g = ctx.createGain()
    g.gain.value = 0
    src.connect(g).connect(groups.music)
    src.start(now)
    layers[part] = { src, g }
  }
  song = { name: want, layers, t0: now }
  mixBand(0.5)
}
function stopSong(now, fade) {
  if (!song) return
  for (const l of Object.values(song.layers)) l.g.gain.setTargetAtTime(0, now, fade / 3), l.src.stop(now + fade + 0.4)
  song = null
}
const PART_GAIN = { drums: 0.95, bass: 0.9, guitar: 0.62, keys: 0.55, voice: 0.62, energy: 0.6 }
function mixBand(tc = 0.12) {
  if (!song) return
  for (const p in song.layers) {
    const on = !(song.name === 'diner' && muted.has(p))
    const g = on ? PART_GAIN[p] * (p === 'energy' ? energy : 1) : 0
    song.layers[p].g.gain.setTargetAtTime(g, ctx.currentTime, tc)
  }
}
export function music(name) {
  if (want === name) return
  want = name
  startMusic()
}
export function setEnergy(k) {
  if (Math.abs(k - energy) < 0.05) return
  energy = k
  mixBand(0.8)
}
// member: drums | bass | guitar | keys | voice
export function band(member, on) {
  if (on ? !muted.delete(member) : muted.has(member)) return
  if (!on) muted.add(member)
  mixBand(on ? 0.5 : 0.05)
}
export function duck(depth = 0.35, time = 0.5) {
  if (!ctx) return
  const g = duckG.gain
  g.cancelScheduledValues(ctx.currentTime)
  g.setTargetAtTime(depth, ctx.currentTime, 0.02)
  g.setTargetAtTime(1, ctx.currentTime + time, 0.25)
}
// Music beats since the song began (0 when silent): dancers and the drummer follow it.
export function beat() {
  if (!song || !ctx) return performance.now() / 420
  return ((ctx.currentTime - song.t0) * TRACKS[song.name].bpm) / 60
}
export const playing = () => song?.name ?? ''
export const audioStats = () => ({ state: ctx?.state ?? 'locked', voices: active.filter((a) => a.end > (ctx?.currentTime ?? 0)).length, peak: peakVoices, dropped, ready: buffers.size, song: song?.name, loops: loops.size, reduction: limiter?.reduction })
