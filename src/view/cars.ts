import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js'
import type { XY } from '../geo/projection.ts'
import type { Town } from '../physics/town.ts'
import { isTurn, spaced, type Network, type Turn } from '../traffic/network.ts'
import { SIZES, type Kind, type Traffic } from '../traffic/traffic.ts'
import { air, shine } from './air.ts'
import { lampPower, lightHeight, lightRoad, stain } from './lamps.ts'
import type { V3 } from './batch.ts'
import { both, Kit, loft, matt, metal, mirrored, pane as windowMaterial, prism } from './kit.ts'
import { shadow } from './surfaces.ts'
import { polish, reflections } from './reflections.ts'

/** Generic bodies looking along -x; they do not copy any real model. */
type Shape = { hood: number; tail: number; roof: number; belt: number; front: [number, number]; rear: [number, number]; axle: number }
type Body = 'compact' | 'saloon' | 'suv' | 'taxi' | 'van' | 'police'
const shapes: Record<Body, Shape> = {
  compact: { hood: 0.72, tail: 0.88, roof: 1.46, belt: 0.92, front: [-1.12, -0.35], rear: [1.86, 1.42], axle: 1.24 },
  saloon: { hood: 0.72, tail: 0.94, roof: 1.42, belt: 0.92, front: [-1.02, -0.22], rear: [1.62, 0.92], axle: 1.36 },
  suv: { hood: 0.94, tail: 1.08, roof: 1.7, belt: 1.06, front: [-1.18, -0.5], rear: [2.06, 1.72], axle: 1.34 },
  taxi: { hood: 0.72, tail: 0.94, roof: 1.42, belt: 0.92, front: [-1.02, -0.22], rear: [1.62, 0.92], axle: 1.36 },
  police: { hood: 0.94, tail: 1.08, roof: 1.7, belt: 1.06, front: [-1.18, -0.5], rear: [2.06, 1.72], axle: 1.34 },
  van: { hood: 0.86, tail: 1.05, roof: 1.98, belt: 1.12, front: [-1.95, -1.3], rear: [2.52, 2.42], axle: 1.6 },
}
export const WHEEL = 0.325
const paint = polish(new T.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.31, metalness: 0.27, clearcoat: 0.64, clearcoatRoughness: 0.16 }), false)
const pane = polish(windowMaterial.clone(), true)
const dark = 0x1a1d1f, glass = 0x26343b

