import * as T from 'three'
import { clamp } from '../config.ts'
import type { Route } from '../rail/route.ts'
import type { P3 } from '../mission/solid.ts'
import { Relief } from './facades.ts'
import { BELOW } from './rail.ts'

const paint = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false })
/** Bore, stations and lights of one route, seen only from inside a train. Their shape is generic. */
export class TunnelView {
  readonly group = new T.Group()
  private signs: T.Texture[] = []
  private route?: Route
  show(route?: Route) {
    if (route === this.route) return
    this.route = route
    for (const o of this.group.children) { const m = o as T.Mesh; m.geometry.dispose(); if (m.material !== paint) (m.material as T.Material).dispose() }
    this.signs.splice(0).forEach((t) => t.dispose())
    this.group.clear()
    if (route?.under.length) this.build(route)
  }
  private build(route: Route) {
    const { path, length, stops } = route, STEP = 5, halls = stops.map((p) => ({ name: p.name, a: p.s - length - 14, b: p.s + 14 }))
    const tint = new T.Color(route.color || '#888888'), color = tint.getHex()
    for (const u of route.under) {
      const from = u.s0 + (u.in ? 1 : 0), to = u.s1 - (u.out ? 1 : 0)
      let r = new Relief()
      const flush = () => { if (r.position.length) this.add(new T.Mesh(r.geometry(), paint)); r = new Relief() }
      const at = (s: number, o: number, y: number): P3 => { const p = path.at(s); return [p.x - p.dz * o, route.y(s) + y, p.z + p.dx * o] }
      const quad = (s0: number, s1: number, a: [number, number], b: [number, number], hex: number) => r.face([at(s0, ...a), at(s0, ...b), at(s1, ...b), at(s1, ...a)], hex)
      let n = 0
      for (let s = from; s < to; s += STEP, n++) {
        const e = Math.min(to, s + STEP), hall = halls.some((h) => s >= h.a && s < h.b), dark = n % 2 ? 0x3b3d40 : 0x434548
        quad(s, e, [-2.3, -0.05], [2.3, -0.05], 0x2b2926)
        for (const x of [-0.75, 0.75]) quad(s, e, [x - 0.05, 0.05], [x + 0.05, 0.05], 0x8d9194)
        // One face of a sleeper every couple of metres gives the sense of speed.
        for (const k of [0, 2.5]) quad(s + k, Math.min(e, s + k + 0.3), [-1.25, 0], [1.25, 0], 0x4b4843)
        if (!hall) {
          quad(s, e, [-2.3, -0.05], [-2.3, 3.6], dark); quad(s, e, [2.3, 3.6], [2.3, -0.05], dark)
          quad(s, e, [-2.3, 3.6], [-1.3, 4.8], 0x323437); quad(s, e, [1.3, 4.8], [2.3, 3.6], 0x323437); quad(s, e, [-1.3, 4.8], [1.3, 4.8], 0x2b2d30)
          if (n % 3 === 0) { quad(s, s + 1.3, [-2.27, 2.7], [-2.27, 2.92], 0xfff2cc); quad(s, s + 1.3, [2.27, 2.92], [2.27, 2.7], 0xfff2cc) }
          for (const y of [1.2, 1.5]) quad(s, e, [2.26, y], [2.26, y + 0.08], 0x1f2123)
        } else {
          quad(s, e, [-2.3, -0.05], [-2.3, 5.2], 0xc9c6bd); quad(s, e, [-2.27, 2], [-2.27, 2.35], color)
          quad(s, e, [1.5, -0.05], [1.5, 1.05], 0x8a867d); quad(s, e, [1.5, 1.05], [1.9, 1.05], 0xe0b63a); quad(s, e, [1.9, 1.05], [6.4, 1.05], n % 2 ? 0xa9a59b : 0xb0aca2)
          quad(s, e, [6.4, 5.2], [6.4, 1.05], n % 2 ? 0xd8d5cc : 0xd2cfc6); quad(s, e, [6.36, 3.7], [6.36, 3.35], color)
          quad(s, e, [-2.3, 5.2], [6.4, 5.2], 0x8d8f90); quad(s, e, [2.6, 5.15], [2.9, 5.15], 0xffffff)
          if (n % 4 === 1) quad(s, s + 2, [6.1, 1.5], [6.4, 1.5], 0x4a5357)
        }
        const next = halls.some((h) => e >= h.a && e < h.b)
        // Wall where the bore opens into the station.
        if (hall !== next) { r.face([at(e, 2.3, 0), at(e, 2.3, 5.2), at(e, 6.4, 5.2), at(e, 6.4, 0)], 0x77756e); r.face([at(e, -2.3, 4.8), at(e, 2.3, 4.8), at(e, 2.3, 5.2), at(e, -2.3, 5.2)], 0x77756e); for (const k of [-1, 1]) r.face([at(e, 2.3 * k, 3.6), at(e, 1.3 * k, 4.8), at(e, 2.3 * k, 4.8)], 0x77756e) }
        if (n % 50 === 49) flush()
      }
      flush()
      for (const h of halls) for (let s = Math.max(from, h.a + 12); s < Math.min(to, h.b - 6); s += 20) this.sign(route, h.name, s, color)
    }
  }
  private sign(route: Route, name: string, s: number, color: number) {
    let map = this.signs.find((t) => t.name === name)
    if (!map) {
      const c = document.createElement('canvas'), g = c.getContext('2d')!
      c.width = 512; c.height = 96
      g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, 512, 96)
      g.fillStyle = '#' + color.toString(16).padStart(6, '0'); g.fillRect(0, 80, 512, 16)
      g.fillStyle = '#1c2124'; g.textAlign = 'center'; g.textBaseline = 'middle'
      g.font = `700 ${clamp(Math.floor(820 / Math.max(8, name.length)), 26, 52)}px system-ui, sans-serif`
      g.fillText(name, 256, 42, 490)
      map = new T.CanvasTexture(c)
      map.colorSpace = T.SRGBColorSpace
      map.name = name
      this.signs.push(map)
    }
    const m = new T.Mesh(new T.PlaneGeometry(4.6, 0.86), new T.MeshBasicMaterial({ map, side: T.DoubleSide, fog: false })), p = route.path.at(s)
    m.position.set(p.x - p.dz * 6.3, route.y(s) + 2.75, p.z + p.dx * 6.3)
    m.rotation.y = Math.atan2(p.dz, -p.dx)
    this.add(m)
  }
  private add(m: T.Mesh) { m.layers.set(BELOW); this.group.add(m) }
}
