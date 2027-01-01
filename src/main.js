// Boot: Bloxity SDK -> renderer -> physics -> the hub -> a server (or this browser) -> loop. The
// first map is built in slices while the player is already in the hub.
import './ui/style.css'
import * as bloxity from './bloxity.js'
import * as audio from './audio/audio.js'
import { player, createPlayerBody, interpolate, placePlayer } from './player.js'
import { getYaw, setCameraSensitivity, update as updateCamera } from './camera.js'
import { COARSE_POINTER, DEV_SERVER, HUB_BOARDS, REDUCED_MOTION, START_MODE } from './config.js'
import { addBox as fixedBox, G, initPhysics, stepPhysics, world } from './engine/physics.js'
import { View } from './engine/view.js'
import { Game } from './game/game.js'
import { Guide } from './game/guide.js'
import { Net } from './game/net.js'
import { Session } from './game/session.js'
import { action, clearInput, install as installInput, inputState, onAction, releaseLock, requestLock, setHubLock } from './input.js'
import { isFirstPerson, onModeChanged, setMode, toggleMode } from './modes.js'
import { CEILING, footprint, FREE_GAPS, wallBoxes } from './shared/geo.js'
import { GYM } from './shared/maps/gym.js'
import { MAP_DATA } from './shared/maps/index.js'
import { PRICES } from './shared/balance.js'
import { WEAPONS } from './shared/economy.js'
import { BOARD_TITLES } from './world/hubSigns.js'
import { CLASSES } from './shared/classes.js'
import { PACKS } from './shared/offers.js'
import { bayAt, HUB, HUB_BAYS } from './shared/hubLayout.js'
import { installTouch } from './touch.js'
import { Door } from './ui/door.js'
import { el, time as clock } from './ui/dom.js'
import { Hud } from './ui/hud.js'
import { newsDue, newsSeen } from './ui/news.js'
import { Windows } from './ui/windows.js'
import { createVideos } from './game/videos.js'
import { hubSteps } from './world/hub.js'
import { mapSteps } from './world/build.js'
import { LOOKS } from './world/looks.js'
import { GYM_LOOK } from './world/restaurant.js'

const boot = document.getElementById('boot')
const bar = boot.querySelector('i')
const say = (text, k) => {
  boot.querySelector('p').textContent = text
  bar.style.transform = `scaleX(${k})`
  bloxity.loadingStep(text)
}
const nextFrame = () => new Promise((r) => setTimeout(r, 0))

