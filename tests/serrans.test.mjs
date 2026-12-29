import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { contains } from '../src/geo/projection.ts'
import { toComplex } from '../src/mission/frame.ts'
import { PITS, PLACEMENTS } from '../src/mission/landmarks.ts'
import { SERRANS } from '../src/mission/serrans.ts'
import { Simulation } from '../src/physics/simulation.ts'
import { bounds, demolish, volume } from './support/models.mjs'
import { net, town } from './support/traffic.mjs'

await R.init()
const place = PLACEMENTS.find((p) => p.id === 'serrans'), parts = place.site.generate()
const walls = parts.filter((p) => p.kind === 'pier' || p.kind === 'column')
/** Is there masonry at a point? Drawn solids, by counting the faces above it. */
function filled(x, y, z) {
  let n = 0
  for (const p of parts) {
    const { vertices: v, indices: k } = p.solid, a = x - p.pos.x, b = y - p.pos.y, c = z - p.pos.z
    if (Math.abs(a) > p.size.x / 2 || Math.abs(c) > p.size.z / 2) continue
    for (let i = 0; i < k.length; i += 3) {
      const [q, r, s] = [0, 1, 2].map((j) => v.slice(k[i + j] * 3, k[i + j] * 3 + 3)), d = (r[2] - s[2]) * (q[0] - s[0]) + (s[0] - r[0]) * (q[2] - s[2])
      if (Math.abs(d) < 1e-9) continue
      const e = ((r[2] - s[2]) * (a - s[0]) + (s[0] - r[0]) * (c - s[2])) / d, f = ((s[2] - q[2]) * (a - s[0]) + (q[0] - s[0]) * (c - s[2])) / d
      if (e > 0 && f > 0 && e + f < 1 && e * q[1] + f * r[1] + (1 - e - f) * s[1] > b) n += Math.sign(d)
    }
  }
  return n !== 0
}

test('Serrans keeps the measures of the survey, and both towers are alike', () => {
  const b = bounds(walls), all = bounds(parts)
  assert.ok(Math.abs(b.z[1] - b.z[0] - SERRANS.width) < 0.1)
  assert.ok(Math.abs(b.x[1] - b.x[0] - SERRANS.depth) < 0.1)
  assert.ok(Math.abs(all.y[1] - SERRANS.height) < 0.05)
  const towers = [-1, 1].map((s) => walls.filter((p) => p.pos.z * s > 5.9 && p.pos.x > -16.2).map((p) => [p.pos.x, p.pos.y, p.pos.z * s].map((v) => v.toFixed(2)).join()).sort())
  assert.deepEqual(towers[0], towers[1])
})

test('Serrans is hollow: the gate goes through, and the rooms open to the city but not to the river', () => {
  for (let x = -21; x < 1; x += 0.5) assert.ok(!filled(x, 2, 0.1), 'gate at ' + x)
  for (const s of [-1, 1]) for (const y of [12, 24]) {
    for (let x = -16; x < -5; x += 0.5) assert.ok(!filled(x, y, s * 12.7), `room at ${x}, ${y}`)
    assert.ok(filled(-1.5, y, s * 12.7))
  }
  assert.ok(!filled(-20.5, 12, 0.1) && filled(-10.5, 12, 0.1))
})

test('the moats stop machines, and leave the way to the gate and every lane free', () => {
  assert.equal(PITS.length, 2)
  for (const s of [-1, 1]) {
    const p = toComplex(place, 5, s * 13)
    assert.ok(PITS.some((q) => contains(q.closed, p)))
    assert.ok(town.push(...p, 1.5))
  }
  assert.ok(!town.push(...toComplex(place, 4, 0), 1.5))
  let near = 0
  for (const { ring } of PITS) ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length], n = Math.ceil(Math.hypot(u - x, v - z) * 2)
    for (let k = 0; k < n; k++) {
      const a = x + ((u - x) * k) / n, b = z + ((v - z) * k) / n
      for (const l of net.around(a, b, 12)) { near++; assert.ok(l.path.near(a, b).d > 1, 'lane by the moat') }
    }
  })
  assert.ok(near > 0)
  for (const s of place.site.pit.solids) assert.ok(volume(s) > 0)
})

test('once cleared, the towers lie in a heap: nothing stays up, and the moat holds what falls in', () => {
  const sim = new Simulation(place.site)
  try {
    demolish(sim, 60 * 300)
    for (let i = 0; i < 300; i++) sim.step()
    assert.equal(sim.structure.progress, 100)
    const left = sim.structure.parts.map((p) => ({ from: p.pos, at: sim.bodies[p.id]?.translation() })).filter((p) => p.at)
    const upright = left.filter(({ from, at }) => from.y > 5 && Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) < 1.5)
    assert.ok(left.length > 100 && upright.length < 12, `${upright.length} of ${left.length} in place`)
    const low = Math.min(...left.map((p) => p.at.y))
    assert.ok(low < -1 && low > -SERRANS.moat - 0.1, String(low))
  } finally { sim.dispose() }
})
