import { city } from './city.ts'
import type { Sector } from '../geo/sector.ts'
import * as T from 'three'
import { random } from '../config.ts'
import { Batch, cone, rock, tube } from './batch.ts'
import { concrete, hazard, label, shadow } from './surfaces.ts'

const white = 0xefe9d8,
  amber = 0xffb400,
  red = 0xe45128,
  metal = 0x505654
const rng = random(115)
const pick = (colors: number[]) => colors[Math.floor(rng() * colors.length)]
const leaf = new T.BufferGeometry()
const coords: number[] = [],
  triangles: number[] = []
for (let i = 0; i <= 12; i++) {
  const t = i / 12
  const w = Math.sin(Math.PI * t) * 0.28 + 0.014,
    y = Math.sin(Math.PI * t * 0.9) - t * 0.94
  coords.push(t * 3, y - w * 0.84, -w, t * 3, y, 0, t * 3, y - w * 0.84, w)
  if (i < 12)
    for (let j = 0; j < 2; j++) {
      const k = 3 * i + j
      triangles.push(k, k + 1, k + 3, k + 3, k + 1, k + 4)
    }
}
leaf.setAttribute('position', new T.Float32BufferAttribute(coords, 3))
leaf.setIndex(triangles)
leaf.computeVertexNormals()
const frond = new T.MeshStandardMaterial({ side: T.DoubleSide })
function palm(b: Batch, x: number, z: number, h: number) {
  b.beam(0x7d6043, [x, 0, z], [x + 0.34, h, z], 0.234, undefined, true)
  for (let i = 0; i < h; i += 0.42) b.shape(tube, 0x765034, [x + (0.34 * i) / h, i, z], [0.26, 0.14, 0.26])
  for (let k = 0; k < 22; k++) {
    const len = 0.82 + rng() * 0.39
    b.shape(
      leaf,
      pick([0x4e641f, 0x345125, 0x708338, 0x738339, 0x58722d]),
      [x + 0.34, h, z],
      [len, len, len],
      frond,
      new T.Quaternion().setFromEuler(new T.Euler(0, k * 2.39, (k / 22) * 1.52 - 1.08, 'YXZ')),
    )
  }
  for (let i = 0; i < 8; i++)
    b.shape(rock, 0x5c4a26, [x + 0.32, h - 0.13 * rng(), z], [0.39, 0.64, 0.4], undefined, i)
}

