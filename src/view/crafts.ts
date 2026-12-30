import * as T from 'three'
import { CRAFTS, type Arsenal, type CraftId } from '../physics/arsenal.ts'
import type { V3 } from './batch.ts'
import { both, camouflage, decal, foil, Kit, lamp, loft, matt, metal, mirrored, pane, prism, runningGear, section, stencil } from './kit.ts'
import { axleOf, bodywork, tyre, WHEEL } from './cars.ts'
import { SIZES } from '../traffic/traffic.ts'
import { hazard } from './surfaces.ts'

/** Original designs with generic proportions; they do not copy any real vehicle. */
export type Model = {
  root: T.Group
  /** Turns with the barrel, then rises with it. */
  turret: T.Group
  gun: T.Group
  animate: (a: Arsenal, time: number, dt: number) => void
}
const dark = 0x2b3033, black = 0x16191b, steel = 0x6d7473, glass = 0x23424c, rubber = 0x202325
const group = (parent: T.Object3D, x = 0, y = 0, z = 0) => {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
/** Joint for the barrel of a craft, relative to the hull. */
function mount(id: CraftId, root: T.Group) {
  const [f, up] = CRAFTS[id].pivot, turret = group(root, -f, up)
  return { turret, gun: group(turret) }
}
/** Seconds since the main weapon last fired. */
const since = (a: Arsenal) => (a.timers[0] > 0 ? a.craft!.weapons[0].cooldown - a.timers[0] : 9)

function tank(): Model {
  const root = new T.Group(), hull = group(root), sand = 0x8f8c6c, shade = 0x7d7a5e
  const k = new Kit(camouflage(0.13, 1.25))
  k.add(prism([[-3.55, 0.98], [-3.1, 0.52], [3.2, 0.52], [3.7, 1], [3.7, 1.5], [-3.2, 1.3]], 1.08), shade)
  k.add(prism([[-3.95, 1.1], [-3.92, 1.24], [-1.75, 1.76], [3.35, 1.76], [3.82, 1.6], [3.82, 1.2], [3.5, 1.1], [-3.7, 1.04]], 1.8, 0.07), sand)
  // Sloped front: rows of armour blocks, the driver's hatch and light clusters.
  const slope = Math.atan2(0.52, 2.17)
  for (const [row, x] of [-3.42, -2.77].entries())
    for (let i = 0; i < 6; i++)
      if (row === 0 || i < 2 || i > 3) k.block(i % 3 ? sand : shade, x, 1.24 + (x + 3.92) * Math.tan(slope) + 0.05, -1.35 + i * 0.54, 0.6, 0.11, 0.5, undefined, slope)
  k.rod(shade, [-1.45, 1.74, 0], [-1.45, 1.83, 0], 0.36, undefined, 0.33, 20)
  for (const z of [-0.2, 0, 0.2]) k.block(glass, -1.86, 1.83, z, 0.12, 0.12, 0.17, pane)
  k.rod(steel, [-1.45, 1.83, -0.2], [-1.45, 1.86, 0.2], 0.03, metal)
  for (const s of both) {
    k.block(dark, -3.62, 1.44, s * 1.36, 0.22, 0.2, 0.46, matt)
    for (const z of [1.25, 1.46]) k.rod(0xfff2c8, [-3.72, 1.44, s * z], [-3.75, 1.44, s * z], 0.075, lamp)
    for (const z of [1.1, 1.62]) k.rod(dark, [-3.75, 1.3, s * z], [-3.5, 1.66, s * z], 0.018, metal)
    k.rod(dark, [-3.63, 1.6, s * 1.1], [-3.63, 1.6, s * 1.62], 0.018, metal)
    // Tow hooks, mudguards and side skirts with their fixings.
    k.rod(steel, [-3.62, 0.86, s * 0.7], [-3.86, 0.86, s * 0.7], 0.075, metal)
    for (const [x, y] of [[-3.86, 0.92], [3.86, 0.98]]) k.block(rubber, x, y, s * 1.45, 0.05, 0.42, 0.62, matt)
    for (let i = 0; i < 6; i++) {
      const x = -2.98 + i * 1.16, thick = i < 2 ? 0.15 : 0.07
      k.block(i % 2 ? sand : shade, x, 0.94, s * (1.8 + thick / 2), 1.12, 0.56, thick)
      k.studs(steel, [x - 0.42, 1.13, s * (1.8 + thick)], [x + 0.42, 1.13, s * (1.8 + thick)], 4, [0, 0, s])
      k.chip(rubber, x, 0.6, s * 1.82, 1.1, 0.16, 0.035, matt)
    }
    // Stowage along the deck: tow cable, box and tools.
    const cable: V3[] = [[-1.5, 1.8, 1.62], [0.2, 1.8, 1.7], [2.2, 1.8, 1.62], [3.1, 1.8, 1.45]]
    for (let i = 0; i < 3; i++) k.rod(0x44433d, [cable[i][0], cable[i][1], s * cable[i][2]], [cable[i + 1][0], cable[i + 1][1], s * cable[i + 1][2]], 0.03, metal, 0.03, 8)
    k.block(shade, 2.75, 1.86, s * 1.42, 0.9, 0.2, 0.42)
    k.rod(0x7a5a38, [0.8, 1.81, s * 1.5], [2.1, 1.81, s * 1.5], 0.024, matt, 0.024, 8)
    // Engine deck: fans under a grille.
    k.rod(dark, [2.55, 1.74, s * 0.62], [2.55, 1.79, s * 0.62], 0.5, metal, 0.5, 26)
    k.rod(black, [2.55, 1.78, s * 0.62], [2.55, 1.8, s * 0.62], 0.43, matt, 0.43, 26)
    k.rod(steel, [2.55, 1.79, s * 0.62], [2.55, 1.82, s * 0.62], 0.1, metal)
    for (let i = 0; i < 6; i++) k.chip(steel, 2.55, 1.81, s * 0.62, 0.86, 0.015, 0.03, metal, 0, (i * Math.PI) / 6)
    // Rear: lights, exhaust louvres and hitch.
    k.block(dark, 3.84, 1.44, s * 1.5, 0.08, 0.18, 0.34, matt)
    k.chip(0xff3322, 3.885, 1.47, s * 1.54, 0.02, 0.07, 0.17, lamp)
    k.block(dark, 3.78, 1.36, s * 0.72, 0.1, 0.36, 0.86, matt)
    for (let i = 0; i < 5; i++) k.chip(steel, 3.85, 1.23 + i * 0.066, s * 0.72, 0.05, 0.02, 0.8, metal, 0.5)
    k.rod(steel, [3.65, 0.86, s * 0.65], [3.95, 0.86, s * 0.65], 0.07, metal)
  }
  for (let i = 0; i < 7; i++) k.chip(dark, 1.62 + i * 0.05, 1.775, 0, 0.022, 0.03, 2.4, metal)
  for (let i = 0; i < 6; i++) k.block(0x3a3b38, -3.72, 1.0, -0.62 + i * 0.25, 0.08, 0.2, 0.22, matt, 0.5)
  k.build(hull)
  const roll = runningGear(root, {
    side: 1.43, width: 0.6, rubber, hub: 0x77745a, idler: { x: -3.2, y: 0.78, r: 0.31 }, sprocket: { x: 3.22, y: 0.79, r: 0.31 },
    wheels: Array.from({ length: 7 }, (_, i) => ({ x: -2.46 + i * 0.82, y: 0.42, r: 0.34 })),
  })

  const { turret, gun } = mount('tank', hull), t = new Kit(camouflage(0.16))
  t.rod(dark, [0, -0.62, 0], [0, -0.48, 0], 1.2, metal, 1.2, 36)
  t.add(loft([
    mirrored(-0.52, [[-1.75, 0.3], [-1.25, 1.05], [-0.1, 1.38], [1.2, 1.36], [2.1, 1.12]]),
    mirrored(-0.13, [[-2.3, 0.3], [-1.55, 1.25], [-0.15, 1.63], [1.3, 1.6], [2.42, 1.3]]),
    mirrored(0.4, [[-1.2, 0.3], [-0.85, 0.98], [0, 1.24], [1.25, 1.24], [2.25, 1.06]]),
    mirrored(0.46, [[-1.1, 0.3], [-0.78, 0.92], [0.02, 1.17], [1.25, 1.17], [2.17, 1]]),
  ]), sand)
  for (const s of both) {
    // Applied armour on the flanks, smoke launchers, blow-off panels and handrails.
    for (let i = 0; i < 3; i++) t.block(i % 2 ? sand : shade, 0.12 + i * 0.56, 0.12, s * 1.5, 0.52, 0.42, 0.09, undefined, 0, 0, -s * 0.62)
    for (let i = 0; i < 4; i++) t.rod(dark, [-0.75 + i * 0.19, 0.3, s * (1.22 + i * 0.045)], [-0.98 + i * 0.19, 0.56, s * (1.46 + i * 0.045)], 0.062, metal, 0.07, 10)
    t.block(shade, 1.72, 0.48, s * 0.5, 0.76, 0.06, 0.78)
    t.studs(steel, [1.42, 0.5, s * 0.2], [1.42, 0.5, s * 0.82], 4, [0, 1, 0]).studs(steel, [2.02, 0.5, s * 0.2], [2.02, 0.5, s * 0.8], 4, [0, 1, 0])
    t.rod(dark, [0.4, 0.62, s * 1.12], [1.2, 0.62, s * 1.12], 0.02, metal, 0.02, 6)
    for (const x of [0.4, 1.2]) t.rod(dark, [x, 0.42, s * 1.12], [x, 0.62, s * 1.12], 0.02, metal, 0.02, 6)
    t.rod(dark, [1.95, 0.44, s * 0.95], [2, 0.62, s * 0.95], 0.05, matt)
    t.rod(black, [2, 0.6, s * 0.95], [2.25, 2.7, s * 1.05], 0.016, matt, 0.006, 6)
  }
  // Rear basket with rolled canvas and crates.
  for (const y of [-0.3, 0, 0.3]) {
    t.rod(dark, [2.95, y, -1.12], [2.95, y, 1.12], 0.022, metal, 0.022, 6)
    for (const s of both) t.rod(dark, [2.2, y, s * 1.15], [2.95, y, s * 1.12], 0.022, metal, 0.022, 6)
  }
  for (let i = 0; i < 6; i++) t.rod(dark, [2.95, -0.32, -1.1 + i * 0.44], [2.95, 0.32, -1.1 + i * 0.44], 0.018, metal, 0.018, 6)
  t.rod(0x6b6448, [2.66, 0.16, -0.95], [2.66, 0.16, 0.15], 0.2, matt)
  for (const z of [-0.75, -0.1]) t.rod(0x3f3a2c, [2.66, 0.16, z - 0.03], [2.66, 0.16, z + 0.03], 0.208, matt)
  t.block(0x55603f, 2.66, 0.1, 0.6, 0.42, 0.44, 0.6, matt)
  // Commander's cupola with periscopes, loader's hatch and sights.
  t.rod(shade, [0.45, 0.44, 0.52], [0.45, 0.6, 0.52], 0.42, undefined, 0.38, 24)
  t.rod(sand, [0.47, 0.6, 0.52], [0.47, 0.66, 0.52], 0.29, undefined, 0.26, 22)
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4
    t.block(glass, 0.45 + Math.cos(a) * 0.36, 0.59, 0.52 + Math.sin(a) * 0.36, 0.09, 0.1, 0.17, pane, 0, -a)
  }
  t.rod(shade, [0.5, 0.44, -0.52], [0.5, 0.53, -0.52], 0.34, undefined, 0.31, 22)
  t.rod(steel, [0.35, 0.55, -0.52], [0.65, 0.55, -0.52], 0.022, metal, 0.022, 6)
  t.block(sand, -0.45, 0.56, 0.62, 0.46, 0.24, 0.4).block(glass, -0.69, 0.57, 0.62, 0.03, 0.15, 0.29, pane)
  t.rod(shade, [-0.35, 0.44, -0.55], [-0.35, 0.66, -0.55], 0.15, undefined, 0.15, 18)
  t.rod(dark, [-0.35, 0.66, -0.55], [-0.35, 0.92, -0.55], 0.19, matt, 0.17, 18).block(glass, -0.52, 0.79, -0.55, 0.06, 0.14, 0.2, pane)
  // Roof machine gun with its shield and ammunition box.
  t.rod(dark, [0.12, 0.6, 0.52], [0.12, 0.88, 0.52], 0.05, metal)
  t.block(dark, 0.08, 0.95, 0.52, 0.62, 0.14, 0.13, metal).rod(black, [-0.2, 0.96, 0.52], [-1.05, 0.96, 0.52], 0.028, metal, 0.024, 10)
  t.rod(steel, [-0.95, 0.96, 0.52], [-1.1, 0.96, 0.52], 0.042, metal).block(0x55603f, 0.12, 0.92, 0.72, 0.3, 0.22, 0.16, matt)
  t.block(shade, -0.22, 0.98, 0.74, 0.04, 0.32, 0.24, undefined, 0.15).block(shade, -0.22, 0.98, 0.3, 0.04, 0.32, 0.24, undefined, 0.15)
  t.rod(dark, [2.05, 0.46, 0], [2.05, 1.0, 0], 0.018, matt).ball(dark, 2.05, 1.02, 0, 0.05, matt)
  t.build(turret)
  const name = stencil('VD·03', '#e9e3c8')
  for (const s of both) decal(hull, name, 2.7, 0.96, s * 1.878, 0.8, s)

  const mantlet = new Kit(camouflage(0.16))
  mantlet.add(loft([
    [[-1.3, -0.36, -0.46], [-1.3, 0.34, -0.46], [-1.3, 0.34, 0.46], [-1.3, -0.36, 0.46]],
    [[-1.95, -0.32, -0.4], [-1.95, 0.3, -0.4], [-1.95, 0.3, 0.4], [-1.95, -0.32, 0.4]],
    [[-2.42, -0.2, -0.26], [-2.42, 0.2, -0.26], [-2.42, 0.2, 0.26], [-2.42, -0.2, 0.26]],
  ]), shade)
  mantlet.rod(black, [-2.05, 0.06, 0.31], [-2.34, 0.06, 0.31], 0.035, metal)
  mantlet.build(gun)
  const barrel = group(gun), g = new Kit(camouflage(0.2))
  g.rod(shade, [-2.2, 0, 0], [-2.75, 0, 0], 0.2, undefined, 0.16, 22)
  g.rod(sand, [-2.7, 0, 0], [-6.25, 0, 0], 0.135, undefined, 0.105, 22)
  g.rod(sand, [-3.75, 0, 0], [-3.92, 0, 0], 0.125, undefined, 0.19, 22).rod(sand, [-3.92, 0, 0], [-4.7, 0, 0], 0.19, undefined, 0.19, 22).rod(sand, [-4.7, 0, 0], [-4.9, 0, 0], 0.19, undefined, 0.12, 22)
  for (const x of [-3.05, -3.55, -5.2, -5.7]) g.rod(dark, [x, 0, 0], [x - 0.05, 0, 0], 0.137, metal, 0.137, 20)
  g.rod(dark, [-6.2, 0, 0], [-6.42, 0, 0], 0.13, metal, 0.13, 20).rod(black, [-6.415, 0, 0], [-6.425, 0, 0], 0.085, matt)
  g.block(dark, -6.28, 0.16, 0, 0.14, 0.07, 0.08, metal)
  g.build(barrel)
  let lean = 0, before = 0
  return { root, turret, gun, animate: (a, _, dt) => {
    roll(a.leftTrack, a.rightTrack)
    const t = since(a), kick = Math.exp(-t * 5.5) * Math.min(1, t * 40)
    barrel.position.x = 0.55 * kick
    // The hull rocks with the shot and dips when it brakes.
    const push = dt > 0 ? (a.speed - before) / dt : 0
    before = a.speed
    lean += (Math.max(-0.035, Math.min(0.035, -push * 0.004)) - lean) * Math.min(1, dt * 7)
    hull.rotation.z = lean - 0.02 * kick * Math.cos(a.yaw)
    hull.rotation.x = 0.02 * kick * Math.sin(a.yaw)
  } }
}

