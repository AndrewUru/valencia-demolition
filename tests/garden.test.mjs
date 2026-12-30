import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { complexFrom } from '../src/geo/complex.ts'
import { COVERS, gardenFrom, TREES } from '../src/geo/garden.ts'
import { contains } from '../src/geo/projection.ts'
import { gardenGround, triangles } from '../src/view/garden.ts'
import { Trees } from '../src/view/trees.ts'
import { waterSurface } from '../src/view/water.ts'

const read = (name) => readFileSync(new URL('../src/geo/' + name, import.meta.url), 'utf8')
const map = gardenFrom(read('garden.json')), complex = complexFrom(read('arts.json'))

test('garden data is attributed, complete and clear of the buildings', () => {
  assert.match(map.source, /OpenStreetMap/)
  assert.match(map.license, /odbl/)
  assert.match(map.crowns, /PNOA CC-BY 4.0 scne.es/)
  assert.ok(map.trees.length > 3000 && map.water.length > 30 && map.hedges.length > 100)
  assert.ok(map.areas.every((a) => COVERS.includes(a.kind)))
  const built = ['palau', 'hemisferic', 'museu', 'agora', 'assut', 'montolivet'].map((k) => complex.shapes.find((s) => s.kind === k).ring)
  for (const [x, z, r, kind] of map.trees) {
    assert.ok(r > 0.5 && r <= 6 && TREES[kind], `${x},${z}`)
    assert.ok(!built.some((ring) => contains(ring, [x, z])), `tree inside a target at ${x},${z}`)
  }
})

test('ground and water face up, and islands stay dry', () => {
  const area = (list) => {
    let sum = 0
    for (let i = 0; i < list.length; i += 3) {
      const [a, b, c] = list.slice(i, i + 3)
      const up = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])
      assert.ok(up >= 0)
      sum += up / 2
    }
    return sum
  }
  const stream = map.water.find((w) => w.holes?.length > 1)
  assert.ok(area(triangles(stream.ring, stream.holes)) < area(triangles(stream.ring)) - 100)
  for (const o of [waterSurface(map.water), gardenGround(map)])
    o.traverse((v) => {
      if (!v.geometry) return
      const p = v.geometry.getAttribute('position').array
      assert.ok(p.every(Number.isFinite))
      // Flat layers have a plain Mesh; solids are instanced.
      if (v.isInstancedMesh) return
      for (let i = 0; i < p.length; i += 9)
        assert.ok((p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) - (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]) > -1e-2, `face ${i / 9} looks down`)
    })
})

test('machines fell only the trees they reach, and rebuilding replants them', () => {
  const trees = new Trees([[0, 0, 3, 0], [2, 0, 2.4, 1], [40, 0, 3, 2], [0, 41, 1, 3]])
  const heights = () => {
    const list = []
    trees.group.traverse((o) => {
      if (!o.isInstancedMesh || !(o.parent instanceof T.LOD)) return
      o.geometry.computeBoundingBox()
      for (let i = 0; i < o.count; i++) {
        const m = new T.Matrix4()
        o.getMatrixAt(i, m)
        list.push(new T.Vector3(0, 1, 0).transformDirection(m).y)
      }
    })
    return list
  }
  assert.ok(heights().every((y) => y > 0.99))
  assert.equal(trees.update(0.1), false)
  trees.fell(1, 0, 3)
  trees.fell(1, 0, 3)
  assert.equal(trees.felled, 2)
  for (let i = 0; i < 100; i++) trees.update(1 / 60)
  assert.equal(trees.update(1 / 60), false)
  assert.equal(heights().filter((y) => y < 0.6).length, 4) // two trees, near and far shapes
  trees.replant()
  assert.equal(trees.felled, 0)
  assert.ok(heights().every((y) => y > 0.99))
})

test('both detail levels stay above ground and the limiting crown touches down', () => {
  for (const kind of [0, 1, 2, 3]) {
    const trees = new Trees([[-16.1, 0, 3, kind]])
    trees.fell(-15.9, 0, 0.1, 9)
    assert.equal(trees.felled, 1)
    trees.update(0)
    assert.equal(trees.update(0.1), false)
    let lowest = Infinity
    trees.group.traverse((mesh) => {
      if (!(mesh.parent instanceof T.LOD)) return
      const matrix = new T.Matrix4(), vertex = new T.Vector3()
      mesh.getMatrixAt(0, matrix)
      assert.ok(vertex.set(0, 1, 0).transformDirection(matrix).x < -0.5)
      const positions = mesh.geometry.getAttribute('position'), leaf = mesh.geometry.getAttribute('leaf')
      for (let i = 0; i < positions.count; i++) {
        // Leaves bend against the ground.
        if (leaf.getZ(i) > 0.5) continue
        vertex.fromBufferAttribute(positions, i).applyMatrix4(matrix)
        lowest = Math.min(lowest, vertex.y)
      }
    })
    assert.ok(Math.abs(lowest) < 1e-5, 'ground contact for kind ' + kind)
  }
})

test('reset cancels moving trees and chips, and the same tree can fall again', () => {
  const trees = new Trees([[0, 0, 2, 0]])
  trees.fell(0, 0, 1)
  trees.update(0.1)
  assert.ok(trees.chips.mesh.visible)
  trees.replant()
  assert.equal(trees.chips.mesh.visible, false)
  assert.equal(trees.update(0.1), false)
  trees.fell(0, 0, 1, 9)
  trees.update(0)
  assert.equal(trees.chips.mesh.visible, false)
  assert.equal(trees.felled, 1)
})
