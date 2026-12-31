// Keyboard, mouse and touch all end up here. Continuous state in `inputState`; one-shot actions are
// told to `onAction` listeners as (name, down). Never bound: P and Enter (Bloxity), Ctrl (closes tabs).
export const inputState = {
  move: { x: 0, z: 0 },
  look: { dx: 0, dy: 0 },
  zoom: 0,
  sprint: false,
  jump: false,
  device: 'mouse', // what was used last: mouse | touch
}
const KEYS = { KeyE: 'grab', KeyF: 'throw', KeyQ: 'power', Digit1: 'own', KeyZ: 'nuke', KeyX: 'blackhole', KeyC: 'claim', KeyV: 'camera' }
const NOTCH = [1 / 100, 1 / 3, 1]
const held = new Set()
const listeners = new Set()
const touch = { x: 0, z: 0, sprint: false }
let canvas = null
let freeMouse = false
let inHub = false
let unlockedAt = -Infinity
let enabled = () => true

export const onAction = (fn) => void listeners.add(fn)
export function action(name, down = true) {
  for (const fn of listeners) fn(name, down)
}
export const isLocked = () => !!canvas && document.pointerLockElement === canvas
// In the hub only a click locks the mouse (it stays free for the buttons until then), and the Escape
// that frees it does not also open Bloxity's menu. A fight is first person and locks by itself.
export const setHubLock = (hub) => (inHub = hub)
export function requestLock() {
  if (!canvas || !enabled() || isLocked() || freeMouse || inputState.device === 'touch') return
  try {
    const r = canvas.requestPointerLock?.()
    if (r instanceof Promise) r.catch(() => {})
  } catch {
    // Refused (sandboxed frame): dragging turns the view instead.
  }
}
export function releaseLock() {
  if (isLocked()) document.exitPointerLock()
}
function recompute() {
  const on = (a, b) => (held.has(a) || held.has(b) ? 1 : 0)
  inputState.move.x = Math.max(-1, Math.min(1, on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + touch.x))
  inputState.move.z = Math.max(-1, Math.min(1, on('KeyW', 'ArrowUp') - on('KeyS', 'ArrowDown') + touch.z))
  inputState.sprint = held.has('ShiftLeft') || held.has('ShiftRight') || touch.sprint
}
export function setTouchMove(x, z, sprint) {
  touch.x = x
  touch.z = z
  touch.sprint = !!sprint
  recompute()
}
export function clearInput() {
  for (const k of held) if (KEYS[k]) action(KEYS[k], false)
  held.clear()
  action('attack', false)
  action('block', false)
  inputState.jump = false
  touch.x = touch.z = 0
  recompute()
}

// showMenu: Escape. canPlay(): false while a window, an ad or the knockout screen is open; then the
// cursor stays free and the mouse never turns the view.
export function install(showMenu, canvasEl, canPlay) {
  canvas = canvasEl
  enabled = canPlay
  let dragging = false
  let relock = false // Tab gives the lock back
  // The browser grants the lock a little later: a window may have opened in the meantime.
  document.addEventListener('pointerlockchange', () => {
    if (!isLocked()) unlockedAt = performance.now()
    else if (!enabled() || freeMouse) releaseLock()
  })
  window.addEventListener('keydown', (e) => {
    // A slider needs the keyboard only for itself; Escape still closes its window.
    if ((e.target instanceof HTMLInputElement && !(e.target.type === 'range' && e.code === 'Escape')) || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Space' || e.code === 'Tab' || e.code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (e.code === 'Escape') {
      // Most browsers keep this key to themselves while locked; some pass it on just after unlocking.
      if (inHub && (isLocked() || performance.now() - unlockedAt < 300)) return releaseLock()
      return showMenu()
    }
    if (e.code === 'Tab') {
      relock = !inHub || isLocked()
      freeMouse = true
      releaseLock()
      return action('mouse', true)
    }
    held.add(e.code)
    recompute()
    if (!enabled()) return
    if (e.code === 'Space') inputState.jump = true
    if (KEYS[e.code]) action(KEYS[e.code], true)
  })
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Tab') {
      freeMouse = false
      action('mouse', false)
      if (relock) requestLock()
    }
    held.delete(e.code)
    recompute()
    if (KEYS[e.code]) action(KEYS[e.code], false)
  })
  window.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return
    inputState.device = 'mouse'
    if (e.target !== canvas || !enabled()) return
    if (!isLocked()) requestLock(), (dragging = true)
    if (e.button === 0) action('attack', true)
    if (e.button === 2) action('block', true)
  })
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') return
    dragging = false
    if (e.button === 0) action('attack', false)
    if (e.button === 2) action('block', false)
  })
  // Both buttons at once: browsers report the second one as a move with changed buttons.
  window.addEventListener('mousedown', (e) => {
    if (isLocked() && enabled() && e.button === 2) action('block', true)
    if (isLocked() && enabled() && e.button === 0) action('attack', true)
  })
  window.addEventListener('mouseup', (e) => action(e.button === 2 ? 'block' : 'attack', false))
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (!dragging && !isLocked()) || !enabled()) return
    // Some browsers send one wild jump right after locking.
    if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return
    inputState.look.dx += e.movementX || 0
    inputState.look.dy += e.movementY || 0
  })
  window.addEventListener('wheel', (e) => {
    if (e.target !== canvas) return
    e.preventDefault()
    inputState.zoom += e.deltaY * (NOTCH[e.deltaMode] ?? NOTCH[0])
  }, { passive: false })
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('blur', clearInput)
}
