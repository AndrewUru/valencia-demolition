import './ui/style.css'
import './ui/sector.css'
import './ui/machinery.css'
import { changeTool, instruments } from './ui/fleet.ts'
import { TrackMarks } from './view/track-marks.ts'
import { ExcavatorView } from './view/excavator.ts'
import source from './geo/vara.geojson?raw'
import { sectorFrom } from './geo/sector.ts'
import { sectorPlan } from './ui/plan.ts'
import { aerialView } from './view/aerial.ts'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { GAME as g, DIGGER } from './config.ts'
import { Simulation } from './physics/simulation.ts'
import { Operator } from './view/operator.ts'
import { Machine } from './view/machine.ts'
import { Building } from './view/building.ts'
import { Effects } from './view/effects.ts'
import { daylight } from './view/sky.ts'
import { district } from './view/district.ts'
import { Controls, el } from './ui/controls.ts'
import { AudioFX } from './audio.ts'
import { ARTS_OBJECTIVES } from './mission/arts.ts'
import { hemisfericSite } from './mission/hemisferic.ts'
import { assutModel, assutSite } from './mission/assut.ts'
import { VARA } from './mission/site.ts'
import { artsSite } from './view/arts-site.ts'

async function start() {
  const mission = new URLSearchParams(location.search).get('mission')
  const bridge = mission === 'assut'
  const arts = mission === 'arts' || bridge
  const site = bridge ? assutSite : arts ? hemisfericSite : VARA
  const objectiveName = bridge ? "Puente de l'Assut de l'Or" : 'Hemisfèric'
  const objectives = el('artsObjectives')
  for (const objective of ARTS_OBJECTIVES) {
    const item = document.createElement('li')
    item.textContent = objective.name
    objectives.append(item)
  }
  const view = el('view') as HTMLCanvasElement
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
    document.title = 'València Demolition · ' + objectiveName
    document.querySelector<HTMLElement>('.location')!.textContent = 'CIUDAD DE LAS ARTES Y LAS CIENCIAS · PROTOTIPO'
    el('pauseText').textContent = `Derriba el prototipo: ${objectiveName}. Es una prueba independiente, no el complejo completo. Mantén A o D al llegar al tope del giro para desplazar la grúa de lado.`
    el('returnVara').hidden = false
    el('map').hidden = true
    document.querySelector<HTMLElement>('#progress .reading > span')!.textContent = objectiveName.toUpperCase() + ' · PROTOTIPO'
  }
  const renderer = new T.WebGLRenderer({ canvas: view, antialias: true, alpha: false })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const orbit = new Operator(site.view)
  const followSun = daylight(scene, arts ? 4 : 1)
  if (arts) artsSite(scene, bridge)
  else district(scene, sector)
  await R.init()
  const createSimulation = () => new Simulation(site)
  let sim = createSimulation()
  const building = new Building(scene, sim, bridge ? assutModel().ties : [])
  const machine = new Machine(scene, site.rig)
  const digger = new ExcavatorView(scene)
  const marks = new TrackMarks(scene)
  const effects = new Effects(scene, arts ? 2.6 : 1)
  const audio = new AudioFX()
  const track = document.querySelector<HTMLElement>('.track')!
  const hit = el('hit'),
    aim = el('aim'),
    stats = el('stats')
  const guide = el('guide')
  let lastProgress = -1,
    time = 0,
    frames = 0,
    fps = 0,
    last = 0,
    lag = 0,
    checking = false,
    atSwing = 0
  let moving = true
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
  function reset() {
    const digging = sim.excavator.active
    sim.dispose()
    sim = createSimulation()
    if (digging) sim.selectExcavator(true)
    effects.clear()
    marks.clear()
    building.sync(sim, true)
    orbit.home()
    lag = 0
    controls.clear()
    moving = true
    checking = false
    guide.hidden = true
    controls.notify(arts ? 'Prototipo reconstruido' : 'Edificio reconstruido', 1050)
  }
  function switchMachine() {
    const on = !sim.excavator.active
    sim.selectExcavator(on)
    orbit.select(on)
    machine.show(!on)
    digger.sync(sim.excavator, false)
    changeTool(on, false)
    if (!on) audio.motor(-1, 0)
    moving = true
    checking = false
    guide.hidden = true
    controls.notify(on ? 'Excavadora · Espacio para excavar' : 'Grúa · Espacio para golpear', 1700)
  }
  function aimNext() {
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
    vehicle: switchMachine,
    silence: () => audio.motor(-1, 0),
    camera: () => {
      orbit.changeCamera()
      if (sim.excavator.active) {
        changeTool(true, orbit.inside)
        moving = true
      }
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
  function readout(dt: number) {
    const p = sim.structure.progress
    if (p !== lastProgress) {
      guide.hidden = true
      el('number').textContent = String(p)
      el('fill').style.width = p + '%'
      track.setAttribute('aria-valuenow', String(p))
      if (p === 100)
        controls.notify(
          (arts ? `Prototipo demolido: ${objectiveName} · ` : 'Obra completada · ') +
            sim.crane.strikes +
            ' lanzamientos · ' +
            sim.excavator.strikes +
            ' impactos de cazo',
          6200,
        )
      lastProgress = p
    }
    const c = sim.crane,
      e = sim.excavator
    const timer = e.active ? e.timer : c.timer
    const duration = e.active ? DIGGER.stroke : site.rig.cooldown
    if (e.active) instruments(e)
    if (checking && timer < 0.12) {
      checking = false
      if (p === atSwing && p < 100 && !c.aiming) {
        if (!e.active) guide.hidden = false
        else if (e.timer > 0) controls.notify('Acércate con W o gira la torreta con Q y E', 1900)
      }
    }
    hit.toggleAttribute('disabled', c.aiming || timer > 0)
    hit.classList.toggle('busy', timer > 0)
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
      digDrive = e.active ? controls.digDrive() : undefined
    lag = Math.min(lag + dt * (controls.slow ? g.slow : 1), g.maxSteps * g.step)
    let steps = 0
    while (lag >= g.step) {
      if (controls.hit && (e.active ? e.timer : sim.crane.timer) === 0) swing()
      sim.step(drive, digDrive)
      if (e.active) marks.step(e)
      for (const e of sim.drain()) {
        effects.emit(e)
        audio.impact(e)
      }
      steps++
      lag -= g.step
    }
    if (steps > 0 || moving) {
      if (e.active) {
        digger.sync(e, orbit.inside)
        audio.motor(
          Math.min(
            1,
            Math.abs(e.speed) / DIGGER.maxForward + Math.abs(e.angular) * 0.59 + e.hydraulic * 0.42,
          ),
          e.hydraulic,
        )
      } else machine.sync(sim.crane)
      const speed = sim.crane.ball.linvel()
      if (
        moving ||
        (e.active && (e.toolSpeed > 0 || e.angular !== 0 || e.speed !== 0)) ||
        sim.contacts ||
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
    if (drive.lift || drive.turn) guide.hidden = true
    aim.textContent = e.active
      ? e.blocked
        ? 'Paso bloqueado'
        : e.aligning
          ? 'Alineando…'
          : e.timer > 0
            ? 'Ciclo de excavación'
            : ''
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
    if (arts && followSun(e.active ? e.x - 10 : sim.crane.x - site.rig.machineX - 20))
      renderer.shadowMap.needsUpdate = true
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
