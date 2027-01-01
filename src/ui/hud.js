// Everything drawn over the game: the count, boss bar, goal card, power-ups, health, weapon slot,
// prompts, pop-ups beside (never on) the crosshair, speech bubbles, warnings. Positions of moving
// labels are set once per frame from pools; no elements are created while fighting.
import { Vector3 } from 'three'
import { KNUCKLES_KOS, PLAYER, PRICES } from '../shared/balance.js'
import { maxHp } from '../shared/classes.js'
import { challenge, dailyReady, left, spinsNow, WEAPONS } from '../shared/economy.js'
import { GIFT_AFTER } from '../shared/balance.js'
import { OBJ } from '../shared/objects.js'
import { COARSE_POINTER } from '../config.js'
import { action, inputState, isLocked } from '../input.js'
import { button, el, ICON, money, time } from './dom.js'
import { HubHud } from './hubhud.js'

const v = new Vector3()
const key = (k) => el('b.key', { text: k })
const HINTS = [['punch', 'Punch', 'CLICK'], ['hard', 'Hard hit', 'HOLD CLICK'], ['block', 'Block', 'RIGHT CLICK'], ['grab', 'Grab', 'E'], ['throw', 'Throw', 'F'], ['jump', 'Jump', 'SPACE'], ['mouse', 'Mouse', 'HOLD TAB'], ['sound', 'Sound', 'M']]

export class Hud {
  constructor(actions) {
    this.act = actions
    const root = (this.root = el('div', { id: 'hud' }))
    this.countEl = el('div.count', {}, (this.countN = el('span', { text: '100/100' })), el('i', { text: ' LEFT' }))
    this.bossEl = el('div.bossbar', {}, (this.bossName = el('b')), el('div.bar', {}, (this.bossFill = el('i'))))
    this.lessonEl = el('div.lesson')
    this.top = el('div.top', {}, this.countEl, this.bossEl, this.lessonEl)
    this.card = button('card', { title: 'Goal' }, () => actions.claim())
    this.cardImg = el('img', {})
    this.cardImg.alt = ''
    this.card.append(this.cardImg, el('div.cbody', {}, (this.cardT = el('b.ct')), el('span.cn', {}, (this.cardN = el('em')), (this.cardU = el('small'))), el('div.cbar', {}, (this.cardF = el('i')))), (this.cardBtn = el('span.cget', {}, el('b.key', { text: 'C' }), (this.cardP = el('span')))))
    this.tools = el('div.tools', {}, ...[['shop', 'Shop'], ['book', 'Object book'], ['star', 'Rewards'], ['sound', 'Sound']].map(([i, t]) => button('tool.t-' + i, { html: ICON[i], title: t }, () => actions.open(i))))
    this.cashEl = el('div.cash', {}, (this.cashN = el('b', { text: '$0' })), (this.cashUp = el('i')))
    this.leaveB = button('tool.leave', { html: ICON.door, title: 'Back to the hub' }, () => actions.leave())
    this.tools.append(this.leaveB)
    this.right = el('div.right', {}, this.card, el('div.rrow', {}, this.cashEl, this.tools))
    const pw = (id, name, k) => {
      const b = button('pw.pw-' + id, { html: ICON[id === 'nuke' ? 'nuke' : 'hole'], title: name }, () => action(id, true))
      const n = el('em')
      b.append(key(k), n, el('span', { text: name }))
      return Object.assign(b, { n })
    }
    this.nuke = pw('nuke', 'NUKE', 'Z')
    this.hole = pw('blackhole', 'BLACK HOLE', 'X')
    this.gift = button('gift', { html: ICON.gift, title: 'Free gift' }, () => actions.gift())
    this.giftT = el('span')
    this.gift.append(this.giftT)
    this.leftCol = el('div.left', {}, this.nuke, this.hole, this.gift)
    this.powerEl = button('power', { html: ICON.fist, title: 'Power slam' }, () => action('power', true))
    this.powerEl.prepend((this.powerF = el('i')))
    this.powerEl.append(key('Q'))
    this.hpEl = el('div.hp', {}, (this.hpLag = el('u')), (this.hpF = el('i')))
    this.vitals = el('div.vitals', {}, this.powerEl, this.hpEl)
    this.slotEl = button('slot', { title: 'Own weapon' }, () => (this.recharging ? actions.recharge() : action('own', true)))
    this.slotImg = el('img')
    this.slotImg.alt = ''
    this.slotEl.append((this.slotSkip = el('span.skip')), el('b.sk', { text: '1' }), this.slotImg, (this.slotT = el('em')), el('div.dur', {}, (this.slotD = el('i'))))
    this.heldEl = el('div.held')
    this.hints = el('div.hints', {}, HINTS.map(([id, t, k]) => el('p.h-' + id, {}, el('span', { text: t }), key(k))))
    this.cross = el('div.cross')
    this.promptEl = el('div.prompt', {}, el('b', { text: COARSE_POINTER ? '' : 'E' }), (this.promptT = el('span')))
    this.pops = el('div.pops')
    this.popPool = Array.from({ length: 5 }, () => el('div.pop'))
    this.pops.append(...this.popPool)
    this.comboEl = el('div.combo', {}, (this.comboN = el('b')), el('i', { text: 'COMBO' }))
    this.strip = el('div.strip', {}, el('span', { html: 'Power is full! Tap <b>POWER</b>' }), key('Q'))
    this.bannerEl = el('div.banner')
    this.toastEl = el('div.toast')
    this.hurtEl = el('div.hurtv')
    this.arc = el('div.arc')
    this.warnPool = Array.from({ length: 3 }, () => el('div.warn'))
    this.splatEl = el('div.splat')
    this.bubbles = Array.from({ length: 5 }, () => ({ e: el('div.bubble'), t: 0 }))
    this.tags = Array.from({ length: 16 }, () => ({ e: el('div.tag', {}, el('b'), el('i')), id: '' }))
    this.chats = new Map()
    this.stand = el('div.standl', {}, (this.standN = el('b')), (this.standP = el('span')), el('i', { text: 'PERMANENT' }), (this.standB = button('buy', { text: '' }, () => actions.buyStand(this.standW))))
    this.mark = el('div.mark', {}, el('i'), (this.markT = el('b')))
    this.cine = el('div.cine', {}, el('i'), el('i'), el('span', { text: 'Tap to skip' }))
    this.outEl = el('div.outs')
    this.offline = el('div.offline', { text: 'Playing offline: progress will not be saved' })
    this.world = el('div.worldl', {}, this.bubbles.map((b) => b.e), this.tags.map((t) => t.e), this.stand, this.mark)
    root.append(this.hurtEl, this.splatEl, this.world, this.arc, ...this.warnPool, this.cross, this.promptEl, this.pops, this.comboEl, this.top, this.right, this.leftCol, this.vitals, el('div.mid', {}, this.heldEl, this.slotEl), this.hints, this.strip, this.bannerEl, this.toastEl, this.offline, this.cine, this.outEl)
    document.body.append(root)
    this.hub = new HubHud(this, actions)
    this.warns = []
    this.popI = 0
    this.hpNow = this.hpShown = PLAYER.hp
    try {
      for (const h of JSON.parse(localStorage.getItem('f100-hints') || '[]')) this.hintUsed(h, true)
    } catch {
      // No storage.
    }
  }

