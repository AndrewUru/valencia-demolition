import './ui/style.css'
import './ui/machinery.css'
import './ui/start.css'
import './ui/map.css'
import './ui/ride.css'
import './ui/story.css'
import './ui/pocket.css'
import * as T from 'three'
import R from '@dimforge/rapier3d-compat'
import { GAME as g, DIGGER, type Point } from './config.ts'
import { AudioFX } from './audio.ts'
import complexSource from './geo/arts.json?raw'
import citySource from './geo/city.json?raw'
import gardenSource from './geo/garden.json?raw'
import riverSource from './geo/river.json?raw'
import roadSource from './geo/roads.json?raw'
import railSource from './geo/rail.json?raw'
import underpassSource from './geo/underpasses.json?raw'
import { cityFrom, solids } from './geo/city.ts'
import { complexFrom } from './geo/complex.ts'
import { gardenFrom } from './geo/garden.ts'
import { contains, type XY } from './geo/projection.ts'
import { piers, riverFrom, sink } from './geo/river.ts'
import { railFrom } from './geo/rail.ts'
import { carve, underpassesFrom, type Bore } from './geo/underpass.ts'
import { apart } from './geo/profile.ts'
import { detailFrom, roadsFrom } from './geo/roads.ts'
import { toComplex, toLocal } from './mission/frame.ts'
import { MOATS, PITS, PLACEMENTS } from './mission/landmarks.ts'
import { fronts, OBSTACLES, planted } from './mission/plaza.ts'
import { QUARTER, QUARTER_OBSTACLES, vacate, within } from './mission/quarter.ts'
import { CAR_START, CARS, giorgetaStart, gransViesStart, SPOTS } from './mission/spots.ts'
import { World } from './mission/world.ts'
import type { Simulation, ToolId } from './physics/simulation.ts'
import { attached } from './physics/structure.ts'
import { Town } from './physics/town.ts'
import { onRails, platforms, PLATFORM, portals } from './rail/lay.ts'
import { Railway, type Barrier } from './rail/railway.ts'
import { board, boardable, Ride, type Call } from './rail/ride.ts'
import { Network, Path } from './traffic/network.ts'
import { Career } from './story/career.ts'
import { forget, prefer, prefs, recall, remember } from './story/memory.ts'
import { cityOf } from './story/places.ts'
import { Police } from './traffic/police.ts'
import { Signals } from './traffic/signals.ts'
import { discs, Traffic } from './traffic/traffic.ts'
import { Controls, el } from './ui/controls.ts'
import { changeCraft, changeTool, carInstruments, craftInstruments, craneInstruments, hangar, instruments, TOOLS } from './ui/fleet.ts'
import { CityMap } from './ui/map.ts'
import { RidePanel } from './ui/ride.ts'
import { enter } from './ui/start.ts'
import { StoryPanel } from './ui/story.ts'
import { ArsenalView } from './view/arsenal.ts'
import { Beacon } from './view/beacon.ts'
import { Building } from './view/building.ts'
import { CarsView, Guide, RoadsDebug } from './view/cars.ts'
import { SignalsView } from './view/signals.ts'
import { CityView } from './view/city.ts'
import { RoadDetail } from './view/road-detail.ts'
import { riverScene } from './view/river.ts'
import { complexScene } from './view/complex.ts'
import { Effects } from './view/effects.ts'
import { ExcavatorView } from './view/excavator.ts'
import { Machine } from './view/machine.ts'
import { Operator } from './view/operator.ts'
import { PlazaView } from './view/plaza.ts'
import { QuarterView } from './view/quarter.ts'
import { BELOW, TracksView, TrainsView } from './view/rail.ts'
import { TunnelView } from './view/tunnel.ts'
import { focus } from './view/reveal.ts'
import { fronted } from './view/facades.ts'
import { air, HOURS, setGlow } from './view/air.ts'
import { BalconiesView } from './view/balconies.ts'
import { blow } from './view/leaves.ts'
import { Finish } from './view/finish.ts'
import { CastView } from './view/cast.ts'
import { Occlusion } from './view/occlusion.ts'
import { Headlamp, lampPower, LampsView, lightRoad } from './view/lamps.ts'
import { reflections } from './view/reflections.ts'
import { LEVELS, Pace, type Level } from './view/quality.ts'
import { daylight, EXPOSURE } from './view/sky.ts'
import { FlyoverView } from './view/flyover.ts'
import { UnderpassView } from './view/underpass.ts'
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
  const complex = complexFrom(complexSource), garden = gardenFrom(gardenSource), river = riverFrom(riverSource), city = sink(vacate(cityFrom(citySource)), river)
  const dry = (p: XY) => !PITS.some((q) => contains(q.closed, p))
  city.trees = city.trees.filter((p) => dry(p) && !planted(p))
  const square = [...fronts(city), ...fronts(city, QUARTER)]
  const railMap = railFrom(railSource), railway = new Railway(railMap), passes = underpassesFrom(underpassSource), net = new Network(passes.bind(roadsFrom(roadSource))).learn(detailFrom(roadSource))
  const lane = (x: number, z: number) => [...net.around(x, z, 6)].some((l) => l.path.near(x, z).d < 4.4)
  const mouths = portals(railway.routes, lane), decks = platforms(railMap).map(({ ring }) => ({ seed: 0, height: PLATFORM, ring }))
  const renderer = new T.WebGLRenderer({ canvas: view, antialias: true, alpha: false })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = EXPOSURE
  renderer.shadowMap.enabled = true
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.type = T.PCFShadowMap
  await R.init()
  const world = new World(new Town({ river, passes, bridge: net.bridge, bounds: city.bounds, blocks: [...city.blocks, ...solids(complex), ...piers(river), ...MOATS, ...OBSTACLES, ...QUARTER_OBSTACLES, ...decks, ...mouths.flatMap((m) => m.blocks)] }), first)

  const asked = new URLSearchParams(location.search)
  const wanted = Number(asked.get('traffic') ?? CARS)
  const traffic = (world.traffic = new Traffic(net, Math.min(60, Math.max(0, Number.isFinite(wanted) ? wanted : CARS)), (x, z, r, y) => world.town.push(x, z, r, y + 0.5)))
  traffic.floor = (x, z, from) => world.town.height(x, z, from)
  traffic.closing = railway.closing
  const signals = new Signals(net)
  if (asked.get('lights') !== '0') traffic.signals = signals
  if (asked.get('trains') !== '0') railway.fill()
  // Some mapped trees stand where the estimated lanes run, or on the tracks.
  const tracked = onRails(railMap)
  const clearOf = ([x, z]: readonly [number, number, ...unknown[]]) => !tracked(x, z) && ![...net.around(x, z, 2)].some((l) => l.path.near(x, z).d < 1.6)
  city.trees = city.trees.filter(clearOf)
  garden.trees = garden.trees.filter(clearOf)

  const scene = new T.Scene()
  const sky = daylight(scene, (complex.axis * Math.PI) / 180)
  const scenery = complexScene(complex, garden, [river.map.outline, ...PITS.map((p) => p.ring), ...passes.bores.flatMap((b) => b.holes)])
  const roadsAbove = net.bridge && new FlyoverView(net.bridge)
  if (roadsAbove) scene.add(roadsAbove.group)
  const streets = new CityView(carve(net.bridge?.lift(city) ?? city, passes), river), roadsBelow = new UnderpassView(passes)
  const streetDetail = new RoadDetail(city, net, undefined, undefined, (p) => dry(p) && (!river.inside(...p) || river.onDeck(...p)))
  const plaza = new PlazaView(), facing = new Town({ bounds: city.bounds, blocks: city.blocks })
  plaza.group.add(fronted(square, ([x, z]) => facing.height(x, z) === 0))
  const quarter = new QuarterView(), trains = new TrainsView(), tunnel = new TunnelView()
  const tracks = new TracksView(railMap, mouths, (x, z) => { const { link, s, d } = net.nearest(x, z); if (d > 60) return 0; const p = net.middles[link].at(s); return Math.atan2(-p.dz, p.dx) }, (x, z) => world.town.height(x, z) === 0 && !lane(x, z) && !within([x, z]))
  scene.add(quarter.group, tracks.group, trains.group, tunnel.group)
  // The tunnels are lit by the same soft light as the streets.
  scene.traverse((o) => { if ((o as T.HemisphereLight).isHemisphereLight) o.layers.enable(BELOW) })
  scene.add(plaza.group, scenery.floor, scenery.root, streets.group, streetDetail.group, riverScene(river), roadsBelow.group)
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
  effects.ground = (x, z, from = 0.5) => net.bridge?.height(x, z, from) ?? passes.height(x, z, Math.min(0.5, from)) ?? river.height(x, z, 0.5)
  const beacon = new Beacon(scene)
  const cars = new CarsView(world.town), arrows = new Guide(), debug = new RoadsDebug(net)
  scene.add(cars.group, arrows.mesh, debug.group)
  // Posts stand on firm ground, away from walls, rails and every lane.
  const firm = (x: number, z: number) => world.town.height(x, z) === 0 && !tracked(x, z) && ![...net.around(x, z, 3)].some((l) => l.path.near(x, z).d < 2.1)
  const posts = traffic.signals && new SignalsView(signals, net, firm)
  if (posts) scene.add(posts.group)
  const lamps = new LampsView(net, firm), headlamp = new Headlamp(scene, world.town)
  scene.add(lamps.group, streets.leaves)
  lamps.others = () => [...plaza.lights, ...quarter.lights]
  const balconies = new BalconiesView(city.blocks, (x, z) => world.town.height(x, z) === 0)
  scene.add(balconies.group)
  // Landmarks and squares, which are the dearest to draw, are left out while the houses hide them.
  const hidden = new Occlusion((a, d, max) => world.town.ray(a, d, max))
  scene.updateMatrixWorld(true)
  frames.forEach((f) => hidden.add([f], new T.Box3().setFromObject(f), () => level().far * 1.25))
  for (const g of [plaza.group, quarter.group]) hidden.add([g], new T.Box3().setFromObject(g), () => level().far)
  /** Detail that only the surroundings of the player have. */
  const detail = (x: number, z: number) => { const q = level(); balconies.update(x, z, q.relief); streets.foliage(x, z, q.leaves) }

  // Quality and hour of the day.
  const finish = new Finish(renderer, sky.sun, headlamp.light), pace = new Pace(matchMedia('(pointer: coarse)').matches ? 0 : 1), chosen = prefs()
  let picked = asked.get('quality') ?? chosen.quality ?? 'auto', clock = asked.has('story') ? chosen.storyTime ?? 'cycle' : chosen.time ?? 'afternoon'
  if (!['0', '1', '2'].includes(picked)) picked = 'auto'
  const fixed = Number(asked.get('hour') ?? NaN), saved = chosen.hour
  let hour = Number.isFinite(fixed) ? fixed : clock === 'cycle' ? (asked.has('story') && asked.get('story') !== 'new' && typeof saved === 'number' && saved >= 0 && saved < 24 ? saved : 7.6) : HOURS[clock] ?? HOURS.afternoon
  renderer.info.autoReset = false
  const level = () => LEVELS[picked === 'auto' ? pace.level : (Number(picked) as Level)]
  function adopt() {
    const q = level()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.ratio) * (picked === 'auto' ? pace.scale : 1))
    renderer.setSize(innerWidth, innerHeight, false)
    sky.shadows(q.shadow)
    sky.haze(q.far)
    streets.far = q.far
    renderer.shadowMap.needsUpdate = true
    finish.contact = q.contact
    setGlow(q.finish ? 2.6 : 1)
  }
  /** A day lasts half an hour. */
  function tick(dt: number) {
    lamps.flags.update(dt, level().relief > 0 && lens.layers.isEnabled(0))
    if (clock === 'cycle' && !Number.isFinite(fixed)) hour = (hour + dt / 75) % 24
    if (sky.set(hour, renderer)) renderer.shadowMap.needsUpdate = true
  }
  function draw(centre: { x: number; y: number; z: number } = world.driver) {
    renderer.info.reset()
    const q = level()
    const { x, y, z } = centre
    const budget = lens.layers.isEnabled(0) ? q.reflections : 0
    const road = budget ? lightRoad(world.town, x, y, z) : undefined
    const bore = road && 'roofed' in road && road.roofed(road.axis.near(x, z).s) ? road : undefined
    reflections.begin(facing, x, z, budget, y, bore)
    if (budget) {
      if (bore) for (const tubes of roadsBelow.tubes.get(bore) ?? []) reflections.lights(tubes, 0, 17, 5, 4.3, 3.1)
      const posts = bore ? undefined : road && road === net.bridge ? roadsAbove?.heads : lamps.heads
      cars.reflect(posts, lampPower(road, x, z))
    }
    if (q.finish) finish.render(scene, lens, q.samples, air.airLamps.value, q.mist)
    else renderer.render(scene, lens)
  }
  {
    const quality = el('quality') as HTMLSelectElement, time = el('clock') as HTMLSelectElement
    quality.value = picked
    time.value = clock
    quality.onchange = () => { picked = quality.value; prefer({ quality: picked as 'auto' }); adopt(); draw() }
    time.onchange = () => {
      clock = time.value as typeof clock
      prefer(asked.has('story') ? { storyTime: clock } : { time: clock })
      if (clock !== 'cycle') hour = HOURS[clock]
      tick(0)
      draw()
    }
  }
  const audio = new AudioFX()
  const track = document.querySelector<HTMLElement>('.track')!
  const hit = el('hit'), aim = el('aim'), stats = el('stats'), guide = el('guide')
  let lastProgress = '', time = 0, count = 0, fps = 0, last = 0, lag = 0, checking = false, atSwing = 0, moving = true, shade = 0
  /** Landmark or spot chosen as destination, or none. */
  let goal = -1

  /** Walls between the machine and the camera, in the coordinates of the stage. */
  const from = new T.Vector3(), way = new T.Vector3()
  orbit.sees = (a, b) => {
    from.copy(a as T.Vector3).applyMatrix4(stage.matrixWorld)
    way.copy(b as T.Vector3).applyMatrix4(stage.matrixWorld).sub(from)
    const l = way.length()
    return world.town.ray(from, way.divideScalar(l), l) === undefined
  }
  orbit.roof = (at) => { from.copy(at as T.Vector3).applyMatrix4(stage.matrixWorld); return net.bridge?.roof(from.x, from.z, from.y) ?? passes.roof(from.x, from.z, from.y) }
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
    const { x, y, z } = world.driver, a = sim.arsenal
    // Trees open up in front of the machine, but not in front of a cockpit.
    from.set(x, a.craft?.mode === 'hover' ? a.y : y + 2.5, z).applyMatrix4(lens.matrixWorldInverse)
    focus.value.set(from.x, from.y, from.z, orbit.inside ? 0 : a.craft ? a.craft.radius * 1.3 : sim.excavator.active ? 4 : 9)
    surround(x, z)
  }
  /** What depends on where the camera stands. */
  function surround(x: number, z: number) {
    sky.around(lens.position)
    streetDetail.update(lens.position.x, lens.position.z)
    roadsAbove?.update(lens.position.x, lens.position.z, air.airLamps.value, level().finish)
    roadsBelow.update(lens.position.x, lens.position.z, level().finish)
    scenery.root.visible = Math.hypot(x - 80, z + 60) < 2100
    hidden.update(lens.position, moving)
  }
  /** Trees give way to whichever machine is working. */
  let cleared = ''
  function clear(settled = false) {
    const { x, y, z } = world.driver, a = sim.arsenal
    // From a road below the streets nothing on them can be knocked down.
    if ((a.craft && a.y > 9) || world.roadY > 2.5 || (y < -1 && world.below)) return
    const reach = a.craft?.wheels ? (a.craft.wheels.leans ? 0.35 : 1.3) : a.craft ? a.craft.radius * 1.15 : sim.excavator.active ? 2.4 : 3.6 * sim.site.rig.chassis
    const key = [x.toFixed(1), z.toFixed(1), sim.tool].join()
    if (key === cleared) return
    cleared = key
    if (Math.abs(x) < 1700 && Math.abs(z) < 1200) scenery.trees.fell(x, z, reach, settled ? 9 : 0)
    if ([streets.fell(x, z, reach, Math.min(0, y)), plaza.fell(x, z, reach, settled ? 9 : 0), quarter.fell(x, z, reach)].some(Boolean)) { renderer.shadowMap.needsUpdate = true; lamps.refresh() }
  }
  function resize() {
    adopt()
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
    plaza.replant()
    quarter.restore()
    lamps.refresh()
    effects.clear()
    orbit.look(world.place.site.view)
    if (sim.tool !== 'crane') orbit.select(sim.tool === 'excavator', world.sim.arsenal.craft && world.sim.arsenal)
    settle()
    controls.notify(`${world.place.name} · reconstruido`, 1050)
  }
  // The last one is wherever the story sends the player.
  const goals = [...PLACEMENTS.map((p) => p.name), ...SPOTS.map((s) => s.name), ''], ERRAND = goals.length - 1
  const away = (i: number, x: number, z: number) => (i < PLACEMENTS.length ? world.distance(i, x, z) : Math.hypot(middles[i][0] - x, middles[i][1] - z))
  /** Leave the machine on the nearest lane, facing the right way. */
  function park(x: number, z: number) {
    const { link, s } = net.nearest(x, z, undefined, 260), lane = net.of[link].at(-1)!
    parkOnLane(lane.path.at(Math.min(s, lane.path.length)))
  }
  function parkOnLane(p: ReturnType<Path['at']>) {
    const [u, v] = toLocal(world.place, p.x, p.z)
    world.sim.place(u, v, Math.atan2(p.dz, -p.dx) - world.place.yaw)
  }
  function travel(index: number, at = middles[index], name = goals[index]) {
    const spot = index < 0 || index >= PLACEMENTS.length, far = PLACEMENTS.map((_, i) => world.distance(i, ...at))
    world.travel(spot ? far.indexOf(Math.min(...far)) : index)
    if (spot) park(...at)
    else if (world.sim.arsenal.craft?.mode === 'road') park(...toComplex(world.place, world.sim.arsenal.x, world.sim.arsenal.z))
    effects.clear()
    audio.motor(-1, 0)
    orbit.look(world.place.site.view)
    if (sim.tool !== 'crane') orbit.select(sim.tool === 'excavator', world.sim.arsenal.craft && world.sim.arsenal)
    settle()
    const { x, z } = world.driver
    streets.update(x, z, true)
    traffic.clear()
    traffic.fill(x, z)
    if (goal === index) destine(-1)
    controls.notify(name, 1500)
  }
  function destine(index: number) {
    goal = index
    el('objectiveName').textContent = goal < 0 ? 'Elegir destino' : goals[goal]
    el('travel').hidden = goal < 0
    beacon.show(goal < 0 ? undefined : middles[goal])
    find(true)
    showGoal()
  }
  /** Way along the streets to the destination, if both ends are near the network. */
  let course: Path | undefined, dips: Bore[] = [], raised = false, checked = 0
  /** Level of the way: down with the roads that it takes, wherever it runs along them. */
  const dip = (x: number, z: number, dx: number, dz: number) => {
    const p = raised && net.bridge?.locate(x, z)
    if (p && Math.abs(p.dx * dx + p.dz * dz) > 0.8) return p.y
    for (const b of dips) { const at = b.locate(x, z); if (at && at.dx * dx + at.dz * dz > 0.8) return b.profile.y(at.s) }
    return 0
  }
  function find(now = false) {
    const { x, y, z, heading } = world.driver, road = sim.arsenal.craft?.mode !== 'hover' && (y > -1 || !!world.below)
    // While the way is being followed it only gets shorter; it is worked out again after leaving it.
    const on = !now && road && course ? new Path(course.cut(0, Math.min(course.length, 120))).near(x, z) : undefined
    const had = !!course
    if (on && on.d < 9) { if (course!.length - on.s > 1) course = new Path(course!.cut(on.s, course!.length)) }
    else {
      const near = goal < 0 || !road ? undefined : net.nearest(x, z, sim.arsenal.craft?.mode === 'road' ? heading : undefined, undefined, world.roadY)
      const to = near && near.d < 60 ? net.nearest(...middles[goal], undefined, 260) : undefined, next = near && to && to.d < 200 ? net.route(near, to) : undefined
      course = next && new Path(next.points)
      raised = !!next?.links.some(id => net.links[id].bridge)
      dips = next ? next.links.flatMap((id) => net.links[id].bore ?? []) : []
    }
    if (now || had || course) {
      map.way = course?.points
      arrows.show(course?.cut(0, Math.min(course.length, 500)), dip)
    }
  }
  const middles: XY[] = PLACEMENTS.map((p, i) => {
    const parts = world.sims[i].structure.parts, mean = (f: (q: Point) => number) => parts.reduce((n, q) => n + f(q.pos), 0) / parts.length
    return toComplex(p, mean((q) => q.x), mean((q) => q.z))
  })
  middles.push(...SPOTS.map((s) => s.at), [0, 0])
  function showGoal() {
    const { x, z } = world.driver, text = goal < 0 ? 'Pulsa N o abre el mapa (M)' : distance(course?.length ?? away(goal, x, z))
    if (el('goalDistance').textContent !== text) el('goalDistance').textContent = text
  }
  const distance = (m: number) => (m < 950 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km')
  /** Part followed by the sights after pressing G, until the pointer moves. */
  let lock = -1
  function changeMachine(tool: ToolId) {
    showHangar(false)
    if (tool === sim.tool) return
    if (!world.swap(tool)) {
      controls.notify('Vuelve al nivel de la calle para usar la grúa o la excavadora', 3200)
      return
    }
    const digging = tool === 'excavator', craft = sim.arsenal.craft, car = craft?.mode === 'road'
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
    find(true)
    controls.notify(car ? craft!.name + ' · W/S y A/D para conducir, Espacio para el freno de mano' : craft ? `${craft.name} · apunta con el ratón y dispara con Espacio` : digging ? 'Excavadora · Espacio para excavar' : 'Grúa · W/S y A/D para conducir', 2100)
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
    if (sim.arsenal.craft?.mode === 'road' || sim.structure.progress === 100) return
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
    map: () => map.open(goal === ERRAND ? -1 : goal),
    vehicle: () => (tale ? tale.swap() : showHangar(undefined, sim.tool)),
    train: () => {
      if (tale) return
      if (ride) ride.leaving = !ride.leaving
      else if (panel.open) panel.close()
      else if (station) panel.list(station.name, station.calls, railway)
    },
    pick: (i) => { if (panel.open) panel.key(i); else if (TOOLS[i] && !tale) changeMachine(TOOLS[i]) },
    special: () => { if (sim.arsenal.craft?.mode === 'road') audio.horn(); else if (sim.arsenal.active) sim.arsenal.trigger(1) },
    roads: () => controls.notify(debug.toggle() ? 'Red de tráfico: carriles por categoría, giros en violeta, rutas en verde' : 'Red de tráfico oculta', 2600),
    objective: () => {
      if (tale) return
      destine(((goal < 0 ? world.current : goal) + 1) % ERRAND)
    },
    travel: () => { if (goal >= 0 && !tale) travel(goal) },
    silence: () => audio.motor(-1, 0),
    camera: () => {
      if (ride) { ride.outside = !ride.outside; return }
      orbit.changeCamera()
      if (sim.excavator.active) changeTool(true, orbit.inside)
      if (sim.arsenal.craft) changeCraft(sim.arsenal.craft, orbit.inside)
      moving = true
    },
    swing,
    reset: () => { if (!tale) reset() },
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
  const map = new CityMap(city, complex, garden, world, SPOTS, {
    close: back,
    choose: (i) => { back(); if (!tale) destine(i) },
    travel: (i) => { back(); if (!tale) travel(i) },
  }, river.map.ramps)
  map.rail = railway
  const panel = new RidePanel(() => panel.list(station!.name, station!.calls, railway), getOn, () => { if (ride) ride.leaving = !ride.leaving })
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
  /**
   * Story mode: puts together the career, the police and what the player sees of them.
   * In free play none of this exists.
   */
  function begin() {
    if (asked.get('story') === 'new') {
      forget()
      history.replaceState(null, '', '?story=1')
    }
    const city = cityOf(net), career = new Career(city, recall(), Date.now() & 0xffff)
    const sight = (ax: number, az: number, bx: number, bz: number, ay = 0, by = 0) => {
      const l = Math.hypot(bx - ax, by - ay, bz - az)
      return l < 0.1 || world.town.ray({ x: ax, y: ay + 1.4, z: az }, { x: (bx - ax) / l, y: (by - ay) / l, z: (bz - az) / l }, l) === undefined
    }
    const police = new Police(traffic, net, sight)
    const cast = new CastView(career, {
      net, at: city.at,
      free: (x, z) => firm(x, z) && !world.town.push(x, z, 0.5),
      wall: (x, z, dx, dz) => { const d = world.town.ray({ x, y: 3.4, z }, { x: dx, y: 0, z: dz }, 22); return d },
    })
    scene.add(cast.group)
    const panel = new StoryPanel(career, {
      errand: () => { if (!career.errand(player())) controls.notify('Ahora no hay encargos por aquí') },
      bought: () => { audio.chime(true); tune(); keep() },
      calm: () => police.level === 0,
      quiet: () => { controls.clear(); audio.motor(-1, 0) },
    })
    const player = () => ({ x: world.driver.x, z: world.driver.z, speed: sim.arsenal.speed, heat: police.level })
    const keep = () => remember(career.save())
    const tune = () => { for (const s of world.sims) s.arsenal.tuned = career.owned.has('battery') ? 1.28 : 1 }
    const mark = () => {
      const to = career.task || !career.next?.auto ? career.goal : undefined
      if (to) { goals[ERRAND] = to.name; middles[ERRAND] = to.at }
      destine(to ? ERRAND : -1)
    }
    const jump = (at: XY) => { police.reset(); goal = -1; travel(-1, at, ''); mark() }
    let kept = 0
    const tell = {
      panel, police,
      swap() {
        if (!career.owned.has('car')) controls.notify('De momento solo tienes el patinete')
        else if (police.level) controls.notify('Con la policía detrás no se cambia de vehículo')
        else if (Math.abs(sim.arsenal.speed) > 0.6) controls.notify('Para antes de cambiar de vehículo')
        else changeMachine(sim.tool === 'scooter' ? 'car' : 'scooter')
      },
      /** One step, in place of the traffic of free play. */
      step() {
        const d = world.driver, a = sim.arsenal, before = Math.abs(a.speed)
        police.step({ x: d.x, z: d.z, speed: before, heading: d.heading, hidden: d.y < -1.5 && !world.below, y: world.roadY }, visible, tell.crash)
        world.flow(visible)
        tell.crash = Math.max(0, before - Math.abs(a.speed))
        career.knock(Math.max(tell.crash, a.bump))
        career.step(player(), g.step)
        for (const e of police.events.splice(0)) {
          if (e.kind === 'wanted') panel.flash(police.level > 1 ? 'Te buscan más patrullas' : 'Te busca la policía', e.why ?? 'Que no te vean', true)
          else if (e.kind === 'lost') { panel.flash('Los has despistado'); audio.chime(true) }
          else {
            const busy = !!career.task, fine = career.busted()
            if (!busy) { panel.flash('Te han detenido', `Multa de ${fine} €`, true); audio.chime(false) }
            keep()
          }
        }
        for (const n of career.news.splice(0)) {
          if (n.kind === 'talk') panel.say(n.lines)
          else if (n.kind === 'goal') mark()
          else if (n.kind === 'heat') police.raise(n.level)
          else if (n.kind === 'hint') controls.notify(n.text)
          else if (n.kind === 'begin') panel.flash(n.title)
          else if (n.kind === 'done') { panel.flash(n.title, `+${n.paid.toLocaleString('es-ES')} €`); audio.chime(true); tune(); keep() }
          else {
            audio.chime(false)
            police.clear()
            panel.say([['movil', n.why + '.']], [
              { text: 'Reintentar', act: () => { const at = career.retry(); if (at) jump(at) } },
              { text: 'Dejarlo por ahora', act: mark },
            ])
          }
          if (n.kind === 'talk' || n.kind === 'fail') { a.speed = 0; lag = 0 }
        }
        const siren = Math.max(0, ...[...police.units.keys()].map((c) => 1 - Math.hypot(c.x - d.x, c.z - d.z) / 170))
        if (police.level) audio.siren(siren, performance.now())
        if ((kept += g.step) > 20) { prefer({ hour }); kept = 0; if (!career.task) career.at = [d.x, d.z]; keep() }
      },
      crash: 0,
      show(dt: number) {
        panel.sync(dt, police)
        cast.update(world.driver.x, world.driver.z, dt)
        cars.livery = { vans: career.owned.has('fleet'), bikes: career.owned.has('rider') }
        map.patrols = [...police.units.keys()].filter((c) => c.steer && police.level)
      },
    }
    changeMachine(career.owned.has('car') && career.done >= 6 ? 'car' : 'scooter')
    tune()
    jump(career.done ? career.at ?? city.at(career.next?.from ?? 'amparo') : city.at('estacio'))
    if (matchMedia('(pointer: coarse)').matches) controls.notify('Dirección a la izquierda · Acelera y frena a la derecha', 5000)
    else controls.notify('W/S y A/D para conducir · Espacio frena · J abre el móvil', 5000)
    return tell
  }
  const tale = asked.has('story') ? begin() : undefined
  if (tale) tale.show(0)
  else if (asked.get('vehicle') === 'car') {
    changeMachine('car')
    const toward = asked.get('grans-vies'), destination = asked.get('giorgeta')
    const ramp = PLACEMENTS[first].id === 'nord' && giorgetaStart(net, destination)
    const entry = PLACEMENTS[first].id === 'nord' && gransViesStart(passes, net, toward)
    if (ramp) {
      parkOnLane(ramp)
      world.sim.arsenal.y = net.bridge!.level(ramp.x, ramp.z)
      settle()
      destine(-1)
      controls.notify(`Paso elevado · Hacia ${destination === 'peris' ? 'Peris i Valero' : 'Giorgeta'}`, 4500)
    } else if (entry) {
      parkOnLane(entry)
      settle()
      destine(-1)
      controls.notify(`Túnel de les Grans Vies · Hacia ${toward === 'germanies' ? 'Germanies' : 'Ramón y Cajal'}`, 4500)
    } else if (PLACEMENTS[first].id === 'serrans') {
      park(...CAR_START)
      settle()
      const wish = SPOTS.findIndex((s) => s.id === asked.get('to'))
      destine(PLACEMENTS.length + Math.max(0, wish))
      controls.notify(`Sigue las flechas azules · ${goals[goal]}`, 5000)
    } else {
      park(world.driver.x, world.driver.z)
      settle()
      destine(-1)
    }
  } else destine(-1)
  {
    const { x, z } = world.driver
    streets.update(x, z, true)
    traffic.fill(x, z)
    tick(0)
    cars.sync(traffic)
    posts?.update(x, z)
    lamps.update(x, z)
    detail(x, z)
    orbit.update(0, 0, sim.excavator, sim.standingEdge, sim.crane, false)
    shoot()
    arsenal.prepare(sim.arsenal, renderer, draw)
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
    const duration = a.craft ? a.craft.weapons[0]?.cooldown ?? 1 : e.active ? DIGGER.stroke : sim.site.rig.cooldown
    if (a.craft?.mode === 'road') carInstruments(a, street?.speed, goal < 0 ? undefined : course?.length ?? away(goal, world.driver.x, world.driver.z))
    else if (a.craft) craftInstruments(a)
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
      el('pace').textContent = `Ahora: ${fps} FPS en calidad ${level().name}`
      if (!stats.hidden) {
        const r = renderer.info.render, m = renderer.info.memory
        stats.textContent = [
          'FPS            ' + fps + '  /  ' + ((time * 1000) / count).toFixed(1) + ' ms',
          'Calidad        ' + level().name + (picked === 'auto' ? ' (automática)' : ''),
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
  /** Whether a car at this point would be on screen, so none appears or vanishes there. */
  const point = new T.Vector3(), sightline = new T.Vector3()
  const watched = (x: number, z: number) => visible(x, z, 0, 1100)
  function visible(x: number, z: number, y = 0, far = 330) {
    const d = Math.hypot(x - lens.position.x, z - lens.position.z)
    if (d > far) return false
    point.set(x, y + 1, z).project(lens)
    if (point.z > 1 || Math.abs(point.x) > 1.15 || Math.abs(point.y) > 1.3) return false
    from.set(x, y + 1.4, z)
    sightline.copy(lens.position).sub(from)
    const l = sightline.length()
    return world.town.ray(from, sightline.divideScalar(l), l) === undefined
  }
  /** Noise and sparks of the streets, fainter the farther they are. */
  function listen() {
    for (const e of traffic.events.splice(0)) {
      const level = 1 / (1 + Math.hypot(e.x - world.driver.x, e.z - world.driver.z) / 14)
      if (e.kind === 'smoke') { effects.smoke(e.x, e.z, e.power, e.y); continue }
      if (e.kind === 'horn') audio.horn(level * 0.7)
      else crash(e.x, e.z, e.power, level, e.y)
    }
  }
  function crash(x: number, z: number, power: number, level = 1, base = 0) {
    effects.emit({ at: { x, y: base + 0.7, z }, material: 'glass', power: Math.min(0.4, 0.12 + power * 0.3), hit: false })
    audio.crash(Math.min(1, power + 0.15) * level)
  }
  /** Street under the wheels. */
  let street: { name: string; speed?: number } | undefined
  const eyeAt = { x: 0, z: 0 }
  let blink = 0
  /** Station within reach of the machine, and the trip in progress. */
  let station: ReturnType<typeof boardable>, ride: Ride | undefined, hurry = 0
  const barriers = (): Barrier[] => {
    // Only what is level with the rails gets in the way of a train.
    const b = world.body
    return [...(b && !apart(b.y ?? 0, 0) ? b.circles.map(([x, z]) => ({ x, z, r: b.radius })) : []), ...traffic.cars.filter((c) => !apart(c.y, 0)).flatMap(discs)]
  }
  function getOn(call: Call) {
    ride = board(railway, call, barriers())
    if (!ride) { controls.notify('Ahora no pasa ningún tren de esta línea', 2600); return }
    controls.riding = true
    controls.clear()
    guide.hidden = true
    audio.motor(-1, 0)
    tunnel.show(ride.route)
    panel.offer()
    panel.ride(ride)
    machine.show(false)
    destine(-1)
  }
  function getOff(stop: number) {
    const { route } = ride!, name = route.stops[stop]?.name, at = name === 'Estació del Nord' ? toComplex(PLACEMENTS[nord], 48, 0) : Ride.exit(route, stop, railMap.entrances)
    ride = undefined
    controls.riding = false
    lens.layers.set(0)
    sky.below(false)
    tunnel.show()
    panel.ride()
    machine.show(sim.tool === 'crane')
    travel(-1, at, name ? `Has bajado en ${name}` : 'Fin del mapa: aquí termina el viaje')
  }
  const sighted = (p: Point) => hidden.sees(lens.position, p)
  const nord = PLACEMENTS.findIndex((p) => p.id === 'nord')
  const front = new T.Vector3(), up = new T.Vector3(0, 1, 0)
  /** The trip: the machine waits where it was left while the train crosses the city. */
  function travelling(now: number, real: number) {
    const r = ride!, t = r.train, dt = Math.min(0.09, real)
    hurry += ((controls.drive(), controls.hit ? 6 : 1) - hurry) * Math.min(1, dt * 4)
    lag = Math.min(lag + dt * hurry, g.maxSteps * g.step * 6)
    let left: number | undefined
    while (lag >= g.step && left === undefined) {
      lag -= g.step
      railway.step(g.step, watched, barriers())
      if (!r.deep && hurry < 2) { traffic.step(undefined, t.coaches[0], visible); listen() }
      left = r.arrived(railway)
    }
    if (left !== undefined) { getOff(left); return }
    const { route: { path }, s } = t, y = (d: number) => r.route.y(d), out = r.outside && !r.deep
    const eye = path.at(out ? s - r.route.length * 0.35 : s + 0.5), aim = path.at(out ? s + 10 : s + 26), turn = -((controls.pointer.x / innerWidth) * 2 - 1) * 1.1
    lens.position.set(eye.x - (out ? eye.dz * 13 : 0), y(s) + (out ? 9 : 2.55), eye.z + (out ? eye.dx * 13 : 0))
    front.set(aim.x, y(s + 26) + (out ? 1.5 : 2.3), aim.z).sub(lens.position).applyAxisAngle(up, out ? 0 : turn * Math.abs(turn)).add(lens.position)
    lens.matrix.lookAt(lens.position, front, up).setPosition(lens.position)
    lens.quaternion.setFromRotationMatrix(lens.matrix)
    const { camera } = orbit
    lens.projectionMatrix.copy(camera.projectionMatrix); lens.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    lens.near = camera.near; lens.far = camera.far
    lens.updateMatrixWorld(true)
    lens.layers.set(r.deep ? BELOW : 0)
    sky.below(r.deep)
    tick(dt)
    headlamp.aim(0, 0, 0, 0, 0)
    focus.value.set(0, 0, 0, 0)
    const { x, z } = lens.position
    if (!r.deep) {
      if (Math.hypot(x - eyeAt.x, z - eyeAt.z) > 20 || blink) { blink = Number(streets.update(x, z)); eyeAt.x = x; eyeAt.z = z }
      surround(x, z)
      if (sky.follow(aim.x, aim.z) || shade++ % level().pulse === 0) renderer.shadowMap.needsUpdate = true
      scenery.flow(dt)
      trains.near(railway, net.around(x, z, 420), x, z)
    }
    trains.sync(railway, x, z, dt, sighted)
    cars.sync(traffic, now)
    posts?.update(x, z)
    if (!r.deep) { lamps.update(x, z); detail(x, z); blow(dt) }
    panel.ride(r)
    draw(lens.position)
    count++; time += real
    if (time >= 0.55) { fps = Math.round(count / time); el('fps').textContent = String(fps); time = count = 0 }
  }
  function frame(now: number) {
    requestAnimationFrame(frame)
    const real = (now - last) / 1000 || 0.016
    last = now
    if (document.hidden || controls.paused || controls.exploring) return
    if (tale?.panel.busy) { tale.show(real); lag = 0; draw(); return }
    if (ride) { travelling(now, real); return }
    const dt = Math.min(0.09, real)
    const drive = controls.drive(), digDrive = sim.excavator.active ? controls.digDrive() : undefined, pilot = sim.arsenal.active ? controls.pilot() : undefined
    if (pilot && sim.arsenal.craft!.weapons.length) sight()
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
        marks.step({ x: d.x, z: d.z, heading: d.heading, leftTrack: m.leftTrack, rightTrack: m.rightTrack }, scale, d.y)
      railway.step(g.step, watched, barriers())
      world.town.movers = railway.walls(d.x, d.z, 45)
      if (tale) tale.step()
      else world.flow(visible)
      listen()
      if (a.bump) crash(d.x - Math.cos(d.heading) * 2, d.z + Math.sin(d.heading) * 2, a.bump / 16, 1, world.roadY)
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
    const c = sim.crane, e = sim.excavator, a = sim.arsenal, { x, y, z, heading } = world.driver
    const near = world.distance(world.current, x, z) < SITE
    if (steps > 0 || moving) {
      if (pilot) {
        arsenal.sync(a, steps * g.step, orbit.inside)
        const load = Math.min(1, Math.abs(a.speed) / a.craft!.speed + Math.abs(a.angular) * 0.4)
        // The gears of the car keep the revs within bounds.
        const gear = Math.abs(a.speed) / 7.5, revs = gear < 4 ? 0.15 + 0.75 * (gear % 1) + 0.1 * Math.floor(gear) : 0.6 + load * 0.4
        if (a.craft!.wheels?.leans) audio.motor(Math.min(0.5, load * 0.4), 0)
        else if (a.craft!.mode === 'road') audio.motor(Math.min(1.1, revs), 0)
        else audio.motor(a.craft!.mode === 'ground' ? load : 0.55 + load * 0.45, a.craft!.mode === 'ground' ? 0 : 0.35)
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
      if (moving || (pilot || !near ? shade++ % level().pulse === 0 : busy || sim.contacts)) renderer.shadowMap.needsUpdate = true
      if (sim.contacts || moving) buildings[world.current].sync(sim, false)
      effects.update(steps * g.step, view.height)
      moving = false
    }
    if (drive.lift || drive.turn || drive.throttle || drive.steer) guide.hidden = true
    aim.textContent = a.craft?.mode === 'road'
      ? a.blocked ? 'Paso bloqueado' : street?.name ?? ''
      : pilot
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
    tale?.show(real)
    // New ground appears a tile at a time, starting with the nearest.
    if (Math.hypot(x - eyeAt.x, z - eyeAt.z) > 20 || blink) {
      blink = Number(streets.update(x, z))
      eyeAt.x = x; eyeAt.z = z
    }
    scenery.flow(dt)
    if ([scenery.trees.update(dt), plaza.update(dt)].some(Boolean) && !pilot) renderer.shadowMap.needsUpdate = true
    orbit.update(dt, effects.shake, e, sim.standingEdge, c, !near)
    shoot()
    beacon.update(now, lens.position)
    tick(dt)
    cars.sync(traffic, now, a.craft?.id === 'car' ? arsenal.car : undefined)
    posts?.update(x, z)
    lamps.update(x, z)
    detail(x, z)
    blow(dt)
    sky.dim(roadsBelow.adapt(lens.position, dt), renderer)
    headlamp.aim(x, y, z, heading, a.craft?.wheels ? (a.craft.wheels.leans ? 90 : 260) : a.craft?.mode === 'hover' ? 0 : 200, a.craft?.id === 'car', a.craft ? a.tilt : 0)
    if (picked === 'auto' && pace.frame(real)) adopt()
    trains.near(railway, net.around(x, z, 420), x, z)
    trains.sync(railway, lens.position.x, lens.position.z, dt, sighted)
    arrows.update(now)
    debug.sync(traffic, x, z)
    if (now - checked > 700) {
      checked = now
      const here = net.nearest(x, z, a.craft?.mode === 'road' ? heading : undefined, undefined, world.roadY), below = world.below
      street = below ? { name: below.name, speed: net.links[below.map.link].speed } : y < -1 ? { name: 'Jardí del Túria', speed: undefined } : here.d < 9 ? net.links[here.link] : undefined
      if (goal >= 0) find()
      railway.shut = world.sims[nord].structure.progress > 2
      station = tale ? undefined : y < 5 && y > -1 ? boardable(railway, railMap.entrances, [x, z], world.distance(nord, x, z) < 60 && !railway.shut) : undefined
      panel.offer(station?.name)
    }
    draw()
    map.mini(now, goal, goal < 0 ? undefined : middles[goal])
    showGoal()
    // Some landmarks stand far from any street: the end of the way also counts.
    if (goal >= 0 && goal !== ERRAND && (away(goal, x, z) < (goal < PLACEMENTS.length ? 45 : 16) || (course && course.length < 14 && a.craft?.mode === 'road'))) {
      controls.notify(`Has llegado: ${goals[goal]}`, 2600)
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