bloxity.init()
audio.initAudio()
say('Opening the garage', 0.15)
const gym = import.meta.env.DEV && location.search.includes('gym')
const physics = initPhysics()
await Promise.race([Promise.all(['900 40px Mont', '800 20px Mont', '600 20px Fred'].map((f) => document.fonts.load(f))), new Promise((r) => setTimeout(r, 2000))]).catch(() => {})
const view = new View(bloxity.settings.graphics_quality)
say('Heating the grill', 0.4)
await nextFrame()
await physics
// --- Places: scene, walls to bump into, camera, controls and HUD of the hub and of the fight -----------------
// A place is the hub, or one floor of a map. Its id is the layout's. Two are in memory at most: the hub
// and the map that is played, or that will probably be played next.
const PLACES = new Map(gym ? [['gym', { L: GYM.floors[0], map: GYM, look: GYM_LOOK }]] : Object.values(MAP_DATA).flatMap((map) => map.floors.map((L, i) => [L.id, { L, map, look: LOOKS[map.id][i] }])))
if (!gym) PLACES.set('hub', { L: HUB })
const solids = {}
const modeOf = { hub: 'character', fight: START_MODE } // the last camera chosen in each
if (!gym) view.addPlace('hub', hubSteps, HUB)
let next = '' // the map that is being built, or is ready
function prepare(id) {
  if (next === id || id === 'hub' || !PLACES.has(id)) return
  const was = next
  next = id
  if (was && view.shown !== was) drop(was)
  const { L, look } = PLACES.get(id)
  view.addPlace(id, (group) => mapSteps(group, L, look), L)
}
function drop(id) {
  view.dropPlace(id)
  for (const c of solids[id] ?? []) world.removeCollider(c, false)
  delete solids[id]
}
prepare(gym ? 'gym' : 'restaurant')
view.finish(gym ? 'gym' : 'hub')
view.onBuilt = (id) => id === next && view.warmUp()
// Waits behind the closed door until the map is there. The frame loop builds it, faster while we wait.
const built = async (id) => {
  prepare(id)
  while (!view.isBuilt(id)) await new Promise((r) => setTimeout(r, 8))
}
function enterPlace(id) {
  if (!PLACES.has(id)) return
  const { L, map } = PLACES.get(id)
  game.layout = L
  game.map = map ?? null
  game.things.main = L.main ?? L.rooms[0].id
  view.fx.floorY = L.floorY
  view.fx.noFloor = L.drop ? (x, z) => !L.roomAt(x, z) : null
  prepare(id)
  const hub = (game.peace = id === 'hub')
  if (view.shown !== id) {
    if (!door.closed) door.snap(), setTimeout(() => !traveling && door.open(), 120)
    const was = view.shown
    view.shown = id
    view.showPlace(id)
    if (was && was !== 'hub' && was !== next) drop(was)
    solids[id] ??= buildColliders(L)
    for (const k in solids) for (const c of solids[k]) c.setEnabled(k === id)
    clearInput()
    setHubLock(hub)
    if (hub) releaseLock()
    document.body.classList.toggle('hub', hub)
    hud.hub.show(hub)
    setMode(modeOf[hub ? 'hub' : 'fight'])
    if (started) signals()
    // The new place does not know yet that a window or an ad is open.
    if (holds.size && !session.offline) session.send('hold', { on: true })
  }
  onPad = true // until we have left the pad once
  arrived?.()
}
let started = false
let beginning = false
let boardWas = ''
let net = null
function signals() {
  bloxity.gameplay(!game.peace && game.me.st === 'play' && windows.open_ !== 'results')
}
// Through a door: close it, ask the server, open it when the new place is there.
const door = new Door()
let traveling = false
let arrived = null
let onPad = true
let padT = 0
// Where a journey leads: the chosen map, the one of a fight that is joined, or the one on our door.
function mapOf(type, data) {
  const map = data.map ?? (type === 'go' ? game.board.f.find((f) => f.id === data.fight)?.map : game.board.b.find((b) => b.who.includes(game.id))?.map)
  return MAP_DATA[map]?.floors[0].id ?? next
}
const floorId = (i) => game.map?.floors[i]?.id ?? next
async function ride(to) {
  if (traveling) return
  traveling = true
  windows.close()
  player.frozen = true
  clearInput()
  audio.play('shutter', { gain: 0.8, group: 'ui' })
  const id = floorId(to)
  const here = new Promise((r) => (arrived = r))
  await Promise.all([door.close(`FLOOR ${to + 1}  ${game.map.floors[to].name ?? ''}`), built(id)])
  audio.play('hover', { gain: 0.6, group: 'ui' })
  await Promise.race([here, new Promise((r) => setTimeout(r, 6000))])
  arrived = null
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  door.open()
  audio.play('ringring', { gain: 0.5, group: 'ui' })
  traveling = false
  player.frozen = windows.isOpen || game.me.st !== 'play'
  if (inputState.device === 'mouse') requestLock()
}
async function travel(type, data = {}, text = '') {
  // home leaves a fight; everything else leaves the hub. No type: the server moves us by itself.
  if (traveling || (type === 'home') === game.peace) return
  traveling = true
  windows.close()
  player.frozen = true
  clearInput()
  audio.play('shutter', { gain: 0.8, group: 'ui' })
  const here = new Promise((r) => (arrived = r))
  await Promise.all([door.close(text), type === 'home' ? null : built(mapOf(type, data))])
  if (type) session.send(type, data)
  await Promise.race([here, new Promise((r) => setTimeout(r, 6000))])
  arrived = null
  // Two pictures behind the closed door: shaders and textures are ready when it opens.
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
  door.open()
  audio.play('shutter', { gain: 0.55, group: 'ui', rate: 1.18 })
  traveling = false
  player.frozen = windows.isOpen || game.me.st !== 'play'
  if (!game.peace && inputState.device === 'mouse') requestLock()
}
say('Stuffing the ragdolls', 0.6)
await nextFrame()

