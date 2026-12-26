import * as T from 'three'
import { random } from '../config.ts'

export function surface(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 8
  map.colorSpace = T.SRGBColorSpace
  return map
}
const rnd = random(803)
export const masonry = surface(512, 512, (c) => {
  c.fillStyle = '#be9072'
  c.fillRect(0, 0, 512, 512)
  const reds = ['#bc5940', '#c06546', '#b15239', '#c66a49', '#aa4b34', '#bd6147', '#c56140', '#d47a55']
  for (let j = 0; j < 20; j++)
    for (let i = -1; i < 10; i++) {
      c.fillStyle = reds[Math.floor(rnd() * reds.length)]
      c.fillRect((i + (j % 2) * 0.5) * 51.2, j * 25.6, 49.8, 24)
      c.fillStyle = '#562b233f'
      c.fillRect((i + (j % 2) * 0.5) * 51.2, j * 25.6, 49.8, 1.8)
    }
  for (let i = 0; i < 22000; i++) {
    c.fillStyle = i % 2 ? '#341a151a' : '#ffe6c119'
    c.fillRect(rnd() * 512, rnd() * 512, rnd() * 5 + 1, 2)
  }
})
const cache = new Map<string, T.MeshStandardMaterial>()
export function bricks(w: number, h: number) {
  const id = w + '-' + h
  if (!cache.has(id)) {
    const map = masonry.clone()
    map.repeat.set(w / 3.05, h / 3.05)
    map.needsUpdate = true
    cache.set(id, new T.MeshStandardMaterial({ map, roughness: 0.94 }))
  }
  return cache.get(id)!
}
export const hazard = new T.MeshStandardMaterial({
  map: surface(256, 64, (c) => {
    c.fillStyle = '#ffb416'
    c.fillRect(0, 0, 256, 64)
    c.fillStyle = '#242526'
    for (let i = -1; i < 5; i++) {
      c.beginPath()
      c.moveTo(i * 64, 64)
      c.lineTo(i * 64 + 32, 64)
      c.lineTo(i * 64 + 68, 0)
      c.lineTo(i * 64 + 36, 0)
      c.fill()
    }
  }),
})
export function label(text: string, fg: string, bg: string, w = 384, h = 128) {
  return new T.MeshStandardMaterial({
    map: surface(w, h, (c) => {
      c.fillStyle = bg
      c.fillRect(0, 0, w, h)
      c.fillStyle = fg
      c.font = 'italic 1000 ' + h * 0.73 + 'px Arial, sans-serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      c.fillText(text, w / 2, h * 0.54, w * 0.9)
    }),
  })
}
export function concrete() {
  const map = surface(1024, 1024, (c) => {
    c.fillStyle = '#bcad99'
    c.fillRect(0, 0, 1024, 1024)
    for (let i = 0; i < 1200; i++) {
      const x = rnd() * 1024,
        y = rnd() * 1024,
        r = rnd() * 105 + 12
      const grad = c.createRadialGradient(x, y, 0, x, y, r)
      const t = rnd() > 0.5 ? '#524940' : '#fff5cd'
      grad.addColorStop(0, t + '13')
      grad.addColorStop(1, t + '00')
      c.fillStyle = grad
      c.fillRect(x - r, y - r, 2 * r, 2 * r)
    }
    for (let i = 0; i < 95000; i++) {
      c.fillStyle = i % 2 ? '#56493a30' : '#fff2dc36'
      c.fillRect(1024 * rnd(), 1024 * rnd(), 1 + 3 * rnd(), 1 + 3 * rnd())
    }
    for (let i = 0; i < 4; i++) {
      c.fillStyle = '#44362a45'
      c.fillRect(0, i * 256, 1024, 1.3)
      c.fillRect(i * 256, 0, 1.4, 1024)
      c.fillStyle = '#fff5e544'
      c.fillRect(0, i * 256 + 2, 1024, 1)
      c.fillRect(i * 256 + 2, 0, 1, 1024)
      let x = rnd() * 1000,
        y = rnd() * 1000
      c.beginPath()
      c.moveTo(x, y)
      for (let j = 0; j < 30; j++) {
        x += rnd() * 14 - 6
        y += rnd() * 9
        c.lineTo(x, y)
      }
      c.strokeStyle = '#49372a61'
      c.stroke()
    }
    for (let i = 0; i < 60; i++) {
      c.fillStyle = '#45332221'
      c.fillRect(rnd() * 1024, 1024 * rnd(), rnd() * 45, rnd() * 3)
    }
  })
  map.repeat.set(16, 16)
  return new T.MeshStandardMaterial({ map, roughness: 0.98 })
}
export const shadeMap = surface(128, 128, (c) => {
  const g = c.createRadialGradient(64, 64, 5, 64, 64, 63)
  g.addColorStop(0, '#1f1713e0')
  g.addColorStop(0.58, '#29170c70')
  g.addColorStop(1, '#29170c00')
  c.fillStyle = g
  c.fillRect(0, 0, 128, 128)
})
export const shadow = new T.MeshBasicMaterial({
  map: shadeMap,
  transparent: true,
  opacity: 0.66,
  depthWrite: false,
})
