// The hub's menu: Cash, keys and level, four tiles, the goal, one hint line, the bar with PLAY, and the
// arrow at the edge of the screen. Where things go on each device is decided in style.css; nothing is
// ever put in the top left corner, which belongs to Bloxity.
import { Vector3 } from 'three'
import { GIFT_AFTER } from '../shared/balance.js'
import { HUB_BAYS, HUB_STANDS } from '../shared/hubLayout.js'
import { LEVELS } from '../shared/balance.js'
import { levelOf } from '../shared/classes.js'
import { eventNow } from '../shared/offers.js'
import { CLASS_ART, EVENT_ART } from './classart.js'
import { button, el, ICON, money, time } from './dom.js'
import { badges, nextStep } from './nextstep.js'

const v = new Vector3()
const KEYS = [['move', 'Move', 'W A S D'], ['look', 'Look', 'CLICK'], ['use', 'Use', 'E'], ['jump', 'Jump', 'SPACE'], ['sound', 'Sound', 'M']]

export class HubHud {
  // hud: the fight's HUD, whose goal card is shared. actions: { open(id, tab), play(), gift(), keys() }
  constructor(hud, actions) {
    this.hud = hud
    this.act = actions
    this.seen = new Set() // offers already looked at
    this.step = null
    this.cashN = el('b', { text: '$0' })
    this.cash = el('div.chip.c-cash', {}, this.cashN)
    this.keysB = button('chip.c-keys', { title: 'Keys', html: ICON.key }, () => actions.keys?.())
    this.keysB.append((this.keysN = el('b', { text: '0' })), el('i', { text: '+' }))
    this.level = el('div.chip.c-level', {}, (this.levelN = el('b', { text: 'LVL 1' })), el('div.lbar', {}, (this.levelF = el('i'))))
    this.sound = button('chip.c-sound', { title: 'Sound', html: ICON.sound }, () => actions.open('sound'))
    this.showKeys(null)
    this.showLevel(null)
    const tile = (id, name, icon, fn) => {
      const t = button('tile.hub-' + id, { title: name }, fn)
      t.append(el('span.pic', { html: icon }), (t.label = el('span.name', { text: name })), el('em', { text: '!' }))
      return t
    }
    this.tiles = {
      star: tile('star', 'REWARDS', ICON.star, () => actions.open('star')),
      shop: tile('shop', 'SHOP', ICON.shop, () => actions.open('shop')),
      gift: tile('gift', 'FREE GIFT', ICON.gift, () => actions.gift()),
      // While an event runs, it takes the place of the book.
      event: tile('event', 'EVENT', '', () => actions.open('event')),
      book: tile('book', 'BOOK', ICON.book, () => actions.open('book')),
    }
    this.goal = el('div.hgoal')
    this.right = el('div.hright', {}, el('div.chips', {}, this.cash, this.keysB, this.level, this.sound), el('div.tiles', {}, Object.values(this.tiles)), this.goal)
    this.play = button('play', { text: 'PLAY' }, () => actions.play())
    this.classes = button('side.s-classes', { title: 'Classes' }, () => actions.open('classes'))
    this.classes.append((this.classPic = el('span.perch', { html: ICON.brawler })), el('b', { text: 'CLASSES' }))
    this.weapons = button('side.s-weapons', { title: 'Weapons' }, () => actions.open('shop', 'weapons'))
    this.weapons.append(el('span.perch', {}, (this.weaponImg = el('img'))), el('b', { text: 'WEAPONS' }))
    this.weaponImg.alt = ''
    this.bar = el('div.hbar', {}, this.classes, this.play, this.weapons)
    this.hint = button('hint', {}, () => this.step?.open && actions.open(...this.step.open))
    this.hintT = [el('span'), el('b'), el('span')]
    this.hint.append(...this.hintT)
    this.edge = el('div.edge', { html: ICON.arrow })
    this.keys = el('div.hkeys', {}, KEYS.map(([id, t, k]) => el('p.h-hub-' + id, {}, el('span', { text: t }), el('b.key', { text: k }))))
    this.bayTags = HUB_BAYS.map(() => el('div.bayl', {}, el('i'), el('b')))
    // At an open door: how long until it starts, who is there
    this.nowB = button('bigb.go', { text: 'START NOW' }, () => actions.now())
    this.wait = el('div.wait', {}, (this.waitT = el('b')), (this.waitN = el('span')), el('div.wb', {}, this.nowB, button('bigb.stay', { text: 'LEAVE' }, () => actions.quit())))
    this.root = el('div.hubhud', {}, this.right, this.edge, this.hint, this.bar, this.wait, this.keys)
    hud.root.append(this.root)
    hud.world.append(...this.bayTags)
  }
  // In or out of the hub: the goal card moves along.
  show(on) {
    this.on = on
    on ? this.goal.append(this.hud.card) : this.hud.right.prepend(this.hud.card)
    if (!on) for (const e of this.bayTags) e.classList.remove('on')
    if (!on && this.isWaiting) this.root.classList.toggle('waiting', (this.isWaiting = false))
    this.t = 0
  }
  showKeys(n) {
    this.keysB.classList.toggle('hide', n === null)
    if (n !== null) this.keysN.textContent = n
  }
  showLevel(n, have = 0, need = 1) {
    this.level.classList.toggle('hide', n === null)
    if (n === null) return
    this.levelN.textContent = 'LVL ' + n
    this.levelF.style.transform = `scaleX(${Math.min(1, have / need)})`
  }
  setProfile(p) {
    this.p = p
    const c = money(p.cash)
    if (this.cashN.textContent !== c) this.cashN.textContent = c
    const l = levelOf(p.xp)
    this.showLevel(l.level, l.have, l.need)
    this.showKeys(p.keys)
    if (this.cls !== p.cls) this.classPic.innerHTML = CLASS_ART[(this.cls = p.cls)]
    const src = this.hud.act.thumb(p.weapon)
    if (this.weaponImg.src !== src) this.weaponImg.src = src
    this.t = 0
  }
  // The player looked at the shop: the same offer is not made again on this visit.
  looked() {
    if (this.step?.id.startsWith('buy-')) this.seen.add(this.step.id), (this.t = 0)
  }
  used(k) {
    this.keys.querySelector('.h-hub-' + k)?.classList.add('used')
  }

