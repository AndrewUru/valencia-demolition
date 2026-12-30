import * as T from 'three'
import { random } from '../config.ts'
import { AIR, air, airAt } from './air.ts'

const WIDE = 3.4, scale = 4
export const EXPOSURE = 1.03
const dome = new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false, uniforms: air,
  vertexShader: 'varying vec3 v; void main(){ v=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `
    varying vec3 v;
    ${AIR}
    float hash(vec2 p){return fract(sin(dot(p,vec2(57.21,132.54)))*43617.2321);}
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec3 d=normalize(v);
      float h=max(d.y,0.), a=max(dot(d,airSun),0.);
      vec3 col=airTone(d);
      // Stars, and a moon opposite the last sun.
      float dark=1.-airDay;
      if(dark>.4&&d.y>.02){
        vec2 q=d.xz/(d.y+.35)*46.; vec2 cell=floor(q); float s=hash(cell);
        float spark=smoothstep(.075,.0,length(fract(q)-.5-.3*(vec2(hash(cell+3.),hash(cell+7.))-.5)))*step(.955,s);
        col+=vec3(.8,.88,1.)*spark*(dark-.4)*1.5*smoothstep(.02,.3,d.y);
        float m=dot(d,normalize(vec3(.45,.72,.53)));
        col+=vec3(.9,.93,1.)*(smoothstep(.99955,.9997,m)*1.6+.05*pow(max(m,0.),300.))*(dark-.4);
      }
      vec2 p=d.xz*1.52/(h+.04);
      float n=noise(p)*.51+noise(p*2.1)*.26+noise(p*4.3)*.14+noise(p*8.6)*.07+noise(p*18.)*.03;
      vec3 cloud=mix(airMid*1.1+airHorizon*.25,airHorizon*1.12+airTint*.12*airDay,.35+.65*pow(a,1.5));
      col=mix(col,cloud,smoothstep(.53,.78,n)*smoothstep(.025,.16,h)*.8);
      col+=airTint*airDay*14.*smoothstep(.9994,.9998,a);
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})

