import { random } from '../config.ts'
import type { XY } from './projection.ts'
import { toNorth, type Sector } from './sector.ts'

// Shared cartography for the ground material and the independent 2D plan.
// Draw the entire network by layer to keep junctions continuous.
export function paintBase(c: CanvasRenderingContext2D, size: number, sector: Sector, plan = false) {
  const { roads, plots, blocks, items } = sector
  const rnd = random(229)
  c.save()
  c.setTransform(size / 500, 0, 0, size / 500, size / 2, size / 2)
  c.fillStyle = plan ? '#d8d1bc' : '#c3b39c'
  c.fillRect(-250, -250, 500, 500)
  function path(points: XY[]) {
    c.beginPath()
    for (const [x, z] of points) c.lineTo(x, z)
  }
  function line(points: XY[], w: number, col: string) {
    path(points)
    c.strokeStyle = col
    c.lineWidth = w
    c.stroke()
  }
  function disk(x: number, z: number, r: number, col: string) {
    c.beginPath()
    c.arc(x, z, r, 0, Math.PI * 2)
    c.fillStyle = col
    c.fill()
  }
  for (const p of plots) {
    path(p.path)
    c.fillStyle = p.kind === 'green' ? '#809960' : p.kind === 'parking' ? '#888986' : '#bd9b72'
    c.fill()
    if (p.kind === 'parking') {
      c.save()
      c.clip()
      c.fillStyle = '#efe6d3'
      const [x, z] = p.path[0],
        [u, v] = p.path[1]
      c.translate(x, z)
      c.rotate(Math.atan2(v - z, u - x))
      for (let y = -110; y <= 110; y += 14) for (let j = -42; j <= 42; j++) c.fillRect(j * 2.6, y, 0.16, 4.7)
      c.restore()
    }
  }
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const major = roads.filter((r) => !r.walk && !r.cycle)
  for (const r of major) line(r.path, r.width + 4.9, '#a69b8a')
  for (const r of major) line(r.path, r.width + 4.3, plan ? '#faf1dc' : '#ddcbb1')
  for (const r of roads) if (r.walk && !r.crossing) line(r.path, r.width, '#e1d3bc')
  for (const r of major) line(r.path, r.width + 0.65, '#efebda')
  for (const r of major) line(r.path, r.width, plan ? '#737f7f' : '#636665')
  c.lineCap = 'butt'
  for (const r of major)
    if (r.width >= 6.2) {
      c.setLineDash([3.2, 3])
      line(r.path, 0.22, '#fff8dcde')
      c.setLineDash([])
    }
  for (const r of roads)
    if (r.cycle) {
      line(r.path, r.width + 0.35, '#f8e2c6')
      line(r.path, r.width, plan ? '#399d9a' : '#ae6551')
    }
  for (const r of roads)
    if (r.crossing) {
      c.setLineDash([0.6, 0.54])
      line(r.path, 2.8, '#fffbea')
      c.setLineDash([])
    }
  if (!plan) {
    for (let i = 0; i < 58000; i++) {
      c.fillStyle = rnd() > 0.5 ? '#5c4d391b' : '#fbeedb24'
      c.fillRect(rnd() * 500 - 250, rnd() * 500 - 250, rnd() * 1.8 + 0.15, 0.5)
    }
  }
  for (const b of blocks) {
    const shift = toNorth([b.height * 0.62, -b.height * 0.76])
    c.save()
    c.translate(...shift)
    path(b.path)
    c.fillStyle = plan ? '#43545443' : '#32333761'
    c.fill()
    c.restore()
    path(b.path)
    c.strokeStyle = '#49392d35'
    c.lineWidth = 1.6
    c.stroke()
    if (plan) {
      c.fillStyle = ['#f6eddc', '#fff7e6', '#eae5d8', '#ffebd4'][b.variant % 4]
      c.fill()
      c.strokeStyle = '#968e7c'
      c.lineWidth = 0.54
      c.stroke()
      c.save()
      c.clip()
      c.translate(...b.path[0])
      c.rotate(Math.atan2(b.path[1][1] - b.path[0][1], b.path[1][0] - b.path[0][0]))
      c.fillStyle = '#7d715d20'
      for (let i = -100; i < 100; i += 6) c.fillRect(i, -100, 0.5, 200)
      c.restore()
    }
  }
  for (const {
    kind,
    at: [x, z],
    yaw,
    seed,
  } of items) {
    if (kind === 'tree') {
      disk(x + 2.4, z + 1, 2.18, '#33381d55')
      if (plan) {
        disk(x, z, 2.2, '#59775b')
        disk(x - 0.5, z - 0.43, 1.91, seed % 2 ? '#90b36f' : '#80a16c')
      }
    } else if (kind === 'car') {
      c.save()
      c.translate(x, z)
      c.rotate(-yaw)
      c.fillStyle = '#26252070'
      c.fillRect(-1.6, -0.83, 4.4, 2.22)
      if (plan) {
        c.fillStyle = ['#ebddcc', '#364950', '#ca694c', '#8dacae'][seed % 4]
        c.fillRect(-2, -0.85, 4, 1.7)
      }
      c.restore()
    }
  }
  if (plan) {
    const lot = plots.find((p) => p.kind === 'lot' && p.path.some(([x, z]) => Math.hypot(x, z) < 40))
    if (lot) {
      path(lot.path)
      c.fillStyle = '#ffc134'
      c.fill()
      c.strokeStyle = '#322d22'
      c.lineWidth = 1.6
      c.stroke()
    }
    c.strokeStyle = '#504b413b'
    c.lineWidth = 0.32
    for (let i = -200; i <= 200; i += 50) {
      c.beginPath()
      c.moveTo(i, -250)
      c.lineTo(i, 250)
      c.moveTo(-250, i)
      c.lineTo(250, i)
      c.stroke()
    }
  }
  c.restore()
}
