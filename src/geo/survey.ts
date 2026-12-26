import { clamp } from '../config.ts'
import { dist, mix, type XY } from './projection.ts'
import type { Road } from './sector.ts'

// North stays up in both views. The orthographic camera compresses only the north-south axis.
export class Survey {
  cx = 0
  cz = 0
  zoom = 1
  width = 1
  height = 1
  tilted = false
  get compression() {
    return this.tilted ? Math.sin(Math.PI / 3) : 1
  }
  get scale() {
    return (Math.min(this.width, this.height / this.compression) / 526) * this.zoom
  }
  home() {
    this.cx = this.cz = 0
    this.zoom = 1
  }
  screen([x, z]: XY): XY {
    return [
      this.width / 2 + (x - this.cx) * this.scale,
      this.height / 2 + (z - this.cz) * this.scale * this.compression,
    ]
  }
  pan(x: number, y: number) {
    this.cx = clamp(this.cx - x / this.scale, -242, 242)
    this.cz = clamp(this.cz - y / (this.scale * this.compression), -242, 242)
  }
  magnify(factor: number, x = this.width / 2, y = this.height / 2) {
    const was = this.scale
    this.zoom = clamp(this.zoom * factor, 1, 7)
    const ratio = 1 - this.scale / was
    this.pan(ratio * (x - this.width / 2), ratio * (y - this.height / 2))
    if (this.zoom === 1) this.home()
  }
}
export function streetNames(roads: Road[]) {
  const seen = new Map<string, { name: string; length: number; mid: XY; angle: number }>()
  for (const r of roads) {
    if (!r.name || r.walk || r.cycle) continue
    for (let i = 1; i < r.path.length; i++) {
      const a = r.path[i - 1],
        b = r.path[i],
        length = dist(a, b)
      if (length < 35 || length <= (seen.get(r.name)?.length ?? 0)) continue
      const angle = Math.atan((b[1] - a[1]) / (b[0] - a[0]))
      seen.set(r.name, { name: r.name, length, mid: mix(a, b, 0.5), angle })
    }
  }
  return [...seen.values()].sort((a, b) => b.length - a.length)
}
