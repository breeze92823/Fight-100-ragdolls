// The start window: choose a map, then players and difficulty; or join a fight that is going on.
import { LEVELS, teamCash } from '../shared/balance.js'
import { bestTime, unlocked } from '../shared/economy.js'
import { MAPS, SIZES } from '../shared/maps.js'
import { button, el, time } from './dom.js'
import { LEVEL_ART, LOCK, MAP_ART } from './mapart.js'

const STORE = 'f100-start'
function last() {
  try {
    return JSON.parse(localStorage.getItem(STORE)) ?? {}
  } catch {
    return {}
  }
}
// w: the Windows; o: { begin({ map, level, size }), join(fight), friends() }
export class StartWin {
  constructor(w) {
    this.w = w
    this.sel = { page: 'map', map: 'restaurant', level: 0, size: 1, ...last(), page2: undefined }
    this.sel.page = 'map'
  }
  // A fresh visit begins with the map again; the other choices are remembered.
  reset() {
    this.sel.page = 'map'
    if (!MAPS.some((m) => m.id === this.sel.map && m.ready)) this.sel.map = 'restaurant'
    if (!SIZES.includes(this.sel.size) || this.w.g.session.offline) this.sel.size = 1
    if (!unlocked(this.w.p, this.sel.map, this.sel.level)) this.sel.level = 0
  }
  view() {
    return this.sel.page === 'map' ? this.maps() : this.setup()
  }
  go(x) {
    Object.assign(this.sel, x)
    this.w.refresh()
  }
  maps() {
    const cards = MAPS.map((m) => {
      const c = button('map' + (m.ready ? '' : '.locked'), { title: m.name }, () => m.ready && this.go({ map: m.id, page: 'setup' }))
      c.append(el('span.art', { html: MAP_ART[m.id] }), ...(m.ready ? [] : [el('span.lock', { html: LOCK }), el('i', { text: 'COMING SOON' })]), el('b', { text: m.name }))
      const best = bestTime(this.w.p, m.id)
      if (m.ready && best) c.append(el('em', { text: `BEST ${time(best)}` }))
      return c
    })
    return [this.w.head('SELECT MAP', LEVEL_ART[0]), el('div.wbody', {}, el('div.maps', {}, cards), ...this.running())]
  }
  // Fights with free places, those with friends first
  running() {
    const p = this.w.p
    const friends = this.w.o.friends()
    const list = (this.w.g.board?.f ?? []).map((f) => ({ ...f, pal: f.who.filter(([, uid]) => uid && friends.has(uid)).map(([n]) => n) })).sort((a, b) => b.pal.length - a.pal.length || b.n - a.n)
    if (!list.length) return []
    return [el('h3', { text: 'Join a fight' }), ...list.slice(0, 8).map((f) => {
      const ok = unlocked(p, f.map, f.level)
      return el('div.item', {}, el('span.big', { html: LEVEL_ART[f.level] }), el('div.it', {}, el('b', { text: LEVELS[f.level].name + (f.pal.length ? '  with your friend' + (f.pal.length > 1 ? 's' : '') : '') }), el('p', { text: (f.pal.length ? f.pal : f.who.map(([n]) => n)).slice(0, 3).join(', ') + `  ·  ${f.left} left` })), button('buyb' + (ok ? '' : '.off'), { text: ok ? `JOIN ${f.n}/${f.max}` : 'LOCKED' }, () => this.w.o.join(f.id)))
    })]
  }
  setup() {
    const p = this.w.p
    const { map, level, size } = this.sel
    const offline = this.w.g.session.offline
    const back = button('back', { text: '<', title: 'Back to the maps' }, () => this.go({ page: 'map' }))
    const head = this.w.head(MAPS.find((m) => m.id === map).name, '')
    head.firstChild.replaceWith(back)
    const sizes = SIZES.map((n) => button('num' + (n === size ? '.on' : '') + (offline && n > 1 ? '.off' : ''), { title: `${n} player${n > 1 ? 's' : ''}, Cash x${teamCash(n)}` }, () => this.go({ size: n })))
    sizes.forEach((b, i) => b.append(SIZES[i], el('i', { text: `Cash x${teamCash(SIZES[i])}` })))
    const levels = LEVELS.map((l, i) => {
      const ok = unlocked(p, map, i)
      const b = button('lvl.l' + i + (i === level ? '.on' : '') + (ok ? '' : '.off'), { title: l.name }, () => this.go({ level: i }))
      b.append(el('span.f', { html: ok ? LEVEL_ART[i] : LOCK }), el('span.n', {}, el('b', { text: l.name.toUpperCase() }), el('i', { text: !ok ? `Clear ${LEVELS[i - 1].name}` : `Cash x${l.cash}` })))
      return b
    })
    return [
      head,
      el('div.wbody', {}, el('h4', { text: offline ? 'PLAYERS (more than one only online)' : 'PLAYERS' }), el('div.nums', {}, sizes), el('h4', { text: 'DIFFICULTY' }), el('div.lvls', {}, levels), size > 1 ? el('p.note', { text: `Others have 15 seconds to walk to your door. Then the fight starts, also with fewer players. You all clear the same 100 together. Fewer players in the fight, more Cash for each knockout.` }) : null),
      el('div.wfoot', {}, button('bigb.go', { text: 'START' }, () => {
        try {
          localStorage.setItem(STORE, JSON.stringify({ map, level, size }))
        } catch {
          // No storage.
        }
        this.w.o.begin({ map, level, size })
      })),
    ]
  }
}
