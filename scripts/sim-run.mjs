// Plays full runs at speed: node scripts/sim-run.mjs [skill] [seed] [level] [class] [map] [windows]. Prints one JSON line.
import { TICK } from '../src/shared/balance.js'
import { left, newProfile } from '../src/shared/economy.js'
import { MAP_DATA } from '../src/shared/maps/index.js'
import { Stage } from '../src/shared/stage.js'
import { Bot } from './bot.mjs'

export function run(skill = 'average', seed = 1, night = 0, maxMin = 150, onEvent, cls = 'brawler', map = 'restaurant', windows = false) {
  let now = 1.7e12
  const bots = new Map()
  const data = MAP_DATA[map]
  const { bosses: BOSSES } = data
  const S = new Stage(data, { send: (id, t, d) => (bots.get(id)?.hear(t, d), onEvent?.(t, d)) }, { seed, now: () => now })
  const prof = newProfile(now)
  S.lv = night
  prof.cls = cls
  const p = S.join('bot', { name: 'Bot', profile: prof })
  const bot = new Bot(S, 'bot', skill, seed * 7 + 1, windows)
  bots.set('bot', bot)
  const marks = {}
  let last = 100
  const bossT = {}
  while (S.t < maxMin * 60 && !bot.done) {
    now += TICK * 1000
    bot.tick(TICK)
    S.tick(TICK)
    const l = left(p.prof)
    if (l !== last && !p.prof.run.done) (last = l), l % 10 === 0 && (marks[l] = +(S.t / 60).toFixed(1))
    for (const b of S.bosses) if (b.met && !bossT[b.boss]) bossT[b.boss] = { t0: S.t }
    for (const b of BOSSES) if (bossT[b.id] && !bossT[b.id].s && p.prof.run.boss > b.n && !S.bosses.some((e) => e.boss === b.id)) bossT[b.id].s = Math.round(S.t - bossT[b.id].t0)
    for (const id in bossT) if (!bossT[id].s && !S.bosses.some((e) => e.boss === id)) bossT[id].s = Math.round(S.t - bossT[id].t0)
  }
  return { skill, seed, min: +(S.t / 60).toFixed(1), left: bot.done ? 0 : last, outs: bot.log.deaths, cash: prof.earned, first7: marks, boss: Object.fromEntries(Object.entries(bossT).map(([k, v]) => [k, v.s])), kinds: bot.log.kinds.size, idle: Math.round(bot.log.idle / 60), walk: Math.round(bot.log.walk / 60), fight: Math.round(bot.log.fight / 60), done: bot.done }
}
if (process.argv[1]?.endsWith('sim-run.mjs')) {
  const [, , skill, seed, night, cls, map, windows] = process.argv
  const t = Date.now()
  const r = run(skill || 'average', Number(seed) || 1, Number(night) || 0, 150, undefined, cls, map, windows === 'windows')
  console.log(JSON.stringify({ ...r, realS: (Date.now() - t) / 1000 }))
}