/** Body without wheels. Painted parts take `color`. */
export function bodywork(kit: Kit, kind: Body, color: number) {
  const s = shapes[kind], { length, width } = SIZES[kind], l = length / 2, w = width / 2
  const wagon = kind === 'van'
  // Height of the body from nose to tail, softly joined.
  const spine: [number, number][] = [[-l, 0.56], [-l + 0.07, s.hood - 0.09], [-l + 0.24, s.hood - 0.01], [-l + 0.6, s.hood + 0.03], [s.front[0] - 0.12, s.belt - 0.03], [s.front[0] + 0.3, s.belt], [s.rear[0] - 0.4, s.belt + 0.02], [Math.min(s.rear[0] + 0.06, l - 0.2), (s.belt + s.tail) / 2 + 0.02], [l - 0.14, s.tail], [l - 0.04, s.tail - 0.1], [l, 0.6]]
  const rise = (x: number) => { const i = Math.max(1, spine.findIndex((p) => p[0] >= x - 1e-6)), [a, b] = [spine[i - 1], spine[i]], t = (x - a[0]) / (b[0] - a[0] || 1), k = t * t * (3 - 2 * t); return a[1] + (b[1] - a[1]) * k }
  const stations = [...new Set([...spine.map((p) => p[0]), -l + 0.42, (s.front[0] - l + 0.6) / 2, 0, l - 0.45].map((x) => Math.round(x * 100) / 100))].filter((x) => x >= -l && x <= l).sort((a, b) => a - b)
  kit.add(loft(stations.map((x) => {
    // Seen from above, both ends are rounded.
    const end = Math.max(0, (Math.abs(x) - (l - 0.62)) / 0.62), W = w * (1 - 0.17 * end ** 2.4), T = rise(x), foot = 0.3 + 0.06 * end
    const half: [number, number][] = [[W * 0.84, foot], [W * 0.97, foot + 0.05], [W, foot + 0.16], [W, T * 0.66 + 0.02], [W * 0.985, T - 0.13], [W * 0.95, T - 0.05], [W * 0.87, T - 0.005], [W * 0.5, T + 0.022]]
    return [...half.map(([z, y]): V3 => [x, y, z]), ...half.reverse().map(([z, y]): V3 => [x, y, -z])]
  }), true), color, paint)
  /** Outline of the cabin at a height from 0, the belt, to 1, the roof: a rectangle with round corners. */
  const lean = wagon ? 0.08 : 0.17, plan = (k: number, grow: number, n = 28) => {
    const bow = k ** 1.25, f = s.front[0] + (s.front[1] - s.front[0]) * k - 0.05 * Math.sin(k * Math.PI) - grow, r = s.rear[0] + (s.rear[1] - s.rear[0]) * k + 0.04 * Math.sin(k * Math.PI) + grow, z = w - 0.1 - bow * lean + grow
    return (a: number): [number, number] => { const e = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / 6.5), t = (a * 2 * Math.PI) / n; return [(f + r) / 2 + e(Math.cos(t)) * ((r - f) / 2), e(Math.sin(t)) * z] }
  }
  const ring = (y: number, k: number, grow: number, n = 28): V3[] => { const at = plan(k, grow, n); return Array.from({ length: n }, (_, i) => { const [x, z] = at(i); return [x, y, z] }) }
  const high = s.roof - s.belt
  kit.add(loft([0, 0.25, 0.5, 0.75, 1].map((k) => ring(s.belt - 0.04 + k * (high - 0.02), k, 0)), true), glass, pane)
  kit.add(loft([ring(s.roof - 0.1, 0.95, 0.012), ring(s.roof - 0.05, 1, 0.022), ring(s.roof - 0.012, 1, -0.005), ring(s.roof + 0.014, 1, -0.07), ring(s.roof + 0.03, 1, -0.24), ring(s.roof + 0.036, 1, -0.45)], true), color, paint)
  for (const e of both) {
    const z = (k: number) => e * (w - 0.085 - k ** 1.25 * lean), y = s.belt - 0.02, top = s.roof - 0.06
    // Pillars, mirrors and handles.
    const post = (i: number, r: number) => { for (const [a, b] of [[0, 0.5], [0.5, 1]]) { const p = plan(a, 0.004)(i), q = plan(b, 0.004)(i); kit.rod(color, [p[0], y + a * (top - y), p[1] * e], [q[0], y + b * (top - y), q[1] * e], r, paint, r * 0.9, 8) } }
    post(11.2, 0.042); post(2.6, wagon ? 0.05 : 0.07)
    const mid = (s.front[1] + s.rear[1]) / 2 - 0.05
    kit.rod(dark, [mid, y, z(0)], [mid, top, z(1)], 0.045, matt, 0.04, 6)
    if (kind === 'van') kit.add(prism([[mid + 0.1, y], [s.rear[0] - 0.1, y], [s.rear[1] - 0.1, top], [mid + 0.1, top]], 0.03, 0.01, e * (w - 0.1)), color, paint)
    kit.block(color, s.front[0] + 0.32, s.belt + 0.1, e * (w + 0.09), 0.13, 0.14, 0.19, paint)
    // Gaps of the doors.
    for (const x of [s.front[0] + 0.24, mid, Math.min(s.rear[0] - 0.55, s.axle - 0.1)]) kit.chip(0x15181a, x, s.belt * 0.66 + 0.06, e * (w - 0.004), 0.012, s.belt * 0.5, 0.012, matt)
    kit.chip(dark, mid + 0.14, s.belt - 0.13, e * (w + 0.005), 0.16, 0.03, 0.02, matt)
    kit.chip(dark, 0, 0.36, e * (w - 0.02), s.axle * 2 - 0.8, 0.1, 0.06, matt)
    // Arches, headlights and rear lights.
    for (const x of [-s.axle, s.axle]) kit.rod(dark, [x, WHEEL + 0.02, e * (w - 0.3)], [x, WHEEL + 0.02, e * (w + 0.006)], WHEEL + 0.075, matt, WHEEL + 0.075, 22)
    kit.chip(0xf7f4e6, -l + 0.075, 0.625, e * (w - 0.33), 0.12, 0.11, 0.38, pane, 0, e * 0.24)
    kit.chip(0x6d1512, l - 0.04, s.tail - 0.16, e * (w - 0.24), 0.1, 0.16, 0.3, matt)
  }
  kit.chip(dark, -l + 0.01, 0.47, 0, 0.06, 0.16, width * 0.6, matt)
  kit.chip(0xe8e8e2, -l - 0.015, 0.46, 0, 0.03, 0.11, 0.5, matt)
  kit.chip(0xe8e8e2, l + 0.005, 0.6, 0, 0.03, 0.11, 0.5, matt)
  kit.block(dark, 0, 0.3, 0, length - 0.3, 0.14, width - 0.25, matt)
}
export function tyre(kit: Kit, x: number, y: number, z: number, e: number) {
  kit.rod(0x17191a, [x, y, z - 0.1], [x, y, z + 0.1], WHEEL, matt, WHEEL, 16)
  kit.rod(0xa9aeb0, [x, y, z + e * 0.09], [x, y, z + e * 0.108], WHEEL * 0.66, metal, WHEEL * 0.62, 10)
}
export const axleOf = (kind: Body) => shapes[kind].axle