// --- Game, HUD, windows ------------------------------------------------------------------------------
const session = new Session((t, d) => game.on(t, d))
const act = (m) => session.send('act', m)
const hud = new Hud({
  thumb: (id) => view.thumb(id),
  open: (id, tab) => {
    if (traveling) return
    if (tab) windows.tab = tab
    windows.open(id)
  },
  claim: () => claim(),
  gift: () => (game.giftReady() ? act({ do: 'gift' }) : hud.toast('Keep playing. Your gift is on its way!')),
  recharge: () => act({ do: 'recharge' }),
  buyStand: (id) => act({ do: 'weapon', id }),
  acted: (a) => acted(a),
  no: (n) => (arrived?.(), ['setup', 'full', 'locked', 'far'].includes(n.why) && n.do === 'bay' && windows.open_ === 'start' && windows.close(), windows.isOpen && n.why === 'cash' && windows.refresh()),
  play: () => play(),
  now: () => session.send('now'),
  keys: () => windows.open('keys'),
  quit: () => session.send('quit'),
  leave: () => windows.open('leave'),
})
function claim() {
  if (!game.profile) return
  act({ do: game.profile.knuckles ? 'swap' : 'knuckles' })
}
function acted(a) {
  const say2 = { weapon: a.id && `${WEAPONS[a.id]?.name} ready. Press 1!`, power: 'Power-up bought!', knuckles: 'Brass Knuckles on!', recharge: 'Good as new!', class: `You are now: ${CLASSES[a.id]?.name}`, key: 'A key! Open the crate.', keycash: 'Key changed into Cash.', pack: `${PACKS[a.id]?.name} is yours!`, event: 'The bundle is yours for ever!', gift: a.got?.weapon ? 'You got the GIANT HAMMER!' : 'Gift: $500 and a power-up!' }[a.do]
  if (say2) hud.toast(say2)
  if (a.do === 'spin') windows.spun(a.got)
  else if (a.do === 'crate') windows.won(a.got.cls)
  else if (a.do === 'daily') hud.toast('Daily reward taken!')
  if (a.do === 'weapon' && game.me.hold === -1) game.hands.hold(a.id)
}
const platform = {
  enter: (id) => enterPlace(id),
  busy: () => traveling,
  doors: (i) => travel('', {}, HUB_BAYS[i].name),
  bayoff: (why) => {
    if (windows.open_ === 'start') windows.close()
    if (why === 'slow') hud.toast('The door is free again for others.')
  },
  stood: () => (onPad = true),
  // The lift: the next floor is built while the team still walks there, then the doors shut for the ride.
  soon: (to) => prepare(floorId(to)),
  ride: (to) => ride(to),
  board: (b) => {
    // The list of fights in the start window follows the server, but only when it really changed.
    const f = JSON.stringify(b.f)
    if (f !== boardWas && windows.open_ === 'start') windows.refresh()
    boardWas = f
  },
  avatar: bloxity.avatarPlatform,
  playerJoined: bloxity.playerJoined,
  died: (o) => death(o),
  mayReturn: () => {
    if (hud.backB?.classList.contains('off')) return false // the countdown still runs
    bloxity.newRun() // a normal return ends the run for revive videos
    return true
  },
  alive: () => {
    signals()
    if (inputState.device === 'mouse' && !game.peace) requestLock()
  },
  cleared: (r) => {
    game.cheering = true
    videos.finished()
    windows.open('results', r)
    signals()
  },
}
const game = new Game({ view, session, hud, platform })
game.practice = gym
const videos = createVideos({ session, hud, bloxity, game, windows: () => windows })
const guide = new Guide(view.scene)
const windows = new Windows(game, {
  thumb: (id) => view.thumb(id),
  videos,
  onOpen: (id) => {
    if (id === 'shop') videos.fresh(), hud.hub.looked()
    if (id === 'sound') hud.hintUsed('sound'), hud.hub.used('sound')
    game.locked = true
    player.frozen = true
    clearInput()
    releaseLock()
    hold('window', true)
  },
  friends: () => new Set(net?.friends ?? []),
  // A map from the news: straight to its players and difficulty
  playMap: (map) => {
    windows.close()
    play()
    if (windows.open_ === 'start') windows.starter.go({ map, page: 'setup' })
  },
  join: (fight) => travel('go', { fight }),
  begin: (c) => {
    if (c.size === 1) return travel('start', c)
    beginning = true
    session.send('start', c)
    windows.close()
    beginning = false
  },
  onClose: (was) => {
    if (was === 'crate' || was === 'keys') windows.prize = null
    // Closed without a choice: the door is free for others.
    if (was === 'start' && !beginning && !traveling) session.send('quit')
    game.locked = false
    player.frozen = traveling || game.me.st !== 'play'
    hold('window', false)
    if (inputState.device === 'mouse' && !game.peace) requestLock()
  },
  again: (level) => {
    session.send('run', { level })
    game.cheering = false
    windows.close()
    signals()
  },
  home: () => ((game.cheering = false), travel('home')),
})
game.hello = (h) => {
  hud.offline.classList.toggle('on', !h.saved)
  hud.offline.textContent = session.offline ? 'Playing offline: progress will not be saved' : 'Playing as a guest: sign in to save your progress'
  videos.config(h.video)
}
const profileWas = game.e_profile
game.e_profile = function (p) {
  game.profAt = game.time
  game.profAtMs = performance.now()
  profileWas.call(game, p)
  if (windows.isOpen && !windows.spinning) windows.refresh()
}
view.onApply = (now) => {
  game.maxRag = now.ragdolls
  game.things.maxMoving = now.movers
  game.things.reach = COARSE_POINTER ? 9 : 14
  game.things.sharp = COARSE_POINTER ? 4.5 : 12
  game.near = game.things.near = COARSE_POINTER ? 9 : now.shadows ? 40 : 20
}
view.apply()

