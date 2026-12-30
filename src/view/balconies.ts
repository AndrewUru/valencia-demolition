import * as T from 'three'
import type { Block } from '../geo/city.ts'
import type { XY } from '../geo/projection.ts'
import { awnings, blinds, KINDS, pieces, type Kind, type Piece } from './layout.ts'
import { Kit, matt } from './kit.ts'
import { reveal } from './reveal.ts'
import { air } from './air.ts'
import { enamel, lettering, projectSurface, shopIndex, stone } from './street-materials.ts'

/** Shapes one metre long, against a wall at z = 0 and coming out towards +z. */
const shapes: Record<Kind, { max: number; draw: (kit: Kit) => void }> = {
  // Bars are flat: seen from the street they cannot be told from round ones.
  balcony: { max: 2600, draw: (k) => {
    const bar = (x: number, z: number, side: number) => k.add(new T.PlaneGeometry(0.016, 0.82), 0x2b2d2f, undefined, new T.Matrix4().makeRotationY((side * Math.PI) / 2).setPosition(x, 0.56, z))
    k.chip(0x26282a, 0, 0.98, 0.5, 0.98, 0.04, 0.04).chip(0x26282a, 0, 0.16, 0.5, 0.98, 0.025, 0.025)
    for (let i = 0; i <= 12; i++) bar(-0.48 + i * 0.08, 0.51, 0)
    for (const e of [-1, 1]) { k.chip(0x26282a, e * 0.485, 0.98, 0.25, 0.018, 0.04, 0.5); for (const z of [0.12, 0.25, 0.38]) bar(e * 0.49, z, e) }
  } },
  slab: { max: 2600, draw: (k) => { k.chip(0xd6ccb9, 0, 0.05, 0.27, 1, 0.12, 0.54) } },
  ledge: { max: 1100, draw: (k) => {
    k.chip(0xebe1ca, 0, 0.065, 0.17, 1, 0.09, 0.34)
      .chip(0xd2c8b4, 0, -0.035, 0.11, 1, 0.11, 0.22)
      .chip(0xb9a890, 0, -0.12, 0.065, 1, 0.06, 0.13)
  } },
  lintel: { max: 1250, draw: (k) => {
    k.chip(0xecdcc1, 0, 0.09, 0.078, 0.94, 0.18, 0.16)
      .chip(0xf4e7d2, 0, 0.21, 0.116, 1, 0.065, 0.24)
      .chip(0xd8c3a2, 0, 0.11, 0.135, 0.116, 0.28, 0.17)
    for (const x of [-0.42, 0.42]) k.chip(0xd3c2a9, x, -0.09, 0.055, 0.085, 0.18, 0.12)
  } },
  brise: { max: 840, draw: (k) => {
    for (let i = 0; i < 3; i++) k.chip(0xced4d0, 0, i * 0.045, 0.07 + i * 0.15, 1, 0.045, 0.14)
    for (const x of [-0.39, 0.39]) k.chip(0x616567, x, -0.04, 0.215, 0.02, 0.08, 0.43)
  } },
  sign: { max: 180, draw: (k) => k.add(new T.PlaneGeometry(1, 0.46).translate(0, 0, 0.075), 0xffffff) },
  awning: { max: 260, draw: (k) => {
    k.chip(0xffffff, 0, -0.02, 0.5, 1, 0.03, 1.12, undefined, 0, 0)
    k.chip(0xf0f0ea, 0, -0.12, 1.04, 1, 0.2, 0.02)
  } },
  blind: { max: 700, draw: (k) => { for (const e of [-0.62, 0.62]) for (let i = 0; i < 6; i++) k.chip(i % 2 ? 0xffffff : 0xe2e2e2, e, -0.62 + i * 0.25, 0.035, 0.22, 0.235, 0.05) } },
  cooler: { max: 260, draw: (k) => { k.chip(0xd8d8d2, 0, 0, 0.2, 0.75, 0.52, 0.3).chip(0x6f7576, -0.08, 0, 0.355, 0.42, 0.4, 0.01) } },
}
const skin = matt.clone()
skin.side = T.FrontSide
reveal(skin)

