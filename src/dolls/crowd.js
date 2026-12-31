// Draws every ragdoll in the room: one InstancedMesh per body shape (seven draw calls for the whole
// crowd) and one BatchedMesh for hats, hair and aprons. Popping off a limb is just one instance less.
import { BatchedMesh, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Vector3, CircleGeometry, MeshBasicMaterial, CanvasTexture, Quaternion } from 'three'
import { batchMaterial, kitMaterial, uniforms } from '../world/kit.js'
import { FACE_PARS, FACE_VERTEX, FACE_VERTEX_PARS, faceAtlas } from './faces.js'
import { dress, GEAR, gearGeometry } from './outfits.js'
import { J, partGeometry, partMatrix, SHAPE, SHAPES } from './parts.js'

export const MAX_DOLLS = 72
export const goo = { value: new Color('#a24bf0') }
export const gooParty = { value: 0 }
// Sixteen vertex attributes are the limit: heads wear no cloth, so they skip those two.
const VPARS = (head) => `
${head ? '' : 'attribute vec3 aSkin; attribute vec4 aCloth;'} attribute vec4 aStainA; attribute vec4 aStainB; attribute vec4 aFx;
varying vec3 vL; varying vec3 vSkin; varying vec4 vCloth; varying vec4 vStainA; varying vec4 vStainB; varying vec4 vFx;`
const VERT = (head) => `vL=position; ${head ? 'vSkin=vec3(0.855,0.875,0.93); vCloth=vec4(0.,0.,0.,9.);' : 'vSkin=aSkin; vCloth=aCloth;'} vStainA=aStainA; vStainB=aStainB; vFx=aFx;`
const FPARS = `
uniform vec3 uGoo; uniform float uParty;
varying vec3 vL; varying vec3 vSkin; varying vec4 vCloth; varying vec4 vStainA; varying vec4 vStainB; varying vec4 vFx;
float hash3(vec3 p){ p=fract(p*.3183+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 gooAt(vec3 p){ return uParty > 0.5 ? 0.55 + 0.45 * cos(6.28 * (p.y * 2.2 + p.x + vec3(0.0, 0.33, 0.67))) : uGoo; }`
// aFx: x = white flash, y = frozen, z = torn clothes, w = burnt (0..1), scalded pink (2..3), fried golden (4..5)
const FRAG = (head) => `
vec3 body = vSkin;
float nz = noise3(vL * 13.0);
if (vL.y > vCloth.w) { body = vCloth.rgb; if (vFx.z > 0.01 && noise3(vL * 9.0 + 3.0) < vFx.z) body = vSkin; else if (vFx.z > 0.01 && noise3(vL * 9.0 + 3.0) < vFx.z + 0.05) body *= 0.6; }
${head ? 'face(body, vL);' : ''}
float s1 = vStainA.w > 0.0 ? smoothstep(vStainA.w, vStainA.w * 0.72, distance(vL, vStainA.xyz) + (nz - 0.5) * 0.07) : 0.0;
float s2 = vStainB.w > 0.0 ? smoothstep(vStainB.w, vStainB.w * 0.72, distance(vL, vStainB.xyz) + (nz - 0.5) * 0.07) : 0.0;
float st = max(s1, s2);
vec3 gc = gooAt(vL);
body = mix(body, body * 0.25 + gc * 0.8, st * ${head ? '0.62' : '0.92'});
float bn = vFx.w < 1.5 ? vFx.w : 0.0;
float pk = vFx.w > 1.5 && vFx.w < 3.5 ? vFx.w - 2.0 : 0.0;
float gd = vFx.w > 3.5 ? vFx.w - 4.0 : 0.0;
body = mix(body, vec3(0.13, 0.1, 0.1), bn * smoothstep(0.35, 0.75, nz + bn * 0.3));
body = mix(body, vec3(1.0, 0.42, 0.45), pk * 0.7);
body = mix(body, vec3(0.82, 0.4, 0.07) * (0.55 + 0.6 * nz), gd * 0.94);
body = mix(body, vec3(0.62, 0.88, 1.0) * (0.75 + 0.35 * nz), vFx.y * 0.8);
diffuseColor.rgb *= body;`
// Rim shading: white bodies stand out from pale floors through a soft dark edge.
const END = `
outgoingLight *= mix(1.0, 0.42, smoothstep(0.52, 1.0, 1.0 - clamp(dot(rN, rV), 0.0, 1.0)));
outgoingLight += vFx.y * fres * vec3(0.4, 0.7, 0.9);
outgoingLight = mix(outgoingLight, vec3(1.35), vFx.x);`

