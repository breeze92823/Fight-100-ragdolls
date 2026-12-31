// What a player in the hub should do next: one line of text, a place to go to or a window to open.
// A pure function of the profile, so it can be tested. Only things that work today are ever named.
import { GIFT_AFTER } from '../shared/balance.js'
import { crateOdds } from '../shared/classes.js'
import { dailyReady, left, spinsNow, WEAPONS } from '../shared/economy.js'

// Returns { id, text: [before, highlighted, after], to?: stand id | 'bays', open?: [window, tab], tile?: name }
// seen: ids of offers the player has already looked at
export function nextStep(p, now, seen = new Set()) {
  if (!p.stats.kos) return { id: 'first', text: ['Press ', 'PLAY', ' for your first fight!'], to: 'bays', tile: 'play' }
  if (p.keys > 0 && crateOdds(p.classes).length) return { id: 'key', text: ['You have a ', 'KEY', '! Open the crate!'], to: 'crate' }
  if (dailyReady(p, now)) return { id: 'daily', text: ['Your ', 'DAILY REWARD', ' is ready!'], open: ['star', 'daily'], tile: 'star' }
  if (p.gift.t >= GIFT_AFTER) return { id: 'gift', text: ['Your ', 'FREE GIFT', ' is ready!'], tile: 'gift' }
  if (spinsNow(p, now) > 0) return { id: 'spin', text: ['You have a ', 'FREE SPIN', '!'], to: 'spin' }
  const buy = Object.entries(WEAPONS)
    .filter(([id, w]) => !p.own.includes(id) && w.price > 0 && p.cash >= w.price && !seen.has('buy-' + id))
    .sort((a, b) => b[1].price - a[1].price)[0]
  if (buy) return { id: 'buy-' + buy[0], text: ['You can buy the ', buy[1].name.toUpperCase(), '!'], to: 'weapons' }
  if (p.run.done || left(p) >= 100) return { id: 'new', text: ['A new fight is waiting. Press ', 'PLAY', '!'], to: 'bays' }
  return { id: 'on', text: ['', `${left(p)} LEFT`, '. Finish your fight!'], to: 'bays' }
}
// What can be collected right now: the red "!" on the tiles
export const badges = (p, now) => ({ star: dailyReady(p, now) || spinsNow(p, now) > 0, gift: p.gift.t >= GIFT_AFTER })
