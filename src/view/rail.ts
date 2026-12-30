import * as T from 'three'
import { dist, type XY } from '../geo/projection.ts'
import type { RailMap, System } from '../geo/rail.ts'
import { slab, type XZ } from '../mission/masonry.ts'
import { box, extrude, regular, type P3 } from '../mission/solid.ts'
import { onRails, platforms, PLATFORM, type Portal } from '../rail/lay.ts'
import type { Gate, Railway } from '../rail/railway.ts'
import { MOUTH, STOCK } from '../rail/route.ts'
import { Relief } from './facades.ts'
import { coat } from './plaza.ts'
import { triangles } from './garden.ts'

/** Layer that the camera uses underground, where nothing of the city is drawn. */
export const BELOW = 1
const CELL = 320
const bed = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })
/** Rails alone, laid again over the asphalt of the crossings. */
const steel = bed.clone()
steel.polygonOffsetFactor = -4
steel.polygonOffsetUnits = -24
const laid = (only: boolean) => (s: T.WebGLProgramParametersWithUniforms) => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 lane; varying vec3 vLane; varying float vFar;').replace('#include <project_vertex>', '#include <project_vertex>\nvLane = lane; vFar = -mvPosition.z;')
  // `lane` holds metres across, metres along and half the gauge, negative where the rails are set in the paving.
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLane; varying float vFar;\nfloat spot(vec2 p){return fract(sin(dot(floor(p), vec2(12.98, 78.23))) * 43758.5);}')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float gauge = abs(vLane.z), across = abs(vLane.x), near = 1. - smoothstep(40., 170., vFar), w = fwidth(vLane.x) + .001;
      if (vLane.z > 0.) {
        diffuseColor.rgb *= 1. + (spot(vLane.xy * 9.) - .5) * .5 * near;
        float tie = smoothstep(.13, .11, abs(fract(vLane.y / .6) - .5) * .6) * step(across, gauge + .5);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .4, .37), tie * .75 * near);
      }
      float rail = 1. - smoothstep(.036, .036 + w, abs(across - gauge));
      diffuseColor.rgb = mix(diffuseColor.rgb, vLane.z > 0. ? vec3(.3, .25, .22) : vec3(.22, .23, .24), rail * .9);${only ? '\n      if (rail < .35 || vFar > 260.) discard;' : ''}`)
}
bed.onBeforeCompile = laid(false)
steel.onBeforeCompile = laid(true)
bed.customProgramCacheKey = () => 'bed'
steel.customProgramCacheKey = () => 'steel'
/** Everything fixed: ballast, rails, platforms, overhead line, station entrances and tunnel mouths. */
export class TracksView {
  readonly group = new T.Group()
  constructor(map: RailMap, holes: Portal[], heading: (x: number, z: number) => number, clear: (x: number, z: number) => boolean) {
    this.group.name = 'rail'
    const open = map.tracks.filter((t) => t.level >= 0), cells = new Map<string, { position: number[]; color: number[]; lane: number[]; wire: number[]; posts: [number, number, number][] }>()
    const cell = (x: number, z: number) => { const k = Math.floor(x / CELL) + ',' + Math.floor(z / CELL); let c = cells.get(k); if (!c) cells.set(k, (c = { position: [], color: [], lane: [], wire: [], posts: [] })); return c }
    const near = new Map<string, XY[]>()
    for (const t of open) t.line.forEach((p, i) => { if (!i) return; const q = t.line[i - 1], n = Math.ceil(dist(p, q) / 4); for (let k = 0; k <= n; k++) { const v: XY = [q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n], key = Math.floor(v[0] / 8) + ',' + Math.floor(v[1] / 8); const l = near.get(key); if (l) l.push(v); else near.set(key, [v]) } })
    const free = (x: number, z: number) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of near.get(Math.floor(x / 8 + i) + ',' + Math.floor(z / 8 + j)) ?? []) if (Math.hypot(p[0] - x, p[1] - z) < 1.9) return false; return clear(x, z) }
    const tint = new T.Color()
    for (const t of open) {
      const half = t.kind === 'rail' ? 1.75 : t.kind === 'metro' ? 1.6 : 1.3, gauge = (t.wide ? 0.834 : t.kind === 'rail' ? 0.7175 : 0.5) * (t.kind === 'tram' ? -1 : 1)
      tint.setHex(t.kind === 'tram' ? 0x9d9a92 : 0x8a8277)
      const side = t.line.map((_, i): XY => { const a = t.line[Math.max(0, i - 1)], b = t.line[Math.min(t.line.length - 1, i + 1)], l = dist(a, b) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] })
      let run = 0, due = 22
      for (let i = 1; i < t.line.length; i++) {
        const a = t.line[i - 1], b = t.line[i], l = dist(a, b), c = cell((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), p = side[i - 1], q = side[i]
        for (const [o, s, k, along] of [[a, p, -1, 0], [a, p, 1, 0], [b, q, 1, l], [a, p, -1, 0], [b, q, 1, l], [b, q, -1, l]] as [XY, XY, number, number][]) {
          c.position.push(o[0] + s[0] * half * k, -0.045, o[1] + s[1] * half * k)
          c.color.push(tint.r, tint.g, tint.b)
          c.lane.push(half * k, run + along, gauge)
        }
        if (t.kind !== 'metro' || l) c.wire.push(a[0], 5.3, a[1], b[0], 5.3, b[1])
        for (; due < run + l; due += 46) {
          const k = (due - run) / l, x = a[0] + (b[0] - a[0]) * k, z = a[1] + (b[1] - a[1]) * k
          for (const e of [1, -1]) { const u = x + q[0] * 2.5 * e, v = z + q[1] * 2.5 * e; if (free(u, v)) { c.posts.push([u, v, Math.atan2(-(z - v), x - u)]); break } }
        }
        run += l
      }
    }
    const post = new Relief()
    post.add(0x7d8688, box(-0.11, 0.11, 0, 6.3, -0.11, 0.11), box(0, 2.6, 5.75, 5.83, -0.04, 0.04), box(2.44, 2.5, 5.3, 5.8, -0.03, 0.03))
    const pole = post.geometry(), wire = new T.LineBasicMaterial({ color: 0x33383a })
    for (const c of cells.values()) {
      const g = new T.BufferGeometry()
      g.setAttribute('position', new T.Float32BufferAttribute(c.position, 3))
      g.setAttribute('normal', new T.Float32BufferAttribute(c.position.map((_, i) => Number(i % 3 === 1)), 3))
      g.setAttribute('color', new T.Float32BufferAttribute(c.color, 3))
      g.setAttribute('lane', new T.Float32BufferAttribute(c.lane, 3))
      // Seen from above whichever way the track was drawn.
      const m = new T.Mesh(g, bed)
      m.receiveShadow = true
      m.renderOrder = 1.4
      const rails = new T.Mesh(g, steel)
      rails.renderOrder = 6
      const lines = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(c.wire, 3))
      const line = new T.LineSegments(lines, wire), posts = new T.InstancedMesh(pole, coat, c.posts.length)
      c.posts.forEach(([x, z, yaw], i) => posts.setMatrixAt(i, new T.Matrix4().makeRotationY(yaw).setPosition(x, 0, z)))
      this.group.add(m, rails, line)
      if (c.posts.length) this.group.add(posts)
    }
    bed.side = steel.side = T.DoubleSide
    this.stations(map)
    this.entrances(map.entrances, heading)
    this.mouths(holes)
  }
  private mesh(r: Relief, name: string, cast = true) {
    const m = new T.Mesh(r.geometry(), coat)
    m.castShadow = cast; m.receiveShadow = true
    m.name = name
    this.group.add(m)
  }
  private stations(map: RailMap) {
    const cells = new Map<string, Relief>(), beside = onRails(map, 3)
    for (const { ring, kind, track, ave } of platforms(map)) {
      const k = Math.floor(ring[0][0] / 900) + ',' + Math.floor(ring[0][1] / 900), r = cells.get(k) ?? new Relief()
      cells.set(k, r)
      const top = triangles(ring), n = ring.length, hex = kind === 'tram' ? 0xc2bdb1 : 0xaaa69d
      for (let i = 0; i < top.length; i += 3) r.face(top.slice(i, i + 3).map(([x, z]): P3 => [x, PLATFORM, z]), hex)
      let long: [XY, XY] = [ring[0], ring[1]]
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % n]
        if (dist(a, b) > dist(...long)) long = [a, b]
        // Rings turn so that outwards is to the right of each edge.
        r.face([[b[0], 0, b[1]], [a[0], 0, a[1]], [a[0], PLATFORM, a[1]], [b[0], PLATFORM, b[1]]], 0x77736c)
        if (dist(a, b) > 8 && beside((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) { const l = dist(a, b), u = (b[1] - a[1]) / l, v = -(b[0] - a[0]) / l; r.face([[b[0] - u * 0.35, PLATFORM + 0.012, b[1] - v * 0.35], [a[0] - u * 0.35, PLATFORM + 0.012, a[1] - v * 0.35], [a[0] - u * 0.75, PLATFORM + 0.012, a[1] - v * 0.75], [b[0] - u * 0.75, PLATFORM + 0.012, b[1] - v * 0.75]].reverse() as P3[], 0xe0b63a); r.face([[b[0] - u * 0.35, PLATFORM + 0.012, b[1] - v * 0.35], [a[0] - u * 0.35, PLATFORM + 0.012, a[1] - v * 0.35], [a[0] - u * 0.75, PLATFORM + 0.012, a[1] - v * 0.75], [b[0] - u * 0.75, PLATFORM + 0.012, b[1] - v * 0.75]] as P3[], 0xe0b63a) }
      })
      const l = dist(...long), u: XY = [(long[1][0] - long[0][0]) / l, (long[1][1] - long[0][1]) / l], area = Math.abs(ring.reduce((s, [x, z], i) => { const [p, q] = ring[(i + 1) % n]; return s + x * q - z * p }, 0)) / 2, wide = area / l
      const mid: XY = [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n], at = (a: number, b: number): XZ => [mid[0] + u[0] * a - u[1] * b, mid[1] + u[1] * a + u[0] * b]
      const slabbed = (a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, color: number) => r.add(color, extrude([at(a0, b0), at(a1, b0), at(a1, b1), at(a0, b1)], y0, y1))
      if (kind === 'tram') {
        // Shelter at the back of the platform, away from the rails.
        const e = (track[0] - mid[0]) * -u[1] + (track[1] - mid[1]) * u[0] > 0 ? -1 : 1, w = Math.max(0.5, Math.min(wide, 4) / 2 - 0.5)
        slabbed(-3.4, 3.4, w * e - 0.9, w * e + 0.35, 2.9, 3.02, 0x5c6a70)
        for (const a of [-3.2, 3.2]) slabbed(a - 0.06, a + 0.06, w * e - 0.06, w * e + 0.06, PLATFORM, 2.9, 0x5c6a70)
        slabbed(-2, 2, w * e - 0.35, w * e + 0.05, PLATFORM + 0.4, PLATFORM + 0.48, 0x9a5a3a)
      } else if (l > 90 && wide > 3.5) {
        const half = Math.min(l * 0.42, ave ? 150 : 90), w = Math.min(wide * 0.46, 4.2)
        if (Math.hypot(mid[0] + 2198, mid[1] - 570) < 105) continue
        slabbed(-half, half, -w, w, 4.9, 5.15, ave ? 0xd9dcdb : 0x8f9694); slabbed(-half, half, -w - 0.05, w + 0.05, 4.8, 4.95, ave ? 0x7a3868 : 0xb03a34)
        for (let a = -half + 4; a < half; a += 12) slabbed(a - 0.15, a + 0.15, -0.15, 0.15, PLATFORM, 4.9, 0x8f9694)
        for (let a = -half + 10; a < half; a += 24) slabbed(a - 1, a + 1, -0.25, 0.25, PLATFORM + 0.4, PLATFORM + 0.5, 0x5a6266)
      }
    }
    for (const r of cells.values()) if (r.position.length) this.mesh(r, 'platforms')
  }
  private entrances(list: XY[], heading: (x: number, z: number) => number) {
    const r = new Relief(), grey = 0x596267, red = 0xd2202f
    // Stairwell with glazed parapets, and the totem with the red disc of the network.
    r.add(0x15181a, box(-2.3, 2.3, 0.01, 0.05, -1.15, 1.15)); r.add(0x8f8c85, ...[0, 1, 2, 3, 4].map((i) => box(1.5 - i * 0.6, 2.1 - i * 0.6, 0.05, 0.14 - i * 0.018, -1.05, 1.05)))
    r.add(0x8c9a9e, box(-2.35, 2.2, 0, 1.05, -1.25, -1.17), box(-2.35, 2.2, 0, 1.05, 1.17, 1.25), box(-2.43, -2.35, 0, 1.05, -1.25, 1.25)); r.add(grey, box(-2.45, 2.25, 1.05, 1.12, -1.28, -1.14), box(-2.45, 2.25, 1.05, 1.12, 1.14, 1.28), box(-2.46, -2.32, 1.05, 1.12, -1.28, 1.28))
    r.add(grey, box(2.42, 2.54, 0, 3.4, -1.3, -1.18))
    const disc = (radius: number, x0: number, x1: number, color: number) => r.add(color, slab(Array.from({ length: 16 }, (_, i): P3 => { const a = (i * Math.PI) / 8; return [x0, 3.3 + radius * Math.sin(a), -1.24 + radius * Math.cos(a)] }), [x1 - x0, 0, 0]))
    disc(0.55, 2.38, 2.58, red)
    for (const x of [2.35, 2.59]) r.add(0xffffff, ...[-0.26, 0, 0.26].map((z) => box(x, x + 0.02, 3.08, 3.45, -1.24 + z - 0.055, -1.24 + z + 0.055)), box(x, x + 0.02, 3.43, 3.54, -1.55, -0.93))
    const mesh = new T.InstancedMesh(r.geometry(), coat, list.length)
    list.forEach(([x, z], i) => mesh.setMatrixAt(i, new T.Matrix4().makeRotationY(heading(x, z)).setPosition(x, -0.05, z)))
    mesh.castShadow = mesh.receiveShadow = true
    mesh.name = 'entrances'
    this.group.add(mesh)
  }
  private mouths(list: Portal[]) {
    const r = new Relief()
    for (const { x, z, dx, dz } of list) {
      const at = (d: number, o: number, y: number): P3 => [x + dx * d - dz * o, y, z + dz * d + dx * o], w = 2.35, h = 5.5
      const wedge = (o0: number, o1: number, color: number, y0 = 0) => r.add(color, slab([at(0, o0, y0), at(0, o0, h), at(MOUTH, o0, Math.max(0.05, y0 - 5)), at(MOUTH, o0, 0)], [-dz * (o1 - o0), 0, dx * (o1 - o0)]))
      wedge(-w, -w + 0.4, 0xb6b0a4); wedge(w - 0.4, w, 0xb6b0a4)
      r.add(0xa49e92, slab([at(0, -w - 0.1, h - 0.5), at(0, w + 0.1, h - 0.5), at(MOUTH, w + 0.1, 0), at(MOUTH, -w - 0.1, 0)], [0, 0.5, 0]))
      r.add(0x101214, slab([at(9, -w + 0.4, 0), at(9, w - 0.4, 0), at(9, w - 0.4, 3.9), at(9, -w + 0.4, 3.9)], [dx * 0.1, 0, dz * 0.1]))
    }
    if (list.length) this.mesh(r, 'portals')
  }
}

/** Skin of a coach carried along x, with a tapered end when it has a cab. The front looks towards -x. */
function coach(system: System, cab: boolean) {
  const { car, width, height } = STOCK[system], r = new Relief(), l = car / 2, w = width / 2, low = system === 'tram' ? 0.28 : 0.55
  const look = {
    cercanias: { body: 0xf2f3f1, band: 0xd0202e, second: 0x7a2a6b, door: 0xe6e7e5, roof: 0xb9bdbf, nose: 2.6, face: 0xd0202e },
    ave: { body: 0xf4f5f4, band: 0x7a2a6b, second: 0xb9bcc0, door: 0xe9eaea, roof: 0xdfe2e3, nose: 9, face: 0xf4f5f4 },
    metro: { body: 0xe9ebea, band: 0x9da3a5, second: 0xc9ced0, door: 0xd22330, roof: 0x9aa0a3, nose: 1.1, face: 0xd22330 },
    tram: { body: 0xf1f2f0, band: 0xd22330, second: 0x9da3a5, door: 0x4b5559, roof: 0xb4b9bb, nose: 1.5, face: 0xd22330 },
  }[system]
  const ring = (x: number, k: number, top: number, drop = 0): P3[] => ([[-w * k, low + 0.1 + drop], [-w * k, top * 0.62], [-w * 0.93 * k, top * 0.88], [-w * 0.6 * k, top], [w * 0.6 * k, top], [w * 0.93 * k, top * 0.88], [w * k, top * 0.62], [w * k, low + 0.1 + drop]] as [number, number][]).map(([z, y]) => [x, y, z])
  const skin = (a: P3[], b: P3[], hex: (i: number) => number) => a.forEach((_, i) => { const j = (i + 1) % a.length; r.face([a[i], b[i], b[j], a[j]].reverse(), hex(i)); r.face([a[i], b[i], b[j], a[j]], hex(i)) })
  const gap = system === 'tram' ? 0.12 : 0.25, back = l - gap, front = cab ? -l + look.nose : -l + gap, shell = (i: number) => (i > 1 && i < 5 ? look.roof : i === 7 ? 0x35393b : look.body)
  skin(ring(front, 1, height), ring(back, 1, height), shell)
  r.face(ring(back, 1, height), 0x35393b); r.face(ring(back, 1, height).reverse(), 0x35393b)
  if (!cab) { r.face(ring(front, 1, height), 0x35393b); r.face(ring(front, 1, height).reverse(), 0x35393b) }
  else {
    const n = system === 'ave' ? 5 : 3, at = (i: number) => { const t = i / n, e = Math.sqrt(1 - (1 - (1 - t)) ** 2); return ring(front + (-l - front) * t, 0.72 + 0.28 * e, height * ((system === 'ave' ? 0.42 : 0.74) + (system === 'ave' ? 0.58 : 0.26) * e)) }
    for (let i = 0; i < n; i++) skin(at(i + 1), at(i), (k) => (k === 7 ? 0x35393b : k > 1 && k < 5 ? (i < n - 1 && system !== 'ave' ? 0x1d2529 : i === 1 || i === 2 ? 0x1d2529 : look.face) : look.face))
    const tip = at(n), y0 = tip[0][1], y1 = tip[1][1]
    r.face(tip, look.face); r.face([...tip].reverse(), look.face)
    // Windscreen and lights on the end wall.
    if (system !== 'ave') r.add(0x1b2327, box(-l - 0.03, -l + 0.05, y0 + (y1 - y0) * 0.62, height * 0.72, -w * 0.62, w * 0.62))
    for (const e of [-1, 1]) r.add(0xfff3cf, box(-l - 0.05, -l + 0.05, y0 + 0.28, y0 + 0.44, e * w * 0.5 - 0.14, e * w * 0.5 + 0.14))
  }
  // Windows, stripes and doors on both sides, a centimetre or two proud of the skin.
  const doors = system === 'ave' ? [back - 1.4] : system === 'cercanias' ? [-l * 0.42, l * 0.42] : system === 'metro' ? [-l * 0.55, 0, l * 0.55].filter((x) => x > front + 0.9) : [0]
  for (const e of [-1, 1]) {
    const panel = (x0: number, x1: number, y0: number, y1: number, hex: number, out = 0.015) => r.add(hex, box(x0, x1, y0, y1, e > 0 ? w - 0.05 : -w - out, e > 0 ? w + out : -w + 0.05))
    panel(front, back, height * 0.4, height * 0.61, 0x1f282d)
    panel(front, back, low + 0.12, low + 0.32, look.band); panel(front, back, low + 0.34, low + 0.44, look.second)
    for (let x = front + 1.6; x < back - 0.4; x += system === 'ave' ? 1.9 : 1.7) panel(x - 0.09, x + 0.09, height * 0.4, height * 0.61, look.body, 0.022)
    for (const x of doors) { panel(x - 0.68, x + 0.68, low + 0.12, height * 0.63, look.door, 0.03); for (const k of [-0.32, 0.32]) panel(x + k - 0.22, x + k + 0.22, height * 0.38, height * 0.58, 0x1f282d, 0.04) }
  }
  // Bogies and equipment on the roof.
  for (const x of [-l * 0.68, l * 0.68]) r.add(0x26292b, box(x - 1.1, x + 1.1, 0.12, low + 0.12, -0.95, 0.95), ...[-0.72, 0.72].flatMap((k) => [-1, 1].map(() => extrude(regular(0, 0, 0.36, 10), 0, 0.1)).map((s, i) => ({ vertices: s.vertices.map((_, q) => q % 3 === 0 ? x + k + s.vertices[q] : q % 3 === 1 ? 0.4 + s.vertices[q + 1] : (i ? 1 : -1) * 0.86 - s.vertices[q - 1]), indices: s.indices }))))
  if (system !== 'ave') r.add(look.roof, box(-l * 0.3, l * 0.3, height - 0.05, height + 0.28, -w * 0.45, w * 0.45))
  if (cab) r.add(0x3b4144, box(l * 0.3 - 0.8, l * 0.3 + 0.8, height + 0.1, height + 0.2, -0.6, 0.6), slab([[l * 0.3 - 0.7, height + 0.2, -0.04], [l * 0.3 - 0.6, height + 0.2, -0.04], [l * 0.3 + 0.8, 5.25, -0.04], [l * 0.3 + 0.7, 5.25, -0.04]], [0, 0, 0.08]), box(l * 0.3 + 0.62, l * 0.3 + 0.88, 5.22, 5.3, -0.8, 0.8))
  return r.geometry()
}
const FARTHEST = 1500
/** All the trains in two draws per kind, plus the barriers of the level crossings nearby. */
export class TrainsView {
  readonly group = new T.Group()
  private kinds = {} as Record<System, { ends: T.InstancedMesh; middles: T.InstancedMesh }>
  private arms: T.InstancedMesh
  private posts: T.InstancedMesh
  private gates: Gate[] = []
  private angles = new Map<Gate, number>()
  private at = { x: Infinity, z: Infinity }
  private m = new T.Matrix4()
  private q = new T.Quaternion()
  private e = new T.Euler(0, 0, 0, 'YZX')
  constructor() {
    this.group.name = 'trains'
    const many = (g: T.BufferGeometry, n: number) => { const m = new T.InstancedMesh(g, coat, n); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.layers.enable(BELOW); this.group.add(m); return m }
    for (const s of Object.keys(STOCK) as System[]) this.kinds[s] = { ends: many(coach(s, true), 160), middles: many(coach(s, false), 260) }
    const arm = new Relief(), post = new Relief()
    for (let i = 0; i < 6; i++) arm.add(i % 2 ? 0xffffff : 0xd32a2a, box(-0.05, 0.05, -0.06, 0.06, 0.1 + i * 0.62, 0.1 + (i + 1) * 0.62))
    post.add(0x3a4043, box(-0.2, 0.2, 0, 1.15, -0.2, 0.2), box(-0.06, 0.06, 1.15, 2.9, -0.06, 0.06), box(-0.12, 0.12, 2.3, 2.95, -0.32, 0.32)); post.add(0xffffff, box(-0.16, -0.12, 2.42, 2.83, -0.24, 0.24))
    this.arms = many(arm.geometry(), 90)
    this.posts = many(post.geometry(), 90)
  }
  /** Trains behind the buildings, looked at again a few times a second. */
  private unseen = new Map<object, { hidden: boolean; due: number }>()
  sync(rail: Railway, x: number, z: number, dt: number, sees?: (p: { x: number; y: number; z: number }) => boolean) {
    for (const k of Object.values(this.kinds)) k.ends.count = k.middles.count = 0
    for (const t of rail.trains) {
      const { ends, middles } = this.kinds[t.route.system], n = t.coaches.length, mid = t.coaches[n >> 1]
      if (sees && Math.hypot(mid.x - x, mid.z - z) < FARTHEST + 100) {
        let u = this.unseen.get(t)
        if (!u) this.unseen.set(t, (u = { hidden: false, due: 0 }))
        if ((u.due -= dt) <= 0) {
          u.due = 0.35
          u.hidden = Math.min(...t.coaches.map((c) => Math.hypot(c.x - x, c.z - z))) > 130 && ![t.coaches[0], mid, t.coaches[n - 1]].some((c) => sees({ x: c.x, y: c.y + 3.6, z: c.z }))
        }
        if (u.hidden) continue
      }
      t.coaches.forEach((c, i) => {
        if (Math.hypot(c.x - x, c.z - z) > FARTHEST) return
        const last = i === n - 1, mesh = i === 0 || last ? ends : middles
        if (mesh.count >= mesh.instanceMatrix.count) return
        this.e.set(0, c.heading + (last ? Math.PI : 0), last ? c.slope : -c.slope)
        mesh.setMatrixAt(mesh.count++, this.m.compose(new T.Vector3(c.x, c.y, c.z), this.q.setFromEuler(this.e), one))
      })
    }
    for (const k of Object.values(this.kinds)) for (const m of [k.ends, k.middles]) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true }
    this.barriers(rail, dt)
  }
  /** Which crossings are close enough to be drawn; called when the player has moved some way. */
  near(rail: Railway, lanes: Parameters<Railway['gatesOn']>[0], x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 60) return
    this.at = { x, z }
    this.gates = rail.gatesOn(lanes).filter((g) => Math.hypot(g.x - x, g.z - z) < 420).slice(0, 90)
  }
  private barriers(rail: Railway, dt: number) {
    this.arms.count = 0
    this.posts.count = this.gates.length
    const red = new T.Color(0xff5a48), green = new T.Color(0x9fe8a4)
    this.gates.forEach((g, i) => {
      const shut = rail.closed(g), a = Math.max(0, Math.min(1, (this.angles.get(g) ?? 0) + (shut ? dt : -dt) / 1.6)), yaw = Math.atan2(-g.dz, g.dx)
      this.angles.set(g, a)
      // On the right of the lane, just before the rails; the arm swings down across it.
      const px = g.x - g.dx * 3 - g.dz * 2, pz = g.z - g.dz * 3 + g.dx * 2
      this.posts.setMatrixAt(i, this.m.makeRotationY(yaw).setPosition(px, 0, pz))
      this.posts.setColorAt(i, shut ? red : green)
      if (g.tram) return
      this.e.set(0, yaw + Math.PI, 0)
      this.q.setFromEuler(this.e).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -(1 - a) * 1.45))
      this.arms.setMatrixAt(this.arms.count++, this.m.compose(new T.Vector3(px, 1, pz), this.q, one))
    })
    this.posts.visible = this.gates.length > 0
    this.posts.instanceMatrix.needsUpdate = this.arms.instanceMatrix.needsUpdate = true
    if (this.posts.instanceColor) this.posts.instanceColor.needsUpdate = true
  }
}
const one = new T.Vector3(1, 1, 1)
