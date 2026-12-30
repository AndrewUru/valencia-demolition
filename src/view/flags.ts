import * as T from 'three'
import { surface } from './surfaces.ts'

const COLS = 14, ROWS = 9, PITCH = 0.145, STEP = 1 / 60
const width = COLS * PITCH, height = ROWS * PITCH

/** The first column is sewn to the pole. Links keep the weave, both diagonals
 * resist shear, and weaker links two threads apart resist sharp creases. */
export class Cloth {
  readonly geometry = new T.PlaneGeometry(width, height, COLS, ROWS).translate(width / 2, -height / 2, 0)
  private points = this.geometry.getAttribute('position') as T.BufferAttribute
  private previous = new Float32Array(this.points.array)
  private links: number[] = []
  private time: number
  private pending = 0
  constructor(phase = 0) {
    this.time = phase
    this.points.setUsage(T.DynamicDrawUsage)
    const normal = this.geometry.getAttribute('normal') as T.BufferAttribute
    normal.setUsage(T.DynamicDrawUsage)
    // An instance can billow beyond the initial plane.
    this.geometry.boundingSphere = new T.Sphere(new T.Vector3(), width + height)
    for (let y = 0; y <= ROWS; y++) for (let x = 1; x <= COLS; x++) {
      const a = (y * (COLS + 1) + x) * 3
      const link = (dx: number, dy: number, stiffness: number) => {
        if (x + dx < 0 || y + dy < 0 || y + dy > ROWS) return
        const fixed = x + dx === 0
        this.links.push(a, a + 3 * (dx + dy * (COLS + 1)), PITCH * Math.hypot(dx, dy),
          fixed ? stiffness : stiffness / 2, fixed ? 0 : stiffness / 2)
      }
      link(-1, 0, 1); link(0, -1, 1)
      link(-1, 1, 0.62); link(-1, -1, 0.62)
      link(-2, 0, 0.24); link(0, -2, 0.24)
    }
  }
  advance(dt: number) {
    // Drop excess time on resuming a tab instead of taking a huge integration step.
    this.pending += Math.min(Math.max(0, dt), 4 * STEP)
    if (this.pending < STEP) return
    while (this.pending >= STEP) {
      this.pending -= STEP
      this.step()
    }
    this.points.needsUpdate = true
    this.geometry.computeVertexNormals()
  }
  private step() {
    const p = this.points.array, old = this.previous, links = this.links, t = this.time += STEP
    const gust = 0.72 + 0.27 * Math.sin(2.2 * t) + 0.14 * Math.sin(4.7 * t)
    for (let i = 0; i < p.length; i += 3) {
      const u = (i / 3) % (COLS + 1) / COLS
      if (!u) continue
      const wave = Math.sin(9 * t - u * 7 + p[i + 1]) + 0.46 * Math.cos(15 * t - u * 11)
      const x = p[i], y = p[i + 1], z = p[i + 2]
      p[i] += (x - old[i]) * 0.978 + 17 * gust * STEP ** 2
      p[i + 1] += (y - old[i + 1]) * 0.978 + (4 * gust * wave - 9.81) * STEP ** 2
      p[i + 2] += (z - old[i + 2]) * 0.978 + (22 * wave + 5 * Math.sin(3 * t)) * gust * STEP ** 2
      old[i] = x; old[i + 1] = y; old[i + 2] = z
    }
    for (let pass = 0; pass < 5; pass++) for (let j = 0; j < links.length; j += 5) {
      const a = links[j], b = links[j + 1]
      const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2]
      const correction = 1 - links[j + 2] / Math.max(1e-6, Math.sqrt(x * x + y * y + z * z))
      const pull = correction * links[j + 3], push = correction * links[j + 4]
      p[a] += x * pull; p[a + 1] += y * pull; p[a + 2] += z * pull
      p[b] -= x * push; p[b + 1] -= y * push; p[b + 2] -= z * push
    }
    // Limit extension along the warp in a single sweep away from the pole.
    // Each correction moves only the loose end, leaving the previous seam intact.
    const limit = PITCH * 1.045
    for (let i = 3; i < p.length; i += 3) {
      if (i / 3 % (COLS + 1) === 0) continue
      const x = p[i] - p[i - 3], y = p[i + 1] - p[i - 2], z = p[i + 2] - p[i - 1]
      const d = Math.sqrt(x * x + y * y + z * z)
      if (d <= limit) continue
      const k = 1 - limit / d
      p[i] -= k * x; p[i + 1] -= k * y; p[i + 2] -= k * z
    }
  }
}

const cloth = new T.MeshStandardMaterial({
  side: T.DoubleSide, roughness: 0.93, metalness: 0,
  map: surface(560, 360, (c) => {
    for (let i = 0; i < 9; i++) {
      c.fillStyle = i % 2 ? '#c12b29' : '#ffc444'
      c.fillRect(0, i * 40, 560, 40)
    }
    c.fillStyle = '#204a99'; c.fillRect(0, 0, 116, 360)
    c.fillStyle = '#be2925'; c.fillRect(105, 0, 12, 360)
    c.fillStyle = '#f9c953'
    for (let y = 0; y < 360; y += 60) {
      c.beginPath(); c.moveTo(98, y); c.lineTo(98, y + 60); c.lineTo(48, y + 30); c.fill()
      c.fillRect(24, y + 26, 8, 8)
    }
  }),
})

/** Two phases of the same wind, shared by the nearest decorated lamp posts. */
export class Flags {
  private sheets = [new Cloth(), new Cloth(1.7)]
  readonly meshes = this.sheets.map(({ geometry }) => {
    const m = new T.InstancedMesh(geometry, cloth, 12)
    m.count = 0
    m.name = 'senyera'
    m.castShadow = m.receiveShadow = true
    return m
  })
  place(posts: { x: number; z: number; d: number }[]) {
    const pose = new T.Matrix4()
    for (const m of this.meshes) m.count = 0
    for (const { x, z, d } of posts) {
      if (d > 140) break
      const seed = Math.abs(Math.round(x * 13 + z * 17))
      if (seed % 3 !== 0) continue
      const m = this.meshes[seed % 2]
      if (m.count < m.instanceMatrix.count) m.setMatrixAt(m.count++, pose.makeTranslation(x + 0.045, 6.28, z))
    }
    for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; m.boundingSphere = null }
  }
  update(dt: number, enabled: boolean) {
    this.meshes.forEach((m, i) => {
      m.visible = enabled && m.count > 0
      if (m.visible) this.sheets[i].advance(dt)
    })
  }
}