  // Where the arrow leads: a stand's ring, or the nearest door with room
  target(g) {
    const to = this.step?.to
    if (!to || this.isWaiting) return null
    if (to !== 'bays') {
      const r = HUB_STANDS.find((s) => s.id === to)?.ring
      return r ? { x: r[0], z: r[1], r: r[2] } : null
    }
    let best = null
    let d = 1e9
    const p = g.me3
    for (const b of HUB_BAYS) {
      const l = Math.hypot(b.x - p.x, b.z - p.z)
      if (['free', 'open'].includes(g.board.b[b.i]?.st ?? 'free') && l < d) (d = l), (best = b)
    }
    return best && { x: best.x, z: best.z, r: 1.7 }
  }
  rest(g, q) {
    return Math.max(0, q.t - (g.time - (g.boardAt ?? g.time)))
  }
  // The door we wait at, if any
  waiting(g) {
    return g.board.b.find((q) => q.st === 'open' && q.who.includes(g.id)) ?? null
  }
  update(dt, g, camera, put) {
    if (!this.on) return null
    const q = this.waiting(g)
    if (!!q !== !!this.isWaiting) this.root.classList.toggle('waiting', (this.isWaiting = !!q))
    if (q) {
      const t = `STARTING IN ${Math.ceil(this.rest(g, q))}`
      const n = `${q.who.length} of ${q.size} players  ·  ${LEVELS[q.level].name}`
      if (this.waitT.textContent !== t) this.waitT.textContent = t
      if (this.waitN.textContent !== n) this.waitN.textContent = n
      this.nowB.classList.toggle('hide', q.who[0] !== g.id)
    }
    // Players behind each door
    this.bayTags.forEach((e, k) => {
      const b = HUB_BAYS[k]
      if (!put(e, v.set(b.x, 2.1, b.z - 1.6), 1)) return e.classList.remove('on')
      const q = g.board.b[k]
      // Whose fight it is, how hard, how many are there and how long it waits
      const text = q?.st === 'open' ? `${LEVELS[q.level].name}  ${q.who.length}/${q.size}  ${Math.ceil(this.rest(g, q))} s` : ''
      const who = !text ? '' : q.who[0] === g.id ? 'YOUR FIGHT' : `${q.by}'s fight`
      if (e.t !== who + text) (e.t = who + text), (e.firstChild.textContent = who), (e.lastChild.textContent = text), (e.style.visibility = text ? '' : 'hidden')
    })
    if ((this.t = (this.t ?? 0) - dt) <= 0) (this.t = 0.4), this.refresh(g)
    // The arrow at the edge: only while the target is out of view
    const to = this.target(g)
    let side = ''
    if (to) {
      v.set(to.x, 1, to.z).applyMatrix4(camera.matrixWorldInverse)
      const edge = -v.z * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect
      if (v.z > -0.5 || Math.abs(v.x) > edge * 0.94) side = v.x < 0 ? 'l' : 'r'
    }
    if (side !== this.side) (this.side = side), (this.edge.className = 'edge' + (side ? ' on ' + side : ''))
    return to
  }
  refresh(g) {
    const p = this.p
    if (!p) return
    const now = p.now + (performance.now() - (g.profAtMs ?? performance.now()))
    // The gift's timer goes on between two profiles.
    const rest = Math.max(0, GIFT_AFTER - p.gift.t - (g.time - (g.profAt ?? g.time)))
    const b = badges(p, now)
    const ev = eventNow(now)
    if ((ev?.id ?? '') !== this.ev) {
      this.ev = ev?.id ?? ''
      this.tiles.event.classList.toggle('hide', !ev)
      this.tiles.book.classList.toggle('hide', !!ev)
      if (ev) this.tiles.event.firstChild.innerHTML = EVENT_ART[ev.id]
    }
    this.tiles.star.classList.toggle('new', b.star)
    this.tiles.gift.classList.toggle('new', b.gift)
    const gt = b.gift ? 'OPEN IT!' : time(rest)
    if (this.gt !== gt) this.tiles.gift.label.textContent = this.gt = gt
    const s = nextStep(p, now, this.seen)
    const key = s.id + s.text[1]
    if (key === this.key) return
    this.key = key
    this.step = s
    this.hintT.forEach((e, i) => (e.textContent = s.text[i]))
    this.hint.classList.toggle('tap', !!s.open)
    this.play.classList.toggle('call', s.tile === 'play')
    for (const id in this.tiles) this.tiles[id].classList.toggle('call', s.tile === id)
  }
}
