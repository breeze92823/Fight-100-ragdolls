// The Bloxity (Legion) SDK facade. Every SDK call goes through here. Nothing
// here may throw when the SDK is missing: a blocked sdk.bloxity.io leaves the
// game fully playable on the default avatar and keyboard controls.
// Docs: https://docs.bloxity.io/#html5
import { GAME_SLUG, GAME_TITLE, SETTINGS, DEV_MODE, coerceSetting } from './config.js'
import { boxityEnv } from './env.js'

export function sdk() {
  if (DEV_MODE) return null
  return (typeof window !== 'undefined' && window.Legion && window.Legion.SDK) || null
}

// --- State --------------------------------------------------------------
export const settings = {}
for (const key of Object.keys(SETTINGS)) settings[key] = coerceSetting(key, SETTINGS[key].def)

// `user` is only written from onUserChanged (re-reading getUser()). `ready`
// flips once auth has settled so the signed-in avatar load isn't pre-empted.
export const authState = { ready: false, user: null, guest: null }

let latestEquipped = null
let latestProportions = null
const avatarListeners = new Set()
const proportionListeners = new Set()
const authListeners = new Set()
const settingListeners = new Set()
const respawnListeners = new Set()
const emoteListeners = new Set()
const chatListeners = new Set()
const breakListeners = new Set()
const lockListeners = new Set()
let inBreak = false

// The boards of src/platform/reports.ts on the server; defining them shows the trophy button.
const BOARDS = [
  { id: 'kos', label: 'Total knockouts', order: 'desc', mode: 'best', format: 'number', reset: 'none' },
  { id: 'teeth', label: 'Teeth knocked out', order: 'desc', mode: 'best', format: 'number', reset: 'none' },
  { id: 'fastest', label: 'Fastest full clear', order: 'asc', mode: 'best', format: 'time', reset: 'none' },
  { id: 'week', label: 'Knockouts this week', order: 'desc', mode: 'sum', format: 'number', reset: 'weekly' },
]
const unsubscribers = []
const quiet = (fn) => {
  try {
    return fn()
  } catch (err) {
    console.warn('[bloxity]', err?.message ?? err)
    return undefined
  }
}

function emit(listeners, ...args) {
  for (const fn of listeners) {
    try {
      fn(...args)
    } catch (err) {
      console.warn('[bloxity] listener threw', err)
    }
  }
}

// Fires on any customizer change (may fire twice: optimistic, then confirmed;
// keep handlers idempotent). Each returns an unsubscribe.
export function onAvatarChanged(fn) {
  avatarListeners.add(fn)
  return () => avatarListeners.delete(fn)
}
export function onProportionsChanged(fn) {
  proportionListeners.add(fn)
  return () => proportionListeners.delete(fn)
}
export function subscribeAuth(fn) {
  authListeners.add(fn)
  fn(authState)
  return () => authListeners.delete(fn)
}
// fn(key, value) on every change of a SETTINGS key (already coerced).
export function onSetting(fn) {
  settingListeners.add(fn)
  return () => settingListeners.delete(fn)
}
const listener = (set) => (fn) => {
  set.add(fn)
  return () => set.delete(fn)
}
// fn(emoteId): the player picked an emote in the portal's wheel.
export const onEmote = listener(emoteListeners)
// fn(state): the portal took or gave back the pointer.
export const onPointerLock = listener(lockListeners)
// fn(message, bubbleText, seconds): a chat message in this room, already filtered and verified.
export const onChat = listener(chatListeners)
// fn(on): an ad break starts / ends. The game pauses and falls silent.
export const onBreak = listener(breakListeners)
// The portal's own pause-menu "Respawn" button.
export function onRespawnRequest(fn) {
  respawnListeners.add(fn)
  return () => respawnListeners.delete(fn)
}

// --- Auth ---------------------------------------------------------------
// The SDK fires onUserChanged immediately with a null user, then again once the
// portal handshake answers; a null user only settles auth after a grace period.
const GUEST_SETTLE_MS = 1500
let settleTimer = null

function settleAuth() {
  settleTimer = null
  if (authState.ready) return
  authState.ready = true
  emit(authListeners, authState)
}

function onUser() {
  const SDK = sdk()
  const user = SDK ? SDK.auth.getUser() : null
  latestEquipped = null // a different account's equip event must not linger
  latestProportions = null

  if (user || authState.ready) {
    if (settleTimer) clearTimeout(settleTimer)
    settleTimer = null
    authState.ready = true
  } else if (!settleTimer) {
    settleTimer = setTimeout(settleAuth, GUEST_SETTLE_MS)
  }
  authState.user = user
  try {
    authState.guest = user || typeof SDK.auth.getGuest !== 'function' ? null : SDK.auth.getGuest()
  } catch {
    authState.guest = null
  }
  emit(authListeners, authState)
}

