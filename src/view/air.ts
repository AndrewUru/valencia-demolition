import * as T from 'three'
import { clamp } from '../config.ts'

/** Hours of the settings, and the one of the free game unless another is chosen. */
export const HOURS = { morning: 9.2, afternoon: 17.2, sunset: 19.35, night: 23 } as const
const LATITUDE = 39.47 * Math.PI / 180, DECLINATION = 6 * Math.PI / 180, NOON = 13.2
/** Direction of the sun, as metres to the east, up and to the south. Its height does not depend on the date: it is always a mild spring day. */
export function sunAt(hour: number): [number, number, number] {
  const h = ((hour - NOON) * Math.PI) / 12, c = Math.cos(DECLINATION), s = Math.sin(DECLINATION)
  return [-c * Math.sin(h), Math.sin(LATITUDE) * s + Math.cos(LATITUDE) * c * Math.cos(h), Math.sin(LATITUDE) * c * Math.cos(h) - Math.cos(LATITUDE) * s]
}

type Key = { at: number; zenith: number; mid: number; horizon: number; fog: number; sun: number; above: number; below: number; power: number; soft: number; lamps: number }
/** By height of the sun in degrees: deep night, dusk, sunset, golden hour and day. */
const KEYS: Key[] = [
  { at: -13, zenith: 0x070d24, mid: 0x111d40, horizon: 0x39436b, fog: 0x222b48, sun: 0xa9bdf0, above: 0x7f92cc, below: 0x7d6a70, power: 0.95, soft: 1.75, lamps: 1 },
  { at: -5, zenith: 0x14234f, mid: 0x3b4777, horizon: 0xc4705a, fog: 0x665468, sun: 0xff7a3a, above: 0x929ac8, below: 0x84686c, power: 0, soft: 1.7, lamps: 1 },
  { at: 1.5, zenith: 0x2f5290, mid: 0x8f8fb4, horizon: 0xffa05c, fog: 0xd59c7c, sun: 0xff8238, above: 0xb9b3d4, below: 0xb48d7c, power: 2.3, soft: 1.35, lamps: 0.55 },
  { at: 11, zenith: 0x2466b0, mid: 0x74a9d6, horizon: 0xffd6a4, fog: 0xeccfb0, sun: 0xffc27e, above: 0xd2e2f6, below: 0xdcb596, power: 3.9, soft: 1.45, lamps: 0 },
  { at: 30, zenith: 0x1660b4, mid: 0x5aa4de, horizon: 0xeee4d2, fog: 0xe2ddd2, sun: 0xffe6c0, above: 0xdceeff, below: 0xdcc3a8, power: 4, soft: 1.55, lamps: 0 },
]
const mixed = (a: number, b: number, t: number) => new T.Color(a).lerp(new T.Color(b), t)
/** Everything that depends on the hour, without a scene. */
export function airAt(hour: number) {
  const dir = sunAt(hour), height = (Math.asin(clamp(dir[1], -1, 1)) * 180) / Math.PI
  const i = Math.max(0, KEYS.filter((k) => k.at <= height).length - 1), a = KEYS[i], b = KEYS[Math.min(KEYS.length - 1, i + 1)]
  const t = a === b ? 0 : clamp((height - a.at) / (b.at - a.at), 0, 1), tone = (k: 'zenith' | 'mid' | 'horizon' | 'fog' | 'sun' | 'above' | 'below') => mixed(a[k], b[k], t), value = (k: 'power' | 'soft' | 'lamps') => a[k] + (b[k] - a[k]) * t
  // The moon takes over once the sun has gone; in between nothing casts a shadow.
  const moon = height < -5
  return {
    height, sun: dir, light: moon ? ([0.45, 0.72, 0.53] as [number, number, number]) : ([dir[0], Math.max(dir[1], 0.13), dir[2]] as [number, number, number]), moon,
    zenith: tone('zenith'), mid: tone('mid'), horizon: tone('horizon'), fog: tone('fog'), tint: moon ? new T.Color(KEYS[0].sun) : tone('sun'), above: tone('above'), below: tone('below'),
    power: value('power'), soft: value('soft'), lamps: value('lamps'),
  }
}
export type Air = ReturnType<typeof airAt>

/** Shared by the sky and by everything that reflects it. */
export const air = {
  airZenith: { value: new T.Color() }, airMid: { value: new T.Color() }, airHorizon: { value: new T.Color() }, airTint: { value: new T.Color() },
  airSun: { value: new T.Vector3(0, 1, 0) },
  /** Sun above the horizon, and how much the lamps of the city are on. */
  airDay: { value: 1 }, airLamps: { value: 0 },
}
/** `airTone(d)` is the colour of the sky in a direction, without clouds, sun or stars. */
export const AIR = `
  uniform vec3 airZenith, airMid, airHorizon, airTint, airSun; uniform float airDay, airLamps;
  vec3 airTone(vec3 d) {
    float h = max(d.y, 0.);
    vec3 c = mix(airHorizon, airMid, smoothstep(-.03, .2, h));
    c = mix(c, airZenith, smoothstep(.12, .75, h));
    float a = max(dot(d, airSun), 0.);
    return c + airTint * airDay * (.32 * pow(a, 7.) + .5 * pow(a, 48.));
  }`

/** Lamps, screens and brake lights. With the finish of the image they shine beyond white, so they get a halo. */
const shining: { mat: T.MeshBasicMaterial; base: T.Color }[] = []
let glow = 1
export function shine<M extends T.MeshBasicMaterial>(mat: M): M {
  shining.push({ mat, base: mat.color.clone() })
  mat.color.multiplyScalar(glow)
  return mat
}
export function setGlow(k: number) {
  glow = k
  for (const { mat, base } of shining) mat.color.copy(base).multiplyScalar(k)
}
