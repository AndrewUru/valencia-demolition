import * as T from 'three'
import { random } from '../config.ts'
import type { Block, City, Ground, Street } from '../geo/city.ts'
import { roofCatalog } from '../geo/roofs.ts'
import { AIR, air } from './air.ts'
import { drape, type River } from '../geo/river.ts'
import { contains, pointDistance, type XY } from '../geo/projection.ts'
import { spaced } from '../traffic/network.ts'
import { triangles } from './garden.ts'
import { grain } from './grain.ts'
import { asphaltPhoto, grassPhoto, pavingPhoto } from './photo-surfaces.ts'
import { numberOf } from './layout.ts'
import { leafDepth, leafy, leafyCrown } from './leaves.ts'
import { reveal } from './reveal.ts'

// The source photographs are embedded so the standalone build works offline.
const photo = (url: string) => {
  if (typeof document === 'undefined') return grain.value
  const map = new T.TextureLoader().load(url)
  map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.anisotropy = 4
  return map
}
const grassMap = { value: photo(grassPhoto) }, asphaltMap = { value: photo(asphaltPhoto) }, pavingMap = { value: photo(pavingPhoto) }
const roofReady = { value: 0 }
const roofTexture = typeof document === 'undefined' ? new T.Texture() : new T.TextureLoader().load(roofCatalog.atlas.image, () => { roofReady.value = 1 })
roofTexture.colorSpace = T.SRGBColorSpace
// Each building has a small, padded patch. Disabling mipmaps avoids blending neighbouring roofs.
roofTexture.generateMipmaps = false
roofTexture.minFilter = roofTexture.magFilter = T.LinearFilter
const roofAtlas = { value: roofTexture }

const TILE = 240
/** Distances at which a tile is built, drops its trees and is discarded. Fog hides the edge. */
const WOODS = 620

const walls = [0xe3d3b4, 0xd9c19a, 0xe9e0cd, 0xd2b48f, 0xc98f6b, 0xdccfb8, 0xb8795a, 0xe6dac2, 0xcfc6b5, 0xd8b98d, 0xc7b8a1, 0xeee7d8]
const roofs = [0xb7aea0, 0xa8543c, 0xb56a4c, 0xc2b9aa, 0x9f9a90, 0xb2604a]

