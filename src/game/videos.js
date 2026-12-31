// Rewarded videos: double the Cash of a finished run, one extra spin a day, and the video items.
// Bloxity's settings decide what is on; the server checks every token and gives the reward.
import { button, el } from '../ui/dom.js'

export function createVideos({ session, hud, bloxity, game, windows }) {
  let items = null
  const NO = 'No video right now. Try again later.'
  const reward = async (placement, message) => {
    const token = await bloxity.watchReward(placement)
    token ? session.send(message, { token }) : hud.toast(NO)
  }
  const item = async (id) => {
    windows().close()
    const r = await bloxity.watchItem(id)
    if (r?.status === 'completed' && r.rewardToken) return session.send('video', { id, token: r.rewardToken })
    hud.toast(r?.status === 'denied' && r.retryAfterMs ? `Next video in ${Math.ceil(r.retryAfterMs / 1000)} s` : NO)
  }
  // A small card now and then, only at a calm moment and only when Bloxity says so.
  let card = null
  setInterval(async () => {
    if (card || session.offline || !items?.length || !bloxity.adsReady() || windows().isOpen || game.me.st !== 'play' || game.heat > 0.15 || document.hidden) return
    const c = await bloxity.videoConfig()
    if (c?.popup?.enabled === false || !(await bloxity.takePopupTurn())) return
    const list = items.filter((i) => i.kind !== 'permanent' || !game.profile.cos.goo.includes('rainbow'))
    const it = list.sort((a, b) => (game.profile.video[b.id] ?? 0) - (game.profile.video[a.id] ?? 0))[0]
    if (!it) return
    const close = (told) => (card?.remove(), (card = null), told && bloxity.popupDismissed())
    card = el('div.offer', {}, el('b', { text: it.name + ' FREE!' }), el('span', { text: `${game.profile.video[it.id] ?? 0}/${it.videos} videos` }), button('buyb', { text: '▶ WATCH' }, () => (close(false), item(it.id))), button('x', { text: '×', title: 'Close' }, () => close(true)))
    document.body.append(card)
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
  return {
    config: (c) => (items = c?.items?.filter((i) => i.enabled !== false) ?? null),
    ready: () => !session.offline && bloxity.adsReady(),
    hasItems: () => !!items?.length,
    finished: () => (windows().doubled = false),
    double: () => reward('double-run', 'double'),
    spin: () => reward('extra-spin', 'spinAd'),
    list: () => (items ?? []).map((i) => el('div.item', {}, el('div.it', {}, el('b', { text: i.name }), el('p', { text: `${i.description ?? ''} ${game.profile.video[i.id] ?? 0}/${i.videos} videos` })), button('buyb', { text: '▶ WATCH' }, () => item(i.id)))),
  }
}
