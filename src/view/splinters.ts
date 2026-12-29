import * as T from 'three'

const LIMIT = 128

/** A bounded pool shared by all nearby trunk breaks. */
export class Splinters {
  readonly mesh = new T.InstancedMesh(new T.BoxGeometry(0.055, 0.21, 0.045),
    new T.MeshLambertMaterial({ color: 0xd8a369 }), LIMIT)
  private pool = Array.from({ length: LIMIT }, () => ({
    origin: new T.Vector3(), speed: new T.Vector3(), age: 0,
  }))
  private pose = new T.Matrix4()
  constructor() {
    this.mesh.frustumCulled = false
    this.reset()
  }
  reset() {
    this.mesh.count = 0
    this.mesh.visible = false
  }
  burst(x: number, y: number, z: number, seed: number) {
    for (let i = 0; i < 10 && this.mesh.count < LIMIT; i++) {
      const chip = this.pool[this.mesh.count++], a = seed + i * 2.4
      chip.origin.set(x, y, z)
      chip.speed.set(2.6 * Math.cos(a), 1.6 + (i % 4) * 0.7, 2.6 * Math.sin(a))
      chip.age = 0
    }
  }
  update(dt: number) {
    if (!this.mesh.count) return
    for (let i = 0; i < this.mesh.count;) {
      const chip = this.pool[i], { origin, speed } = chip
      const t = chip.age += dt
      const y = origin.y + speed.y * t - 4.905 * t * t
      if (y <= 0) {
        this.pool[i] = this.pool[--this.mesh.count]
        this.pool[this.mesh.count] = chip
        continue
      }
      this.pose.makeRotationZ(t * 14 + i).setPosition(origin.x + speed.x * t, y, origin.z + speed.z * t)
      this.mesh.setMatrixAt(i++, this.pose)
    }
    this.mesh.visible = this.mesh.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
  }
}
