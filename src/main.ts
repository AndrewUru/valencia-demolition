import './ui/style.css'
import './ui/machinery.css'
import './ui/start.css'
import './ui/map.css'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { GAME as g, DIGGER, type Point } from './config.ts'
import { AudioFX } from './audio.ts'
import complexSource from './geo/arts.json?raw'
import citySource from './geo/city.json?raw'
import gardenSource from './geo/garden.json?raw'
import { cityFrom, solids } from './geo/city.ts'
import { complexFrom } from './geo/complex.ts'
import { gardenFrom } from './geo/garden.ts'
import { toComplex } from './mission/frame.ts'
import { PLACEMENTS } from './mission/landmarks.ts'
import { World } from './mission/world.ts'
import type { Simulation, ToolId } from './physics/simulation.ts'
import { attached } from './physics/structure.ts'
import { Town } from './physics/town.ts'
import { Controls, el } from './ui/controls.ts'
import { changeCraft, changeTool, craftInstruments, craneInstruments, hangar, instruments, TOOLS } from './ui/fleet.ts'
import { CityMap } from './ui/map.ts'
import { enter } from './ui/start.ts'
import { ArsenalView } from './view/arsenal.ts'
import { Beacon } from './view/beacon.ts'
import { Building } from './view/building.ts'
import { CityView } from './view/city.ts'
import { complexScene } from './view/complex.ts'
import { Effects } from './view/effects.ts'
import { ExcavatorView } from './view/excavator.ts'
import { Machine } from './view/machine.ts'
import { Operator } from './view/operator.ts'
import { focus } from './view/reveal.ts'
import { daylight } from './view/sky.ts'
import { TrackMarks } from './view/track-marks.ts'

/** Metres from a landmark within which it counts as the place of work. */
const SITE = 90