// While a window or an ad is open the stage keeps this player safe; offline everything stops.
const holds = new Set()
function hold(why, on) {
  on ? holds.add(why) : holds.delete(why)
  session.paused = holds.size > 0
  if (!session.offline) session.send('hold', { on: holds.size > 0 })
}

// --- Settings from the portal ----------------------------------------------------------------------------
const fps = el('div.hide', { id: 'fps' })
document.body.append(fps)
function setting(key, value) {
  if (key === 'graphics_quality') view.quality !== value && view.setQuality(value)
  else if (key === 'master_volume') audio.setVolumes({ master: value / 100 })
  else if (key === 'music_volume') audio.setVolumes({ music: value / 100 })
  else if (key === 'camera_sensitivity') setCameraSensitivity(value)
  else if (key === 'fullscreen') bloxity.requestFullscreen(value)
  else if (key === 'show_fps') fps.classList.toggle('hide', !value)
}
bloxity.onSetting(setting)
for (const k of Object.keys(bloxity.settings)) setting(k, bloxity.settings[k])
view.fx.calm = REDUCED_MOTION

// The HUD keeps out of what Bloxity draws over the page.
function reserve(areas) {
  const W = window.innerWidth
  const s = document.documentElement.style
  const under = (x0, x1, y1) => areas.reduce((m, a) => (a.left < x1 && a.left + a.width > x0 && a.top < y1 ? Math.max(m, a.top + a.height) : m), 0)
  const H = window.innerHeight
  s.setProperty('--top', under(W / 2 - 130, W / 2 + 130, H * 0.2) + 'px')
  s.setProperty('--right-top', under(W - (W < 640 ? 98 : 200), W, H * 0.2) + 'px')
  s.setProperty('--left-top', under(0, 130, H * 0.6) + 'px')
  // Windows stay clear of the toolbar and the chat too: narrower, beside them, or below them.
  const side = areas.reduce((m, a) => (a.left < 40 && a.top < H * 0.5 ? Math.max(m, a.left + a.width) : m), 0)
  const free = W - 2 * (side + 8)
  const beside = free < 560 && H <= 500 && W - side > 380
  const wide = free >= 560 ? Math.min(720, free) : 720
  s.setProperty('--win-w', wide + 'px')
  s.setProperty('--win-l', (beside ? side + 8 : 10) + 'px')
  s.setProperty('--win-t', (beside || free >= 560 ? 8 : under(0, W, H * 0.45) + 8) + 'px')
}
bloxity.onReservedAreas(reserve)

