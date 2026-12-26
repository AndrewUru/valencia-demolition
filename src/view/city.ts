import * as T from 'three'
import { Batch, rock, tube } from './batch.ts'
import { surface } from './surfaces.ts'
import { paintBase } from '../geo/ground.ts'
import { contains, dist, mix, type XY } from '../geo/projection.ts'
import { lineDistance, turn, type Block, type Item, type Sector } from '../geo/sector.ts'

const bands = [0x287a7b, 0x366280, 0xb45335, 0xc08637, 0x536569, 0x94432b, 0x57796c]
const walls = [0xd4c0a3, 0xe7d9bd, 0xbabcaf, 0xe7ccb0, 0xddd4c6, 0xcdbca6, 0xd1c9b2]
const roofs = [0xceccc2, 0xd4ccc0, 0xacaead, 0xc1b3a5, 0xc2c3be, 0xb1b1a7, 0xbeb9b2]
const cream = 0xf5ebd6,
  glass = 0x375364

// One non-indexed mesh for all irregular shells. Repeated details are batched separately.
export function shells(blocks: Block[]) {
  const pos: number[] = [],
    colors: number[] = []
  const color = new T.Color()
  function vertex(p: XY, y: number) {
    pos.push(p[0], y, p[1])
    colors.push(color.r, color.g, color.b)
  }
  for (const q of blocks) {
    const rings = [q.path, ...q.holes].map((r) => r.slice(0, -1))
    const [outline, ...holes] = rings.map((r) => r.map(([x, z]) => new T.Vector2(x, z)))
    const points = rings.flat()
    color.setHex(roofs[q.variant])
    for (const [a, b, d] of T.ShapeUtils.triangulateShape(outline, holes)) {
      vertex(points[a], q.height)
      vertex(points[d], q.height)
      vertex(points[b], q.height)
    }
    color.setHex(walls[q.variant])
    for (const ring of rings)
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i],
          b = ring[(i + 1) % ring.length],
          h = q.height
        vertex(a, 0)
        vertex(b, 0)
        vertex(b, h)
        vertex(a, 0)
        vertex(b, h)
        vertex(a, h)
      }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.89 }),
  )
  mesh.receiveShadow = true
  return mesh
}

function facade(b: Batch, q: Block) {
  const { height: h, path: p, variant: v } = q,
    stripe = bands[v]
  let longest = 0,
    edge = 0
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1],
      e = p[i],
      len = dist(a, e)
    if (len < 2) continue
    if (len > longest) {
      edge = i
      longest = len
    }
    const mid = mix(a, e, 0.5),
      angle = Math.atan2(a[1] - e[1], e[0] - a[0])
    // Exterior rings run counterclockwise in WGS84, so +Z faces the street.
    b.origin(mid[0], 0, mid[1], angle)
    b.box(cream, 0, h, 0, len + 0.16, 0.32, 0.38)
    b.box(stripe, 0, h - 0.51, 0, len, 0.57, 0.18)
    if (q.distance > 170 && !q.residential) continue
    const bays = Math.floor(len / (q.residential ? 3.9 : 6.25))
    if (!bays) continue
    const width = len / bays
    b.box(stripe, 0, 0.62, 0, len, 1.24, 0.17)
    for (let j = 0; j < bays; j++) {
      const x = (j + 0.5) * width - len / 2
      if (q.residential) {
        for (let y = 2.8; y < h - 1; y += 3.04) {
          b.box(glass, x, y, 0.045, width * 0.54, 1.62, 0.15)
          if (j % 2 === 0) b.box(cream, x, y - 0.66, 0.24, width * 0.78, 0.44, 0.7)
        }
        continue
      }
      b.box(glass, x, h - 1.64, 0.06, width * 0.82, 1.05, 0.17)
      if (q.distance > 90) continue
      b.box(cream, x - width * 0.48, h / 2, 0.095, 0.23, h, 0.32)
      for (let m = -1; m <= 1; m++) b.box(cream, x + m * width * 0.2, h - 1.64, 0.17, 0.085, 1.08, 0.12)
      const dh = Math.min(4.05, h - 2.49)
      if ((j + v) % 4 !== 2) {
        b.box(0x3c4748, x, dh * 0.5, 0.1, 4.77, dh, 0.3)
        b.box(0x89908d, x, dh * 0.49, 0.26, 4.38, dh * 0.95, 0.08)
        if (q.distance < 65)
          for (let y = 0.26; y < dh - 0.06; y += 0.33) b.box(0x707673, x, y, 0.31, 4.36, 0.06, 0.03)
        b.box(stripe, x, dh + 0.12, 0.41, 5, 0.18, 0.97)
        for (const s of [-1, 1]) b.box(0xe4aa37, x + 2.39 * s, 0.44, 0.57, 0.15, 0.88, 0.15)
      } else {
        b.box(stripe, x, 1.51, 0.1, 1.46, 3.02, 0.37)
        b.box(glass, x, 2.1, 0.31, 1.14, 1.16, 0.07)
      }
    }
  }
  // Fit skylights and vents inside concave lots, avoiding narrow corners.
  if (longest < 15) return
  const a = p[edge - 1],
    e = p[edge],
    dx = (e[0] - a[0]) / longest,
    dz = (e[1] - a[1]) / longest
  const angle = Math.atan2(-dz, dx)
  for (let t = 6; t < longest - 4; t += 10) {
    for (let r = 5; r < 68; r += 12) {
      const x = a[0] + t * dx + r * dz,
        z = a[1] + t * dz - r * dx
      if (!onRoof(q, [x, z])) continue
      b.origin(x, 0, z, angle)
      if ((Math.floor(t) + v) % 6 === 0 && r === 5) {
        b.box(cream, 0, h + 0.66, 0, 3.1, 1.32, 2.35)
        b.box(0x656762, 0, h + 1.33, 0, 2.76, 0.05, 1.91)
      } else {
        b.box(0x857f76, 0, h + 0.15, 0, 2.46, 0.32, 6.45)
        b.box(0xcce1dc, 0, h + 0.36, 0, 2.21, 0.16, 6.24)
      }
    }
  }
}
function onRoof(q: Block, p: XY) {
  return (
    contains(q.path, p) &&
    lineDistance(p, q.path) > 3.6 &&
    !q.holes.some((h) => contains(h, p) || lineDistance(p, h) < 3.6)
  )
}

