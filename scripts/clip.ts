import { pointDistance, type XY } from '../src/geo/projection.ts'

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