function siege(): Model {
  const root = new T.Group(), grey = 0x7d898b, pale = 0x98a3a3, orange = 0xe08a2c
  const k = new Kit(camouflage(0.1, 1.5))
  k.add(prism([[-3.3, 1.1], [-2.9, 0.62], [2.9, 0.62], [3.3, 1.1], [3.3, 1.7], [-3.2, 1.6]], 1.24), grey)
  k.add(prism([[-3.55, 1.42], [-2.75, 2.02], [3.2, 2.02], [3.55, 1.8], [3.55, 1.42], [3.3, 1.32], [-3.35, 1.32]], 2.12, 0.08), pale)
  // Driving slit, lights and bumper.
  k.block(dark, -3.18, 1.74, 0, 0.36, 0.14, 1.9, matt, 0.64)
  for (const z of [-0.55, 0, 0.55]) k.block(glass, -3.2, 1.77, z, 0.22, 0.14, 0.46, pane, 0.64)
  k.block(dark, -3.5, 1.16, 0, 0.2, 0.26, 3.3, matt)
  for (const s of both) {
    k.rod(0xfff2c8, [-3.6, 1.16, s * 1.3], [-3.62, 1.16, s * 1.3], 0.1, lamp).chip(0xff3322, 3.56, 1.62, s * 1.75, 0.02, 0.1, 0.24, lamp)
    // Lockers with handles, footsteps and rails.
    for (let i = 0; i < 4; i++) {
      const x = -2.0 + i * 1.35
      k.block(i % 2 ? grey : pale, x, 1.67, s * 2.15, 1.26, 0.52, 0.1)
      k.block(dark, x, 1.72, s * 2.215, 0.26, 0.05, 0.04, metal)
      k.studs(steel, [x - 0.54, 1.48, s * 2.2], [x + 0.54, 1.48, s * 2.2], 3, [0, 0, s])
    }
    for (const x of [-1.9, 0, 1.9, 3]) k.rod(dark, [x, 2, s * 1.98], [x, 2.55, s * 1.98], 0.024, metal, 0.024, 6)
    for (const y of [2.3, 2.55]) k.rod(dark, [-1.9, y, s * 1.98], [3, y, s * 1.98], 0.024, metal, 0.024, 6)
    k.block(grey, 2.55, 2.24, s * 1.05, 1.2, 0.44, 0.9)
    for (let i = 0; i < 7; i++) k.chip(dark, 2.1 + i * 0.15, 2.47, s * 1.05, 0.05, 0.02, 0.74, metal)
    // Jack housings at the corners.
    for (const x of both) {
      k.add(prism([[x * 2.35, 1.3], [x * 2.35, 1.66], [x * 2.75, 1.66], [x * 2.75, 1.3]], 0.42, 0.04, s * 2.48), dark, matt)
      k.rod(orange, [x * 2.55, 0.98, s * 2.72], [x * 2.55, 1.84, s * 2.72], 0.19, matt, 0.19, 18).rod(dark, [x * 2.55, 1.84, s * 2.72], [x * 2.55, 1.93, s * 2.72], 0.13, metal)
    }
  }
  k.rod(dark, [3.1, 2.2, 0], [3.1, 3.05, 0], 0.09, metal).rod(black, [3.1, 3.03, 0], [3.2, 3.2, 0], 0.075, metal)
  // Slewing ring and pedestal.
  k.rod(dark, [0, 2, 0], [0, 2.2, 0], 1.62, metal, 1.62, 40).rod(steel, [0, 2.2, 0], [0, 2.27, 0], 1.48, metal, 1.48, 40)
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12
    k.rod(0x9aa09c, [Math.cos(a) * 1.55, 2.2, Math.sin(a) * 1.55], [Math.cos(a) * 1.55, 2.25, Math.sin(a) * 1.55], 0.04, metal, 0.04, 6)
  }
  const octagon = (r: number, y: number): V3[] => Array.from({ length: 8 }, (_, i) => [Math.cos(((i + 0.5) * Math.PI) / 4) * r, y, Math.sin(((i + 0.5) * Math.PI) / 4) * r])
  k.add(loft([octagon(1.36, 2.25), octagon(1.3, 2.4), octagon(1.02, 3.2), octagon(1.02, 3.34)]), pale)
  for (const s of both) {
    k.block(grey, 0, 2.75, s * 1.12, 0.7, 0.55, 0.08, undefined, 0, 0, -s * 0.3)
    k.rod(black, [0.55, 2.3, s * 1.18], [0.45, 3.3, s * 0.95], 0.05, matt, 0.05, 8)
  }
  k.build(root)
  for (const s of both) {
    const strip = new T.Mesh(new T.BoxGeometry(5.6, 0.16, 0.02), hazard)
    strip.position.set(0, 1.38, s * 2.13)
    root.add(strip)
    decal(root, stencil('VD·04', '#f1efe4'), 0.02, 1.57, s * 2.206, 0.7, s)
  }
  const roll = runningGear(root, {
    side: 1.68, width: 0.72, rubber, hub: 0x6f797a, idler: { x: -2.85, y: 0.8, r: 0.36 }, sprocket: { x: 2.85, y: 0.8, r: 0.36 },
    wheels: Array.from({ length: 6 }, (_, i) => ({ x: -2.1 + i * 0.84, y: 0.44, r: 0.36 })),
  })
  // The jacks come down when the platform stops.
  const jacks = group(root), j = new Kit(matt)
  for (const x of both) for (const s of both) {
    j.rod(0xb9bfbd, [x * 2.55, 0.14, s * 2.72], [x * 2.55, 1.2, s * 2.72], 0.12, metal, 0.12, 16)
    j.rod(dark, [x * 2.55, 0.02, s * 2.72], [x * 2.55, 0.14, s * 2.72], 0.46, matt, 0.34, 20)
  }
  j.build(jacks)

  const { turret, gun } = mount('turret', root), t = new Kit(camouflage(0.14))
  t.rod(dark, [0, -0.98, 0], [0, -0.84, 0], 1.3, metal, 1.3, 32)
  for (const s of both) {
    t.add(prism([[-0.75, -0.86], [0.95, -0.86], [0.62, 0.3], [0.28, 0.58], [-0.26, 0.58], [-0.58, 0.28]], 0.14, 0.04, s * 1.2), pale)
    t.rod(dark, [0, 0, s * 1.3], [0, 0, s * 1.42], 0.36, metal, 0.33, 24)
    for (let i = 0; i < 8; i++) t.rod(0x9aa09c, [Math.cos((i * Math.PI) / 4) * 0.27, Math.sin((i * Math.PI) / 4) * 0.27, s * 1.41], [Math.cos((i * Math.PI) / 4) * 0.27, Math.sin((i * Math.PI) / 4) * 0.27, s * 1.45], 0.035, metal, 0.035, 6)
    t.rod(0xc3c8c5, [-0.55, -0.75, s * 0.95], [-0.62, -0.25, s * 0.8], 0.05, metal).rod(orange, [-0.5, -0.86, s * 0.98], [-0.57, -0.55, s * 0.9], 0.085, matt)
  }
  t.block(grey, 1.5, -0.42, 0, 1.0, 0.95, 1.9)
  for (let i = 0; i < 6; i++) t.chip(dark, 2.01, -0.72 + i * 0.11, 0.42, 0.03, 0.05, 0.8, metal)
  t.block(dark, 2.0, -0.4, -0.5, 0.05, 0.6, 0.6, matt).chip(0x6dff8a, 2.035, -0.24, -0.36, 0.02, 0.05, 0.05, lamp).chip(0xffc040, 2.035, -0.24, -0.5, 0.02, 0.05, 0.05, lamp)
  t.rod(dark, [1.6, 0.05, 0], [1.6, 1.3, 0], 0.11, metal, 0.08).rod(steel, [1.6, 1.25, 0], [1.6, 1.36, 0], 0.17, metal)
  for (const s of both) t.rod(dark, [1.9, 0.05, s * 0.4], [1.6, 0.85, 0], 0.035, metal, 0.035, 8)
  t.build(turret)
  const radar = group(turret, 1.6, 1.68), r = new Kit(matt)
  r.block(pale, -0.08, 0.04, 0, 0.1, 0.62, 2.1).block(dark, -0.14, 0.04, 0, 0.03, 0.5, 1.96)
  for (let i = 0; i < 7; i++) r.chip(steel, 0.02, 0.04, -0.9 + i * 0.3, 0.1, 0.56, 0.03, metal)
  r.rod(dark, [0.02, -0.34, 0], [0.02, 0.1, 0], 0.09, metal).block(grey, 0.2, 0, 0, 0.3, 0.26, 0.5)
  r.build(radar)

  const g = new Kit(camouflage(0.14))
  g.add(prism([[-0.95, -0.34], [-0.95, 0.3], [-0.6, 0.45], [0.95, 0.45], [1.05, 0.25], [1.05, -0.4], [-0.7, -0.46]], 0.98, 0.06), grey)
  g.block(dark, 0.2, 0.48, 0, 1, 0.06, 1.3, metal)
  // Sight: a stabilised ball with two lenses.
  g.rod(dark, [-0.55, 0.42, 0], [-0.55, 0.6, 0], 0.16, metal).ball(pale, -0.55, 0.78, 0, 0.27).rod(black, [-0.72, 0.8, 0.08], [-0.83, 0.81, 0.08], 0.11, metal).rod(0x2f7f92, [-0.82, 0.81, 0.08], [-0.84, 0.81, 0.08], 0.09, pane).rod(0x8a3a2c, [-0.76, 0.76, -0.13], [-0.82, 0.76, -0.13], 0.055, pane)
  for (const s of both) {
    g.rod(dark, [-0.85, 0, s * 0.75], [-1.5, 0, s * 0.75], 0.34, metal, 0.3, 22).rod(steel, [-1.12, 0, s * 0.75], [-1.2, 0, s * 0.75], 0.36, metal, 0.36, 22)
    // Drum and feed chute.
    g.rod(0x5a6456, [1.3, 0.02, s * 0.1], [1.3, 0.02, s * 0.92], 0.44, matt, 0.44, 24)
    for (const z of [0.22, 0.8]) g.rod(dark, [1.3, 0.02, s * z - 0.03], [1.3, 0.02, s * z + 0.03], 0.455, metal, 0.455, 24)
    for (let i = 0; i < 9; i++) {
      const u = i / 8
      g.chip(0xb08a3c, 1.0 - u * 1.75, 0.44 + Math.sin(u * Math.PI) * 0.18, s * 0.72, 0.17, 0.06, 0.26, metal, Math.cos(u * Math.PI) * -0.3)
    }
    // Missile box: six cells with the missiles showing.
    const z = s * 1.97
    g.rod(steel, [0, 0, s * 1.4], [0, 0, s * 1.55], 0.24, metal)
    g.block(pale, 0.05, 0.2, z, 2.35, 1.12, 0.96).block(grey, 0.05, 0.79, z, 1.9, 0.07, 0.7)
    for (const x of [-0.75, 0.05, 0.85]) g.block(grey, x, 0.2, z, 0.09, 1.17, 1.01)
    g.block(dark, -1.13, 0.2, z, 0.06, 1.04, 0.9, matt).block(dark, 1.24, 0.2, z, 0.06, 0.94, 0.82, matt)
    for (let i = 0; i < 6; i++) {
      const y = -0.05 + Math.floor(i / 3) * 0.5, w = z + ((i % 3) - 1) * 0.29
      g.rod(steel, [-1.1, y, w], [-1.23, y, w], 0.135, metal, 0.135, 16).rod(black, [-1.225, y, w], [-1.235, y, w], 0.115, matt)
      g.rod(0xe4e2d6, [-1.15, y, w], [-1.3, y, w], 0.088, matt, 0.075).rod(orange, [-1.3, y, w], [-1.42, y, w], 0.075, matt, 0.012)
      g.rod(black, [1.26, y, w], [1.29, y, w], 0.1, matt)
    }
  }
  g.build(gun)
  const spinners = both.map((s) => {
    const spin = group(gun, 0, 0, s * 0.75), b = new Kit(metal)
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3, y = Math.sin(a) * 0.17, z = Math.cos(a) * 0.17
      b.rod(0x555c5e, [-1.4, y, z], [-4.45, y, z], 0.058, metal, 0.052, 10).rod(black, [-4.45, y, z], [-4.62, y, z], 0.07, metal, 0.075, 10)
    }
    for (const x of [-1.75, -2.7, -3.6, -4.3]) b.rod(dark, [x, 0, 0], [x - 0.09, 0, 0], 0.255, metal, 0.255, 18)
    b.rod(steel, [-1.4, 0, 0], [-4.4, 0, 0], 0.05, metal)
    b.build(spin)
    return spin
  })
  let rate = 0, raised = 0
  return { root, turret, gun, animate: (a, time, dt) => {
    roll(a.leftTrack, a.rightTrack)
    radar.rotation.y = time * 1.6
    rate += ((a.timers[0] > 0 ? 26 : 0) - rate) * Math.min(1, dt * 5)
    for (const s of spinners) s.rotation.x += rate * dt
    raised += ((Math.abs(a.speed) + Math.abs(a.angular) > 0.05 ? 0.55 : 0) - raised) * Math.min(1, dt * 6)
    jacks.position.y = raised
  } }
}

