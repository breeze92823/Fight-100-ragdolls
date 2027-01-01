// Dev only, in the browser: (await import('/scripts/clientcheck.js')), then __check('school'). Uses every new object,
// machine, boss move and event once in the real client, a slice at a time. Result in window.__r
window.__check = async (map, floor = 0) => {
  const r = (window.__r = { done: false, bad: [], text: {} })
  const g = window.__g
  const errs = (window.__errs = [])
  const ce = console.error
  console.error = (...a) => (errs.push(a.map(String).join(' ').slice(0, 300)), ce(...a))
  const nap = () => new Promise((ok) => setTimeout(ok, 0))
  const { MOVE } = await import('/src/shared/bosses.js')
  if (g.place === 'hub') await g.go(0, map)
  const S = g.session.stage
  const run = (s) => g.run(s, 1 / 40)
  if (floor !== (S.floor ?? 0)) S.goFloor(floor), await new Promise((ok) => setTimeout(ok, 600)), run(1)
  const P = S.players.get('me')
  g.god()
  S.eventT = 1e9
  const note = (w, n) => { if (errs.length > n) r.bad.push(w + ': ' + errs.at(-1)) }
  const kinds = [...new Set(S.L.places.map((p) => p.t))].filter((t) => g.OBJ[t].map)
  const sp = S.L.spawn
  for (const t of kinds) {
    const n = errs.length
    g.tp(sp.x + Math.sin(sp.a) * 3, sp.z + Math.cos(sp.a) * 3, sp.a), run(0.1)
    const id = g.give(t)
    run(0.3)
    if (g.game.me.hold !== id) r.bad.push(t + ' not held')
    g.game.combat.press('attack', true), run(0.1), g.game.combat.press('attack', false), run(0.4)
    g.game.combat.press('throw', true), run(0.1), g.game.combat.press('throw', false), run(0.6)
    if (g.game.me.hold) g.session.send('drop', {}), run(0.1)
    note(t, n)
    await nap()
  }
  r.kinds = kinds.length
  for (const M of S.traps.mach.values()) {
    const n = errs.length
    const m = M.m
    M.cd = 0
    g.tp(m.x + Math.sin(m.a) * 1.25, m.z + Math.cos(m.a) * 1.25, m.a + Math.PI), run(0.2)
    if (m.in || m.k === 'copier') {
      const id = g.spawn('guest', 1)
      Object.assign(S.enemies.get(id), { st: 'dazed', until: S.t + 9 }), run(0.1), g.session.send('grabE', { e: id }), run(0.15)
    }
    g.game.aim()
    r.text[m.id] = g.game.aimed?.text ?? null
    g.session.send('operate', { id: m.id, do: 'use' }), run(1)
    note(m.id, n)
    await nap()
  }
  run(5)
  for (const [i, b] of S.M.bosses.entries()) {
    if ((b.floor ?? 0) !== floor) continue
    S.bosses.length = 0
    for (const e of [...S.enemies.values()]) if (e.boss) S.enemies.delete(e.id), S.all('gone', { e: e.id })
    const e = S.brain.spawnBoss(i)
    g.tp(b.x - 2.6, b.z + 0.3, 1.5), run(0.2)
    e.met = true
    for (const mv of b.moves) {
      const n = errs.length
      S.all('atk', { e: e.id, mv, p: 'me', w: 0.8, o: 0, boss: 1 }), MOVE[mv].fire(S, e, P, S.brain), run(1.2)
      note(b.id + ' ' + mv, n)
      await nap()
    }
  }
  for (const ev of S.M.events) {
    if (ev.floor !== undefined && ev.floor !== floor) continue
    const n = errs.length
    S.event = null
    S.brain.startEvent(ev), run(1.6), S.all('event', { id: ev.id, on: 0 }), (S.event = null)
    note(ev.id, n)
    await nap()
  }
  const s = g.stats()
  Object.assign(r, { done: true, things: s.things, bodies: s.bodies, calls: s.calls, tris: s.triangles, errs: errs.slice(0, 5) })
  console.error = ce
}
