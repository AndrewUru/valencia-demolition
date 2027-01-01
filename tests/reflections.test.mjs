import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Town } from '../src/physics/town.ts'
import { air, airAt, HOURS } from '../src/view/air.ts'
import { Reflections, reflections } from '../src/view/reflections.ts'
import { LEVELS } from '../src/view/quality.ts'
import { SIZES } from '../src/traffic/traffic.ts'
import { FlyoverView } from '../src/view/flyover.ts'
import { UnderpassView } from '../src/view/underpass.ts'
import { town as valencia } from './support/traffic.mjs'

const pen = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
globalThis.document = { createElement: () => ({ getContext: () => pen }) }
const { CarsView } = await import('../src/view/cars.ts')
const { builders } = await import('../src/view/crafts.ts')
const { Headlamp } = await import('../src/view/lamps.ts')
const town = new Town({ bounds: { x0: -100, x1: 100, z0: -100, z1: 100 }, blocks: [
  { ring: [[4,-6],[10,-6],[10,6],[4,6]], height: 15, seed: 8 },
  { ring: [[-9,-6],[-8,-6],[-8,6],[-9,6]], height: 20, seed: 25 },
] })
const at = (mesh, i = 0) => {
  const matrix = new T.Matrix4()
  mesh.getMatrixAt(i, matrix)
  return new T.Vector3().setFromMatrixPosition(matrix)
}
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, `${x} != ${y}`)
const view = new CarsView(), player = builders.car()
const car = (kind = 'saloon') => ({
  id: 1, kind, paint: 0xeeeeee, length: SIZES[kind].length, half: SIZES[kind].width / 2,
  x: 0, z: 0, heading: 0, roll: 0, pitch: 0, run: 0, turn: 0, burnt: 0, braking: false,
})

test('the reflection follows nearby street faces and clears its cache when graphics quality changes', () => {
  const scene = new Reflections()
  const { carWalls, carRoofs, wallCount, lampCount } = scene.uniforms
  scene.begin(town, 0, 0, LEVELS[2].reflections)
  assert.equal(wallCount.value, 2)
  assert.deepEqual(carWalls.value[0].toArray(), [4,6,0,-12])
  assert.equal(carRoofs.value[0].x, 15)
  scene.begin(town, 13, 0, LEVELS[1].reflections)
  assert.equal(carWalls.value[0].x, 10)
  scene.begin(town, 13, 0, LEVELS[0].reflections)
  assert.equal(wallCount.value, 0)
  assert.equal(lampCount.value, 0)
  scene.begin(town, 13, 0, LEVELS[1].reflections)
  assert.equal(wallCount.value, 2)
  scene.begin(town, 80, 80, LEVELS[2].reflections)
  assert.equal(wallCount.value, 0)
})

test('only the nearest active bulbs use reflection slots and their beam rotates in world space', () => {
  const scene = new Reflections(), posts = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 30)
  const { lampCount, carLamps, carRays } = scene.uniforms
  for (let i = 0; i < 30; i++) posts.setMatrixAt(i, new T.Matrix4().makeRotationY(Math.PI/2).setPosition(30-i, 6, 0))
  for (const q of LEVELS) {
    scene.begin(town, 0, 0, q.reflections, 6)
    scene.lights(posts, -1, 15, 1, 1, 1)
    assert.equal(lampCount.value, q.reflections)
    for (let i = 0; i < lampCount.value; i++) {
      assert.ok(carLamps.value[i].x <= q.reflections)
      close(carRays.value[i].x, 0)
      close(carRays.value[i].y, 1)
    }
  }
  posts.visible = false
  scene.begin(town, 0, 0, 12)
  scene.lights(posts, 0, 20, 1, 1, 1)
  assert.equal(lampCount.value, 0)
})