  // Another place: no bubble, warning or knockout screen of the old one stays.
  clear() {
    this.outEnd()
    this.cinema(false)
    this.warns = []
    this.markAt = null
    for (const b of this.bubbles) (b.t = 0), (b.d = null), off(b.e)
    for (const t of this.tags) off(t.e), (t.n = '')
    this.chats.clear()
    this.combo(0)
    this.prompt(null)
    for (const e of [this.bannerEl, this.splatEl, this.hurtEl, this.arc]) e.classList.remove('go', 'hit')
  }

  // --- Count, boss, Cash, goal card ----------------------------------------------------------------------------
  count(n, quiet) {
    if (n === this.n) return
    this.n = n
    this.countN.textContent = `${n}/100`
    if (!quiet) bump(this.countEl)
  }
  boss(d, show) {
    const on = !!(show && d && !d.dead)
    if (on !== this.bossOn) this.bossEl.classList.toggle('on', (this.bossOn = on))
    if (!on) return
    if (this.bossName.textContent !== d.name) this.bossName.textContent = d.name
    this.bossFill.style.transform = `scaleX(${Math.max(0, d.hp / d.hpMax)})`
    if (d.segs !== this.bossSegs) this.bossFill.parentNode.style.setProperty('--segs', (this.bossSegs = d.segs))
  }
  cash(add, total) {
    this.cashN.textContent = money(total)
    if (!add) return
    this.cashUp.textContent = '+' + money(add)
    restart(this.cashUp, 'go')
  }
  setProfile(p, g) {
    this.p = p
    this.g = g
    this.cashN.textContent = money(p.cash)
    const lack = !p.knuckles
    const c = challenge(p)
    const n = lack ? p.stats.kos : p.chal.n
    const need = lack ? KNUCKLES_KOS : c.n
    this.cardT.textContent = lack ? 'BRASS KNUCKLES' : c.text.toUpperCase()
    this.card.classList.toggle('chal', !lack)
    this.cardN.textContent = `${Math.min(n, need)}/${need}`
    this.cardU.textContent = lack ? 'KNOCKOUTS' : '+' + money(c.cash)
    this.cardF.style.transform = `scaleX(${Math.min(1, n / need)})`
    this.cardP.textContent = lack ? `GET NOW ${money(PRICES.knuckles)}` : `NEW GOAL ${money(PRICES.swap)}`
    this.cardBtn.classList.toggle('poor', p.cash < (lack ? PRICES.knuckles : PRICES.swap))
    const img = lack ? this.act.thumb('knuckles') : this.act.thumb({ kitchen: 'pan', dining: 'soda', party: 'cake', stage: 'guitar', freezer: 'ham', store: 'crate', toilets: 'plunger', office: 'trophy', class: 'pencil', sports: 'dodgeball', lab: 'flaskgreen', canteen: 'jelly', desk: 'stapler', tech: 'robot', hotel: 'suitcase', penthouse: 'goldbar' }[c.ev.split(':')[1]] ?? { throwKo: 'plate', head: 'pan', teeth: 'mallet', multi: 'table', perfect: 'tray', fistKo: 'knuckles', limb: 'arm', slam: 'hammer', kind: 'chair', ko: 'knuckles' }[c.ev] ?? 'chair')
    if (this.cardImg.src !== img) this.cardImg.src = img
    for (const [b, k] of [[this.nuke, 'nuke'], [this.hole, 'blackhole']]) {
      b.n.textContent = p.powers[k] ? 'x' + p.powers[k] : money(PRICES[k])
      b.classList.toggle('have', p.powers[k] > 0)
      b.classList.toggle('poor', !p.powers[k] && p.cash < PRICES[k])
    }
    this.leftCol.classList.toggle('on', p.stats.kos > 0)
    this.tools.querySelector('.t-star').classList.toggle('new', dailyReady(p, p.now) || spinsNow(p, p.now) > 0)
    this.slot(g)
    this.hub.setProfile(p)
  }
  slot(g) {
    if (!g.profile) return
    const w = g.profile.weapon
    const src = this.act.thumb(w)
    if (this.slotImg.src !== src) this.slotImg.src = src
    this.slotEl.classList.toggle('held', g.me.hold === -1)
    const h = g.combat.held
    const full = { water: 'Water', hot: 'Hot Water', oil: 'Hot Oil' }[g.traps.fillOf()]
    this.heldEl.textContent = h && g.me.hold !== -1 ? OBJ[h].name + (full ? ': ' + full : '') : ''
    this.heldEl.style.setProperty('--d', g.me.dur ?? 1)
    this.heldEl.classList.toggle('on', !!h && g.me.hold !== -1)
    this.root.classList.toggle('holding', !!h)
    void WEAPONS
  }
  goal(g) {
    this.banner(`${g.kind === 'day' ? 'DAILY GOAL' : 'GOAL'} DONE!  +${money(g.cash)}`, 'win')
    bump(this.card)
  }

