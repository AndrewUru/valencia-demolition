import * as T from 'three'
import { CRAFTS, type Arsenal, type CraftId } from '../physics/arsenal.ts'
import { Batch, cone, cube, glass, lineBetween, paint, sphere, tube, type V3 } from './batch.ts'
import { shadow } from './surfaces.ts'

/**
 * Original designs. The present-day machines follow generic proportions and the
 * science-fiction ones are only inspired by the genre. Every model looks along -x.
 */
type Model = {
  root: T.Group
  /** Turns with the barrel, then rises with it. */
  turret?: T.Group
  gun?: T.Group
  animate?: (a: Arsenal, time: number, dt: number) => void
}
const glow = new T.MeshBasicMaterial({ toneMapped: false })
const dark = 0x20262a, black = 0x14181a, steel = 0x596266
const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
const both = [-1, 1]
const quat = (x: number, y: number, z: number) => new T.Quaternion().setFromEuler(new T.Euler(x, y, z))
/** Disc or wheel whose axis is z. */
const wheel = (b: Batch, color: number, x: number, y: number, z: number, r: number, w: number) =>
  b.shape(tube, color, [x, y, z], [r, w, r], paint, quat(Math.PI / 2, 0, 0))
/** Cylinder along x. */
const pipe = (b: Batch, color: number, x0: number, x1: number, y: number, z: number, r: number, mat: T.Material = paint) =>
  b.beam(color, [x0, y, z], [x1, y, z], r, mat, true)
/** Joint for the barrel of a craft, relative to the hull. */
function mount(id: CraftId, root: T.Group) {
  const [f, up] = CRAFTS[id].pivot, turret = group(root, -f, up), gun = group(turret)
  return { turret, gun }
}
/** Flat tapered wing: root and tip chords in the x direction. */
function wing(color: number, y: number, z0: number, z1: number, front0: number, back0: number, front1: number, back1: number, thick = 0.2, rise = 0) {
  const v: number[] = []
  const quad = (a: V3, b: V3, c: V3, d: V3) => v.push(...a, ...b, ...c, ...a, ...c, ...d)
  const p = (x: number, z: number, h: number, lift: number): V3 => [x, y + lift + h, z]
  const t = thick / 2, e = thick / 5
  const top = [p(front0, z0, 0, 0), p(back0, z0, t, 0), p(back1, z1, e, rise), p(front1, z1, 0, rise)] as const
  const low = [p(front0, z0, -0.02, 0), p(back0, z0, -t, 0), p(back1, z1, -e, rise), p(front1, z1, -0.02, rise)] as const
  quad(...(top as unknown as [V3, V3, V3, V3])); quad(...(low as unknown as [V3, V3, V3, V3]))
  quad(top[1], low[1], low[2], top[2]); quad(top[3], low[3], low[2], top[2])
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, new T.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.2, side: T.DoubleSide, flatShading: true }))
  mesh.castShadow = true
  return mesh
}
function tracks(b: Batch, length: number, side: number, r: number, w: number) {
  const n = Math.round(length / (r * 1.75)), half = length / 2 - r
  for (const s of both) {
    b.box(black, 0, r * 2 - 0.06, s * side, half * 2, 0.12, w)
    b.box(black, 0, 0.07, s * side, half * 2, 0.14, w)
    for (const k of both) wheel(b, black, k * half, r, s * side, r, w)
    for (let i = 0; i < n; i++) {
      const x = -half + (i * 2 * half) / (n - 1)
      wheel(b, steel, x, r * 0.93, s * (side + 0.05), r * 0.72, w)
      wheel(b, dark, x, r * 0.93, s * (side + 0.09), r * 0.32, w)
    }
  }
}