test('the saloon casts twin beams and red pools in the frame of the landmark, including from the cockpit', () => {
  const stage = new T.Group()
  stage.rotation.y = Math.PI / 2
  stage.position.set(17, 0, 8)
  stage.add(player.root)
  player.root.position.set(2, -5, 0)
  const animate = speed => player.animate({ leftTrack: 0, wheel: 0, speed }, 0, 0.1)
  animate(12)
  air.airLamps.value = airAt(HOURS.sunset).lamps
  view.sync({ cars: [] }, 0, player)
  assert.equal(view.fronts.count, 2)
  assert.equal(view.tails.count, 2)
  assert.equal(view.lights.count, 0)
  assert.equal(view.beams.count, 2)
  assert.equal(view.reds.count, 2)
  close(at(view.beams).y, -4.95)
  close(at(view.beams).x, at(view.fronts).x)
  close(at(view.beams, 1).x - at(view.beams).x, SIZES.saloon.width - .66)
  assert.ok(at(view.reds).z < 6 && at(view.beams).z > 6)
  const dim = view.reds.instanceColor.getX(0)
  animate(10)
  view.sync({ cars: [] }, 0, player)
  assert.equal(view.lights.count, 2)
  assert.equal(view.tails.count, 0)
  assert.ok(view.reds.instanceColor.getX(0) > dim * 5)
  player.root.visible = false
  view.sync({ cars: [] }, 0, player)
  assert.equal(view.fronts.count + view.lights.count, 0)
  assert.equal(view.beams.count, 2)
  player.root.visible = true
  stage.remove(player.root)
  player.root.position.set(0, 0, 0)
})

test('traffic brakes by daylight, wrecks lose their beams, motorbikes use one and police flashes match the bar', () => {
  const patrol = { ...car('police'), steer() {}, braking: true }
  air.airLamps.value = airAt(HOURS.morning).lamps
  view.sync({ cars: [patrol] }, 0)
  assert.equal(view.lights.count, 2)
  assert.equal(view.fronts.count + view.beams.count + view.reds.count, 0)
  air.airLamps.value = airAt(HOURS.night).lamps
  const cars = [patrol, { ...car(), braking: true, wreck: {} }, car('moto')]
  for (const now of [0, 100]) {
    view.sync({ cars }, now)
    assert.equal(view.lights.count, 2)
    assert.equal(view.beams.count, 3)
    assert.equal(view.reds.count, 3)
    reflections.begin(town, 0, 0, 12)
    view.reflect({ visible: false })
    const { carColors, lampCount } = reflections.uniforms
    assert.equal(carColors.value.slice(0, lampCount.value).some(c => c.z > c.x), now === 0)
  }
  view.sync({ cars: Array.from({ length: 64 }, () => car()) }, 0, player)
  assert.equal(view.beams.count, 130)
  assert.ok(view.group.children.every(mesh => mesh.count <= mesh.instanceMatrix.count))
})

test('the material hooks preserve dented normals and leave the player free of instance attributes', () => {
  const body = view.kinds.get('saloon').meshes
  const keys = new Set()
  for (const mesh of [body[0], body[1], player.root.children[0], player.root.children[1]]) {
    const mat = mesh.material, shader = { ...T.ShaderLib.physical, uniforms: {} }
    mat.onBeforeCompile(shader)
    keys.add(mat.customProgramCacheKey())
    assert.equal(shader.uniforms.carWalls, reflections.uniforms.carWalls)
    assert.match(shader.fragmentShader, /outgoingLight = carFinish/)
    assert.equal(shader.vertexShader.includes('attribute vec4 dent'), !!mesh.isInstancedMesh)
    assert.equal(shader.fragmentShader.includes('vBurnt'), !!mesh.isInstancedMesh)
  }
  assert.equal(keys.size, 4)
  assert.ok(body[0].material.clearcoat > 0)
  assert.equal(body[2].material.customProgramCacheKey(), 'battered')
})

test('the real headlamp starts at the bonnet and turns off in daylight', () => {
  const lamp = new Headlamp(new T.Scene())
  air.airLamps.value = 1
  lamp.aim(10, 0, 5, Math.PI/2, 260, true)
  assert.ok(lamp.light.position.z > 5 + SIZES.saloon.length / 2)
  close(lamp.light.position.y, .63)
  assert.ok(lamp.light.target.position.z > lamp.light.position.z)
  air.airLamps.value = 0
  lamp.aim(0, 0, 0, 0, 260, true)
  assert.equal(lamp.light.intensity, 0)
})

