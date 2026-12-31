// Touch controls: a floating joystick on the left (push far to sprint), drag anywhere on the right to
// look, thumb buttons for everything else. Shown as soon as a finger is used.
import { COARSE_POINTER, TOUCH } from './config.js'
import { action, inputState, setTouchMove } from './input.js'
import { el, ICON } from './ui/dom.js'
import { ui } from './audio/audio.js'

const finger = (e) => e.pointerType === 'touch' || e.pointerType === 'pen'
const capture = (z, id) => {
  try {
    z.setPointerCapture(id)
  } catch {
    // Already gone.
  }
}
export function installTouch() {
  const left = el('div.tz.tl')
  const right = el('div.tz.tr')
  const base = el('div.joy', {}, el('i'))
  const knob = base.firstChild
  left.append(base)
  let id = null
  let cx = 0
  let cy = 0
  let R = 1
  const release = () => {
    id = null
    base.classList.remove('on', 'run')
    base.style.left = base.style.top = knob.style.transform = ''
    setTouchMove(0, 0, false)
  }
  left.addEventListener('pointerdown', (e) => {
    if (!finger(e) || id !== null) return
    e.preventDefault()
    id = e.pointerId
    capture(left, id)
    R = base.offsetWidth / 2
    cx = e.clientX
    cy = e.clientY
    const r = left.getBoundingClientRect()
    base.style.left = cx - r.left + 'px'
    base.style.top = cy - r.top + 'px'
    base.classList.add('on')
  })
  left.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return
    const dx = e.clientX - cx
    const dy = e.clientY - cy
    const l = Math.hypot(dx, dy)
    const k = l > R ? R / l : 1
    knob.style.transform = `translate(${dx * k}px,${dy * k}px)`
    const m = Math.min(1, l / R)
    const live = m < TOUCH.deadZone ? 0 : (m - TOUCH.deadZone) / (1 - TOUCH.deadZone)
    const run = l > R * (TOUCH.sprintAt + 0.25) && -dy > Math.abs(dx) * 0.6
    base.classList.toggle('run', run)
    setTouchMove(l ? (dx / l) * live : 0, l ? (-dy / l) * live : 0, run)
  })
  for (const t of ['pointerup', 'pointercancel']) left.addEventListener(t, (e) => e.pointerId === id && release())

  // A drag that starts on a button also turns the view, so aiming and hitting go together.
  const drags = new Map()
  const look = (z) => {
    z.addEventListener('pointerdown', (e) => {
      if (!finger(e)) return
      e.preventDefault()
      capture(z, e.pointerId)
      drags.set(e.pointerId, [e.clientX, e.clientY])
    })
    z.addEventListener('pointermove', (e) => {
      const d = drags.get(e.pointerId)
      if (!d) return
      inputState.look.dx += (e.clientX - d[0]) * TOUCH.lookScale
      inputState.look.dy += (e.clientY - d[1]) * TOUCH.lookScale
      d[0] = e.clientX
      d[1] = e.clientY
    })
    for (const t of ['pointerup', 'pointercancel']) z.addEventListener(t, (e) => drags.delete(e.pointerId))
  }
  look(right)
  const btn = (cls, html, name, o = {}) => {
    const b = el('div.tb.' + cls, { html, title: name })
    look(b)
    b.addEventListener('pointerdown', (e) => {
      if (!finger(e)) return
      e.stopPropagation()
      b.classList.add('on')
      if (o.jump) inputState.jump = true
      else action(name, true)
      ui('press', { gain: 0.25 })
    })
    for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => (b.classList.remove('on'), !o.jump && action(name, false)))
    return b
  }
  const pad = el('div.pad', {}, btn('hit', 'HIT', 'attack'), btn('blk', ICON.block + '<span>BLOCK</span>', 'block'), btn('jmp', 'JUMP', 'jump', { jump: true }), btn('grb', '<b class="g">GRAB</b><b class="u">USE</b>', 'grab'), btn('thr', 'THROW', 'throw'), btn('pwr', ICON.fist + '<span>POWER</span>', 'power'))
  document.body.append(el('div', { id: 'touch' }, left, right, pad))
  const show = (on) => {
    document.body.classList.toggle('touch', on)
    inputState.device = on ? 'touch' : 'mouse'
    if (!on) setTouchMove(0, 0, false)
  }
  show(COARSE_POINTER)
  window.addEventListener('pointerdown', (e) => {
    if (finger(e) !== document.body.classList.contains('touch')) show(finger(e))
  }, { capture: true })
}
