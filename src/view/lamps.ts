import * as T from 'three'
import type { Flyover } from '../geo/flyover.ts'
import type { XY } from '../geo/projection.ts'
import type { Bore } from '../geo/underpass.ts'
import type { Town } from '../physics/town.ts'
import type { Network } from '../traffic/network.ts'
import { air, shine } from './air.ts'
import { Kit, matt } from './kit.ts'
import { Flags } from './flags.ts'

const MAX = 300, REACH = 270
type Road = Bore | Flyover
/** Use the road under the wheels, not a street crossing the same point in plan.
 * The first and last metres are flat and let the beams see a ramp before the car reaches it. */
export function lightRoad(town: Town | undefined, x: number, y: number, z: number) {
  const bridge = town?.bridge, on = bridge?.locate(x, z)
  if (on && Math.abs(y - on.y) < 0.45) return bridge
  for (const b of town?.passes?.bores ?? []) {
    const p = b.locate(x, z)
    if (p && Math.abs(y - b.profile.y(p.s)) < 0.45) return b
  }
}

/** Sample the same profile even when the light reaches the outer edge of a bend. */
export function lightHeight(road: Road, x: number, z: number) {
  return road.profile.y(road.axis.near(x, z).s)
}

/** Switch the headlamps on before entering the covered section, even at noon. */
export function lampPower(road: Road | undefined, x: number, z: number) {
  const dusk = air.airLamps.value
  if (!road || !('roofed' in road) || dusk >= 1) return dusk
  const s = road.axis.near(x, z).s, [a, b] = road.map.covered
  return Math.max(dusk, T.MathUtils.smoothstep(Math.min(s - a, b - s), -18, 0))
}