test('street traffic and the driver follow both ramps and crests of Giorgeta and Grans Vies', () => {
  const lights = new CarsView(valencia), lamp = new Headlamp(new T.Scene(), valencia)
  const root = new T.Group(), bridge = valencia.bridge
  air.airLamps.value = 1
  const check = (road, s, w, sign) => {
    const [x, z] = road.place(s, w), y = road.profile.y(s), p = road.axis.at(s)
    const heading = Math.atan2(sign * p.dz, -sign * p.dx), slope = Math.atan(sign * road.profile.grade(s))
    const level = (v) => road.profile.y(road.axis.near(v.x, v.z).s)
    root.position.set(x, y, z)
    root.rotation.set(0.06, heading, -slope, 'YZX')
    lights.sync({ cars: [{ ...car(), x, y, z, heading, slope, roll: -0.07 }] }, 0, { root })
    for (const mesh of [lights.beams, lights.reds]) {
      assert.equal(mesh.count, 4)
      const { position, uv, roadRise } = mesh.geometry.attributes
      assert.equal(new Set(Array.from(uv.array).filter((_, i) => i % 2 === 0)).size, 4)
      for (let i = 0; i < mesh.count; i++) {
        const m = new T.Matrix4()
        mesh.getMatrixAt(i, m)
        const grade = Math.atan2(-m.elements[1], Math.hypot(m.elements[0], m.elements[2]))
        close(grade, slope)
        for (let j = 0; j < 4; j++) {
          const v = new T.Vector3(position.getX(j), 0, 0).applyMatrix4(m)
          v.y += roadRise.array[i * 4 + Math.round(uv.getX(j) * 3)]
          const gap = v.y - level(v)
          assert.ok(Math.abs(gap - (road === bridge ? 0.1 : 0.05)) < 0.002, `s=${s} gap=${gap}`)
        }
      }
    }
    lamp.aim(x, y, z, heading, 260, true, slope)
    close(lamp.light.position.y, level(lamp.light.position) + 0.63)
    close(lamp.light.target.position.y, level(lamp.light.target.position) - 0.6)
  }
  for (const sign of [-1, 1]) {
    for (const s of [65, bridge.start + 170, bridge.end - 175, bridge.end - 55]) check(bridge, s, 4 * sign, sign)
  }
  for (const b of valencia.passes.bores) {
    const [a, c] = b.map.covered
    for (const s of [a - 45, a - 5, c, c + 40]) check(b, s, 1.65, 1)
  }
})

test('by day, tunnel lamps and headlamps illuminate only the covered carriageway', () => {
  const lights = new CarsView(valencia), lamp = new Headlamp(new T.Scene(), valencia)
  const tunnels = new UnderpassView(valencia.passes), scene = new Reflections()
  air.airLamps.value = 0
  for (const b of valencia.passes.bores) {
    const [a, c] = b.map.covered, s = (a + c) / 2, [x, z] = b.place(s, 1.65), y = b.profile.y(s)
    const cars = [{ ...car(), x, y, z }, { ...car(), x, y: 0, z }]
    lights.sync({ cars })
    assert.equal(lights.beams.count, 2)
    assert.equal(lights.fronts.count, 2)
    assert.equal(lights.beams.instanceColor.getX(0), 1)
    lamp.aim(x, y, z, 0, 260, true)
    assert.equal(lamp.light.intensity, 260)
    lamp.aim(x, 0, z, 0, 260, true)
    assert.equal(lamp.light.intensity, 0)
    tunnels.update(x, z, true)
    scene.begin(valencia, x, z, 12, y, b)
    for (const tubes of tunnels.tubes.get(b)) scene.lights(tubes, 0, 17, 5, 4.3, 3.1)
    assert.ok(scene.uniforms.lampCount.value > 0)
    assert.equal(scene.uniforms.wallCount.value, 0)
    for (const light of scene.uniforms.carLamps.value.slice(0, scene.uniforms.lampCount.value)) {
      assert.ok(light.y < 0 && light.y > y + 4)
      assert.ok(b.locate(light.x, light.z))
    }
    lights.sync({ cars: [cars[1]] })
    assert.equal(lights.beams.count, 0)
  }
})

test('the bridge reflects its own luminaires and rejects headlights from the street below', () => {
  const b = valencia.bridge, view = new FlyoverView(b), scene = new Reflections()
  const [x, z] = b.place(350, 4), y = b.level(x, z)
  const lights = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 2)
  lights.setMatrixAt(0, new T.Matrix4().makeTranslation(x, 0.7, z))
  lights.setMatrixAt(1, new T.Matrix4().makeTranslation(x, y + 0.7, z))
  scene.begin(valencia, x, z, 12, y)
  scene.lights(lights, -1, 17, 3, 2.7, 2.15)
  assert.equal(scene.uniforms.lampCount.value, 1)
  close(scene.uniforms.carLamps.value[0].y, y + 0.7)
  view.update(x, z, 1, true)
  scene.lights(view.heads, 0, 23, 6, 3.75, 1.65)
  assert.ok(scene.uniforms.lampCount.value > 1)
  assert.ok(scene.uniforms.carLamps.value.slice(1, scene.uniforms.lampCount.value).every(p => p.y > y + 8))
})
