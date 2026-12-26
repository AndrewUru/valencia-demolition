import * as T from 'three'
import type { ComplexMap, ComplexShape } from '../geo/complex.ts'
import { Batch } from './batch.ts'

const matt = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.85, side: T.DoubleSide })
const outline = ({ ring }: ComplexShape) => new T.Shape(ring.map(([x, z]) => new T.Vector2(x, -z)))
const box = ({ ring }: ComplexShape) => {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
  return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }
}

/**
 * Surroundings of the mission in the frame of the complex. Outlines come from
 * OpenStreetMap. The volumes of objectives that are not modelled yet only show
 * position and footprint: their heights are estimates and they cannot be damaged.
 */
export function complexScene(map: ComplexMap) {
  const root = new T.Group()
  const b = new Batch()
  b.box(0xc8c3b4, 100, -0.4, 0, 3200, 0.6, 3200)
  const flat = (kind: string, color: number, y: number) => {
    const shapes = map.shapes.filter((s) => s.kind === kind).map(outline)
    const mesh = new T.Mesh(new T.ShapeGeometry(shapes), matt(color))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    mesh.receiveShadow = true
    root.add(mesh)
  }
  // Pools are drained for the works, so machines may cross them.
  flat('green', 0x8a9d6b, -0.06)
  flat('water', 0x9fcfd4, -0.02)
  for (const { ring } of map.shapes.filter((s) => s.kind === 'water'))
    for (let i = 1; i < ring.length; i++)
      b.beam(0xf4f3e8, [ring[i - 1][0], 0.02, ring[i - 1][1]], [ring[i][0], 0.02, ring[i][1]], 0.45)
  // Joints every ten metres on the main axis give the eye a scale to read.
  for (let x = -100; x <= 100; x += 10) b.box(0xb0ab9c, x, -0.09, 0, 0.12, 0.02, 15)

  const extrude = (shape: ComplexShape, y: number, height: number, color: number) => {
    const mesh = new T.Mesh(new T.ExtrudeGeometry(outline(shape), { depth: height, bevelEnabled: false }), matt(color))
    mesh.rotation.x = -Math.PI / 2
    mesh.position.y = y
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  const dome = (shape: ComplexShape, height: number, color: number) => {
    const { x0, x1, z0, z1 } = box(shape)
    const geo = new T.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2)
    const mesh = new T.Mesh(geo, matt(color))
    mesh.scale.set((x1 - x0) / 2, height, (z1 - z0) / 2)
    mesh.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  }
  for (const s of map.shapes) {
    const { x0, x1, z0, z1 } = box(s)
    if (s.kind === 'palau') dome(s, 70, 0xe2e0d8)
    if (s.kind === 'agora') dome(s, s.height ?? 80, 0x7f8bb0)
    if (s.kind === 'montolivet') extrude(s, 7, 1.6, 0xb9b8b2)
    if (s.kind === 'museu') {
      // Seventeen repeated bays, as counted on the orthophoto.
      const n = 17, w = (x1 - x0) / n
      extrude(s, 0, 24, 0xdcdad1)
      for (let i = 0; i < n; i++) {
        const x = x0 + (i + 0.5) * w
        for (const d of [-1, 1]) b.beam(0xe9e7de, [x + (d * w) / 2, 24, z1 - 2], [x, 38, (z0 + z1) / 2], 1.1)
        b.beam(0xe9e7de, [x, 38, (z0 + z1) / 2], [x, 24, z0 + 2], 1.1)
      }
    }
    if (s.kind === 'umbracle') {
      const steps = 8, mid = (z0 + z1) / 2, r = (z1 - z0) / 2
      for (let x = x0 + 14; x <= x1 - 14; x += 6)
        for (let k = 0; k < steps; k++) {
          const p = (t: number): [number, number, number] => [x, 1 + 17 * Math.sin(t * Math.PI), mid - r * Math.cos(t * Math.PI)]
          b.beam(0xeeede6, p(k / steps), p((k + 1) / steps), 0.55)
        }
    }
  }
  root.add(b.build())
  return root
}