  // One line of the first lesson: [before, highlighted, after], or null
  lesson(t) {
    const s = t ? t.join('|') : ''
    if (s === this.lessonS) return
    this.lessonS = s
    this.lessonEl.classList.toggle('on', !!t)
    if (t) this.lessonEl.replaceChildren(t[0], el('b', { text: t[1] }), t[2] ?? '')
  }
  // Said until it was done once
  hint(g, id) {
    if (this.used?.has(id)) return
    this.toast(COARSE_POINTER || inputState.device === 'touch' ? 'Tap HIT to splash it, or THROW the whole pot!' : 'Click to splash it, or press F to throw the whole pot!')
  }
  hintDone(id) {
    if (!this.used?.has(id)) this.hintUsed(id)
  }

  // --- Health and power --------------------------------------------------------------------------------------------
  health(hp, instant, heal) {
    this.hpNow = hp
    if (instant) this.hpShown = hp
    this.hpF.style.transform = `scaleX(${Math.min(1, hp / maxHp(this.p))})`
    this.hpEl.classList.toggle('low', hp < 60)
    if (heal) restart(this.hpEl, 'heal')
    this.hurtEl.style.setProperty('--low', hp <= 0 ? 1 : Math.max(0, 1 - hp / 75).toFixed(2))
  }
  power(p) {
    this.powerF.style.transform = `scaleY(${p / 100})`
    const full = p >= 100
    if (full === this.full) return
    this.full = full
    this.powerEl.classList.toggle('full', full)
    this.strip.classList.toggle('on', full && !this.used?.has('power2'))
    if (!full && this.sawFull) this.hintUsed('power2')
    this.sawFull = full
  }
  hurt(rel, dmg) {
    restart(this.hurtEl, 'hit')
    this.arc.style.transform = `rotate(${(-rel * 180) / Math.PI}deg)`
    restart(this.arc, 'go')
    void dmg
  }
  // Somebody winds up. Shown as a mark at the edge when he is not in view.
  warn(d, t) {
    this.warns = this.warns.filter((w) => w.d !== d).slice(-2).concat({ d, t, len: t })
  }
  splat(color, t) {
    this.splatEl.style.setProperty('--c', color)
    this.splatEl.style.setProperty('--t', t + 's')
    restart(this.splatEl, 'go')
  }

