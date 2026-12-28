import type { Part } from '../physics/structure.ts'
import { facing, type Frame } from './frame.ts'
import { HEAVY, type Site } from './site.ts'
import { box, extrude, mix, Model, sweep, type Look, type P3 } from './solid.ts'

/**
 * Torres de Serrans. Plan from OpenStreetMap and published height of 33 m; the
 * moulding at a third of the height and the machicolation follow the municipal
 * description. The arch and the vaulted rooms towards the city are estimates.
 */
export const SERRANS = { height: 33, width: 56.4, depth: 29.8, gate: 23 } as const
/** Local +x looks at the river, where the crane works from the bridgehead. */
export const serransFrame: Frame = facing([-3086.3, -656.6], [-3082.8, -647.23])
type XZ = [number, number]
const stone = 0xcdb48c, pale = 0xdcc8a2, dark = 0x3c342a
/** Outline of the northern tower half: polygonal towards the river and straight towards the city. */
const tower: XZ[] = [[-0.1, 7.7], [-0.3, 19.3], [-9.4, 28.1], [-22.6, 28], [-22.6, 7.7]]

export function generateSerrans(): Part[] {
  const m = new Model()
  const scale = (ring: XZ[], k: number, c: XZ): XZ[] => ring.map(([x, z]) => [c[0] + (x - c[0]) * k, c[1] + (z - c[1]) * k])
  const tops: number[] = [], shafts: number[][] = []
  for (const s of [-1, 1]) {
    const outline = tower.map(([x, z]): XZ => [x, s * z]), c: XZ = [-13.5, s * 17.6]
    const levels = [0.02, 5.5, 11, 16.5, 22, 26.6]
    let below: number[] = []
    const stack: number[] = []
    for (let i = 0; i + 1 < levels.length; i++) {
      const y0 = levels[i], y1 = levels[i + 1] - 0.04
      const now: number[] = []
      // One wedge for each side of the polygon, so that the tower opens like a shell.
      for (let k = 0; k < 5; k++) {
        const a = outline[k], b = outline[(k + 1) % 5]
        const city = k === 3 && i > 0, shrink = (p: XZ, t: number): XZ => [mix(c[0], p[0], t), mix(c[1], p[1], t)]
        const open = city ? 0.62 : 1
        const ring: XZ[] = [shrink(a, open), shrink(b, open), shrink(b, 0.2), shrink(a, 0.2)]
        const mid: XZ = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1])
        const n: XZ = [((b[1] - a[1]) / l) * (s > 0 ? 1 : -1), (-(b[0] - a[0]) / l) * (s > 0 ? 1 : -1)]
        const lines: Look['lines'] = []
        const edge = (y: number, r: number, out: number) => lines.push({ a: [a[0] + n[0] * out, y, a[1] + n[1] * out], b: [b[0] + n[0] * out, y, b[1] + n[1] * out], r })
        if (!city) {
          if (i === 2) edge(y0 + 0.2, 0.8, 0.1)
          for (let j = 1; j < 5; j++) edge(mix(y0, y1, j / 5), 0.07, 0)
        }
        const skins: Look['skins'] = []
        // Arrow slits towards the river, pointed openings towards the city.
        if (!city && k < 3 && i > 0) {
          const w = 0.35, at = (u: number, o: number): XZ => [mid[0] + ((b[0] - a[0]) / l) * u + n[0] * o, mid[1] + ((b[1] - a[1]) / l) * u + n[1] * o]
          skins.push({ color: dark, solid: extrude([at(-w, -0.2), at(w, -0.2), at(w, 0.05), at(-w, 0.05)], y0 + 1.6, y0 + 3.6) })
        }
        now.push(m.add(i ? 'pier' : 'column', 'concrete', extrude(ring, y0, y1), below.length ? [below[k], below[(k + 1) % 5], below[(k + 4) % 5]] : [], below.length ? 2 : 0,
          { color: city ? 0xa8916c : (k + i) % 2 ? stone : 0xd0b891, lines, lineColor: i === 2 ? pale : 0xb39a72, ...(skins.length ? { skins } : {}) }))
      }
      stack.push(...now)
      below = now
    }
    shafts.push(stack)
    // Projecting parapet on stepped corbels, with its merlons.
    for (let k = 0; k < 5; k++) {
      const wide = scale(outline, 1.085, c), a = wide[k], b = wide[(k + 1) % 5], inner = scale(outline, 0.9, c), p = inner[k], q = inner[(k + 1) % 5]
      const corbels = Array.from({ length: 9 }, (_, j) => {
        const t = (j + 0.5) / 9, low = scale(outline, 1, c)
        return { a: [mix(low[k][0], low[(k + 1) % 5][0], t), 24.9, mix(low[k][1], low[(k + 1) % 5][1], t)] as P3, b: [mix(a[0], b[0], t), 26.7, mix(a[1], b[1], t)] as P3, r: 0.5 }
      })
      const wall = m.add('parapet', 'concrete', extrude([a, b, q, p], 26.65, 30.6), [below[k], below[(k + 1) % 5]], 1, { color: pale, lines: corbels, lineColor: 0xbfa67d })
      tops.push(wall)
      const count = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.9))
      const merlon = (j: number) => {
        const t0 = (j + 0.2) / count, t1 = (j + 0.8) / count, on = (u: XZ, v: XZ, t: number): XZ => [mix(u[0], v[0], t), mix(u[1], v[1], t)]
        const near = scale([a, b], 0.93, c)
        return extrude([on(a, b, t0), on(a, b, t1), on(near[0], near[1], t1), on(near[0], near[1], t0)], 30.6, SERRANS.height)
      }
      m.add('parapet', 'concrete', merlon(0), [wall], 1, { color: pale, skins: Array.from({ length: count - 1 }, (_, j) => ({ color: pale, solid: merlon(j + 1) })) })
    }
    m.add('floor', 'concrete', extrude(scale(outline, 0.89, c), 26.7, 27.3), below, 2, { color: 0xb59f78 })
  }
  // Central body: piers, round arch and the blind tracery above it.
  const [left, right] = shafts
  const jambs = [-1, 1].map((s) => m.add('column', 'concrete', box(-17.2, -1.6, 0.02, 8, s * 3.1, s * 7.55), [], 0, { color: stone,
    lines: Array.from({ length: 5 }, (_, j) => ({ a: [-1.55, 1.3 + j * 1.4, s * 3.1], b: [-1.55, 1.3 + j * 1.4, s * 7.5], r: 0.07 })), lineColor: 0xb39a72 }))
  const arch = Array.from({ length: 5 }, (_, i) => {
    const a0 = 0.07 + (i / 5) * (Math.PI - 0.14), a1 = 0.07 + ((i + 1) / 5) * (Math.PI - 0.14)
    const p = (a: number, r: number): [number, number] => [-Math.cos(a) * r, 8 + Math.sin(a) * r]
    // Voussoirs run through the whole depth of the gate.
    return m.add('roof', 'concrete', sweep((t) => { const [z, y] = p(mix(a0, a1, t), 3.85); return [-9.4, y, z] }, () => [15.6, 1.5], 2), [jambs[i < 3 ? 0 : 1], ...(i === 2 ? [jambs[1]] : [])], 1,
      { color: 0xd8c39b, lines: [{ a: [-1.5, ...rev(p(a0, 3.1))] as P3, b: [-1.5, ...rev(p(a0, 4.6))] as P3, r: 0.1 }], lineColor: 0x9c855f })
  })
  for (const s of [-1, 1]) m.add('pier', 'concrete', box(-17.2, -1.7, 8.05, 12.8, s * 4.75, s * 7.55), [jambs[s < 0 ? 0 : 1]], 1, { color: stone })
  let last = arch
  for (const [y0, y1] of [[12.9, 17.6], [17.65, SERRANS.gate - 1.4]]) {
    last = [-1, 0, 1].map((k) => {
      const z0 = k * 5.05 - 2.5, z1 = k * 5.05 + 2.5, lines: Look['lines'] = []
      for (let j = 0; j <= 4; j++) lines.push({ a: [-1.62, y0 + 0.4, mix(z0, z1, j / 4)], b: [-1.62, y1 - 0.5, mix(z0, z1, j / 4)], r: 0.22 })
      lines.push({ a: [-1.55, y0 + 0.2, z0], b: [-1.55, y0 + 0.2, z1], r: 0.4 }, { a: [-1.55, y1 - 0.3, z0], b: [-1.55, y1 - 0.3, z1], r: 0.4 })
      return m.add('pier', 'concrete', box(-12, -1.7, y0, y1, z0, z1), [...(last.length === 5 ? last.slice(1, 4) : [last[k + 1]]), (k < 0 ? left : right)[12]], 1, { color: 0xc6ad85, lines, lineColor: pale })
    })
  }
  m.add('parapet', 'concrete', box(-12.4, -1, SERRANS.gate - 1.35, SERRANS.gate, -7.5, 7.5), last, 2, { color: pale,
    lines: Array.from({ length: 6 }, (_, j) => ({ a: [-0.9, SERRANS.gate + 0.6, -6.2 + j * 2.5], b: [-0.9, SERRANS.gate + 0.6, -5 + j * 2.5], r: 1.3 })), lineColor: pale })
  // Lower walls and stairs towards the city.
  for (const s of [-1, 1]) {
    m.add('sill', 'concrete', box(-28.6, -22.8, 0.02, 9, s * 19.2, s * 25.7), [], 0, { color: 0xbfa67d })
    m.add('sill', 'concrete', box(-25, -22.8, 0.02, 13, s * 8, s * 18.9), [], 0, { color: 0xb59c74 })
  }
  let step: number[] = []
  for (let i = 0; i < 4; i++) step = [m.add('floor', 'concrete', box(-29.7 + i * 1.25, -17.4, 0.02 + i * 0.9, 0.9 + i * 0.9, -5.1, 4.6), step, step.length, { color: 0xc9b48d })]
  return m.parts
}
const rev = ([z, y]: [number, number]): [number, number] => [y, z]

export const serransSite: Site = {
  rig: { ...HEAVY, travel: 30, startCable: 38 },
  shock: 8,
  view: { distance: 104, height: 14, ahead: 44, roof: 36, halfWidth: 32, azimuth: 0.7 },
  generate: generateSerrans,
}
