/** WGS84 positions are [longitude, latitude]. The local plane uses east and south in metres. */
export type XY = [number, number]
export type Bounds = [number, number, number, number]

export function projection([lon, lat]: XY) {
  const rad = Math.PI / 180,
    e2 = 0.00669437999014
  const w = Math.sqrt(1 - e2 * Math.sin(lat * rad) ** 2)
  const east = (rad * 6378137 * Math.cos(lat * rad)) / w
  const north = (rad * 6378137 * (1 - e2)) / w ** 3
  return {
    local: ([u, v]: XY): XY => [(u - lon) * east, (lat - v) * north],
    geo: ([x, z]: XY): XY => [lon + x / east, lat - z / north],
  }
}
export const half = 250
export const inside = ([x, z]: XY) => Math.max(Math.abs(x), Math.abs(z)) <= half
export const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1])
export const mix = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
export function pointDistance(p: XY, a: XY, b: XY) {
  const dx = b[0] - a[0],
    dz = b[1] - a[1]
  const u = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)
  return dist(p, mix(a, b, Math.max(0, Math.min(1, u))))
}
export function contains(path: XY[], [x, z]: XY) {
  let yes = false
  for (let i = 1; i < path.length; i++) {
    const [ax, az] = path[i - 1],
      [bx, bz] = path[i]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) yes = !yes
  }
  return yes
}
