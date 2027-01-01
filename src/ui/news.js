// "What's new": a window that opens by itself once, in the hub, after an update. For the next update:
// change the id and the texts. Only name what works today.
import { mapReady, MAPS } from '../shared/maps.js'

export const NEWS = {
  id: 'maps-2027-01',
  title: "WHAT'S NEW",
  maps: [
    { id: 'school', text: 'Lockers, food fights and a ball cannon' },
    { id: 'tower', text: 'Five floors, a lift and breakable windows' },
  ],
  lines: ['20 new bosses', '71 new things to hit and throw', 'Glass shatters and shelves fall like dominoes'],
}
export const newsMaps = () => NEWS.maps.filter((m) => mapReady(m.id)).map((m) => ({ ...m, name: MAPS.find((q) => q.id === m.id).name }))

const KEY = 'f100-news'
let shown = false // this page, for browsers that store nothing
export function newsDue() {
  if (shown || !newsMaps().length) return false
  try {
    return localStorage.getItem(KEY) !== NEWS.id
  } catch {
    return true
  }
}
export function newsSeen() {
  shown = true
  try {
    localStorage.setItem(KEY, NEWS.id)
  } catch {
    // No storage: it comes again next time.
  }
}
