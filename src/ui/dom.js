import { ui } from '../audio/audio.js'
// el('div.card.big', { text, html, on: {click}, style }, ...children)
export function el(sel, o = {}, ...kids) {
  const [tag, ...cls] = sel.split('.')
  const e = document.createElement(tag || 'div')
  if (cls.length) e.className = cls.join(' ')
  if (o.text !== undefined) e.textContent = o.text
  if (o.html !== undefined) e.innerHTML = o.html
  if (o.id) e.id = o.id
  if (o.title) e.setAttribute('aria-label', o.title)
  for (const k in o.style) e.style.setProperty(k, o.style[k])
  for (const k in o.on) e.addEventListener(k, o.on[k])
  e.append(...kids.flat().filter((k) => k !== null && k !== undefined && k !== false))
  return e
}
// Every button: movement and sound on hover, press and release; the action on release.
export function button(sel, o, fn) {
  const b = el('button.' + sel, o)
  b.type = 'button'
  b.addEventListener('pointerenter', (e) => e.pointerType === 'mouse' && ui('hover', { gain: 0.35 }))
  b.addEventListener('pointerdown', () => ui('press', { gain: 0.8 }))
  b.addEventListener('pointerup', () => ui('release', { gain: 0.4 }))
  b.addEventListener('click', (e) => {
    e.stopPropagation()
    if (!b.classList.contains('off')) fn(e)
    b.blur()
  })
  return b
}
export const money = (n) => '$' + Math.round(n).toLocaleString('en-US')
export const time = (s) => {
  s = Math.max(0, Math.ceil(s))
  const h = (s / 3600) | 0
  const m = ((s % 3600) / 60) | 0
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0')
}
// Our own icons, drawn for this game
export const ICON = {
  fist: '<svg viewBox="0 0 64 64"><g fill="currentColor"><path d="M20 24c0-3 5-3 5 0v7h1.500v-10c0-3 5.500-3 5.500 0v10h1.500v-9c0-3 5.500-3 5.500 0v9.500h1.500v-6c0-3 5-3 5 0v13c0 7-5 11-12 11h-2c-7 0-11.500-4-11.500-10z"/><path d="M14 53h36v4H14z" opacity=".9"/><path d="M12 20c-4 6-4 15 0 21M52 20c4 6 4 15 0 21M6 15c-6 9-6 22 0 31M58 15c6 9 6 22 0 31" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></g></svg>',
  nuke: '<svg viewBox="0 0 64 64"><path d="M25 34h14l3 18c5 0 8 3 8 7H14c0-4 3-7 8-7z" fill="#ff6a1f" stroke="#1a0d14" stroke-width="3" stroke-linejoin="round"/><path d="M32 5c9 0 15 4 17 9 7 1 11 6 11 11 0 6-6 10-13 10H17C10 35 4 31 4 25c0-5 4-10 11-11 2-5 8-9 17-9z" fill="#ff8b1f" stroke="#1a0d14" stroke-width="3"/><path d="M32 11c6 0 9 3 9 7s-4 6-9 6-9-2-9-6 3-7 9-7z" fill="#ffe04a"/><path d="M29 35h6l1 20h-8z" fill="#ffe04a"/></svg>',
  hole: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="#ff9a3d"/><circle cx="32" cy="32" r="15" fill="#08060f"/><ellipse cx="32" cy="32" rx="30" ry="8" fill="none" stroke="#ffd58a" stroke-width="4" transform="rotate(-16 32 32)"/><path d="M17 32a15 15 0 0 1 30 0z" fill="#08060f" transform="rotate(-16 32 32)"/></svg>',
  gift: '<svg viewBox="0 0 64 64"><path d="M8 26h48v32H8z" fill="#ff4f6b"/><path d="M5 18h54v12H5z" fill="#ff6f86"/><path d="M27 18h10v40H27z" fill="#ffe04a"/><path d="M32 18c-4-12-18-13-17-5 0 5 9 6 17 5zM32 18c4-12 18-13 17-5 0 5-9 6-17 5z" fill="none" stroke="#ffe04a" stroke-width="5"/></svg>',
  shop: '<svg viewBox="0 0 64 64"><path d="M12 22h40l4 34H8z" fill="#3dff8f" stroke="#10131c" stroke-width="3" stroke-linejoin="round"/><path d="M22 28V18c0-13 20-13 20 0v10" fill="none" stroke="#10131c" stroke-width="5" stroke-linecap="round"/></svg>',
  book: '<svg viewBox="0 0 64 64"><path d="M32 14C24 8 14 8 6 11v40c8-3 18-3 26 3 8-6 18-6 26-3V11c-8-3-18-3-26 3z" fill="#5cc8ff" stroke="#10131c" stroke-width="3" stroke-linejoin="round"/><path d="M32 14v40" stroke="#10131c" stroke-width="3"/><path d="M12 21c5-1 10-1 14 1M12 30c5-1 10-1 14 1M38 22c4-2 9-2 14-1M38 31c4-2 9-2 14-1" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></svg>',
  star: '<svg viewBox="0 0 64 64"><path d="M32 4l8 18 20 2-15 13 5 20-18-11-18 11 5-20L4 24l20-2z" fill="#ffd23d" stroke="#7a4a00" stroke-width="3" stroke-linejoin="round"/></svg>',
  // A key, a face with a headband (classes), the arrow at the edge of the screen
  key: '<svg viewBox="0 0 64 64"><g fill="none" stroke="#7a4a00" stroke-width="15" stroke-linejoin="round"><circle cx="43" cy="21" r="11"/><path d="M35 29L11 53M19 45l8 8M27 37l7 7"/></g><g fill="none" stroke="#ffd23d" stroke-width="8" stroke-linejoin="round"><circle cx="43" cy="21" r="11"/><path d="M35 29L11 53M19 45l8 8M27 37l7 7"/></g></svg>',
  brawler: '<svg viewBox="0 0 64 64"><rect x="13" y="14" width="38" height="42" rx="10" fill="#f0c096" stroke="#1a0d14" stroke-width="3"/><path d="M13 24c0-13 7-18 19-18s19 5 19 18z" fill="#5b3420" stroke="#1a0d14" stroke-width="3" stroke-linejoin="round"/><path d="M11 22h42v8H11z" fill="#ff7a1a" stroke="#1a0d14" stroke-width="3" stroke-linejoin="round"/><path d="M11 26L2 22l3 12z" fill="#ff7a1a" stroke="#1a0d14" stroke-width="3" stroke-linejoin="round"/><circle cx="25" cy="39" r="3" fill="#1a0d14"/><circle cx="40" cy="39" r="3" fill="#1a0d14"/><path d="M26 49h13" stroke="#1a0d14" stroke-width="3" stroke-linecap="round"/></svg>',
  arrow: '<svg viewBox="0 0 64 64"><path d="M4 22h26V7l30 25-30 25V42H4z" fill="#6bf22a" stroke="#12141d" stroke-width="5" stroke-linejoin="round"/></svg>',
  door: '<svg viewBox="0 0 64 64"><path d="M12 6h28v52H12z" fill="#ff9a3d" stroke="#10131c" stroke-width="3" stroke-linejoin="round"/><circle cx="33" cy="33" r="3" fill="#10131c"/><path d="M36 32h20M49 23l9 9-9 9" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  sound: '<svg viewBox="0 0 64 64"><path d="M6 23h12l16-14v46L18 41H6z" fill="#fff" stroke="#10131c" stroke-width="3" stroke-linejoin="round"/><path d="M42 23c5 5 5 13 0 18M49 15c10 9 10 25 0 34" fill="none" stroke="#5cc8ff" stroke-width="5" stroke-linecap="round"/></svg>',
  silent: '<svg viewBox="0 0 64 64"><path d="M6 23h12l16-14v46L18 41H6z" fill="#8d97b0" stroke="#10131c" stroke-width="3" stroke-linejoin="round"/><path d="M42 24l16 16M58 24L42 40" fill="none" stroke="#ff4552" stroke-width="6" stroke-linecap="round"/></svg>',
  block: '<svg viewBox="0 0 64 64"><path d="M32 5l22 8v18c0 14-10 23-22 28C20 54 10 45 10 31V13z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/></svg>',
}