function container(b: Batch, x: number, z: number, c: number, yaw: number) {
  b.origin(x, 0, z, yaw)
  b.box(c, 0, 1.36, 0, 6.1, 2.72, 2.53)
  for (let i = -12; i <= 12; i++) b.box(c, i * 0.235, 1.37, 0, 0.13, 2.47, 2.676)
  for (const y of [0.12, 2.63]) b.box(c, 0, y, 0, 6.21, 0.2, 2.78)
  for (let i = -1; i <= 1; i++) b.box(metal, 0, 1.34, i * 0.85, 6.25, 2.54, 0.067)
  b.origin()
}
function worksite(b: Batch) {
  for (const side of [-1, 1]) {
    for (let i = -8; i <= 8; i++) b.box(0xffcb49, i * 2, 0.021, side * 8.9, 1.37, 0.025, 0.146)
    for (let i = -4; i <= 4; i++) b.box(amber, side * 17.24, 0.021, i * 2, 0.14, 0.015, 1.39)
  }
  for (let j = -9; j <= 10; j++) {
    b.box(0x71706a, j * 2.18, 1.18, -11.65, 0.074, 2.36, 0.074)
    b.box(0x8c8173, j * 2.18, 0.15, -11.65, 0.54, 0.31, 0.35)
  }
  for (let y = 0.4; y < 2.4; y += 0.42) b.box(metal, 1, y, -11.65, 42, 0.038, 0.037)
  for (const z of [-10.2, 10.5])
    for (let i = -5; i <= 5; i++) {
      if (i >= 0 && i <= 2) continue
      b.origin(i * 3.59, 0, z)
      b.box(0xc7baa4, 0, 0.165, 0, 3.45, 0.33, 0.79)
      b.box(0xdbcebb, 0, 0.55, 0, 3.43, 0.68, 0.44)
      for (let k = -2; k <= 2; k++)
        b.box((i + k) % 2 === 0 ? red : white, k * 0.684, 0.65, 0, 0.678, 0.41, 0.456)
    }
  b.origin()
  for (const [x, z] of [
    [-13, 8.18],
    [-10, 8.18],
    [-1.4, 8.18],
    [1.18, 8.18],
    [8.35, 8.18],
    [16.77, 7.9],
    [16.77, 4.16],
    [3, -7],
    [6, -7],
    [-16, 4.34],
  ]) {
    b.box(0x292929, x, 0.061, z, 0.67, 0.122, 0.67)
    b.shape(cone, 0xff5616, [x, 0.535, z], [0.286, 0.901, 0.286])
    b.shape(cone, white, [x, 0.6, z], [0.203, 0.156, 0.203])
  }
  for (let n = 0; n < 3; n++)
    for (let i = 0; i < 5; i++) {
      b.origin(n === 0 ? -14.6 : n === 1 ? 18.4 : -9, 0, n === 0 ? 6.28 : n === 1 ? 6.5 : -8, n * 0.42)
      for (let k = -3; k <= 3; k++) b.box(0xa87242, 0, 0.21 + i * 0.25, k * 0.203, 2.25, 0.085, 0.18)
      for (let k = -1; k <= 1; k++) b.box(0x84522d, k * 0.96, 0.094 + i * 0.25, 0, 0.134, 0.159, 1.37)
    }
  b.origin()
  for (let i = 0; i < 430; i++) {
    const x = rng() * 36 - 18,
      z = rng() * 21 - 10.5,
      s = 0.024 + rng() ** 4 * 0.16
    if (Math.abs(x + 6.4) < 6.4 && Math.abs(z) < 5) continue
    b.shape(
      rock,
      pick([0x9f907c, 0x94816e, 0xbd9373, 0xa59582]),
      [x, 0.017, z],
      [s, s * 0.55, s * 0.8],
      undefined,
      x,
    )
  }

}
export function district(scene: T.Scene, sector: Sector) {
  city(scene, sector)
  const ground = new T.Mesh(new T.PlaneGeometry(46, 26), concrete())
  ground.material.map!.repeat.set(3, 2)
  ground.rotation.x = -Math.PI / 2
  ground.position.z = -1
  ground.receiveShadow = true
  scene.add(ground)
  const b = new Batch()
  // Keep the entire work zone inside the empty parcel, adjoining the two streets.
  for (const [x, z, h] of [
    [-21, -11, 10],
    [-21, 4, 9],
    [-21, 12, 10],
    [22, -11, 11],
    [22, 3, 9],
    [22, 11, 11],
    [-12, -17, 9],
    [5, -17, 10],
    [16, -17, 8],
  ])
    palm(b, x, z, h)
  const sign = label('TALLERES • LLEVANT', '#fff0d4', '#1d6667', 768, 128)
  b.box(0xffffff, -9, 5.1, -20.3, 9, 1.5, 0.15, sign)
  for (const x of [-14, -4]) b.box(metal, x, 3, -20.4, 0.15, 6, 0.22)
  container(b, -18, -4, 0x296672, Math.PI / 2)
  container(b, 17, -8, 0xae4729, 0.07)
  container(b, 9.6, -9, 0x3c6973, 0.04)
  container(b, -10, -15, 0x795044, -0.1)
  worksite(b)
  for (const x of [-18.4, 19.5]) {
    b.box(metal, x, 1.67, -6, 0.12, 3.34, 0.12)
    b.box(0xffffff, x, 2.73, -6, 1.43, 0.69, 0.08, hazard)
  }
  scene.add(b.build())
  const plane = new T.PlaneGeometry(1, 1)
  for (const [x, z, w, d] of [
    [-6.4, 0, 21, 16],
    [-6.4, 0, 17, 14],
    [-18, -4, 6, 9],
    [17, -8, 12, 5],
    [9.6, -9, 11, 5],
  ]) {
    const patch = new T.Mesh(plane, shadow)
    patch.rotation.x = -Math.PI / 2
    patch.position.set(x, 0.012, z)
    patch.scale.set(w, d, 1)
    scene.add(patch)
  }
}
