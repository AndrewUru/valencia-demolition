import * as T from 'three'
import type { ComplexMap, ComplexShape } from '../geo/complex.ts'
import type { XY } from '../geo/projection.ts'
import { Batch } from './batch.ts'

const EL_SALER = 158593755, CORTE_INGLES = 158684012, AQUA_TOWER = 1272354316
const coat = new T.MeshStandardMaterial({ roughness: 0.8, vertexColors: true, side: T.DoubleSide })

/** Triangles with one flat colour each, collected into a single mesh. */
class Shell {
  private position: number[] = []
  private color: number[] = []
  private tint = new T.Color()
  tri(color: number, ...points: [number, number, number][]) {
    this.tint.setHex(color)
    // Roofs and roads must face up whatever the direction of their ring.
    const [a, b, c] = points
    if ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) < 0) points.reverse()
    for (const p of points) {
      this.position.push(...p)
      this.color.push(this.tint.r, this.tint.g, this.tint.b)
    }
  }
  quad(color: number, a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number]) {
    this.tri(color, a, b, c, a, c, d)
  }
  /** Horizontal face bounded by a ring. */
  flat(color: number, ring: XY[], y: number) {
    const open = ring.length > 1 && ring[0][0] === ring.at(-1)![0] && ring[0][1] === ring.at(-1)![1] ? ring.slice(0, -1) : ring
    const points = open.map(([x, z]) => new T.Vector2(x, z))
    for (const f of T.ShapeUtils.triangulateShape(points, []))
      this.tri(color, ...(f.map((i) => [open[i][0], y, open[i][1]]) as [number, number, number][]))
  }
  build(cast: boolean) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, coat)
    mesh.castShadow = cast
    mesh.receiveShadow = true
    return mesh
  }
}

type Style = { wall: number; glass: number; roof: number; floor: number; share: number }
const styles: Record<number, Style> = {
  [CORTE_INGLES]: { wall: 0xd9d6cb, glass: 0x6f8790, roof: 0xb9b8ae, floor: 9, share: 0.26 },
  [EL_SALER]: { wall: 0xe6e2d7, glass: 0x88999c, roof: 0xc4c4bd, floor: 6.5, share: 0.3 },
  [AQUA_TOWER]: { wall: 0xc9d3d4, glass: 0x4d7180, roof: 0xaab0ae, floor: 4.3, share: 0.68 },
}
const walls = [0xd8cdb9, 0xcdbfa9, 0xdcd6c8, 0xc7a98d, 0xd2c8bd]

function building(shell: Shell, { osm, ring, height = 20, base = 0 }: ComplexShape) {
  // Aqua is mapped by parts, all of them clad in glass and pale panels.
  const aqua = osm >= 1272354315 && osm <= 1280955289
  const style = styles[osm] ?? { wall: aqua ? 0xd5dcda : walls[osm % walls.length], glass: aqua ? 0x5f8794 : 0x6d777b, roof: 0xb7b3a8, floor: 3.4, share: aqua ? 0.6 : 0.4 }
  const floors = Math.max(1, Math.round((height - base) / style.floor)), step = (height - base) / floors
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]]
    const strip = (y0: number, y1: number, color: number) =>
      shell.quad(color, [a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]])
    for (let k = 0; k < floors; k++) {
      const y = base + k * step, sill = y + step * (0.9 - style.share)
      strip(y, sill, style.wall)
      strip(sill, y + step * 0.9, style.glass)
      strip(y + step * 0.9, y + step, style.wall)
    }
  }
  shell.flat(style.roof, ring, height)
}