/** City bus in one colour with a white roof; no operator's livery or logo. */
function bus(kit: Kit) {
  const { length, width } = SIZES.bus, l = length / 2, w = width / 2, white = 0xe9ebe8
  kit.add(prism([[-l, 0.34], [-l, 1.0], [-l + 0.05, 1.22], [l, 1.22], [l, 0.34]], w, 0.07), 0xffffff, paint)
  kit.add(loft([mirrored(1.18, [[-l + 0.03, w - 0.16], [-l + 0.2, w - 0.03], [l - 0.1, w - 0.03], [l - 0.02, w - 0.12]]), mirrored(2.5, [[-l + 0.2, w - 0.2], [-l + 0.36, w - 0.07], [l - 0.12, w - 0.07], [l - 0.04, w - 0.16]])]), glass, pane)
  kit.add(prism([[-l + 0.14, 2.42], [-l + 0.2, 2.86], [-l + 0.5, 2.96], [l - 0.2, 2.96], [l - 0.02, 2.8], [l - 0.02, 2.42]], w, 0.1), 0xffffff, paint)
  kit.block(white, 0.6, 3.02, 0, 3.4, 0.2, 1.6, matt).block(white, -2.8, 3.0, 0, 1.6, 0.14, 1.4, matt)
  // Route sign, unlit: amber letters on black.
  kit.chip(0x101214, -l + 0.15, 2.64, 0, 0.06, 0.3, 1.9, matt)
  for (const z of [-0.62, -0.42, -0.1, 0.1, 0.3, 0.5, 0.7]) kit.chip(0xffb03a, -l + 0.11, 2.64, z, 0.03, 0.15, 0.12, matt)
  for (const e of both) {
    for (let x = -l + 1.5; x < l - 0.3; x += 1.55) kit.chip(0x15191b, x, 1.84, e * (w - 0.035), 0.09, 1.3, 0.04, matt)
    kit.chip(0xffffff, l - 0.7, 1.84, e * (w - 0.03), 1.3, 1.3, 0.04, paint)
    kit.chip(dark, 0, 0.4, e * (w - 0.01), length - 0.5, 0.1, 0.04, matt)
    for (const x of LOOKS.bus.axles) kit.rod(dark, [x, 0.5, e * (w - 0.4)], [x, 0.5, e * (w + 0.006)], 0.58, matt, 0.58, 18)
    kit.chip(0xf7f4e6, -l + 0.0, 0.72, e * (w - 0.34), 0.06, 0.2, 0.36, matt)
    kit.chip(0x6d1512, l + 0.0, 0.86, e * (w - 0.2), 0.06, 0.4, 0.2, matt)
    kit.rod(dark, [-l + 0.2, 2.5, e * (w - 0.1)], [-l - 0.18, 2.3, e * (w + 0.12)], 0.03, matt, 0.03, 6).block(dark, -l - 0.18, 2.08, e * (w + 0.12), 0.1, 0.46, 0.24, matt)
  }
  // Doors, on the side of the pavement.
  for (const x of [-l + 0.95, -0.1]) {
    kit.chip(0x1b2226, x, 1.4, -w - 0.004, 1.24, 2.0, 0.03, pane).chip(0xc9cdcc, x, 1.4, -w - 0.015, 0.05, 2.0, 0.03, matt)
  }
  kit.chip(dark, l + 0.005, 1.7, 0, 0.03, 0.9, 1.7, pane).block(dark, 0, 0.32, 0, length - 0.6, 0.16, width - 0.3, matt)
}
function truck(kit: Kit) {
  const { length, width } = SIZES.truck, l = length / 2, w = width / 2, back = -l + 1.75
  kit.add(prism([[-l, 0.42], [-l, 1.05], [-l + 0.16, 1.24], [-l + 0.5, 2.12], [back - 0.12, 2.2], [back - 0.12, 0.42]], w - 0.08, 0.09), 0xffffff, paint)
  kit.add(loft([mirrored(1.2, [[-l + 0.1, w - 0.3], [-l + 0.24, w - 0.19], [-l + 0.5, w - 0.19], [-l + 0.52, w - 0.2]]), mirrored(1.98, [[-l + 0.4, w - 0.32], [-l + 0.52, w - 0.22], [-l + 0.62, w - 0.22], [-l + 0.64, w - 0.24]])]), glass, pane)
  kit.block(0xe6e7e2, (back + l) / 2, 1.88, 0, l - back, 2.2, width, matt)
  for (const x of [back + 0.03, l - 0.03]) for (const e of both) kit.chip(0xaeb3b2, x, 1.88, e * (w - 0.02), 0.08, 2.22, 0.08, matt)
  kit.chip(0x9da3a2, l + 0.006, 1.88, 0, 0.02, 2.1, 0.04, matt).block(dark, 0.4, 0.62, 0, length - 1.2, 0.24, 0.9, matt).chip(dark, l - 0.06, 0.5, 0, 0.08, 0.12, width - 0.2, matt)
  for (const e of both) {
    kit.chip(0x1f292e, -l + 0.98, 1.62, e * (w - 0.075), 0.72, 0.62, 0.02, pane)
    kit.chip(0xf7f4e6, -l - 0.0, 0.72, e * (w - 0.4), 0.05, 0.18, 0.34, matt)
    kit.chip(0x6d1512, l + 0.0, 0.66, e * (w - 0.24), 0.05, 0.14, 0.34, matt)
    kit.block(dark, -l + 0.32, 1.6, e * (w + 0.06), 0.1, 0.42, 0.18, matt)
    kit.rod(dark, [LOOKS.truck.axles[0], 0.42, e * (w - 0.4)], [LOOKS.truck.axles[0], 0.42, e * (w - 0.07)], 0.5, matt, 0.5, 16)
  }
  kit.chip(dark, -l + 0.0, 0.52, 0, 0.05, 0.2, width * 0.7, matt)
}
function moto(kit: Kit) {
  kit.add(prism([[0.02, 0.36], [0.1, 0.72], [0.86, 0.78], [0.9, 0.6], [0.5, 0.34]], 0.17, 0.05), 0xffffff, paint)
  kit.add(prism([[-0.62, 0.34], [-0.52, 0.34], [-0.3, 0.98], [-0.42, 1.0]], 0.2, 0.04), 0xffffff, paint)
  kit.block(dark, 0.42, 0.8, 0, 0.72, 0.1, 0.28, matt).block(dark, -0.2, 0.33, 0, 0.7, 0.07, 0.34, matt)
  kit.rod(dark, [-0.7, 0.26, 0], [-0.36, 1.02, 0], 0.035, metal, 0.035, 8).rod(dark, [-0.34, 1.05, -0.32], [-0.34, 1.05, 0.32], 0.022, matt, 0.022, 8)
  kit.add(prism([[-0.95, 0.42], [-0.7, 0.58], [-0.46, 0.44], [-0.7, 0.5]], 0.08, 0.02), 0xffffff, paint)
  kit.block(0x23282b, 0.86, 1.0, 0, 0.32, 0.32, 0.36, matt).chip(0x6d1512, 0.93, 0.66, 0, 0.04, 0.08, 0.2, matt).chip(0xf7f4e6, -0.47, 0.88, 0, 0.05, 0.12, 0.16, matt)
  for (const e of both) kit.rod(dark, [-0.36, 1.04, e * 0.2], [-0.38, 1.24, e * 0.27], 0.012, matt, 0.012, 6).chip(dark, -0.38, 1.26, e * 0.28, 0.03, 0.08, 0.12, matt)
}
/** Rider of the scooter, apart from it: after a crash only the scooter is left. */
function rider(kit: Kit) {
  const skin = 0xb98362, cloth = 0x2f3942, jeans = 0x2b3a52
  kit.rod(cloth, [0.4, 0.86, 0], [0.22, 1.36, 0], 0.16, matt, 0.19, 10).ball(cloth, 0.21, 1.37, 0, 0.18, matt).ball(0xe6e7e4, 0.14, 1.67, 0, 0.155, matt).rod(skin, [0.2, 1.44, 0], [0.16, 1.58, 0], 0.06, matt, 0.06, 8)
  kit.chip(0x14181a, 0.0, 1.67, 0, 0.05, 0.11, 0.2, matt)
  for (const e of both) {
    kit.rod(jeans, [0.38, 0.88, e * 0.1], [-0.08, 0.8, e * 0.16], 0.085, matt, 0.07, 8).rod(jeans, [-0.08, 0.8, e * 0.16], [-0.12, 0.42, e * 0.15], 0.07, matt, 0.055, 8).block(0x1a1a1a, -0.17, 0.39, e * 0.15, 0.26, 0.09, 0.1, matt)
    kit.rod(cloth, [0.2, 1.4, e * 0.18], [-0.04, 1.16, e * 0.27], 0.06, matt, 0.05, 8).rod(cloth, [-0.04, 1.16, e * 0.27], [-0.32, 1.07, e * 0.26], 0.05, matt, 0.04, 8)
  }
}
/** Where the moving parts and the lights of each kind go. `z` counts from the flank. */
type Look = { axles: [number, number]; wheel: number; tread: number; brake: [number, number]; side: [number, number] }
const plain = (kind: Body, wheel = WHEEL): Look => ({ axles: [-shapes[kind].axle, shapes[kind].axle], wheel, tread: 1, brake: [shapes[kind].tail - 0.16, 0.24], side: [0.63, 0.1] })
const LOOKS: Record<Kind, Look> = {
  compact: plain('compact'), saloon: plain('saloon'), suv: plain('suv', 0.36), taxi: plain('taxi'), van: plain('van', 0.34),
  police: plain('police', 0.36),
  truck: { axles: [-2.3, 1.9], wheel: 0.42, tread: 1.35, brake: [0.66, 0.24], side: [0.72, 0.16] },
  bus: { axles: [-2.85, 2.9], wheel: 0.49, tread: 1.5, brake: [0.86, 0.2], side: [0.96, 0.16] },
  moto: { axles: [-0.72, 0.68], wheel: 0.26, tread: 0.55, brake: [0.66, 0.4], side: [0.72, 0.26] },
}
function model(kit: Kit, kind: Kind) {
  if (kind === 'bus') return bus(kit)
  if (kind === 'truck') return truck(kit)
  if (kind === 'moto') return moto(kit)
  bodywork(kit, kind, 0xffffff)
  // The sign of a free taxi shows a green light.
  if (kind === 'taxi') kit.block(0xf4f4ee, 0.1, 1.53, 0, 0.18, 0.16, 0.62, matt).chip(0x27d66a, 0.1, 1.54, -0.4, 0.14, 0.12, 0.14, matt)
  // A generic patrol: no real force's emblem or lettering.
  if (kind === 'police') {
    const { length, width } = SIZES.police
    for (const e of both) kit.chip(0x1d4f9e, 0.05, 0.78, e * (width / 2 + 0.004), length - 0.5, 0.2, 0.012, matt).chip(0xf0c419, 0.05, 0.64, e * (width / 2 + 0.004), length - 0.5, 0.05, 0.012, matt)
    kit.block(0x20262a, 0.25, 1.77, 0, 0.3, 0.07, 1.25, matt).chip(0x1d4f9e, -1.72, 0.985, 0, 0.7, 0.012, 1.1, matt)
    for (const e of both) kit.chip(0x173f86, 0.25, 1.85, e * 0.38, 0.24, 0.1, 0.42, matt)
  }
  if (kind === 'suv') for (const e of both) kit.rod(0x9a9fa1, [-0.4, 1.74, e * 0.62], [1.6, 1.74, e * 0.62], 0.025, metal, 0.025, 6)
}

