import * as T from 'three'
import { dist, type XY } from '../geo/projection.ts'
import { RAIL, SLAB } from '../geo/river.ts'
import { WALL, type Bore, type Underpasses } from '../geo/underpass.ts'
import { air, shine } from './air.ts'
import { grain } from './grain.ts'

type P = [number, number, number]
/** What each face is made of; the shader gives each its own colour, grain and roughness. */
const CONCRETE = 0, ROAD = 1, PANEL = 2
/** The street surface lies this far below the level on which machines stand. */
const SKIN = 0.05
/** Metres of road in each piece, between lamps and between reflectors, and those that daylight gets in by a mouth. */
const SECTOR = 48, LAMPS = 8, STUDS = 12, REACH = 26
/** Distances at which the small things and the whole road stop being drawn. */
const FINE = 190, FAR = 620

/** 1 draws the grain and the stains; 0 leaves them out for the slowest computers. */
const rich = { value: 1 }
/**
 * Concrete, tiles and asphalt in a single material. The lamps are not lights of the
 * scene: their glow is worked out here from the place along the road, so it costs the
 * same with two of them as with fifty.
 */
const material = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0 })
material.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, { grain, rich, airDay: air.airDay })
  s.vertexShader = s.vertexShader
    // Metres along, metres across, height over the road and how far inside it is.
    .replace('#include <common>', '#include <common>\nattribute vec4 bore; attribute float made; varying vec4 vBore; varying float vMade, vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvBore = bore; vMade = made; vFar = -mvPosition.z;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vBore; varying float vMade, vFar; uniform sampler2D grain; uniform float rich, airDay; float worn = .5, shine = 0.;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      bool isRoad = vMade > .5 && vMade < 1.5, isPanel = vMade > 1.5;
      vec2 face = isRoad ? vBore.xy : vec2(vBore.x, vBore.z + abs(vBore.y) * .5);
      float close = 1. - smoothstep(50., 140., vFar);
      if (rich > .5) {
        worn = texture2D(grain, face * .045).r * .6 + texture2D(grain, face * .31).g * .4;
        diffuseColor.rgb *= .8 + worn * .4;
      }
      if (isRoad) {
        // Edge lines, and a broken line between the two lanes.
        float aa = fwidth(vBore.y) + .008, side = abs(vBore.y);
        float line = 1. - smoothstep(.05, .05 + aa, abs(side - 2.9));
        line = max(line, (1. - smoothstep(.05, .05 + aa, side)) * step(fract(vBore.x / 7.5), .4));
        shine = line * (.75 + .25 * worn);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .77, .72), shine);
        // Tyres polish the asphalt.
        diffuseColor.rgb *= 1. - .1 * (1. - smoothstep(.2, .55, abs(abs(side - 1.65) - .8)));
      } else {
        float joint = 1. - smoothstep(0., .02 + fwidth(face.x), abs(fract(face.x / 4. + .5) - .5) * 4.);
        if (isPanel) joint = max(joint, 1. - smoothstep(0., .015 + fwidth(vBore.z), abs(fract(vBore.z / .8) - .5) * .8));
        diffuseColor.rgb *= 1. - joint * .28 * close;
        // Water runs down from the joints, and dirt gathers at the foot.
        if (rich > .5 && !isPanel) diffuseColor.rgb *= 1. - .22 * smoothstep(.5, .8, texture2D(grain, vec2(face.x * .35, face.y * .02)).r);
        diffuseColor.rgb *= 1. - .3 * (1. - smoothstep(0., .9, vBore.z));
      }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = isRoad ? mix(.93, .74, worn) - shine * .25 : isPanel ? .34 + worn * .2 : .72 + worn * .26;`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      float deep = vBore.w;
      reflectedLight.directDiffuse *= 1. - deep; reflectedLight.directSpecular *= 1. - deep;
      reflectedLight.indirectDiffuse *= mix(1., .1, deep); reflectedLight.indirectSpecular *= mix(1., .16, deep);
      // Each row of lamps: bright close to them on the walls, even on the road.
      float gap = abs(fract(vBore.x / ${LAMPS.toFixed(1)}) - .5) * ${LAMPS.toFixed(1)}, height = clamp(vBore.z / 4.6, 0., 1.);
      gap = ${(LAMPS / 2).toFixed(1)} - gap;
      float pool = exp(-gap * gap * mix(.05, .32, height * height)) * mix(.75, 1.25, height);
      if (isRoad) pool = .62 + .2 * exp(-gap * gap * .1);
      // By day the lamps next to the mouths help the eye to get used to the dark.
      float power = mix(.62, mix(1.35, .8, smoothstep(.55, 1., deep)), airDay);
      reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .93, .8) * pool * power * smoothstep(.0, .5, deep);`)
}