function tank(): Model {
  const root = new T.Group(), sand = 0x8b8560, shade = 0x6d6a4c, b = new Batch()
  tracks(b, 7.6, 1.45, 0.52, 0.62)
  b.box(shade, 0, 0.95, 0, 6.6, 0.75, 2.3, paint)
  b.box(sand, 0.35, 1.5, 0, 6.6, 0.42, 3.4, paint)
  b.shape(cube, sand, [-3.25, 1.28, 0], [1.5, 0.34, 3.3], paint, quat(0, 0, 0.42))
  for (const s of both) {
    for (let i = 0; i < 6; i++) b.box(i % 2 ? sand : shade, -2.7 + i * 1.12, 1.13, s * 1.83, 1.06, 0.62, 0.09, paint)
    b.box(0xfff3c4, -3.62, 1.5, s * 1.2, 0.08, 0.16, 0.24, glow)
    pipe(b, dark, 3.2, 3.85, 1.52, s * 1.05, 0.17)
    b.box(0xff3b28, 3.67, 1.55, s * 1.5, 0.05, 0.12, 0.2, glow)
  }
  for (let i = 0; i < 6; i++) b.box(dark, 2.05 + i * 0.24, 1.73, 0, 0.12, 0.05, 2.1)
  root.add(b.build())
  const { turret, gun } = mount('tank', root), t = new Batch()
  t.box(sand, 0.35, 0, 0, 3.1, 0.78, 2.5, paint)
  for (const s of both) {
    t.shape(cube, shade, [-0.9, 0, s * 0.72], [1.7, 0.72, 1.2], paint, quat(0, s * 0.42, 0))
    for (let i = 0; i < 4; i++) t.shape(tube, dark, [-0.2 + i * 0.3, 0.28, s * 1.42], [0.09, 0.42, 0.09], paint, quat(s * 0.7, 0, 0.3))
  }
  t.box(shade, 2.25, -0.02, 0, 0.9, 0.6, 2.2, paint)
  t.shape(tube, dark, [0.3, 0.46, 0.62], [0.42, 0.16, 0.42], paint)
  t.box(0x27464f, -0.35, 0.52, -0.6, 0.45, 0.3, 0.45, glass)
  t.beam(steel, [0.4, 0.55, 0.62], [0.4, 0.85, 0.62], 0.06, paint, true)
  pipe(t, dark, 0.7, -0.7, 0.9, 0.62, 0.05)
  t.beam(dark, [1.8, 0.4, -0.9], [2, 2.5, -0.95], 0.018, paint, true)
  turret.add(t.build())
  const g = new Batch()
  g.box(shade, -1.55, 0, 0, 0.7, 0.62, 0.9, paint)
  pipe(g, sand, -1.6, -6.2, 0, 0, 0.115)
  pipe(g, shade, -3.4, -4.3, 0, 0, 0.18)
  pipe(g, dark, -6, -6.45, 0, 0, 0.16)
  gun.add(g.build())
  return { root, turret, gun }
}

function siege(): Model {
  const root = new T.Group(), grey = 0x68757a, pale = 0x89979b, b = new Batch()
  tracks(b, 7, 1.75, 0.6, 0.75)
  b.box(dark, 0, 1.25, 0, 5.8, 0.7, 3, paint)
  b.box(grey, 0, 1.75, 0, 5.4, 0.35, 3.8, paint)
  for (const x of both) for (const z of both) {
    b.beam(steel, [x * 2.4, 1.6, z * 1.8], [x * 3.7, 0.25, z * 2.9], 0.22)
    b.shape(tube, dark, [x * 3.7, 0.12, z * 2.9], [0.55, 0.22, 0.55])
  }
  b.shape(tube, dark, [0, 2.1, 0], [1.5, 0.5, 1.5], paint)
  b.shape(tube, pale, [0, 2.75, 0], [1.05, 1.1, 1.05], paint)
  b.box(0xffb400, 0, 1.76, 1.93, 5.2, 0.16, 0.03, paint)
  root.add(b.build())
  const { turret, gun } = mount('turret', root), t = new Batch()
  t.box(grey, 0.5, -0.55, 0, 2.6, 1.1, 1.9, paint)
  for (const s of both) t.box(pale, 0, 0, s * 1.15, 1.9, 1.5, 0.34, paint)
  t.shape(tube, dark, [1.25, 0.75, 0], [0.12, 1.4, 0.12])
  turret.add(t.build())
  const radar = group(turret, 1.25, 1.6), rd = new Batch()
  rd.shape(sphere, pale, [0, 0, 0], [0.2, 0.55, 0.95], paint)
  radar.add(rd.build())
  const g = new Batch()
  g.box(dark, 0.1, 0, 0, 1.6, 0.85, 1.9, paint)
  for (const s of both) {
    g.box(grey, -0.1, 0.35, s * 1.9, 2.4, 1.15, 0.95, paint)
    for (let i = 0; i < 6; i++) wheelX(g, 0xc4502f, -1.32, 0.1 + Math.floor(i / 3) * 0.48, s * (1.62 + (i % 3) * 0.28), 0.12)
  }
  gun.add(g.build())
  const barrels = both.map((s) => {
    const spin = group(gun, 0, 0, s * 0.75), r = new Batch()
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3
      pipe(r, steel, -0.6, -4.5, Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0.065)
    }
    for (const x of [-1.3, -2.9, -4.3]) wheelX(r, dark, x, 0, 0, 0.27, 0.14)
    spin.add(r.build())
    return spin
  })
  let rate = 0
  return { root, turret, gun, animate: (a, time, dt) => {
    radar.rotation.y = time * 1.6
    rate += ((a.timers[0] > 0 ? 26 : 0) - rate) * Math.min(1, dt * 5)
    for (const s of barrels) s.rotation.x += rate * dt
  } }
}
function wheelX(b: Batch, color: number, x: number, y: number, z: number, r: number, w = 0.06, mat: T.Material = paint) {
  pipe(b, color, x - w / 2, x + w / 2, y, z, r, mat)
}

