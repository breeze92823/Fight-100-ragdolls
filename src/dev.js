// Dev only: window.__g for tests and tuning. Never part of a build.
import { left } from './shared/economy.js'
import { BOSSES } from './shared/bosses.js'
import { OBJ, OBJ_IDS, PLACEABLE } from './shared/objects.js'
import { placePlayer, player } from './player.js'
import { setPitch } from './camera.js'
import { awakeBodies, bodyCount } from './engine/physics.js'

export function install({ game, view, session, hud, windows, audio, tick }) {
  const S = () => session.stage
  const P = () => S()?.players.get('me')
  const g = (window.__g = {
    game, view, session, hud, windows, audio, player, OBJ, OBJ_IDS, PLACEABLE, BOSSES,
    // Runs the game forward without waiting for the screen (hidden tabs, tests).
    run(sec, step = 1 / 60) {
      for (let t = 0; t < sec; t += step) tick(step)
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
  function setLeft(n) {
    const r = P().prof.run
    r.boss = BOSSES.filter((b) => b.at > n).length
    r.normals = n - (10 - r.boss)
    for (const b of S().bosses) S().enemies.delete(b.id)
    S().bosses.length = S().queue.length = 0
    S().bossCheck(P())
    S().sendAll(P())
    hud.count(left(P().prof))
  }
  void g
}
