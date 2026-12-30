import * as T from 'three'
import type { XY } from '../geo/projection.ts'
import { ajuntamentFrame } from '../mission/ajuntament.ts'
import { toComplex } from '../mission/frame.ts'
import { slab } from '../mission/masonry.ts'
import type { Crown, Front } from '../mission/plaza.ts'
import { extrude, join, regular, type P3 } from '../mission/solid.ts'
import type { Solid } from '../physics/structure.ts'
import { triangles } from './garden.ts'
import { AIR, air } from './air.ts'
import { grain } from './grain.ts'

/** Faces of one colour each, gathered into a single mesh. */
export class Relief {
  position: number[] = []
  normal: number[] = []
  color: number[] = []
  private tint = new T.Color()
  face(points: P3[], hex: number) {
    const [a, b, c] = points, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n)
    if (l < 1e-9) return
    this.tint.setHex(hex)
    for (let i = 2; i < points.length; i++) for (const p of [a, points[i - 1], points[i]]) {
      this.position.push(...p)
      this.normal.push(n[0] / l, n[1] / l, n[2] / l)
      this.color.push(this.tint.r, this.tint.g, this.tint.b)
    }
  }
  add(hex: number, ...solids: Solid[]) {
    for (const { vertices: v, indices: k } of solids) {
      const at = (i: number): P3 => [v[k[i] * 3], v[k[i] * 3 + 1], v[k[i] * 3 + 2]]
      for (let i = 0; i < k.length; i += 3) this.face([at(i), at(i + 1), at(i + 2)], hex)
    }
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new T.BufferAttribute(Int8Array.from(this.normal, (v) => Math.round(v * 127)), 3, true))
    g.setAttribute('color', new T.BufferAttribute(Uint8Array.from(this.color, (v) => Math.min(255, Math.round(v * 255))), 3, true))
    return g
  }
}
const plaster = new T.MeshLambertMaterial({ vertexColors: true })
plaster.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, air)
  s.uniforms.grain = grain
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\nvSpot = position;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot; uniform sampler2D grain;' + AIR)
    // Panes are told by their colour, so they need no attribute of their own.
    .replace('#include <opaque_fragment>', `
      if (distance(vColor.rgb, vec3(.0423, .0648, .0802)) < .012) {
        vec3 eye = normalize(vViewPosition), bounce = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
        outgoingLight = mix(outgoingLight, airTone(bounce), .1 + .7 * pow(1. - max(dot(eye, normal), 0.), 4.));
        float home = fract(sin(dot(floor(vec2(vSpot.x + vSpot.z, vSpot.y) / 3.3), vec2(12.9, 78.2))) * 43758.5);
        outgoingLight += vec3(1., .56, .22) * step(.66, home) * (.3 + .5 * home) * airLamps * 1.2;
      }
      #include <opaque_fragment>`)
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .9 + .2 * texture2D(grain, vec2(vSpot.x + vSpot.z, vSpot.y) * .03).r;')
}

const pane = 0x3a4850, iron = 0x34373a, dark = 0x2a2c2e
/** Point on a wall: metres along it, out of it and up. */
type Wall = { at: (t: number, out: number, y: number) => P3; l: number }
const wall = (a: XY, b: XY): Wall => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: XY = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]
  return { l, at: (t, o, y) => [a[0] + u[0] * t + u[1] * o, y, a[1] + u[1] * t - u[0] * o] }
}
/** The sides and top of a box that stands out of a wall. */
function ledge(r: Relief, w: Wall, t0: number, t1: number, o: number, y0: number, y1: number, hex: number, from = 0) {
  const p = (t: number, k: number, y: number) => w.at(t, k, y)
  r.face([p(t0, o, y0), p(t0, o, y1), p(t1, o, y1), p(t1, o, y0)], hex)
  r.face([p(t0, from, y1), p(t1, from, y1), p(t1, o, y1), p(t0, o, y1)], hex)
  r.face([p(t0, from, y0), p(t0, o, y0), p(t1, o, y0), p(t1, from, y0)], hex)
  r.face([p(t0, from, y0), p(t0, from, y1), p(t0, o, y1), p(t0, o, y0)], hex)
  r.face([p(t1, o, y0), p(t1, o, y1), p(t1, from, y1), p(t1, from, y0)], hex)
}
const panel = (r: Relief, w: Wall, t0: number, t1: number, o: number, y0: number, y1: number, hex: number) =>
  r.face([w.at(t0, o, y0), w.at(t0, o, y1), w.at(t1, o, y1), w.at(t1, o, y0)], hex)