function heli(): Model {
  const root = new T.Group(), green = 0x747d68, shade = 0x646c5a, k = new Kit(camouflage(0.085))
  // Stations of the fuselage: x, centre, up, down, half-width.
  const body = [
    [-4.78, -0.36, 0.1, 0.1, 0.12], [-4.55, -0.33, 0.27, 0.26, 0.34], [-3.8, -0.25, 0.44, 0.42, 0.54], [-2.6, -0.15, 0.6, 0.55, 0.65], [-1, 0, 0.84, 0.72, 0.74],
    [0.6, 0.1, 0.92, 0.8, 0.78], [2, 0.25, 0.82, 0.74, 0.7], [3.2, 0.45, 0.58, 0.52, 0.47], [5.4, 0.62, 0.38, 0.34, 0.31], [8, 0.8, 0.29, 0.26, 0.21], [9.35, 0.9, 0.24, 0.2, 0.13],
  ] as const
  k.add(loft(body.map(([x, y, u, d, w]) => section(x, y, u, d, w)), true), green)
  const station = (x: number) => {
    let i = 0
    while (i < body.length - 2 && x > body[i + 1][0]) i++
    const t = (x - body[i][0]) / (body[i + 1][0] - body[i][0])
    return body[i].map((v, n) => v + (body[i + 1][n] - v) * t)
  }
  // Panel joints follow the skin.
  for (const x of [-3.4, -1.6, 1.4, 2.7, 4.2, 5.8, 7.4]) {
    const [, y, u, d, w] = station(x), e = 0.006
    k.add(loft([section(x, y, u + e, d + e, w + e), section(x + 0.025, y, u + e, d + e, w + e)], true), 0x3a4036, matt)
  }
  // Stepped tandem canopy: flat panes and a frame along every edge.
  const canopy = (list: number[][]) => {
    const rings = list.map(([x, low, high, wide, narrow]): V3[] => [[x, low, wide], [x, low + (high - low) * 0.62, wide * 0.97], [x, high, narrow], [x, high, -narrow], [x, low + (high - low) * 0.62, -wide * 0.97], [x, low, -wide]])
    k.add(loft(rings), glass, pane)
    rings.forEach((ring, i) => ring.forEach((p, n) => {
      if (n < 5) k.rod(shade, p, ring[n + 1], 0.032, undefined, 0.032, 6)
      if (rings[i + 1]) k.rod(shade, p, rings[i + 1][n], 0.032, undefined, 0.032, 6)
    }))
  }
  canopy([[-4.05, 0.08, 0.14, 0.34, 0.24], [-3.25, 0.2, 0.84, 0.52, 0.32], [-2.3, 0.28, 0.98, 0.58, 0.36]])
  canopy([[-2.3, 0.4, 0.98, 0.6, 0.36], [-1.75, 0.45, 1.44, 0.63, 0.38], [-0.85, 0.5, 1.56, 0.66, 0.4], [-0.3, 0.55, 1.4, 0.62, 0.42]])
  // Transmission housing, engines with intakes, and exhausts turned outwards.
  k.add(loft([[-0.55, 1.12, 0.3, 0.4, 0.34], [0, 1.22, 0.46, 0.5, 0.46], [1.5, 1.2, 0.46, 0.5, 0.46], [3.2, 0.95, 0.2, 0.4, 0.24]].map(([x, y, u, d, w]) => section(x, y, u, d, w, 0, 16)), true), shade)
  for (const s of both) {
    const z = s * 0.92
    k.add(loft([[-0.72, 0.31], [-0.6, 0.41], [0.2, 0.45], [1.5, 0.44], [2.25, 0.34], [2.6, 0.29]].map(([x, r]) => section(x, 0.98, r, r, r, z, 18, 2.4)), true), green)
    k.rod(black, [-0.7, 0.98, z], [-0.735, 0.98, z], 0.26, matt, 0.26, 20).rod(steel, [-0.72, 0.98, z], [-0.95, 0.98, z], 0.14, metal, 0.03)
    k.rod(0x4a4640, [2.35, 1, z], [3.0, 1.14, s * 1.2], 0.27, metal, 0.25, 18).rod(black, [2.99, 1.138, s * 1.195], [3.02, 1.145, s * 1.21], 0.2, matt, 0.2, 18)
    for (const x of [0.2, 1.4]) k.rod(0x3a4036, [x, 0.98, z], [x + 0.03, 0.98, z], 0.458, matt, 0.458, 22)
    for (let i = 0; i < 5; i++) k.chip(dark, 0.62 + i * 0.1, 1.05, s * 1.365, 0.04, 0.24, 0.02, metal)
    // Stub wing, pylons, rocket pod and missile rack.
    k.add(foil([-0.75, 0.85, -0.05, s * 0.6], [-0.35, 0.6, -0.2, s * 3.2], 0.24), shade)
    k.block(shade, 0.05, -0.32, s * 1.75, 0.95, 0.36, 0.12).block(shade, 0.05, -0.34, s * 2.75, 0.85, 0.3, 0.12)
    const pod = s * 1.75
    k.rod(0x5c6353, [1.0, -0.8, pod], [-1.0, -0.8, pod], 0.34, undefined, 0.34, 22).rod(0x5c6353, [-1.0, -0.8, pod], [-1.22, -0.8, pod], 0.34, undefined, 0.29, 22).rod(0x5c6353, [1, -0.8, pod], [1.22, -0.8, pod], 0.34, undefined, 0.24, 22)
    k.rod(dark, [-1.21, -0.8, pod], [-1.23, -0.8, pod], 0.28, matt, 0.28, 22)
    for (const x of [-0.6, 0.6]) k.rod(dark, [x, -0.8, pod], [x + 0.04, -0.8, pod], 0.348, metal, 0.348, 22)
    for (const [n, d] of [[1, 0], [6, 0.115], [12, 0.225]])
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n
        k.rod(0xb4502f, [-1.2, -0.8 + Math.sin(a) * d, pod + Math.cos(a) * d], [-1.29, -0.8 + Math.sin(a) * d, pod + Math.cos(a) * d], 0.04, matt, 0.012, 8)
      }
    const rack = s * 2.75
    k.block(dark, 0.05, -0.6, rack, 1.1, 0.12, 0.42, metal).block(dark, 0.05, -0.8, rack, 0.9, 0.36, 0.06, metal)
    for (const y of [-0.74, -1.02]) for (const o of [-0.17, 0.17]) {
      const w = rack + o
      k.rod(0xd9d8cc, [0.8, y, w], [-0.72, y, w], 0.088, matt, 0.088, 14).ball(0x1d3a44, -0.74, y, w, 0.084, pane)
      k.rod(0xc7a13a, [-0.35, y, w], [-0.4, y, w], 0.091, matt)
      for (const x of [-0.15, 0.65]) for (const a of [0.785, 2.356]) k.add(new T.BoxGeometry(0.2, 0.34, 0.012), 0x7f857b, matt, new T.Matrix4().makeRotationX(a).setPosition(x, y, w))
    }
    k.rod(dark, [-0.4, -0.2, s * 3.24], [0.5, -0.2, s * 3.24], 0.05, metal).chip(s > 0 ? 0xff3524 : 0x3dff66, -0.36, -0.2, s * 3.3, 0.12, 0.07, 0.05, lamp)
    // Fixed main gear.
    k.rod(shade, [-1.5, -0.45, s * 0.55], [-1.0, -1.72, s * 1.12], 0.075, undefined, 0.06).rod(0xb9bfbd, [-0.5, -0.55, s * 0.6], [-1.0, -1.55, s * 1.08], 0.04, metal)
    k.rod(dark, [-1.0, -1.74, s * 0.98], [-1.0, -1.74, s * 1.36], 0.05, metal).rod(rubber, [-1.0, -1.74, s * 1.14], [-1.0, -1.74, s * 1.36], 0.36, matt, 0.36, 24).rod(0x8b9083, [-1.0, -1.74, s * 1.13], [-1.0, -1.74, s * 1.375], 0.19, metal, 0.19, 18)
    k.add(foil([8.45, 9.25, 0.85, s * 0.1], [8.75, 9.3, 0.85, s * 1.75], 0.12), shade)
  }
  // Tail: swept fin, gearbox, wheel, aerials and beacon.
  k.add(foil([8.3, 9.75, 0.85, 0], [9.65, 10.45, 3.05, 0], 0.26, true), green)
  k.rod(dark, [9.85, 2.35, 0], [9.85, 2.35, 0.34], 0.16, metal, 0.12)
  k.rod(shade, [8.3, 0.6, 0], [8.65, -0.18, 0], 0.05, undefined).rod(rubber, [8.7, -0.24, -0.08], [8.7, -0.24, 0.08], 0.2, matt, 0.2, 20)
  k.chip(0xff3020, 10.05, 3.12, 0, 0.12, 0.1, 0.1, lamp)
  for (const x of [4.3, 6.4]) k.add(foil([x, x + 0.35, station(x)[1] + station(x)[2] - 0.03, 0], [x + 0.2, x + 0.4, station(x)[1] + station(x)[2] + 0.34, 0], 0.05, true), dark, matt)
  k.rod(dark, [-3.0, 0.9, 0], [-3.35, 1.25, 0], 0.02, metal, 0.02, 6).rod(dark, [-4.7, -0.3, 0.2], [-5.3, -0.3, 0.2], 0.018, metal, 0.012, 6)
  // Mast and swashplate.
  k.rod(steel, [0.1, 1.5, 0], [0.1, 2.25, 0], 0.12, metal).rod(dark, [0.1, 1.72, 0], [0.1, 1.82, 0], 0.34, metal, 0.3, 24)
  k.build(root)
  const name = stencil('VD·05', '#dfe2cf')
  for (const s of both) decal(root, name, 5, 0.62, s * 0.36, 1.05, s)
  // Sensor head that looks where the gun does.
  const eye = group(root, -4.62, -0.52), h = new Kit(matt)
  h.ball(0x4c5348, 0, 0, 0, 0.27).rod(black, [-0.18, 0.02, 0.09], [-0.28, 0.02, 0.09], 0.1, metal).rod(0x2f7f92, [-0.27, 0.02, 0.09], [-0.29, 0.02, 0.09], 0.082, pane).rod(0x8a3a2c, [-0.2, 0.02, -0.12], [-0.27, 0.02, -0.12], 0.06, pane)
  h.build(eye)

  const { turret, gun } = mount('heli', root), y = new Kit(matt)
  y.rod(dark, [0, 0.02, 0], [0, 0.3, 0], 0.3, metal, 0.34, 22)
  for (const s of both) y.block(shade, 0, -0.08, s * 0.24, 0.34, 0.4, 0.07)
  y.build(turret)
  const slide = group(gun), g = new Kit(metal)
  g.block(dark, -0.05, -0.08, 0, 0.75, 0.24, 0.26).block(0x3b403b, 0.38, -0.05, 0, 0.26, 0.3, 0.34, matt)
  g.rod(0x4d5557, [-0.4, -0.08, 0], [-1.5, -0.08, 0], 0.06, metal, 0.045).rod(steel, [-0.42, -0.08, 0], [-0.8, -0.08, 0], 0.09, metal, 0.075)
  g.rod(black, [-1.45, -0.08, 0], [-1.64, -0.08, 0], 0.075, metal, 0.085)
  for (let i = 0; i < 6; i++) g.chip(0xb08a3c, 0.3 - i * 0.06, 0.1 + i * 0.05, 0.19, 0.09, 0.06, 0.12, metal, 0.5)
  g.build(slide)

  const main = group(root, 0.1, 2.3), r = new Kit(matt)
  r.rod(dark, [0, -0.12, 0], [0, 0.16, 0], 0.3, metal, 0.2, 20).rod(steel, [0, 0.16, 0], [0, 0.26, 0], 0.13, metal)
  for (let i = 0; i < 4; i++) {
    const place = new T.Matrix4().makeRotationY((i * Math.PI) / 2)
    const blade = (z: number, chord: number, lift: number, twist: number): V3[] =>
      [[-0.5, 0], [-0.25, 0.09], [0.5, 0.01], [0.5, -0.01], [-0.25, -0.05]].map(([u, v]) => [u * chord, lift + v * chord - u * chord * twist, z])
    r.add(loft([blade(1.05, 0.3, 0.02, 0.2), blade(1.5, 0.5, 0.02, 0.18), blade(4.2, 0.5, 0.05, 0.1), blade(6.55, 0.5, 0.16, 0.04)]), 0x2c3032, matt, place)
    r.add(loft([blade(6.55, 0.505, 0.16, 0.04), blade(6.85, 0.44, 0.18, 0.03), blade(7, 0.26, 0.19, 0.02)]), 0xe3b62e, matt, place)
    r.add(new T.BoxGeometry(0.2, 0.12, 1), steel, metal, place.clone().multiply(new T.Matrix4().makeTranslation(0, 0.02, 0.62)))
    r.add(new T.CylinderGeometry(0.022, 0.022, 0.5, 6), 0xc3c8c5, metal, place.clone().multiply(new T.Matrix4().makeTranslation(0.2, -0.24, 0.42)))
  }
  r.build(main)
  // Seen from outside, the blades leave a faint trace.
  const trace = new T.Mesh(new T.RingGeometry(1.2, 7, 48).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: 0.1, depthWrite: false, side: T.DoubleSide }))
  trace.position.y = 0.1
  main.add(trace)
  const tail = group(root, 9.85, 2.35, 0.4), q = new Kit(matt)
  for (let i = 0; i < 4; i++) {
    const place = new T.Matrix4().makeRotationZ([0, 0.96, Math.PI, Math.PI + 0.96][i])
    q.add(new T.BoxGeometry(1.1, 0.2, 0.03), 0x2c3032, matt, place.clone().multiply(new T.Matrix4().makeTranslation(0.78, 0, 0)))
    q.add(new T.BoxGeometry(0.12, 0.2, 0.034), 0xe3b62e, matt, place.clone().multiply(new T.Matrix4().makeTranslation(1.33, 0, 0)))
  }
  q.rod(dark, [0, 0, -0.08], [0, 0, 0.1], 0.13, metal, 0.09)
  q.build(tail)
  return { root, turret, gun, animate: (a, time) => {
    main.rotation.y = time * 31
    tail.rotation.z = time * 43
    eye.rotation.set(0, a.yaw, -a.pitch, 'YZX')
  } }
}