function furniture(b: Batch, { at: [x, z], yaw, kind, seed }: Item) {
  b.origin(x, 0, z, yaw)
  const near = x * x + z * z < 88 * 88
  if (kind === 'tree') {
    const ht = 2.6 + (seed % 13) * 0.11
    b.box(0x705038, 0, ht * 0.46, 0, 0.27, ht, 0.27)
    const col = [0x617736, 0x52682e, 0x829142, 0x485f32][seed % 4]
    b.shape(rock, col, [0, ht + 0.5, 0], [1.92, 1.93, 1.85], undefined, seed)
    if (near) {
      b.shape(rock, 0x788842, [0.53, ht + 1.4, 0.4], [1.61, 1.41, 1.55])
      for (let i = 0; i < 7; i++)
        b.shape(
          rock,
          0xee8d24,
          [1.78 * Math.cos(i * 2.4), ht + 0.45 * Math.sin(i), 1.69 * Math.sin(i * 2.4)],
          [0.105, 0.105, 0.105],
        )
    }
  } else if (kind === 'lamp') {
    b.box(0x485154, 0, 3.52, 0, 0.14, 7.04, 0.14)
    b.box(0x434847, 0, 7, -0.99, 0.105, 0.105, 2.1)
    b.box(0xd8d4c6, 0, 7.02, -2, 0.54, 0.18, 1.04)
  } else {
    const c = [0xece7db, 0x476475, 0x953629, 0xddd0ac, 0x275360, 0x454746][seed % 6]
    b.box(c, 0, 0.65, 0, 4.16, 0.82, 1.77)
    b.box(glass, -0.1, 1.19, 0, 2.59, 0.66, 1.64)
    b.box(c, -0.1, 1.54, 0, 2.5, 0.1, 1.66)
    if (near)
      for (const d of [-1, 1]) {
        b.shape(
          tube,
          0x292a29,
          [d * 1.35, 0.35, 0],
          [0.35, 1.87, 0.35],
          undefined,
          new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2),
        )
        b.box(cream, 2.09, 0.77, d * 0.53, 0.04, 0.22, 0.46)
        b.box(0xc5392c, -2.09, 0.77, d * 0.53, 0.04, 0.22, 0.46)
      }
  }
}

export function city(scene: T.Scene, sector: Sector) {
  const root = new T.Group()
  root.rotation.y = turn
  const map = surface(2048, 2048, (c) => paintBase(c, 2048, sector))
  map.wrapS = map.wrapT = T.ClampToEdgeWrapping
  const ground = new T.Mesh(
    new T.PlaneGeometry(500, 500),
    new T.MeshStandardMaterial({ map, roughness: 0.99 }),
  )
  ground.rotation.x = -Math.PI / 2
  ground.position.y = -0.018
  ground.receiveShadow = true
  root.add(ground, shells(sector.blocks))
  const near = new Batch(),
    far = new Batch(),
    outside = new Batch()
  for (const q of sector.blocks) facade(q.distance < 67 ? near : q.distance > 205 ? outside : far, q)
  for (const i of sector.items)
    furniture(Math.hypot(...i.at) < 67 ? near : Math.hypot(...i.at) > 205 ? outside : far, i)
  const perimeter = outside.build(false)
  perimeter.name = 'perimeter'
  perimeter.visible = false
  root.add(near.build(), far.build(false), perimeter)
  scene.add(root)
}