function heli(): Model {
  const root = new T.Group(), green = 0x414c43, light = 0x566357, b = new Batch()
  b.shape(sphere, green, [-1.4, 0, 0], [4.1, 1.15, 0.95], paint)
  b.shape(sphere, 0x24434f, [-3.4, 0.55, 0], [1.7, 0.78, 0.68], glass)
  b.shape(sphere, 0x24434f, [-1.9, 0.95, 0], [1.6, 0.85, 0.7], glass)
  b.box(green, 0.6, 0.55, 0, 4, 1.35, 1.35, paint)
  b.beam(green, [1.6, 0.6, 0], [9.2, 1, 0], 0.62, paint)
  b.shape(cube, green, [9.4, 1.9, 0], [1.1, 2.5, 0.16], paint, quat(0, 0, -0.38))
  b.box(light, 8.7, 0.9, 0, 0.9, 0.1, 3, paint)
  for (const s of both) {
    b.shape(tube, dark, [0.9, 1.15, s * 0.86], [0.42, 2.6, 0.42], paint, quat(0, 0, Math.PI / 2))
    b.box(light, -0.2, -0.05, s * 1.9, 1.25, 0.13, 2.4, paint)
    pipe(b, dark, -1.4, 0.7, -0.4, s * 2.4, 0.34)
    for (let i = 0; i < 7; i++) wheelX(b, 0xc4502f, -1.42, -0.4 + (i ? Math.sin(i) * 0.2 : 0), s * 2.4 + (i ? Math.cos(i) * 0.2 : 0), 0.055)
    pipe(b, 0xd9d9cf, -1.5, 0.6, -0.4, s * 3.05, 0.13)
    b.beam(steel, [-1.6, -0.7, s * 0.6], [-1.8, -1.75, s * 1.25], 0.07, paint, true)
    b.beam(steel, [1.2, -0.5, s * 0.5], [1.4, -1.75, s * 1.25], 0.07, paint, true)
    pipe(b, dark, -3.1, 2.3, -1.78, s * 1.25, 0.075)
  }
  b.shape(tube, dark, [0.1, 1.75, 0], [0.22, 0.9, 0.22], paint)
  b.box(0xff3020, 9.9, 3, 0, 0.12, 0.12, 0.2, glow)
  root.add(b.build())
  const { turret, gun } = mount('heli', root), g = new Batch()
  g.shape(sphere, dark, [0, 0, 0], [0.4, 0.4, 0.4], paint)
  pipe(g, steel, 0, -1.6, 0, 0, 0.075)
  gun.add(g.build())
  const main = group(root, 0.1, 2.25), r = new Batch()
  for (let i = 0; i < 4; i++) r.shape(cube, black, [Math.cos((i * Math.PI) / 2) * 3.6, 0, Math.sin((i * Math.PI) / 2) * 3.6], [6.8, 0.06, 0.42], paint, (-i * Math.PI) / 2)
  r.shape(tube, dark, [0, 0, 0], [0.45, 0.22, 0.45], paint)
  main.add(r.build(false))
  const disc = new T.Mesh(new T.CircleGeometry(7, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: 0.12, depthWrite: false, side: T.DoubleSide }))
  main.add(disc)
  const tail = group(root, 9.75, 2.2, 0.35), q = new Batch()
  for (let i = 0; i < 3; i++) q.shape(cube, black, [0, 0, 0], [2.6, 0.2, 0.05], paint, quat(0, 0, (i * Math.PI) / 3))
  tail.add(q.build(false))
  return { root, turret, gun, animate: (_, time) => { main.rotation.y = time * 31; tail.rotation.z = time * 43 } }
}