// --- Input ---------------------------------------------------------------------------------------------------
const canPlay = () => !windows.isOpen && !holds.size && !traveling && game.me.st === 'play'
installInput(() => (windows.isOpen && !windows.sticky ? windows.close() : bloxity.showMenu()), view.renderer.domElement, canPlay)
installTouch()
onAction((name, down) => {
  if (game.peace) {
    // The hub: look round, use the ring we stand in
    if (down && name === 'grab') useRing()
    else if (down && name === 'camera') toggleMode()
    return
  }
  if (game.fin && down) return game.skip()
  if (down && name === 'grab' && game.aimed?.stand) {
    const s = game.aimed.stand
    return act({ do: 'weapon', id: s.id })
  }
  if (down && (name === 'nuke' || name === 'blackhole')) return session.send('use', { id: name })
  if (down && name === 'claim') return claim()
  if (down && name === 'camera') return toggleMode()
  if (name === 'mouse') return hud.hintUsed('mouse')
  if (name === 'block' && down) hud.hintUsed('block')
  game.combat.press(name, down)
})
// PLAY, or standing on the pad of a door: always choose map, players and difficulty first, new players too.
function play(bay) {
  if (!game.profile || traveling || windows.isOpen || hud.hub.isWaiting) return
  const st = game.board.b[bay]?.st ?? 'free'
  session.send('bay', bay === undefined ? {} : { bay })
  if (st === 'free') windows.open('start')
}
function useRing() {
  const r = game.aimed?.ring
  const open = r?.id === 'event' ? view.house.event && ['event', ''] : r?.open
  if (!open || windows.isOpen || traveling) return
  hud.hub.used('use')
  if (open[1]) windows.tab = open[1]
  windows.open(open[0])
}
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.ctrlKey || e.metaKey || !{ KeyB: 1, KeyN: 1, KeyG: 1, KeyH: 1, KeyM: 1 }[e.code] || traveling) return
  if (e.code === 'KeyH') return game.peace || game.me.st !== 'play' || gym ? undefined : windows.open_ === 'leave' ? windows.close() : !windows.isOpen && windows.open('leave')
  const id = { KeyB: 'shop', KeyN: 'book', KeyG: 'star', KeyM: 'sound' }[e.code]
  windows.open_ === id ? windows.close() : !windows.isOpen && windows.open(id)
})
onModeChanged((m) => {
  if (view.shown) modeOf[game.peace ? 'hub' : 'fight'] = m
  if (game.avatar) game.avatar.show = !isFirstPerson()
  if (game.mine) game.ownModel(game.mine, !isFirstPerson() && game.me.hold === -1 ? game.me.weapon : '')
})

// --- Bloxity events ---------------------------------------------------------------------------------------------
bloxity.onBreak((on) => {
  audio.setPaused('ad', on)
  hold('ad', on)
  if (on) clearInput(), releaseLock()
})
document.addEventListener('visibilitychange', () => {
  hold('hidden', document.hidden)
  if (document.hidden) clearInput()
})
bloxity.onPointerLock((on) => !on && releaseLock())
bloxity.onRespawnRequest(() => (game.me.st === 'out' ? platform.mayReturn() && session.send('back') : game.peace ? session.send('reset') : placePlayer(game.layout.spawn.x, 0.02, game.layout.spawn.z, game.layout.spawn.a)))
bloxity.onEmote((id, on) => session.send('emote', { id, on }))
bloxity.onChat((m, text, seconds) => {
  // Which player said it: by account, then by name
  for (const [id, o] of game.others) if ((m.userId && String(m.userId) === o.info.uid) || m.username === o.info.name || m.displayName === o.info.name) return hud.chat(id, text, seconds)
})
const sendLook = () => (game.setAvatar(bloxity.myLook()), !session.offline && session.send('look', bloxity.myLook()))
bloxity.onAvatarChanged(sendLook)
bloxity.onProportionsChanged(sendLook)
let uid = null
bloxity.subscribeAuth((s) => {
  const now = s.user?._id ?? ''
  if (uid !== null && now !== uid) {
    if (!session.offline) session.send('identify', { token: bloxity.getToken() })
    sendLook()
  }
  if (s.ready) uid = now
})
// Knocked out: our own screen, never Bloxity's (it shows ads). The revive video is optional.
async function death(o) {
  bloxity.gameplay(false)
  const { button } = await import('./ui/dom.js')
  // A revive kept from an earlier video waits for the countdown like the normal button.
  if (o?.owed) return hud.reviveB.replaceChildren(button('bigb.vid', { text: 'USE YOUR SAVED REVIVE' }, () => platform.mayReturn() && session.send('owed')))
  if (!(await bloxity.canRevive()) || game.me.st !== 'out') return
  hud.reviveB.replaceChildren(button('bigb.vid', { text: '▶ GET BACK UP!' }, async () => {
    // From the start of the video until the server answers, the knockout screen stays away.
    const off = bloxity.onBreak((on) => on && hud.root.classList.add('watch'))
    const token = await bloxity.watchRevive()
    off()
    if (!token) return hud.root.classList.remove('watch'), hud.toast('No video right now. Try again later.')
    session.offline ? session.venue.revive('me') : session.send('revive', { token })
  }))
}

