import * as T from 'three'
import type { Bore } from '../geo/underpass.ts'
import type { Town } from '../physics/town.ts'
import { air } from './air.ts'

const LIMIT = 12
const slots = () => ({ value: Array.from({ length: LIMIT }, () => new T.Vector4()) })

/** A small, shared list of actual lamp positions and nearby wall segments, in map coordinates. */
export class Reflections {
  readonly uniforms = {
    carWalls: slots(), carRoofs: slots(), wallCount: { value: 0 },
    carLamps: slots(), carRays: slots(), carColors: slots(), lampCount: { value: 0 },
    carDusk: air.airLamps, carSky: air.airHorizon,
  }
  private scores = new Float32Array(LIMIT)
  private x = Infinity
  private y = 0
  private z = Infinity
  private covered?: Bore
  private budget = 0
  private wallX = Infinity
  private wallZ = Infinity
  private wallBudget = 0

  /** Refresh the wall shortlist only after moving a couple of metres. */
  begin(town: Town, x: number, z: number, budget: number, y = 0, covered?: Bore) {
    this.x = x
    this.y = y
    this.z = z
    this.covered = covered
    this.budget = Math.min(LIMIT, budget)
    const { carWalls, carRoofs, wallCount, lampCount } = this.uniforms
    lampCount.value = 0
    this.scores.fill(Infinity)
    if (covered) {
      // The roof hides the buildings, but the tunnel fittings still light the car.
      wallCount.value = 0
      this.wallBudget = -1
      return
    }
    if (this.wallBudget === this.budget && Math.hypot(x - this.wallX, z - this.wallZ) < 2) return
    this.wallX = x
    this.wallZ = z
    this.wallBudget = this.budget
    wallCount.value = 0
    if (!this.budget) return
    const walls: { x: number; z: number; dx: number; dz: number; roof: number; seed: number; d: number }[] = []
    for (const { ring, height, seed } of town.near(x, z, 38)) {
      if (height < 3) continue
      for (let i = 0; i < ring.length; i++) {
        const [ax, az] = ring[i], [bx, bz] = ring[(i + 1) % ring.length]
        const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz)
        // Rings run counterclockwise. Omit the back of each building.
        if (length < 2 || (x - ax) * dz - (z - az) * dx < 0) continue
        const t = T.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (length * length), 0, 1)
        const d = Math.hypot(x - ax - t * dx, z - az - t * dz)
        if (d < 38) walls.push({ x: ax, z: az, dx, dz, roof: height, seed, d })
      }
    }
    walls.sort((a, b) => a.d - b.d)
    wallCount.value = Math.min(walls.length, this.budget)
    for (let i = 0; i < wallCount.value; i++) {
      const w = walls[i]
      carWalls.value[i].set(w.x, w.z, w.dx, w.dz)
      carRoofs.value[i].set(w.roof, Math.hypot(w.dx, w.dz), (w.seed % 97) / 97, 0)
    }
  }

  /** Reuse the bulb transforms already batched for drawing. Local -X points ahead. */
  lights(mesh: T.InstancedMesh, side: -1 | 0 | 1, range: number, r: number, g: number, b: number) {
    if (!this.budget || !mesh.visible || r + g + b <= 0) return
    const { carLamps, carRays, carColors, lampCount } = this.uniforms
    const m = mesh.instanceMatrix.array
    for (let j = 0; j < mesh.count * 16; j += 16) {
      const x = m[j + 12], y = m[j + 13], z = m[j + 14]
      const dx = this.x - x, dy = this.y - y, dz = this.z - z, d2 = dx * dx + dz * dz
      if (d2 > 42 * 42) continue
      // Reject traffic on another level and in the neighbouring tunnel.
      if (side && (Math.abs(dy) > 3.5 || (this.covered && !this.covered.locate(x, z)))) continue
      const fx = side * m[j], fz = side * m[j + 2]
      // Favour lights facing the driver, leaving room for lights on nearby traffic.
      const behind = Math.max(0, -dx * fx - dz * fz)
      const score = (d2 + dy * dy + 6 * behind * behind) / range
      let i = lampCount.value
      if (i === this.budget) {
        i = 0
        for (let k = 1; k < this.budget; k++) if (this.scores[k] > this.scores[i]) i = k
        if (score >= this.scores[i]) continue
      } else lampCount.value++
      this.scores[i] = score
      carLamps.value[i].set(x, y, z, range)
      carRays.value[i].set(fx, fz, side < 0 ? 0.62 : 0.03, Math.abs(side))
      carColors.value[i].set(r, g, b, 0)
    }
  }
}

export const reflections = new Reflections()

