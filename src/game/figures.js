// Players who are not close: simple figures of six blocks in their main colours, all in one draw call.
// The blocks sit on the bones of the real avatar, so walking, swinging and falling look the same.
import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from 'three'

const PARTS = ['head', 'torso', 'armL', 'armR', 'legL', 'legR']
const BONE = { head: 'Neck1', torso: 'Spine1', armL: 'ArmL1', armR: 'ArmR1', legL: 'LegL1', legR: 'LegR1' }
const MESH = { head: 'default_head', torso: 'default_torso', armL: 'default_arm_L', armR: 'default_arm_R', legL: 'default_leg_L', legR: 'default_leg_R' }
// Centre and size on the bone for the built-in character (rig units, bones not turned)
const PLAIN = { head: [0, 0.8, 0, 1.6, 1.5, 1.6], torso: [0, 1.2, 0, 2.2, 2.4, 1], armL: [0, -1.2, -0.4, 0.9, 2.4, 0.9], armR: [0, -1.2, -0.4, 0.9, 2.4, 0.9], legL: [0, -1.2, 0, 1, 2.4, 1], legR: [0, -1.2, 0, 1, 2.4, 1] }
const MAX = 16
const M = new Matrix4()
const C3 = new Vector3()
const C = new Color()
const plain = Object.fromEntries(PARTS.map((p) => [p, new Matrix4().compose(new Vector3(...PLAIN[p].slice(0, 3)), new Quaternion(), new Vector3(...PLAIN[p].slice(3)))]))
let rig = null // the same for the Bloxity rig, measured on the first one that loads

// The blocks of a freshly loaded base character, before it is dressed or moves.
export function measure(root) {
  if (rig || !root.nodes?.default_torso?.isSkinnedMesh) return
  root.updateMatrixWorld(true)
  const out = {}
  for (const p of PARTS) {
    const mesh = root.nodes[MESH[p]]
    const bone = root.nodes[BONE[p]]
    if (!mesh?.computeBoundingBox || !bone) return
    mesh.computeBoundingBox()
    const b = mesh.boundingBox
    const box = new Matrix4().compose(b.getCenter(new Vector3()), new Quaternion(), b.getSize(new Vector3()))
    out[p] = bone.matrixWorld.clone().invert().multiply(mesh.matrixWorld).multiply(box)
  }
  rig = out
}

// The main colour of each part: the material's colour times the picture where this mesh uses it.
const SIZE = 64
const pictures = new WeakMap()
function picture(map) {
  let d = pictures.get(map)
  if (d === undefined) {
    try {
      const c = document.createElement('canvas')
      c.width = c.height = SIZE
      const x = c.getContext('2d', { willReadFrequently: true })
      x.imageSmoothingEnabled = false // every pixel stays a colour that is really there
      x.drawImage(map.image, 0, 0, SIZE, SIZE)
      d = x.getImageData(0, 0, SIZE, SIZE).data
    } catch {
      d = null // from another site without permission to read it
    }
    pictures.set(map, d)
  }
  return d
}
export function tones(root) {
  const out = {}
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return
    const name = (o.name + ' ' + (o.parent?.name ?? '')).toLowerCase()
    const p = /head|neck/.test(name) ? 'head' : /torso|spine/.test(name) ? 'torso' : /arm/.test(name) ? (/_l\b|arml/.test(name) ? 'armL' : 'armR') : /leg/.test(name) ? (/_l\b|legl/.test(name) ? 'legL' : 'legR') : ''
    if (!p || out[p]) return
    const m = [].concat(o.material)[0]
    const c = (out[p] = new Color().copy(m.color ?? C.set('#fff')))
    const uv = o.geometry.attributes.uv
    const d = m.map?.image && uv ? picture(m.map) : null
    if (!d) return
    let r = 0
    let g = 0
    let b = 0
    let n = 0
    // The middle of up to 24 triangles: corners lie on the borders of the picture's pieces.
    const ix = o.geometry.index
    const count = Math.floor((ix ? ix.count : uv.count) / 3)
    for (let t = 0; t < count; t += Math.max(1, Math.floor(count / 24))) {
      const [a, e, h] = [0, 1, 2].map((q) => (ix ? ix.getX(t * 3 + q) : t * 3 + q))
      const ux = (uv.getX(a) + uv.getX(e) + uv.getX(h)) / 3
      const uy = (uv.getY(a) + uv.getY(e) + uv.getY(h)) / 3
      const fx = ux - Math.floor(ux)
      const fy = uy - Math.floor(uy)
      const k = (Math.min(SIZE - 1, ((m.map.flipY ? 1 - fy : fy) * SIZE) | 0) * SIZE + Math.min(SIZE - 1, (fx * SIZE) | 0)) * 4
      if (d[k + 3] < 40) continue
      ;(r += d[k]), (g += d[k + 1]), (b += d[k + 2]), n++
    }
    if (n) c.multiply(C.setRGB(r / n / 255, g / n / 255, b / n / 255, 'srgb'))
  })
  return out
}

const FLAT = new Matrix4().makeRotationX(-Math.PI / 2)
export class Figures {
  // blob: the soft round shadow the ragdolls use
  constructor(scene, blob) {
    this.blobs = new InstancedMesh(blob.geometry, blob.material, MAX)
    this.blobs.frustumCulled = false
    this.blobs.renderOrder = 1
    this.blobs.count = 0
    this.blobs.visible = false
    scene.add(this.blobs)
    this.mesh = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), MAX * PARTS.length)
    this.mesh.setColorAt(0, C.set('#fff'))
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.count = 0
    this.mesh.visible = false
    scene.add(this.mesh)
  }
  // Shadows for everybody: where real ones are off or drawn only once
  shadows(players, me) {
    let n = 0
    const one = (a) => {
      if (!a?.show || n >= MAX) return
      const r = 0.5 - Math.min(0.25, a.pos.y * 0.12)
      M.copy(FLAT).scale(C3.set(r, r, r)).setPosition(a.pos.x, 0.022 + n * 0.0004, a.pos.z)
      this.blobs.setMatrixAt(n++, M)
    }
    if (players) {
      one(me)
      for (const { avatar } of players) one(avatar)
    }
    this.blobs.count = n
    this.blobs.visible = n > 0
    if (n) this.blobs.instanceMatrix.needsUpdate = true
  }
  draw(players) {
    let k = 0
    for (const { avatar: a } of players) {
      if (!a.far || !a.show || k + PARTS.length > this.mesh.instanceMatrix.count) continue
      const box = a.model.isRig ? rig ?? plain : plain
      for (const p of PARTS) {
        const bone = a.bones[BONE[p]]
        if (!bone) continue
        this.mesh.setMatrixAt(k, M.multiplyMatrices(bone.matrixWorld, box[p]))
        this.mesh.setColorAt(k++, a.tone?.[p] ?? a.tone?.torso ?? C.set('#2f6fd0'))
      }
    }
    this.mesh.count = k
    this.mesh.visible = k > 0
    if (!k) return
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor.needsUpdate = true
  }
}