// --- Start ---------------------------------------------------------------------------------------------------------
createPlayerBody({
  land: (s) => {
    if (s > 4.5) game.traps.landed()
    audio.play('land', { gain: Math.min(0.9, s / 12) })
    view.fx.dust(player.position.x, player.position.y, player.position.z, 6, 0.7)
    game.hands.kick(0, -Math.min(1.4, s * 0.12))
  },
  jump: () => (audio.play('jump', { gain: 0.3 }), hud.hintUsed('jump'), hud.hub.used('jump')),
})
await new Promise((resolve) => {
  const off = bloxity.subscribeAuth((s) => s.ready && setTimeout(() => (off(), resolve())))
})
say('Opening the doors', 0.8)
game.setAvatar(bloxity.myLook())
const local = () => session.startLocal({ name: bloxity.displayName(), only: gym ? GYM : undefined })
function goOnline() {
  net = new Net(session, {
    // From the hello on, everything comes from the server; a practice game ends here.
    onHello: (h) => (session.attach(net), session.on('hello', h)),
    onState: (st) => {
      if (st === 'lost') hud.toast('Connection lost. Holding your place...')
      else if (st === 'back' || st === 'new') hud.toast('You are back!')
      else if (st === 'offline') local(), hud.toast('No server. You can keep fighting, but progress will not be saved.')
      else if (st === 'kicked') hud.toast('You are playing in another window.')
    },
  })
  return Promise.race([bloxity.friendIds(), new Promise((r) => setTimeout(r, 1200, []))]).then((f) => ((net.friends = f), net.connect(60_000)))
}
if (!gym && (DEV_SERVER || bloxity.canResolveServer())) {
  // A server may have to wake up first. After a few seconds the player starts in this browser and moves
  // over when it answers.
  const joined = goOnline().then(() => true, (err) => (console.warn('[net] no server', err?.message), false))
  const first = await Promise.race([joined, new Promise((r) => setTimeout(r, 8000, null))])
  if (!first) local()
  if (first === null) {
    hud.toast('Looking for other players. Progress starts counting when they are here.')
    joined.then((ok) => hud.toast(ok ? 'You are connected! Your count starts now.' : 'No server found. Progress will not be saved.'))
  }
} else local()
// Connected, but the server's first word about our place may still be on its way: the pictures start in
// the hub in any case.
if (!view.shown) enterPlace(gym ? 'gym' : 'hub')
say('Order up!', 1)

// The leaderboards on the hub's wall: read at most once a minute, and only while somebody is there.
let boardsAt = -1e9
async function boards() {
  if (!HUB_BOARDS || !game.peace || document.hidden || performance.now() - boardsAt < 60_000) return
  boardsAt = performance.now()
  const got = await Promise.all(Object.keys(BOARD_TITLES).map(async (id) => [id, await bloxity.topOf(id)]))
  if (got.every(([, l]) => !l)) return
  const say = (id, n) => (id === 'fastest' ? clock(n / 1000) : Math.round(n).toLocaleString('en-US'))
  view.places.get('hub')?.house?.boards(Object.fromEntries(got.map(([id, l]) => [id, (l ?? []).map((r) => ({ name: r.name, score: say(id, r.score) }))])))
}
setInterval(boards, 5000)
void boards()

