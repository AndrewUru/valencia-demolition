import './ui/style.css'
import './ui/sector.css'
import './ui/machinery.css'
import './ui/start.css'
import { enterScenario } from './ui/start.ts'
import { changeCraft, changeTool, craftInstruments, craneInstruments, hangar, instruments, TOOLS } from './ui/fleet.ts'
import { ArsenalView } from './view/arsenal.ts'
import { attached } from './physics/structure.ts'
import { TrackMarks } from './view/track-marks.ts'
import { ExcavatorView } from './view/excavator.ts'
import source from './geo/vara.geojson?raw'
import { sectorFrom } from './geo/sector.ts'
import { sectorPlan } from './ui/plan.ts'
import { aerialView } from './view/aerial.ts'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { GAME as g, DIGGER } from './config.ts'
import { Simulation, type ToolId } from './physics/simulation.ts'
import { Operator } from './view/operator.ts'
import { Machine } from './view/machine.ts'
import { Building } from './view/building.ts'
import { Effects } from './view/effects.ts'
import { daylight } from './view/sky.ts'
import { district } from './view/district.ts'
import { Controls, el } from './ui/controls.ts'
import { AudioFX } from './audio.ts'
import { ARTS_OBJECTIVES } from './mission/arts.ts'
import complexSource from './geo/arts.json?raw'
import { complexFrom } from './geo/complex.ts'
import gardenSource from './geo/garden.json?raw'
import { gardenFrom } from './geo/garden.ts'
import { toComplex } from './mission/frame.ts'
import { missionState, PLACEMENTS } from './mission/complex.ts'
import { complexScene } from './view/complex.ts'
import { complexPlan } from './ui/complex-plan.ts'
import { VARA } from './mission/site.ts'

