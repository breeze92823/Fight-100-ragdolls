// The green arrows on the floor: from the player's feet towards the next step. One draw call.
import { BufferGeometry, Float32BufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, Quaternion, Vector3 } from 'three'
import { REDUCED_MOTION } from '../config.js'
import { HUB_PROPS, HUB_STANDS } from '../shared/hubLayout.js'

const N = 5
const GAP = 1.25
const M = new Matrix4()
const Q = new Quaternion()
const UP = new Vector3(0, 1, 0)
const P = new Vector3()
const S = new Vector3()
const solid = [...HUB_STANDS.flatMap((s) => s.solid), ...HUB_PROPS.map((p) => p.slice(1))]
const inside = (x, z) => solid.some(([a, b, w, d]) => Math.abs(x - a) < w / 2 + 0.25 && Math.abs(z - b) < d / 2 + 0.25)

export class Guide {
  constructor(scene) {
    // A chevron pointing to +z, with a dark rim under it
    const pos = []
    const col = []
    const shape = (k, y, c) => {
      const [w, l, t] = [0.42 * k, 0.34 * k, 0.26 * k]
      for (const s of [-1, 1]) {
        const q = [[0, y, l], [s * w, y, l - w - 0.06 * k], [s * w, y, l - w - t - 0.06 * k], [0, y, l - t]]
        for (const i of [0, 1, 2, 0, 2, 3]) pos.push(...q[i]), col.push(...c)
      }
    }
    shape(1.22, 0, [0.02, 0.09, 0.03])
    shape(1, 0.006, [0.16, 0.95, 0.12])
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('color', new Float32BufferAttribute(col, 3))
    this.mesh = new InstancedMesh(g, new MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: 2 }), N)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.t = 0
    scene.add(this.mesh)
  }
  // to: { x, z, r } or null; from: the player
  // path: points [x, z, angle] half a metre apart, for places with walls; else straight on
  update(dt, from, to, path) {
    if (path?.length) return this.along(dt, path)
    this.t = REDUCED_MOTION ? 0.5 : (this.t + dt * 0.9) % 1
    let n = 0
    if (to) {
      const dx = to.x - from.x
      const dz = to.z - from.z
      const far = Math.hypot(dx, dz)
      const end = far - (to.r ?? 1.5) + 0.3
      Q.setFromAxisAngle(UP, Math.atan2(dx, dz))
      for (let i = 0; i < N; i++) {
        const d = 1.1 + (i + this.t) * GAP
        if (d > end) break
        const x = from.x + (dx / far) * d
        const z = from.z + (dz / far) * d
        if (inside(x, z)) continue
        // Grows at the feet, shrinks at the far end
        const u = (i + this.t) / N
        const k = Math.min(1, u * 5, (1 - u) * 5, (end - d) * 2.5)
        if (k <= 0.02) continue
        this.mesh.setMatrixAt(n++, M.compose(P.set(x, 0.09, z), Q, S.setScalar(k)))
      }
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (n) this.mesh.instanceMatrix.needsUpdate = true
  }
  along(dt, path) {
    this.t = REDUCED_MOTION ? 0.5 : (this.t + dt * 0.9) % 1
    let n = 0
    for (let i = 0; i < N; i++) {
      const at = 2 + (i + this.t) * (GAP / 0.5)
      const a = path[Math.floor(at)]
      const b = path[Math.floor(at) + 1]
      if (!a || !b) break
      const f = at % 1
      const u = (i + this.t) / N
      const k = Math.min(1, u * 5, (1 - u) * 5)
      if (k <= 0.02) continue
      Q.setFromAxisAngle(UP, a[2])
      this.mesh.setMatrixAt(n++, M.compose(P.set(a[0] + (b[0] - a[0]) * f, 0.09, a[1] + (b[1] - a[1]) * f), Q, S.setScalar(k)))
    }
    this.mesh.count = n
    this.mesh.visible = n > 0
    if (n) this.mesh.instanceMatrix.needsUpdate = true
  }
}
