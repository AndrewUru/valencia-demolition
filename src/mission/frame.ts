import type { XY } from '../geo/projection.ts'

/** Position of an objective's working frame within the complex. */
export type Frame = { origin: XY; yaw: number }
/** Frame whose origin is `from` and whose local -x axis runs towards `to`. */
export const facing = (from: XY, to: XY): Frame => ({ origin: from, yaw: Math.atan2(to[1] - from[1], from[0] - to[0]) })
export function toComplex({ origin, yaw }: Frame, x: number, z: number): XY {
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return [origin[0] + x * c + z * s, origin[1] - x * s + z * c]
}
export function toLocal({ origin, yaw }: Frame, x: number, z: number): XY {
  const c = Math.cos(yaw), s = Math.sin(yaw), dx = x - origin[0], dz = z - origin[1]
  return [dx * c - dz * s, dx * s + dz * c]
}