const M = new Matrix4()
const C = new Color()
const V = new Vector3()
const Q = new Quaternion()
const FLAT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)

export class Crowd {
  constructor(scene) {
    this.group = new Group()
    scene.add(this.group)
    this.meshes = {}
    for (const s of SHAPES) {
      const head = s === 'head'
      const mat = kitMaterial({ key: 'doll' + (head ? 'head' : ''), vertexPars: VPARS(head) + (head ? FACE_VERTEX_PARS : ''), vertex: VERT(head) + (head ? FACE_VERTEX : ''), fragmentPars: FPARS + (head ? FACE_PARS : ''), fragment: FRAG(head), end: END })
      const base = mat.onBeforeCompile
      mat.onBeforeCompile = (sh) => {
        base(sh)
        sh.uniforms.uGoo = goo
        sh.uniforms.uParty = gooParty
        if (head) sh.uniforms.uFaces = { value: faceAtlas() }
      }
      const n = MAX_DOLLS * (s === 'torso' || head || s.startsWith('fore') ? 1 : 2)
      const geo = partGeometry(s)
      const mesh = new InstancedMesh(geo, mat, n)
      mesh.instanceMatrix.setUsage(DynamicDrawUsage)
      const attr = (name, size) => {
        const a = new InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(DynamicDrawUsage)
        geo.setAttribute(name, a)
        return a
      }
      mesh.userData = { ...(head ? null : { skin: attr('aSkin', 3), cloth: attr('aCloth', 4) }), a: attr('aStainA', 4), b: attr('aStainB', 4), fx: attr('aFx', 4) }
      if (head) Object.assign(mesh.userData, { fa: attr('aFaceA', 4), fb: attr('aFaceB', 4), fc: attr('aFaceC', 4) })
      mesh.frustumCulled = false
      mesh.castShadow = mesh.receiveShadow = true
      mesh.count = 0
      this.meshes[s] = mesh
      this.group.add(mesh)
    }
    // Clothes
    const ids = Object.keys(GEAR)
    const geos = ids.map(gearGeometry)
    const v = geos.reduce((n, g) => n + g.attributes.position.count, 0)
    const i = geos.reduce((n, g) => n + g.index.count, 0)
    this.gear = new BatchedMesh(MAX_DOLLS * 6, v, i, batchMaterial('gear'))
    this.gear.castShadow = true
    this.gear.frustumCulled = false
    this.gear.perObjectFrustumCulled = true
    this.gear.sortObjects = false
    this.gearId = {}
    ids.forEach((id, k) => (this.gearId[id] = this.gear.addGeometry(geos[k])))
    this.gearFree = []
    this.group.add(this.gear)
    // Soft round shadows under every body (the only shadows on phones)
    this.blobs = new InstancedMesh(new CircleGeometry(1, 20), new MeshBasicMaterial({ map: blobTexture(), transparent: true, depthWrite: false, color: '#0b1626', opacity: 0.5 }), MAX_DOLLS)
    this.blobs.instanceMatrix.setUsage(DynamicDrawUsage)
    this.blobs.frustumCulled = false
    this.blobs.renderOrder = 1
    this.group.add(this.blobs)
    this.visible = 0
    void uniforms
  }

  addGear(id, color) {
    const g = this.gearId[id]
    if (g === undefined) return -1
    const i = this.gearFree.pop() ?? this.gear.addInstance(g)
    this.gear.setGeometryIdAt(i, g)
    this.gear.setColorAt(i, C.set(color ?? '#ffffff'))
    this.gear.setVisibleAt(i, false)
    return i
  }
  removeGear(i) {
    if (i < 0) return
    this.gear.setVisibleAt(i, false)
    this.gearFree.push(i)
  }

