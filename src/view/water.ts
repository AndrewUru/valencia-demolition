import * as T from 'three'
import type { Pool } from '../geo/garden.ts'
import { triangles } from './garden.ts'

/** Water level above the ground. Real pools are ankle-deep, so machines simply wade across. */
export const LEVEL = 0.16
export const time = { value: 0 }

/**
 * Shallow water without a second render of the scene: the reflection is the
 * gradient of our own sky, seen through ripples, and the floor shows through.
 */
const material = new T.MeshLambertMaterial({ transparent: true, depthWrite: false, vertexColors: true })
material.onBeforeCompile = (shader) => {
  shader.uniforms.time = time
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vPlan; varying vec3 vEye;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvPlan = position.xz; vEye = cameraPosition - (modelMatrix * vec4(position, 1.)).xyz;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      uniform float time; varying vec2 vPlan; varying vec3 vEye;
      vec2 wave(vec2 p, vec2 d, float speed) { return d * cos(dot(p, d) + time * speed); }`)
    .replace('#include <opaque_fragment>', `
      float far = length(vEye);
      vec3 eye = vEye / far;
      vec2 p = vPlan + 1.3 * sin(vPlan.yx * .23 + time * .19) + .8 * sin(vPlan.yx * vec2(.61, -.47) + 1.7);
      float gust = .55 + .45 * sin(vPlan.x * .071 + sin(vPlan.y * .053 + time * .1) * 2.);
      vec2 slope = wave(p, vec2(.9, .5), 1.1) * .45 + wave(p, vec2(-.7, 1.3), 1.4) * .3
        + (wave(p, vec2(2.9, -1.7), 2.1) * .11 + wave(p, vec2(1.5, 3.7), 2.6) * .09) * smoothstep(260., 60., far)
        + (wave(p, vec2(-6.1, 4.3), 3.6) * .035 + wave(p, vec2(5.2, 7.7), 4.1) * .03) * smoothstep(90., 20., far);
      vec3 ripple = normalize(vec3(-slope.x, 1. / (gust * mix(.1, .045, smoothstep(30., 220., far))), -slope.y));
      vec3 bounce = reflect(-eye, ripple);
      bounce.y = abs(bounce.y);
      float fresnel = .03 + .97 * pow(1. - max(dot(eye, ripple), 0.), 5.);
      vec3 sky = mix(vec3(1., .84, .68), vec3(.2, .54, .88), smoothstep(-.02, .24, bounce.y));
      sky = mix(sky, vec3(.09, .3, .56), smoothstep(.2, .8, bounce.y));
      float glint = pow(max(dot(bounce, normalize(vec3(-.84, .32, .49))), 0.), 420.);
      // Light gathered by the ripples dances on the floor of the pools.
      vec2 q = vPlan * 1.15 + slope * .5;
      float web = abs(sin(q.x + sin(q.y * 1.3 + time * .7)) + sin(q.y * 1.1 - sin(q.x * .9 - time * .6)));
      web = pow(1. - min(1., web * .8), 3.) * smoothstep(170., 25., far);
      outgoingLight *= 1. + (slope.x + slope.y) * .1 + web * .55;
      outgoingLight = mix(outgoingLight, sky * 1.12, fresnel) + vec3(1., .8, .55) * glint * 2.4;
      diffuseColor.a = min(1., mix(diffuseColor.a, 1., fresnel) + glint);
      #include <opaque_fragment>`)
}

export function waterSurface(pools: Pool[]) {
  const position: number[] = [], color: number[] = []
  const tint = new T.Color()
  for (const { deep, ring, holes } of pools) {
    tint.setHex(deep ? 0x34523f : 0x3fa9b8)
    for (const [x, z] of triangles(ring, holes)) {
      position.push(x, LEVEL, z)
      color.push(tint.r, tint.g, tint.b, deep ? 0.86 : 0.56)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 4))
  geo.setAttribute('normal', new T.Float32BufferAttribute(position.map((_, i) => Number(i % 3 === 1)), 3))
  const mesh = new T.Mesh(geo, material)
  mesh.receiveShadow = true
  mesh.name = 'water'
  return mesh
}
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
export function flow(dt: number) {
  if (!still) time.value += dt
}