function jet(): Model {
  const root = new T.Group(), grey = 0x8b979d, low = 0x6e7a80, b = new Batch()
  pipe(b, grey, -3.4, 6.4, 0, 0, 1.02)
  b.shape(cone, grey, [-5.4, 0, 0], [1.02, 4.1, 1.02], paint, quat(0, 0, Math.PI / 2))
  b.shape(sphere, 0x1f3a48, [-3.6, 0.85, 0], [2, 0.72, 0.62], glass)
  b.box(low, 1.2, 0.95, 0, 7, 0.5, 0.75, paint)
  for (const s of both) {
    b.box(low, -0.4, -0.12, s * 1.3, 4.6, 1.25, 0.95, paint)
    b.box(black, -2.72, -0.12, s * 1.3, 0.06, 1.05, 0.75)
    pipe(b, dark, 6.2, 7.6, 0, s * 0.72, 0.62)
    wheelX(b, 0xffa04a, 7.62, 0, s * 0.72, 0.5, 0.05, glow)
    for (const z of [2.6, 4]) pipe(b, 0x55605a, 0, 2.6, -0.62, s * z, 0.24)
    root.add(wing(grey, 0, s * 1.1, s * 6.6, -1.6, 4.4, 2.6, 4.6, 0.32))
    root.add(wing(low, 0.05, s * 1, s * 3.6, 5.2, 7.6, 6.9, 8, 0.2))
    const fin = wing(grey, 0, 0.4, 3.4, 4.4, 7.4, 6.5, 7.9, 0.2)
    fin.rotation.x = -Math.PI / 2 + s * 0.3
    fin.position.set(0, 0.5, s * 0.9)
    root.add(fin)
    b.box(s < 0 ? 0xff3524 : 0x3dff66, 3.4, 0.02, s * 6.62, 0.35, 0.08, 0.06, glow)
  }
  root.add(b.build())
  return { root, animate: flames(root, [[7.7, 0, 0.72], [7.7, 0, -0.72]], 0xff9a3d, 0.45) }
}
/** Exhaust that grows with speed. */
function flames(root: T.Group, at: V3[], color: number, r: number) {
  const mat = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
  const list = at.map((p) => {
    const m = new T.Mesh(new T.ConeGeometry(r, 1, 12, 1, true).translate(0, 0.5, 0).rotateZ(-Math.PI / 2), mat)
    m.position.set(...p)
    root.add(m)
    return m
  })
  return (a: Arsenal, time: number) => list.forEach((m, i) => m.scale.set(1.2 + a.speed * 0.045 + Math.sin(time * 50 + i) * 0.35, 1, 1))
}

/** Two-bone leg in the plane of travel. Returns a function that places the foot. */
function leg(root: T.Group, hip: V3, l1: number, l2: number, bend: number, build: (upper: Batch, lower: Batch, foot: Batch) => void) {
  const upper = group(root, ...hip), lower = group(upper, 0, -l1), foot = group(lower, 0, -l2)
  const parts = [new Batch(), new Batch(), new Batch()] as const
  build(...parts)
  ;[upper, lower, foot].forEach((g, i) => g.add(parts[i].build()))
  return (x: number, y: number) => {
    // x forward of the hip, y height of the ankle over the ground.
    const dx = -x, dy = y - upper.position.y, d = Math.min(l1 + l2 - 0.02, Math.hypot(dx, dy))
    const base = Math.atan2(dx, -dy), a = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)), k = Math.acos((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2))
    upper.rotation.z = base + bend * a
    lower.rotation.z = -bend * (Math.PI - k)
    foot.rotation.z = -upper.rotation.z - lower.rotation.z
  }
}
/** Foot path: pushes back on the ground, then lifts and swings ahead. */
function gait(phase: number, stride: number, lift: number): [number, number] {
  const t = ((phase % 1) + 1) % 1
  return t < 0.62 ? [stride * (0.5 - t / 0.62), 0] : [stride * (-0.5 + (t - 0.62) / 0.38), Math.sin(((t - 0.62) / 0.38) * Math.PI) * lift]
}

