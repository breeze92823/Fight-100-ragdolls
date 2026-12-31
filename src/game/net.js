// The connection to the game server. Always through the Bloxity matchmaker (or VITE_DEV_SERVER in
// dev): a new Client per attempt, retry with backoff, rejoin when the room closes unexpectedly.
import { Client } from '@colyseus/sdk'
import * as bloxity from '../bloxity.js'
import { DEV_SERVER } from '../config.js'
import { RULES_VERSION } from '../shared/balance.js'

const GIVE_UP_MS = 60_000 // a cold start can take ~45 s
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export class Net {
  constructor(session, { onState, onHello }) {
    this.session = session
    this.onState = onState
    this.onHello = onHello
    this.room = null
    this.id = null
    this.closed = false
  }

  options() {
    return { rules: RULES_VERSION, token: bloxity.getToken(), look: bloxity.myLook(), friends: this.friends ?? [], ...(bloxity.wantsPrivateRoom() ? { private: true } : null) }
  }

  // One attempt. Joins the room from the page's ?roomId= first, then any room.
  async attempt(first) {
    const wanted = first ? bloxity.launchRoomId() : this.lastRoom ?? ''
    if (DEV_SERVER) {
      const client = new Client(DEV_SERVER)
      if (wanted) {
        try {
          return { room: await client.joinById(wanted, this.options()), relay: '' }
        } catch {
          // Gone or full: normal matchmaking.
        }
      }
      return { room: await client.joinOrCreate('game', this.options()), relay: '' }
    }
    if (wanted) {
      try {
        const at = await bloxity.locateRoom(wanted)
        if (at) return { room: await new Client(at.endpoint).joinById(at.roomId, this.options()), relay: at.relayRoomId }
      } catch (err) {
        if (/outdated/.test(err?.message)) throw err
      }
    }
    const { endpoint, relayRoomId } = await bloxity.resolveServerEndpoint(bloxity.authState.user?._id)
    return { room: await new Client(endpoint).joinOrCreate('game', this.options()), relay: relayRoomId }
  }

  async connect(giveUp = GIVE_UP_MS) {
    const t0 = performance.now()
    let pause = 700
    let first = !this.joinedOnce
    for (;;) {
      if (this.closed) throw new Error('closed')
      try {
        const { room, relay } = await this.attempt(first)
        await this.use(room, relay)
        this.joinedOnce = true
        return this
      } catch (err) {
        if (/outdated/.test(err?.message ?? '')) {
          this.outdated()
          throw err
        }
        if (performance.now() - t0 > giveUp) throw err
        first = false
        this.lastRoom = ''
        this.onState?.('retry')
        await wait(pause + Math.random() * 400)
        pause = Math.min(8000, pause * 1.7)
      }
    }
  }

  // An old page after an update: load the new one, once.
  outdated() {
    try {
      if (sessionStorage.getItem('f100-reloaded') === String(RULES_VERSION)) return
      sessionStorage.setItem('f100-reloaded', String(RULES_VERSION))
      location.reload()
    } catch {
      // No storage: stay on this page and play locally.
    }
  }

  // Resolves once the server has said hello (identity checked, save loaded).
  use(room, relay) {
    this.room = room
    this.id = room.sessionId
    const colyseusId = room.roomId
    this.lastRoom = relay ? `${relay}~${colyseusId}` : colyseusId
    // A short drop: the SDK takes the same seat again by itself (the server keeps it ROOM.reconnect s;
    // 45 tries of at most 3 s cover that).
    Object.assign(room.reconnection ?? {}, { minUptime: 1500, maxRetries: 45, maxDelay: 3000 })
    room.onDrop?.(() => this.onState?.('lost'))
    room.onReconnect?.(() => this.onState?.('back'))
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no answer')), 12_000)
      room.onMessage('hello', (h) => {
        clearTimeout(timer)
        this.id = h.id
        this.uid = h.uid
        this.onHello?.(h)
        clearInterval(this.pinger)
        this.pinger = setInterval(() => this.ping(), 1000)
        this.ping()
        bloxity.updateRoom(this.lastRoom)
        resolve()
      })
      room.onMessage('moving', () => this.rejoin()) // the server is being replaced
      room.onMessage('*', (type, data) => this.room === room && this.fromNet(type, data))
      room.onLeave((code) => {
        clearTimeout(timer)
        if (this.room !== room) return
        reject(new Error(`closed ${code}`))
        if (code !== 1000 && code !== 4000 && !this.closed && this.joinedOnce) this.rejoin()
        else if (code === 4000 && !this.closed && !this.joining) this.onState?.('kicked')
      })
    })
  }

  async rejoin() {
    if (this.joining || this.closed) return
    this.joining = true
    const old = this.room
    this.room = null
    try {
      old?.leave()
    } catch {
      // Already gone.
    }
    this.onState?.('lost')
    try {
      await this.connect()
      this.onState?.('new')
    } catch {
      this.onState?.('offline')
    }
    this.joining = false
  }

  // Round trip measured once a second: the server waits for it before it judges a strike.
  fromNet(type, data) {
    if (type === 'pong') {
      const rtt = (performance.now() - data.c) / 1000
      this.rtt = this.rtt === undefined ? rtt : this.rtt + (rtt - this.rtt) * 0.3
      return
    }
    if (this.session.net !== this) return // nothing counts before the hello
    this.session.on(type, type === 's' && !(data instanceof Uint8Array) ? new Uint8Array(data) : data)
  }
  ping() {
    this.send('ping', { c: performance.now(), rtt: this.rtt ?? 0.08 })
  }

  send(type, data) {
    try {
      this.room?.send(type, data ?? {})
    } catch {
      // The line is down; recover() is on it.
    }
  }
}
