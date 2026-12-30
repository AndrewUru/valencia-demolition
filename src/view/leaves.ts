import * as T from 'three'
import { random } from '../config.ts'
import { reveal } from './reveal.ts'

const SIZE = 128
/** A sprig of leaves, white with its outline in the alpha. Drawn by hand of the program, so it needs no file. */
function sprig() {
  const r = random(4242), light = new Float32Array(SIZE * SIZE), cover = new Float32Array(SIZE * SIZE)
  for (let n = 0; n < 74; n++) {
    const a = r() * 6.283, d = Math.sqrt(r()) * 47, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, turn = a + (r() - 0.5) * 1.6, long = 9 + r() * 6, wide = long * 0.42, shade = 0.62 + r() * 0.38
    const c = Math.cos(turn), s = Math.sin(turn)
    for (let j = Math.floor(y - long); j <= y + long; j++) for (let i = Math.floor(x - long); i <= x + long; i++) {
      if (i < 1 || j < 1 || i > SIZE - 2 || j > SIZE - 2) continue
      const u = ((i - x) * c + (j - y) * s) / long, v = (-(i - x) * s + (j - y) * c) / wide, edge = 1 - u * u - Math.abs(v)
      if (edge < 0) continue
      cover[i + j * SIZE] = 1
      light[i + j * SIZE] = shade * (Math.abs(v) < 0.12 ? 1.12 : 1)
    }
  }
  const data = new Uint8Array(SIZE * SIZE * 4)
  // Under the gaps the colour goes on, so that the reduced copies have no dark edges.
  for (let i = 0; i < SIZE * SIZE; i++) { const v = Math.min(255, (light[i] || 0.75) * 235); data.set([v, v, v, cover[i] * 255], i * 4) }
  const map = new T.DataTexture(data, SIZE, SIZE)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  map.anisotropy = 4
  return map
}
export const sprigs = { value: sprig() }
export const breeze = { value: 0 }
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
export function blow(dt: number) { if (!still) breeze.value = (breeze.value + dt) % 628.3 }

/** Added to the shader of any foliage. `leaf` holds the place on the sprig and whether the corner belongs to one. */
export const LEAF = {
  vertexCommon: '#include <common>\nattribute vec3 leaf; varying vec3 vSprig; uniform float breeze;',
  vertexMove: `#include <begin_vertex>
    vSprig = leaf;
    #ifdef USE_INSTANCING
      if (leaf.z > .5) {
        float when = breeze * 1.7 + instanceMatrix[3][0] * .37 + instanceMatrix[3][2] * .29;
        transformed.xz += vec2(sin(when + position.y * 3.), cos(when * .83 + position.x * 4.)) * .022 * (leaf.y + .3);
      }
    #endif`,
  fragmentCommon: '#include <common>\nvarying vec3 vSprig; uniform sampler2D sprigs;',
  // Far copies of the picture lose cover, so they ask for less.
  cut: `if (vSprig.z > .5) { vec4 s = texture2D(sprigs, vSprig.xy); if (s.a < .42) discard; diffuseColor.rgb *= s.r * 1.12; }`,
}
/** Shadow of the leaves themselves and not of the cards that carry them. */
export const leafDepth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })
leafDepth.onBeforeCompile = (s) => {
  s.uniforms.sprigs = sprigs; s.uniforms.breeze = breeze
  s.vertexShader = s.vertexShader.replace('#include <common>', LEAF.vertexCommon).replace('#include <begin_vertex>', LEAF.vertexMove)
  s.fragmentShader = s.fragmentShader.replace('#include <common>', LEAF.fragmentCommon).replace('#include <map_fragment>', 'if (vSprig.z > .5 && texture2D(sprigs, vSprig.xy).a < .42) discard;')
}

export type Corner = (p: [number, number, number], n: [number, number, number], light: number, leaf: [number, number, number]) => void
/** Sprigs scattered over an uneven crown. Their light is that of the whole crown, so it looks round and not like a pack of cards. */
export function sprinkle(count: number, centre: [number, number, number], size: [number, number, number], seed: number, scale: number, corner: Corner) {
  const r = random(seed), at = new T.Vector3(), out = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3()
  for (let i = 0; i < count; i++) {
    // Even spread over the sphere, a little less from below.
    const h = 1 - (2 * (i + 0.5)) / count, a = i * 2.39996 + r() * 0.5, k = Math.sqrt(1 - h * h), depth = 0.72 + r() * 0.3
    out.set(Math.cos(a) * k, h * 0.94 + 0.06, Math.sin(a) * k).normalize()
    at.set(centre[0] + out.x * size[0] * depth, centre[1] + out.y * size[1] * depth, centre[2] + out.z * size[2] * depth)
    // Half facing outwards, half at any angle.
    const face = new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(1.7).add(out).normalize()
    u.set(0, 1, 0).cross(face).normalize(); v.copy(face).cross(u)
    const spin = r() * 6.283, c = Math.cos(spin), s = Math.sin(spin), l = scale * (0.8 + r() * 0.5), light = 0.7 + 0.34 * (out.y * 0.5 + 0.5) + (r() - 0.5) * 0.16
    const p = (x: number, y: number): [number, number, number] => { const X = (x * c - y * s) * l, Y = (x * s + y * c) * l; return [at.x + u.x * X + v.x * Y, at.y + u.y * X + v.y * Y, at.z + u.z * X + v.z * Y] }
    const n: [number, number, number] = [out.x, out.y + 0.25, out.z]
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) corner(p(x, y), n, light, [x * 0.5 + 0.5, y * 0.5 + 0.5, 1])
  }
}

/** Street tree seen from close: a crown of radius 1 around the origin, with a dark heart. */
export function leafyCrown() {
  const position: number[] = [], normal: number[] = [], color: number[] = [], leaf: number[] = [], heart = new T.IcosahedronGeometry(1, 1).getAttribute('position')
  for (let i = 0; i < heart.count; i++) {
    const x = heart.getX(i), y = heart.getY(i), z = heart.getZ(i), k = 0.7 + 0.07 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4)
    position.push(x * k, y * k, z * k); normal.push(x, y + 0.2, z); color.push(...[1, 1, 1].map(() => 0.42 + 0.2 * (y * 0.5 + 0.5))); leaf.push(0, 0, 0)
  }
  sprinkle(58, [0, 0, 0], [1, 0.98, 1], 71, 0.34, (p, n, light, l) => { position.push(...p); normal.push(...n); color.push(light, light, light); leaf.push(...l) })
  const g = new T.BufferGeometry()
  for (const [name, list] of [['position', position], ['normal', normal], ['color', color], ['leaf', leaf]] as const) g.setAttribute(name, new T.Float32BufferAttribute(list, 3))
  return g
}
export const leafy = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
leafy.onBeforeCompile = (s) => {
  s.uniforms.sprigs = sprigs; s.uniforms.breeze = breeze
  s.vertexShader = s.vertexShader.replace('#include <common>', LEAF.vertexCommon).replace('#include <begin_vertex>', LEAF.vertexMove)
  // The light comes from the crown as a whole: the back of a leaf is as bright as its face.
  s.fragmentShader = s.fragmentShader.replace('#include <common>', LEAF.fragmentCommon).replace('#include <color_fragment>', '#include <color_fragment>\n' + LEAF.cut)
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);')
}
reveal(leafy)