/** Faces of one piece of road, with the place of each corner along it. */
class Shell {
  position: number[] = []
  normal: number[] = []
  color: number[] = []
  bore: number[] = []
  made: number[] = []
  private tint = new T.Color()
  private u = new T.Vector3()
  private v = new T.Vector3()
  /** Corners in order; the face is seen from the side that `out` points to. */
  quad(p: P[], place: P[], out: P, hex: number, made: number, deep: number[]) {
    const n = this.u.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]).cross(this.v.set(p[3][0] - p[0][0], p[3][1] - p[0][1], p[3][2] - p[0][2]))
    if (n.lengthSq() < 1e-8) return
    const turned = n.x * out[0] + n.y * out[1] + n.z * out[2] < 0
    n.normalize().multiplyScalar(turned ? -1 : 1)
    this.tint.setHex(hex)
    for (const i of turned ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) {
      this.position.push(...p[i]); this.normal.push(n.x, n.y, n.z); this.color.push(this.tint.r, this.tint.g, this.tint.b)
      this.bore.push(...place[i], deep[i]); this.made.push(made)
    }
  }
  mesh() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.position, 3))
    g.setAttribute('normal', new T.BufferAttribute(Int8Array.from(this.normal, (v) => Math.round(v * 127)), 3, true))
    g.setAttribute('color', new T.BufferAttribute(Uint8Array.from(this.color, (v) => Math.round(v * 255)), 3, true))
    g.setAttribute('bore', new T.Float32BufferAttribute(this.bore, 4))
    g.setAttribute('made', new T.Uint8BufferAttribute(this.made, 1))
    const m = new T.Mesh(g, material)
    m.castShadow = m.receiveShadow = true
    return m
  }
}
/** How far from daylight a point of the road is, from 0 to 1. */
export function depthOf(b: Bore, s: number) {
  const [c, d] = b.map.covered, into = Math.min(s - c, d - s)
  return into <= 0 ? 0 : 0.45 + 0.55 * Math.min(1, into / REACH)
}