  // dolls: iterable of Doll with .frame, .show, .look etc.
  draw(dolls) {
    const n = { torso: 0, head: 0, upper: 0, fore: 0, foreR: 0, thigh: 0, shin: 0 }
    let b = 0
    for (const d of dolls) {
      if (!d.show) {
        for (const g of d.gear) if (g.on) (g.on = false), this.gear.setVisibleAt(g.i, false)
        continue
      }
      for (let i = 0; i < 10; i++) {
        if (d.gone & (1 << i)) continue
        const shape = SHAPE[i][0]
        const mesh = this.meshes[shape]
        const k = n[shape]++
        if (k >= mesh.instanceMatrix.count) continue
        partMatrix(d.frame, i, d.scale, M, d.squash[i])
        M.toArray(mesh.instanceMatrix.array, k * 16)
        const u = mesh.userData
        const L = d.look
        if (i !== J.head) u.skin.setXYZ(k, L.skin.r, L.skin.g, L.skin.b)
        const c = i === J.torso ? L.shirt : i === J.head ? null : i < 6 ? L.sleeve : i === J.shinL || i === J.shinR ? L.shin : L.pants
        if (i === J.head) void 0
        else if (c) u.cloth.setXYZW(k, c.r, c.g, c.b, i === J.foreL || i === J.foreR ? L.foreCut : i < 6 && i > 1 ? L.sleeveCut : -9)
        else u.cloth.setW(k, 9)
        u.a.array.set(d.stains.subarray(i * 8, i * 8 + 4), k * 4)
        u.b.array.set(d.stains.subarray(i * 8 + 4, i * 8 + 8), k * 4)
        u.fx.setXYZW(k, d.flash[i], d.ice, d.torn, d.gold > 0.01 ? 4 + d.gold : d.scald > 0.01 ? 2 + d.scald : d.burnt)
        if (i === J.head) {
          u.fa.array.set(d.face.a, k * 4)
          u.fb.array.set(d.face.b, k * 4)
          u.fc.array.set(d.face.c, k * 4)
        }
      }
      for (const g of d.gear) {
        const on = !g.off && !(d.gone & (1 << g.part))
        if (on !== g.on) (g.on = on), this.gear.setVisibleAt(g.i, on)
        if (on) this.gear.setMatrixAt(g.i, partMatrix(d.frame, g.part, d.scale * (g.k ?? 1), M))
      }
      const p = d.frame.p[0]
      const h = Math.max(0, p.y - d.floor)
      const r = d.scale * (0.42 + Math.min(0.5, h * 0.12))
      this.blobs.setMatrixAt(b++, M.compose(V.set(p.x, d.floor + 0.012 + (b % 7) * 0.0006, p.z), Q.copy(FLAT), V2.set(r, r, r)))
    }
    for (const s of SHAPES) {
      const m = this.meshes[s]
      m.count = Math.min(n[s], m.instanceMatrix.count)
      m.visible = m.count > 0
      m.instanceMatrix.clearUpdateRanges()
      m.instanceMatrix.addUpdateRange(0, m.count * 16)
      m.instanceMatrix.needsUpdate = true
      for (const k in m.userData) {
        const a = m.userData[k]
        a.clearUpdateRanges()
        a.addUpdateRange(0, m.count * a.itemSize)
        a.needsUpdate = true
      }
    }
    this.blobs.count = b
    this.blobs.instanceMatrix.needsUpdate = true
    this.visible = n.torso
  }
}
const V2 = new Vector3()
function blobTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 32)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.55, 'rgba(255,255,255,.55)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new CanvasTexture(c)
}

const col = (c) => (c ? new Color(c) : null)
export const SKIN = new Color('#eef1f7')
export function makeLook(role, seed, boss) {
  const o = dress(role, seed, boss)
  const pants = col(o.pants)
  return {
    skin: SKIN, shirt: col(o.shirt), sleeve: o.sleeve < 5 ? col(o.sleeveC ?? o.shirt) : null, sleeveCut: o.sleeve, foreCut: o.sleeve <= -0.35 ? -0.22 : 9,
    pants, shin: o.shoes ? pants ?? col(o.shoes) : pants, gear: o.gear,
  }
}
