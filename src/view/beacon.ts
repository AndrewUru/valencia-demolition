import * as T from 'three'
import type { XY } from '../geo/projection.ts'

/** Column of light over the chosen destination, visible above the roofs. */
export class Beacon {
  private mesh = new T.Mesh(
    new T.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0),
    new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: { value: 0 }, near: { value: 1 } },
      vertexShader: 'varying float h; void main(){ h=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying float h; uniform float time, near; void main(){ gl_FragColor=vec4(1.,.48,.007,near*(1.-h)*(.55+.12*sin(h*40.-time*4.)));\n#include <colorspace_fragment>\n}',
    }),
  )
  private at?: XY
  constructor(scene: T.Scene) {
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    // After the sky, which is painted last of the solids.
    this.mesh.renderOrder = 12
    scene.add(this.mesh)
  }
  show(at?: XY) {
    this.at = at
    this.mesh.visible = !!at
  }
  /** Beyond the fog it is drawn on the horizon, in the same direction and with the same width. */
  update(now: number, eye: T.Vector3) {
    if (!this.at) return
    const dx = this.at[0] - eye.x, dz = this.at[1] - eye.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, 950 / d)
    this.mesh.position.set(eye.x + dx * k, -5, eye.z + dz * k)
    // From inside it would only tint the screen.
    this.mesh.visible = d > 13
    // Close by it gives way to whoever is waiting there.
    this.mesh.material.uniforms.near.value = 0.16 + 0.84 * Math.min(1, Math.max(0, (d - 18) / 70))
    const w = 3 + d * k * 0.009
    this.mesh.scale.set(w, 300, w)
    this.mesh.material.uniforms.time.value = now / 1000
  }
}