function mech(): Model {
  const root = new T.Group(), plate = 0xb8442f, frame = 0x343c42, pale = 0xc9cdc6, hips = group(root)
  const h = new Batch()
  h.box(frame, 0, 6.6, 0, 1.9, 1.1, 2.6, paint)
  h.shape(sphere, steel, [0, 7.4, 0], [0.9, 0.8, 0.9], paint)
  for (const s of both) wheel(h, dark, 0, 6.5, s * 1.65, 0.75, 0.9)
  hips.add(h.build())
  const legs = both.map((s) => leg(hips, [0, 6.5, s * 1.75], 3.3, 3.3, 1, (u, l, f) => {
    u.box(frame, 0, -1.6, 0, 0.8, 3.3, 0.8, paint)
    u.box(plate, -0.35, -1.4, 0, 0.75, 2.2, 1.15, paint)
    wheel(l, steel, 0, 0, 0, 0.62, 1.2)
    l.box(frame, 0, -1.6, 0, 0.7, 3.2, 0.75, paint)
    l.box(pale, -0.35, -1.7, 0, 0.75, 2.3, 1.2, paint)
    l.beam(steel, [0.55, -0.4, 0], [0.4, -2.8, 0], 0.13, paint, true)
    f.box(dark, -0.45, 0.25, 0, 2.5, 0.5, 1.5, paint)
    f.box(plate, -0.9, 0.58, 0, 1.3, 0.3, 1.3, paint)
  }))
  // Everything above the waist turns with the guns.
  const { turret, gun } = mount('mech', root), t = new Batch()
  t.box(frame, 0.1, -0.4, 0, 2.5, 2.9, 3.4, paint)
  t.shape(cube, plate, [-1.05, 0.1, 0], [1.5, 2, 3.5], paint, quat(0, 0, -0.16))
  t.box(pale, -1.75, -0.6, 0, 0.5, 0.75, 1.5, paint)
  t.shape(sphere, 0x63d3ff, [-1.92, 0.35, 0], [0.22, 0.42, 0.42], glow)
  t.box(frame, -0.5, 1.75, 0, 1.5, 1, 1.35, paint)
  t.box(plate, -0.45, 2.35, 0, 1.7, 0.3, 1.5, paint)
  t.box(0x7fe3ff, -1.28, 1.8, 0, 0.08, 0.2, 1.05, glow)
  for (const s of both) {
    t.shape(sphere, plate, [0, 0.55, s * 2.6], [1.25, 1.2, 1.15], paint)
    t.box(frame, 0.6, 2, s * 2.55, 2, 1.25, 1.35, paint)
    for (let i = 0; i < 6; i++) wheelX(t, 0xf08a3a, -0.42, 1.7 + Math.floor(i / 3) * 0.55, s * (2.15 + (i % 3) * 0.4), 0.15)
    t.box(pale, 1.55, 0.2, s * 0.95, 0.9, 2.3, 1, paint)
    pipe(t, dark, 1.9, 2.4, 0.9, s * 0.95, 0.32)
  }
  turret.add(t.build())
  const g = new Batch()
  for (const s of both) {
    g.shape(sphere, frame, [0, 0, s * 4.1], [0.75, 0.75, 0.75], paint)
    g.box(plate, -1.6, 0, s * 4.1, 2.7, 1.2, 1.15, paint)
    g.box(dark, -1.7, -0.75, s * 4.1, 1.9, 0.4, 0.7, paint)
    pipe(g, steel, -2.9, -5.1, 0, s * 4.1, 0.34)
    pipe(g, 0x55c8ff, -3.2, -4.7, 0, s * 4.1, 0.37, glow)
    pipe(g, dark, -4.75, -5.35, 0, s * 4.1, 0.46)
  }
  gun.add(g.build())
  const base = turret.position.y
  return { root, turret, gun, animate: (a) => {
    const p = a.stride / 7.2, amount = Math.min(1, (Math.abs(a.speed) + Math.abs(a.angular) * 3) / 2.5)
    legs.forEach((place, i) => {
      const [x, y] = gait(p + i * 0.5, 4.2 * amount * (a.speed < 0 ? -1 : 1), 1.3 * amount)
      place(x, y + 0.02)
    })
    const bob = -0.35 + Math.abs(Math.sin(p * Math.PI * 2)) * 0.22 * amount
    hips.position.y = 0
    turret.position.y = base + bob * 0.4
  } }
}

