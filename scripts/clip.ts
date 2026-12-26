import { dist, mix, half, pointDistance, type XY } from '../src/geo/projection.ts'

// Douglas-Peucker. Preserve the two ends of each surviving stretch.
export function simplify(path: XY[], tolerance = 0.15): XY[] {
  if (path.length < 3) return path
  const a = path[0],
    b = path[path.length - 1]
  let best = tolerance,
    pivot = -1
  for (let i = 1; i < path.length - 1; i++) {
    const d = pointDistance(path[i], a, b)
    if (d > best) {
      best = d
      pivot = i
    }
  }
  if (pivot < 0) return [a, b]
  return [
    ...simplify(path.slice(0, pivot + 1), tolerance).slice(0, -1),
    ...simplify(path.slice(pivot), tolerance),
  ]
}

// Clip segments separately so a road leaving the square never rejoins along its edge.
export function clipRoad(path: XY[]): XY[][] {
  const result: XY[][] = []
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i]
    let lo = 0,
      hi = 1
    for (const axis of [0, 1]) {
      const d = b[axis] - a[axis]
      if (!d) {
        if (Math.abs(a[axis]) > half) hi = -1
        continue
      }
      const t0 = (-half - a[axis]) / d,
        t1 = (half - a[axis]) / d
      lo = Math.max(lo, Math.min(t0, t1))
      hi = Math.min(hi, Math.max(t0, t1))
    }
    if (lo >= hi) continue
    const l = mix(a, b, lo),
      r = mix(a, b, hi)
    if (dist(l, r) < 0.02) continue
    const last = result.at(-1)
    if (last && dist(last.at(-1)!, l) < 0.01) last.push(r)
    else result.push([l, r])
  }
  return result.map((p) => simplify(p))
}

export function clipRing(ring: XY[]) {
  if (ring.length < 4 || dist(ring[0], ring.at(-1)!) > 0.01) return []
  let out = ring.slice(0, -1)
  for (const axis of [0, 1])
    for (const sign of [-1, 1]) {
      const points = out
      out = []
      let a = points.at(-1)!
      for (const b of points) {
        const from = sign * a[axis] <= half,
          to = sign * b[axis] <= half
        if (from !== to) out.push(mix(a, b, (sign * half - a[axis]) / (b[axis] - a[axis])))
        if (to) out.push(b)
        a = b
      }
    }
  if (out.length < 3) return []
  out = simplify([...out, out[0]], 0.09)
  let area = 0
  for (let i = 1; i < out.length; i++) area += out[i - 1][0] * out[i][1] - out[i - 1][1] * out[i][0]
  if (Math.abs(area) < 2) return []
  if (area > 0) out.reverse() // GeoJSON exterior rings are counterclockwise in lon/lat.
  return out
}
