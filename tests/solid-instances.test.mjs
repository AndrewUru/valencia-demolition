import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Batch, nullPose } from '../src/view/batch.ts'
import { drawSolid } from '../src/view/solids.ts'
import { generateMuseu, museuSite } from '../src/mission/museu.ts'
import { HEAVY } from '../src/mission/site.ts'
import { BLOCK } from './support/block.mjs'

test('repeated Museu modules share geometry while keeping their own poses, damage and visibility', () => {
  const parts = generateMuseu(), batch = new Batch()
  for (const p of parts) { batch.owner = p.id; drawSolid(batch, p) }
  const root = batch.build(true, true)
  assert.ok(root.children.length <= 75, `${root.children.length} instance groups`)
  const poses = parts.map((p) => new T.Matrix4().makeTranslation(p.pos.x, p.pos.y, p.pos.z))
  batch.update(poses)
  const shared = root.children.find((m) => m.count === 21 && m.material.transparent)
  assert.ok(shared, 'glass modules share a draw call')
  const matrix = new T.Matrix4(), first = new T.Matrix4(), second = new T.Matrix4()
  shared.getMatrixAt(0, first); shared.getMatrixAt(1, second)
  assert.ok(first.elements[12] !== second.elements[12])
  const glass = parts.filter((p) => p.material === 'glass')
  const owner = glass.find((p) => Math.abs(p.pos.x - first.elements[12]) < 0.001 && Math.abs(p.pos.y - first.elements[13]) < 0.001)
  assert.ok(owner)
  const other = glass.find((p) => Math.abs(p.pos.x - second.elements[12]) < 0.001 && Math.abs(p.pos.y - second.elements[13]) < 0.001)
  assert.ok(other)
  const colors = parts.map((p) => p.id === owner.id)
  batch.update(poses, colors)
  const a = new T.Color(), b = new T.Color()
  shared.getColorAt(0, a); shared.getColorAt(1, b)
  assert.ok(a.r < b.r && a.g < b.g)
  poses[owner.id] = nullPose
  poses[other.id] = new T.Matrix4().makeTranslation(3, 5, 7).multiply(new T.Matrix4().makeRotationZ(0.7))
  batch.update(poses)
  shared.getMatrixAt(0, matrix)
  assert.equal(matrix.determinant(), 0)
  shared.getMatrixAt(1, matrix)
  matrix.elements.forEach((v, i) => assert.ok(Math.abs(v - poses[other.id].elements[i]) < 1e-5))
})

test('switching rigs changes the visible boom and reuses it on subsequent visits', async () => {
  const ctx = new Proxy({}, { get: (_, k) => k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {} })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const { Machine } = await import('../src/view/machine.ts')
  const scene = new T.Scene(), machine = new Machine(scene, BLOCK.rig), original = machine.cab
  const sync = (rig) => machine.sync({
    rig, x: rig.machineX, z: 0, angle: 0, heading: 0, yaw: 0,
    tip: { x: rig.machineX - rig.reach, y: rig.top, z: 0 },
    ball: { translation: () => ({ x: rig.machineX - rig.reach, y: rig.top - rig.startCable, z: 0 }) },
  })
  const rigs = [BLOCK.rig, HEAVY, museuSite.rig]
  for (const rig of rigs) {
    sync(rig)
    const box = new T.Box3().setFromObject(machine.cab)
    assert.ok(box.max.y >= rig.top && box.max.y < rig.top + 1.1)
    assert.ok(Math.abs((machine.cable.position.y + machine.cable.scale.y / 2) - rig.top) < 1e-6)
  }
  const count = scene.children.length
  for (let i = 0; i < 20; i++) {
    machine.show(false)
    for (const rig of rigs) sync(rig)
    assert.ok(scene.children.every((o) => !o.visible))
    machine.show(true)
    sync(BLOCK.rig)
    assert.equal(machine.cab, original)
    assert.ok(original.visible)
    assert.equal(scene.children.length, count)
  }
})
