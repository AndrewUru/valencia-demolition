import * as T from 'three'

/** Integrate single scattering up to the nearest opaque surface, in metres.
 * The shadow texture is the same PCF depth comparison used by the city. */
export const mistFragment = `
  varying vec2 at;
  uniform sampler2D depth;
  uniform highp sampler2DShadow occluders;
  uniform mat4 back, world, toShadow;
  uniform vec3 lightDir, lamp, axis;
  uniform float power, cone, density;
  uniform int steps;
  void main() {
    vec4 endView = back * vec4(vec3(at, texture2D(depth, at).r) * 2. - 1., 1.);
    vec3 ray = mat3(world) * (endView.xyz / endView.w);
    float reach = min(length(ray), 180.);
    ray = normalize(ray);
    vec3 eye = world[3].xyz;
    float jitter = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
    float trans = 1., sun = 0., lampLight = 0.;
    // Quadratic spacing puts more samples in the first few metres, by the headlights.
    for (int i = 0; i < 20; ++i) {
      if (i >= steps) break;
      float u = float(i) / float(steps), v = float(i + 1) / float(steps);
      float ds = reach * (v*v - u*u);
      vec3 p = eye + ray * (reach * u*u + jitter * ds);
      float sigma = density * exp(-max(p.y, 0.) * .043);
      float scatter = trans * (1. - exp(-sigma * ds));
      trans -= scatter;
      vec3 q = (toShadow * vec4(p, 1.)).xyz;
      vec3 edge = min(q, 1. - q);
      float inside = smoothstep(0., .06, min(edge.z, min(edge.x, edge.y)));
      float lit = mix(.7, texture(occluders, q - vec3(0., 0., .00065)), inside);
      sun += scatter * lit;
      if (power > .01) {
        vec3 delta = p - lamp;
        float r = max(.01, length(delta));
        float beam = smoothstep(cone, .99, dot(delta, axis) / r);
        lampLight += scatter * beam * power * (1. - smoothstep(32., 62., r)) / (2. + pow(r, 1.3));
      }
    }
    float forward = max(0., dot(lightDir, ray));
    sun *= .32 + 2.3 * pow(forward, 8.) + 1.6 * pow(forward, 46.);
    gl_FragColor = vec4(1. - trans, sun, lampLight, reach);
  }`

/** Keep the volume on its own side of silhouettes when enlarging the result. */
export const compositeMist = `
  uniform sampler2D mistMap, sceneDepth;
  uniform mat4 unproject;
  uniform vec3 haze, sunlight, headlights;
  uniform float mistOn;
  vec3 fogged(vec3 sceneColor, vec2 uv) {
    vec4 v = unproject * vec4(vec3(uv, texture2D(sceneDepth, uv).r) * 2. - 1., 1.);
    float d = min(length(v.xyz / v.w), 180.);
    vec2 size = vec2(textureSize(mistMap, 0)), p = uv * size - .5;
    vec2 f = fract(p);
    vec3 sum = vec3(0.);
    float weights = 0.;
    for (int i = 0; i < 4; ++i) {
      vec2 ij = vec2(i & 1, i >> 1);
      vec4 s = texture2D(mistMap, (floor(p) + ij + .5) / size);
      vec2 w = mix(1. - f, f, ij);
      float diff = abs(d - s.a) / (1. + d * .08);
      float weight = w.x * w.y / (1. + diff * diff);
      // A subpixel foreground object may have no matching low-resolution sample.
      sum += weight * s.rgb * min(1., d / max(s.a, .01));
      weights += weight;
    }
    vec3 amount = sum / max(weights, .000001);
    return mix(sceneColor, haze, amount.x) + sunlight * amount.y + headlights * amount.z;
  }`

export class Mist {
  private sun: T.DirectionalLight
  private light: T.SpotLight
  readonly uniforms = {
    back: { value: new T.Matrix4() }, world: { value: new T.Matrix4() }, toShadow: { value: new T.Matrix4() },
    depth: { value: null as T.DepthTexture | null }, occluders: { value: null as T.DepthTexture | null },
    lightDir: { value: new T.Vector3() }, lamp: { value: new T.Vector3() }, axis: { value: new T.Vector3() },
    steps: { value: 0 }, density: { value: 0 }, cone: { value: 0 }, power: { value: 0 },
  }
  readonly composite = {
    unproject: this.uniforms.back, sceneDepth: this.uniforms.depth,
    mistMap: { value: null as T.Texture | null }, mistOn: { value: 0 },
    haze: { value: new T.Color() }, sunlight: { value: new T.Color() }, headlights: { value: new T.Color() },
  }
  constructor(sun: T.DirectionalLight, light: T.SpotLight) { this.sun = sun; this.light = light }
  prepare(scene: T.Scene, camera: T.PerspectiveCamera, depth: T.DepthTexture | null, steps: number, dark: number) {
    const { sun, light, uniforms: u, composite: c } = this, shadow = sun.shadow.map?.depthTexture
    c.mistOn.value = 0
    if (!camera.layers.isEnabled(0) || !steps || !shadow?.compareFunction || !depth || !scene.fog) return false
    u.depth.value = depth
    u.back.value.copy(camera.projectionMatrixInverse)
    u.world.value.copy(camera.matrixWorld)
    u.occluders.value = shadow
    u.toShadow.value.copy(sun.shadow.matrix)
    u.lightDir.value.subVectors(sun.position, sun.target.position).normalize()
    u.lamp.value.copy(light.position)
    u.axis.value.subVectors(light.target.position, light.position).normalize()
    u.cone.value = Math.cos(light.angle)
    u.power.value = light.intensity * 0.38
    u.steps.value = steps
    const lowSun = 1 - T.MathUtils.smoothstep(u.lightDir.value.y, 0.13, 0.6)
    u.density.value = 0.00094 + 0.00094 * lowSun + 0.00032 * dark
    c.haze.value.copy(scene.fog.color).multiplyScalar(0.52)
    c.sunlight.value.copy(sun.color).multiplyScalar(sun.intensity * 0.35)
    c.headlights.value.copy(light.color)
    c.mistOn.value = 1
    return true
  }
}
