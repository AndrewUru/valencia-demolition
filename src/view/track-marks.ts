import * as T from 'three'
import { localPoint, type Excavator } from '../physics/excavator.ts'

// A fixed-size ring of paired impressions. Sample fixed simulation steps instead of frames.
const capacity = 184
export class TrackMarks {
  private mesh = new T.InstancedMesh(
    new T.PlaneGeometry(0.135, 0.75),
    new T.MeshBasicMaterial({
      color: 0x604d37,
      depthWrite: false,
      transparent: true,
      opacity: 0.27,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    capacity,
  )
  private temp = new T.Object3D()
  private cursor = 0
  private previous = [0, 0]
  constructor(scene: T.Scene) {
    this.mesh.frustumCulled = false
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.count = 0
    scene.add(this.mesh)
  }
  clear() {
    this.mesh.count = this.cursor = 0
    this.previous.fill(0)
  }
  step(e: Excavator) {
    for (const i of [0, 1]) {
      const travel = i ? e.rightTrack : e.leftTrack
      if (Math.abs(travel - this.previous[i]) < 0.255) continue
      const forward = travel > this.previous[i] ? -1.57 : 1.57
      this.previous[i] = travel
      this.temp.position.copy(localPoint(e.x, e.z, e.heading, forward, 0.023, i ? -1.03 : 1.03))
      this.temp.rotation.set(-Math.PI / 2, e.heading, 0, 'YXZ')
      this.temp.updateMatrix()
      this.mesh.setMatrixAt(this.cursor, this.temp.matrix)
      this.cursor = (this.cursor + 1) % capacity
      this.mesh.count = Math.min(this.mesh.count + 1, capacity)
      this.mesh.instanceMatrix.needsUpdate = true
    }
  }
}