function walker(): Model {
  const root = new T.Group(), hull = 0x8d9599, shade = 0x6a7377, b = new Batch(), body = group(root)
  b.box(hull, 0.5, 15.2, 0, 13, 4, 4.6, paint)
  b.shape(cube, shade, [0.5, 17.5, 0], [11.4, 0.9, 3.4], paint)
  b.shape(cube, hull, [-6.3, 15.4, 0], [1.8, 3.2, 3.8], paint)
  b.box(shade, 7.4, 15, 0, 1.2, 3.1, 3.6, paint)
  b.box(shade, 0.5, 12.7, 0, 10.4, 1.2, 3, paint)
  for (const s of both) {
    for (let i = 0; i < 5; i++) b.box(i % 2 ? shade : hull, -4.4 + i * 2.45, 14.7, s * 2.36, 2.3, 2.5, 0.22, paint)
    b.box(0xffb347, 0.5, 16.6, s * 2.34, 10, 0.12, 0.05, glow)
    for (const x of [-4.2, 5.2]) wheel(b, dark, x, 12.4, s * 2.2, 1.15, 1.1)
  }
  pipe(b, dark, -6.8, -9.2, 14.9, 0, 0.85)
  body.add(b.build())
  const legs = [-4.2, 5.2].flatMap((x) => both.map((s) => leg(root, [x, 12.4, s * 3], 6, 6, x < 0 ? -1 : 1, (u, l, f) => {
    u.box(hull, 0, -3, 0, 1.15, 6, 0.9, paint)
    u.box(shade, 0, -2.4, s * 0.5, 0.8, 3.6, 0.2, paint)
    wheel(l, dark, 0, 0, 0, 0.95, 1.25)
    l.box(shade, 0, -3, 0, 0.95, 5.8, 0.8, paint)
    l.beam(steel, [0.6, -0.5, 0], [0.5, -4.8, 0], 0.16, paint, true)
    f.shape(tube, dark, [0, 0.28, 0], [1.5, 0.55, 1.5], paint)
    f.shape(cone, hull, [0, 0.85, 0], [1.2, 0.7, 1.2], paint)
  })))
  const { turret, gun } = mount('walker', root), g = new Batch()
  g.box(hull, -1.1, 0.3, 0, 4.4, 2.5, 3, paint)
  g.shape(cube, shade, [-3.6, 0, 0], [1.5, 1.8, 2.6], paint, quat(0, 0, 0.12))
  g.box(0xff5a3c, -3.38, 0.75, 0, 0.2, 0.26, 2.3, glow)
  g.box(shade, -0.6, 1.75, 0, 2.6, 0.5, 2, paint)
  for (const s of both) {
    g.box(dark, -2, -0.6, s * 1.75, 2, 0.75, 0.6, paint)
    pipe(g, steel, -2.8, -5.6, -0.6, s * 1.75, 0.2)
    pipe(g, dark, -5, -5.7, -0.6, s * 1.75, 0.29)
  }
  pipe(g, dark, -3.6, -5.4, -0.85, 0, 0.42)
  wheelX(g, 0xff2a55, -5.42, -0.85, 0, 0.32, 0.06, glow)
  gun.add(g.build())
  const high = turret.position.y
  return { root, turret, gun, animate: (a) => {
    const p = a.stride / 11, amount = Math.min(1, (Math.abs(a.speed) + Math.abs(a.angular) * 6) / 2)
    legs.forEach((place, i) => {
      const [x, y] = gait(p + [0, 0.5, 0.75, 0.25][i], 6 * amount * (a.speed < 0 ? -1 : 1), 1.9 * amount)
      place(x, y + 0.02)
    })
    body.position.y = Math.sin(p * Math.PI * 4) * 0.16 * amount
    turret.position.y = high + body.position.y
  } }
}

