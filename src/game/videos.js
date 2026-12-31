// Rewarded videos: double the Cash of a finished run, one extra spin a day, and the video items.
// Bloxity's settings decide what is on; the server checks every token and gives the reward.
import { button, el, ICON } from '../ui/dom.js'

export function createVideos({ session, hud, bloxity, game, windows }) {
  let items = null
  let next = 0 // ms: no video before this (Bloxity's cooldown)
  const PIC = { 'black-hole': ICON.hole, nuke: ICON.nuke, 'double-cash': '<b class="x2">$x2</b>', 'party-goo': '<i class="party"></i>' }
  const pic = (id) => el('span.big', { html: PIC[id] ?? ICON.gift ?? '' })
  const config = (c) => (items = c?.items?.filter((i) => i.enabled !== false) ?? null)
  const mine = (i) => i.kind === 'permanent' && game.profile.cos.goo.includes('rainbow')
  const wait = () => Math.max(0, Math.ceil((next - Date.now()) / 1000))
  const label = () => (wait() ? `NEXT IN ${Math.floor(wait() / 60)}:${String(wait() % 60).padStart(2, '0')}` : '▶ WATCH')
  const NO = 'No video right now. Try again later.'
  const reward = async (placement, message) => {
    const token = await bloxity.watchReward(placement)
    token ? session.send(message, { token }) : hud.toast(NO)
  }
  const item = async (id) => {
    if (wait()) return
    const back = windows().isOpen
    windows().close()
    const r = await bloxity.watchItem(id)
    if (r?.status === 'completed' && r.rewardToken) return session.send('video', { id, token: r.rewardToken })
    if (r?.status === 'denied' && r.retryAfterMs) next = Date.now() + r.retryAfterMs
    hud.toast(wait() ? `Next video in ${wait()} s` : NO)
    if (back && game.me.st === 'play') windows().open('shop')
  }
  // A small card now and then, only at a calm moment and only when Bloxity says so.
  let card = null
  setInterval(async () => {
    if (card || game.peace || session.offline || !bloxity.adsReady() || windows().isOpen || game.me.st !== 'play' || game.heat > 0.15 || wait() || document.hidden) return
    const c = await bloxity.videoConfig()
    if (c?.items) config(c)
    if (!items?.some((i) => !mine(i)) || c?.popup?.enabled === false || !(await bloxity.takePopupTurn())) return
    const list = (items ?? []).filter((i) => !mine(i))
    const it = list.sort((a, b) => (game.profile.video[b.id] ?? 0) - (game.profile.video[a.id] ?? 0))[0]
    if (!it) return
    const close = (told) => (card?.remove(), (card = null), told && bloxity.popupDismissed())
    card = el('div.offer', {}, el('b', { text: it.name + ' FREE!' }), el('span', { text: `${game.profile.video[it.id] ?? 0}/${it.videos} videos` }), button('buyb', { text: '▶ WATCH' }, () => (close(false), item(it.id))), button('x', { text: '×', title: 'Close' }, () => close(true)))
    card.prepend(pic(it.id))
    hud.root.querySelector('.right').append(card)
    setTimeout(() => close(false), (c?.popup?.showSec ?? 12) * 1000)
  }, 10_000)
  game.e_doubled = (d) => {
    windows().doubled = d.cash > 0
    hud.toast(d.cash ? `Cash doubled! +$${d.cash.toLocaleString('en-US')}` : 'That did not work. Nothing was used.')
  }
  game.e_spinAdded = (d) => (hud.toast(d.ok ? 'One more spin!' : 'One extra spin a day.'), windows().refresh())
  game.e_reviveNo = (d) => (hud.root.classList.remove('watch'), hud.toast(d?.owed ? 'Too late for this one: your revive is kept for next time.' : 'The video could not be checked.'))
  game.e_videoOk = (d) => hud.toast(d.given ? 'It is yours!' : `${d.n} of ${d.need} videos watched`)
  game.e_videoNo = () => hud.toast('The video could not be checked.')
  // The count on the buttons while Bloxity makes us wait
  setInterval(() => {
    if (next && windows().isOpen) for (const b of document.querySelectorAll('.vidb')) (b.textContent = label()), b.classList.toggle('poor', wait() > 0)
    if (!wait()) next = 0
  }, 500)
  return {
    config,
    // Bloxity's admins can change the list while somebody plays.
    fresh: async () => {
      const c = session.offline ? null : await bloxity.videoConfig()
      if (!c?.items || JSON.stringify(c.items.filter((i) => i.enabled !== false)) === JSON.stringify(items)) return
      config(c)
      windows().refresh()
    },
    ready: () => !session.offline && bloxity.adsReady(),
    hasItems: () => !!items?.length,
    finished: () => (windows().doubled = false),
    double: () => reward('double-run', 'double'),
    spin: () => reward('extra-spin', 'spinAd'),
    list: () =>
      (items ?? []).map((i) => {
        const own = mine(i)
        return el('div.item', {}, pic(i.id), el('div.it', {}, el('b', { text: i.name }, i.best ? el('em.best', { text: 'BEST' }) : ''), el('p', { text: `${i.description ?? ''} ${own ? '' : `${game.profile.video[i.id] ?? 0}/${i.videos} videos`}` })), own ? button('buyb.on', { text: 'YOURS' }, () => {}) : button('buyb.vidb' + (wait() ? '.poor' : ''), { text: label() }, () => item(i.id)))
      }),
  }
}
