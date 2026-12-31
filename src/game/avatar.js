// A player seen from outside: everybody else, and yourself in finishers and third person. The full
// Bloxity look (platform character kit first, our own loader as the fallback), walking and fighting
// poses, platform walks and emotes. Offers `frame` like a ragdoll, so objects sit in the hand.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { PLAYER_DIMS, RIG_HEIGHT } from '../config.js'
import { buildDefaultCharacter, loadBaseCharacter } from '../avatar/character.js'
import { applyProportions, attachEquippedAccessories } from '../avatar/loader.js'
import { makeAnimator } from '../avatar/animator.js'
import { PlayerRig, PoseBuffer } from '../avatar/rig.js'
import { J } from '../dolls/parts.js'
import { CLASS_HAT, gearGeometry } from '../dolls/outfits.js'
import { model } from '../world/models.js'
import { COSMETICS } from '../shared/economy.js'
import { Kit, solidMaterial } from '../world/kit.js'
import { measure, tones } from './figures.js'

const D = Math.PI / 180
const rad = D
const Q = new THREE.Quaternion()
const Q2 = new THREE.Quaternion()
const E = new THREE.Euler()
const V = new THREE.Vector3()
// Upper-body poses over the walk: bone -> [x, y, z] degrees
const ACT = {
  jabR: { Spine1: [6, 34, 0], ArmR1: [-94, 0, 4], ArmR2: [-4], ArmL1: [-50, 0, 14], ArmL2: [-96] }, jabL: { Spine1: [6, -34, 0], ArmL1: [-94, 0, -4], ArmL2: [-4], ArmR1: [-50, 0, -14], ArmR2: [-96] },
  hard: { Spine1: [16, 50, 0], ArmR1: [-100, 0, 8], ArmR2: [0], ArmL1: [-20, 0, 26], ArmL2: [-90] }, upper: { Spine1: [-10, 30, 0], ArmR1: [-160, 0, 8], ArmR2: [-20], ArmL1: [-30, 0, 20], ArmL2: [-90] },
  swing: { Spine1: [22, 46, 0], ArmR1: [-70, 0, 26], ArmR2: [-10], ArmL1: [-64, 0, 14], ArmL2: [-24] }, windup: { Spine1: [-10, -46, 0], ArmR1: [-150, 0, -26], ArmR2: [-60], ArmL1: [-110, 0, -10], ArmL2: [-70] },
  over: { Spine1: [40, 0, 0], ArmR1: [-60, 0, -4], ArmR2: [-8], ArmL1: [-60, 0, 4], ArmL2: [-8] }, overW: { Spine1: [-18, 0, 0], ArmR1: [-172, 0, -8], ArmR2: [-30], ArmL1: [-172, 0, 8], ArmL2: [-30] },
  block: { Spine1: [12, 0, 0], ArmR1: [-86, 0, 12], ArmR2: [-112], ArmL1: [-86, 0, -12], ArmL2: [-112] }, hold: { ArmR1: [-40, 0, -10], ArmR2: [-70] }, carry: { ArmR1: [-168, 0, -12], ArmR2: [-16], ArmL1: [-168, 0, 12], ArmL2: [-16] },
  throw: { Spine1: [24, 40, 0], ArmR1: [-80, 0, 14], ArmR2: [0], ArmL1: [10, 0, 30] }, kick: { Spine1: [-26, 0, 0], LegR1: [-92, 0, 0], LegR2: [4], LegL1: [-70], LegL2: [40], ArmR1: [20, 0, -50], ArmL1: [20, 0, 50] },
  slam: { Spine1: [50, 0, 0], ArmR1: [-70, 0, 0], ArmL1: [-70, 0, 0], LegL1: [-40], LegR1: [-40], LegL2: [70], LegR2: [70] }, fight: { Spine1: [6, 12, 0], ArmL1: [-52, 0, 12], ArmL2: [-96], ArmR1: [-40, 0, -14], ArmR2: [-104] },
}
export const SWING_ACT = { jab: ['jabR', 'jabL'], upper: ['upper', 'upper'], hard: ['hard', 'hard'], kick: ['kick', 'kick'], shoulder: ['block', 'block'], shove: ['block', 'block'] }