function ufo(): Model {
  const root = new T.Group(), body = group(root), b = new Batch(), metal = 0xaab4b8, shell = new T.MeshStandardMaterial({ roughness: 0.24, metalness: 0.65 })
  const lathe = new T.LatheGeometry([[0, -1.7], [2, -1.75], [3.2, -1.3], [7.4, -0.35], [8.6, 0], [7.4, 0.4], [3.6, 1.35], [2.9, 1.5], [0, 1.55]].map(([x, y]) => new T.Vector2(x, y)), 48)
  b.shape(lathe, metal, [0, 0, 0], [1, 1, 1], shell)
  b.shape(sphere, 0x2c6a5c, [0, 1.5, 0], [2.8, 1.75, 2.8], glass)
  b.shape(tube, 0x7dffc4, [0, -1.72, 0], [1.5, 0.12, 1.5], glow)
  b.shape(tube, dark, [0, -1.55, 0], [2.3, 0.3, 2.3], paint)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    b.shape(cube, 0x7b878c, [Math.cos(a) * 5.6, 0.72, Math.sin(a) * 5.6], [3.4, 0.1, 0.16], paint, quat(0, -a, 0))
  }
  body.add(b.build())
  const ring = group(body), r = new Batch()
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    r.shape(sphere, i % 4 ? 0x7dffc4 : 0xffe07a, [Math.cos(a) * 8.1, -0.2, Math.sin(a) * 8.1], [0.24, 0.2, 0.24], glow)
  }
  ring.add(r.build(false))
  return { root, animate: (a, time) => {
    ring.rotation.y = time * 1.7
    body.position.y = Math.sin(time * 1.4) * 0.35
    body.rotation.z = a.speed * 0.006
    body.rotation.x = -a.side * 0.006
  } }
}

function star(): Model {
  const root = new T.Group(), white = 0xd7d8d2, red = 0xb23a2c, grey = 0x788287, b = new Batch()
  b.shape(cone, white, [-4.6, 0, 0], [0.75, 6.4, 0.95], paint, quat(0, 0, Math.PI / 2))
  b.box(white, 1, 0.05, 0, 5, 1.2, 1.7, paint)
  b.box(grey, 1.6, 0.75, 0, 3.6, 0.45, 1.1, paint)
  b.shape(sphere, 0x21414d, [-1.5, 0.72, 0], [1.35, 0.6, 0.55], glass)
  b.box(red, -3.2, 0.5, 0, 1.6, 0.05, 0.5, paint)
  for (const s of both) {
    pipe(b, grey, 0.2, 4.6, 0.15, s * 1.45, 0.62)
    wheelX(b, dark, 0.1, 0.15, s * 1.45, 0.5, 0.1)
    wheelX(b, 0x7fd8ff, 4.65, 0.15, s * 1.45, 0.48, 0.06, glow)
    // Swept-forward main wings with a cannon at each tip, and canted fins above.
    root.add(wing(white, 0.1, s * 1.4, s * 5.2, 0.2, 3.9, -1.3, 0.5, 0.26, -0.75))
    root.add(wing(red, 0.16, s * 2.6, s * 3.3, 0.05, 2.9, -0.2, 2.2, 0.27, -0.12))
    const fin = wing(white, 0, 0.2, 2.6, 2.2, 4.4, 3.9, 5, 0.18)
    fin.rotation.x = -Math.PI / 2 + s * 0.62
    fin.position.set(0, 0.6, s * 1.5)
    root.add(fin)
    for (const h of [0.28, -0.28]) {
      pipe(b, grey, 0.8, -4, -0.68 + h, s * (h > 0 ? 5.2 : 5), 0.13)
      wheelX(b, 0x6dff5a, -4.02, -0.68 + h, s * (h > 0 ? 5.2 : 5), 0.1, 0.1, glow)
    }
  }
  root.add(b.build())
  return { root, animate: flames(root, [[4.7, 0.15, 1.45], [4.7, 0.15, -1.45]], 0x55b8ff, 0.42) }
}