let last = performance.now()
let frames = 0
view.renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, Math.max(0.0001, (now - last) / 1000))
  last = now
  tick(dt)
  if (++frames === 3) {
    boot.classList.add('out')
    setTimeout(() => boot.remove(), 500)
    bloxity.notifyFirstFrame()
    started = true
    signals()
  }
  // What is new, once, when the player stands in the hub and nothing else is going on
  if (frames > 60 && frames % 20 === 0 && !gym && game.peace && game.profile && !traveling && !holds.size && !windows.isOpen && !hud.hub.isWaiting && newsDue()) newsSeen(), windows.open('news')
  // The map grows a little every frame; faster while somebody waits at the door.
  if (frames > 12 && !view.isBuilt(next)) view.buildSome(traveling ? 40 : 3)
})
function tick(dt) {
  const dx = inputState.look.dx
  const dy = inputState.look.dy
  const w = holds.has('ad') || holds.has('hidden') ? 0.0001 : game.update(dt)
  stepPhysics(w)
  interpolate()
  updateCamera(view.camera, dt, { down: game.me.st === 'out', still: !canPlay() })
  view.camera.updateMatrixWorld()
  game.late(dt, w)
  view.light(dt, game.room, player.renderPosition, game.time)
  view.fx.update(w, view.camera, player.position)
  if (view.weather && Math.random() < dt * 14) {
    const p = player.position
    const c = { confetti: null, snow: '#ffffff', petals: '#ffb3d1' }[view.weather]
    view.fx.bit(p.x + (Math.random() - 0.5) * 9, 4.4, p.z + (Math.random() - 0.5) * 9, 0, -0.5, 0, 0.05, 0.005, 0.05, c ?? ['#ff4f8b', '#ffd23d', '#4ec3ff', '#6fe07a'][(Math.random() * 4) | 0], 5, 1)
  }
  // On a pad in front of a garage door for a moment: through it
  if (game.peace && !traveling && !windows.isOpen && !hud.hub.isWaiting) {
    const b = bayAt(player.position.x, player.position.z)
    if (!b) (onPad = false), (padT = 0)
    else if (!onPad && player.grounded && (padT += dt) > 0.45) (onPad = true), play(b.i)
  }
  const fp = isFirstPerson() && !game.fin && !game.peace
  const c = game.combat
  view.hands.update(w, { dx, dy, speed: Math.hypot(player.velocity.x, player.velocity.z), air: !player.grounded, block: c.block, charge: c.charge, chargeSide: 0, aimThrow: c.throwing, hide: game.me.st !== 'play' || !fp, dur: game.me.dur })
  hud.update(dt, game, view.camera, window.innerWidth, window.innerHeight)
  guide.update(dt, player.renderPosition, game.peace && !traveling && !windows.isOpen ? hud.guideTo : null, !game.peace && !windows.isOpen ? game.traps.path : null)
  if (game.peace && !hud.hub.learned) {
    // The key hints go away one by one, as soon as they were used.
    if (Math.hypot(player.velocity.x, player.velocity.z) > 2) hud.hub.used('move')
    if (Math.abs(dx) > 4 && inputState.device === 'mouse') hud.hub.used('look')
  }
  document.body.classList.toggle('full', game.me.power >= 100)
  document.body.classList.toggle('holding', !!c.held)
  document.body.classList.toggle('cangrab', !!game.aimed)
  view.render(dt, fp && view.hands.root.visible)
  if (!fps.classList.contains('hide')) fps.textContent = `${Math.round(view.frames.fps)} fps`
}
window.addEventListener('pagehide', bloxity.teardown)