/** Light on the ground that needs no light of its own: a soft stain that brightens what is under it. */
export const stain = (shape: string, tint: number, power: number, vehicle = false) => new T.ShaderMaterial({
  defines: vehicle ? { ROAD_BEAM: 1 } : {},
  transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
  uniforms: { airLamps: air.airLamps, tint: { value: new T.Color(tint).multiplyScalar(power) } },
  vertexShader: `varying vec2 at; varying float far; uniform vec3 tint; varying vec3 lightColor;
    #ifdef ROAD_BEAM
      attribute vec4 roadRise;
    #endif
    void main(){
      lightColor = tint;
      #ifdef USE_INSTANCING_COLOR
        lightColor *= instanceColor;
      #endif
      at=uv*2.-1.;
      vec4 world = instanceMatrix*vec4(position,1.);
      #ifdef ROAD_BEAM
        world.y += roadRise[int(uv.x*3.+.5)];
      #endif
      vec4 p=modelViewMatrix*world; far=-p.z; gl_Position=projectionMatrix*p;
    }`,
  fragmentShader: `varying vec2 at; varying float far; uniform float airLamps; varying vec3 lightColor;
    void main(){ float k; ${shape}
      #ifndef ROAD_BEAM
        k *= airLamps;
      #endif
      gl_FragColor=vec4(lightColor*k*(1.-smoothstep(170.,270.,far)),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})
type Spot = { x: number; z: number; heading: number }

/** Street lamps along the streets around the camera. Their places are estimated, one every few metres on the right-hand pavement. */
export class LampsView {
  readonly group = new T.Group()
  readonly flags = new Flags()
  private spots = new Map<number, Spot[]>()
  private posts: T.InstancedMesh
  readonly heads = new T.InstancedMesh(new T.BoxGeometry(0.5, 0.05, 0.2), shine(new T.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false })), MAX)
  private pools = new T.InstancedMesh(new T.PlaneGeometry(26, 21).rotateX(-Math.PI / 2), stain('float r=length(at); k=pow(max(0.,1.-r),1.6)*(1.-smoothstep(.85,1.,r));', 0xffc078, 0.5), MAX)
  private net: Network
  private clear: (x: number, z: number) => boolean
  private at = { x: Infinity, z: Infinity }
  /** Other lamps with a post of their own, which only need their light on the ground. */
  others: () => XY[] = () => []
  constructor(net: Network, clear: (x: number, z: number) => boolean) {
    this.net = net
    this.clear = clear
    const kit = new Kit(matt), holder = new T.Group(), steel = 0x4b5457
    kit.rod(steel, [0, -0.05, 0], [0, 6.6, 0], 0.085, matt, 0.05, 6).rod(steel, [0, -0.05, 0], [0, 0.7, 0], 0.12, matt, 0.1, 6).rod(steel, [0, 6.5, 0], [0, 6.85, 1.35], 0.04, matt, 0.035, 4).chip(steel, 0, 6.88, 1.6, 0.6, 0.09, 0.28)
    kit.build(holder)
    this.posts = new T.InstancedMesh((holder.children[0] as T.Mesh).geometry, matt, MAX)
    this.posts.castShadow = true
    for (const m of [this.posts, this.heads, this.pools]) { m.frustumCulled = false; m.count = 0; this.group.add(m) }
    this.pools.renderOrder = 4
    this.group.add(...this.flags.meshes)
    this.group.name = 'street-lamps'
  }
  private along(link: number) {
    let list = this.spots.get(link)
    if (list) return list
    this.spots.set(link, (list = []))
    const l = this.net.links[link], path = this.net.of[link].at(-1)!.path, step = l.rank > 2 ? 27 : 32
    // A road below the streets has its own.
    if (path.length < 26 || l.bore || l.bridge) return list
    const n = Math.max(1, Math.floor((path.length - 16) / step))
    for (let i = 0; i < n; i++) {
      const p = path.at(8 + ((path.length - 16) * (i + 0.5)) / n), spot = [2.35, 2.9, 3.8].map((w): XY => [p.x - p.dz * w, p.z + p.dx * w]).find(([x, z]) => this.clear(x, z))
      if (spot) list.push({ x: spot[0], z: spot[1], heading: Math.atan2(p.dz, -p.dx) })
    }
    return list
  }
  /** Something has knocked a lamp down. */
  refresh() { this.at = { x: Infinity, z: Infinity } }
  update(x: number, z: number) {
    const on = air.airLamps.value > 0.03
    this.heads.visible = on && this.posts.count > 0
    this.pools.visible = on && this.pools.count > 0
    if (Math.hypot(x - this.at.x, z - this.at.z) < 45) return
    this.at = { x, z }
    const links = new Set([...this.net.around(x, z, REACH)].map((l) => l.link.id)), found: (Spot & { d: number })[] = []
    for (const id of links) for (const s of this.along(id)) { const d = Math.hypot(s.x - x, s.z - z); if (d < REACH) found.push({ ...s, d }) }
    found.sort((a, b) => a.d - b.d)
    // Two streets that run together share their lamps.
    const kept: (Spot & { d: number })[] = []
    for (const s of found) if (kept.length < MAX && !kept.some((k) => Math.hypot(k.x - s.x, k.z - s.z) < 11)) kept.push(s)
    this.flags.place(kept)
    const pose = new T.Matrix4(), local = new T.Matrix4()
    kept.forEach((s, i) => {
      pose.makeRotationY(s.heading).setPosition(s.x, 0, s.z)
      this.posts.setMatrixAt(i, pose)
      this.heads.setMatrixAt(i, local.makeTranslation(0, 6.82, 1.6).premultiply(pose))
      this.pools.setMatrixAt(i, local.makeTranslation(0, 0.12, 2.6).premultiply(pose))
    })
    for (const m of [this.posts, this.heads, this.pools]) { m.count = kept.length; m.instanceMatrix.needsUpdate = true }
    for (const [u, v] of this.others()) if (this.pools.count < MAX && Math.hypot(u - x, v - z) < REACH) this.pools.setMatrixAt(this.pools.count++, local.makeScale(0.62, 1, 0.76).setPosition(u, 0.12, v))
    this.posts.visible = kept.length > 0
    this.heads.visible = on && kept.length > 0
    this.pools.visible = on && this.pools.count > 0
  }
}

/** Headlights of the player, the only ones that really light what is in front. */
export class Headlamp {
  readonly light = new T.SpotLight(0xffecc8, 0, 62, 0.62, 0.75, 1.3)
  private town?: Town
  constructor(scene: T.Scene, town?: Town) {
    this.town = town
    scene.add(this.light, this.light.target)
  }
  aim(x: number, y: number, z: number, heading: number, power: number, car = false, slope = 0) {
    const fx = -Math.cos(heading), fz = Math.sin(heading)
    const road = lightRoad(this.town, x, y, z)
    this.light.intensity = lampPower(road, x, z) * power
    const floor = (d: number) => road ? lightHeight(road, x + fx * d, z + fz * d) : y + d * Math.tan(slope)
    const reach = car ? 2.32 : 1.2
    this.light.position.set(x + fx * reach, floor(reach) + (car ? 0.63 : 1.15), z + fz * reach)
    this.light.target.position.set(x + fx * 22, floor(22) - 0.6, z + fz * 22)
    this.light.target.updateMatrixWorld()
  }
}