/** Windows, balconies and shop fronts are worked out in the shader from the position on each wall. */
const facade = new T.MeshLambertMaterial({ vertexColors: true })
facade.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, air)
  s.uniforms.grain = grain
  s.uniforms.roofAtlas = roofAtlas
  s.uniforms.roofReady = roofReady
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 wall; attribute vec2 roofUV; varying vec4 vWall; varying vec2 vRoof; varying float vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvWall = wall; vRoof = roofUV; vFar = -mvPosition.z;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec4 vWall; varying vec2 vRoof; varying float vFar; uniform sampler2D grain; uniform sampler2D roofAtlas; uniform float roofReady;
      ${AIR}
      // Glass of this point, and light that comes out through it.
      float mirror = 0.; vec3 inside = vec3(0.);
      float band(float v, float a, float b) { float w = fwidth(v) * .7 + .004; return smoothstep(a - w, a + w, v) * (1. - smoothstep(b - w, b + w, v)); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      // u along the wall, height, height of the building and a number of its own.
      if (vWall.x > -.5) {
        // Rounded: the last digits change from one pixel to the next and would spoil the sums below.
        float top = vWall.z, seed = floor(vWall.w * 4096. + .5) / 4096., y = vWall.y;
        float fade = 1. - smoothstep(140., 520., vFar);
        float weather = texture2D(grain, vec2(vWall.x, y) * .035 + seed).r;
        diffuseColor.rgb *= .91 + weather * .18;
        float modern = step(.58, seed) * step(18., top);
        float ground = top > 7. ? 3.9 : 0.;
        if (y < ground) {
          // Some ground floors have shopfronts; the others have residential entrances.
          float cell = floor(vWall.x / 4.6), u = fract(vWall.x / 4.6);
          float kind = fract(sin(cell * 12.7 + seed * 78.2) * 43758.5);
          float shops = step(.32, seed);
          vec3 stone = mix(diffuseColor.rgb * .76, vec3(.36, .34, .31), .28);
          float opening = band(u, mix(.38, .1, shops), mix(.62, .9, shops)) * band(y, .12, mix(2.6, 3.1, shops));
          vec3 frontage = kind < .3 ? vec3(.3, .31, .32) : kind < .72 ? vec3(.1, .14, .16) : vec3(.23, .15, .1);
          float close = 1. - smoothstep(45., 130., vFar);
          if (kind < .3) frontage *= 1.25 + .35 * sin(y * 52.) * close;
          else if (kind < .72) {
            // Shop window: plinth, two uprights and a transom.
            float bars = max(max(band(u, .355, .372), band(u, .628, .645)), max(band(y, 2.42, 2.5), max(band(u, .1, .118), band(u, .882, .9))));
            frontage = mix(frontage, vec3(.42, .4, .36) * (.5 + kind), bars * close);
            frontage = mix(frontage, stone * .7, (1. - smoothstep(.42, .46, y)) * step(u, .355));
          } else {
            // Panelled wooden doors with a handle.
            float leaf = fract(u * 6.), panels = band(leaf, .16, .84) * max(band(y, .35, 1.25), band(y, 1.45, 2.6));
            frontage *= .8 + .45 * panels * close;
            frontage = mix(frontage, vec3(.07, .05, .04), band(leaf, -.02, .035) * close);
          }
          diffuseColor.rgb = mix(stone, frontage, opening * mix(.55, .92, fade));
          float signboard = band(y, 3.15, 3.5) * band(u, .06, .94) * shops * step(.48, kind);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(.42, .12, .08), vec3(.07, .24, .2), step(.6, fract(kind * 13.7))), mix(vec3(.08, .13, .24), vec3(.62, .5, .28), step(.5, fract(kind * 29.3))), step(.5, fract(kind * 5.9))), signboard * fade);
          diffuseColor.rgb *= 1. - .12 * band(y, 3.65, 3.85) * fade;
          mirror = opening * shops * step(.3, kind) * step(kind, .72) * .85;
          // At night some shops leave their lights on, brighter towards the ceiling.
          inside = mix(vec3(1., .6, .27), vec3(.7, .88, 1.), step(.8, kind)) * mirror * step(.5, fract(kind * 7.3)) * (.3 + .3 * smoothstep(0., 3., y));
        } else {
          float level = max(2.7, (top - ground) / max(1., floor((top - ground) / 3.15)));
          float cellW = 2.6 + fract(seed * 7.31) * 1.3, u = fract(vWall.x / cellW), v = fract((y - ground) / level);
          float id = fract(sin(dot(vec2(floor(vWall.x / cellW), floor((y - ground) / level)), vec2(12.9, 78.2)) + seed * 40.) * 43758.5);
          float narrow = mix(mix(.24, .33, fract(seed * 3.7)), .14, modern);
          float bottom = mix(.13, .08, modern), upper = mix(.76, .84, modern);
          float hole = band(u, narrow, 1. - narrow) * band(v, bottom, upper);
          // The pane stands a hand's breadth inside the wall: from one side, the jamb hides part of it.
          vec3 wallN = inverseTransformDirection(normalize(vNormal), viewMatrix), toEye = inverseTransformDirection(normalize(vViewPosition), viewMatrix);
          float ahead = max(.28, dot(toEye, wallN));
          vec2 slide = vec2(dot(toEye, vec3(-wallN.z, 0., wallN.x)), toEye.y) / ahead * .17 * (1. - modern * .5) * (1. - smoothstep(60., 160., vFar));
          float glass = hole * band(u + slide.x / cellW, narrow, 1. - narrow) * band(v + slide.y / level, bottom, upper);
          float jamb = hole - glass;
          float frame = band(u, narrow - .045, 1.045 - narrow) * band(v, bottom - .04, upper + .045);
          float blind = step(.57, id) * step(.76 - (id - .5) * .75, v) * (1. - modern);
          mirror = glass * (1. - blind) * mix(.8, 1., modern);
          float home = step(.7, fract(id * 17.3 + seed));
          inside = mix(vec3(1., .5, .17), vec3(1., .74, .42), fract(id * 5.1)) * glass * home * mix(.6, .25, blind) * (.55 + .5 * fract(id * 31.7)) * (.75 + .35 * v);
          vec3 pane = mix(vec3(.095, .14, .17) + .08 * id, vec3(.48, .43, .34), blind);
          pane = mix(pane, vec3(.18, .27, .31) + .07 * id, modern);
          diffuseColor.rgb *= 1. - .1 * band(v, .93, 1.) * fade;
          diffuseColor.rgb *= 1. - .15 * frame * fade;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25, frame * (1. - glass) * fade);
          diffuseColor.rgb = mix(diffuseColor.rgb, pane, glass * mix(.62, .94, fade));
          diffuseColor.rgb *= 1. - .52 * jamb;
          // Sills, balcony slabs and fine iron rails add depth without new objects.
          float sill = band(u, narrow - .08, 1.08 - narrow) * band(v, bottom - .06, bottom - .015);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .67, sill * fade);
          float balcony = step(.48, fract(seed * 9.7)) * (1. - modern);
          float railWidth = band(u, narrow - .1, 1.1 - narrow);
          float slab = railWidth * band(v, .01, .07);
          float rails = railWidth * band(v, .08, .31) * max(band(v, .26, .29), step(.78, fract(u * 15.)) * .7);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .19, .17), (slab + rails * .8) * balcony * fade);
          diffuseColor.rgb *= 1. - .18 * smoothstep(top - .5, top - .3, y) * fade;
        }
      } else if (vWall.x > -1.5) {
        if (vRoof.x > 0.) {
          // PNOA colours and plan-view patterns apply only to the horizontal roof.
          if (roofReady > .5) diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(roofAtlas, vRoof).rgb, .8 * (1. - smoothstep(220., 750., vFar)));
        } else {
        // Fine roof seams and broad weathering remain subtle from the air.
        vec2 p = vWall.yz;
        float weather = texture2D(grain, p * .025).r;
        float seam = 1. - smoothstep(.015, .015 + fwidth(p.x * .4), abs(fract(p.x * .4) - .5));
        diffuseColor.rgb *= .88 + .2 * weather - .09 * seam * (1. - smoothstep(100., 350., vFar));
        }
      }`)
    .replace('#include <opaque_fragment>', `
      if (mirror > .01) {
        vec3 eye = normalize(vViewPosition);
        float facing = max(dot(eye, normal), 0.);
        vec3 bounce = inverseTransformDirection(reflect(-eye, normal), viewMatrix);
        // Low rays meet the houses across the street, not the sky.
        vec3 street = airHorizon * mix(.14, .22, airDay);
        outgoingLight = mix(outgoingLight, mix(street, airTone(bounce), smoothstep(.02, .3, bounce.y)), mirror * (.1 + .75 * pow(1. - facing, 4.)));
      }
      outgoingLight += inside * airLamps * 1.5;
      #include <opaque_fragment>`)
}
/** Streets: `lane` holds metres from the middle, metres along, half width and whether cars use it. */
const asphalt = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
asphalt.onBeforeCompile = (s) => {
  s.uniforms.grain = grain
  s.uniforms.asphaltPhoto = asphaltMap
  s.uniforms.pavingPhoto = pavingMap
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 lane; varying vec4 vLane; varying vec2 vPlan; varying float vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLane = lane; vPlan = position.xz; vFar = -mvPosition.z;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vLane; varying vec2 vPlan; varying float vFar; uniform sampler2D grain; uniform sampler2D asphaltPhoto; uniform sampler2D pavingPhoto;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float broad = texture2D(grain, vPlan * .018).r;
      float fine = texture2D(grain, vPlan * .16).g;
      vec3 photoColor = vLane.w > .5 ? texture2D(asphaltPhoto, vPlan * .20).rgb : texture2D(pavingPhoto, vPlan * .18).rgb;
      float textureValue = dot(photoColor, vec3(.2126, .7152, .0722));
      float closeDetail = 1. - smoothstep(100., 550., vFar);
      diffuseColor.rgb *= .91 + broad * .14 + (fine - .5) * .1 * closeDetail;
      diffuseColor.rgb *= mix(1., clamp(.65 + textureValue * 1.35, .65, 1.25), closeDetail);
      if (vLane.w > .5) {
        float lanes = max(1., floor((vLane.z * 2. - 1.) / 3.3 + .5)), pace = (vLane.z * 2. - 1.) / lanes;
        float across = (vLane.x + vLane.z - .5) / pace, aa = fwidth(across) + .02;
        float line = 1. - smoothstep(.025, .025 + aa, abs(fract(across + .5) - .5));
        float inner = step(.5, across) * step(across, lanes - .5);
        float dash = step(fract(vLane.y / 8.), .42);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .71, .66), line * inner * dash * .8 * (1. - smoothstep(60., 420., vFar)));
        diffuseColor.rgb *= 1. - .12 * smoothstep(vLane.z - .6, vLane.z - .1, abs(vLane.x));
      }`)
}
const flat = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
flat.onBeforeCompile = (s) => {
  s.uniforms.grain = grain
  s.uniforms.grassPhoto = grassMap
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float cover; varying float vCover; varying vec2 vPlan;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvCover = cover; vPlan = position.xz;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vCover; varying vec2 vPlan; uniform sampler2D grain; uniform sampler2D grassPhoto;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      float variation = texture2D(grain, vPlan * .012).r;
      float detail = texture2D(grain, vPlan * .09).g;
      if (vCover < 2.5) {
        vec3 grass = texture2D(grassPhoto, vPlan * .16).rgb;
        float textureValue = dot(grass, vec3(.2126, .7152, .0722));
        diffuseColor.rgb *= (.84 + variation * .23 + detail * .1) * clamp(.72 + textureValue * 1.3, .72, 1.25);
        // Mown bands help distinguish sports fields from ordinary lawns.
        if (vCover > 1.5) diffuseColor.rgb *= .96 + .04 * sin(vPlan.x * .22);
        if (vCover < .5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.43, .35, .23), smoothstep(.65, .9, variation) * .25);
      } else diffuseColor.rgb *= .94 + variation * .12;`)
}
const greens: Record<Ground, number> = { park: 0x71894c, grass: 0x648e41, pitch: 0x4f8a56, water: 0x4c8d95 }

