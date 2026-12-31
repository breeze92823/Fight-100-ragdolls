// The windows: shop, object book, rewards (daily, goals, spin), results. They open fast, scroll
// inside themselves and always keep the close button in reach.
import { LEVELS, PRICES } from '../shared/balance.js'
import { COSMETICS, DAILY, dailyChallenges, dailyReady, DAY, left, POWERUPS, unlocked, spinsNow, WEAPONS, WEDGES } from '../shared/economy.js'
import { OBJ, SETS, setItems } from '../shared/objects.js'
import { ui } from '../audio/audio.js'
import { button, el, ICON, money, time } from './dom.js'
import { StartWin } from './startwin.js'

export class Windows {
  constructor(game, o) {
    this.g = game
    this.o = o // { thumb, onOpen, onClose, videos }
    this.wrap = el('div', { id: 'win' })
    this.wrap.addEventListener('pointerdown', (e) => e.target === this.wrap && !this.sticky && this.close())
    document.body.append(this.wrap)
    this.open_ = ''
    this.starter = new StartWin(this)
  }
  get isOpen() {
    return !!this.open_
  }
  get p() {
    return this.g.profile
  }
  open(id, arg) {
    const make = { shop: this.shop, book: this.book, star: this.rewards, results: this.results, leave: this.leave, classes: this.classes, start: () => this.starter.view(), settings: this.shop }[id]
    if (!make || !this.p) return
    const again = this.open_ === id
    if (id === 'start' && !again) this.starter.reset()
    this.arg = arg ?? (again ? this.arg : undefined)
    this.sticky = id === 'results'
    const scroll = again ? this.wrap.querySelector('.wbody')?.scrollTop ?? 0 : 0
    const box = el('div.wbox.w-' + id, {}, ...make.call(this))
    this.wrap.replaceChildren(box)
    if (!again) {
      this.open_ = id
      this.wrap.classList.add('on')
      ui('open', { gain: 0.6 })
      this.o.onOpen(id)
    } else box.classList.add('still')
    const b = this.wrap.querySelector('.wbody')
    if (b) b.scrollTop = scroll
  }
  refresh() {
    if (this.open_ && this.open_ !== 'results') this.open(this.open_)
  }
  close() {
    if (!this.open_) return
    const was = this.open_
    this.open_ = ''
    this.wrap.classList.remove('on')
    ui('close', { gain: 0.5 })
    this.o.onClose(was)
  }
  head(title, icon) {
    return el('div.whead', {}, el('span.wic', { html: icon }), el('h2', { text: title }), el('b.wcash', { text: money(this.p.cash) }), button('x', { html: '<svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>', title: 'Close' }, () => this.close()))
  }
  tabs(list) {
    this.tab = list.some((t) => t[0] === this.tab) ? this.tab : list[0][0]
    return el('div.tabs', {}, list.map(([id, name, dot]) => button('tab' + (id === this.tab ? '.on' : '') + (dot ? '.new' : ''), { text: name }, () => ((this.tab = id), this.refresh()))))
  }
  buy(price, own, on, fn) {
    const poor = !own && this.p.cash < price
    return button('buyb' + (on ? '.on' : own ? '.own' : '') + (poor ? '.poor' : ''), { text: on ? 'IN USE' : own ? 'USE' : price ? money(price) : 'FREE' }, fn)
  }