// A hat bought here, else what the class wears
const hats = new Map()
function classHat(cls) {
  if (!hats.has(cls)) {
    const [id, tint] = CLASS_HAT[cls]
    hats.set(cls, new Kit().stamp(gearGeometry(id), { tint }).geometry())
  }
  return hats.get(cls)
}
export const hatOf = (eq) => (eq?.hat && eq.hat !== 'none' ? COSMETICS.hat[eq.hat]?.v : CLASS_HAT[eq?.cls] ? 'class:' + eq.cls : '') ?? ''
let emotes = null
const list = (url) => fetch(url).then((r) => r.json()).then((l) => new Map((Array.isArray(l) ? l : l.emotes ?? l.walks ?? l.items ?? []).map((e) => [String(e.id), e.clip ?? e]))).catch(() => new Map())
const emoteClip = async (id, api) => (await (emotes ??= list(`${api}/v1/avatar/emotes`))).get(String(id))
function sample(keys, t, out) {
  let i = 0
  while (i < keys.length - 1 && keys[i + 1][0] <= t) i++
  const a = keys[i]
  const b = keys[Math.min(i + 1, keys.length - 1)]
  let s = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0
  s = s * s * (3 - 2 * s)
  return out.set((a[1] + (b[1] - a[1]) * s) * rad, (a[2] + (b[2] - a[2]) * s) * rad, (a[3] + (b[3] - a[3]) * s) * rad, 'XYZ')
}
function freeTree(root) {
  root.traverse((o) => {
    if (!o.isMesh && !o.isSkinnedMesh) return
    if (!o.geometry.userData?.shared) o.geometry.dispose?.()
    o.skeleton?.dispose?.()
    for (const m of [].concat(o.material)) if (!m.userData?.shared && m !== solidMaterial()) m.map?.dispose?.(), m.dispose?.()
  })
  root.removeFromParent()
}