const crown = new T.IcosahedronGeometry(1, 1), trunk = new T.CylinderGeometry(0.7, 1, 1, 5).translate(0, 0.5, 0)
const leaf = new T.MeshLambertMaterial(), bark = new T.MeshLambertMaterial({ color: 0x6d573f })
leaf.onBeforeCompile = (s) => {
  s.uniforms.grain = grain
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = position * 2.3 + instanceMatrix[3].xyz;')
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeaf; uniform sampler2D grain;')
    .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= .58 + .85 * texture2D(grain, vLeaf.xy * .1 + vLeaf.zz * vec2(.071, -.063)).g;')
}
reveal(leaf)
reveal(bark)
{
  // Uneven crowns read as foliage even with few triangles.
  const p = crown.getAttribute('position'), r = random(31), seen = new Map<string, number>()
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join()
    if (!seen.has(key)) seen.set(key, 0.8 + r() * 0.34)
    const k = seen.get(key)!
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k)
  }
  // Rounded by its light, although it has few faces.
  const n = crown.getAttribute('normal')
  for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i) + 0.2, p.getZ(i)); n.setXYZ(i, p.getX(i) / l, (p.getY(i) + 0.2) / l, p.getZ(i) / l) }
}
/** Trees around the player that have leaves of their own, and the most of them at once. */
const CLOSE = 260

