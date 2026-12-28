import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Orbit } from '../src/view/orbit.ts'
import { toComplex, toLocal } from '../src/mission/frame.ts'
import { BLOCK } from './support/block.mjs'

globalThis.matchMedia = () => ({ matches: true })
const ready = () => {
  const orbit = new Orbit(BLOCK.view)
  orbit.follow({ x: BLOCK.rig.machineX, z: 0 })
  return orbit
}
test('initial view contains all panels, the crane tip and both tracks', () => {
  const orbit = ready()
  const points = [new Vector3(BLOCK.rig.machineX - BLOCK.rig.reach, BLOCK.rig.top + 0.55, 0)]
  for (const z of [-2.3, 2.3]) for (const x of [-3.5, 3.5]) points.push(new Vector3(BLOCK.rig.machineX + x, 0, z))
  for (const part of BLOCK.generate()) {
    const s = part.size
    for (const x of [-0.5, 0.5])
      for (const y of [-0.5, 0.5])
        for (const z of [-0.5, 0.5]) {
          points.push(new Vector3().copy(part.pos).add(new Vector3(x * s.x, y * s.y, z * s.z)))
        }
  }
  for (const [w, h] of [
    [1366, 768],
    [1024, 768],
    [844, 390],
    [390, 844],
    [360, 780],
    [720, 900],
  ]) {
    orbit.fit(w, h)
    orbit.update(1, 0)
    orbit.camera.updateMatrixWorld()
    for (const p of points) {
      const pixel = p.clone().project(orbit.camera)
      assert.ok(Math.max(Math.abs(pixel.x), Math.abs(pixel.y)) < 1, 'Object cropped at ' + w + ' x ' + h)
      assert.ok(pixel.z > 0 && pixel.z < 1)
    }
  }
})

test('orbit, zoom, reduced motion and centering behave consistently', () => {
  const orbit = ready()
  orbit.fit(1280, 720)
  orbit.update(2, 0)
  const start = orbit.camera.position.clone()
  orbit.rotate(170, 12)
  orbit.dolly(320)
  orbit.update(1, 0)
  assert.ok(orbit.camera.position.distanceTo(start) > 15)
  orbit.home()
  orbit.update(3, 10)
  assert.ok(orbit.camera.position.distanceTo(start) < 1e-6)
})

test('on the road the camera settles behind the crane and rises over the roofs that hide it', () => {
  const orbit = ready()
  orbit.fit(1280, 720)
  const crane = { x: 100, z: 20, heading: 1, speed: 3 }
  const run = () => { for (let i = 0; i < 400; i++) { orbit.follow(crane, true); orbit.update(1 / 60, 0) } }
  run()
  const eye = orbit.camera.position.clone(), back = eye.clone().sub(new Vector3(crane.x, 0, crane.z))
  assert.ok(back.x * Math.cos(1) - back.z * Math.sin(1) > 25, 'behind')
  orbit.sees = (_, to) => to.y > 50
  run()
  assert.ok(orbit.camera.position.y > 48 && eye.y < 48)
})

test('handing the crane to another landmark does not move the camera on the map', () => {
  const orbit = ready(), a = { origin: [120, -40], yaw: 0.7 }, b = { origin: [-300, 90], yaw: -1.9 }
  orbit.fit(1280, 720)
  orbit.update(1, 0)
  orbit.camera.updateMatrixWorld()
  const world = (f) => { const [x, z] = toComplex(f, orbit.camera.position.x, orbit.camera.position.z); return [x, orbit.camera.position.y, z] }
  const before = world(a)
  const move = (p) => { const [x, z] = toLocal(b, ...toComplex(a, p.x, p.z)); return { x, y: p.y, z } }
  orbit.shift(move, a.yaw - b.yaw, BLOCK.view)
  const at = move({ x: BLOCK.rig.machineX, y: 0, z: 0 })
  orbit.follow({ x: at.x, z: at.z, yaw: a.yaw - b.yaw })
  orbit.update(0, 0)
  world(b).forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 1e-6))
})