/**
 * Material whose instances can be dented and burnt: `dent` holds the point of the
 * blow in the axes of the car, its depth in metres and how burnt the body is.
 */
function battered(from: T.MeshStandardMaterial) {
  const mat = from.clone()
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 dent;\nvarying float vBurnt, vCrushed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      float crushed = dent.z * (1. - smoothstep(.15, 2.1, distance(position.xz, dent.xy)));
      float crease = fract(sin(dot(floor(position * 5.), vec3(12.9, 78.2, 37.7))) * 4375.85);
      transformed.xz -= normalize(dent.xy + 1e-4) * crushed * (.45 + 1.1 * crease);
      transformed.y += crushed * (crease - .62) * .45;
      vBurnt = dent.w;
      vCrushed = crushed;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vBurnt, vCrushed;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb * (1. - min(.45, vCrushed)), vec3(.02, .018, .017), min(1., vBurnt * 1.15));')
      // Crumpled metal shows its facets.
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (vCrushed > .015) normal = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .97, smoothstep(.1,.85,vBurnt));')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      #ifdef USE_CLEARCOAT
        material.clearcoat *= 1.-smoothstep(.05,.85,vBurnt+vCrushed);
      #endif`)
  }
  mat.customProgramCacheKey = () => 'battered'
  return mat
}