/** Balconies, cornices, awnings, shutters and coolers of the streets around the player. Farther away the walls only have them painted. */
export class BalconiesView {
  readonly group = new T.Group()
  private grid = new Map<number, Block[]>()
  private known = new Map<Block, Record<Kind, Piece[]>>()
  private meshes = {} as Record<Kind, T.InstancedMesh>
  private at = { x: Infinity, z: Infinity, reach: -1 }
  private open: (x: number, z: number) => boolean
  constructor(blocks: readonly Block[], open: (x: number, z: number) => boolean) {
    this.open = open
    for (const b of blocks) if (!b.dressed) {
      const k = this.key(...(b.ring[0] as XY)), l = this.grid.get(k)
      if (l) l.push(b); else this.grid.set(k, [b])
    }
    for (const kind of KINDS) {
      const kit = new Kit(matt), holder = new T.Group()
      shapes[kind].draw(kit)
      kit.build(holder)
      const geometry = (holder.children[0] as T.Mesh).geometry
      const mat = kind === 'sign' ? lettering : kind === 'awning' || kind === 'blind' ? skin
        : kind === 'balcony' || kind === 'cooler' || kind === 'brise' ? enamel : stone
      if (mat !== skin) projectSurface(geometry)
      if (kind === 'sign') {
        const uv = geometry.getAttribute('uv')
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + 0.5, uv.getY(i) / 0.46 + 0.5)
        geometry.setAttribute('shopRow', new T.InstancedBufferAttribute(new Float32Array(shapes.sign.max), 1))
      }
      const m = (this.meshes[kind] = new T.InstancedMesh(geometry, mat, shapes[kind].max))
      m.name = kind
      m.count = 0
      m.frustumCulled = false
      m.castShadow = kind !== 'blind' && kind !== 'balcony' && kind !== 'sign'
      m.receiveShadow = true
      m.setColorAt(0, new T.Color(0xffffff))
      this.group.add(m)
    }
    this.group.name = 'balconies'
  }
  private key(x: number, z: number) { return Math.floor(x / 60) * 4096 + Math.floor(z / 60) }
  /** With `reach` in metres; none hides them all. */
  update(x: number, z: number, reach: number) {
    lettering.emissiveIntensity = air.airLamps.value * 3.4
    if (reach === this.at.reach && Math.hypot(x - this.at.x, z - this.at.z) < 14) return
    this.at = { x, z, reach }
    const near: { b: Block; d: number }[] = []
    if (reach) for (let i = Math.floor((x - reach) / 60) - 1; i <= Math.floor((x + reach) / 60) + 1; i++) for (let j = Math.floor((z - reach) / 60) - 1; j <= Math.floor((z + reach) / 60) + 1; j++)
      for (const b of this.grid.get(i * 4096 + j) ?? []) { const d = Math.min(...b.ring.map((p) => Math.hypot(p[0] - x, p[1] - z))); if (d < reach) near.push({ b, d }) }
    near.sort((a, b) => a.d - b.d)
    const pose = new T.Matrix4(), size = new T.Matrix4(), tint = new T.Color()
    for (const k of KINDS) this.meshes[k].count = 0
    for (const { b } of near) {
      let all = this.known.get(b)
      if (!all) this.known.set(b, (all = pieces(b, this.open)))
      for (const k of KINDS) {
        const m = this.meshes[k], { max } = shapes[k]
        for (const p of all[k]) {
          if (m.count >= max) break
          if (Math.hypot(p.x - x, p.z - z) > reach + 12) continue
          // The model comes out towards +z, which is outwards once turned half a circle.
          pose.makeRotationY(p.yaw + Math.PI).setPosition(p.x, p.y, p.z).multiply(size.makeScale(p.w, 1, 1))
          if (k === 'awning') pose.multiply(size.makeRotationX(0.24))
          if (k === 'sign') m.geometry.getAttribute('shopRow').setX(m.count, shopIndex(p.tone))
          m.setMatrixAt(m.count, pose)
          m.setColorAt(m.count++, tint.setHex(k === 'awning' ? awnings[Math.floor(p.tone) % awnings.length] : k === 'blind' ? blinds[Math.floor(p.tone) % blinds.length] : 0xffffff))
        }
      }
    }
    if (this.known.size > 1500) this.known.clear()
    this.meshes.sign.geometry.getAttribute('shopRow').needsUpdate = true
    for (const k of KINDS) { const m = this.meshes[k]; m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true }
  }
}
