// The windows: shop, object book, rewards (daily, goals, spin), results. They open fast, scroll
// inside themselves and always keep the close button in reach.
import { LEVELS, PRICES } from '../shared/balance.js'
import { bestTime, COSMETICS, DAILY, dailyChallenges, dailyReady, DAY, left, POWERUPS, unlocked, spinsNow, WEAPONS, WEDGES } from '../shared/economy.js'
import { mapReady, MAPS } from '../shared/maps.js'
import { OBJ, SET_MAP, SETS, setItems } from '../shared/objects.js'
import { ownVolume, pick, setOwnVolume, ui } from '../audio/audio.js'
import { button, el, ICON, money, time } from './dom.js'
import { CLASSES, crateOdds, KEY_CASH, KEY_PRICE, levelOf } from '../shared/classes.js'
import { eventNow, PACKS } from '../shared/offers.js'
import { COMBOS, MASTERY, masteryOf, TACTICS, UPGRADES } from '../shared/trapdata.js'
import { CLASS_ART, EVENT_ART } from './classart.js'
import { StartWin } from './startwin.js'
import { MAP_ART } from './mapart.js'
import { NEWS, newsMaps } from './news.js'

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
    const make = { news: this.news, shop: this.shop, book: this.book, star: this.rewards, results: this.results, leave: this.leave, classes: this.classes, crate: this.crate, keys: this.crate, packs: this.packs, event: this.event, start: () => this.starter.view(), settings: this.shop, sound: this.sound }[id]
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
    if (this.open_ && this.open_ !== 'results' && this.open_ !== 'sound') this.open(this.open_)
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

  // After an update, once: the new maps, a tap away
  news() {
    const cards = newsMaps().map((m) => {
      const c = button('map', { title: `Play ${m.name}` }, () => this.o.playMap(m.id))
      c.append(el('span.art', { html: MAP_ART[m.id] }), el('em', { text: 'NEW' }), el('b', {}, m.name, el('small', { text: m.text })))
      return c
    })
    return [this.head(NEWS.title, ICON.star), el('div.wbody', {}, el('div.news', {}, cards), el('ul.newsl', {}, NEWS.lines.map((t) => el('li', { text: t })))), el('div.wfoot', {}, button('bigb', { text: "LET'S GO!" }, () => this.close()))]
  }
  shop() {
    const p = this.p
    const act = (m) => this.g.send('act', m)
    const list = []
    const tabs = this.tabs([['weapons', 'Weapons'], ['powers', 'Power-ups'], ['traps', 'Traps'], ['style', 'Style'], ...(this.o.videos.ready() && this.o.videos.hasItems() ? [['free', 'Free']] : [])])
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
    } else if (this.tab === 'traps') {
      const pic = { cold: 'iceblock', oil: 'oil', pin: 'table', shock: 'cable' }
      for (const [id, u] of Object.entries(UPGRADES)) {
        const own = p.ups.includes(id)
        list.push(el('div.item', {}, el('img', {}), el('div.it', {}, el('b', { text: u.name }), el('p', { text: u.text })), own ? button('buyb.on', { text: 'YOURS' }, () => {}) : this.buy(u.price, false, false, () => act({ do: 'upgrade', id }))))
        list.at(-1).firstChild.src = this.o.thumb(pic[id])
      }
      list.push(el('p.note', { text: 'Upgrades are yours for ever and work in every fight.' }))
    } else if (this.tab === 'style') {
      for (const [kind, name] of [['gloves', 'Gloves'], ['goo', 'Goo colour'], ['koFx', 'Knockout effect'], ['finisher', 'Finisher move'], ['hat', 'Hat']]) {
        list.push(el('h3', { text: name }))
        list.push(el('div.swatches', {}, Object.values(COSMETICS[kind]).filter((c) => !c.ev || p.cos[kind].includes(c.id)).map((c) => {
          const own = p.cos[kind].includes(c.id)
          const on = p.eq[kind] === c.id
          const sw = el('i', { style: { background: c.v === 'rainbow' ? 'conic-gradient(#ff4f8b,#ffd23d,#4ec3ff,#6fe07a,#ff4f8b)' : /^#/.test(c.v) ? c.v : 'linear-gradient(160deg,#3b4664,#252c42)' }, text: /^#|rainbow/.test(c.v) ? '' : { stars: '★', confetti: '🎉', feathers: '🪶', coins: '$', fireworks: '✸', classic: '➜', uppercut: '⬆', spin: '↻', slam: '⬇', partyhat: '🥳', chefhat: '👨‍🍳', pot: '🍲', crown: '👑', santa: '🎅', snow: '❄' }[c.v] ?? '–' })
          return button('sw' + (on ? '.on' : own ? '.own' : '') + (!own && p.cash < c.price ? '.poor' : ''), {}, () => act({ do: 'cosmetic', kind, id: c.id })).appendChild(sw).parentNode.appendChild(el('span', { text: c.name })).parentNode.appendChild(el('b', { text: on ? 'IN USE' : own ? 'USE' : money(c.price) })).parentNode
        })))
      }
    } else list.push(...this.o.videos.list(this))
    return [this.head('SHOP', ICON.shop), tabs, el('div.wbody', {}, list)]
  }

  // Trap combos and practice
  recipes(tabs) {
    const p = this.p
    const all = Object.entries(COMBOS).filter(([, c]) => !c.map || mapReady(c.map))
    const found = all.filter(([id]) => p.recipes[id]).length
    return [this.head(`RECIPES  ${found}/${all.length}`, ICON.book), tabs, el('div.wbody', {},
      el('p.note', { text: 'Mix two traps and see what happens. Every new combo pays Cash.' }),
      all.map(([id, c]) => el('div.item' + (p.recipes[id] ? '' : '.secret'), {}, el('div.it', {}, el('b', { text: p.recipes[id] ? c.name : '???' }), el('p', { text: c.hint + '.' })), el('b.prize', { text: p.recipes[id] ? 'x' + p.recipes[id] : '' }))),
      el('h3', { text: 'Your practice' }),
      Object.entries(TACTICS).map(([id, name]) => {
        const n = p.mast[id] ?? 0
        const lv = masteryOf(n)
        const next = MASTERY[lv]
        const from = MASTERY[lv - 1] ?? 0
        const bar = el('i')
        bar.style.transform = `scaleX(${next ? (n - from) / (next - from) : 1})`
        return el('div.item', {}, el('div.it', {}, el('b', { text: `${name}  level ${lv}` }), el('p', { text: next ? `${n}/${next} for the next level: 8% stronger` : 'Mastered: 32% stronger' }), el('div.mast', {}, bar)))
      }))]
  }
  book() {
    const p = this.p
    const tabs = this.tabs([['objects', 'Objects'], ['recipes', 'Traps']])
    if (this.tab === 'recipes') return this.recipes(tabs)
    const sets = Object.entries(SETS).filter(([s]) => !SET_MAP[s] || mapReady(SET_MAP[s]))
    const all = sets.flatMap(([s]) => setItems(s))
    const found = all.filter((k) => p.book[k]).length
    const body = sets.map(([s, name]) => {
      const items = setItems(s)
      const n = items.filter((k) => p.book[k]).length
      return el('section', {}, el('h3', {}, name, el('span', { text: `  ${n}/${items.length}${p.sets.includes(s) ? '  ✔ complete' : ''}` })), el('div.grid', {}, items.map((k) => {
        const c = el('div.cell' + (p.book[k] ? '.got' : ''), {}, el('img', {}), el('span', { text: OBJ[k].name }), el('b', { text: p.book[k] ? `x${p.book[k]}` : '' }))
        c.firstChild.loading = 'lazy'
        c.firstChild.src = this.o.thumb(k)
        return c
      })))
    })
    return [this.head(`OBJECT BOOK  ${found}/${all.length}`, ICON.book), tabs, el('p.note', { text: 'Knock somebody out with an object to fill its place. New ones pay Cash, full pages pay more.' }), el('div.wbody', {}, body)]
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

  classes() {
    const p = this.p
    const l = levelOf(p.xp)
    const list = Object.entries(CLASSES).sort((a, b) => (b[0] === p.cls) - (a[0] === p.cls) || (b[0] === this.tab) - (a[0] === this.tab))
    return [
      this.head('CLASSES', CLASS_ART[p.cls]),
      el('div.wbody', {}, el('p.note', { text: `Level ${l.level}  ·  ${l.have} / ${l.need} XP  ·  every second level gives a key` }), list.map(([id, c]) => {
        const own = p.classes.includes(id)
        return el('div.item', {}, el('span.big', { html: CLASS_ART[id] }), el('div.it', {}, el('b', { text: c.name }), el('p', { text: c.text + (c.odds && !own ? ' Also in the crate.' : '') })), this.buy(c.price, own, p.cls === id, () => p.cls !== id && this.g.send('act', { do: 'class', id })))
      })),
    ]
  }
  // The class crate: chances always visible, never a class twice.
  crate() {
    const p = this.p
    const odds = crateOdds(p.classes)
    const act = (m) => this.g.send('act', m)
    if (this.prize) {
      // The server has decided already; this only shows it, and a tap skips the wait.
      const { cls, open } = this.prize
      const box = el('div.prize' + (open ? '.open' : ''), {}, el('span.pbox', { html: open ? CLASS_ART[cls] : '<b>?</b>' }), el('h2', { text: open ? CLASSES[cls].name + '!' : 'OPENING...' }), el('p.note', { text: open ? CLASSES[cls].text : 'Tap to skip' }))
      if (!open) box.addEventListener('click', () => this.reveal())
      return [this.head('CLASS CRATE', ICON.key), el('div.wbody.center', {}, box), el('div.wfoot', {}, open ? [button('bigb', { text: 'WEAR IT' }, () => (act({ do: 'class', id: cls }), (this.prize = null), this.close())), button('bigb.stay', { text: 'OK' }, () => ((this.prize = null), this.refresh()))] : null)]
    }
    const foot = odds.length
      ? [button('bigb' + (p.keys ? '' : '.off'), { text: p.keys ? `OPEN  (${p.keys} KEY${p.keys > 1 ? 'S' : ''})` : 'NO KEYS' }, () => !this.opening && ((this.opening = true), setTimeout(() => (this.opening = false), 1500), act({ do: 'crate' }))), button('bigb.stay' + (p.cash < KEY_PRICE ? '.off' : ''), { text: 'KEY  ' + money(KEY_PRICE) }, () => act({ do: 'key' }))]
      : [button('bigb' + (p.keys ? '' : '.off'), { text: p.keys ? `KEY FOR ${money(KEY_CASH)}` : 'NO KEYS' }, () => act({ do: 'keycash' }))]
    return [
      this.head('CLASS CRATE', ICON.key),
      el('div.wbody', {}, el('p.note', { text: odds.length ? 'One key opens the crate. You never get a class twice. A key comes with every second level.' : 'You have every class of the crate. Keys that are left can be changed into Cash.' }), odds.map(([id, o]) => el('div.item', {}, el('span.big', { html: CLASS_ART[id] }), el('div.it', {}, el('b', { text: CLASSES[id].name }), el('p', { text: CLASSES[id].text })), el('b.odds', { text: (Math.round(o * 10) / 10) + '%' })))),
      el('div.wfoot', {}, foot),
    ]
  }
  won(cls) {
    this.prize = { cls, open: false }
    this.opening = false
    if (this.open_ !== 'crate' && this.open_ !== 'keys') this.open('crate')
    else this.refresh()
    for (let i = 0; i < 7; i++) setTimeout(() => this.prize && !this.prize.open && ui('tick', { gain: 0.5 }), i * 230)
    setTimeout(() => this.reveal(), 1700)
  }
  reveal() {
    if (!this.prize || this.prize.open) return
    this.prize.open = true
    ui('goal')
    this.refresh()
  }
  packs() {
    const p = this.p
    const pic = { starter: el('img', {}), pro: el('span.big', { html: ICON.key }) }
    pic.starter.src = this.o.thumb('hammer')
    const list = Object.entries(PACKS).filter(([id, k]) => !(id === 'starter' && k.weapon && p.own.includes(k.weapon) && !p.packs.includes(id)))
    return [this.head('PACKS', ICON.gift), el('div.wbody', {}, list.map(([id, k]) => {
      const own = p.packs.includes(id)
      return el('div.item' + (own ? '.done' : ''), {}, pic[id], el('div.it', {}, el('b', { text: k.name }), el('p', { text: k.text })), own ? button('buyb.on', { text: 'YOURS' }, () => {}) : this.buy(k.price, false, false, () => this.g.send('act', { do: 'pack', id })))
    }), el('p.note', { text: 'Every pack can be bought once, with Cash.' }))]
  }
  event() {
    const p = this.p
    const e = eventNow(p.now + (performance.now() - (this.g.profAtMs ?? performance.now())))
    if (!e) return [this.head('EVENT', ICON.gift), el('div.wbody', {}, el('p.note', { text: 'No event is running right now.' }))]
    const own = e.items.every(([k, id]) => p.cos[k].includes(id))
    const end = new Date(e.end - 1).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
    const KIND = { hat: 'Hat', gloves: 'Gloves', goo: 'Goo colour', koFx: 'Knockout effect' }
    return [this.head(e.name.toUpperCase(), EVENT_ART[e.id]), el('div.wbody', {}, e.items.map(([k, id]) => el('div.item', {}, el('span.big.dot', { style: { background: /^#/.test(COSMETICS[k][id].v) ? COSMETICS[k][id].v : '#3b4664' }, text: { hat: '🎅', koFx: '❄' }[k] ?? '' }), el('div.it', {}, el('b', { text: COSMETICS[k][id].name }), el('p', { text: KIND[k] })))), el('p.note', { text: `On sale until ${end}. What you buy is yours for ever.` })), el('div.wfoot', {}, own ? button('bigb.off', { text: 'YOURS' }, () => {}) : button('bigb' + (p.cash < e.price ? '.off' : ''), { text: 'BUY  ' + money(e.price) }, () => this.g.send('act', { do: 'event', id: e.id })))]
  }

  // Two sliders, heard at once. Never rebuilt while open (refresh), or a drag would break off.
  sound() {
    const head = this.head('SOUND', ICON.sound)
    head.querySelector('.wcash').remove()
    const row = (kind, name) => {
      const range = el('input', { title: name + ' volume' })
      Object.assign(range, { type: 'range', min: 0, max: 100, step: 5 })
      const n = el('b.vn')
      let before = ownVolume(kind) || 0.6 // what the speaker button brings back
      const show = () => {
        const k = Math.round(ownVolume(kind) * 100)
        range.value = k
        range.style.setProperty('--k', k + '%')
        n.textContent = k + '%'
        mute.innerHTML = k ? ICON.sound : ICON.silent
        mute.setAttribute('aria-label', (k ? 'Mute ' : 'Unmute ') + name.toLowerCase())
      }
      const set = (k) => (setOwnVolume(kind, k), show())
      const mute = button('vmute', {}, () => {
        const k = ownVolume(kind)
        if (k) before = k
        set(k ? 0 : before)
      })
      range.addEventListener('input', () => set(range.value / 100))
      // An example of how loud a hit is now
      if (kind === 'sfx') range.addEventListener('change', () => pick('punch', 4, { gain: 0.8 }))
      show()
      return el('div.item.vol', {}, mute, el('div.it', {}, el('div.vt', {}, el('b', { text: name }), n), range))
    }
    return [head, el('div.wbody', {}, row('music', 'Music'), row('sfx', 'Sound effects'))]
  }

  // Back to the hub: asked once, because a fight goes on without us.
  leave() {
    const p = this.p
    const end = this.g.others.size ? 'Your team fights on without you.' : 'This fight ends.'
    const keep = this.g.saved ? 'Your Cash, items and level are saved.' : 'Your Cash, items and level stay while this page is open.'
    return [this.head('BACK TO THE HUB?', ICON.door), el('div.wbody.center', {}, el('p.note', { text: `${left(p)} left to go. ${end} Your next START begins at 100 again. ${keep}` })), el('div.wfoot', {}, button('bigb.stay', { text: 'KEEP FIGHTING' }, () => this.close()), button('bigb', { text: 'LEAVE' }, () => this.o.home()))]
  }

  results() {
    const r = this.arg
    const row = (a, b) => el('div.row', {}, el('span', { text: a }), el('b', { text: b }))
    const map = this.g.map
    const best = bestTime(this.p, map.id)
    return [el('div.whead.win', {}, el('h2', { text: r.night ? `${LEVELS[r.night].name.toUpperCase()} CLEARED!` : `${MAPS.find((m) => m.id === map.id).name.replace('THE ', '')} CLEARED!` })), el('div.wbody', {},
      el('div.stars', {}, [1, 2, 3].map((i) => el('i' + (i <= r.stars ? '.on' : ''), { html: ICON.star }))),
      el('p.note', { text: r.late ? `You joined late: ${r.need} knockouts are needed for the bonus and the next difficulty. You keep the Cash you earned.` : 'Stars: finish · 3 knockouts or fewer against you · 8 goals done' }),
      el('div.rows', {}, row('Time', time(r.time)), row('Fastest', time(best)), row('Best combo', 'x' + r.best), row('Teeth knocked out', r.teeth), row('Favourite weapon', r.fav === 'fists' ? 'Bare hands' : OBJ[r.fav]?.name ?? r.fav), row('Longest throw', r.far.toFixed(1) + ' m'), row('Most in one hit', r.multi), row('Times knocked out', r.outs)),
      el('div.total', {}, el('span', { text: 'Bonus ' + money(r.bonus) }), el('b', { text: 'Earned this run ' + money(r.cash) }))),
      el('div.wfoot', {}, this.o.videos.ready() && !this.doubled ? button('bigb.vid', { text: '▶ DOUBLE THE CASH' }, () => this.o.videos.double()) : null, button('bigb', { text: 'PLAY AGAIN' }, () => this.o.again(r.night)), LEVELS[r.night + 1] && !this.g.others.size && unlocked(this.p, map.id, r.night + 1) ? button('bigb.night', { text: LEVELS[r.night + 1].name.toUpperCase() }, () => this.o.again(r.night + 1)) : null, button('bigb.stay', { text: 'BACK TO THE HUB' }, () => this.o.home()))]
  }
}