// Name for the HUD badge.
export function displayName() {
  const u = authState.user
  if (u) return u.displayName || u.username || u.name || 'Player'
  const g = authState.guest
  if (g) return g.displayName || g.username || g.name || 'Guest'
  return sdk() ? 'Guest' : 'Offline'
}

// --- Init ---------------------------------------------------------------
let initialised = false

export function init() {
  if (initialised) return
  initialised = true

  const SDK = sdk()
  if (!SDK) {
    if (DEV_MODE) console.info('[bloxity] VITE_DEV_MODE=true: skipping SDK/CDN, running on the default avatar')
    else console.info('[bloxity] SDK not loaded: running offline on the default avatar')
    authState.ready = true
    emit(authListeners, authState)
    return
  }

  try {
    SDK.init({ gameSlug: GAME_SLUG })
    // Capabilities and boards are announced right after init, before anything loads.
    quiet(() => SDK.game.registerFeature?.('emotes'))
    quiet(() => SDK.game.registerFeature?.('walks'))
    quiet(() => SDK.leaderboard?.define?.(BOARDS))
    quiet(() => SDK.ads?.declareScreens?.({ menu: { slots: [{ position: 'middle-right', sizes: ['160x600', '300x250'] }] }, lobby: {}, results: {}, panel: {}, gameplay: {} })) // menu = the hub, lobby = waiting at a door; gameplay banners stay off
    quiet(() => unsubscribers.push(SDK.ads?.onBreakStart?.(() => ((inBreak = true), emit(breakListeners, true))), SDK.ads?.onBreakEnd?.(() => ((inBreak = false), emit(breakListeners, false)))))
    quiet(() => unsubscribers.push(SDK.chat?.onMessage?.((m) => emit(chatListeners, m, SDK.chat.bubbleText?.(m) ?? m.text, SDK.chat.bubbleSeconds ?? 4))))
    SDK.game.loadingStep(`Loading ${GAME_TITLE}`)

    for (const key of Object.keys(SETTINGS)) {
      const off = SDK.settings.listen(key, (raw) => {
        const next = coerceSetting(key, raw)
        if (settings[key] === next) return
        settings[key] = next
        emit(settingListeners, key, next)
      })
      if (typeof off === 'function') unsubscribers.push(off)
    }
    SDK.settings.triggerAll?.()

    unsubscribers.push(SDK.auth.onUserChanged(onUser))

    if (typeof SDK.avatar?.onAvatarChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onAvatarChanged((equipped) => {
          // The event payload wins over getEquipped(), which can lag the event.
          if (equipped && typeof equipped === 'object') latestEquipped = equipped
          emit(avatarListeners)
        }),
      )
    }
    if (typeof SDK.avatar?.onProportionsChanged === 'function') {
      unsubscribers.push(
        SDK.avatar.onProportionsChanged((proportions) => {
          if (proportions && typeof proportions === 'object') latestProportions = proportions
          emit(proportionListeners)
        }),
      )
    }

    unsubscribers.push(
      SDK.player.onEvent((event, data) => {
        if (event === 'respawn_request') emit(respawnListeners)
        else if (event === 'play_emote' && data) emit(emoteListeners, String(data), true)
        else if (event === 'stop_emote') emit(emoteListeners, '', false)
        else if (event === 'pointer_lock_changed') emit(lockListeners, data === true || data === 'true')
      }),
    )

    SDK.game.loadingStep('Setting the tables')
  } catch (err) {
    console.warn('[bloxity] init failed; running without the SDK', err)
    authState.ready = true
    emit(authListeners, authState)
  }
}

export function loadingStep(text) {
  try {
    sdk()?.game.loadingStep(text)
  } catch {
    // Non-fatal.
  }
}

let loaded = false

// Call once the first scene has rendered: lifts the portal's loading screen, exactly once.
export function notifyFirstFrame() {
  if (loaded) return
  loaded = true
  const SDK = sdk()
  if (!SDK) return
  try {
    SDK.game.loadingEnd()
    if (playing) SDK.game.gameplayStart()
  } catch {
    // Non-fatal.
  }
}

let playing = false
export function gameplay(on) {
  if (playing === on) return
  playing = on
  if (loaded) quiet(() => (on ? sdk()?.game.gameplayStart() : sdk()?.game.gameplayEnd()))
}

export function teardown() {
  for (const off of unsubscribers.splice(0)) {
    try {
      off?.()
    } catch {
      // Tearing down anyway.
    }
  }
  try {
    sdk()?.game.gameplayEnd()
  } catch {
    // Non-fatal.
  }
}

// --- Avatar accessors (null when the SDK is unavailable or the call throws) ---
export function getEquippedAvatar() {
  if (latestEquipped) return latestEquipped
  try {
    return sdk()?.avatar.getEquipped() ?? null
  } catch {
    return null
  }
}

