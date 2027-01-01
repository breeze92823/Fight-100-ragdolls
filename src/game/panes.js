// What breakable panels look, sound and feel like (rules: shared/panes.js): glass, cracks, splinters left
// in the frame, the shutter, and the small parachutes of those who went out of a window.
import { BatchedMesh, Matrix4, Quaternion, Vector3 } from 'three'
import * as audio from '../audio/audio.js'
import { camKick, camShake } from '../camera.js'
import { addBox, G, world } from '../engine/physics.js'
import { player } from '../player.js'
import { crossing, PANE, paneDamage, panesOf } from '../shared/panes.js'
import { batchMaterial, Kit } from '../world/kit.js'

const H = Math.PI / 2
const ZERO = new Matrix4().makeScale(0, 0, 0)
const Y = new Vector3(0, 1, 0)
const m = new Matrix4()
const q = new Quaternion()
const v = new Vector3()
const s = new Vector3()
const MOST = 12 // panels on one floor
const CHUTES = 4
// A panel is one metre wide and high here, its foot in the middle of the origin; it is stretched into place.
const CRACKS = [[0.5, 0.52, 0.1, 0.95], [0.5, 0.52, 0.02, 0.4], [0.5, 0.52, 0.3, 0.05], [0.5, 0.52, 0.86, 0.02], [0.5, 0.52, 0.98, 0.62], [0.5, 0.52, 0.72, 0.98], [0.25, 0.3, 0.62, 0.22], [0.25, 0.3, 0.14, 0.55], [0.72, 0.78, 0.9, 0.5], [0.72, 0.78, 0.38, 0.86], [0.66, 0.2, 0.92, 0.3]]
const MODELS = {
  glass: ['clear', (k) => k.box(1, 1, 0.5, '#cfeefc', { y: 0.5, r: 0.002, clear: true, thin: true, gloss: 1 })],
  cracked: ['clear', (k) => {
    k.box(1, 1, 0.5, '#e4f6ff', { y: 0.5, r: 0.002, clear: true, thin: true, gloss: 1 })
    for (const z of [-0.3, 0.3]) for (const [a, b, c, d] of CRACKS) k.rod([a - 0.5, b, z], [c - 0.5, d, z], 0.0045, '#ffffff', { clear: true, seg: 4 })
  }],
  shards: ['solid', (k) => {
    for (let i = 0; i < 12; i++) {
      const u = ((i * 37) % 100) / 100 - 0.5
      const top = i % 2
      k.cone(0.035 + (i % 3) * 0.012, 0.07 + ((i * 13) % 7) * 0.014, '#d8f3ff', { x: u, y: top ? 0.97 : 0.03, rx: top ? Math.PI : 0, s: [1, 1, 0.6], seg: 4, gloss: 1 })
    }
  }],
  shutter: ['solid', (k) => {
    for (let i = 0; i < 12; i++) k.box(1, 0.078, 0.8, i % 2 ? '#8b97a5' : '#9aa6b4', { y: (i + 0.5) / 12, r: 0.01, gloss: 0.5 })
    k.box(0.3, 0.05, 1, '#ffd23d', { y: 0.5, r: 0.005 })
  }],
  chute: ['solid', (k) => {
    k.ball(1, '#ff5a4f', { cut: 0.5, s: [1, 0.7, 1], seg: 14 })
    for (let i = 0; i < 6; i++) k.rod([Math.sin(i * 1.05) * 0.95, 0.02, Math.cos(i * 1.05) * 0.95], [0, -1.5, 0], 0.012, '#ffffff', { seg: 4 })
    k.ball(0.16, '#ffffff', { y: 0.7, s: [1, 0.5, 1], seg: 8 })
  }],
}

