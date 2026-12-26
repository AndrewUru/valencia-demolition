import { paintBase } from '../geo/ground.ts'
import { dist, type XY } from '../geo/projection.ts'
import type { Sector } from '../geo/sector.ts'
import { Survey, streetNames } from '../geo/survey.ts'
import { el } from './controls.ts'
import { renderIcons } from './icons.ts'

type Session = { aerial: (survey: Survey) => void; progress: () => number; close: () => void }
export function sectorPlan(sector: Sector, raw: string, game?: Session) {
  const panel = el('sector'),
    pin = el('pin'),
    canvas = el('chart') as HTMLCanvasElement
  const labels = streetNames(sector.roads),
    v = new Survey()
  const ctx = canvas.getContext('2d')!
  const pointers = new Map<number, XY>()
  let map: HTMLCanvasElement | undefined,
    requested = false,
    showNames = true
  if (!game) {
    renderIcons()
    el('loading').hidden = true
    el('noGL').hidden = false
    el('back').hidden = el('views').hidden = true
    panel.classList.add('limited')
  }
  el('count').textContent = String(sector.blocks.length)
  function draw() {
    requested = false
    if (panel.hidden) return
    if (v.tilted) game?.aerial(v)
    const dpi = Math.min(devicePixelRatio, 2),
      w = v.width,
      h = v.height
    ctx.setTransform(dpi, 0, 0, dpi, 0, 0)
    ctx.clearRect(0, 0, w, h)
    const [left, top] = v.screen([-250, -250]),
      size = 500 * v.scale
    if (!v.tilted) {
      if (!map) {
        map = document.createElement('canvas')
        map.width = map.height = 2048
        paintBase(map.getContext('2d')!, map.width, sector, true)
      }
      ctx.save()
      ctx.shadowBlur = 26
      ctx.shadowColor = '#080c1088'
      ctx.drawImage(map, left, top, size, size)
      ctx.restore()
    }
    ctx.lineWidth = 1.5
    ctx.strokeStyle = '#ffcf70b3'
    ctx.strokeRect(left, top, size, size * v.compression)
    const [px, py] = v.screen([0, 0])
    pin.style.left = px + 'px'
    pin.style.top = py + 'px'
    const used = [[px - 51, py - 56, px + 51, py + 10]]
    ctx.font = '700 ' + (w < 620 ? 10.5 : 12) + 'px Inter, Arial, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    if (showNames)
      for (const label of labels) {
        const [x, y] = v.screen(label.mid)
        const a = Math.atan(Math.tan(label.angle) * v.compression)
        let name = label.name
        if (ctx.measureText(name).width > label.length * v.scale * 0.95)
          name = name.replace('Carrer ', 'C. ').replace('Avinguda ', 'Av. ')
        const len = ctx.measureText(name).width
        if (len > label.length * v.scale * 1.04) continue
        const dx = Math.abs(Math.cos(a)) * len * 0.5 + 7,
          dy = Math.abs(Math.sin(a)) * len * 0.5 + 7
        if (
          x < dx ||
          y < dy ||
          x > w - dx ||
          y > h - dy ||
          used.some(([l, t, r, b]) => x + dx > l && x - dx < r && y + dy > t && y - dy < b)
        )
          continue
        used.push([x - dx, y - dy, x + dx, y + dy])
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(a)
        ctx.lineWidth = 3.6
        ctx.strokeStyle = '#273439ed'
        ctx.fillStyle = '#fff9e9'
        ctx.strokeText(name, 0, 0)
        ctx.fillText(name, 0, 0)
        ctx.restore()
      }
    const metres = [100, 50, 25, 10, 5].find((m) => m * v.scale <= 100) ?? 5
    el('scale').style.width = metres * v.scale + 'px'
    el('scale').textContent = metres + ' m'
    el('zoomOut').toggleAttribute('disabled', v.zoom === 1)
    el('zoomIn').toggleAttribute('disabled', v.zoom === 7)
    el('planMode').setAttribute('aria-pressed', String(!v.tilted))
    el('aerialMode').setAttribute('aria-pressed', String(v.tilted))
  }
  function update() {
    if (!requested) {
      requested = true
      requestAnimationFrame(draw)
    }
  }
  function resize() {
    if (panel.hidden) return
    v.width = innerWidth
    v.height = innerHeight
    const dpi = Math.min(devicePixelRatio, 2)
    canvas.width = Math.ceil(v.width * dpi)
    canvas.height = Math.ceil(v.height * dpi)
    update()
  }
  function mode(aerial: boolean) {
    v.tilted = !!game && aerial
    panel.classList.toggle('tilted', v.tilted)
    update()
  }
  function open() {
    panel.hidden = false
    v.home()
    mode(!!game)
    el('pinText').textContent = game ? 'Obra · ' + game.progress() + ' %' : 'Obra'
    resize()
    if (game) el('back').focus({ preventScroll: true })
  }
  function close() {
    if (!game) return
    panel.hidden = true
    // Release the full-screen backing store while retaining the reusable plan.
    canvas.width = canvas.height = 1
    pointers.clear()
    game.close()
  }
  function zoom(factor: number, x?: number, y?: number) {
    v.magnify(factor, x, y)
    update()
  }
  el('zoomIn').onclick = () => zoom(1.4)
  el('zoomOut').onclick = () => zoom(1 / 1.4)
  el('recenter').onclick = () => {
    v.home()
    update()
  }
  pin.onclick = () => {
    v.home()
    zoom(3.6)
  }
  el('planMode').onclick = () => mode(false)
  el('aerialMode').onclick = () => mode(true)
  el('labels').onclick = () => {
    showNames = !showNames
    el('labels').setAttribute('aria-pressed', String(showNames))
    update()
  }
  el('back').onclick = close
  el('downloadMap').onclick = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([raw], { type: 'application/geo+json' }))
    a.download = 'Vara-de-Quart.geojson'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(a.href), 3000)
  }
  canvas.onwheel = (e) => {
    e.preventDefault()
    zoom(Math.exp(-Math.sign(e.deltaY) * 0.18), e.clientX, e.clientY)
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
  }
  canvas.onpointermove = (e) => {
    const a = pointers.get(e.pointerId)
    if (!a) return
    const b: XY = [e.clientX, e.clientY]
    const other = Array.from(pointers.values()).find((p) => p !== a)
    if (other)
      zoom(dist(b, other) / Math.max(1, dist(a, other)), (b[0] + other[0]) / 2, (b[1] + other[1]) / 2)
    else {
      v.pan(b[0] - a[0], b[1] - a[1])
      update()
    }
    pointers.set(e.pointerId, b)
  }
  canvas.onlostpointercapture = (e) => pointers.delete(e.pointerId)
  window.addEventListener('resize', resize)
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || panel.hidden || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Escape' || e.code === 'KeyM') {
      e.preventDefault()
      if (!e.repeat) close()
    } else if (e.key === '+' || e.key === '=') zoom(1.25)
    else if (e.key === '-') zoom(0.8)
    else if (e.code === 'Home') {
      v.home()
      update()
    } else if (e.code.startsWith('Arrow')) {
      e.preventDefault()
      v.pan(
        e.code === 'ArrowRight' ? -50 : e.code === 'ArrowLeft' ? 50 : 0,
        e.code === 'ArrowUp' ? 50 : e.code === 'ArrowDown' ? -50 : 0,
      )
      update()
    }
  })
  if (!game) open()
  return open
}