function road(shell: Shell, marks: Batch, { ring, width = 8 }: ComplexShape) {
  const side = ring.map((_, i) => {
    const a = ring[Math.max(0, i - 1)], b = ring[Math.min(ring.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
  })
  const at = (i: number, k: number, y: number): [number, number, number] => [ring[i][0] + side[i][0] * k, y, ring[i][1] + side[i][1] * k]
  const lanes = Math.max(1, Math.round((width - 1) / 3.3))
  for (let i = 1; i < ring.length; i++) {
    const w = width / 2
    shell.quad(0xb9b5aa, at(i - 1, -w - 2.2, -0.012), at(i, -w - 2.2, -0.012), at(i, w + 2.2, -0.012), at(i - 1, w + 2.2, -0.012))
    shell.quad(0x5b6063, at(i - 1, -w, 0.02), at(i, -w, 0.02), at(i, w, 0.02), at(i - 1, w, 0.02))
    const a = ring[i - 1], b = ring[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = -Math.atan2(b[1] - a[1], b[0] - a[0])
    for (let d = 5; d < l - 3; d += 11)
      for (let k = 1; k < lanes; k++) {
        const o = ((k / lanes) * 2 - 1) * (w - 0.5), t = d / l
        marks.box(0xe8e7df, a[0] + (b[0] - a[0]) * t + side[i][0] * o, 0.05, a[1] + (b[1] - a[1]) * t + side[i][1] * o, 3.6, 0.02, 0.2, undefined, yaw)
      }
  }
}

function roundabout(shell: Shell, marks: Batch, solids: Batch, { ring: [[x, z]], width: r = 50 }: ComplexShape) {
  // OSM draws the outer lane. On the orthophoto both ends of the bridge have
  // an island of 42 m of radius within a carriageway that reaches 71 m.
  const inner = Math.max(r - 23, r * 0.4), outer = r + 6, n = 72
  const point = (k: number, radius: number, y: number): [number, number, number] =>
    [x + radius * Math.cos((k / n) * 2 * Math.PI), y, z + radius * Math.sin((k / n) * 2 * Math.PI)]
  const band = (a: number, b: number, y: number, color: number) => {
    for (let k = 0; k < n; k++) shell.quad(color, point(k, a, y), point(k + 1, a, y), point(k + 1, b, y), point(k, b, y))
  }
  band(outer, outer + 4, -0.008, 0xb9b5aa)
  band(inner, outer, 0.026, 0x5b6063)
  band(inner - 0.6, inner, 0.05, 0xf0eee4)
  band(0, inner - 0.6, 0.03, 0xc9ab84)
  for (let k = 0; k < 8; k++) {
    const w = inner * 0.16, at = (k - 3.5) * inner * 0.22, l = Math.sqrt(Math.max(0, (inner - 3) ** 2 - (Math.abs(at) + w / 2) ** 2))
    if (l < 3) continue
    solids.box([0x7d9460, 0xb7795a, 0xd2cfc4][k % 3], x + at, 0.05, z, w, 0.06, l * 2)
  }
  for (const lane of [1, 2, 3, 4]) {
    const radius = inner + ((outer - inner) * lane) / 5, count = Math.round((radius * 2 * Math.PI) / 12)
    for (let k = 0; k < count; k++) {
      const a = (k / count) * 2 * Math.PI
      marks.box(0xe8e7df, x + radius * Math.cos(a), 0.055, z + radius * Math.sin(a), 3.4, 0.02, 0.2, undefined, -a - Math.PI / 2)
    }
  }
}

/** Plain lettering that helps to find each end of the bridge. */
function sign(text: string, at: [number, number, number], towards: XY, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 128
  const ink = canvas.getContext('2d')!
  ink.font = '600 88px Inter, "Inter Variable", sans-serif'
  ink.textAlign = 'center'
  ink.textBaseline = 'middle'
  ink.fillStyle = '#fff'
  ink.fillText(text, 512, 68)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  const mesh = new T.Mesh(new T.PlaneGeometry(height * 8, height), new T.MeshBasicMaterial({ map, color: 0x2f4a45, transparent: true, alphaTest: 0.35 }))
  mesh.position.set(...at)
  mesh.rotation.y = Math.atan2(towards[0] - at[0], towards[1] - at[2])
  return mesh
}

/** Streets, roundabouts and blocks beyond the complex. Scenery only: nothing here can be damaged. */
export function streets(map: ComplexMap) {
  const root = new T.Group()
  const ground = new Shell(), blocks = new Shell()
  const marks = new Batch(), solids = new Batch()
  for (const s of map.shapes) {
    if (s.kind === 'road') road(ground, marks, s)
    if (s.kind === 'roundabout') roundabout(ground, marks, solids, s)
    if (s.kind === 'building') building(blocks, s)
  }
  // El Saler: pyramid roof with a low dome over the main hall, placed on PNOA.
  const hall: XY[] = [[223, 257], [268, 271], [251, 320], [206, 303]], middle: XY = [237, 288]
  hall.forEach((a, i) => {
    const b = hall[(i + 1) % 4]
    blocks.quad(0xe9e7de, [a[0], 13, a[1]], [b[0], 13, b[1]], [b[0], 16, b[1]], [a[0], 16, a[1]])
    blocks.tri(0xd6d8d5, [a[0], 16, a[1]], [b[0], 16, b[1]], [middle[0], 22, middle[1]])
  })
  const cap = (x: number, z: number, y: number, r: number, h: number, color: number) => {
    const rings = 5, n = 32
    const p = (i: number, k: number): [number, number, number] => {
      const e = (i / rings) * Math.PI / 2, a = (k / n) * 2 * Math.PI
      return [x + r * Math.cos(e) * Math.cos(a), y + h * Math.sin(e), z + r * Math.cos(e) * Math.sin(a)]
    }
    for (let i = 0; i < rings; i++) for (let k = 0; k < n; k++) blocks.quad(color, p(i, k), p(i, k + 1), p(i + 1, k + 1), p(i + 1, k))
  }
  cap(middle[0], middle[1], 18.3, 15.5, 5, 0xe4e5e1)
  // White dome beside El Corte Inglés, also from PNOA.
  cap(328, -427, 27, 13.5, 6, 0xf0efe9)
  // Rows of trees along the Albereda and around both squares.
  const leaf = new T.DodecahedronGeometry(1)
  const tree = (x: number, z: number, k: number) => {
    solids.box(0x7a6550, x, 2, z, 0.5, 4, 0.5)
    solids.shape(leaf, k % 2 ? 0x5f7a4c : 0x6d8755, [x, 6, z], [3.2, 3.6, 3.2])
  }
  for (let i = 0; i < 26; i++) tree(-110 + i * 18, -291, i)
  for (let i = 0; i < 16; i++) tree(540 + i * 13, -297 - i * i * 0.5, i)
  for (let i = 0; i < 9; i++) tree(300 - i * 10, 262 + i * 27, i)
  root.add(ground.build(false), blocks.build(true), marks.build(false), solids.build())
  root.add(
    sign('EL SALER', [286, 18, 268], [368, 174], 7),
    sign('EL CORTE INGLÉS', [410, 31, -390], [446, -325], 7),
    sign('AQUA', [503, 20, -383], [446, -325], 7),
  )
  return root
}