const builders: Record<CraftId, () => Model> = { tank, turret: siege, heli, jet, mech, walker, ufo, star }
const shotShape: Record<string, { r: number; l: number }> = {
  shell: { r: 0.2, l: 2.6 }, round: { r: 0.06, l: 5 }, rocket: { r: 0.17, l: 2 }, bolt: { r: 0.17, l: 5.5 }, bomb: { r: 0.4, l: 2.2 },
}
const MAX = 96

export class ArsenalView {
  private models = new Map<CraftId, Model>()
  private current?: Model
  private blob = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadow)
  private shots = new T.InstancedMesh(tube, glow, MAX)
  private beam: T.Mesh
  private marker: T.Mesh
  private pose = new T.Object3D()
  private tint = new T.Color()
  private time = 0
  private scene: T.Scene
  constructor(scene: T.Scene) {
    this.scene = scene
    this.shots.frustumCulled = false
    this.shots.count = 0
    this.shots.setColorAt(0, this.tint)
    const clear = { transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }
    this.beam = new T.Mesh(new T.CylinderGeometry(0.3, 1, 1, 28, 1, true), new T.MeshBasicMaterial({ color: 0x4fe0a4, opacity: 0.34, ...clear }))
    this.marker = new T.Mesh(new T.RingGeometry(3.4, 4.2, 36).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0xffa62e, opacity: 0.8, ...clear, depthTest: false }))
    this.marker.renderOrder = 3
    this.beam.visible = this.marker.visible = this.blob.visible = false
    scene.add(this.shots, this.beam, this.marker, this.blob)
  }
  sync(a: Arsenal, dt: number, inside: boolean) {
    this.time += dt
    const c = a.craft
    let model: Model | undefined
    if (c) {
      model = this.models.get(c.id)
      if (!model) {
        this.models.set(c.id, (model = builders[c.id]()))
        this.scene.add(model.root)
      }
    }
    if (this.current !== model) {
      if (this.current) this.current.root.visible = false
      this.current = model
    }
    this.beam.visible = this.marker.visible = this.blob.visible = false
    this.shots.count = 0
    if (!c || !model) return
    model.root.visible = !inside
    model.root.position.set(a.x, a.y, a.z)
    const jet = c.mode === 'jet', nose = jet ? -a.rise * 0.011 : c.mode === 'hover' && c.id !== 'ufo' ? a.speed * 0.008 : 0
    model.root.rotation.set(c.id === 'ufo' ? 0 : -a.bank + (c.id === 'heli' ? -a.side * 0.012 : 0), a.heading, nose, 'YZX')
    if (model.turret) model.turret.rotation.y = a.yaw
    if (model.gun) model.gun.rotation.z = -a.pitch
    model.animate?.(a, this.time, dt)
    if (c.mode !== 'ground') {
      const s = c.radius * 4.2 * (1 + a.y * 0.008)
      this.blob.visible = true
      this.blob.position.set(a.x, 0.09, a.z)
      this.blob.scale.set(s, 1, s)
    }

    const o = this.pose
    for (const s of a.shots) {
      if (this.shots.count >= MAX) break
      const { r, l } = shotShape[s.weapon.kind], n = Math.hypot(s.v.x, s.v.y, s.v.z) || 1
      const big = s.weapon.energy > 3 ? 2.1 : 1
      lineBetween(o, s.at, { x: s.at.x - (s.v.x / n) * l * big, y: s.at.y - (s.v.y / n) * l * big, z: s.at.z - (s.v.z / n) * l * big }, r * big)
      o.updateMatrix()
      this.shots.setMatrixAt(this.shots.count, o.matrix)
      this.shots.setColorAt(this.shots.count++, this.tint.setHex(s.weapon.color))
    }
    this.shots.instanceMatrix.needsUpdate = true
    this.shots.instanceColor!.needsUpdate = true
    if (a.beam) {
      this.beam.visible = true
      lineBetween(this.beam, a.beam.to, a.beam.from, 5.2 + Math.sin(this.time * 22) * 0.3)
    }
    const land = a.impactPoint
    if (land) {
      this.marker.visible = true
      this.marker.position.set(land.x, 0.3, land.z)
    }
  }
}