export class Avatar {
  // platform: { character, characterFor(equipped), apiUrl }
  // look undefined: the outfit comes later, with setLook (game.js loads them one at a time)
  constructor(scene, look, platform = {}) {
    this.platform = platform
    this.root = new THREE.Group()
    this.tilt = new THREE.Group()
    this.root.add(this.tilt)
    scene.add(this.root)
    this.pos = this.root.position
    this.yaw = 0
    this.scale = 1
    this.show = true
    this.far = false // drawn as a simple figure (figures.js)
    this.speed = 0
    this.air = false
    this.out = false
    this.down = 0
    this.act = null
    this.actT = 0
    this.pose = new PoseBuffer()
    this.want = new PoseBuffer()
    this.frame = { p: [], q: [] }
    for (const j of [J.foreR, J.head]) (this.frame.p[j] = new THREE.Vector3()), (this.frame.q[j] = new THREE.Quaternion())
    this.gen = 0
    this.wear(buildDefaultCharacter())
    if (look !== undefined) this.setLook(look)
  }
  wear(root) {
    if (this.model) this.handle?.dispose?.(), (this.handle = null), freeTree(this.model)
    this.model = root
    this.tilt.add(root)
    this.tone = tones(root)
    this.rig = new PlayerRig(root)
    this.anim = makeAnimator(root)
    this.bones = root.nodes ?? {}
    this.setHat(this.hat)
    this.clipBones = [...this.rig.bindings, ...['ArmL_Offset', 'ArmR_Offset'].map((n) => this.bones[n]).filter(Boolean).map((bone) => ({ bone, rest: bone.quaternion.clone() }))]
  }
  async setLook(look) {
    const mine = ++this.gen
    const dead = () => mine !== this.gen || this.dead
    try {
      const custom = look?.equipped?.characterId && (await this.platform.characterFor?.(look.equipped)?.catch?.(() => null))
      let m
      if (custom?.glbUrl) {
        const g = await new GLTFLoader().loadAsync(custom.glbUrl)
        m = cloneSkeleton(g.scene)
        m.nodes = {}
        m.traverse((o) => {
          if (o.name) m.nodes[o.name] = o
          if (o.isMesh) (o.castShadow = true), (o.frustumCulled = false)
        })
        m.scale.setScalar(PLAYER_DIMS.height / RIG_HEIGHT)
      } else {
        m = await loadBaseCharacter()
        measure(m)
        m.isRig = !!m.nodes.default_torso?.isSkinnedMesh
      }
      if (dead()) return freeTree(m)
      if (custom) return this.wear(m)
      const kit = this.platform.character
      if (look?.key && kit?.canDress?.(look.key)) {
        const h = await kit.dress({ THREE, GLTFLoader, root: m, outfitKey: look.key }).catch(() => null)
        if (dead()) return h?.dispose?.()
        if (h) return this.wear(m), (this.handle = h), this.setWalk(look)
      }
      await attachEquippedAccessories(m, look?.equipped)
      if (dead()) return freeTree(m)
      applyProportions(m, look?.proportions)
      this.wear(m)
      this.setWalk(look)
    } catch (err) {
      console.warn('[avatar] look failed, keeping the default body', err)
    }
  }
  async setWalk(look) {
    const id = look?.equipped?.walkId
    this.walk = null
    if (id && id !== '-1') this.walk = (await this.platform.walkFor?.(id))?.clip ?? null
  }
  // A hat bought with Cash in this game
  setHat(id) {
    this.hat = id
    this.hatMesh?.removeFromParent()
    this.hatMesh = null
    const g = { partyhat: () => gearGeometry('partyhat'), chefhat: () => gearGeometry('chefhat'), crown: () => gearGeometry('crown'), pot: () => model('pot').solid, santa: () => gearGeometry('santa') }[id] ?? (id?.startsWith('class:') ? () => classHat(id.slice(6)) : null)
    const head = this.bones?.Neck1
    if (!g || !head) return
    const m = (this.hatMesh = new THREE.Mesh(g(), solidMaterial()))
    m.geometry.userData.shared = true
    const k = RIG_HEIGHT / PLAYER_DIMS.height
    m.scale.setScalar(k * 1.02)
    if (id === 'pot') m.rotation.z = Math.PI, m.position.y = 0.52 * k
    // The avatar's head is a block of 1.6 x 1.62 units, wider than a ragdoll's: this gear is fitted to it.
    else if (id === 'santa' || id.startsWith('class:')) m.scale.set(4.3, 3.88, 4.3)
    else m.position.y = 0.02 * k
    m.castShadow = true
    head.add(m)
  }
  play(name, time = 0.3) {
    this.act = ACT[name] ?? null
    this.actT = time
    this.clip = null
  }
  swing(mv, hard, side) {
    const s = SWING_ACT[mv]
    if (s) this.play(s[side & 1], 0.26)
    else this.play('windup', 0.12), (this.next = [mv === 'over' ? 'over' : mv === 'throw' ? 'throw' : 'swing', 0.3])
  }
  async emote(id, on = true) {
    if (!on) return void (this.clip = null)
    const c = await emoteClip(id, this.platform.apiUrl).catch(() => null)
    if (c?.tracks && !this.dead) (this.clip = c), (this.clipT = 0)
  }
  update(dt) {
    this.root.visible = this.show && !this.far
    if (!this.show) return
    this.root.rotation.y = this.yaw
    this.down += ((this.out ? 1 : 0) - this.down) * (1 - Math.exp(-7 * dt))
    this.tilt.rotation.x = -this.down * 1.5
    this.tilt.position.y = this.down * 0.22
    this.anim.update(dt, { grounded: !this.air, speed: this.out ? 0 : this.speed, verticalVelocity: this.air ? 2 : 0, turn: 0 })
    if (this.clip && this.speed > 0.6) this.clip = null
    // Bloxity walks are made at one stride a second: they play only while walking, faster with speed.
    const pace = this.speed > 0.3 && this.speed < 5.4 && !this.air && !this.out ? 1 : 0
    this.walkW = (this.walkW ?? 0) + (pace - (this.walkW ?? 0)) * (1 - Math.exp(-14 * dt))
    if (this.walk?.tracks && this.walkW > 0.02) this.overlay(this.walk, (this.walkT = (this.walkT ?? 0) + dt * (this.speed / 2.4)), this.walkW)
    // Fighting poses over the walk
    if (this.actT > 0 && (this.actT -= dt) <= 0) {
      if (this.next) this.play(...this.next), (this.next = null)
      else this.act = null
    }
    const def = this.act ?? (this.block ? ACT.block : this.heavy ? ACT.carry : this.armed ? ACT.hold : this.hot > 0 ? ACT.fight : null)
    if (this.hot > 0) this.hot -= dt
    this.w = (this.w ?? 0) + ((def ? 1 : 0) - (this.w ?? 0)) * (1 - Math.exp(-(this.act ? 30 : 12) * dt))
    if (def) {
      this.want.reset()
      for (const b in def) this.want.set(b, (def[b][0] ?? 0) * D, (def[b][1] ?? 0) * D, (def[b][2] ?? 0) * D)
      this.pose.lerpBetween(this.pose, this.want, 1 - Math.exp(-(this.act ? 32 : 14) * dt))
      this.lastDef = def
    }
    if (this.w > 0.02 && this.lastDef) for (const b of this.rig.bindings) {
      if (!this.lastDef[b.bone.name]) continue
      const p = this.pose.rotations
      Q.setFromAxisAngle(b.axisX, p[b.index]).premultiply(Q2.setFromAxisAngle(b.axisY, p[b.index + 1])).premultiply(Q2.setFromAxisAngle(b.axisZ, p[b.index + 2])).multiply(b.rest)
      b.bone.quaternion.slerp(Q, this.w)
    }
    if (this.clip) {
      this.clipT += dt
      const c = this.clip
      if (this.clipT > (c.loop ? Math.max(c.len * 3, 6) : c.len)) this.clip = null
      else this.overlay(c, c.loop ? this.clipT % c.len : this.clipT, Math.min(1, this.clipT * 8))
    }
    this.root.updateMatrixWorld(true)
    const hand = this.bones.ArmR2 ?? this.bones.ArmR1
    if (hand) {
      hand.getWorldPosition(this.frame.p[J.foreR])
      // Our own hand frame: along the forearm, so held things sit like on a ragdoll
      const el = (this.bones.ArmR1 ?? hand).getWorldPosition(V)
      const dir = V.subVectors(el, this.frame.p[J.foreR]).normalize()
      this.frame.q[J.foreR].setFromUnitVectors(UP, dir)
    }
    this.bones.Neck1?.getWorldPosition(this.frame.p[J.head])
    this.frame.q[J.head].copy(this.root.quaternion)
  }
  overlay(c, t, w) {
    const time = c.loop ? t % c.len : Math.min(t, c.len)
    for (const b of this.clipBones) {
      const keys = c.tracks[b.bone.name]
      if (!keys?.length) continue
      b.bone.quaternion.slerp(Q.copy(b.rest).multiply(Q2.setFromEuler(sample(keys, time, E))), w)
    }
  }
  dispose() {
    this.dead = true
    this.gen++
    this.handle?.dispose?.()
    freeTree(this.root)
  }
}
const UP = new THREE.Vector3(0, 1, 0)