// { height, shoulderWidth, armLength, legOffsetX, torsoScaleX, neckHeight,
// headScale }, normalised around 1.0; loader.js applyProportions() consumes it.
export function getProportions() {
  try {
    const current = sdk()?.avatar.getProportions()
    return latestProportions ? { ...current, ...latestProportions } : current ?? null
  } catch {
    return latestProportions
  }
}

// --- Game server ------------------------------------------------------
// Bloxity hosting has no fixed socket URL: the matchmaker picks a pod with room (or wakes one) and
// the SDK returns its endpoint (the dev channel reaches the dev backend, prod the prod one). Each
// endpoint is pinned to one pod, so net.js builds a new Client per resolve.
export function canResolveServer() {
  try {
    return typeof sdk()?.net?.resolveEndpoint === 'function'
  } catch {
    return false
  }
}
// { endpoint, relayRoomId }: relayRoomId is the matchmaker relay pinning the pod (the endpoint is
// {playUrl}/v1/ws/<relayRoomId>). Rejects (net.js retries with backoff) when the matchmaker can't answer.
export async function resolveServerEndpoint(userId) {
  const { endpoint, roomId, cold } = await sdk().net.resolveEndpoint(GAME_SLUG, userId ? { userId } : undefined)
  if (cold) console.info('[net] waking up a server...')
  return { endpoint, relayRoomId: roomId }
}

// The ?roomId= the page was opened with: the game page's Open Rooms Join button (a bare Colyseus
// room id) or a friend invite (what updateRoom() reported: "<relayRoomId>~<colyseusRoomId>").
export function launchRoomId() {
  try {
    return new URLSearchParams(location.search).get('roomId') || ''
  } catch {
    return ''
  }
}

// Where a launch room lives: { endpoint, roomId, relayRoomId }, or null when it is gone, full or
// can't be found. A bare id needs the matchmaker's cross-pod directory (a plain joinById through
// any relay would usually land on another pod); a relay~room id is joined through its relay.
export async function locateRoom(id) {
  const { playUrl } = boxityEnv()
  if (!id) return null
  const base = playUrl.replace(/\/$/, '')
  const [relay, roomId] = id.includes('~') ? id.split('~', 2) : ['', id]
  if (relay) return { endpoint: `${base.replace(/^http/i, 'ws')}/v1/ws/${encodeURIComponent(relay)}`, roomId, relayRoomId: relay }
  const res = await fetch(`${base}/v1/dir/${encodeURIComponent(GAME_SLUG)}/list`)
  const rooms = res.ok ? (await res.json())?.rooms ?? [] : []
  const r = rooms.find((r) => r.colyseusRoomId === roomId && !r.locked && r.players < r.maxPlayers)
  return r ? { endpoint: r.joinUrl, roomId: r.colyseusRoomId, relayRoomId: r.relayRoomId } : null
}

// Reports the room this player is in ('' = not in a joinable room), so the portal's friend invites
// land in it.
export function updateRoom(roomId) {
  try {
    sdk()?.game?.updateRoom?.(roomId)
  } catch {
    // Ignore.
  }
}

// The first places of a board: [{ name, score }], or null when nobody can answer.
export async function topOf(board, limit = 8) {
  try {
    const s = await sdk()?.leaderboard?.getTop?.(board, { limit })
    return Array.isArray(s?.rows) ? s.rows.map((r) => ({ name: String(r.displayName || r.username || 'Player').slice(0, 20), score: Number(r.score) || 0 })) : null
  } catch {
    return null
  }
}

// --- Portal -----------------------------------------------------------
export function showMenu() {
  try {
    sdk()?.portal.showMenu(true)
  } catch {
    // Ignore.
  }
}

// Where Boxity draws its own controls over the game: the toolbar in the top-left corner and
// the chat feed under it, as [{ id, left, top, width, height }] in CSS px. fn runs now and on
// every change (resize, toolbar change). Without the SDK (dev mode, blocked CDN) it gets the
// default footprint the SDK itself assumes until the portal reports, so the HUD is laid out
// the same everywhere. Returns an unsubscribe.
export function onReservedAreas(fn) {
  try {
    const off = sdk()?.ui?.onReservedAreasChange?.((areas) => fn(Array.isArray(areas) ? areas : []))
    if (typeof off === 'function') return off
  } catch {
    // Fall back to the estimate below.
  }
  const update = () => fn(estimatedReservedAreas(window.innerWidth, window.innerHeight))
  window.addEventListener('resize', update)
  update()
  return () => window.removeEventListener('resize', update)
}

