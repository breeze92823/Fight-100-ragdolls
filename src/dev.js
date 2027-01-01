// Dev only: window.__g for tests and tuning. Never part of a build.
import { left } from './shared/economy.js'
import { MAPS } from './shared/maps.js'
import { Nav } from './shared/nav.js'
import { OBJ, OBJ_IDS, PLACEABLE } from './shared/objects.js'
import { placePlayer, player } from './player.js'
import { getPitch, getYaw, nudge, setPitch } from './camera.js'
import { inputState } from './input.js'
import { CLASS } from './shared/balance.js'
import { awakeBodies, bodyCount } from './engine/physics.js'

export function install({ game, view, session, hud, windows, audio, tick, travel, isTraveling }) {
  const S = () => session.stage
  const P = () => S()?.players.get('me')
  const g = (window.__g = {
    game, view, session, hud, windows, audio, player, OBJ, OBJ_IDS, PLACEABLE,
    // Between the hub and a fight alone: await g.go(level), await g.home()
    go: (level = 0, map = 'restaurant') => ((MAPS.find((m) => m.id === map).ready = true), travel('start', { map, level, size: 1 })), // also a map that is not open yet
    home: () => travel('home'),
    isTraveling,
    get place() {
      return view.shown
    },
    // Runs the game forward without waiting for the screen (hidden tabs, tests).
    run(sec, step = 1 / 60, blind = false) {
      const draw = view.render
      if (blind) view.render = () => {}
      for (let t = 0; t < sec; t += step) auto?.(step), tick(step)
      view.render = draw
    },
    tp: (x, z, a, y) => (P() && Object.assign(P(), { x, z, first: true }), placePlayer(x, y ?? game.layout.floorY(x, z) + 0.05, z, a), setPitch(0)),
    pitch: setPitch,
    god: (on = true) => (P().safe = on ? 1e9 : 0),
    cash: (n) => ((P().prof.cash += n), S().sendProfile(P())),
    give(t) {
      const o = S().spawnObj(t, player.position.x, 1, player.position.z, true)
      session.send('grab', { o: o.id })
      return o.id
    },
    spawn(role = 'guest', dist = 2, seed) {
      const a = player.facing
      const e = S().makeEnemy({ role, x: player.position.x + Math.sin(a) * dist, z: player.position.z + Math.cos(a) * dist, a: a + Math.PI, ...(seed ? { seed } : {}) })
      e.st = 'dummy'
      e.act = ''
      e.until = 1e9
      S().all('spawn', S().eInfo(e))
      return e.id
    },
    hit: (id, part = 'head', o = {}) => game.combat.hit(game.dolls.get(id), { k: 'f', mv: 'hard', part, dx: Math.sin(player.facing), dz: Math.cos(player.facing), ...o }),
    stats: () => ({ ...view.stats(), dolls: game.dolls.size, shown: view.crowd.visible, rag: [...game.dolls.values()].filter((d) => d.rag).length, bodies: bodyCount(), awake: awakeBodies(), things: game.things.list.size, ...audio.audioStats() }),
    left: (n) => setLeft(n),
  })
  // Plays the real client: turns, walks, punches, grabs, throws, eats, blocks. g.play(true) in real
  // time, or together with g.run().
  let auto = null
  let raf = 0
  g.play = (on) => {
    cancelAnimationFrame(raf)
    auto = on ? pilot() : null
    if (!on) return void ((inputState.move.x = inputState.move.z = 0), game.combat.press('attack', false))
    let last = performance.now()
    const loop = (now) => ((raf = requestAnimationFrame(loop)), auto?.(Math.min(0.1, (now - last) / 1000)), (last = now))
    raf = requestAnimationFrame(loop)
  }
  function pilot() {
    const c = game.combat
    let T = 0
    let target = null
    let act = 0
    let grabAt = 0
    let field = null
    let goal = -1
    let was = { t: 0 }
    const out = { x: 0, z: 0 }
    const nav = new Nav(game.layout)
    return (dt) => {
      T += dt
      if (game.me.st === 'out') return void (T > act && ((act = T + 5), session.send('back')))
      if (windows.isOpen) return windows.open_ === 'results' ? windows.o.again(false) : windows.close()
      const p = player.position
      if (!target || target.dead || !game.dolls.has(target.id) || T > (target.till ?? 0)) {
        let best = 1e9
        target = null
        for (const d of game.dolls.values()) {
          if (d.dead || d.act === 'panic' || (d.boss === game.map.bosses.at(-1)?.id && !game.boss)) continue
          const s = d.pos.distanceTo(p) - (d.onMe ? 4 : 0) - (d === game.boss ? 30 : 0)
          if (s < best) (best = s), (target = d)
        }
        if (target) target.till = T + 6
      }
      const food = game.me.hp < 80 && game.food.filter((f) => f?.on).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
      const to = food || target?.pos
      if (!to) return void (inputState.move.z = 0)
      const d = Math.hypot(to.x - p.x, to.z - p.z)
      let dx = to.x - p.x
      let dz = to.z - p.z
      const clear = d < 2.3 || nav.ray(p.x, p.z, to.x, to.z) > 0.98
      if (!clear) {
        const cell = nav.nearest(to.x, to.z)
        if (cell !== goal) (goal = cell), (field = nav.flow(cell, field ?? undefined))
        nav.dir(field, p.x, p.z, out)
        dx = out.x
        dz = out.z
      }
      const w = Math.atan2(-dx, -dz) - getYaw()
      const wy = Math.atan2(Math.sin(w), Math.cos(w))
      const low = target && clear && !food && (target.mode === 'rag' || target.mode === 'still')
      nudge(Math.max(-9 * dt, Math.min(9 * dt, wy * 0.35)), ((low ? 0.75 : 0.06) - getPitch()) * Math.min(1, dt * 8))
      const reach = c.held ? CLASS[OBJ[c.held].cls].reach : 1.9
      inputState.move.z = food || !clear || d > reach - 0.4 ? 1 : d < 1 ? -0.4 : 0
      inputState.move.x = d < 3 && !food ? Math.sin(T * 0.9) * 0.6 : 0
      inputState.sprint = d > 6
      // Stuck on a chair: hop, step aside, or knock it away and pick somebody else.
      if (Math.hypot(p.x - (was.x ?? 9e9), p.z - (was.z ?? 9e9)) > 0.4) was = { x: p.x, z: p.z, t: T }
      if (T - was.t > 0.9 && d > reach) {
        inputState.move.x = Math.sin(T * 1.3) > 0 ? 1 : -1
        if (Math.random() < dt * 3) inputState.jump = true
        if (Math.random() < dt * 3) c.press('attack', true), c.press('attack', false)
        if (T - was.t > 5) (target = null), (was.t = T)
      }
      const shut = game.aimed?.door
      if (shut && shut.s === 1 && !clear && T > act) return (act = T + 0.8), c.press('grab', true), c.press('grab', false)
      if (T < act || food) return
      if (game.me.power >= 100 && d < 3) return (act = T + 1), c.press('power', true)
      if (!c.held && game.aimed?.thing && T > grabAt && game.aimed.thing.d.cls !== 'huge') return (grabAt = T + 5), (act = T + 0.4), c.press('grab', true)
      if (c.held && d > 3 && d < 8 && clear && Math.abs(wy) < 0.1 && Math.random() < dt * 2) return (act = T + 0.5), c.press('throw', true), setTimeout(() => c.press('throw', false), 30)
      if (clear && d < reach + 0.2 && Math.abs(wy) < 0.4) {
        c.press('attack', true)
        if (Math.random() < 0.25) return (act = T + 0.9), void 0
        c.press('attack', false)
        act = T + 0.12
      }
    }
  }
  function setLeft(n) {
    const boss = game.map.bosses.filter((b) => b.at > n).length
    S().setCount(n - (10 - boss), boss)
    for (const b of S().bosses) S().enemies.delete(b.id)
    S().bosses.length = S().queue.length = 0
    S().bossCheck()
    S().sendAll(P())
    hud.count(left(P().prof))
  }
  void g
}