  // --- Words ----------------------------------------------------------------------------------------------------------
  pop(text, color = 'white', cash = 0) {
    const e = this.popPool[this.popI++ % 5]
    e.textContent = cash ? `${text} +${money(cash)}` : text
    e.dataset.c = color
    e.style.setProperty('--y', (this.popI % 3) * 34 + 'px')
    restart(e, 'go')
  }
  combo(n) {
    const on = n > 2
    this.comboEl.classList.toggle('on', on)
    if (on) (this.comboN.textContent = 'x' + n), restart(this.comboN, 'go')
  }
  banner(text, kind = '') {
    this.bannerEl.textContent = text
    this.bannerEl.dataset.k = kind
    restart(this.bannerEl, 'go')
  }
  toast(text) {
    this.toastEl.textContent = text
    restart(this.toastEl, 'go')
  }
  no(n) {
    if (n.why === 'doors') return this.toast(`Shut all doors of the room first: ${n.n} to go.`)
    if (n.why === 'detention') return this.toast(`DETENTION! The doors open in ${Math.ceil(n.t)} s`)
    if (n.why === 'lift') return this.toast('The lift comes when this floor is done: all its ragdolls and both bosses.')
    if (n.why === 'machine') return this.toast(`Not ready yet: ${Math.ceil(n.t)} s`)
    if (n.why === 'full' && n.do !== 'power') return this.toast('No place left in this fight.'), this.act.no?.(n)
    this.toast({ cash: 'Not enough Cash yet. Every knockout pays!', cooldown: `Still cooling down: ${Math.ceil(n.t ?? 0)} s`, later: 'Not ready yet. Come back later.', setup: 'Somebody is setting up here. Try another door.', bays: 'All doors are busy. You can still start alone.', far: 'Walk to the door to join.', locked: 'You have not unlocked this level yet.', gone: 'This fight is over.', unknown: 'That cannot be started.', hub: 'You can change your class in the hub.', key: 'You need a key. Every second level gives one.', owned: 'You have this already.', over: 'This event is over.', event: 'This comes with the bundle of the event.', out: 'Get back up first.', full: 'Your pockets are full.', vessel: 'You need a pot or a bucket in your hand.', empty: 'Fill it with water at the sink first.', filled: 'It is full already. Splash somebody!', ragdoll: 'Carry a fallen ragdoll here first.', fryer: 'Bring a pot, a bucket or a ragdoll!', broken: 'It is broken. Give it some time.', taken: 'The Manager is hiding in there.' }[n.why] ?? 'That does not work right now.')
    this.act.no?.(n)
  }
  acted(a) {
    this.act.acted?.(a)
  }
  setEvents(list) {
    if (list.length && list[0].id !== this.evId) (this.evId = list[0].id), this.toast(`${list[0].emoji ?? ''} ${list[0].name ?? 'Event'} is on!`)
  }
  hintUsed(k, quiet) {
    this.used ??= new Set()
    this.used.add(k)
    this.hints.querySelector('.h-' + k)?.classList.add('used')
    if (!quiet) try {
      localStorage.setItem('f100-hints', JSON.stringify([...this.used]))
    } catch {
      // No storage.
    }
  }
  say(d, text) {
    const b = this.bubbles.find((x) => x.d === d) ?? this.bubbles.reduce((a, x) => (x.t < a.t ? x : a))
    Object.assign(b, { d, t: 1.7 + text.length * 0.045, up: 0 })
    b.e.textContent = text
    b.e.classList.toggle('boss', !!d.boss)
  }
  // Chat bubbles of real players over their heads
  chat(id, text, seconds) {
    this.chats.set(id, { text, t: seconds })
  }
  drop(id) {
    this.chats.delete(id)
  }
  marker(b) {
    this.markAt = b
    this.markT.textContent = b.name
  }
  prompt(p) {
    const s = p?.stand
    if (s?.id !== this.standW) {
      this.standW = s?.id
      this.stand.classList.toggle('on', !!s)
      if (s) {
        const own = this.p?.own.includes(s.id)
        this.standN.textContent = WEAPONS[s.id].name
        this.standP.textContent = own ? 'YOURS' : money(WEAPONS[s.id].price)
        this.standB.textContent = own ? 'USE IT  (E)' : 'BUY  (E)'
        this.standS = s
      }
    }
    const text = p?.text ?? ''
    if (text !== this.promptS) this.root.classList.toggle('inring', !!p?.ring)
    if (text !== this.promptS) (this.promptS = text), (this.promptT.textContent = text), this.promptEl.classList.toggle('on', !!text), this.root.classList.toggle('cangrab', !!text)
    this.aimT = p?.thing ?? null
  }
  cinema(on) {
    this.cine.classList.toggle('on', on)
    this.root.classList.toggle('film', on)
  }
  out(o, back) {
    this.root.classList.add('down')
    this.outEl.replaceChildren(el('h1', { text: 'KNOCKED OUT!' }), el('p', { text: `Flattened by ${o.by}` }), el('p.keep', { text: `${this.n}/100 left. Your count is safe.` }), (this.backB = button('bigb.off', { text: 'GET UP' }, back)), (this.reviveB = el('div.rev')))
    this.root.classList.remove('watch')
    this.outEl.classList.add('on')
    this.outWait = o.wait
    const step = () => {
      const s = Math.ceil(this.outWait)
      this.backB.classList.toggle('off', s > 0)
      this.backB.textContent = s > 0 ? `GET UP IN ${s}` : 'BACK TO THE ENTRANCE'
      if (s <= 0) clearInterval(this.outI)
      this.outWait--
    }
    step()
    this.outI = setInterval(step, 1000)
  }
  outEnd() {
    clearInterval(this.outI)
    this.root.classList.remove('down')
    this.outEl.classList.remove('on')
  }