const MAX = 64, WORN = 16, BULBS = (MAX + 1) * 2
const beamShape = `
  float x = clamp((1.-at.x)*.5, 0., 1.);
  float lateral = abs(at.y)/(.115+.885*x);
  float core = exp(-7.*lateral*lateral);
  float fringe = 1.-smoothstep(.18,1.,lateral);
  k = smoothstep(.0,.11,x)*pow(1.-x,1.55)*(.62*core+.38*fringe);`
const rearShape = `
  float x = clamp((1.+at.x)*.5, 0., 1.);
  float width = .30+.7*x;
  k = smoothstep(.0,.17,x)*pow(1.-x,2.)*exp(-4.*at.y*at.y/(width*width));`
const flat = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
/** Four samples across the length of a pool follow the change of grade at a crest.
 * Each pair of vertices shares its height correction, in world metres. */
class BeamPool extends T.InstancedMesh {
  private rise = new T.InstancedBufferAttribute(new Float32Array(BULBS * 4), 4).setUsage(T.DynamicDrawUsage)
  private span: number
  private brightness = new T.Color()
  constructor(length: number, width: number, shape: string, tint: number, power: number) {
    super(new T.PlaneGeometry(length, width, 3).rotateX(-Math.PI / 2), stain(shape, tint, power, true), BULBS)
    this.span = length
    this.geometry.setAttribute('roadRise', this.rise)
  }
  project(pose: T.Matrix4, road: ReturnType<typeof lightRoad>, power: number) {
    const i = this.count++, m = pose.elements
    this.setMatrixAt(i, pose)
    this.setColorAt(i, this.brightness.setScalar(power))
    for (let j = 0; j < 4; j++) {
      const d = (j / 3 - 0.5) * this.span
      // The flyover's stripes stand 68 mm above the driving profile.
      const lift = road && 'slab' in road ? 0.1 : 0.05
      this.rise.array[4 * i + j] = road
        ? lightHeight(road, m[12] + d * m[0], m[14] + d * m[2]) + lift - (m[13] + d * m[1])
        : 0
    }
    if (!i) this.rise.needsUpdate = true
  }
}
const bulb = (hex: number) => shine(new T.MeshBasicMaterial({ color: hex, toneMapped: false }))
type Set3 = { meshes: T.InstancedMesh[]; dents: T.InstancedBufferAttribute }
/** Every vehicle in the streets, with a handful of draw calls. */
export class CarsView {
  readonly group = new T.Group()
  private kinds = new Map<Kind, Set3>()
  /** The same, with panels cut into small pieces, for the few that have been hit. */
  private worn = new Map<Kind, Set3>()
  private blobs = new T.InstancedMesh(flat, shadow, MAX)
  private lights = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.12, 0.26), bulb(0xff2a18), BULBS)
  private blinkers = new T.InstancedMesh(new T.BoxGeometry(0.1, 0.12, 0.14), bulb(0xff9a14), MAX * 4)
  /** After dark: headlights, tail lights and the light they throw ahead. */
  private fronts = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.13, 0.3), bulb(0xfff2d8), BULBS)
  private tails = new T.InstancedMesh(new T.BoxGeometry(0.04, 0.1, 0.24), bulb(0x9e100a), BULBS)
  private beams = new BeamPool(15, 6, beamShape, 0xffebc8, 0.48)
  private reds = new BeamPool(3.4, 2.4, rearShape, 0xff2414, 0.37)
  /** Light bars of the patrols in pursuit. */
  private beacons = new T.InstancedMesh(new T.BoxGeometry(0.27, 0.13, 0.46), bulb(0x2f7dff), 16)
  private wheels: T.InstancedMesh
  private riders: T.InstancedMesh
  private all: T.InstancedMesh[]
  private pose = new T.Matrix4()
  private body = new T.Matrix4()
  private local = new T.Matrix4()
  private lean = new T.Euler()
  private tint = new T.Color()
  private town?: Town
  constructor(town?: Town) {
    this.town = town
    const add = (m: T.InstancedMesh) => { m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.group.add(m); return m }
    const skins = { paint: polish(battered(paint), false, true), pane: polish(battered(pane), true, true), matt: battered(matt) }
    for (const kind of Object.keys(LOOKS) as Kind[]) {
      const kit = new Kit(matt), holder = new T.Group()
      model(kit, kind)
      kit.build(holder, false)
      const parts = holder.children as T.Mesh[], pick = (test: (m: T.Material) => boolean) => parts.filter((m) => test(m.material as T.Material)).map((m) => m.geometry)
      // Glass keeps its shine; everything that is not painted shares one material.
      const list: [T.BufferGeometry[], T.Material][] = [[pick((m) => m === paint), skins.paint], [pick((m) => m === pane), skins.pane], [pick((m) => m !== paint && m !== pane), skins.matt]]
      const fleet = (most: number, cut: boolean): Set3 => {
        const dents = new T.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(T.DynamicDrawUsage) as T.InstancedBufferAttribute
        const meshes = list.filter(([g]) => g.length).map(([parts, m], i) => { const g = mergeGeometries(cut && !i ? parts.map(fine) : parts.map((p) => p.clone()))!; g.setAttribute('dent', dents); return add(new T.InstancedMesh(g, m, most)) })
        meshes[0].setColorAt(0, this.tint)
        meshes[0].receiveShadow = true
        return { meshes, dents }
      }
      this.kinds.set(kind, fleet(MAX, false))
      this.worn.set(kind, fleet(WORN, true))
    }
    this.wheels = add(new T.InstancedMesh(whole(wheel), matt, MAX * 4))
    this.riders = add(new T.InstancedMesh(whole(rider), matt, MAX))
    add(this.blobs)
    this.blobs.renderOrder = 2
    add(this.lights)
    add(this.blinkers)
    add(this.beacons)
    add(this.fronts); add(this.tails); add(this.beams); add(this.reds)
    this.beams.renderOrder = this.reds.renderOrder = 4
    this.all = [...[...this.kinds.values(), ...this.worn.values()].flatMap((k) => k.meshes), this.wheels, this.riders, this.blobs, this.lights, this.blinkers, this.beacons, this.fronts, this.tails, this.beams, this.reds]
  }
  /** Vans and motorbikes that work for the player wear his colour. */
  livery = { vans: false, bikes: false }
  /** One short list per frame, shared by every car including the one being driven. */
  reflect(posts: T.InstancedMesh | undefined, k = air.airLamps.value) {
    if (posts) reflections.lights(posts, 0, 23, 6*k, 3.75*k, 1.65*k)
    reflections.lights(this.fronts, -1, 17, 3*k, 2.7*k, 2.15*k)
    reflections.lights(this.tails, 1, 5, .45*k, .014*k, .005*k)
    reflections.lights(this.lights, 1, 8, 2.3, .054, .019)
    reflections.lights(this.beacons, 0, 14, .16, 1.1, 6.5)
  }
  sync(traffic: Traffic, now = performance.now(), player?: { root: T.Group; braking?: boolean }) {
    for (const m of this.all) m.count = 0
    const { lean, local, pose, body } = this, put = (m: T.InstancedMesh, base: T.Matrix4) => m.setMatrixAt(m.count++, local.premultiply(base))
    // Bulbs follow the suspension. Their pools stay on the road, even from the driver's seat.
    const lamps = (kind: Kind, half: number, width: number, braking: boolean, visible = true) => {
      const m = pose.elements, road = lightRoad(this.town, m[12], m[13], m[14])
      const power = lampPower(road, m[12], m[14]), night = power > 0.03
      if (!night && !braking) return
      const bike = kind === 'moto', look = LOOKS[kind]
      for (const e of bike ? [1] : both) {
        const front = bike ? 0 : e * (width - 0.33), rear = bike ? 0 : e * (width - look.brake[1])
        if (visible) {
          local.makeTranslation(half + 0.012, look.brake[0], rear)
          put(braking ? this.lights : this.tails, body)
          if (night) {
            local.makeTranslation(bike ? -0.5 : -half - 0.015, bike ? 0.88 : look.side[0], front)
            put(this.fronts, body)
          }
        }
        if (!night) continue
        this.beams.project(local.makeTranslation(-half - 7.4, 0.05, front).premultiply(pose), road, power)
        this.reds.project(local.makeTranslation(half + 1.45, 0.05, rear).premultiply(pose), road, power * (braking ? 1 : 0.16))
      }
    }
    if (player) {
      player.root.updateWorldMatrix(true, false)
      body.copy(player.root.matrixWorld)
      const m = body.elements
      pose.makeRotationY(Math.atan2(-m[2], m[0])).setPosition(m[12], m[13], m[14])
      // The longitudinal axis carries pitch but not body roll.
      pose.multiply(local.makeRotationZ(Math.atan2(m[1], Math.hypot(m[0], m[2]))))
      lamps('saloon', SIZES.saloon.length / 2, SIZES.saloon.width / 2, !!player.braking, player.root.visible)
    }
    for (const c of traffic.cars.slice(0, MAX)) {
      const hit = c.dent && this.worn.get(c.kind)!, { meshes, dents } = hit && hit.meshes[0].count < WORN ? hit : this.kinds.get(c.kind)!, look = LOOKS[c.kind], i = meshes[0].count, half = c.length / 2, bike = c.kind === 'moto'
      pose.makeRotationY(c.heading).setPosition(c.x, c.y, c.z)
      if (c.slope) pose.multiply(local.makeRotationZ(-c.slope))
      // A motorbike that has been hit lies on its side.
      const down = bike && c.wreck
      body.makeRotationFromEuler(lean.set(down ? 1.42 : c.roll, 0, c.pitch)).setPosition(0, down ? 0.2 : 0, 0).premultiply(pose)
      for (const m of meshes) { m.setMatrixAt(i, body); m.count++ }
      meshes[0].setColorAt(i, this.tint.setHex((c.kind === 'van' && this.livery.vans && c.id % 3) || (bike && this.livery.bikes && c.id % 2) ? 0xf0a800 : c.paint))
      dents.setXYZW(i, c.dent?.x ?? 0, c.dent?.z ?? 0, bike ? 0 : c.dent?.depth ?? 0, c.burnt)
      local.makeScale(c.length * 1.25, 1, c.half * 3).setPosition(0, 0.03, 0)
      put(this.blobs, pose)
      const track = bike ? 0 : c.half - 0.1 * look.tread, spin = c.run / look.wheel, k = look.wheel / WHEEL
      look.axles.forEach((x, n) => {
        for (const e of bike ? [1] : both) {
          // Steering, then the turn of the wheel, and last which face looks outwards.
          local.makeRotationFromEuler(lean.set(0, n ? 0 : c.turn, spin, 'YZX'))
          if (e < 0) local.multiply(FLIP)
          local.scale(SIZE.set(k, k, look.tread)).setPosition(x, look.wheel, e * track)
          // Wheels of cars stay on the ground while the body leans.
          put(this.wheels, bike ? body : pose)
        }
      })
      lean.order = 'XYZ'
      if (!c.wreck) lamps(c.kind, half, c.half, c.braking)
      if (bike && !down) this.riders.setMatrixAt(this.riders.count++, body)
      // Each side flashes twice in turn.
      if (c.kind === 'police' && c.steer && !c.wreck && this.beacons.count < 16 && now % 130 < 80) { local.makeTranslation(0.25, 1.85, now % 520 < 260 ? 0.38 : -0.38); put(this.beacons, body) }
      const warn = c.wreck && !bike && c.burnt < 0.3
      if ((c.signal || warn) && (now + c.id * 137) % 760 < 400) for (const e of warn ? both : [-c.signal]) for (const x of both) {
        local.makeTranslation(x * (half - (x > 0 ? 0.02 : 0.1)), look.side[0] + (x > 0 ? look.brake[0] - look.side[0] - 0.14 : 0), e * (c.half - look.side[1])); put(this.blinkers, body)
      }
    }
    for (const { dents, meshes } of [...this.kinds.values(), ...this.worn.values()]) if (meshes[0].count) dents.needsUpdate = true
    for (const m of this.all) {
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
      m.visible = m.count > 0
    }
  }
}
const FLIP = new T.Matrix4().makeRotationY(Math.PI), SIZE = new T.Vector3()
/** Wheel of a car with its outer face towards +z; the spokes let the turn be seen. */
function wheel(kit: Kit) {
  const rim = 0xb4babc
  kit.rod(0x17191a, [0, 0, -0.1], [0, 0, 0.1], WHEEL, matt, WHEEL, 18)
  kit.rod(0x2a2d2f, [0, 0, 0.1], [0, 0, 0.104], WHEEL * 0.7, matt, WHEEL * 0.7, 16).rod(rim, [0, 0, 0.1], [0, 0, 0.122], 0.055, matt, 0.05, 10)
  for (let i = 0; i < 5; i++) { const a = (i * Math.PI * 2) / 5; kit.rod(rim, [0, 0, 0.11], [Math.cos(a) * WHEEL * 0.68, Math.sin(a) * WHEEL * 0.68, 0.108], 0.026, matt, 0.02, 5) }
}
/** Geometry of a model made of a single material. */
function whole(draw: (kit: Kit) => void) {
  const kit = new Kit(matt), holder = new T.Group()
  draw(kit)
  return (kit.build(holder, false).children[0] as T.Mesh).geometry
}
/** Panels cut into small pieces, so that a dent has something to bend. */
const fine = (g: T.BufferGeometry) => new TessellateModifier(0.55, 4).modify(g)