// Walls, furniture, floor and stage as fixed boxes. Returns them, to switch them off with their place.
function buildColliders(L) {
  const all = []
  const addBox = (...b) => all.push(fixedBox(...b))
  const top = L.height ?? CEILING
  const [x0, z0, x1, z1] = L.bounds
  // High up in the tower there is no ground outside.
  if (L.drop) for (const r of L.rooms) addBox(r.x0 - 0.1, -1, r.z0 - 0.1, r.x1 + 0.1, 0, r.z1 + 0.1)
  else addBox(x0 - 4, -1, z0 - 4, x1 + 4, 0, z1 + 4)
  addBox(x0 - 4, top, z0 - 4, x1 + 4, top + 1, z1 + 4)
  for (const w of L.walls) for (const b of wallBoxes(w, top)) addBox(...b)
  // Over the low walls of a roof things and ragdolls fly out, players do not.
  for (const w of L.walls) if (w.h) all.push(w.axis === 'x' ? fixedBox(w.a, 0, w.at - 0.06, w.b, top, w.at + 0.06) : fixedBox(w.at - 0.06, 0, w.a, w.at + 0.06, top, w.b)), all.at(-1).setCollisionGroups(G.RAIL)
  // Glass, blinds and closed doors in the openings; the serving pass stays open for flying plates.
  for (const w of L.walls) for (const [a, b, kind, sill, lid] of w.gaps) {
    if (FREE_GAPS.includes(kind)) continue
    w.axis === 'x' ? addBox(a, sill, w.at - 0.05, b, lid, w.at + 0.05) : addBox(w.at - 0.05, sill, a, w.at + 0.05, lid, b)
  }
  for (const f of L.fix) {
    if (!f.solid || f.t === 'booth' || f.t === 'panicroom') continue
    const [w, d] = footprint(f)
    const y = f.y ?? 0
    addBox(f.x - w / 2, y, f.z - d / 2, f.x + w / 2, y + f.h, f.z + d / 2)
  }
  for (const f of L.fix) {
    if (f.t === 'booth') {
      for (const s of [-1, 1]) {
        const c = f.x + s * (f.w / 2 - 0.42)
        addBox(c - 0.42, 0, f.z - f.d / 2, c + 0.42, 0.5, f.z + f.d / 2)
        addBox(c + (s > 0 ? 0.12 : -0.4), 0, f.z - f.d / 2, c + (s > 0 ? 0.4 : -0.12), 1.15, f.z + f.d / 2)
      }
      addBox(f.x - 0.47, 0.68, f.z - f.d / 2 + 0.03, f.x + 0.47, 0.78, f.z + f.d / 2 - 0.03)
      addBox(f.x - 0.15, 0, f.z - 0.15, f.x + 0.15, 0.7, f.z + 0.15)
    } else if (f.t === 'panicroom') {
      addBox(f.x - f.w / 2 - 0.06, 0, f.z - f.d / 2, f.x - f.w / 2 + 0.06, f.h, f.z + f.d / 2)
      addBox(f.x - f.w / 2, 0, f.z + f.d / 2 - 0.06, f.x + f.w / 2, f.h, f.z + f.d / 2 + 0.06)
    } else if (f.t === 'cubicle') {
      addBox(f.x - f.w / 2, 0.2, f.z - f.d / 2 - 0.03, f.x + f.w / 2, f.h, f.z - f.d / 2 + 0.03)
      for (const s of [-1, 1]) addBox(f.x + f.w / 2 - 0.02, 0, f.z + s * 0.45 + (s > 0 ? 0 : -(f.d - 0.9) / 2), f.x + f.w / 2 + 0.05, f.h, f.z + s * 0.45 + (s > 0 ? (f.d - 0.9) / 2 : 0))
      if (f.n === 3) addBox(f.x - f.w / 2, 0.2, f.z + f.d / 2 - 0.03, f.x + f.w / 2, f.h, f.z + f.d / 2 + 0.03)
    } else if (f.t === 'riser') addBox(f.x - f.w / 2, f.y, f.z - f.d / 2, f.x + f.w / 2, f.y + f.h, f.z + f.d / 2)
    else if (f.t === 'pallet') addBox(f.x - f.w / 2, 0, f.z - f.d / 2, f.x + f.w / 2, f.h, f.z + f.d / 2)
    else if (f.t === 'frack' || f.t === 'rack') addBox(f.x - f.w / 2, 0.4, f.z - f.d / 2, f.x + f.w / 2, 0.42, f.z + f.d / 2)
  }
  for (const [x0, z0, x1, z1, h, fix] of L.raised ?? []) if (!fix) addBox(x0, 0, z0, x1, h, z1)
  for (const b of L.blocks ?? []) addBox(...b)
  return all
}
void PRICES, action, getYaw, view.stats
if (import.meta.env.DEV) (await import('./dev.js')).install({ game, view, session, hud, windows, audio, tick, travel, isTraveling: () => traveling })