async function start() {
  const choice = enterScenario(location.search)
  if (!choice) return
  const { arts } = choice
  let current = choice.index
  let site = arts ? PLACEMENTS[current].site : VARA
  const objectives = el('artsObjectives')
  for (const objective of ARTS_OBJECTIVES) {
    const item = document.createElement('li')
    const modelled = PLACEMENTS.some((p) => p.id === objective.id)
    item.textContent = objective.name + (modelled ? '' : ' · sin modelar')
    objectives.append(item)
  }
  const complex = complexFrom(complexSource)
  // From Vara de Quart the plan opens the mission; inside it, it switches objective.
  let choose = (index: number) => { location.search = '?mission=' + PLACEMENTS[index].id }
  const drawPlan = complexPlan(el('complexPlan'), complex, (index) => choose(index))
  drawPlan(-1, PLACEMENTS.map(() => 0))
  const view = el('view') as HTMLCanvasElement
  if (arts) view.setAttribute('aria-label', 'Ciudad de las Artes y las Ciencias. Arrastra para orbitar y pulsa Espacio para golpear.')
  const sector = sectorFrom(source)
  if (!view.getContext('webgl2', { antialias: true, alpha: false })) {
    if (arts) {
      el('loading').querySelector('small')!.textContent = 'Este prototipo necesita WebGL 2 y aceleración gráfica.'
      return
    }
    sectorPlan(sector, source)
    return
  }
  if (arts) {
    document.title = 'València Demolition · Ciudad de las Artes y las Ciencias'
    document.querySelector<HTMLElement>('.location')!.textContent = 'CIUDAD DE LAS ARTES Y LAS CIENCIAS · EN DESARROLLO'
    el('returnVara').hidden = false
    el('map').hidden = true
    document.querySelector('#menu > small')!.textContent = 'CIUDAD DE LAS ARTES Y LAS CIENCIAS'
    document.querySelector<HTMLElement>('.mission-links')!.hidden = true
    document.querySelector<HTMLDetailsElement>('.next-mission')!.open = true
    el('objective').hidden = el('overall').hidden = false
    el('objectiveHelp').hidden = (el('objectiveHelp').nextElementSibling as HTMLElement).hidden = false
  }
  else document.title = 'València Demolition · Vara de Quart'
  const renderer = new T.WebGLRenderer({ canvas: view, antialias: true, alpha: false })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const orbit = new Operator(site.view)
  const followSun = daylight(scene, arts ? 4 : 1)
  // The active objective stays at the scene origin and the complex moves around it,
  // so physics, machines and camera always work in small local coordinates.
  const surroundings = new T.Group()
  const scenery = arts ? complexScene(complex, gardenFrom(gardenSource)) : undefined
  if (scenery) {
    scene.add(surroundings)
    surroundings.add(scenery.root)
  } else district(scene, sector)
  await R.init()
  const sims = arts ? PLACEMENTS.map((p) => new Simulation(p.site)) : [new Simulation(site)]
  const buildings = arts
    ? PLACEMENTS.map((p, i) => {
        const frame = new T.Group()
        frame.position.set(p.origin[0], 0, p.origin[1])
        frame.rotation.y = p.yaw
        surroundings.add(frame)
        return new Building(frame, sims[i], p.ties)
      })
    : [new Building(scene, sims[0])]
  let sim = sims[current]
  let building = buildings[current]
  function centre() {
    if (!arts) return
    buildings.forEach((b, i) => b.rest(i !== current))
    const { origin, yaw } = PLACEMENTS[current]
    surroundings.rotation.y = -yaw
    surroundings.position.set(-origin[0], 0, -origin[1]).applyAxisAngle(new T.Vector3(0, 1, 0), -yaw)
  }
  centre()
  // Debris of the objective left behind keeps falling for a while.
  let settling = { index: -1, steps: 0 }
  const machine = new Machine(scene, site.rig)
  const digger = new ExcavatorView(scene)
  const arsenal = new ArsenalView(scene)
  const marks = new TrackMarks(scene)
  const effects = new Effects(scene, arts ? 2.6 : 1)
  const audio = new AudioFX()
  const track = document.querySelector<HTMLElement>('.track')!
  const hit = el('hit'),
    aim = el('aim'),
    stats = el('stats')
  const guide = el('guide')
  let lastProgress = -1,
    previousProgress = 0,
    time = 0,
    frames = 0,
    fps = 0,
    last = 0,
    lag = 0,
    checking = false,
    atSwing = 0
  let moving = true
  let shade = 0
  /** Trees give way to whichever machine is working. Both stand on site, so both clear their place. */
  let cleared = ''
  function clear(settled = false) {
    if (!scenery) return
    const at = PLACEMENTS[current], c = sim.crane, e = sim.excavator, a = sim.arsenal
    if (a.craft && a.y < 9) {
      scenery.trees.fell(...toComplex(at, a.x, a.z), a.craft.radius * 1.15)
      return
    }
    if (a.craft) return
    const key = [current, c.x.toFixed(1), c.z.toFixed(1), e.x.toFixed(1), e.z.toFixed(1), e.active].join()
    if (key === cleared) return
    cleared = key
    scenery.trees.fell(...toComplex(at, c.x, c.z), 3.6 * site.rig.chassis, settled ? 9 : 0)
    if (e.active) scenery.trees.fell(...toComplex(at, e.x, e.z), 2.4, settled ? 9 : 0)
  }
  clear(true)
  function resize() {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.setSize(innerWidth, innerHeight, false)
    orbit.fit(innerWidth, innerHeight)
    moving = true
  }
  resize()
  document.addEventListener('visibilitychange', () => {
    last = performance.now()
    frames = 0
    time = 0
    lag = 0
    controls.clear()
    if (document.hidden) audio.motor(-1, 0)
  })
  window.addEventListener('resize', resize)
  function swing() {
    audio.unlock()
    if (sim.arsenal.active) {
      sim.arsenal.trigger()
      return
    }
    if (sim.excavator.active) {
      if (sim.excavator.scoop()) {
        checking = true
        atSwing = sim.structure.progress
      }
      return
    }
    if (sim.crane.swing()) {
      audio.swing()
      checking = true
      atSwing = sim.structure.progress
    }
  }
  function rebuild(index: number) {
    const tool = sims[index].tool
    sims[index].dispose()
    sims[index] = new Simulation(sims[index].site)
    sims[index].select(tool)
    buildings[index].sync(sims[index], true)
    if (index === current) {
      sim = sims[index]
      lock = -1
      if (sim.arsenal.active) orbit.select(false, sim.arsenal)
    }
    if (settling.index === index) settling.index = -1
  }
  function reset() {
    rebuild(current)
    scenery?.trees.replant()
    cleared = ''
    clear(true)
    effects.clear()
    marks.clear()
    lastProgress = -1
    orbit.home()
    lag = 0
    controls.clear()
    moving = true
    checking = false
    guide.hidden = true
    controls.notify(arts ? `${PLACEMENTS[current].name} · reconstruido` : 'Edificio reconstruido', 1050)
  }
  function help() {
    if (arts && sim.tool === 'crane')
      el('pauseText').textContent = `Objetivo actual: ${PLACEMENTS[current].name}. Conduce con W/S y A/D; orienta la torreta con Q/E y la bola con I/K. G coloca la grúa y apunta, si el paso está libre. Pulsa N, o elige en el plano, para cambiar de objetivo.`
  }
  function label() {
    if (!arts) return
    document.querySelector<HTMLElement>('#progress .reading > span')!.textContent = PLACEMENTS[current].short
    el('objectiveName').textContent = PLACEMENTS[(current + 1) % PLACEMENTS.length].name
    help()
  }
  function select(index: number) {
    if (!arts || index === current) return
    const tool = sim.tool
    sim.crane.halt()
    sim.arsenal.halt()
    settling = { index: current, steps: 60 * 12 }
    current = index
    site = PLACEMENTS[index].site
    sim = sims[index]
    building = buildings[index]
    sim.select(tool)
    lock = -1
    if (sim.arsenal.active) orbit.select(false, sim.arsenal)
    centre()
    clear(true)
    orbit.look(site.view)
    effects.clear()
    marks.clear()
    audio.motor(-1, 0)
    controls.clear()
    moving = true
    checking = false
    guide.hidden = true
    lag = 0
    lastProgress = -1
    previousProgress = sim.structure.progress
    label()
    controls.notify(PLACEMENTS[index].name, 1500)
  }
  /** Part followed by the sights after pressing G, until the pointer moves. */
  let lock = -1
  function changeMachine(tool: ToolId) {
    showHangar(false)
    if (tool === sim.tool) return
    sim.select(tool)
    const digging = tool === 'excavator', craft = sim.arsenal.craft
    orbit.select(digging, craft && sim.arsenal)
    machine.show(tool === 'crane')
    digger.sync(sim.excavator, !digging)
    if (craft) changeCraft(craft, false)
    else {
      arsenal.sync(sim.arsenal, 0, false)
      changeTool(digging, false)
    }
    lock = -1
    marks.clear()
    help()
    cleared = ''
    if (tool === 'crane') audio.motor(-1, 0)
    moving = true
    checking = false
    guide.hidden = true
    controls.notify(craft ? `${craft.name} · apunta con el ratón y dispara con Espacio` : digging ? 'Excavadora · Espacio para excavar' : 'Grúa · W/S y A/D para conducir', 2100)
  }
  const showHangar = hangar(changeMachine)
  const reticle = el('reticle'), ray = new T.Raycaster(), spot = new T.Vector2(), world = new T.Vector3()
  /** Point of the site under the pointer, or the part locked with G. */
  function sight() {
    const a = sim.arsenal, craft = a.craft!, p = controls.pointer
    if (p.moved) {
      p.moved = false
      lock = -1
    }
    if (lock >= 0 && !attached(sim.structure.parts[lock])) lockNext()
    if (lock >= 0) a.aim = { ...sim.structure.parts[lock].pos }
    else {
      spot.set((p.x / innerWidth) * 2 - 1, 1 - (p.y / innerHeight) * 2)
      ray.setFromCamera(spot, orbit.camera)
      a.aim = sim.sight(ray.ray.origin, ray.ray.direction, orbit.inside ? 0 : orbit.camera.position.distanceTo(world.set(a.x, a.y, a.z)) + craft.radius)
    }
    world.copy(a.aim as T.Vector3).project(orbit.camera)
    const x = lock >= 0 ? (world.x + 1) * innerWidth / 2 : p.x, y = lock >= 0 ? (1 - world.y) * innerHeight / 2 : p.y
    reticle.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
    reticle.classList.toggle('ready', a.ready && a.reachable)
    reticle.classList.toggle('out', !a.reachable)
    reticle.classList.toggle('locked', lock >= 0)
  }
  function lockNext() {
    lock = sim.nearestTarget()
  }
  function aimNext() {
    if (sim.arsenal.active) {
      lockNext()
      return
    }
    if (sim.excavator.active) {
      sim.excavator.align()
      checking = false
      return
    }
    if (sim.structure.progress === 100) return
    guide.hidden = true
    checking = false
    sim.aim()
  }
  const controls: Controls = new Controls(view, orbit, {
    map: () => { if (!arts) openMap() },
    mapAvailable: !arts,
    vehicle: () => showHangar(undefined, sim.tool),
    pick: (i) => changeMachine(TOOLS[i]),
    special: () => { if (sim.arsenal.active) sim.arsenal.trigger(1) },
    objective: () => select((current + 1) % PLACEMENTS.length),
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
  changeTool(false, false)
  // The survey renders on demand while the physics loop is suspended.
  const openMap = sectorPlan(sector, source, {
    aerial: aerialView(renderer, scene),
    progress: () => sim.structure.progress,
    close: () => {
      controls.leaveMap()
      last = performance.now()
      moving = true
    },
  })
  if (arts) {
    choose = (index) => {
      controls.resume()
      select(index)
    }
    el('rebuildAll').onclick = () => {
      sims.forEach((_, i) => { if (i !== current) rebuild(i) })
      reset()
      controls.resume()
      controls.notify('Misión reconstruida', 1500)
    }
    label()
  }
  function readout(dt: number) {
    const p = sim.structure.progress
    if (p !== lastProgress) {
      const state = arts ? missionState(sims.map((s) => s.structure.parts)) : undefined
      if (state) {
        const pending = ARTS_OBJECTIVES.length - PLACEMENTS.length
        el('overall').textContent = `Modelado: ${state.percent} % · faltan ${pending} objetivos por modelar`
        drawPlan(current, sims.map((s) => s.structure.progress))
      }
      guide.hidden = true
      el('number').textContent = String(p)
      el('fill').style.width = p + '%'
      track.setAttribute('aria-valuenow', String(p))
      if (p === 100 && previousProgress >= 0 && previousProgress < 100)
        controls.notify(
          (arts ? `${state!.percent === 100 ? 'Objetivos modelados demolidos' : PLACEMENTS[current].name + ' demolido'} · ` : 'Obra completada · ') +
            sim.crane.strikes +
            ' lanzamientos · ' +
            sim.excavator.strikes +
            ' impactos de cazo' + (sim.arsenal.count ? ` · ${sim.arsenal.count} disparos` : ''),
          6200,
        )
      lastProgress = p
      previousProgress = p
    }
    const c = sim.crane,
      e = sim.excavator
    const a = sim.arsenal
    const timer = a.craft ? a.timers[0] : e.active ? e.timer : c.timer
    const duration = a.craft ? a.craft.weapons[0].cooldown : e.active ? DIGGER.stroke : site.rig.cooldown
    if (a.craft) craftInstruments(a)
    else if (e.active) instruments(e)
    else craneInstruments(c)
    if (checking && timer < 0.12) {
      checking = false
      if (p === atSwing && p < 100 && !c.aiming) {
        if (!e.active) guide.hidden = false
        else if (e.timer > 0) controls.notify('Acércate con W o gira la torreta con Q y E', 1900)
      }
    }
    hit.toggleAttribute('disabled', !a.craft && (c.aiming || timer > 0))
    hit.classList.toggle('busy', timer > 0 && duration > 0.5)
    hit.style.setProperty('--ready', timer > 0 ? 100 * (1 - timer / duration) + '%' : '0%')
    frames++
    time += dt
    if (time >= 0.55) {
      fps = Math.round(frames / time)
      el('fps').textContent = String(fps)
      if (!stats.hidden) {
        const r = renderer.info.render,
          m = renderer.info.memory
        stats.textContent = [
          'FPS            ' + fps + '  /  ' + ((time * 1000) / frames).toFixed(1) + ' ms',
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
      frames = 0
    }
  }
  function frame(now: number) {
    requestAnimationFrame(frame)
    const real = (now - last) / 1000 || 0.016
    last = now
    if (document.hidden || controls.paused || controls.exploring) return
    const dt = Math.min(0.09, real),
      drive = controls.drive(),
      e = sim.excavator,
      digDrive = e.active ? controls.digDrive() : undefined,
      pilot = sim.arsenal.active ? controls.pilot() : undefined
    if (pilot) sight()
    lag = Math.min(lag + dt * (controls.slow ? g.slow : 1), g.maxSteps * g.step)
    let steps = 0
    while (lag >= g.step) {
      if (controls.hit && !pilot && (e.active ? e.timer : sim.crane.timer) === 0) swing()
      sim.step(drive, digDrive, pilot)
      for (const w of sim.arsenal.fired) audio.fire(w)
      if (pilot) {
        const id = sim.arsenal.craft!.id
        if (id === 'tank' || id === 'turret') marks.step(sim.arsenal, 0.9)
      } else if (e.active) marks.step(e)
      else marks.step(sim.crane, site.rig.chassis)
      for (const e of sim.drain()) {
        effects.emit(e)
        audio.impact(e)
      }
      steps++
      lag -= g.step
      if (settling.index >= 0 && settling.steps-- > 0) {
        sims[settling.index].step()
        sims[settling.index].drain()
      }
    }
    if (settling.index >= 0 && steps > 0) {
      buildings[settling.index].sync(sims[settling.index])
      if (settling.steps <= 0) {
        buildings[settling.index].rest(true)
        settling.index = -1
      }
    }
    if (steps > 0 || moving) {
      if (pilot) {
        const a = sim.arsenal
        arsenal.sync(a, steps * g.step, orbit.inside)
        const load = Math.min(1, Math.abs(a.speed) / a.craft!.speed + Math.abs(a.angular) * 0.4)
        audio.motor(a.craft!.mode === 'ground' ? load : 0.55 + load * 0.45, a.craft!.mode === 'ground' ? 0 : 0.35)
      } else if (e.active) {
        digger.sync(e, orbit.inside)
        audio.motor(
          Math.min(
            1,
            Math.abs(e.speed) / DIGGER.maxForward + Math.abs(e.angular) * 0.59 + e.hydraulic * 0.42,
          ),
          e.hydraulic,
        )
      } else {
        machine.sync(sim.crane)
        const c = sim.crane
        const hydraulic = Math.abs(drive.turn) + Math.abs(drive.lift)
        audio.motor(Math.min(1, Math.abs(c.speed) / 3.1 + Math.abs(c.angular) * 0.59 + hydraulic * 0.42), hydraulic)
      }
      const speed = sim.crane.ball.linvel()
      if (
        moving ||
        // War machines never rest: their shadow follows a few times a second, not at every frame.
        (pilot && shade++ % 5 === 0) ||
        (e.active && (e.toolSpeed > 0 || e.angular !== 0 || e.speed !== 0)) ||
        sim.crane.speed !== 0 || sim.crane.angular !== 0 ||
        (sim.contacts && !pilot) ||
        drive.turn ||
        drive.lift ||
        sim.crane.aiming ||
        sim.crane.timer ||
        Math.hypot(speed.x, speed.y, speed.z) > 0.002
      )
        renderer.shadowMap.needsUpdate = true
      if (sim.contacts || moving) building.sync(sim)
      effects.update(steps * g.step, view.height)
      moving = false
    }
    if (drive.lift || drive.turn || drive.throttle || drive.steer) guide.hidden = true
    const a = sim.arsenal
    aim.textContent = pilot
      ? a.blocked ? (a.craft!.mode === 'jet' ? 'Límite de la zona · virando' : 'Paso bloqueado')
        : !a.reachable && !orbit.inside ? 'Fuera del arco de tiro · gira o aléjate' : ''
      : e.active
      ? e.blocked
        ? 'Paso bloqueado'
        : e.aligning
          ? 'Alineando…'
          : e.timer > 0
            ? 'Ciclo de excavación'
            : ''
      : sim.crane.blocked
        ? 'Paso bloqueado · maniobra con W/S y A/D'
        : sim.crane.aiming
        ? sim.structure.progress === 100
          ? 'Recogiendo cable…'
          : 'Apuntando…'
        : drive.lift || drive.turn
          ? 'Cable ' +
            sim.crane.length.toFixed(1) +
            ' m   ·   Giro ' +
            Math.round((sim.crane.angle * 180) / Math.PI) +
            '°'
          : ''
    if (pilot ? followSun(a.x - (arts ? 20 : 4), a.z) : followSun(e.active ? e.x - 10 : sim.crane.x - site.rig.machineX - (arts ? 20 : 0), e.active ? e.z : sim.crane.z))
      renderer.shadowMap.needsUpdate = true
    clear()
    scenery?.flow(dt)
    if (scenery?.trees.update(dt) && !pilot) renderer.shadowMap.needsUpdate = true
    orbit.update(dt, effects.shake, e, sim.standingEdge, sim.crane)
    renderer.render(scene, orbit.camera)
    readout(real)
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
