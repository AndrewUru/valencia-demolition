/** Way for a round body between two points, clear of blocks and landmarks: breadth-first search on a grid. */
export function route(world, from, to, radius, cell = 6) {
  const key = (i, j) => i * 100000 + j, free = new Map()
  const open = (i, j) => {
    const k = key(i, j)
    if (!free.has(k)) free.set(k, world.town.height(i * cell, j * cell, 0.5) > -0.3 && !world.town.push(i * cell, j * cell, radius, 0.5) && world.places.every((_, n) => world.distance(n, i * cell, j * cell) > radius))
    return free.get(k)
  }
  const near = ([x, z]) => {
    const i = Math.round(x / cell), j = Math.round(z / cell)
    for (let r = 0; r < 8; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (open(i + a, j + b)) return [i + a, j + b]
  }
  const start = near(from), goal = near(to), came = new Map([[key(...start), null]])
  for (let ring = [start]; ring.length; ) {
    const next = []
    for (const p of ring) {
      if (p[0] === goal[0] && p[1] === goal[1]) {
        const path = []
        for (let q = p; q; q = came.get(key(...q))) path.push([q[0] * cell, q[1] * cell])
        // Every third point is enough to steer by.
        return path.reverse().filter((_, n) => n % 2 === 0 || n === path.length - 1)
      }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const q = [p[0] + a, p[1] + b], k = key(...q)
        if (came.has(k) || !open(...q) || (a && b && !(open(p[0] + a, p[1]) && open(p[0], p[1] + b)))) continue
        came.set(k, p)
        next.push(q)
      }
    }
    ring = next
  }
}