// The SDK's estimate (legion-sdk ui.estimatedAreas): an 8 px margin round one row of buttons,
// the whole width on narrow phones, and the chat feed under it.
function estimatedReservedAreas(w, h) {
  const compact = w < 640 || h <= 500
  const toolbarHeight = 16 + (w < 640 ? 32 : w < 768 ? 40 : 44)
  const chatWidth = compact ? Math.min(w * 0.7, 260) : Math.min(w * 0.8, 360)
  return [
    { id: 'toolbar', left: 0, top: 0, width: Math.min(w, w < 480 ? w : 330), height: toolbarHeight },
    { id: 'chat', left: 0, top: toolbarHeight, width: Math.round(chatWidth + 8), height: compact ? 140 : 180 },
  ]
}

export function requestFullscreen(on) {
  try {
    const SDK = sdk()
    if (!SDK) return
    if (on) SDK.portal.requestFullscreen()
    else SDK.portal.exitFullscreen()
  } catch {
    // Ignore.
  }
}

// --- Who I am, for the game server --------------------------------------------------------------
export function getToken() {
  return quiet(() => sdk()?.auth.getToken()) || ''
}
// The look other players draw: the platform's outfit key plus the plain ids as the fallback.
export function myLook() {
  return quiet(() => {
    const SDK = sdk()
    if (!SDK) return null
    return { key: SDK.avatar.getOutfitKey?.() ?? '', equipped: authState.user ? getEquippedAvatar() : null, proportions: authState.user ? getProportions() : null }
  }) ?? null
}
export const avatarPlatform = {
  get character() {
    return quiet(() => sdk()?.character)
  },
  characterFor: async (equipped) => sdk()?.avatar.getCharacterFor?.(equipped) ?? null,
  get apiUrl() {
    return boxityEnv().apiUrl
  },
  // The walk somebody chose on Bloxity: { id, name, clip } or null for the game's own.
  walkFor: async (id) => {
    try {
      return (await sdk()?.avatar.getWalkById?.(id)) ?? null
    } catch {
      return null
    }
  },
}
export async function friendIds() {
  try {
    return ((await sdk()?.social.getFriends()) ?? []).map((f) => String(f._id)).slice(0, 100)
  } catch {
    return []
  }
}
// "Someone joined" toasts, drawn by the portal.
export const playerJoined = (name) => quiet(() => sdk()?.game.playerJoined?.(name))

// A game that makes its own private rooms is only needed off the matchmaker; hosted games get this
// from Bloxity. See "Play with friends" in the docs.
export const wantsPrivateRoom = () => false

// --- Screens, death and videos ---------------------------------------------------------------------
let screenNow = ''
// skip: banner positions the game needs for itself on this screen.
export function screen(type, skip) {
  if (screenNow === type) return
  screenNow = type
  quiet(() => (skip ? sdk()?.ads?.screen?.(type, { skip }) : sdk()?.ads?.screen?.(type)))
}
export const isBreak = () => inBreak

// { onCountdown(fn), respawn() } or null outside Bloxity.
export function deathShow() {
  return quiet(() => sdk()?.deathScreen?.show?.()) ?? null
}
export const deathHide = () => quiet(() => sdk()?.deathScreen?.hide?.())

let revivesUsed = 0
export const newRun = () => (revivesUsed = 0)
// What Bloxity's admins allow right now: revives, video items, popup. Never hard-code any of it.
export const videoConfig = async () => {
  try {
    return (await sdk()?.videoRewards?.getConfig?.()) ?? null
  } catch {
    return null
  }
}
export const adsReady = () => quiet(() => sdk()?.ads?.isAvailable?.()) === true
export async function canRevive() {
  if (!adsReady()) return false
  const c = await videoConfig()
  return c?.revive?.enabled !== false && revivesUsed < (c?.revive?.perRun ?? 1)
}
// Plays the revive video. Resolves to the reward token, or null when no video counted.
export async function watchRevive() {
  const r = await Promise.resolve(quiet(() => sdk()?.videoRewards?.watchRevive?.())).catch(() => null)
  if (r?.status !== 'completed' || !r.rewardToken) return null
  revivesUsed++
  return r.rewardToken
}
export async function watchItem(id) {
  const r = await Promise.resolve(quiet(() => sdk()?.videoRewards?.watchItem?.(id))).catch(() => null)
  return r ?? { status: 'error' }
}
// A rewarded video for one of our own rewards (placement: lowercase, digits, hyphens). Resolves to the
// token for the server, or null when no video counted.
export async function watchReward(placement) {
  const r = await Promise.resolve(quiet(() => sdk()?.ads?.showRewarded?.(placement))).catch(() => null)
  return r?.status === 'completed' && r.rewardToken ? r.rewardToken : null
}
// Bloxity decides how often the offer popup may show; true counts as one shown.
export async function takePopupTurn() {
  const r = await Promise.resolve(quiet(() => sdk()?.videoRewards?.takePopupTurn?.())).catch(() => false)
  return r === true
}
export const popupDismissed = () => quiet(() => sdk()?.videoRewards?.popupDismissed?.())