/** Sky, hills and lights at any hour. The horizon travels with the camera and the shadows with the machine. */
export function daylight(scene: T.Scene, north = 0) {
  const horizon = new T.Group()
  scene.add(horizon)
  const fog = new T.Fog(0xf1dbc3, 230, 1320)
  scene.fog = fog
  scene.background = new T.Color(0x000000)
  const sky = new T.Mesh(new T.SphereGeometry(290 * scale, 48, 28), dome)
  sky.name = 'sky'
  // On the large site most of the sky is hidden, so it is painted last.
  sky.renderOrder = 9
  horizon.add(sky)
  const rnd = random(742), ridges: T.MeshBasicMaterial[] = []
  for (let k = 0; k < 2; k++) {
    const points: number[] = []
    for (let i = 0; i <= 220; i++) {
      const a = (i / 220) * Math.PI * 2
      const x = Math.sin(a) * (282 - k * 6) * scale, z = Math.cos(a) * (282 - k * 6) * scale
      const y = 24 + 7 * Math.sin(a * 6 + k) + Math.sin(a * 22) * 2 + rnd() * 2 - k * 3
      points.push(x, -1, z, x, y, z)
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    const indices: number[] = []
    for (let i = 0; i < 440; i += 2) indices.push(i, i + 1, i + 2, i + 1, i + 2, i + 3)
    geo.setIndex(indices)
    const mat = new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false }), hills = new T.Mesh(geo, mat)
    ridges.push(mat)
    hills.name = 'hills'
    horizon.add(hills)
  }
  const soft = new T.HemisphereLight(0xdceeff, 0xe1b496, 1.5), sun = new T.DirectionalLight(0xffdcab, 3.5), rim = new T.DirectionalLight(0xffdfae, 0.8)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -28 * WIDE, right: 28 * WIDE, bottom: -25 * WIDE, top: 25 * WIDE, near: 1, far: 106 * WIDE })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0009
  sun.shadow.normalBias = 0.027 * WIDE
  sun.shadow.radius = 2
  sun.shadow.mapSize.setScalar(4096)
  rim.position.set(6, 5, -12)
  scene.add(soft, sun, sun.target, rim)

  const offset = new T.Vector3(), lit = new T.Vector3()
  let at = NaN, across = NaN, softly = 1.5, buried = false, veil = 1
  /** From east and south to the axes of the map. */
  const turned = ([e, y, s]: readonly [number, number, number], out: T.Vector3) => { const c = Math.cos(north), k = Math.sin(north); return out.set(e * c + s * k, y, s * c - e * k).normalize() }
  const place = () => {
    sun.target.position.set(at || 0, 0, across || 0)
    sun.position.copy(offset).add(sun.target.position)
    sun.target.updateMatrixWorld()
  }
  /** Move the shadowed area with the work front. Coarse steps stop the edges from crawling. */
  const follow = (x: number, z = 0) => {
    const next = Math.round(x / 12) * 12, side = Math.round(z / 12) * 12
    if (next === at && side === across) return false
    at = next
    across = side
    place()
    return true
  }

  // What shiny things reflect: this same sky over a plain ground.
  const mirror = new T.Scene(), ground = new T.MeshBasicMaterial({ fog: false })
  mirror.add(new T.Mesh(new T.SphereGeometry(50, 32, 18), dome), new T.Mesh(new T.CircleGeometry(49, 24).rotateX(-Math.PI / 2).translate(0, -0.6, 0), ground))
  let filter: T.PMREMGenerator | undefined, reflected: T.WebGLRenderTarget | undefined
  let shown = NaN, mirrored = NaN
  /** Returns whether the shadows have to be drawn again. */
  function set(hour: number, renderer?: T.WebGLRenderer) {
    if (Math.abs(hour - shown) < 0.004) return false
    shown = hour
    const now = airAt(hour)
    air.airZenith.value.copy(now.zenith); air.airMid.value.copy(now.mid); air.airHorizon.value.copy(now.horizon); air.airTint.value.copy(now.tint)
    turned(now.sun, air.airSun.value)
    air.airDay.value = T.MathUtils.smoothstep(now.height, -7, 2)
    air.airLamps.value = now.lamps
    fog.color.copy(now.fog)
    ridges.forEach((m, k) => m.color.copy(now.fog).lerp(now.mid, 0.35 + 0.2 * k).multiplyScalar(k ? 0.72 : 0.86))
    sun.color.copy(now.tint)
    sun.intensity = now.power
    softly = now.soft
    soft.color.copy(now.above); soft.groundColor.copy(now.below)
    soft.intensity = buried ? 1.6 : softly * veil
    rim.color.copy(now.horizon)
    rim.intensity = 0.2 + 0.6 * air.airDay.value
    const before = lit.clone()
    turned(now.light, lit)
    offset.copy(lit).multiplyScalar(50 * WIDE)
    place()
    if (renderer && !(Math.abs(hour - mirrored) < 0.2)) {
      mirrored = hour
      ground.color.copy(now.fog).multiplyScalar(0.32)
      filter ??= new T.PMREMGenerator(renderer)
      const next = filter.fromScene(mirror, 0, 0.1, 100)
      scene.environment = next.texture
      scene.environmentIntensity = 0.62 * veil
      reflected?.dispose()
      reflected = next
    }
    return before.distanceTo(lit) > 0.0005
  }
  return {
    follow, set, sun,
    /** The fog hides the edge of the city. */
    haze(far: number) { fog.near = far * 0.184; fog.far = far * 1.056 },
    around: (eye: T.Vector3) => { horizon.position.set(eye.x, 0, eye.z) },
    /** The tunnels are lit the same at any hour. */
    below(on: boolean) { if (on === buried) return; buried = on; soft.intensity = on ? 1.6 : softly * veil },
    /** Inside a road tunnel little of the sky gets in, and the eye opens to make up for it; by night its lamps give more light than the street. `k` goes from 0, outside, to 1. */
    dim(k: number, renderer: T.WebGLRenderer) {
      const day = air.airDay.value, next = 1 + k * (2.2 * (1 - day) - 0.62 * day)
      renderer.toneMappingExposure = EXPOSURE * (1 + k * (0.42 * day - 0.12 * (1 - day)))
      if (next === veil) return
      veil = next
      scene.environmentIntensity = 0.62 * veil
      if (!buried) soft.intensity = softly * veil
    },
    shadows(size: number) {
      if (sun.shadow.mapSize.x === size) return
      sun.shadow.mapSize.setScalar(size)
      sun.shadow.map?.dispose()
      sun.shadow.map = null
    },
  }
}