const arched = (r: Relief, w: Wall, t: number, half: number, o: number, y0: number, spring: number, hex: number) =>
  r.face([w.at(t + half, o, y0), w.at(t - half, o, y0), ...Array.from({ length: 9 }, (_, i): P3 => { const a = (i / 8) * Math.PI; return w.at(t - half * Math.cos(a), o, spring + half * Math.sin(a)) })], hex)

/** The body casts the shadow; the relief on it and the railings do not, which spares the shadow map most of the faces. */
type Layers = { body: Relief; relief: Relief; rails: Relief }
/** Party walls stay plain: only edges with open ground in front of them are dressed. */
function dress({ body, relief: r, rails }: Layers, { style, block }: Front, open: (p: XY) => boolean) {
  const { ring } = block, n = ring.length, H = style.height, G = style.ground === 'arches' ? 6 : 4.8, floors = style.floors
  const top = H - (style.top === 'plain' ? 0.4 : 1.1), step = (top - 0.9 - G) / floors
  for (const t of chunk(triangles(ring))) body.face(t.map(([x, z]): P3 => [x, H - 0.9, z]), style.roof ?? 0xb3a898)
  const walls = ring.map((a, i) => {
    const w = wall(a, ring[(i + 1) % n]), m = w.at(w.l / 2, 1.5, 0)
    return { w, open: w.l > 0.4 && open([m[0], m[2]]) }
  })
  for (const { w, open: seen } of walls) {
    panel(body, w, 0, w.l, 0, -0.1, H, style.wall)
    body.face([w.at(0, 0, H), w.at(0, -0.3, H), w.at(w.l, -0.3, H), w.at(w.l, 0, H)], style.trim)
    body.face([w.at(w.l, -0.3, H), w.at(0, -0.3, H), w.at(0, -0.3, H - 0.9), w.at(w.l, -0.3, H - 0.9)], style.wall)
    if (!seen) continue
    ledge(r, w, 0, w.l, 0.3, G - 0.45, G, style.trim)
    ledge(r, w, 0, w.l, 0.25, top - step - 0.75, top - step - 0.5, style.trim)
    ledge(r, w, 0, w.l, 0.45, top - 0.75, top - 0.35, style.trim)
    ledge(r, w, 0, w.l, 0.8, top - 0.35, top, style.trim)
    panel(r, w, 0, w.l, 0.04, -0.1, 0.9, 0x9d9486)
  }
  // Openings follow each smooth stretch of street front, round corners included.
  for (const run of runs(walls, ring)) {
    const total = run.reduce((s, w) => s + w.l, 0), count = Math.max(1, Math.round(total / (style.spacing ?? 3.2)))
    if (total < 2.4) continue
    const cell = total / count
    const spot = (s: number): [Wall, number] => { for (const w of run) { if (s <= w.l) return [w, s]; s -= w.l } const w = run[run.length - 1]; return [w, w.l] }
    for (let i = 0; i < count; i++) {
      const [w, t] = spot((i + 0.5) * cell), half = Math.min(cell * 0.33, 1.5), nook = (style.glazed ? cell * 0.42 : Math.min(cell * 0.21, 0.75))
      if (style.ground === 'arches') {
        const span = Math.min(half * 1.15, 1.9), spring = G - 1 - span
        arched(r, w, t, span + 0.28, 0.06, 0, spring, style.trim)
        arched(r, w, t, span, 0.1, 0.05, spring, i % 4 === 1 ? 0x4a3a2c : dark)
        panel(r, w, t - span, t + span, 0.13, spring - 0.12, spring, style.trim)
      } else {
        panel(r, w, t - half - 0.2, t + half + 0.2, 0.05, 0, G - 1, style.trim)
        panel(r, w, t - half, t + half, 0.09, 0.25, G - 1.6, pane)
        panel(r, w, t - half, t + half, 0.11, G - 1.55, G - 1.1, [0x8b3a32, 0x2f5a53, 0x3f4650, 0xa98343, 0xe9e2d2][(i * 7 + Math.floor(H)) % 5])
      }
      const tall = style.colonnade && total > 25 && Math.abs((i + 0.5) / count - 0.5) < 0.3
      for (let k = 0; k < floors; k++) {
        if (tall && k > 1 && k < 6) continue
        const y = G + k * step, low = y + (style.balcony === 'none' ? 0.85 : 0.25), high = y + step - 0.75
        panel(r, w, t - nook - 0.17, t + nook + 0.17, 0.05, low - 0.1, high + 0.2, style.trim)
        panel(r, w, t - nook, t + nook, 0.09, low, high, k % 3 === 2 && i % 3 ? 0x6b665c : pane)
        panel(r, w, t - 0.05, t + 0.05, 0.12, low, high, style.glazed ? 0x9aa0a3 : 0xd8cfbf)
        if (!style.glazed) ledge(r, w, t - nook - 0.3, t + nook + 0.3, 0.22, high + 0.2, high + 0.34, style.trim)
        const long = style.balcony === 'long' && (k === 0 || k === floors - 1)
        if (style.balcony === 'none' || (style.balcony === 'long' && !long && (i + k) % 2)) continue
        const reach = long ? cell / 2 : nook + 0.45, a = Math.max(0, t - reach), b = Math.min(w.l, t + reach)
        ledge(r, w, a, b, 0.75, y + 0.02, y + 0.2, style.trim)
        ledge(rails, w, a, b, 0.75, y + 1.15, y + 1.22, iron, 0.69)
        for (let j = 0, bars = Math.round((b - a) / 0.3); j <= bars; j++) panel(rails, w, a + ((b - a) * j) / bars - 0.02, a + ((b - a) * j) / bars + 0.02, 0.74, y + 0.2, y + 1.15, iron)
      }
      if (tall) {
        const y0 = G + 2 * step, span = cell * 0.36, spring = G + 6 * step - span - 0.6
        arched(r, w, t, span + 0.2, 0.06, y0, spring, style.trim)
        arched(r, w, t, span, 0.1, y0 + 0.2, spring, 0x5c625f)
        for (let k = 0; k < 4; k++) panel(r, w, t - span, t + span, 0.14, y0 + (k + 0.75) * step, y0 + (k + 1.1) * step, style.wall)
        panel(r, w, t - 0.06, t + 0.06, 0.15, y0, spring + span, style.trim)
      }
      if (style.top === 'merlons') for (const e of [-0.25, 0.25]) ledge(r, w, Math.max(0, t + e * cell - 0.28), Math.min(w.l, t + e * cell + 0.28), 0.1, H, H + 0.85, style.trim, -0.25)
      else if (style.top !== 'plain') ledge(r, w, Math.max(0, t - cell * 0.5), Math.min(w.l, t - cell * 0.5 + 0.55), 0.12, H - 0.05, H + 0.55, style.trim, -0.4)
    }
  }
  for (const c of style.crown ?? []) crown(body, c, H - 0.9, style)
}
const chunk = (l: XY[]) => Array.from({ length: l.length / 3 }, (_, i) => up(l.slice(i * 3, i * 3 + 3)))
const up = (t: XY[]) => ((t[1][1] - t[0][1]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][1] - t[0][1]) > 0 ? t : [t[0], t[2], t[1]])
/** Consecutive visible walls that turn gently count as one front. */
function runs(walls: { w: Wall; open: boolean }[], ring: XY[]): Wall[][] {
  const n = walls.length, turn = (i: number) => {
    const a = ring[i], b = ring[(i + 1) % n], c = ring[(i + 2) % n]
    return Math.abs(Math.atan2((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])))
  }
  const joined = (i: number) => walls[i].open && walls[(i + 1) % n].open && turn(i) < 0.75
  const first = walls.findIndex((_, i) => !joined((i + n - 1) % n)), out: Wall[][] = []
  for (let k = 0; k < n; k++) {
    const i = (Math.max(0, first) + k) % n
    if (!walls[i].open) continue
    if (k && joined((i + n - 1) % n)) out[out.length - 1].push(walls[i].w)
    else out.push([walls[i].w])
  }
  return out
}
function crown(r: Relief, { x, z, r: radius, drum, dome = 0, color = 0xffffff, kind = 'dome' }: Crown, y: number, { wall: hex, trim }: Front['style']) {
  const [cx, cz] = toComplex(ajuntamentFrame, x, z), n = 16, ring = (k: number, m = n) => regular(cx, cz, k, m), top = y + drum
  const vault = (k: number, y0: number, h: number) => join(...Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * 1.45, b = ((i + 1) / 6) * 1.45; return extrude(ring(k * Math.cos(a)), y0 + h * Math.sin(a), y0 + h * Math.sin(b), ring(k * Math.cos(b))) }))
  if (kind === 'slab') {
    // Stepped sign tower of the Rialto.
    const yaw = regular(cx, cz, radius * 1.4, 4, ajuntamentFrame.yaw + 0.3)
    r.add(color, extrude(yaw, 0, top), extrude(regular(cx, cz, radius, 4, ajuntamentFrame.yaw + 0.3), top, top + 1.4))
    r.add(0x5b4526, ...[0, 1, 2, 3, 4, 5].map((i) => extrude(regular(cx, cz, radius * 1.44, 4, ajuntamentFrame.yaw + 0.3), y - 3 - i * 3.4, y - 1.4 - i * 3.4)))
    return
  }
  if (kind === 'lattice') {
    // Iron mast of the telegraph office over its glazed base.
    r.add(trim, extrude(ring(radius * 1.5, 8), y, top), extrude(ring(radius * 1.65, 8), top, top + 0.5))
    const feet = regular(cx, cz, 1.9, 8), high = regular(cx, cz, 1.5, 8), y1 = top + dome * 0.6, bar = (a: XY, ya: number, b: XY, yb: number, w: number) => r.add(color, extrude(square(a, w), ya, yb, square(b, w)))
    for (let i = 0; i < 8; i++) {
      bar(feet[i], top, high[i], y1, 0.13)
      for (let k = 0; k < 5; k++) { const u = (t: number, j: number): XY => [feet[j][0] + (high[j][0] - feet[j][0]) * t, feet[j][1] + (high[j][1] - feet[j][1]) * t], a = top + (y1 - top) * (k / 5), b = top + (y1 - top) * ((k + 1) / 5); bar(u(k / 5, i), a, u((k + 1) / 5, (i + 1) % 8), b, 0.05); r.add(color, slab([[u(k / 5, i)[0], a, u(k / 5, i)[1]], [u(k / 5, (i + 1) % 8)[0], a, u(k / 5, (i + 1) % 8)[1]], [u(k / 5, (i + 1) % 8)[0], a + 0.12, u(k / 5, (i + 1) % 8)[1]]], [0.05, 0, 0.05])) }
      bar(regular(cx, cz, 1.9, 8)[i], y1 + 0.4, regular(cx, cz, 1.9, 8)[i], y1 + 3.4, 0.11)
    }
    r.add(color, extrude(ring(2.3), y1, y1 + 0.4), extrude(ring(2.3), y1 + 3.4, y1 + 3.7), vault(1.9, y1 + 3.7, 2.2), extrude(ring(0.2, 6), y1 + 5.7, y1 + 6.5))
    r.add(0xd9d4c4, vault(0.9, y1 + 7.2, 0.9), extrude(ring(0.25), y1 + 6.4, y1 + 7.2, ring(0.9)))
    return
  }
  if (kind === 'pinnacles') {
    r.add(trim, extrude(ring(radius), y, top + 1))
    for (const [px, pz] of regular(cx, cz, radius * 0.95, 6)) r.add(trim, extrude(regular(px, pz, 0.35, 6), y, top + 1.6), extrude(regular(px, pz, 0.42, 6), top + 1.6, top + dome, regular(px, pz, 0.04, 6)))
    return
  }
  if (kind === 'lantern' && drum > 6) {
    // Three shrinking storeys, each with its cornice.
    for (const [k, a, b] of [[1, 0, 0.42], [0.72, 0.42, 0.78], [0.5, 0.78, 1]]) {
      r.add(hex, extrude(ring(radius * k), y + drum * a, y + drum * b))
      r.add(trim, extrude(ring(radius * k + 0.35), y + drum * b - 0.35, y + drum * b))
      for (const p of regular(cx, cz, radius * k, 8, 0.2)) windowOn(r, p, [cx, cz], radius * k, y + drum * a + 0.7, y + drum * b - 0.7)
    }
    r.add(color, vault(radius * 0.42, top, dome * 0.4), extrude(ring(0.09, 6), top, top + dome))
    return
  }
  r.add(kind === 'drum' && drum < 4 ? color : hex, extrude(ring(radius), y, top))
  r.add(trim, extrude(ring(radius + 0.4), top - 0.4, top), extrude(ring(radius + 0.2), y + 0.9, y + 1.2))
  if (drum > 3) for (const p of regular(cx, cz, radius, 8, 0.2)) windowOn(r, p, [cx, cz], radius, y + 1.6, top - 0.8)
  if (kind === 'drum') return
  r.add(color, vault(radius, top, dome))
  r.add(trim, extrude(ring(radius * 0.18, 8), top + dome * 0.97, top + dome * 1.2), extrude(ring(0.08, 6), top + dome * 1.2, top + dome * 1.65, ring(0.02, 6)))
}
const square = ([x, z]: XY, w: number): XY[] => [[x - w, z - w], [x + w, z - w], [x + w, z + w], [x - w, z + w]]
function windowOn(r: Relief, [x, z]: XY, [cx, cz]: XY, radius: number, y0: number, y1: number) {
  const n: XY = [(x - cx) / radius, (z - cz) / radius], h = Math.min(0.55, radius * 0.24), a: P3 = [x - n[1] * h, y0, z + n[0] * h], b: P3 = [x + n[1] * h, y0, z - n[0] * h]
  if (y1 > y0 + 0.4) r.add(pane, slab([a, b, [b[0], y1, b[2]], [a[0], y1, a[2]]], [n[0] * 0.06, 0, n[1] * 0.06]))
}

