// Rewarded videos: double the Cash of a finished run, one extra spin a day, and the video items.
// Bloxity's settings decide what is on; the server checks every token and gives the reward.
import { button, el } from '../ui/dom.js'

export function createVideos({ session, hud, bloxity, game, windows }) {
  let items = null
  const watch = async (id, message, data = {}) => {
    const r = await bloxity.watchItem(id)
    if (r?.status !== 'completed' || !r.rewardToken) return hud.toast('No reward this time. The video did not finish.')
    session.send(message, { ...data, token: r.rewardToken })
  }
  game.e_doubled = (d) => {
    windows().doubled = d.cash > 0
    hud.toast(d.cash ? `Cash doubled! +$${d.cash.toLocaleString('en-US')}` : 'That did not work. Nothing was used.')
  }
  game.e_spinAdded = (d) => (hud.toast(d.ok ? 'One more spin!' : 'One extra spin a day.'), windows().refresh())
  game.e_reviveNo = () => hud.toast('The video could not be checked.')
  game.e_videoOk = (d) => hud.toast(d.given ? 'It is yours!' : `${d.n} of ${d.need} videos watched`)
  game.e_videoNo = () => hud.toast('The video could not be checked.')
  return {
    config: (c) => (items = c?.items?.filter((i) => i.enabled !== false) ?? null),
    ready: () => !session.offline && !!items && bloxity.adsReady(),
    finished: () => (windows().doubled = false),
    double: () => watch('double-run', 'double'),
    spin: () => watch('extra-spin', 'spinAd'),
    list: () => (items ?? []).map((i) => el('div.item', {}, el('div.it', {}, el('b', { text: i.name }), el('p', { text: `${i.description ?? ''} ${game.profile.video[i.id] ?? 0}/${i.videos} videos` })), button('buyb', { text: '▶ WATCH' }, () => watch(i.id, 'video', { id: i.id })))),
  }
}