/** Every road below the streets: ramps between walls, roofed stretch, lamps, reflectors and signs. */
export class UnderpassView {
  readonly group = new T.Group()
  readonly tubes = new Map<Bore, T.InstancedMesh[]>()
  private pieces: { things: T.Object3D; at: XY; far: number }[] = []
  private passes: Underpasses
  private inside = 0
  constructor(passes: Underpasses) {
    this.passes = passes
    this.group.name = 'underpasses'
    for (const b of passes.bores) this.build(b)
    this.group.traverse((o) => { o.updateMatrix(); o.matrixAutoUpdate = false })
  }
  private build(b: Bore) {
    // It starts a little under the street, so that no gap is left between them.
    const from = b.dug[0] - 0.5, to = b.dug[1] + 0.5, [c, d] = b.map.covered, W = b.half, y = (s: number) => b.profile.y(s)
    /** Across the road, averaged at both sides so that the pieces join in the bends. */
    const at = (s: number, w: number): XY => {
      const p = b.axis.at(s), q = b.axis.at(Math.max(0, s - 1.5)), r = b.axis.at(s + 1.5), dx = q.dx + r.dx, dz = q.dz + r.dz, l = Math.hypot(dx, dz) || 1
      return [p.x - (dz / l) * w, p.z + (dx / l) * w]
    }
    const point = (s: number, w: number, h: number): P => { const [x, z] = at(s, w); return [x, h, z] }
    const cuts = [...new Set([from, to, c, d, ...b.walled, ...b.axis.points.map((p) => b.axis.near(...p).s), ...Array.from({ length: Math.floor((to - from) / 4) }, (_, i) => from + (i + 1) * 4)])].filter((s) => s >= from && s <= to).sort((p, q) => p - q).filter((s, i, all) => !i || s - all[i - 1] > 0.05 || s === c || s === d)
    let shell = new Shell(), start = from
    const flush = (end: number) => {
      if (shell.position.length) { const m = shell.mesh(); m.name = 'underpass'; this.group.add(m); this.pieces.push({ things: m, at: at((start + end) / 2, 0), far: FAR }) }
      shell = new Shell(); start = end
    }
    for (let i = 1; i < cuts.length; i++) {
      const p = cuts[i - 1], q = cuts[i], mid = (p + q) / 2, roofed = b.roofed(mid), yp = y(p) - SKIN, yq = y(q) - SKIN
      const deep = roofed ? [depthOf(b, p + 1e-3) || depthOf(b, mid), depthOf(b, q - 1e-3) || depthOf(b, mid)] : [0, 0], D = [deep[0], deep[1], deep[1], deep[0]]
      const right = b.axis.at(mid)
      shell.quad([point(p, -W, yp), point(q, -W, yq), point(q, W, yq), point(p, W, yp)], [[p, -W, 0], [q, -W, 0], [q, W, 0], [p, W, 0]], [0, 1, 0], 0x54575a, ROAD, D)
      for (const e of [-1, 1]) {
        const inward: P = [right.dz * e, 0, -right.dx * e], outward: P = [-inward[0], 0, -inward[2]]
        // Upright face between two heights over the road, or up to a fixed level.
        const wall = (w: number, lo: [number, number], hi: [number, number], hex: number, made: number, out = inward) =>
          shell.quad([point(p, w * e, lo[0]), point(q, w * e, lo[1]), point(q, w * e, hi[1]), point(p, w * e, hi[0])], [[p, w * e, lo[0] - yp], [q, w * e, lo[1] - yq], [q, w * e, hi[1] - yq], [p, w * e, hi[0] - yp]], out, hex, made, D)
        const top = (w0: number, w1: number, h: [number, number], hex: number) =>
          shell.quad([point(p, w0 * e, h[0]), point(q, w0 * e, h[1]), point(q, w1 * e, h[1]), point(p, w1 * e, h[0])], [[p, w0, h[0] - yp], [q, w0, h[1] - yq], [q, w1, h[1] - yq], [p, w1, h[0] - yp]], [0, 1, 0], hex, CONCRETE, D)
        const over = (h: number): [number, number] => [yp + h, yq + h]
        wall(W - 0.18, over(0), over(0.2), 0xb9b5a9, CONCRETE); top(W - 0.18, W, over(0.2), 0xc4c0b4)
        if (roofed) {
          const high = -SLAB
          wall(W, over(0.2), over(1), 0x8f8c84, CONCRETE); wall(W, over(1), over(3), 0xe4e3da, PANEL); wall(W, over(3), over(3.15), 0x2f6f9f, PANEL); wall(W, over(3.15), [high, high], 0xa9a69c, CONCRETE)
        } else if (mid > b.walled[0] && mid < b.walled[1]) {
          wall(W, over(0.2), [RAIL, RAIL], 0xb8b3a6, CONCRETE)
          top(W, W + WALL, [RAIL, RAIL], 0xcfc9ba)
          wall(W + WALL, [-0.1, -0.1], [RAIL, RAIL], 0xb8b3a6, CONCRETE, outward)
        } else top(W, W + 0.12, [-SKIN, -SKIN], 0xb4b0a5)
      }
      if (roofed) shell.quad([point(p, -W, -SLAB), point(q, -W, -SLAB), point(q, W, -SLAB), point(p, W, -SLAB)], [[p, -W, 4.6], [q, -W, 4.6], [q, W, 4.6], [p, W, 4.6]], [0, -1, 0], 0x77756e, CONCRETE, D)
      if (q - start >= SECTOR || q === c || q === d || q === to) flush(q)
    }
    // Beam over each mouth, with its parapet for those who walk above.
    for (const [s, way] of [[c, -1], [d, 1]] as const) {
      const g = b.axis.at(s), out: P = [g.dx * way, 0, g.dz * way], back: P = [-out[0], 0, -out[2]], ends = [-W - WALL, W + WALL], face = (off: number, lo: number, hi: number, n: P, hex: number) => shell.quad(
        [point(s + off, ends[0], lo), point(s + off, ends[1], lo), point(s + off, ends[1], hi), point(s + off, ends[0], hi)], [[0, ends[0], 3], [0, ends[1], 3], [0, ends[1], 4], [0, ends[0], 4]], n, hex, CONCRETE, [0, 0, 0, 0])
      face(way * 0.02, -SLAB, RAIL, out, 0xc9c3b4); face(-way * WALL, -0.1, RAIL, back, 0xb8b3a6)
      shell.quad([point(s, ends[0], RAIL), point(s, ends[1], RAIL), point(s - way * WALL, ends[1], RAIL), point(s - way * WALL, ends[0], RAIL)], [[0, 0, 4], [0, 0, 4], [0, 0, 4], [0, 0, 4]], [0, 1, 0], 0xcfc9ba, CONCRETE, [0, 0, 0, 0])
      flush(s)
    }
    this.fittings(b, at, y)
  }
  /** What is only seen from nearby: instances of a few boxes for the whole road. */
  private fittings(b: Bore, at: (s: number, w: number) => XY, y: (s: number) => number) {
    const [c, d] = b.map.covered, W = b.half, pose = new T.Matrix4(), tint = new T.Color()
    const lamps: { s: number; w: number }[] = [], studs: { s: number; w: number; hex: number }[] = []
    for (let s = Math.ceil(c / LAMPS) * LAMPS; s < d; s += LAMPS) if (s - c > 1 && d - s > 1) for (const e of [-1, 1]) lamps.push({ s, w: e * (W - 0.42) })
    // Amber on the left of a one-way road, white on the right.
    for (let s = b.walled[0]; s < b.walled[1]; s += STUDS) studs.push({ s, w: W - 0.21, hex: 0xffffff }, { s, w: 0.21 - W, hex: 0xffa928 })
    const box = (list: { s: number; w: number; hex?: number }[], size: P, height: (s: number) => number, mat: T.Material, from: number, to: number) => {
      const own = list.filter((l) => l.s >= from && l.s < to)
      if (!own.length) return
      const m = new T.InstancedMesh(new T.BoxGeometry(...size), mat, own.length)
      own.forEach(({ s, w, hex }, i) => {
        const p = b.axis.at(s), [x, z] = at(s, w)
        m.setMatrixAt(i, pose.makeRotationY(Math.atan2(-p.dz, p.dx)).setPosition(x, height(s), z))
        if (hex !== undefined) m.setColorAt(i, tint.setHex(hex))
      })
      m.name = 'fittings'
      if (mat === tube) {
        const row = this.tubes.get(b) ?? []
        row.push(m)
        this.tubes.set(b, row)
      }
      m.computeBoundingSphere()
      this.group.add(m)
      this.pieces.push({ things: m, at: at((from + to) / 2, 0), far: FINE })
    }
    for (let s = b.dug[0]; s < b.dug[1]; s += SECTOR * 2) {
      box(lamps, [1.5, 0.09, 0.26], () => -SLAB - 0.06, tube, s, s + SECTOR * 2)
      box(studs, [0.03, 0.09, 0.14], (v) => y(v) + 0.13, stud, s, s + SECTOR * 2)
    }
    // The limit is only written where the map has it.
    if (b.map.limit !== undefined && typeof document !== 'undefined') {
      const p = b.axis.at(c), m = new T.Mesh(new T.CircleGeometry(0.62, 24), new T.MeshStandardMaterial({ map: limit(b.map.limit), roughness: 0.35, emissive: 0xffffff, emissiveMap: limit(b.map.limit), emissiveIntensity: 0.18 })), [x, z] = at(c - 0.08, 0)
      m.position.set(x, 0.02, z)
      m.rotation.y = Math.atan2(-p.dx, -p.dz)
      m.name = 'sign'
      this.group.add(m)
      this.pieces.push({ things: m, at: [x, z], far: FINE })
    }
  }
  /** Pieces within sight of the eye, and grain or not. */
  update(x: number, z: number, fine: boolean) {
    rich.value = Number(fine)
    for (const { things, at, far } of this.pieces) things.visible = dist(at, [x, z]) < (fine || far === FAR ? far : far * 0.55)
  }
  /** How far inside a road the eye is, eased as an eye gets used to it: slowly to the dark, sooner to the light. */
  adapt(eye: { x: number; y: number; z: number }, dt: number) {
    const b = eye.y < -0.6 ? this.passes.under(eye.x, eye.z, eye.y) : undefined, spot = b?.locate(eye.x, eye.z, 5), want = b && spot ? depthOf(b, spot.s) : 0
    this.inside += (want - this.inside) * (dt ? 1 - Math.exp(-dt / (want > this.inside ? 0.8 : 0.45)) : 1)
    if (Math.abs(this.inside - want) < 0.002) this.inside = want
    return this.inside
  }
}
const tube = shine(new T.MeshBasicMaterial({ color: 0xfff0d2, toneMapped: false }))
const stud = new T.MeshStandardMaterial({ roughness: 0.2, metalness: 0.1, emissive: 0x7a6a4a, emissiveIntensity: 0.5 })
/** Round sign with a height: red ring, white field, two arrows. */
function limit(metres: number) {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, text = metres.toLocaleString('es-ES', { maximumFractionDigits: 2 }) + ' m'
  c.width = c.height = 256
  g.fillStyle = '#c4161c'; g.fillRect(0, 0, 256, 256)
  g.fillStyle = '#f6f5f0'; g.beginPath(); g.arc(128, 128, 98, 0, 7); g.fill()
  g.fillStyle = '#15181a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 62px system-ui, sans-serif'; g.fillText(text, 128, 132)
  for (const e of [-1, 1]) { g.beginPath(); g.moveTo(128, 128 + e * 50); g.lineTo(104, 128 + e * 80); g.lineTo(152, 128 + e * 80); g.fill() }
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return map
}