  shop() {
    const p = this.p
    const act = (m) => this.g.send('act', m)
    const list = []
    const tabs = this.tabs([['weapons', 'Weapons'], ['powers', 'Power-ups'], ['style', 'Style'], ...(this.o.videos.ready() && this.o.videos.hasItems() ? [['free', 'Free']] : [])])
    if (this.tab === 'weapons') {
      for (const [id, w] of Object.entries(WEAPONS)) {
        const own = p.own.includes(id)
        list.push(el('div.item', {}, el('img', {}), el('div.it', {}, el('b', { text: w.name }), el('p', { text: w.text })), this.buy(w.price, own, own && p.weapon === id, () => act({ do: 'weapon', id }))))
        list.at(-1).firstChild.src = this.o.thumb(id)
      }
      list.push(el('div.item', {}, el('img', {}), el('div.it', {}, el('b', { text: 'Brass Knuckles' }), el('p', { text: `Fists hit 20% harder. Free after 50 knockouts (${Math.min(50, p.stats.kos)}/50).` })), this.buy(PRICES.knuckles, p.knuckles, p.knuckles, () => !p.knuckles && act({ do: 'knuckles' }))))
      list.at(-1).firstChild.src = this.o.thumb('knuckles')
      list.push(el('p.note', { text: 'Your own weapon breaks, then repairs itself in 60 seconds. Press 1 to take it out.' }))
    } else if (this.tab === 'powers') {
      for (const [id, w] of Object.entries(POWERUPS)) list.push(el('div.item', {}, el('span.big', { html: id === 'nuke' ? ICON.nuke : ICON.hole }), el('div.it', {}, el('b', { text: `${w.name}  x${p.powers[id]}` }), el('p', { text: w.text })), this.buy(w.price, false, false, () => act({ do: 'power', id }))))
    } else if (this.tab === 'style') {
      for (const [kind, name] of [['gloves', 'Gloves'], ['goo', 'Goo colour'], ['koFx', 'Knockout effect'], ['finisher', 'Finisher move'], ['hat', 'Hat']]) {
        list.push(el('h3', { text: name }))
        list.push(el('div.swatches', {}, Object.values(COSMETICS[kind]).map((c) => {
          const own = p.cos[kind].includes(c.id)
          const on = p.eq[kind] === c.id
          const sw = el('i', { style: { background: c.v === 'rainbow' ? 'conic-gradient(#ff4f8b,#ffd23d,#4ec3ff,#6fe07a,#ff4f8b)' : /^#/.test(c.v) ? c.v : 'linear-gradient(160deg,#3b4664,#252c42)' }, text: /^#|rainbow/.test(c.v) ? '' : { stars: '★', confetti: '🎉', feathers: '🪶', coins: '$', fireworks: '✸', classic: '➜', uppercut: '⬆', spin: '↻', slam: '⬇', partyhat: '🥳', chefhat: '👨‍🍳', pot: '🍲', crown: '👑' }[c.v] ?? '–' })
          return button('sw' + (on ? '.on' : own ? '.own' : '') + (!own && p.cash < c.price ? '.poor' : ''), {}, () => act({ do: 'cosmetic', kind, id: c.id })).appendChild(sw).parentNode.appendChild(el('span', { text: c.name })).parentNode.appendChild(el('b', { text: on ? 'IN USE' : own ? 'USE' : money(c.price) })).parentNode
        })))
      }
    } else list.push(...this.o.videos.list(this))
    return [this.head('SHOP', ICON.shop), tabs, el('div.wbody', {}, list)]
  }

  book() {
    const p = this.p
    const all = Object.keys(SETS).flatMap(setItems)
    const found = all.filter((k) => p.book[k]).length
    const body = Object.entries(SETS).map(([s, name]) => {
      const items = setItems(s)
      const n = items.filter((k) => p.book[k]).length
      return el('section', {}, el('h3', {}, name, el('span', { text: `  ${n}/${items.length}${p.sets.includes(s) ? '  ✔ complete' : ''}` })), el('div.grid', {}, items.map((k) => {
        const c = el('div.cell' + (p.book[k] ? '.got' : ''), {}, el('img', {}), el('span', { text: OBJ[k].name }), el('b', { text: p.book[k] ? `x${p.book[k]}` : '' }))
        c.firstChild.loading = 'lazy'
        c.firstChild.src = this.o.thumb(k)
        return c
      })))
    })
    return [this.head(`OBJECT BOOK  ${found}/${all.length}`, ICON.book), el('p.note', { text: 'Knock somebody out with an object to fill its place. New ones pay Cash, full pages pay more.' }), el('div.wbody', {}, body)]
  }

  rewards() {
    const p = this.p
    const now = p.now + (performance.now() - (this.g.profAtMs ?? performance.now()))
    const day = Math.floor(now / DAY)
    const ready = dailyReady(p, now)
    const spins = spinsNow(p, now)
    const tabs = this.tabs([['daily', 'Daily', ready], ['goals', 'Goals'], ['spin', 'Free spin', spins > 0]])
    const next = el('p.note', { text: `A new day starts in ${time((DAY - (now % DAY)) / 1000)}` })
    const say = (r) => (r.cash ? money(r.cash) : '') + (r.power ? ` ${POWERUPS[r.power].name}` : '') + (r.spin ? ' Extra spin' : '')
    if (this.tab === 'daily') {
      const at = p.daily.day >= DAILY.length ? 0 : p.daily.day
      return [this.head('REWARDS', ICON.star), tabs, el('div.wbody', {}, el('div.days', {}, DAILY.map((r, i) => {
        const done = i < (p.daily.day >= DAILY.length && ready ? 0 : p.daily.day)
        const can = ready && i === at
        return button('day' + (done ? '.done' : can ? '.can' : '.off'), {}, () => this.g.send('act', { do: 'daily' })).appendChild(el('i', { text: `DAY ${i + 1}` })).parentNode.appendChild(el('b', { text: say(r).trim() })).parentNode.appendChild(el('span', { text: done ? '✔' : can ? 'TAKE IT' : '' })).parentNode
      })), next)]
    }
    if (this.tab === 'goals') {
      const same = p.day.d === day
      return [this.head('REWARDS', ICON.star), tabs, el('div.wbody', {}, dailyChallenges(day).map((c, i) => {
        const n = same ? p.day.n[i] : 0
        const d = same && p.day.done[i]
        return el('div.item' + (d ? '.done' : ''), {}, el('div.it', {}, el('b', { text: c.text }), el('div.cbar', {}, el('i', { style: { transform: `scaleX(${Math.min(1, n / c.n)})` } })), el('p', { text: `${Math.min(n, c.n)} / ${c.n}` })), el('b.prize', { text: d ? '✔' : money(c.cash) }))
      }), next)]
    }
    const seg = 360 / WEDGES.length
    const cols = ['#ff4f6b', '#2f8cff', '#8c3fd6', '#ffb52e', '#3fbf6a', '#ff6a1f', '#4ec3ff', '#ffd23d']
    const wheel = (this.wheel = el('div.wheel', { style: { background: `conic-gradient(${WEDGES.map((w, i) => `${cols[i]} ${i * seg}deg ${(i + 1) * seg}deg`).join(',')})` } }, WEDGES.map((w, i) => el('span', { text: w.label, style: { transform: `rotate(${(i + 0.5) * seg}deg) translateY(-104px)` } }))))
    if (this.angle) wheel.style.transform = `rotate(${this.angle}deg)`
    const go = button('bigb' + (spins ? '' : '.off'), { text: spins ? `SPIN  (${spins})` : 'NO SPINS LEFT' }, () => {
      if (this.spinning) return
      this.spinning = true
      this.g.send('act', { do: 'spin' })
    })
    return [this.head('REWARDS', ICON.star), tabs, el('div.wbody.center', {}, el('div.wheelw', {}, wheel, el('b.pin')), go, this.o.videos.ready() && !spins && p.video?.['spin-day'] !== day ? button('bigb.vid', { text: '▶ ONE MORE SPIN' }, () => this.o.videos.spin()) : null, next)]
  }
  spun(w) {
    // The server has decided; the wheel only shows it.
    const i = WEDGES.findIndex((x) => x.id === w.id)
    const seg = 360 / WEDGES.length
    const to = 360 - (i + 0.5) * seg
    const from = this.angle ?? 0
    this.angle = from - (from % 360) + 360 * 5 + to
    if (this.wheel) (this.wheel.style.transition = 'transform 3.2s cubic-bezier(.12,.7,.1,1)'), requestAnimationFrame(() => (this.wheel.style.transform = `rotate(${this.angle}deg)`))
    for (let k = 0; k < 22; k++) setTimeout(() => ui('tick', { gain: 0.5 }), 3200 * (1 - (1 - k / 22) ** 0.4))
    setTimeout(() => {
      this.spinning = false
      ui('goal')
      this.g.hud.toast(`You won ${w.label}!`)
      this.refresh()
    }, 3350)
  }

  // Only the class everybody has. The others come with phase H5; until then nothing is promised for sale.
  classes() {
    return [this.head('CLASSES', ICON.brawler), el('div.wbody', {}, el('div.item', {}, el('span.big', { html: ICON.brawler }), el('div.it', {}, el('b', { text: 'Brawler' }), el('p', { text: 'Good with bare hands. Yours from the start.' })), button('buyb.on', { text: 'IN USE' }, () => {})), el('p.note', { text: 'More classes are on their way.' }))]
  }

  // Back to the hub: asked once, because a fight goes on without us.
  leave() {
    const p = this.p
    const keep = this.g.saved ? 'Your count is saved.' : 'Your count stays while this page is open.'
    return [this.head('BACK TO THE HUB?', ICON.door), el('div.wbody.center', {}, el('p.note', { text: `${left(p)} left to go. ${keep}` })), el('div.wfoot', {}, button('bigb.stay', { text: 'KEEP FIGHTING' }, () => this.close()), button('bigb', { text: 'LEAVE' }, () => this.o.home()))]
  }

  results() {
    const r = this.arg
    const row = (a, b) => el('div.row', {}, el('span', { text: a }), el('b', { text: b }))
    const best = this.p.stats.fastest
    return [el('div.whead.win', {}, el('h2', { text: r.night ? `${LEVELS[r.night].name.toUpperCase()} CLEARED!` : 'RESTAURANT CLEARED!' })), el('div.wbody', {},
      el('div.stars', {}, [1, 2, 3].map((i) => el('i' + (i <= r.stars ? '.on' : ''), { html: ICON.star }))),
      el('p.note', { text: 'Stars: finish · 3 knockouts or fewer against you · 8 goals done' }),
      el('div.rows', {}, row('Time', time(r.time)), row('Fastest', time(best)), row('Best combo', 'x' + r.best), row('Teeth knocked out', r.teeth), row('Favourite weapon', r.fav === 'fists' ? 'Bare hands' : OBJ[r.fav]?.name ?? r.fav), row('Longest throw', r.far.toFixed(1) + ' m'), row('Most in one hit', r.multi), row('Times knocked out', r.outs)),
      el('div.total', {}, el('span', { text: 'Bonus ' + money(r.bonus) }), el('b', { text: 'Earned this run ' + money(r.cash) }))),
      el('div.wfoot', {}, this.o.videos.ready() && !this.doubled ? button('bigb.vid', { text: '▶ DOUBLE THE CASH' }, () => this.o.videos.double()) : null, button('bigb', { text: 'PLAY AGAIN' }, () => this.o.again(r.night)), LEVELS[r.night + 1] && !this.g.others.size && unlocked(this.p, 'restaurant', r.night + 1) ? button('bigb.night', { text: LEVELS[r.night + 1].name.toUpperCase() }, () => this.o.again(r.night + 1)) : null, button('bigb.stay', { text: 'BACK TO THE HUB' }, () => this.o.home()))]
  }
}