/** Arrows on the road that lead to the destination. */
export class Guide {
  readonly mesh = new T.Mesh(new T.BufferGeometry(), new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: { value: 0 } },
    vertexShader: 'attribute vec2 lane; varying vec2 v; varying float far; void main(){ v=lane; vec4 p=modelViewMatrix*vec4(position,1.); far=-p.z; gl_Position=projectionMatrix*p; }',
    fragmentShader: `varying vec2 v; varying float far; uniform float time;
      void main(){ float a=fract((v.y+abs(v.x)*1.1-time*6.)/5.); float mark=smoothstep(.0,.05,a)*(1.-smoothstep(.34,.4,a));
        gl_FragColor=vec4(.007,.34,1.,(.2+.62*mark)*(1.-smoothstep(240.,420.,far))*(1.-smoothstep(.85,1.,abs(v.x))));
        #include <colorspace_fragment>
      }`,
  }))
  constructor() {
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 5
    this.mesh.visible = false
  }
  /** `level` tells the height of the road at each point. */
  show(line?: XY[], level: (x: number, z: number, dx: number, dz: number) => number = () => 0) {
    this.mesh.visible = !!line && line.length > 1
    if (!this.mesh.visible) return
    const points = spaced(line!, 5), position: number[] = [], lane: number[] = [], index: number[] = []
    let run = 0
    points.forEach((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      if (i) run += Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1])
      const y = level(p[0], p[1], (b[0] - a[0]) / l, (b[1] - a[1]) / l) + 0.05
      for (const e of both) { position.push(p[0] - ((b[1] - a[1]) / l) * 0.8 * e, y, p[1] + ((b[0] - a[0]) / l) * 0.8 * e); lane.push(e, -run) }
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1)
    })
    this.mesh.geometry.dispose()
    const g = (this.mesh.geometry = new T.BufferGeometry())
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
    g.setAttribute('lane', new T.Float32BufferAttribute(lane, 2))
    g.setIndex(index)
  }
  update(now: number) { this.mesh.material.uniforms.time.value = (now / 1000) % 1000 }
}

