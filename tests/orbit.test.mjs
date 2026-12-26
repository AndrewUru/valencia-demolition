import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Orbit } from '../src/view/orbit.ts'
import { GAME } from '../src/config.ts'
import { generateBuilding } from '../src/physics/structure.ts'

globalThis.matchMedia = () => ({ matches: true })
test('initial view contains all panels, the crane tip and both tracks', () => {
  const orbit = new Orbit()
  const points = [new Vector3(GAME.machineX - GAME.reach, GAME.top + 0.55, 0)]
  for (const z of [-2.3, 2.3]) for (const x of [-3.5, 3.5]) points.push(new Vector3(GAME.machineX + x, 0, z))
  for (const part of generateBuilding()) {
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
  const orbit = new Orbit()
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