/** Correos has its own centrepiece: a great arch with a clock between winged figures. */
function correos(r: Relief, { style }: Front) {
  const h = style.height, a = toComplex(ajuntamentFrame, 129.2, 40.8), b = toComplex(ajuntamentFrame, 124.4, 24.6)
  const w = wall(b, a), out = w.at(1, 1, 0), inwards = toComplex(ajuntamentFrame, 140, 32)
  const f = Math.hypot(out[0] - inwards[0], out[2] - inwards[1]) > Math.hypot(w.at(1, -1, 0)[0] - inwards[0], w.at(1, -1, 0)[2] - inwards[1]) ? w : wall(a, b), t = f.l / 2
  ledge(r, f, 1, f.l - 1, 1.2, 0, h + 4, style.wall, -4)
  ledge(r, f, 0.7, f.l - 0.7, 1.7, h - 1.5, h - 0.9, style.trim)
  ledge(r, f, 0.7, f.l - 0.7, 1.6, h + 3.4, h + 4, style.trim, -4)
  arched(r, f, t, 4.4, 1.26, 8, h - 6.4, style.trim)
  arched(r, f, t, 3.7, 1.3, 8, h - 6.4, 0x5b5243)
  for (const k of [-2, 0, 2]) { panel(r, f, t + k * 1.35 - 0.95, t + k * 1.35 + 0.95, 1.34, 8.6, 12, pane); arched(r, f, t + k * 1.9, 1.15, 1.28, 0.1, 4.2, 0x3a2f26) }
  r.face([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i): P3 => { const q = (-i / 12) * 2 * Math.PI; return f.at(t + 1.05 * Math.cos(q), 1.3, h + 1.6 + 1.05 * Math.sin(q)) }), 0xf4f0e4)
  for (const k of [-1, 1]) {
    const [x, , z] = f.at(t + k * 5, 0.2, 0)
    r.add(style.trim, extrude(regular(x, z, 0.9, 6), h + 4, h + 5.2), extrude(regular(x, z, 0.5, 6), h + 5.2, h + 7.4, regular(x, z, 0.25, 6)))
    r.face([f.at(t + k * 5, 0.4, h + 6), f.at(t + k * 6.4, 0.2, h + 8.4), f.at(t + k * 5.3, 0.2, h + 7.2)], style.trim)
    r.face([f.at(t + k * 5.3, 0.2, h + 7.2), f.at(t + k * 6.4, 0.2, h + 8.4), f.at(t + k * 5, 0.4, h + 6)], style.trim)
  }
}
export function fronted(list: Front[], open: (p: XY) => boolean) {
  const group = new T.Group()
  const mesh = (r: Relief, name: string) => {
    const m = new T.Mesh(r.geometry(), plaster)
    m.receiveShadow = true
    m.name = name
    return m
  }
  for (const f of list) {
    const l: Layers = { body: new Relief(), relief: new Relief(), rails: new Relief() }
    dress(l, f, open)
    if (f.style.name.startsWith('Edifici de Correus')) correos(l.body, f)
    const body = mesh(l.body, f.style.name), rails = new T.LOD(), [x, z] = f.block.ring[0]
    body.castShadow = true
    group.add(body, mesh(l.relief, f.style.name + ' relief'))
    if (!l.rails.position.length) continue
    // Bars two centimetres wide only flicker from further away.
    const bars = mesh(l.rails, f.style.name + ' rails')
    rails.position.set(x, 0, z)
    bars.position.set(-x, 0, -z)
    const near = new T.Group()
    near.add(bars)
    rails.addLevel(near, 0).addLevel(new T.Group(), 150)
    group.add(rails)
  }
  group.name = 'plaza-fronts'
  return group
}