function car(): Model {
  const root = new T.Group(), kit = new Kit(matt), axle = axleOf('saloon'), z = SIZES.saloon.width / 2 - 0.1
  bodywork(kit, 'saloon', 0xf0a800)
  kit.build(root, false)
  const wheels = both.flatMap((x) => both.map((e) => {
    const steer = group(root, x * axle, WHEEL, e * z), spin = group(steer), k = new Kit(matt)
    tyre(k, 0, 0, 0, e)
    for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; k.chip(dark, Math.cos(a) * 0.13, Math.sin(a) * 0.13, e * 0.107, 0.1, 0.045, 0.012, matt, a) }
    k.build(spin, false)
    return { steer, spin, front: x < 0 }
  }))
  const lights = new Kit(lamp)
  for (const e of both) lights.chip(0xff2a18, SIZES.saloon.length / 2 + 0.01, 0.78, e * (z - 0.14), 0.05, 0.12, 0.26, lamp)
  const brakes = group(root), turret = group(root)
  lights.build(brakes, false)
  let before = 0
  return {
    root, turret, gun: group(turret),
    animate: (a, _, dt) => {
      for (const w of wheels) { w.spin.rotation.z = a.leftTrack / WHEEL; if (w.front) w.steer.rotation.y = a.wheel }
      if (dt > 0) { brakes.visible = Math.abs(a.speed) < 0.1 || Math.abs(a.speed) < Math.abs(before) - 3 * dt; before = a.speed }
    },
  }
}