  // --- Every frame: labels that follow the world -------------------------------------------------------------------------
  update(dt, g, camera, W, H) {
    if (Math.abs(this.hpShown - this.hpNow) > 0.2) (this.hpShown += (this.hpNow - this.hpShown) * Math.min(1, dt * 4)), (this.hpLag.style.transform = `scaleX(${Math.min(1, this.hpShown / maxHp(this.p))})`)
    const put = (e, p, scale = 1) => {
      v.copy(p).project(camera)
      if (v.z > 1 || v.z < -1) return void off(e)
      e.classList.add('on')
      e.style.transform = `translate(-50%,-100%) translate(${((v.x + 1) / 2) * W}px,${((1 - v.y) / 2) * H}px) scale(${scale})`
      return v
    }
    for (const b of this.bubbles) {
      if (b.t <= 0) continue
      b.t -= dt
      const d = b.d
      const far = d.show === false || !g.dolls.has(d.id) ? 99 : d.headPos(v).distanceTo(camera.position)
      if (b.t <= 0 || far > 15) {
        off(b.e)
        b.t = Math.min(b.t, 0)
        continue
      }
      const p = d.headPos(v)
      p.y += 0.34 * d.scale
      // Kept out of the middle: near faces are high enough on their own, far ones move up.
      const s = put(b.e, p, Math.max(0.62, 1.05 - far * 0.045))
      if (s && Math.abs(s.x) < 0.22 && Math.abs(s.y) < 0.2) b.e.style.transform += ' translateY(-70px)'
    }
    let i = 0
    for (const [id, o] of g.others) {
      const t = this.tags[i++]
      if (!t) break
      const a = o.avatar
      v.copy(a.frame.p[1] ?? a.pos)
      const far = v.distanceTo(camera.position)
      // Names of the eight nearest at most
      if (!a.show || far > 26 || o.rank >= 8) {
        off(t.e)
        continue
      }
      const c = this.chats.get(id)
      if (c && (c.t -= dt) <= 0) this.chats.delete(id)
      const name = o.info.name + (o.away ? ' (away)' : '')
      if (t.n !== name) t.e.firstChild.textContent = t.n = name
      const text = c?.text ?? ''
      if (t.c !== text) (t.e.lastChild.textContent = t.c = text), t.e.lastChild.classList.toggle('on', !!text)
      v.y += a.out ? 0.5 : 0.75
      put(t.e, v, Math.max(0.6, 1.1 - far * 0.035))
    }
    for (; i < this.tags.length; i++) if (this.tags[i].n) off(this.tags[i].e), (this.tags[i].n = '')
    // The hub's menu; returns where the arrows should lead
    this.guideTo = this.hub.update(dt, g, camera, put)
    if (this.standW) put(this.stand, v.set(this.standS.x, 2.55, this.standS.z))
    g.fx.outline(this.aimT)
    // Boss: a marker until the fight begins
    const B = g.boss
    const show = B && !B.dead
    this.boss(B, show && g.bossOn)
    const mk = show && !g.bossOn
    if (mk !== this.markOn) this.mark.classList.toggle('on', (this.markOn = mk))
    if (mk) {
      B.headPos(v).y += 0.6
      const far = Math.round(v.distanceTo(camera.position))
      v.project(camera)
      let x = v.x
      let y = v.y
      if (v.z > 1) (x = -x || 0.01), (y = -0.6)
      const k = Math.max(1, Math.abs(x) / 0.86, Math.abs(y) / 0.62)
      this.mark.style.transform = `translate(-50%,-100%) translate(${((x / k + 1) / 2) * W}px,${((1 - y / k) / 2) * H}px)`
      this.markT.textContent = `${B.name}  ${far} m`
    }
    // Attack warnings from outside the view
    this.warns = this.warns.filter((w) => (w.t -= dt) > 0 && g.dolls.has(w.d.id))
    this.warnPool.forEach((e, k) => {
      const w = this.warns[k]
      let on = false
      if (w) {
        w.d.headPos(v).project(camera)
        on = v.z > 1 || Math.abs(v.x) > 0.95
        if (on) {
          const side = (v.z > 1 ? -v.x : v.x) > 0
          e.style.transform = `translate(${side ? W - 64 : 12}px,${H * 0.42}px) scaleX(${side ? 1 : -1})`
        }
      }
      e.classList.toggle('on', on)
    })
    this.slow = (this.slow ?? 0) - dt
    if (this.slow > 0) return
    this.slow = 0.2
    const p = g.profile
    if (!p) return
    const back = Math.max(0, (g.ownBack ?? 0) - g.time)
    this.recharging = back > 0
    this.slotEl.classList.toggle('wait', back > 0)
    this.slotT.textContent = back > 0 ? Math.ceil(back) + 's' : ''
    this.slotSkip.textContent = back > 0 ? `FIX NOW ${money(PRICES.recharge)}` : ''
    this.slotD.style.transform = `scaleX(${back > 0 ? 1 - back / 60 : g.ownDur ?? 1})`
    const rest = Math.max(0, GIFT_AFTER - p.gift.t - (g.time - (g.profAt ?? g.time)))
    const ready = rest <= 0
    const gt = ready ? 'OPEN YOUR GIFT!' : 'FREE GIFT ' + time(rest)
    if (gt !== this.gt) (this.giftT.textContent = this.gt = gt), this.gift.classList.toggle('ready', ready)
    for (const [b, k] of [[this.nuke, 'nuke'], [this.hole, 'blackhole']]) {
      const cd = Math.max(0, (g.cd?.[k] ?? 0) - g.time)
      b.classList.toggle('cd', cd > 0)
      b.dataset.cd = cd > 0 ? Math.ceil(cd) : ''
    }
    this.cross.classList.toggle('dot', !!this.aimT)
    this.root.classList.toggle('mouse', inputState.device === 'mouse')
    this.root.classList.toggle('locked', isLocked())
    void left
  }
}
export function restart(e, cls) {
  if (!e.classList.contains(cls)) return void e.classList.add(cls)
  // Already there: rewind its animation instead of forcing the page to lay out again.
  for (const a of e.getAnimations()) (a.currentTime = 0), a.play()
}
const off = (e) => e.classList.remove('on')
const bump = (e) => restart(e, 'bump')
