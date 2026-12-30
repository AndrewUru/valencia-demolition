import type { City, Ground } from '../geo/city.ts'
import type { ComplexMap } from '../geo/complex.ts'
import type { GardenMap } from '../geo/garden.ts'
import type { XY } from '../geo/projection.ts'
import type { Railway } from '../rail/railway.ts'
import type { Ramp } from '../geo/river.ts'
import { toComplex } from '../mission/frame.ts'
import type { Spot } from '../mission/spots.ts'
import type { World } from '../mission/world.ts'
import { clamp } from '../config.ts'

const node = (id: string) => document.getElementById(id)!
const colors: Record<Ground, string> = { park: '#3c4d3b', grass: '#48603f', pitch: '#4a6f52', water: '#3f6f7b' }
type Actions = { close: () => void; choose: (i: number) => void; travel: (i: number) => void }
/** Pixels per metre of the drawing that both maps share. */
const SCALE = 0.4

/** Plan of the city, always with north upwards: small in a corner or over the whole screen. */
export class CityMap {
  private sheet = document.createElement('canvas')
  private big = node('chart') as HTMLCanvasElement
  private small = node('mini') as HTMLCanvasElement
  private origin: XY
  private north: number
  private middle: XY = [0, 0]
  private zoom = 0.1
  private marks: HTMLButtonElement[] = []
  private rows: HTMLButtonElement[] = []
  private picked = 0
  private goal = -1
  private due = 0
  private drag?: { id: number; x: number; y: number }
  private world: World
  private spots: XY[]
  private actions: Actions
  /** Lines and trains, if there are any. */
  rail?: Railway
  private lines?: { path: Path2D; color: string }[]
  /** Way along the streets to the destination. */
  way?: XY[]
  /** Patrols in pursuit, drawn on the small map. */
  patrols: readonly { x: number; z: number }[] = []
  constructor(city: City, complex: ComplexMap, garden: GardenMap, world: World, extra: Spot[], actions: Actions, ramps: Ramp[] = []) {
    this.world = world
    this.actions = actions
    this.north = (complex.axis * Math.PI) / 180
    this.origin = [city.bounds.x0, city.bounds.z0]
    this.draw(city, complex, garden, ramps)
    this.spots = world.places.map((p, i) => {
      const parts = world.sims[i].structure.parts
      return toComplex(p, parts.reduce((n, q) => n + q.pos.x, 0) / parts.length, parts.reduce((n, q) => n + q.pos.z, 0) / parts.length)
    })
    this.spots.push(...extra.map((s) => s.at))
    ;[...world.places, ...extra].forEach((p, i) => {
      const mark = document.createElement('button'), row = document.createElement('button')
      mark.className = 'map-mark'
      mark.innerHTML = `<i></i><span>${p.name}</span>`
      mark.tabIndex = -1
      row.innerHTML = `<b>${p.name}</b><span></span>`
      mark.onclick = row.onclick = () => this.pick(i)
      row.ondblclick = mark.ondblclick = () => this.actions.travel(i)
      this.marks.push(mark)
      this.rows.push(row)
    })
    node('markers').append(...this.marks)
    node('placeList').append(...this.rows)
    node('mapGo').onclick = () => this.leave(() => this.actions.choose(this.picked))
    node('mapTravel').onclick = () => this.leave(() => this.actions.travel(this.picked))
    node('back').onclick = () => this.leave(() => this.actions.close())
    node('zoomIn').onclick = () => this.scale(1.5)
    node('zoomOut').onclick = () => this.scale(1 / 1.5)
    node('recenter').onclick = () => this.whole()
    window.addEventListener('keydown', (e) => {
      if (node('city').hidden || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'KeyM' || e.code === 'Escape') { e.preventDefault(); this.leave(() => this.actions.close()) }
      else if (e.key === '+') this.scale(1.5)
      else if (e.key === '-') this.scale(1 / 1.5)
      else if (e.code === 'Home') this.whole()
    })
    window.addEventListener('resize', () => { if (!node('city').hidden) this.paint() })
    const c = this.big
    c.onpointerdown = (e) => { c.setPointerCapture(e.pointerId); this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY } }
    c.onpointermove = (e) => {
      if (this.drag?.id !== e.pointerId) return
      const [dx, dz] = this.back((e.clientX - this.drag.x) / this.zoom, (e.clientY - this.drag.y) / this.zoom)
      this.middle = [clamp(this.middle[0] - dx, city.bounds.x0, city.bounds.x1), clamp(this.middle[1] - dz, city.bounds.z0, city.bounds.z1)]
      this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }
      this.paint()
    }
    c.onpointerup = c.onpointercancel = () => { this.drag = undefined }
    c.onwheel = (e) => { e.preventDefault(); this.scale(e.deltaY < 0 ? 1.2 : 1 / 1.2) }
  }
  /** Metres to the east and south of a vector of the map, and the other way round. */
  private forth(x: number, z: number): XY { const c = Math.cos(this.north), s = Math.sin(this.north); return [x * c - z * s, x * s + z * c] }
  private back(e: number, s: number): XY { const c = Math.cos(this.north), k = Math.sin(this.north); return [e * c + s * k, s * c - e * k] }

  private draw(city: City, complex: ComplexMap, garden: GardenMap, ramps: Ramp[]) {
    const { x0, x1, z0, z1 } = city.bounds, g = this.sheet.getContext('2d')!
    this.sheet.width = (x1 - x0) * SCALE
    this.sheet.height = (z1 - z0) * SCALE
    g.fillStyle = '#283034'
    g.fillRect(0, 0, this.sheet.width, this.sheet.height)
    g.setTransform(SCALE, 0, 0, SCALE, -x0 * SCALE, -z0 * SCALE)
    const path = (ring: XY[]) => { ring.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))) }
    const fill = (color: string, rings: XY[][]) => {
      g.fillStyle = color
      g.beginPath()
      for (const r of rings) { path(r); g.closePath() }
      g.fill()
    }
    for (const kind of ['park', 'grass', 'pitch', 'water'] as const) fill(colors[kind], city.grounds.filter((v) => v.kind === kind).map((v) => v.ring))
    fill(colors.park, garden.areas.filter((a) => a.kind === 'park' || a.kind === 'garden').map((a) => a.ring))
    fill(colors.grass, garden.areas.filter((a) => a.kind === 'grass' || a.kind === 'forest').map((a) => a.ring))
    fill(colors.water, garden.water.map((a) => a.ring))
    g.lineCap = g.lineJoin = 'round'
    // One stroke per width keeps thousands of streets quick to draw.
    const widths = new Map<number, XY[][]>()
    const street = (width: number, line: XY[]) => { const w = Math.max(3, Math.round(width)); widths.set(w, [...(widths.get(w) ?? []), line]) }
    for (const s of city.streets) if (!s.walk) street(s.width, s.line)
    for (const s of complex.shapes) if (s.kind === 'road') street(s.width ?? 8, s.ring)
    for (const [w, lines] of [...widths].sort((a, b) => a[0] - b[0])) {
      g.strokeStyle = w > 11 ? '#8b938f' : '#68726f'
      g.lineWidth = w
      g.beginPath()
      lines.forEach(path)
      g.stroke()
    }
    fill('#46515a', [...city.blocks.map((b) => b.ring), ...complex.shapes.filter((s) => s.kind === 'building').map((s) => s.ring)])
    fill('#59656c', city.blocks.filter((b) => b.height > 30).map((b) => b.ring))
    // Arrows on the ways down to the riverbed.
    fill('#f3e3b3', ramps.map(({ at, along, in: side }) => {
      const p = (s: number, w: number): XY => [at[0] + along[0] * s + side[0] * w, at[1] + along[1] * s + side[1] * w]
      return [p(2, 1), p(62, 1), p(62, -5), p(78, 6), p(62, 17), p(62, 11), p(2, 11)]
    }))
  }
  /** Shared drawing plus the landmarks, coloured by what is left of them. */
  private scene(g: CanvasRenderingContext2D, w: number, h: number, zoom: number, [x, z]: XY) {
    g.fillStyle = '#1f2629'
    g.fillRect(0, 0, w, h)
    g.save()
    g.translate(w / 2, h / 2)
    g.scale(zoom, zoom)
    g.rotate(this.north)
    g.translate(-x, -z)
    g.drawImage(this.sheet, this.origin[0], this.origin[1], this.sheet.width / SCALE, this.sheet.height / SCALE)
    const reach = Math.hypot(w, h) / 2 / zoom
    this.world.places.forEach((p, i) => {
      if (this.world.distance(i, x, z) > reach) return
      g.save()
      g.translate(...p.origin)
      g.rotate(-p.yaw)
      for (const q of this.world.sims[i].structure.parts) {
        const left = q.state !== 'falling' && q.state !== 'rubble'
        g.fillStyle = left ? '#ffcf4a' : '#8d6b52'
        g.fillRect(q.pos.x - q.size.x / 2, q.pos.z - q.size.z / 2, q.size.x, q.size.z)
      }
      g.restore()
    })
    if (this.rail) this.trains(g, zoom, x, z, reach)
    if (this.way) {
      g.strokeStyle = '#2ea6ff'
      g.lineWidth = Math.max(4, 3.5 / zoom)
      g.lineJoin = g.lineCap = 'round'
      g.beginPath()
      this.way.forEach(([u, v], i) => (i ? g.lineTo(u, v) : g.moveTo(u, v)))
      g.stroke()
    }
    g.restore()
  }
  /** Lines in their own colour, stations in white and trains where they are now. */
  private trains(g: CanvasRenderingContext2D, zoom: number, x: number, z: number, reach: number) {
    const rail = this.rail!
    this.lines ??= rail.routes.map((r) => { const path = new Path2D(); r.path.points.forEach(([u, v], i) => (i ? path.lineTo(u, v) : path.moveTo(u, v))); return { path, color: r.color || '#c3cdcd' } })
    g.lineWidth = Math.max(2.5, 1.8 / zoom)
    g.globalAlpha = 0.75
    for (const l of this.lines) { g.strokeStyle = l.color; g.stroke(l.path) }
    g.globalAlpha = 1
    g.fillStyle = '#f4f3ee'
    if (zoom > 0.07) for (const r of rail.routes) for (const s of r.stops) { const p = r.path.at(s.s - r.length / 2); if (Math.hypot(p.x - x, p.z - z) < reach) { g.beginPath(); g.arc(p.x, p.z, Math.max(5, 2.6 / zoom), 0, 7); g.fill() } }
    for (const t of rail.trains) {
      const a = t.coaches[0], b = t.coaches.at(-1)!
      if (Math.hypot(a.x - x, a.z - z) > reach + 200) continue
      for (const [w, c] of [[7, '#14191b'], [4.4, t.route.color || '#ffffff']] as const) { g.strokeStyle = c; g.lineWidth = Math.max(w, w / zoom); g.beginPath(); g.moveTo(b.x, b.z); g.lineTo(a.x, a.z); g.stroke() }
    }
  }
  private arrow(g: CanvasRenderingContext2D, x: number, y: number, size: number, heading: number) {
    const [dx, dy] = this.forth(-Math.cos(heading), Math.sin(heading))
    g.save()
    g.translate(x, y)
    g.rotate(Math.atan2(dy, dx))
    g.beginPath()
    g.moveTo(size, 0); g.lineTo(-size * 0.75, size * 0.7); g.lineTo(-size * 0.35, 0); g.lineTo(-size * 0.75, -size * 0.7)
    g.closePath()
    g.fillStyle = '#fff'
    g.strokeStyle = '#14191b'
    g.lineWidth = 2
    g.stroke()
    g.fill()
    g.restore()
  }
  /** Corner map around the machine, redrawn a few times a second. */
  mini(now: number, goal: number, at?: XY) {
    if (now < this.due || this.small.clientWidth === 0) return
    this.due = now + 90
    const c = this.small, r = Math.min(2, devicePixelRatio), w = c.clientWidth, h = c.clientHeight, g = c.getContext('2d')!
    if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r) }
    g.setTransform(r, 0, 0, r, 0, 0)
    const { x, z, heading } = this.world.driver, zoom = 0.34
    this.scene(g, w, h, zoom, [x, z])
    this.spots.forEach((p, i) => {
      const [e, s] = this.forth(p[0] - x, p[1] - z), u = w / 2 + e * zoom, v = h / 2 + s * zoom
      if (i === goal || u < 0 || v < 0 || u > w || v > h) return
      g.beginPath(); g.arc(u, v, 4, 0, 7); g.fillStyle = '#ffbd0b'; g.fill()
    })
    for (const p of this.patrols) {
      const [e, s] = this.forth(p.x - x, p.z - z), u = w / 2 + e * zoom, v = h / 2 + s * zoom
      g.beginPath(); g.arc(u, v, 5, 0, 7); g.fillStyle = now % 500 < 250 ? '#4a90ff' : '#ff5648'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke()
    }
    if (at) {
      const [e, s] = this.forth(at[0] - x, at[1] - z), k = Math.min(1, (w / 2 - 11) / Math.max(1, Math.abs(e) * zoom), (h / 2 - 11) / Math.max(1, Math.abs(s) * zoom))
      const u = w / 2 + e * zoom * k, v = h / 2 + s * zoom * k
      g.strokeStyle = '#ffbd0bcc'; g.lineWidth = 2; g.setLineDash([5, 5])
      if (!this.way) { g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(u, v); g.stroke() }
      g.setLineDash([])
      g.beginPath(); g.arc(u, v, 6.5, 0, 7); g.fillStyle = '#ffbd0b'; g.fill(); g.strokeStyle = '#14191b'; g.stroke()
    }
    this.arrow(g, w / 2, h / 2, 9, heading)
  }

  open(goal: number) {
    this.goal = goal
    node('city').hidden = false
    this.whole()
    this.pick(goal < 0 ? this.world.current : goal)
    this.rows[this.picked].focus({ preventScroll: true })
  }
  private leave(then: () => void) {
    node('city').hidden = true
    then()
  }
  private whole() {
    // Frame every landmark in the area that the list leaves free.
    const at = this.spots.map(([x, z]) => this.forth(x, z)), lo = [0, 1].map((k) => Math.min(...at.map((p) => p[k]))), hi = [0, 1].map((k) => Math.max(...at.map((p) => p[k])))
    const { left, top, width, height } = node('markers').getBoundingClientRect()
    this.zoom = Math.min((width - 190) / (hi[0] - lo[0]), (height - 130) / (hi[1] - lo[1]))
    const [u, v] = [(innerWidth / 2 - left - width / 2) / this.zoom, (innerHeight / 2 - top - height / 2) / this.zoom]
    this.middle = this.back((lo[0] + hi[0]) / 2 + u, (lo[1] + hi[1]) / 2 + v)
    this.paint()
  }
  private scale(k: number) {
    this.zoom = clamp(this.zoom * k, 0.05, 1.6)
    this.paint()
  }
  private pick(i: number) {
    this.picked = i
    const { x, z } = this.world.driver
    this.spots.forEach((p, j) => {
      const place = j < this.world.places.length, progress = place ? this.world.sims[j].structure.progress : 0
      const d = place ? this.world.distance(j, x, z) : Math.hypot(p[0] - x, p[1] - z)
      this.rows[j].setAttribute('aria-pressed', String(i === j))
      this.rows[j].lastElementChild!.textContent = progress === 100 ? 'Demolido' : (j === this.goal ? 'Destino · ' : '') + (d < 950 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km') + (progress ? ` · ${progress} %` : '')
      this.marks[j].classList.toggle('active', i === j)
      this.marks[j].classList.toggle('done', progress === 100)
    })
    this.rows[i].scrollIntoView({ block: 'nearest' })
    this.paint()
  }
  private paint() {
    const c = this.big, r = Math.min(2, devicePixelRatio), w = innerWidth, h = innerHeight, g = c.getContext('2d')!
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r) }
    g.setTransform(r, 0, 0, r, 0, 0)
    g.imageSmoothingQuality = 'high'
    this.scene(g, w, h, this.zoom, this.middle)
    const place = (x: number, z: number): XY => { const [e, s] = this.forth(x - this.middle[0], z - this.middle[1]); return [w / 2 + e * this.zoom, h / 2 + s * this.zoom] }
    const host = node('markers').getBoundingClientRect()
    this.spots.forEach((p, i) => {
      const [u, v] = place(...p)
      this.marks[i].style.transform = `translate(${(u - host.left).toFixed(1)}px,${(v - host.top).toFixed(1)}px)`
    })
    // Close landmarks would cover one another: show names only where there is room.
    const taken: [number, number][] = []
    for (const i of [this.picked, ...this.spots.keys()]) {
      const [u, v] = place(...this.spots[i]), free = i === this.picked || taken.every(([a, b]) => Math.abs(a - u) > 170 || Math.abs(b - v) > 24)
      this.marks[i].classList.toggle('bare', !free)
      if (free) taken.push([u, v])
    }
    const { x, z, heading } = this.world.driver
    this.arrow(g, ...place(x, z), 13, heading)
  }
}
