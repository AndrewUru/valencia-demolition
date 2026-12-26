export function bounds(parts) {
  const axis = (k) => [
    Math.min(...parts.map((p) => p.pos[k] - p.size[k] / 2)),
    Math.max(...parts.map((p) => p.pos[k] + p.size[k] / 2)),
  ]
  return { x: axis('x'), y: axis('y'), z: axis('z') }
}
/** Signed volume of a closed mesh: positive when its faces look outwards. */
export function volume({ vertices: v, indices }) {
  let sum = 0
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => v.slice(indices[i + k] * 3, indices[i + k] * 3 + 3))
    sum += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])
  }
  return sum / 6
}
/** Play with the aiming aid only: swing while it works, aim again after a miss. */
export function demolish(sim, steps) {
  let previous = -1
  for (let i = 0; i < steps && sim.structure.detached < sim.structure.parts.length; i++) {
    if (!sim.crane.timer && !sim.crane.aiming) {
      if (sim.structure.detached === previous) {
        sim.aim()
        previous = -1
      } else {
        previous = sim.structure.detached
        sim.crane.swing()
      }
    }
    sim.step()
    sim.drain()
  }
}
