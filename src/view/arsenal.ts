import * as T from 'three'
import type { Arsenal, CraftId } from '../physics/arsenal.ts'
import { lineBetween, tube } from './batch.ts'
import { shine } from './air.ts'
import { builders, type Model } from './crafts.ts'
import { shadow, surface } from './surfaces.ts'

const glow = shine(new T.MeshBasicMaterial({ toneMapped: false }))
const burst = surface(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 31)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.3, '#ffe3a0d0')
  g.addColorStop(1, '#ff8a2000')
  c.fillStyle = g
  c.fillRect(0, 0, 64, 64)
})
const shotShape: Record<string, { r: number; l: number }> = {
  shell: { r: 0.2, l: 2.6 }, round: { r: 0.06, l: 5 }, rocket: { r: 0.17, l: 2 },
}
const MAX = 96

export class ArsenalView {
  private models = new Map<CraftId, Model>()
  private current?: Model
  get car() { return this.current?.braking === undefined ? undefined : this.current }
  private blob = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadow)
  private shots = new T.InstancedMesh(tube, glow, MAX)
  /** Light at the muzzle for the first instants of each shot. */
  private flashes = Array.from({ length: 6 }, () => new T.Sprite(new T.SpriteMaterial({ map: burst, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })))
  private pose = new T.Object3D()
  private tint = new T.Color()
  private time = 0
  private scene: T.Object3D
  constructor(scene: T.Object3D) {
    this.scene = scene
    this.shots.frustumCulled = false
    this.shots.count = 0
    this.shots.setColorAt(0, this.tint)
    this.blob.visible = false
    for (const f of this.flashes) f.visible = false
    scene.add(this.shots, this.blob, ...this.flashes)
  }
  private model(id: CraftId) {
    let model = this.models.get(id)
    if (!model) {
      this.models.set(id, (model = builders[id]()))
      this.scene.add(model.root)
    }
    return model
  }
  /** Draws every machine once behind the loading screen, so choosing one later does not stall the game. */
  prepare(a: Arsenal, renderer: T.WebGLRenderer, draw: () => void) {
    const culled: T.Object3D[] = []
    for (const id of Object.keys(builders) as CraftId[]) {
      const model = this.model(id)
      model.animate(a, 0, 0)
      model.root.traverse((o) => {
        if (o.frustumCulled) culled.push(o)
        o.frustumCulled = false
      })
    }
    renderer.shadowMap.needsUpdate = true
    draw()
    for (const o of culled) o.frustumCulled = true
    for (const model of this.models.values()) model.root.visible = false
  }
  sync(a: Arsenal, dt: number, inside: boolean) {
    this.time += dt
    const c = a.craft
    const model = c && this.model(c.id)
    if (this.current !== model) {
      if (this.current) this.current.root.visible = false
      this.current = model
    }
    this.blob.visible = false
    this.shots.count = 0
    for (const f of this.flashes) f.visible = false
    if (!c || !model) return
    model.root.visible = !inside
    model.root.position.set(a.x, a.y, a.z)
    const air = c.mode === 'hover'
    model.root.rotation.set(-a.bank - (air ? a.side * 0.012 : 0), a.heading, air ? a.speed * 0.008 : -a.tilt, 'YZX')
    model.turret.rotation.y = a.yaw
    model.gun.rotation.z = -a.pitch
    model.animate(a, this.time, dt)
    if (air) {
      const s = c.radius * 2.8 * (1 + a.y * 0.008)
      this.blob.visible = true
      this.blob.position.set(a.x, a.below + 0.09, a.z)
      this.blob.scale.set(s, 1, s)
      this.blob.rotation.set(0, 0, 0)
    } else if (c.mode === 'road') {
      this.blob.visible = true
      this.blob.position.set(a.x, a.y + 0.03, a.z)
      this.blob.scale.set(c.wheels!.leans ? 1.9 : 5.8, 1, c.wheels!.leans ? 1 : 2.7)
      this.blob.rotation.set(0, a.heading, -a.tilt, 'YZX')
    }

    const o = this.pose
    let lit = 0
    for (const s of a.shots) {
      if (this.shots.count >= MAX) break
      const age = 6 - s.life
      if (age < 0.07 && lit < this.flashes.length) {
        const f = this.flashes[lit++], size = (s.weapon.kind === 'round' ? 0.9 : s.weapon.kind === 'shell' ? 4.2 : 1.8) * (1 - age * 7)
        f.visible = true
        f.scale.setScalar(size)
        f.material.rotation = s.life * 40
        f.position.set(s.at.x - s.v.x * age, s.at.y - s.v.y * age, s.at.z - s.v.z * age)
      }
      const { r, l } = shotShape[s.weapon.kind], n = Math.hypot(s.v.x, s.v.y, s.v.z) || 1
      const big = s.weapon.energy > 3 ? 2.1 : 1
      lineBetween(o, s.at, { x: s.at.x - (s.v.x / n) * l * big, y: s.at.y - (s.v.y / n) * l * big, z: s.at.z - (s.v.z / n) * l * big }, r * big)
      o.updateMatrix()
      this.shots.setMatrixAt(this.shots.count, o.matrix)
      this.shots.setColorAt(this.shots.count++, this.tint.setHex(s.weapon.color))
    }
    this.shots.instanceMatrix.needsUpdate = true
    this.shots.instanceColor!.needsUpdate = true
  }
}
