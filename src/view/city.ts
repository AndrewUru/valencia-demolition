import * as T from 'three'
import { random } from '../config.ts'
import type { Block, City, Ground, Street } from '../geo/city.ts'
import type { XY } from '../geo/projection.ts'
import { triangles } from './garden.ts'
import { reveal } from './reveal.ts'

const TILE = 240
/** Distances at which a tile is built, drops its trees and is discarded. Fog hides the edge. */
const BUILD = 1250, WOODS = 620, DROP = 1700

const walls = [0xe3d3b4, 0xd9c19a, 0xe9e0cd, 0xd2b48f, 0xc98f6b, 0xdccfb8, 0xb8795a, 0xe6dac2, 0xcfc6b5, 0xd8b98d, 0xc7b8a1, 0xeee7d8]
const roofs = [0xb7aea0, 0xa8543c, 0xb56a4c, 0xc2b9aa, 0x9f9a90, 0xb2604a]

/** Windows, balconies and shop fronts are worked out in the shader from the position on each wall. */
const facade = new T.MeshLambertMaterial({ vertexColors: true })
facade.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 wall; varying vec4 vWall; varying float vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvWall = wall; vFar = -mvPosition.z;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec4 vWall; varying float vFar;
      float band(float v, float a, float b) { float w = fwidth(v) * .7 + .004; return smoothstep(a - w, a + w, v) * (1. - smoothstep(b - w, b + w, v)); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      // u along the wall, height, height of the building and a number of its own.
      if (vWall.x > -.5) {
        float top = vWall.z, seed = vWall.w, y = vWall.y;
        float fade = smoothstep(520., 140., vFar);
        if (y < 3.9 && top > 7.) {
          // Ground floor: stone plinth, shop windows and doors.
          vec3 stone = mix(diffuseColor.rgb * .72, vec3(.36, .34, .31), .35);
          float cell = floor(vWall.x / 4.6), u = fract(vWall.x / 4.6), kind = fract(sin(cell * 12.7 + seed * 78.2) * 43758.5);
          float hole = band(u, .1, .9) * band(y, .12, 3.1);
          vec3 shop = kind < .3 ? vec3(.3, .31, .32) : kind < .72 ? vec3(.1, .14, .16) : vec3(.23, .15, .1);
          diffuseColor.rgb = mix(stone, shop, hole * mix(.55, .92, fade));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .3, .16) * (.6 + kind), band(y, 3.15, 3.55) * step(.5, kind) * band(u, .06, .94) * fade);
        } else {
          float base = top > 7. ? 3.9 : 0., level = max(2.7, (top - base) / max(1., floor((top - base) / 3.15)));
          float cellW = 2.6 + fract(seed * 7.31) * 1.3, u = fract(vWall.x / cellW), v = fract((y - base) / level);
          float id = fract(sin(dot(vec2(floor(vWall.x / cellW), floor((y - base) / level)), vec2(12.9, 78.2)) + seed * 40.) * 43758.5);
          float narrow = mix(.24, .33, fract(seed * 3.7));
          float glass = band(u, narrow, 1. - narrow) * band(v, .06 + .2 * step(.5, fract(seed * 5.1)), .76);
          float frame = band(u, narrow - .05, 1.05 - narrow) * band(v, .02, .82);
          float blind = step(.55, id) * step(.76 - (id - .5) * .9, v);
          vec3 pane = mix(vec3(.09, .13, .16) + .07 * id, vec3(.5, .45, .37), blind);
          diffuseColor.rgb *= 1. - .1 * band(v, .93, 1.) * fade;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.16, frame * fade * .8);
          diffuseColor.rgb = mix(diffuseColor.rgb, pane, glass * mix(.62, .94, fade));
          // Railings in front of the windows of about half the buildings.
          if (fract(seed * 9.7) > .45) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13), band(u, narrow - .1, 1.1 - narrow) * band(v, .0, .3) * (.35 + .4 * step(.5, fract(vWall.x * 7.))) * fade);
          diffuseColor.rgb *= 1. - .22 * smoothstep(top - .5, top - .3, y) * fade;
        }
      } else {
        vec2 p = vWall.yz; float a = abs(sin(p.x * .9 + p.y * .4)) * abs(sin(p.y * .7 - p.x * .3));
        diffuseColor.rgb *= .86 + .18 * a;
      }`)
}
/** Streets: `lane` holds metres from the middle, metres along, half width and whether cars use it. */
const asphalt = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
asphalt.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec4 lane; varying vec4 vLane; varying float vFar;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLane = lane; vFar = -mvPosition.z;')
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vLane; varying float vFar;')
    .replace('#include <color_fragment>', `#include <color_fragment>
      if (vLane.w > .5) {
        float lanes = max(1., floor((vLane.z * 2. - 1.) / 3.3 + .5)), pace = (vLane.z * 2. - 1.) / lanes;
        float across = (vLane.x + vLane.z - .5) / pace, aa = fwidth(across) + .02;
        float line = 1. - smoothstep(.025, .025 + aa, abs(fract(across + .5) - .5));
        float inner = step(.5, across) * step(across, lanes - .5);
        float dash = step(fract(vLane.y / 8.), .42);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .71, .66), line * inner * dash * .8 * smoothstep(420., 60., vFar));
        diffuseColor.rgb *= 1. - .12 * smoothstep(vLane.z - .6, vLane.z - .1, abs(vLane.x));
      }`)
}
const flat = new T.MeshLambertMaterial({ vertexColors: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 })
const greens: Record<Ground, number> = { park: 0x92986a, grass: 0x7b9a51, pitch: 0x4f8a56, water: 0x4c8d95 }

const crown = new T.IcosahedronGeometry(1, 1), trunk = new T.CylinderGeometry(0.7, 1, 1, 5).translate(0, 0.5, 0)
const leaf = new T.MeshLambertMaterial({ flatShading: true }), bark = new T.MeshLambertMaterial({ color: 0x6d573f })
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
}

type Tile = { x: number; z: number; blocks: Block[]; streets: { street: Street; from: number; run: number }[]; grounds: { kind: Ground; ring: XY[] }[]; trees: XY[]; group?: T.Group; woods?: T.InstancedMesh[]; down: Set<number> }

/** Everything around the landmarks. Tiles are built as the machine comes near and dropped when it leaves. */
export class CityView {
  readonly group = new T.Group()
  private tiles = new Map<string, Tile>()
  private pose = new T.Matrix4()
  constructor(city: City) {
    const at = (x: number, z: number) => {
      const i = Math.floor(x / TILE), j = Math.floor(z / TILE), key = i + ',' + j
      let t = this.tiles.get(key)
      if (!t) this.tiles.set(key, (t = { x: (i + 0.5) * TILE, z: (j + 0.5) * TILE, blocks: [], streets: [], grounds: [], trees: [], down: new Set() }))
      return t
    }
    for (const b of city.blocks) at(...b.ring[0]).blocks.push(b)
    for (const g of city.grounds) at(...middle(g.ring)).grounds.push(g)
    for (const p of city.trees) at(...p).trees.push(p)
    for (const street of city.streets) {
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
    let next: Tile | undefined, best = BUILD
    for (const t of this.tiles.values()) {
      const d = Math.hypot(t.x - x, t.z - z)
      if (t.group) {
        if (d > DROP) this.drop(t)
        else for (const m of t.woods!) m.visible = d < WOODS
      } else if (d < BUILD) {
        if (all) this.make(t, d < WOODS)
        else if (d < best) { best = d; next = t }
      }
    }
    if (next) this.make(next, best < WOODS)
    return !!next
  }
  /** Trees do not stop a heavy machine. */
  fell(x: number, z: number, reach: number) {
    let hit = false
    for (const [i, j] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const t = this.tiles.get(Math.floor((x + i * reach) / TILE) + ',' + Math.floor((z + j * reach) / TILE))
      if (!t?.woods) continue
      t.trees.forEach((p, k) => {
        if (t.down.has(k) || Math.hypot(p[0] - x, p[1] - z) > reach) return
        t.down.add(k)
        for (const m of t.woods!) { m.setMatrixAt(k, this.pose.makeScale(0, 0, 0)); m.instanceMatrix.needsUpdate = true }
        hit = true
      })
    }
    return hit
  }
  private drop(t: Tile) {
    this.group.remove(t.group!)
    t.group!.traverse((o) => {
      if (o instanceof T.InstancedMesh) o.dispose()
      else if (o instanceof T.Mesh) o.geometry.dispose()
    })
    t.group = t.woods = undefined
  }
  private make(t: Tile, near: boolean) {
    const g = (t.group = new T.Group())
    if (t.blocks.length) g.add(blocks(t.blocks))
    if (t.grounds.length) g.add(lawns(t.grounds))
    if (t.streets.length) g.add(roads(t.streets))
    t.woods = woods(t.trees, t.down)
    for (const m of t.woods) { m.visible = near; g.add(m) }
    g.traverse((o) => { o.matrixAutoUpdate = false })
    this.group.add(g)
  }
}
const middle = (r: XY[]): XY => [r.reduce((n, p) => n + p[0], 0) / r.length, r.reduce((n, p) => n + p[1], 0) / r.length]
const noise = (n: number) => { const v = Math.sin(n * 91.7 + 13.1) * 43758.5453; return v - Math.floor(v) }
const tint = new T.Color()

function blocks(list: Block[]) {
  const position: number[] = [], normal: number[] = [], color: number[] = [], wall: number[] = [], index: number[] = []
  for (const { ring, height, seed } of list) {
    const own = noise(seed), n = ring.length
    tint.setHex(walls[Math.floor(own * walls.length)]).multiplyScalar(0.9 + noise(seed + 0.5) * 0.18)
    let run = 0
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, k = position.length / 3
      position.push(a[0], -0.1, a[1], b[0], -0.1, b[1], b[0], height, b[1], a[0], height, a[1])
      for (let j = 0; j < 4; j++) { normal.push((b[1] - a[1]) / l, 0, (a[0] - b[0]) / l); color.push(tint.r, tint.g, tint.b) }
      // Short walls stay blank: centre the windows on the rest.
      const u = l < 2 ? 0 : run
      wall.push(u, 0, height, own, u + (l < 2 ? 0 : l), 0, height, own, u + (l < 2 ? 0 : l), height, height, own, u, height, height, own)
      index.push(k, k + 2, k + 1, k, k + 3, k + 2)
      run += l
    }
    tint.setHex(roofs[Math.floor(noise(seed + 0.25) * (height > 24 ? 1 : roofs.length))])
    for (const [x, z] of triangles(ring)) {
      index.push(position.length / 3)
      position.push(x, height, z); normal.push(0, 1, 0); color.push(tint.r, tint.g, tint.b); wall.push(-1, x, z, own)
    }
  }
  const mesh = new T.Mesh(geometry(position, normal, color, index), facade)
  mesh.geometry.setAttribute('wall', new T.Float32BufferAttribute(wall, 4))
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
function lawns(list: Tile['grounds']) {
  const position: number[] = [], color: number[] = [], index: number[] = []
  // Parks first, then what lies on them.
  for (const { kind, ring } of [...list].sort((a, b) => Number(b.kind === 'park') - Number(a.kind === 'park'))) {
    tint.setHex(greens[kind])
    for (const [x, z] of triangles(ring)) { index.push(position.length / 3); position.push(x, -0.07, z); color.push(tint.r, tint.g, tint.b) }
  }
  const mesh = new T.Mesh(geometry(position, upwards(position.length / 3), color, index), flat)
  mesh.receiveShadow = true
  mesh.renderOrder = 1.2
  return mesh
}
function roads(list: Tile['streets']) {
  const position: number[] = [], color: number[] = [], lane: number[] = [], index: number[] = []
  const quad = (p: XY, q: XY, half: number, run: number, cars: boolean, hex: number, sp: XY, sq: XY) => {
    tint.setHex(hex)
    const k = position.length / 3, l = Math.hypot(q[0] - p[0], q[1] - p[1])
    for (const [o, s, u] of [[p, sp, 0], [q, sq, l]] as const)
      for (const e of [-1, 1]) {
        position.push(o[0] + s[0] * half * e, -0.05, o[1] + s[1] * half * e)
        color.push(tint.r, tint.g, tint.b)
        lane.push(half * e, run + u, half, Number(cars))
      }
    index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
  }
  const disc = (p: XY, r: number, hex: number) => {
    tint.setHex(hex)
    const k = position.length / 3
    for (let i = 0; i < 8; i++) { position.push(p[0] + r * Math.cos((i * Math.PI) / 4), -0.05, p[1] + r * Math.sin((i * Math.PI) / 4)); color.push(tint.r, tint.g, tint.b); lane.push(0, 0, 0, 0) }
    for (let i = 1; i < 7; i++) index.push(k, k + i + 1, k + i)
  }
  /** Perpendicular at a point, halfway between both neighbours. */
  const side = (line: XY[], i: number): XY => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
  }
  const order = [...list].sort((a, b) => Number(b.street.walk) - Number(a.street.walk) || a.street.width - b.street.width)
  // Kerbs under every carriageway, so that crossings stay open.
  for (const { street, from } of order) if (!street.walk) quad(street.line[from], street.line[from + 1], street.width / 2 + 0.35, 0, false, 0x8f8a7f, side(street.line, from), side(street.line, from + 1))
  for (const { street, from, run } of order) {
    const { line, width, walk } = street, hex = walk ? 0xb9ab97 : 0x565a5c
    if (from === 0) disc(line[0], width / 2, hex)
    if (from === line.length - 2) disc(line[from + 1], width / 2, hex)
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
function woods(list: XY[], down: Set<number>) {
  if (!list.length) return []
  const tops = new T.InstancedMesh(crown, leaf, list.length), stems = new T.InstancedMesh(trunk, bark, list.length), m = new T.Matrix4()
  list.forEach(([x, z], i) => {
    const r = noise(x * 1.7 + z), h = down.has(i) ? 0 : 3.2 + r * 2.2, w = down.has(i) ? 0 : 1.7 + noise(x - z * 2.3) * 1.4
    stems.setMatrixAt(i, m.makeScale(0.17, h, 0.17).setPosition(x, -0.1, z))
    tops.setMatrixAt(i, m.makeRotationY(r * 6).scale(new T.Vector3(w, w * 0.95, w)).setPosition(x, h + w * 0.45, z))
    tops.setColorAt(i, tint.setHex(leaves[Math.floor(r * 5)]))
  })
  tops.castShadow = true
  return [tops, stems]
}