/** Lanes, their direction, junctions and the way of each car, to check the network by eye. */
export class RoadsDebug {
  readonly group = new T.Group()
  private live = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, toneMapped: false }))
  private net: Network
  private still = new T.LineSegments(new T.BufferGeometry(), this.live.material)
  private at = { x: Infinity, z: Infinity }
  constructor(net: Network) {
    this.net = net
    this.group.visible = false
    this.live.frustumCulled = false
    this.live.renderOrder = 21
    this.still.frustumCulled = false
    this.still.renderOrder = 20
    this.group.add(this.still, this.live)
  }
  toggle() { return (this.group.visible = !this.group.visible) }
  /** Only the streets nearby: the whole city is too much to read. */
  private around(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 120) return
    this.at = { x, z }
    const lines = new Lines(), turns = new Set<Turn>()
    for (const l of this.net.around(x, z, 450)) {
      for (const t of l.out) turns.add(t)
      const color = [0, 0x6fd0ff, 0xffe45c, 0xffb43c, 0xff5a4a][l.link.rank]
      lines.path(l.path.points, 0.12, color)
      for (let s = Math.min(6, l.path.length / 2); s < l.path.length; s += 18) {
        const p = l.path.at(s)
        for (const e of both) lines.add([p.x, p.z], [p.x - p.dx * 1.4 - p.dz * e * 0.8, p.z - p.dz * 1.4 + p.dx * e * 0.8], 0.12, color)
      }
      const p = l.path.at(l.path.length - l.stop)
      lines.add([p.x - p.dz * 1.3, p.z + p.dx * 1.3], [p.x + p.dz * 1.3, p.z - p.dx * 1.3], 0.12, 0xffffff)
    }
    for (const t of turns) lines.path(t.path.points, 0.1, 0x8f7bff)
    lines.into(this.still.geometry)
  }
  sync(traffic: Traffic, x: number, z: number) {
    if (!this.group.visible) return
    this.around(x, z)
    const lines = new Lines()
    for (const c of traffic.cars) {
      if (c.wreck) continue
      c.route.forEach((t, i) => {
        if (i < 6) lines.path(i ? t.path.points : t.path.cut(Math.min(c.s, t.path.length - 0.1), t.path.length), 0.35, isTurn(t) && c.claims.includes(t) ? 0xff2255 : 0x3dff8b)
      })
    }
    lines.into(this.live.geometry)
  }
}
class Lines {
  private position: number[] = []
  private color: number[] = []
  private tint = new T.Color()
  add(a: XY, b: XY, y: number, color: number) {
    this.tint.setHex(color)
    this.position.push(a[0], y, a[1], b[0], y, b[1])
    for (let i = 0; i < 2; i++) this.color.push(this.tint.r, this.tint.g, this.tint.b)
  }
  path(points: XY[], y: number, color: number) { for (let i = 1; i < points.length; i++) this.add(points[i - 1], points[i], y, color) }
  into(g: T.BufferGeometry) {
    g.dispose()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.color, 3))
  }
}