type Tile = { x: number; z: number; blocks: Block[]; streets: { street: Street; from: number; run: number }[]; grounds: { kind: Ground; ring: XY[] }[]; trees: XY[]; group?: T.Group; woods?: T.InstancedMesh[]; down: Set<number> }

/** Everything around the landmarks. Tiles are built as the machine comes near and dropped when it leaves. */
export class CityView {
  readonly group = new T.Group()
  private tiles = new Map<string, Tile>()
  private pose = new T.Matrix4()
  private pitches: { ring: XY[]; centre: XY }[]
  private river?: River
  /** Metres of city that are built. What is well beyond is dropped. */
  far = 1250
  private close = new T.InstancedMesh(leafyCrown(), leafy, CLOSE)
  private shown = new Map<string, { t: Tile; k: number }>()
  private from = { x: Infinity, z: Infinity, reach: -1 }
  constructor(city: City, river?: River) {
    this.river = river
    Object.assign(this.close, { count: 0, frustumCulled: false, castShadow: true, receiveShadow: true, customDepthMaterial: leafDepth })
    this.close.setColorAt(0, tint.setHex(0xffffff))
    this.pitches = city.grounds.filter((g) => g.kind === 'pitch').map((g) => ({ ring: [...g.ring, g.ring[0]], centre: middle(g.ring) }))
    const at = (x: number, z: number) => {
      const i = Math.floor(x / TILE), j = Math.floor(z / TILE), key = i + ',' + j
      let t = this.tiles.get(key)
      if (!t) this.tiles.set(key, (t = { x: (i + 0.5) * TILE, z: (j + 0.5) * TILE, blocks: [], streets: [], grounds: [], trees: [], down: new Set() }))
      return t
    }
    for (const b of city.blocks) if (!b.dressed) at(...b.ring[0]).blocks.push(b)
    for (const g of city.grounds) at(...middle(g.ring)).grounds.push(g)
    for (const p of city.trees) at(...p).trees.push(p)
    for (let street of city.streets) {
      if (river && street.walk && street.line.some((p, i) => river.inside(...p) || (i && river.inside((p[0] + street.line[i - 1][0]) / 2, (p[1] + street.line[i - 1][1]) / 2)))) street = { ...street, line: spaced(street.line, 4) }
      let run = 0
      street.line.forEach((p, i) => {
        if (!i) return
        const q = street.line[i - 1]
        at((p[0] + q[0]) / 2, (p[1] + q[1]) / 2).streets.push({ street, from: i - 1, run })
        run += Math.hypot(p[0] - q[0], p[1] - q[1])
      })
    }
  }
  /** Build what is near a point: everything at once, or the closest missing tile. */
  update(x: number, z: number, all = false) {
    let next: Tile | undefined, best = this.far
    for (const t of this.tiles.values()) {
      const d = Math.hypot(t.x - x, t.z - z)
      if (t.group) {
        if (d > this.far * 1.36) this.drop(t)
        else { t.group.visible = d < this.far * 1.12; for (const m of t.woods!) m.visible = d < Math.min(WOODS, this.far * 0.6) }
      } else if (d < this.far) {
        if (all) this.make(t, d < WOODS)
        else if (d < best) { best = d; next = t }
      }
    }
    if (next) this.make(next, best < WOODS)
    return !!next
  }
  /** Give the trees within `reach` a crown with leaves, in place of the simple one. */
  foliage(x: number, z: number, reach: number) {
    if (reach === this.from.reach && Math.hypot(x - this.from.x, z - this.from.z) < 10) return
    this.from = { x, z, reach }
    const next: { t: Tile; k: number; key: string; d: number }[] = []
    if (reach) for (let i = Math.floor((x - reach) / TILE); i <= Math.floor((x + reach) / TILE); i++) for (let j = Math.floor((z - reach) / TILE); j <= Math.floor((z + reach) / TILE); j++) {
      const key = i + ',' + j, t = this.tiles.get(key)
      if (t?.woods?.length) t.trees.forEach((p, k) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < reach && !t.down.has(k)) next.push({ t, k, key: key + ':' + k, d }) })
    }
    next.sort((a, b) => a.d - b.d).splice(CLOSE)
    const keep = new Set(next.map((n) => n.key))
    for (const [key, { t, k }] of this.shown) if (!keep.has(key)) { if (t.woods?.length && !t.down.has(k)) this.crown(t, k, true); this.shown.delete(key) }
    next.forEach(({ t, k, key }, i) => {
      if (!this.shown.has(key)) { this.shown.set(key, { t, k }); this.crown(t, k, false) }
      this.close.setMatrixAt(i, top(t.trees[k], this.river, this.pose))
      this.close.setColorAt(i, hue(t.trees[k]))
    })
    this.close.count = next.length
    this.close.instanceMatrix.needsUpdate = this.close.instanceColor!.needsUpdate = true
  }
  /** Crowns with leaves, which do not belong to any tile. */
  get leaves() { return this.close }
  private crown(t: Tile, k: number, on: boolean) {
    const m = t.woods![0]
    m.setMatrixAt(k, on ? top(t.trees[k], this.river, this.pose) : this.pose.makeScale(0, 0, 0))
    m.instanceMatrix.needsUpdate = true
  }
  /** Trees do not stop a heavy machine. */
  fell(x: number, z: number, reach: number, y = 0) {
    let hit = false
    for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const t = this.tiles.get(Math.floor((x + i * reach) / TILE) + ',' + Math.floor((z + j * reach) / TILE))
      if (!t?.woods) continue
      t.trees.forEach((p, k) => {
        if (t.down.has(k) || Math.hypot(p[0] - x, p[1] - z) > reach || Math.abs((this.river?.ground(...p) ?? 0) - y) > 2) return
        t.down.add(k)
        for (const m of t.woods!) { m.setMatrixAt(k, this.pose.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true }
        hit = true
      })
    }
    if (hit) this.from.reach = -1
    return hit
  }
  private drop(t: Tile) {
    this.group.remove(t.group!)
    t.group!.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose()
      else if (o instanceof T.Mesh) o.geometry.dispose()
    })
    t.group = t.woods = undefined
    for (const [key, s] of this.shown) if (s.t === t) this.shown.delete(key)
  }
  private make(t: Tile, near: boolean) {
    const g = (t.group = new T.Group())
    if (t.blocks.length) g.add(blocks(t.blocks))
    if (t.grounds.length) {
      g.add(lawns(t.grounds, this.river))
      const paths = turiaPaths(t.grounds, this.pitches, this.river)
      if (paths) g.add(paths)
    }
    if (t.streets.length) g.add(roads(t.streets, this.river))
    t.woods = woods(t.trees, t.down, this.river)
    for (const m of t.woods) { m.visible = near; g.add(m) }
    g.traverse((o) => { o.matrixAutoUpdate = false })
    this.group.add(g)
  }
}
const middle = (r: XY[]): XY => [r.reduce((n, p) => n + p[0], 0) / r.length, r.reduce((n, p) => n + p[1], 0) / r.length]
const noise = (n: number) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v) }
const tint = new T.Color()

