// Where the rules run: on the server through `net`, or in this browser with the same Stage when no
// server answers. The game cannot tell the difference: same messages in, same events out.
import { TICK } from '../shared/balance.js'
import { newProfile } from '../shared/economy.js'
import { Stage } from '../shared/stage.js'

export class Session {
  constructor(on) {
    this.on = on // (type, data)
    this.stage = null
    this.net = null
    this.acc = 0
    this.offline = false
  }
  startLocal(layout, { name = 'You', profile, seed } = {}) {
    this.net = null
    this.offline = true
    this.id = 'me'
    this.profile = profile ?? this.profile ?? newProfile()
    this.stage = new Stage(layout, { send: (id, t, d) => id === 'me' && this.on(t, d) }, { seed, reward: () => this.rewardMul ?? 1 })
    this.on('hello', { id: 'me', uid: '', saved: false, values: {}, events: [], video: null })
    this.stage.join('me', { name, profile: this.profile })
  }
  attach(net) {
    this.stage = null
    this.offline = false
    this.net = net
    this.id = net.id
  }
  send(type, data = {}) {
    if (this.net) this.net.send(type, data)
    else this.stage?.message('me', type, data)
  }
  update(dt) {
    if (!this.stage || this.paused) return
    this.acc = Math.min(this.acc + dt, 0.3)
    while (this.acc >= TICK) {
      this.acc -= TICK
      this.stage.tick(TICK)
    }
  }
}