export class PaneView {
  constructor(game) {
    this.g = game
    const make = (which, n) => {
      const ids = Object.keys(MODELS).filter((id) => MODELS[id][0] === which)
      const geos = ids.map((id) => {
        const k = new Kit()
        MODELS[id][1](k)
        return k.geometry(which)
      })
      const sum = (f) => geos.reduce((a, g) => a + f(g), 0)
      const mesh = new BatchedMesh(n, sum((g) => g.attributes.position.count), sum((g) => g.index.count), batchMaterial('panes', which === 'clear'))
      mesh.frustumCulled = mesh.sortObjects = false
      const geo = Object.fromEntries(ids.map((id, i) => [id, mesh.addGeometry(geos[i])]))
      const first = geo[ids[0]]
      const inst = Array.from({ length: n }, () => mesh.addInstance(first))
      inst.forEach((i) => (mesh.setMatrixAt(i, ZERO), mesh.setVisibleAt(i, false)))
      mesh.visible = false
      game.scene.add(mesh)
      return { mesh, geo, inst }
    }
    this.clear_ = make('clear', MOST)
    this.clear_.mesh.renderOrder = 4
    this.solid = make('solid', MOST + CHUTES)
    this.list = []
    this.falls = []
  }
  setLayout(layout) {
    if (this.layout === layout) return
    for (const P of this.list) for (const c of [P.box, P.rail]) c && world.removeCollider(c, false)
    this.layout = layout
    this.list = panesOf(layout.walls).map((d) => {
      const box = (t, o) => (d.axis === 'x' ? addBox(d.a, o.y0, d.at - t, d.b, d.top, d.at + t, o) : addBox(d.at - t, o.y0, d.a, d.at + t, d.top, d.b, o))
      // Players never fall out: a rail only they can feel
      const rail = d.out ? box(0.06, { y0: 0 }) : null
      rail?.setCollisionGroups(G.RAIL)
      return { d, s: 0, hp: PANE.hp, box: box(0.05, { y0: d.sill }), rail }
    })
  }
  clear() {
    for (const P of this.list) P.box.setEnabled(false), P.rail?.setEnabled(false)
    this.clear_.mesh.visible = this.solid.mesh.visible = false
    this.falls = []
  }
  world(w) {
    this.setLayout(this.g.layout)
    const on = this.list.length > 0
    this.clear_.mesh.visible = this.solid.mesh.visible = on
    if (!on) return
    this.list.forEach((P, i) => {
      P.rail?.setEnabled(true)
      this.set(P, ...(w?.[i] ?? [0, PANE.hp]))
    })
    for (let i = 0; i < CHUTES; i++) this.solid.mesh.setVisibleAt(this.solid.inst[MOST + i], false)
  }
  set(P, st, hp) {
    P.s = st
    P.hp = hp
    P.box.setEnabled(st !== 2)
    const { d } = P
    const i = d.i
    m.compose(v.set(d.x, d.sill, d.z), q.setFromAxisAngle(Y, d.axis === 'x' ? 0 : H), s.set(d.w, d.top - d.sill, 0.05))
    const put = (set, id, on) => {
      const k = set.inst[i]
      set.mesh.setVisibleAt(k, on)
      if (on) set.mesh.setGeometryIdAt(k, set.geo[id]), set.mesh.setMatrixAt(k, m)
    }
    put(this.clear_, st ? 'cracked' : 'glass', st < 2)
    put(this.solid, st === 2 ? 'shards' : 'shutter', st > 1)
  }
  shatter(P, mine) {
    const F = this.g.fx
    const { d } = P
    const far = Math.hypot(d.x - player.position.x, d.z - player.position.z)
    audio.breakSound('glass', v.set(d.x, 1.4, d.z), 1)
    if (far < 26) for (let i = 0; i < 5; i++) {
      const u = (i - 2) * (d.w / 5)
      F.shatter(v.set(d.x + (d.axis === 'x' ? u : 0), 0.7 + (i % 3) * 0.6, d.z + (d.axis === 'x' ? 0 : u)), 'glass', [0.5, 0.7, 0.1], 1.2)
    }
    if (mine) camShake(0.3), camKick(0.2)
  }
  e_pane(n) {
    const P = this.list[n.i]
    if (!P) return
    const was = P.s
    this.set(P, n.s, n.hp)
    const at = v.set(P.d.x, 1.4, P.d.z)
    if (n.k === 'break' && was !== 2) this.shatter(P, n.by === this.g.id)
    else if (n.k === 'crack') audio.play('b_glass', { at, gain: 0.6, rate: 1.4 }), this.g.fx.sparks(at, 6, '#ffffff')
    else if (n.k === 'shutter') audio.play('shutter', { at, gain: 0.8 })
  }
  // The nearest panel a swing reaches
  near(p, r) {
    for (const P of this.list) {
      const { d } = P
      const [along, off] = d.axis === 'x' ? [p.x, p.z - d.at] : [p.z, p.x - d.at]
      if (P.s < 2 && along > d.a && along < d.b && Math.abs(off) < r && p.y > d.sill - 0.2 && p.y < d.top + 0.2) return P
    }
    return null
  }
  // Called before every physics tick for a thing of ours in the air: what is strong enough goes through.
  flying(t, dt) {
    const l = t.b.linvel()
    const k = dt * 2.5 + 0.35 / (Math.hypot(l.x, l.z) || 1)
    const c = crossing(this.list, t.p.x, t.p.z, t.p.x + l.x * k, t.p.z + l.z * k)
    if (!c || c.P.s > 1 || t.paneT === c.P || t.p.y > c.P.d.top + 0.2) return
    t.paneT = c.P
    this.g.send('pane', { i: c.P.d.i, o: t.id })
    const dmg = paneDamage(t.t, true)
    if (c.P.hp <= dmg) this.set(c.P, 2, 0), this.shatter(c.P, true)
  }
  // Out of the window: he drops past the clouds, then a small parachute opens.
  e_fall({ e }) {
    const d = this.g.dolls.get(e)
    if (!d) return
    audio.play('scream' + (e % 4), { at: d.pos, group: 'voice', gain: 1, rate: 0.9 })
    if (!d.rag) return
    d.falling = true
    d.rag.land = null
    if (!this.layout.drop) {
      // Street level: off the awning, into the laundry cart
      const c = d.rag.bodies[0].linvel()
      const l = Math.hypot(c.x, c.z) || 1
      return void this.g.later(0.35, () => d.rag && (d.rag.carry((c.x / l) * 5, 6, (c.z / l) * 5), audio.play('boing', { at: d.pos, rate: 0.8 })))
    }
    this.falls = this.falls.filter((f) => f.d !== d).slice(-CHUTES + 1)
    this.falls.push({ d, t: 0, open: false })
  }
  e_edge({ e, i }) {
    const d = this.g.dolls.get(e)
    const P = this.list[i]
    if (!d || !P) return
    this.g.hud.pop('HE HOLDS ON!', 'blue')
    audio.play('boing', { at: d.pos, rate: 0.7 })
    this.g.fx.dust(P.d.x, 0.2, P.d.z, 12, 1)
  }
  update(dt) {
    if (!this.falls.length) return
    const { mesh, geo, inst } = this.solid
    this.falls.forEach((f, n) => {
      f.t += dt
      const b = f.d.rag?.bodies[0]
      const i = inst[MOST + n]
      if (b) f.d.rag.land = null // the blow that counts must not steer him back
      if (!b) return mesh.setVisibleAt(i, false)
      const p = b.translation()
      const l = b.linvel()
      if (!f.open && p.y < -3) (f.open = true), audio.play('poof', { at: f.d.pos })
      if (!f.open) return
      b.setLinvel({ x: l.x * 0.96, y: Math.max(l.y, -3.2), z: l.z * 0.96 }, true)
      mesh.setVisibleAt(i, true)
      mesh.setGeometryIdAt(i, geo.chute)
      mesh.setMatrixAt(i, m.compose(v.set(p.x + Math.sin(f.t * 1.7) * 0.25, p.y + 2.3, p.z), q.setFromAxisAngle(Y, f.t * 0.4), s.setScalar(1)))
    })
    if (this.falls.every((f) => !f.d.rag)) this.falls = []
  }
}
