import * as T from 'three'
import { GAME as g, random } from '../config.ts'
import type { Burst } from '../physics/simulation.ts'
import { materials } from '../physics/materials.ts'
import { surface } from './surfaces.ts'
import { cube } from './batch.ts'

const plume = surface(96, 96, (c) => {
  const r = random(23)
  for (let i = 0; i < 50; i++) {
    const x = 22 + r() * 52,
      y = 22 + r() * 52,
      s = 8 + 14 * r()
    const grad = c.createRadialGradient(x, y, 0, x, y, s)
    grad.addColorStop(0, '#ffffffaa')
    grad.addColorStop(1, '#ffffff00')
    c.fillStyle = grad
    c.fillRect(x - s, y - s, 2 * s, 2 * s)
  }
})
const count = g.maxParticles
const white = new T.Color(0xffffff)
export class Effects {
  private cursor = 0
  private pool = Array.from({ length: count }, () => ({
    life: 0,
    ttl: 0,
    size: 0,
    velocity: new T.Vector3(),
    pos: new T.Vector3(),
    color: new T.Color(),
    solid: false,
  }))
  private chips = new T.InstancedMesh(cube, new T.MeshStandardMaterial(), count)
  private dust = new T.BufferGeometry()
  private coords = new T.BufferAttribute(new Float32Array(count * 3), 3)
  private colors = new T.BufferAttribute(new Float32Array(count * 3), 3)
  private sizes = new T.BufferAttribute(new Float32Array(count), 1)
  private alpha = new T.BufferAttribute(new Float32Array(count), 1)
  private scratch = new T.Object3D()
  private uniforms = { map: { value: plume }, pixelHeight: { value: 800 } }
  /** Fireballs: bright discs that grow and fade. */
  private fire: { sprite: T.Sprite; age: number; size: number }[] = []
  private next = 0
  active = 0
  shake = 0
  /** Level of the ground, where it is not flat. */
  ground: (x: number, z: number, from?: number) => number = () => 0
  private scale: number
  constructor(scene: T.Scene, scale = 1) {
    this.scale = scale
    this.dust.setAttribute('position', this.coords)
    this.dust.setAttribute('color', this.colors)
    this.dust.setAttribute('size', this.sizes)
    this.dust.setAttribute('opacity', this.alpha)
    const points = new T.Points(
      this.dust,
      new T.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: `attribute float size, opacity;
      attribute vec3 color;
      uniform float pixelHeight;
      varying vec4 tint;
      void main(){
        vec4 mv=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(pixelHeight*size/(-mv.z),1.,350.);
        tint=vec4(color,opacity);
      }`,
        fragmentShader: `uniform sampler2D map;
      varying vec4 tint;
      void main(){
        gl_FragColor=tint*texture2D(map,gl_PointCoord);
        #include <colorspace_fragment>
      }`,
      }),
    )
    points.frustumCulled = this.chips.frustumCulled = false
    points.renderOrder = 2
    scene.add(points, this.chips)
    for (let i = 0; i < 14; i++) {
      const sprite = new T.Sprite(new T.SpriteMaterial({ map: plume, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false }))
      sprite.visible = false
      scene.add(sprite)
      this.fire.push({ sprite, age: 1, size: 1 })
    }
    this.clear()
  }
  clear() {
    this.pool.forEach((p) => (p.life = 0))
    this.cursor = this.shake = this.active = this.chips.count = 0
    this.dust.setDrawRange(0, 0)
    for (const f of this.fire) f.sprite.visible = false
  }
  private blast(at: Burst['at'], size: number, color: number, big: boolean) {
    const f = this.fire[this.next++ % this.fire.length]
    f.age = 0
    f.size = size * (big ? 1.7 : 1.2)
    f.sprite.position.copy(at)
    f.sprite.material.color.setHex(color).lerp(white, 0.35)
    f.sprite.material.rotation = Math.random() * 6
    f.sprite.visible = true
    if (!big) return
    const r = Math.random
    for (let i = 0; i < 26; i++) {
      const p = this.pool[this.cursor++ % count]
      p.solid = false
      p.pos.copy(at)
      p.velocity.set(r() - 0.5, r() * 0.8 - 0.15, r() - 0.5).normalize().multiplyScalar(size * (1 + r() * 2.2))
      p.life = p.ttl = 0.5 + r() * 1.3
      p.size = size * (0.25 + r() * 0.4)
      p.color.setHex(i % 3 ? 0x4a4642 : color)
    }
  }
  emit(e: Burst) {
    if (e.blast) this.blast(e.at, e.blast.size, e.blast.color, e.hit)
    const glass = e.material === 'glass',
      n = e.hit ? 65 : glass ? 21 : Math.ceil(3 + 8 * e.power)
    this.shake = Math.max(this.shake, e.hit ? 0.18 + Math.min(0.5, (e.blast?.size ?? 0) * 0.03) : 0.028 * e.power)
    for (let i = 0; i < n; i++) {
      const p = this.pool[this.cursor++ % count]
      const r = Math.random
      p.solid = glass || r() < 0.32
      p.pos.copy(e.at)
      p.pos.x += (r() - 0.5) * this.scale
      p.pos.y += (r() - 0.5) * this.scale
      p.pos.z += (r() - 0.5) * this.scale
      const speed = (p.solid ? 9 : 2.9) * (0.55 + e.power) * Math.sqrt(this.scale)
      p.velocity.set((r() - 0.38) * speed, r() * speed * 0.72, (r() - 0.5) * speed)
      p.life = p.ttl = 0.48 + r() * (p.solid ? 0.95 : 1.75)
      p.size = p.solid ? 0.05 + r() * 0.19 : 0.62 + r() * 1.8
      p.size *= this.scale
      p.color.setHex(p.solid && !glass ? materials[e.material].color : materials[e.material].dust)
      p.color.multiplyScalar(0.72 + r() * 0.47)
    }
  }
  /** Puff from a damaged engine, darker the worse it is. */
  smoke(x: number, z: number, power: number, y = 0) {
    const p = this.pool[this.cursor++ % count], r = Math.random
    p.solid = false
    p.pos.set(x + (r() - 0.5) * 0.5, this.ground(x, z, y + 0.5) + 0.95, z + (r() - 0.5) * 0.5)
    p.velocity.set(0.5 + r() * 0.5, 1.7 + r() * 0.8, 0.2 + r() * 0.4)
    p.life = p.ttl = 1.6 + r() * 1.2
    p.size = 0.7 + r() * 0.5
    p.color.setHex(0xb9b7b2).multiplyScalar(1.05 - 0.85 * power)
  }
  update(dt: number, height: number) {
    this.uniforms.pixelHeight.value = height
    this.shake *= Math.exp(-dt * 7)
    for (const f of this.fire) {
      if (!f.sprite.visible) continue
      f.age += dt * 2.6
      if (f.age >= 1) { f.sprite.visible = false; continue }
      f.sprite.scale.setScalar(f.size * (0.7 + 1.9 * Math.sqrt(f.age)))
      f.sprite.material.opacity = (1 - f.age) ** 1.5
    }
    let dust = 0,
      chips = 0
    const o = this.scratch
    for (const p of this.pool) {
      if (p.life <= 0) continue
      p.life -= dt
      const life = Math.max(0, p.life / p.ttl)
      p.pos.addScaledVector(p.velocity, dt)
      if (p.solid) {
        p.velocity.y -= dt * g.gravity
        const floor = p.pos.y < 0.03 ? this.ground(p.pos.x, p.pos.z, p.pos.y + 0.5) + 0.03 : -Infinity
        if (p.pos.y < floor) {
          p.pos.y = floor
          p.velocity.y = Math.abs(p.velocity.y) * 0.27
        }
        o.position.copy(p.pos)
        o.rotation.set(life * 9, life * 13, p.pos.z)
        const s = p.size * Math.min(1, life * 4)
        o.scale.set(s, s * 0.6, s * 0.26)
        o.updateMatrix()
        this.chips.setMatrixAt(chips, o.matrix)
        this.chips.setColorAt(chips++, p.color)
      } else {
        p.velocity.multiplyScalar(Math.exp(-dt * 1.6))
        this.coords.setXYZ(dust, p.pos.x, p.pos.y, p.pos.z)
        this.colors.setXYZ(dust, p.color.r, p.color.g, p.color.b)
        this.sizes.setX(dust, p.size * (2.5 - life * 2.15))
        this.alpha.setX(dust++, life * 0.42)
      }
    }
    this.chips.count = chips
    this.chips.instanceMatrix.needsUpdate = true
    if (this.chips.instanceColor) this.chips.instanceColor.needsUpdate = true
    this.dust.setDrawRange(0, dust)
    for (const a of [this.coords, this.colors, this.alpha, this.sizes]) a.needsUpdate = true
    this.active = chips + dust
  }
}