function blocks(list: Block[]) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], wall: number[] = [], index: number[] = [], roofUV: number[] = []
  for (const block of list) {
    // The shader counts floors from the foot of the wall.
    const { ring, height, seed, base = 0 } = block, tall = height - base
    const observed = roofCatalog.get(block)
    const own = numberOf(block), n = ring.length
    tint.setHex(walls[Math.floor(own * walls.length)]).multiplyScalar(0.9 + noise(seed + 0.5) * 0.18)
    const cellW = 2.6 + (own * 7.31 % 1) * 1.3, parapet = tall > 7 && own > .6
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = position.length / 3
      const raised = height + (parapet && l > 2.5 ? .38 : 0)
      position.push(a[0], base - 0.1, a[1], b[0], base - 0.1, b[1], b[0], raised, b[1], a[0], raised, a[1])
      for (let j = 0; j < 4; j++) { normal.push((b[1] - a[1]) / l, 0, (a[0] - b[0]) / l); color.push(tint.r, tint.g, tint.b) }
      // Short walls stay blank: centre the windows on the rest.
      const u = l < 2 ? -2 : (cellW - l % cellW) / 2, end = l < 2 ? -2 : u + l
      wall.push(u, 0, tall, own, end, 0, tall, own, end, raised - base, tall, own, u, raised - base, tall, own)
      roofUV.push(0, 0, 0, 0, 0, 0, 0, 0)
      index.push(k, k + 2, k + 1, k, k + 3, k + 2)
      // A low parapet gives flat roofs a visible silhouette from above.
      if (parapet && l > 2.5) {
        const nx = (b[1] - a[1]) / l, nz = (a[0] - b[0]) / l, inset = .18, rise = .38
        const ai: XY = [a[0] - nx * inset, a[1] - nz * inset], bi: XY = [b[0] - nx * inset, b[1] - nz * inset]
        const add = (points: [number, number, number][], normalX: number, normalY: number, normalZ: number) => {
          const first = position.length / 3
          for (const [x, y, z] of points) { position.push(x, y, z); normal.push(normalX, normalY, normalZ); color.push(tint.r, tint.g, tint.b); wall.push(-2, 0, 0, own); roofUV.push(0, 0) }
          index.push(first, first + 2, first + 1, first, first + 3, first + 2)
        }
        add([[a[0], height + rise, a[1]], [b[0], height + rise, b[1]], [bi[0], height + rise, bi[1]], [ai[0], height + rise, ai[1]]], 0, 1, 0)
        add([[bi[0], height, bi[1]], [ai[0], height, ai[1]], [ai[0], height + rise, ai[1]], [bi[0], height + rise, bi[1]]], -nx, 0, -nz)
      }
    }
    tint.setHex(observed?.color ?? roofs[Math.floor(noise(seed + 0.25) * (tall > 24 ? 1 : roofs.length))])
    const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1])
    const bounds: [number, number, number, number] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]
    for (const [x, z] of triangles(ring)) {
      index.push(position.length / 3)
      position.push(x, height, z); normal.push(0, 1, 0); color.push(tint.r, tint.g, tint.b); wall.push(-1, x, z, own)
      roofUV.push(...(observed ? roofCatalog.uv(observed, x, z, bounds) : [0, 0]))
    }
  }
  const mesh = new T.Mesh(geometry(position, normal, color, index), facade)
  mesh.geometry.setAttribute('wall', new T.Float32BufferAttribute(wall, 4))
  mesh.geometry.setAttribute('roofUV', new T.BufferAttribute(Uint16Array.from(roofUV, (v) => Math.round(v * 65535)), 2, true))
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}
function geometry(position: number[], normal: number[], color: number[], index: number[]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.BufferAttribute(Int8Array.from(normal, (v) => Math.round(v * 127)), 3, true))
  g.setAttribute('color', new T.BufferAttribute(Uint8Array.from(color, (v) => Math.min(255, Math.round(v * 255))), 3, true))
  g.setIndex(index)
  return g
}
const upwards = (n: number) => Array.from({ length: n * 3 }, (_, i) => Number(i % 3 === 1))
function lawns(list: Tile['grounds'], river?: River) {
  const position: number[] = [], color: number[] = [], index: number[] = [], cover: number[] = []
  // Parks first, then what lies on them.
  for (const { kind, ring } of [...list].sort((a, b) => Number(b.kind === 'park') - Number(a.kind === 'park'))) {
    tint.setHex(greens[kind])
    const lay = (corners: XY[], level: (x: number, z: number) => number) => {
      for (const [x, z] of corners) { index.push(position.length / 3); position.push(x, level(x, z) - 0.07, z); color.push(tint.r, tint.g, tint.b); cover.push(['park', 'grass', 'pitch', 'water'].indexOf(kind)) }
    }
    const corners = triangles(ring), closed = [...ring, ring[0]]
    if (!river || !(ring.some((p) => river.inside(...p)) || river.map.outline.some((p) => contains(closed, p)))) { lay(corners, () => 0); continue }
    // Down in the bed; the part beyond the walls is hidden under the streets, where it is laid again.
    lay(drape(corners, river), (x, z) => river.bed(x, z))
    lay(beyond(corners, river), () => 0)
  }
  const g = geometry(position, upwards(position.length / 3), color, index)
  g.setAttribute('cover', new T.Float32BufferAttribute(cover, 1))
  const mesh = new T.Mesh(g, flat)
  mesh.receiveShadow = true
  mesh.renderOrder = 1.2
  return mesh
}
/** What is left of some triangles beyond the walls of the river, in pieces that get smaller towards them. */
function beyond(corners: XY[], river: River): XY[] {
  const out: XY[] = [], todo: XY[][] = [], xs = corners.map((p) => p[0]), zs = corners.map((p) => p[1]), o = river.map.outline
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs)
  const walls = o.map((p, i) => [p, o[(i + 1) % o.length]]).filter(([a, b]) => Math.max(a[0], b[0]) >= x0 && Math.min(a[0], b[0]) <= x1 && Math.max(a[1], b[1]) >= z0 && Math.min(a[1], b[1]) <= z1)
  for (let i = 0; i < corners.length; i += 3) todo.push(corners.slice(i, i + 3))
  while (todo.length) {
    const t = todo.pop()!, c = middle(t), l = t.map((p, i) => Math.hypot(p[0] - t[(i + 1) % 3][0], p[1] - t[(i + 1) % 3][1])), i = l.indexOf(Math.max(...l))
    if (l[i] < 4 || !walls.some(([a, b]) => pointDistance(c, a, b) < l[i])) { if (!t.some((p) => river.inside(...p))) out.push(...t); continue }
    const a = t[i], b = t[(i + 1) % 3], d = t[(i + 2) % 3], m: XY = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    todo.push([a, m, d], [m, b, d])
  }
  return out
}
/** Approximate centre line of the mapped garden, outside the detailed Arts sector. */
const turia: XY[] = [[-650, -130], [-1150, -350], [-1700, -600], [-2200, -760], [-2650, -800], [-3100, -800], [-3400, -730], [-3650, -450], [-3800, -100], [-4000, 400], [-4300, 900], [-4850, 1350], [-5300, 1450]]