async function start() {
  const first = enter(location.search)
  if (first === undefined) return
  const view = el('view') as HTMLCanvasElement
  if (!view.getContext('webgl2', { antialias: true, alpha: false })) {
    el('loading').querySelector('small')!.textContent = 'Este juego necesita WebGL 2 y aceleración gráfica.'
    return
  }
  const complex = complexFrom(complexSource), garden = gardenFrom(gardenSource), city = cityFrom(citySource)
  const renderer = new T.WebGLRenderer({ canvas: view, antialias: true, alpha: false })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  await R.init()
  const world = new World(new Town({ bounds: city.bounds, blocks: [...city.blocks, ...solids(complex)] }), first)

  const scene = new T.Scene()
  const sky = daylight(scene)
  const scenery = complexScene(complex, garden)
  const streets = new CityView(city)
  scene.add(scenery.floor, scenery.root, streets.group)
  const frames = PLACEMENTS.map((p) => {
    const frame = new T.Group()
    frame.position.set(p.origin[0], 0, p.origin[1])
    frame.rotation.y = p.yaw
    scene.add(frame)
    return frame
  })
  const buildings = frames.map((frame, i) => new Building(frame, world.sims[i], PLACEMENTS[i].ties))
  // The map stays put. Machines and cameras work in the frame of the landmark in charge.
  const stage = new T.Group()
  scene.add(stage)
  const lens = new T.PerspectiveCamera()
  lens.matrixAutoUpdate = false
  let sim = world.sim
  const orbit = new Operator(world.place.site.view)
  const machine = new Machine(stage, world.place.site.rig)
  const digger = new ExcavatorView(stage)
  const arsenal = new ArsenalView(stage)
  const marks = new TrackMarks(scene)
  const effects = new Effects(scene, 2.6)
  const beacon = new Beacon(scene)
  const audio = new AudioFX()
  const track = document.querySelector<HTMLElement>('.track')!
  const hit = el('hit'), aim = el('aim'), stats = el('stats'), guide = el('guide')
  Object.assign(window, { dbg: { scene, streets, frames, scenery, renderer, orbit, world } })
  let lastProgress = '', time = 0, count = 0, fps = 0, last = 0, lag = 0, checking = false, atSwing = 0, moving = true, shade = 0
  /** Landmark chosen as destination, or none. */
  let goal = -1

  /** Walls between the machine and the camera, in the coordinates of the stage. */
  const from = new T.Vector3(), way = new T.Vector3()
  orbit.sees = (a, b) => {
    from.copy(a as T.Vector3).applyMatrix4(stage.matrixWorld)
    way.copy(b as T.Vector3).applyMatrix4(stage.matrixWorld).sub(from)
    const l = way.length()
    return world.town.ray(from, way.divideScalar(l), l) === undefined
  }
  function enterFrame() {
    sim = world.sim
    const frame = frames[world.current]
    stage.position.copy(frame.position)
    stage.rotation.copy(frame.rotation)
    stage.updateMatrixWorld(true)
    buildings.forEach((b, i) => b.rest(world.resting(i)))
  }
  function shoot() {
    const camera = orbit.camera
    camera.updateMatrixWorld()
    lens.projectionMatrix.copy(camera.projectionMatrix)
    lens.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    lens.near = camera.near
    lens.far = camera.far
    lens.matrix.multiplyMatrices(stage.matrixWorld, camera.matrixWorld)
    lens.matrix.decompose(lens.position, lens.quaternion, lens.scale)
    lens.updateMatrixWorld(true)
    sky.around(lens.position)
    const { x, z } = world.driver, a = sim.arsenal
    // Trees open up in front of the machine, but not in front of a cockpit.
    from.set(x, a.craft?.mode === 'hover' ? a.y : 2.5, z).applyMatrix4(lens.matrixWorldInverse)
    focus.value.set(from.x, from.y, from.z, orbit.inside ? 0 : a.craft ? a.craft.radius * 1.3 : sim.excavator.active ? 4 : 9)
    scenery.root.visible = Math.hypot(x - 80, z + 60) < 2100
    frames.forEach((f, i) => { f.visible = world.distance(i, lens.position.x, lens.position.z) < 1500 })
  }
  /** Trees give way to whichever machine is working. */
  let cleared = ''
  function clear(settled = false) {
    const { x, z } = world.driver, a = sim.arsenal
    if (a.craft && a.y > 9) return
    const reach = a.craft ? a.craft.radius * 1.15 : sim.excavator.active ? 2.4 : 3.6 * sim.site.rig.chassis
    const key = [x.toFixed(1), z.toFixed(1), sim.tool].join()
    if (key === cleared) return
    cleared = key
    if (Math.abs(x) < 1700 && Math.abs(z) < 1200) scenery.trees.fell(x, z, reach, settled ? 9 : 0)
    if (streets.fell(x, z, reach)) renderer.shadowMap.needsUpdate = true
  }
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setSize(innerWidth, innerHeight, false)
    orbit.fit(innerWidth, innerHeight)
    moving = true
  }
  function swing() {
    audio.unlock()
    if (sim.arsenal.active) {
      sim.arsenal.trigger()
      return
    }
    if (sim.excavator.active ? sim.excavator.scoop() : sim.crane.swing()) {
      if (!sim.excavator.active) audio.swing()
      checking = world.distance(world.current, world.driver.x, world.driver.z) < SITE
      atSwing = sim.structure.progress
    }
  }
  /** After any jump, start again without easing, marks or pending help. */
  function settle() {
    enterFrame()
    lock = -1
    cleared = ''
    clear(true)
    marks.clear()
    controls.clear()
    moving = true
    checking = false
    guide.hidden = true
    lag = 0
    lastProgress = ''
  }
  function rebuild(index: number) {
    world.rebuild(index)
    buildings[index].sync(world.sims[index], true)
  }
  function reset() {
    const near = world.distance(world.current, world.driver.x, world.driver.z) < SITE
    rebuild(world.current)
    // Beside the building, go back to the starting position as well.
    if (near) world.travel(world.current)
    scenery.trees.replant()
    effects.clear()
    orbit.look(world.place.site.view)
    if (sim.tool !== 'crane') orbit.select(sim.tool === 'excavator', world.sim.arsenal.craft && world.sim.arsenal)
    settle()
    controls.notify(`${world.place.name} · reconstruido`, 1050)
  }
  function travel(index: number) {
    world.travel(index)
    effects.clear()
    audio.motor(-1, 0)
    orbit.look(world.place.site.view)
    if (sim.tool !== 'crane') orbit.select(sim.tool === 'excavator', world.sim.arsenal.craft && world.sim.arsenal)
    settle()
    const { x, z } = world.driver
    streets.update(x, z, true)
    if (goal === index) destine(-1)
    controls.notify(world.place.name, 1500)
  }
  function destine(index: number) {
    goal = index
    el('objectiveName').textContent = goal < 0 ? 'Elegir destino' : PLACEMENTS[goal].name
    el('travel').hidden = goal < 0
    beacon.show(goal < 0 ? undefined : middles[goal])
    showGoal()
  }
  const middles = PLACEMENTS.map((p, i) => {
    const parts = world.sims[i].structure.parts, mean = (f: (q: Point) => number) => parts.reduce((n, q) => n + f(q.pos), 0) / parts.length
    return toComplex(p, mean((q) => q.x), mean((q) => q.z))
  })
  function showGoal() {
    const { x, z } = world.driver, text = goal < 0 ? 'Pulsa N o abre el mapa (M)' : distance(world.distance(goal, x, z))
    if (el('goalDistance').textContent !== text) el('goalDistance').textContent = text
  }
  const distance = (m: number) => (m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km')
  /** Part followed by the sights after pressing G, until the pointer moves. */
  let lock = -1
  function changeMachine(tool: ToolId) {
    showHangar(false)
    if (tool === sim.tool) return
    world.swap(tool)
    const digging = tool === 'excavator', craft = sim.arsenal.craft
    orbit.select(digging, craft && sim.arsenal)
    machine.show(tool === 'crane')
    digger.sync(sim.excavator, !digging)
    if (craft) changeCraft(craft, false)
    else {
      arsenal.sync(sim.arsenal, 0, false)
      changeTool(digging, false)
    }
    settle()
    if (tool === 'crane') audio.motor(-1, 0)
    controls.notify(craft ? `${craft.name} · apunta con el ratón y dispara con Espacio` : digging ? 'Excavadora · Espacio para excavar' : 'Grúa · W/S y A/D para conducir', 2100)
  }
  const showHangar = hangar(changeMachine)
  const reticle = el('reticle'), ray = new T.Raycaster(), spot = new T.Vector2(), seen = new T.Vector3()
  /** Point of the site under the pointer, or the part locked with G. */
  function sight() {
    const a = sim.arsenal, craft = a.craft!, p = controls.pointer
    if (p.moved) {
      p.moved = false
      lock = -1
    }
    if (lock >= 0 && !attached(sim.structure.parts[lock])) lock = sim.nearestTarget()
    if (lock >= 0) a.aim = { ...sim.structure.parts[lock].pos }
    else {
      spot.set((p.x / innerWidth) * 2 - 1, 1 - (p.y / innerHeight) * 2)
      ray.setFromCamera(spot, orbit.camera)
      a.aim = sim.sight(ray.ray.origin, ray.ray.direction, orbit.inside ? 0 : orbit.camera.position.distanceTo(seen.set(a.x, a.y, a.z)) + craft.radius)
    }
    seen.copy(a.aim as T.Vector3).project(orbit.camera)
    const x = lock >= 0 ? (seen.x + 1) * innerWidth / 2 : p.x, y = lock >= 0 ? (1 - seen.y) * innerHeight / 2 : p.y
    reticle.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
    reticle.classList.toggle('ready', a.ready && a.reachable)
    reticle.classList.toggle('out', !a.reachable)
    reticle.classList.toggle('locked', lock >= 0)
  }
  function aimNext() {
    const { x, z } = world.driver
    if (sim.excavator.active) {
      sim.excavator.align()
      checking = false
      return
    }
    if (sim.structure.progress === 100) return
    if (world.distance(world.current, x, z) > (sim.arsenal.active ? 400 : SITE)) {
      controls.notify('Acércate a un monumento para apuntar · M abre el mapa', 2300)
      return
    }
    if (sim.arsenal.active) {
      lock = sim.nearestTarget()
      return
    }
    guide.hidden = true
    checking = false
    sim.aim()
  }
  const controls: Controls = new Controls(view, orbit, {
    map: () => map.open(goal),
    vehicle: () => showHangar(undefined, sim.tool),
    pick: (i) => { if (TOOLS[i]) changeMachine(TOOLS[i]) },
    special: () => { if (sim.arsenal.active) sim.arsenal.trigger(1) },
    objective: () => {
      const order = PLACEMENTS.map((_, i) => i).sort((a, b) => a - b), next = (goal < 0 ? world.current : goal) + 1
      destine(order[next % order.length])
    },
    travel: () => { if (goal >= 0) travel(goal) },
    silence: () => audio.motor(-1, 0),
    camera: () => {
      orbit.changeCamera()
      if (sim.excavator.active) changeTool(true, orbit.inside)
      if (sim.arsenal.craft) changeCraft(sim.arsenal.craft, orbit.inside)
      moving = true
    },
    swing,
    reset,
    guide: aimNext,
    unlock: () => audio.unlock(),
    audio: () => {
      audio.toggle()
      return audio.enabled
    },
  })
  const back = () => {
    controls.leaveMap()
    last = performance.now()
    moving = true
  }
  const map = new CityMap(city, complex, garden, world, {
    close: back,
    choose: (i) => { back(); destine(i) },
    travel: (i) => { back(); travel(i) },
  })
  el('mini').onclick = () => el('map').click()
  el('rebuildAll').onclick = () => {
    world.sims.forEach((_, i) => { if (i !== world.current) rebuild(i) })
    reset()
    controls.resume()
    controls.notify('Ciudad reconstruida', 1500)
  }
  changeTool(false, false)
  resize()
  settle()
  destine(-1)
  {
    const { x, z } = world.driver
    streets.update(x, z, true)
    orbit.update(0, 0, sim.excavator, sim.standingEdge, sim.crane, false)
    shoot()
    arsenal.prepare(sim.arsenal, scene, renderer, lens)
  }
  document.addEventListener('visibilitychange', () => {
    last = performance.now()
    count = time = lag = 0
    controls.clear()
    if (document.hidden) audio.motor(-1, 0)
  })
  window.addEventListener('resize', resize)

  function readout(dt: number, near: boolean) {
    const p = sim.structure.progress, percent = world.percent, state = [world.current, p, percent].join()
    if (state !== lastProgress) {
      const [index, before] = lastProgress.split(',').map(Number)
      guide.hidden = true
      document.querySelector<HTMLElement>('#progress .reading > span')!.textContent = world.place.short
      el('overall').textContent = `Ciudad: ${percent} % · ${world.sims.filter((s) => s.structure.progress === 100).length} de ${PLACEMENTS.length} demolidos`
      el('number').textContent = String(p)
      el('fill').style.width = p + '%'
      track.setAttribute('aria-valuenow', String(p))
      if (p === 100 && lastProgress && index === world.current && before < 100)
        controls.notify(world.sims.every((s) => s.structure.progress === 100) ? 'Todos los monumentos demolidos' : `${world.place.name} demolido · N marca el siguiente destino`, 6200)
      lastProgress = state
    }
    const c = sim.crane, e = sim.excavator, a = sim.arsenal
    const timer = a.craft ? a.timers[0] : e.active ? e.timer : c.timer
    const duration = a.craft ? a.craft.weapons[0].cooldown : e.active ? DIGGER.stroke : sim.site.rig.cooldown
    if (a.craft) craftInstruments(a)
    else if (e.active) instruments(e)
    else craneInstruments(c)
    if (checking && timer < 0.12) {
      checking = false
      if (near && p === atSwing && p < 100 && !c.aiming) {
        if (!e.active) guide.hidden = false
        else if (e.timer > 0) controls.notify('Acércate con W o gira la torreta con Q y E', 1900)
      }
    }
    hit.toggleAttribute('disabled', !a.craft && (c.aiming || timer > 0))
    hit.classList.toggle('busy', timer > 0 && duration > 0.5)
    hit.style.setProperty('--ready', timer > 0 ? 100 * (1 - timer / duration) + '%' : '0%')
    count++
    time += dt
    if (time >= 0.55) {
      fps = Math.round(count / time)
      el('fps').textContent = String(fps)
      if (!stats.hidden) {
        const r = renderer.info.render, m = renderer.info.memory
        stats.textContent = [
          'FPS            ' + fps + '  /  ' + ((time * 1000) / count).toFixed(1) + ' ms',
          'Llamadas       ' + r.calls,
          'Triángulos     ' + r.triangles,
          'Cuerpos        ' + sim.world.bodies.len(),
          'Partículas     ' + effects.active,
          'Geometrías     ' + m.geometries,
          'Texturas       ' + m.textures,
          'Cable          ' + c.length.toFixed(1) + ' m',
          'Lanzamientos   ' + c.strikes,
          'Impactos cazo  ' + e.strikes,
        ].join('\n')
      }
      time = 0
      count = 0
    }
  }
  /** Dust and noise of a landmark, moved to the map. */
  function release(source: Simulation, index: number) {
    for (const burst of source.drain()) {
      const at = frames[index].localToWorld(new T.Vector3().copy(burst.at as T.Vector3))
      effects.emit({ ...burst, at })
      audio.impact(burst)
    }
  }
  const eye = { x: 0, z: 0 }
  let blink = 0
  function frame(now: number) {
    requestAnimationFrame(frame)
    const real = (now - last) / 1000 || 0.016
    last = now
    if (document.hidden || controls.paused || controls.exploring) return
    const dt = Math.min(0.09, real)
    const drive = controls.drive(), digDrive = sim.excavator.active ? controls.digDrive() : undefined, pilot = sim.arsenal.active ? controls.pilot() : undefined
    if (pilot) sight()
    lag = Math.min(lag + dt * (controls.slow ? g.slow : 1), g.maxSteps * g.step)
    let steps = 0
    const ruins = new Set<number>()
    while (lag >= g.step) {
      const e = sim.excavator
      if (controls.hit && !pilot && (e.active ? e.timer : sim.crane.timer) === 0) swing()
      sim.step(drive, digDrive, pilot)
      for (const w of sim.arsenal.fired) audio.fire(w)
      const d = world.driver, a = sim.arsenal
      const print = (m: { leftTrack: number; rightTrack: number }, scale?: number) =>
        marks.step({ x: d.x, z: d.z, heading: d.heading, leftTrack: m.leftTrack, rightTrack: m.rightTrack }, scale)
      if (pilot) { if (a.craft!.mode === 'ground') print(a, 0.9) }
      else if (e.active) print(e)
      else print(sim.crane, sim.site.rig.chassis)
      release(sim, world.current)
      for (const i of world.settle()) {
        ruins.add(i)
        release(world.sims[i], i)
      }
      steps++
      lag -= g.step
      const passed = world.roam()
      if (passed) {
        // The view crosses with the machine, so the change of frame goes unnoticed.
        orbit.shift(passed.move, passed.turn, world.place.site.view, world.sim.arsenal.craft && world.sim.arsenal)
        enterFrame()
        lock = -1
        checking = false
        moving = true
        lastProgress = ''
      }
    }
    for (const i of ruins) {
      buildings[i].sync(world.sims[i])
      buildings[i].rest(world.resting(i))
    }
    const c = sim.crane, e = sim.excavator, a = sim.arsenal, { x, z, heading } = world.driver
    const near = world.distance(world.current, x, z) < SITE
    if (steps > 0 || moving) {
      if (pilot) {
        arsenal.sync(a, steps * g.step, orbit.inside)
        const load = Math.min(1, Math.abs(a.speed) / a.craft!.speed + Math.abs(a.angular) * 0.4)
        audio.motor(a.craft!.mode === 'ground' ? load : 0.55 + load * 0.45, a.craft!.mode === 'ground' ? 0 : 0.35)
      } else if (e.active) {
        digger.sync(e, orbit.inside)
        audio.motor(Math.min(1, Math.abs(e.speed) / DIGGER.maxForward + Math.abs(e.angular) * 0.59 + e.hydraulic * 0.42), e.hydraulic)
      } else {
        machine.sync(c)
        const hydraulic = Math.abs(drive.turn) + Math.abs(drive.lift)
        audio.motor(Math.min(1, Math.abs(c.speed) / 3.1 + Math.abs(c.angular) * 0.59 + hydraulic * 0.42), hydraulic)
      }
      const speed = c.ball.linvel()
      const busy = e.active ? e.toolSpeed > 0 || e.angular !== 0 || e.speed !== 0
        : c.speed !== 0 || c.angular !== 0 || drive.turn || drive.lift || c.aiming || c.timer || Math.hypot(speed.x, speed.y, speed.z) > 0.002
      // Close to the work every frame counts. On the road, or with machines that never rest, a few times a second.
      if (moving || (pilot || !near ? shade++ % 5 === 0 : busy || sim.contacts)) renderer.shadowMap.needsUpdate = true
      if (sim.contacts || moving) buildings[world.current].sync(sim, false)
      effects.update(steps * g.step, view.height)
      moving = false
    }
    if (drive.lift || drive.turn || drive.throttle || drive.steer) guide.hidden = true
    aim.textContent = pilot
      ? a.blocked ? 'Paso bloqueado'
        : !a.reachable && !orbit.inside ? 'Fuera del arco de tiro · gira o aléjate' : ''
      : e.active
        ? e.blocked ? 'Paso bloqueado' : e.aligning ? 'Alineando…' : e.timer > 0 ? 'Ciclo de excavación' : ''
        : c.blocked ? 'Paso bloqueado · maniobra con W/S y A/D'
          : c.aiming ? sim.structure.progress === 100 ? 'Recogiendo cable…' : 'Apuntando…'
            : drive.lift || drive.turn ? `Cable ${c.length.toFixed(1)} m   ·   Giro ${Math.round((c.angle * 180) / Math.PI)}°` : ''
    const ahead = pilot ? 20 : e.active ? 10 : near ? sim.site.rig.machineX + 20 : 15
    if (sky.follow(x - Math.cos(heading) * ahead, z + Math.sin(heading) * ahead)) renderer.shadowMap.needsUpdate = true
    clear()
    // New ground appears a tile at a time, starting with the nearest.
    if (Math.hypot(x - eye.x, z - eye.z) > 20 || blink) {
      blink = Number(streets.update(x, z))
      eye.x = x; eye.z = z
    }
    scenery.flow(dt)
    if (scenery.trees.update(dt) && !pilot) renderer.shadowMap.needsUpdate = true
    orbit.update(dt, effects.shake, e, sim.standingEdge, c, !near)
    shoot()
    beacon.update(now, lens.position)
    renderer.render(scene, lens)
    map.mini(now, goal, goal < 0 ? undefined : middles[goal])
    showGoal()
    if (goal >= 0 && world.distance(goal, x, z) < 45) {
      controls.notify(`Has llegado: ${PLACEMENTS[goal].name}`, 2600)
      destine(-1)
    }
    readout(real, near)
  }
  requestAnimationFrame((now) => {
    last = now
    frame(now)
    el('loading').hidden = true
    el('hud').hidden = false
  })
}
start().catch((e) => {
  console.error(e)
  el('loading').querySelector('small')!.textContent = 'No se ha podido abrir el juego. ' + String(e.message)
})