const localLight = `
  uniform vec4 carWalls[${LIMIT}], carRoofs[${LIMIT}], carLamps[${LIMIT}], carRays[${LIMIT}], carColors[${LIMIT}];
  uniform int wallCount, lampCount;
  uniform float carDusk;
  uniform vec3 carSky;
  float wedge(vec2 a, vec2 b) { return a.x*b.y - a.y*b.x; }

  // Intersect a reflected ray with the real street outline. The windows are approximate.
  vec3 streetImage(vec3 base, vec3 P, vec3 R, float fresnel, float gloss) {
    float reach = 38.;
    vec3 facade = vec3(0.);
    for (int i = 0; i < wallCount; i++) {
      vec4 w = carWalls[i];
      float det = wedge(R.xz, w.zw);
      if (abs(det) < .001) continue;
      vec2 delta = w.xy - P.xz;
      float d = wedge(delta, w.zw) / det;
      float u = wedge(delta, R.xz) / det;
      float h = P.y + R.y*d;
      vec3 roof = carRoofs[i].xyz;
      if (d > .1 && d < reach && u >= 0. && u <= 1. && h > 0. && h < roof.x) {
        reach = d;
        facade = vec3(u*roof.y, h, roof.z);
      }
    }
    if (reach >= 38.) return base;
    vec2 grid = facade.xy / vec2(3.2, 3.1);
    vec2 edge = abs(fract(grid)-.5);
    float blur = mix(.21, .075, gloss) + reach*.002;
    vec2 frame = 1.-smoothstep(vec2(.20,.29)-blur, vec2(.20,.29)+blur, edge);
    float lit = smoothstep(.49,.57, fract(dot(floor(grid), vec2(.732,.317)) + facade.z));
    vec3 stone = mix(vec3(.44,.29,.21), vec3(.55,.53,.49), facade.z);
    vec3 window = .08*carSky + carDusk*lit*vec3(2.4,1.35,.58);
    vec3 image = mix(stone*(.06+.7*carSky), window, frame.x*frame.y);
    return mix(base, image, fresnel*(1.-smoothstep(20.,38.,reach)));
  }

  vec3 carFinish(vec3 base, vec3 viewPos, vec3 viewNormal, float gloss, float intact) {
    if (intact <= 0. || (wallCount == 0 && lampCount == 0)) return base;
    vec3 eye = (vec4(viewPos, 0.) * viewMatrix).xyz;
    float strength = intact * (1.-smoothstep(26.,50.,length(eye)));
    if (strength <= 0.) return base;
    vec3 P = cameraPosition - eye;
    vec3 N = transformDirectionByInverseViewMatrix(viewNormal, viewMatrix);
    vec3 V = normalize(eye), R = reflect(-V,N);
    float grazing = pow(1.-clamp(dot(N,V),0.,1.), 4.);
    float fresnel = mix(mix(.09,.36,gloss), .86, grazing);
    vec3 result = streetImage(base, P, R, fresnel, gloss);
    for (int i = 0; i < lampCount; i++) {
      vec4 light = carLamps[i];
      vec3 ray = light.xyz-P;
      float d = length(ray);
      if (d >= light.w || d < .12) continue;
      vec3 L = ray/d;
      vec4 beam = carRays[i];
      float cone = mix(1., smoothstep(beam.z, .96, dot(-L.xz, beam.xy)), beam.w);
      float facing = max(dot(N,L),0.);
      float falloff = cone * (1.-smoothstep(.15,1.,d/light.w)) / (1.+.035*d*d);
      float glint = max(dot(R,L),0.);
      float specular = pow(glint,mix(70.,210.,gloss)) + .16*pow(glint,12.);
      result += carColors[i].rgb * falloff * facing * (.034 + (.5 + fresnel)*specular);
    }
    return mix(base, result, strength);
  }
`

/** Install after the dent shader so its altered normals and burnt areas also affect the reflections. */
export function polish<M extends T.MeshStandardMaterial>(mat: M, glass: boolean, damaged = false): M {
  const previous = mat.onBeforeCompile
  mat.onBeforeCompile = function (shader, renderer) {
    previous.call(this, shader, renderer)
    Object.assign(shader.uniforms, reflections.uniforms)
    const intact = damaged ? '(1.-smoothstep(.05,.9,vBurnt))*(1.-smoothstep(.02,.6,vCrushed))' : '1.'
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + localLight)
      .replace('#include <opaque_fragment>', `outgoingLight = carFinish(outgoingLight, vViewPosition, normal, ${glass ? '1.' : '0.'}, ${intact});
      #include <opaque_fragment>`)
  }
  mat.customProgramCacheKey = () => `coachwork-${glass}-${damaged}`
  return mat
}