/**
 * The city extract has park outlines but not footpaths. Add restrained, estimated
 * walks inside large Turia polygons; they are not surveyed OSM paths. Sampling
 * both edges keeps them inside irregular outlines and out of the detailed sector.
 */
function turiaPaths(grounds: Tile['grounds'], pitches: { ring: XY[]; centre: XY }[], river?: River) {
  const position: number[] = [], color: number[] = [], lane: number[] = [], index: number[] = []
  tint.setHex(0xc9baa1)
  for (const { kind, ring } of grounds) {
    if (kind !== 'park' || ring.length < 3) continue
    const closed = [...ring, ring[0]], centre = middle(ring)
    if (centre[0] > -700 || !turia.some((p, i) => i > 0 && pointDistance(centre, turia[i - 1], p) < 150)) continue
    const nearbyPitches = pitches.filter((p) => Math.hypot(p.centre[0] - centre[0], p.centre[1] - centre[1]) < 600)
    const area = Math.abs(ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p[0] * q[1] - q[0] * p[1] }, 0)) / 2
    if (area < 15000) continue
    // Principal axis adapts the pair of walks to each mapped park outline.
    let xx = 0, zz = 0, xz = 0
    for (const p of ring) { const x = p[0] - centre[0], z = p[1] - centre[1]; xx += x * x; zz += z * z; xz += x * z }
    const angle = .5 * Math.atan2(2 * xz, xx - zz), along: XY = [Math.cos(angle), Math.sin(angle)], side: XY = [-along[1], along[0]]
    const projected = ring.map((p) => [(p[0] - centre[0]) * along[0] + (p[1] - centre[1]) * along[1], (p[0] - centre[0]) * side[0] + (p[1] - centre[1]) * side[1]])
    const lo = Math.min(...projected.map((p) => p[0])), hi = Math.max(...projected.map((p) => p[0]))
    const width = Math.max(...projected.map((p) => p[1])) - Math.min(...projected.map((p) => p[1]))
    const at = (u: number, v: number): XY => [centre[0] + u * along[0] + v * side[0], centre[1] + u * along[1] + v * side[1]]
    for (const offset of [-1, 1]) {
      const v = offset * Math.min(24, width * .16), half = 1.35, step = 4
      for (let u = lo; u < hi; u += step) {
        const end = Math.min(u + step, hi), corners = [at(u, v - half), at(u, v + half), at(end, v - half), at(end, v + half)]
        if (!corners.every((p) => contains(closed, p)) || corners.some((p) => nearbyPitches.some((pitch) => contains(pitch.ring, p)))) continue
        if (river && corners.some((p) => river.inside(...p) !== river.inside(...corners[0]) || river.ramp(...p) !== undefined)) continue
        const k = position.length / 3
        for (const [x, z] of corners) { position.push(x, (river?.ground(x, z) ?? 0) - 0.045, z); color.push(tint.r, tint.g, tint.b); lane.push(0, 0, 0, 0) }
        index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      }
    }
  }
  if (!index.length) return undefined
  const g = geometry(position, upwards(position.length / 3), color, index)
  g.setAttribute('lane', new T.Float32BufferAttribute(lane, 4))
  const mesh = new T.Mesh(g, asphalt)
  mesh.name = 'turia-estimated-walks'
  mesh.receiveShadow = true
  mesh.renderOrder = 1.3
  return mesh
}
function roads(list: Tile['streets'], river?: River) {
  const position: number[] = [], color: number[] = [], lane: number[] = [], index: number[] = []
  /** Walks of the garden go down with it; whatever crosses it on a bridge does not. */
  const level = (p: XY, cars: boolean) => (river && !cars ? river.height(...p, 0) : 0) - 0.05
  const quad = (p: XY, q: XY, half: number, run: number, cars: boolean, hex: number, sp: XY, sq: XY, street = cars) => {
    const y0 = level(p, street), y1 = level(q, street)
    // A walk does not climb a wall.
    if (Math.abs(y0 - y1) > 1) return
    tint.setHex(hex)
    const k = position.length / 3, l = Math.hypot(q[0] - p[0], q[1] - p[1])
    for (const [o, s, u, y] of [[p, sp, 0, y0], [q, sq, l, y1]] as const)
      for (const e of [-1, 1]) {
        position.push(o[0] + s[0] * half * e, y, o[1] + s[1] * half * e)
        color.push(tint.r, tint.g, tint.b)
        lane.push(half * e, run + u, half, Number(cars))
      }
    index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  const disc = (p: XY, r: number, hex: number, cars: boolean) => {
    tint.setHex(hex)
    const k = position.length / 3
    for (let i = 0; i < 8; i++) { position.push(p[0] + r * Math.cos((i * Math.PI) / 4), level(p, cars), p[1] + r * Math.sin((i * Math.PI) / 4)); color.push(tint.r, tint.g, tint.b); lane.push(0, 0, 0, 0) }
    for (let i = 1; i < 7; i++) index.push(k, k + i + 1, k + i)
  }
  /** Perpendicular at a point, halfway between both neighbours. */
  const side = (line: XY[], i: number): XY => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  }
  const order = [...list].sort((a, b) => Number(b.street.walk) - Number(a.street.walk) || a.street.width - b.street.width)
  // Kerbs under every carriageway, so that crossings stay open.
  for (const { street, from } of order) if (!street.walk) quad(street.line[from], street.line[from + 1], street.width / 2 + 0.35, 0, false, 0x8f8a7f, side(street.line, from), side(street.line, from + 1), true)
  for (const { street, from, run } of order) {
    const { line, width, walk } = street, hex = walk ? 0xb9ab97 : 0x565a5c
    if (from === 0 && !street.on?.[0]) disc(line[0], width / 2, hex, !walk)
    if (from === line.length - 2 && !street.on?.[1]) disc(line[from + 1], width / 2, hex, !walk)
    quad(line[from], line[from + 1], width / 2, run, !walk, hex, side(line, from), side(line, from + 1))
  }
  const g = geometry(position, upwards(position.length / 3), color, index)
  g.setAttribute('lane', new T.Float32BufferAttribute(lane, 4))
  const mesh = new T.Mesh(g, asphalt)
  mesh.receiveShadow = true
  mesh.renderOrder = 1.5
  return mesh
}
const leaves = [0x587a3d, 0x4e6c37, 0x6a8a45, 0x5f7d44, 0x748f4f]
const hue = ([x, z]: XY) => tint.setHex(leaves[Math.floor(noise(x * 1.7 + z) * 5)])
/** Place and size of a crown. */
function top([x, z]: XY, river: River | undefined, m: T.Matrix4) {
  const r = noise(x * 1.7 + z), h = 3.2 + r * 2.2, w = 1.7 + noise(x - z * 2.3) * 1.4
  return m.makeRotationY(r * 6).scale(new T.Vector3(w, w * 0.95, w)).setPosition(x, (river?.ground(x, z) ?? 0) + h + w * 0.45, z)
}
function woods(list: XY[], down: Set<number>, river?: River) {
  if (!list.length) return []
  const tops = new T.InstancedMesh(crown, leaf, list.length), stems = new T.InstancedMesh(trunk, bark, list.length), m = new T.Matrix4()
  list.forEach(([x, z], i) => {
    const y = river?.ground(x, z) ?? 0, gone = down.has(i), h = gone ? 0 : 3.2 + noise(x * 1.7 + z) * 2.2
    stems.setMatrixAt(i, m.makeScale(0.17, h, 0.17).setPosition(x, y - 0.1, z))
    tops.setMatrixAt(i, gone ? m.makeScale(0, 0, 0) : top([x, z], river, m))
    tops.setColorAt(i, hue([x, z]))
  })
  tops.castShadow = true
  return [tops, stems]
}
