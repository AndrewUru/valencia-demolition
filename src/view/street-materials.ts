import * as T from 'three'
import { grain } from './grain.ts'
import { reveal } from './reveal.ts'
import { surface } from './surfaces.ts'

/** One linear texture per finish. Three reads height from R, roughness from G
 * and metalness from B. Pale stone is porous; paint chips expose polished steel. */
function finish(steel: boolean) {
  const { width, height } = grain.value.image, data = grain.value.image.data!
  const packed = new Uint8Array(data.length)
  for (let i = 0; i < data.length; i += 4) {
    const patches = data[i] / 255, flecks = data[i + 1] / 255
    const chipped = T.MathUtils.smoothstep(patches * 0.6 + flecks * 0.4, 0.64, 0.77)
    packed[i] = 45 + flecks * 150 + patches * 40 - chipped * 35
    packed[i + 1] = steel ? 128 + flecks * 42 - chipped * 86 : 174 + flecks * 78
    packed[i + 2] = steel ? 22 + chipped * 225 : 0
    packed[i + 3] = 255
  }
  const map = new T.DataTexture(packed, width, height)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = map.needsUpdate = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  const mat = new T.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: steel ? 1 : 0, bumpScale: steel ? 0.0012 : 0.004,
    roughnessMap: map, metalnessMap: steel ? map : null, bumpMap: map,
  })
  reveal(mat)
  return mat
}
export const stone = finish(false), enamel = finish(true)

/** Kit batches discard UVs. Project each flat face along its dominant normal. */
export function projectSurface(g: T.BufferGeometry) {
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i))
    uv[i * 2] = x > y && x > z ? p.getZ(i) : p.getX(i)
    uv[i * 2 + 1] = y > x && y > z ? p.getZ(i) : p.getY(i)
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return g
}

const shops = [
  ['FORN DE PA', '#713428', '#ffd79c'], ['CAFÉ', '#15444b', '#a8fff3'],
  ['FLORS', '#453153', '#ffafb8'], ['LLIBRERIA', '#334465', '#ffe6bd'],
  ['ORXATERIA', '#24403b', '#ffd187'], ['FRUITES', '#812b2e', '#fff2cd'],
  ['FERRETERIA', '#243c51', '#9cdaff'], ['BAR', '#552937', '#ff896a'],
]
/** Separate atlases keep the painted sign dark between the illuminated tubes. */
function atlas(light: boolean) {
  return surface(1024, 128 * shops.length, (c) => {
    c.font = 'bold 78px Inter, Arial, sans-serif'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    shops.forEach(([text, ground, ink], i) => {
      const y = 128 * i
      c.fillStyle = light ? '#000000' : ground
      c.fillRect(0, y, 1024, 128)
      c.lineWidth = 4
      c.strokeStyle = c.fillStyle = ink
      c.strokeRect(25, y + 15, 974, 98)
      c.fillText(text, 512, y + 66, 880)
    })
  })
}
export const lettering = new T.MeshStandardMaterial({
  map: atlas(false), emissiveMap: atlas(true), emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.45,
})
lettering.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute float shopRow;')
    .replace('#include <uv_vertex>', `#include <uv_vertex>
      vMapUv.y = (shopRow + .04 + vMapUv.y * .92) / ${shops.length}.0;
      vEmissiveMapUv = vMapUv;`)
}
reveal(lettering)
export const shopIndex = (tone: number) => Math.floor(tone) % shops.length