/** Electric scooter with its rider, who carries a delivery box on the back. */
function scooter(): Model {
  const root = new T.Group(), kit = new Kit(matt), wheel = 0.125, jacket = 0x2f6f73, jeans = 0x2a3342, skin = 0xbd8a68, box = 0xf0a800
  kit.block(black, 0.02, 0.17, 0, 0.78, 0.06, 0.19).chip(0x3d4346, 0.02, 0.203, 0, 0.6, 0.008, 0.15)
  kit.block(black, 0.5, 0.25, 0, 0.26, 0.03, 0.12, matt, -0.25)
  // Legs, one ahead of the other, body and head.
  for (const [x, e] of [[-0.14, 1], [0.2, -1]] as const) {
    kit.block(0xe9e9e4, x - 0.03, 0.24, e * 0.05, 0.27, 0.09, 0.1).rod(jeans, [x + 0.03, 0.27, e * 0.05], [0.0 + x * 0.5, 0.62, e * 0.08], 0.062, matt, 0.075, 8).rod(jeans, [x * 0.5, 0.62, e * 0.08], [0.06, 1.0, e * 0.08], 0.078, matt, 0.095, 8)
  }
  kit.rod(jacket, [0.06, 0.98, 0], [0.03, 1.42, 0], 0.15, matt, 0.18, 10).ball(jacket, 0.03, 1.42, 0, 0.175)
  kit.rod(skin, [0.02, 1.5, 0], [0.0, 1.62, 0], 0.055, matt, 0.055, 8).ball(skin, -0.02, 1.7, 0, 0.115).ball(0xf4f4ee, 0.0, 1.745, 0, 0.14, metal).chip(0x222a2e, -0.12, 1.7, 0, 0.03, 0.02, 0.2)
  for (const e of both) kit.rod(jacket, [0.02, 1.42, e * 0.19], [-0.1, 1.18, e * 0.26], 0.052, matt, 0.046, 8).rod(jacket, [-0.1, 1.18, e * 0.26], [-0.33, 1.13, e * 0.22], 0.046, matt, 0.04, 8).ball(skin, -0.36, 1.13, e * 0.22, 0.045)
  kit.block(box, 0.38, 1.3, 0, 0.36, 0.44, 0.44).chip(0x23282b, 0.38, 1.525, 0, 0.3, 0.012, 0.38).chip(0xf7f4e6, 0.562, 1.32, 0, 0.006, 0.1, 0.26)
  kit.build(root)
  const steer = group(root, -0.5, wheel, 0), bar = new Kit(matt)
  bar.rod(steel, [-0.02, 0.02, 0], [0.13, 1.02, 0], 0.028, metal, 0.024, 10).rod(black, [0.13, 1.01, -0.27], [0.13, 1.01, 0.27], 0.018, matt, 0.018, 8).chip(0x101416, 0.12, 1.05, 0, 0.09, 0.02, 0.08).block(0x3a4145, 0.0, 0.17, 0, 0.12, 0.05, 0.1)
  bar.chip(0xf7f4e6, 0.07, 0.88, 0, 0.04, 0.05, 0.05)
  bar.build(steer)
  const spins = [group(steer), group(root, 0.55, wheel, 0)]
  for (const s of spins) {
    const k = new Kit(matt)
    k.rod(rubber, [0, 0, -0.03], [0, 0, 0.03], wheel, matt, wheel, 16)
    for (const e of both) { k.rod(0x9aa1a3, [0, 0, e * 0.028], [0, 0, e * 0.034], wheel * 0.62, metal, wheel * 0.58, 12); k.chip(dark, 0.04, 0, e * 0.035, 0.05, 0.02, 0.006) }
    k.build(s, false)
  }
  const lights = new Kit(lamp), brakes = group(root), turret = group(root)
  lights.chip(0xff2a18, 0.63, 0.27, 0, 0.03, 0.04, 0.08, lamp)
  lights.build(brakes, false)
  let before = 0
  return {
    root, turret, gun: group(turret),
    animate: (a, _, dt) => {
      for (const s of spins) s.rotation.z = a.leftTrack / wheel
      steer.rotation.y = a.wheel
      if (dt > 0) { brakes.visible = Math.abs(a.speed) < 0.1 || Math.abs(a.speed) < Math.abs(before) - 2 * dt; before = a.speed }
    },
  }
}

export const builders: Record<CraftId, () => Model> = { tank, turret: siege, heli, car, scooter }
