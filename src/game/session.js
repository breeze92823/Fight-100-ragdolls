// Where the rules run: on the server through `net`, or in this browser with the same Venue (hub and
// fights) when no server answers. The game cannot tell the difference: same messages in, same events out.
import { newProfile } from '../shared/economy.js'
import { Venue } from '../shared/venue.js'

export class Session {
  constructor(on) {
    this.on = on // (type, data)
    this.venue = null
    this.net = null
    this.offline = false
  }
  // only: a single layout without a hub (the practice room)
  startLocal({ name = 'You', profile, seed, only } = {}) {
    this.net = null
    this.offline = true
    this.id = 'me'
    this.profile = profile ?? this.profile ?? newProfile()
    this.venue = new Venue({ send: (id, t, d) => id === 'me' && this.on(t, d), save: () => {} }, { seed, only, reward: () => this.rewardMul ?? 1 })
    this.on('hello', { id: 'me', uid: '', saved: false, values: {}, events: [], video: null })
    this.venue.join('me', { name, profile: this.profile })
  }
  attach(net) {
    this.venue = null
    this.offline = false
    this.net = net
    this.id = net.id
  }
  // The place this browser simulates right now (tests and tuning)
  get stage() {
    return this.venue?.seats.get('me')?.place ?? null
  }
  send(type, data = {}) {
    if (this.net) this.net.send(type, data)
    else this.venue?.message('me', type, data)
  }
  update(dt) {
    if (this.venue && !this.paused) this.venue.tick(dt)
  }
}
