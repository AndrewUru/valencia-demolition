import * as T from 'three'
import { random } from '../config.ts'

const SIZE = 256
/** Seamless grain: soft patches in red and fine speckle in green. One lookup replaces noise worked out per pixel. */
function build() {
  const rnd = random(2718), data = new Uint8Array(SIZE * SIZE * 4)
  const layer = (steps: number[]) => {
    const out = new Float32Array(SIZE * SIZE)
    for (const [k, cells] of steps.entries()) {
      const grid = Array.from({ length: cells * cells }, rnd), weight = 0.6 ** k
      for (let y = 0; y < SIZE; y++)
        for (let x = 0; x < SIZE; x++) {
          const u = (x / SIZE) * cells, v = (y / SIZE) * cells, i = Math.floor(u), j = Math.floor(v)
          const smooth = (t: number) => t * t * (3 - 2 * t), a = smooth(u - i), b = smooth(v - j)
          const at = (p: number, q: number) => grid[(p % cells) + (q % cells) * cells]
          out[x + y * SIZE] += weight * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b)
        }
    }
    const low = out.reduce((m, v) => Math.min(m, v), 9), high = out.reduce((m, v) => Math.max(m, v), 0)
    return out.map((v) => (v - low) / (high - low))
  }
  const broad = layer([5, 11, 23]), fine = layer([32, 64, 128])
  for (let i = 0; i < broad.length; i++) data.set([broad[i] * 255, fine[i] * 255, 0, 255], i * 4)
  const map = new T.DataTexture(data, SIZE, SIZE)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}
export const grain = { value: build() }

/** Soft round stain that anchors each tree to the ground. */
function stain() {
  const n = 64, data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const d = Math.hypot((i % n) - 31.5, Math.floor(i / n) - 31.5) / 31.5
    data.set([31, 27, 16, 200 * Math.max(0, 1 - d) ** 1.4], i * 4)
  }
  const map = new T.DataTexture(data, n, n)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}
export const shade = new T.MeshBasicMaterial({ map: stain(), transparent: true, opacity: 0.6, depthWrite: false })
