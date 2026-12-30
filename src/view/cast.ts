import * as T from 'three'
import type { XY } from '../geo/projection.ts'
import type { Career } from '../story/career.ts'
import { CAST, type GoodId, type PlaceId, type Who } from '../story/script.ts'
import type { Network } from '../traffic/network.ts'
import { air } from './air.ts'
import { both, Kit, matt } from './kit.ts'
import { shadow, surface } from './surfaces.ts'

type Person = Exclude<Who, 'alex' | 'movil'>
type Look = { skin: number; top: number; legs: number; hair: number; apron?: number; coat?: number; bun?: boolean; cap?: number; tie?: number; stout?: number }
const LOOKS: Record<Person, Look> = {
  amparo: { skin: 0xc68f6c, top: 0xb8452f, legs: 0x39404a, hair: 0x8d8a86, apron: 0xf0ebdf, bun: true, stout: 1.12 },
  didac: { skin: 0xb57f5c, top: 0x34618a, legs: 0x34618a, hair: 0x2a2320, cap: 0xc77b38 },
  rita: { skin: 0x9c6a4b, top: 0xe0a92c, legs: 0x24303f, hair: 0x231c1a, bun: true },
  vidal: { skin: 0xcb9a78, top: 0xe6e2d8, legs: 0x2a2d33, hair: 0x6b4027, coat: 0x4a5261 },
  rodenas: { skin: 0xc99b7e, top: 0xf1f0ea, legs: 0x23262b, hair: 0xc9c9c4, coat: 0x23262b, tie: 0x8d2226, stout: 1.1 },
}
/** Where each one is found when not waiting anywhere else. */
const HOMES: Partial<Record<Person, PlaceId>> = { amparo: 'amparo', didac: 'taller', rita: 'colon' }
type Sign = { place: PlaceId; text: string; blade?: string; ground: string; ink: string; width: number; high: number; owns?: GoodId; without?: GoodId }
const SIGNS: Sign[] = [
  { place: 'amparo', text: 'Casa Amparo', blade: 'AMPARO', ground: '#b8452f', ink: '#fff4e2', width: 5.4, high: 3.35 },
  { place: 'taller', text: 'Taller Dídac', blade: 'TALLER', ground: '#24527a', ink: '#ffd98a', width: 5.4, high: 3.35 },
  { place: 'nau', text: 'Turia Exprés', blade: 'TURIA', ground: '#f0a800', ink: '#17191a', width: 9, high: 4.6, owns: 'depot' },
  { place: 'torre', text: 'GRUPO RÓDENAS', ground: '#1f2328', ink: '#d9d6cb', width: 15, high: 8.5, without: 'tower' },
  { place: 'torre', text: 'TURIA EXPRÉS', ground: '#f0a800', ink: '#17191a', width: 15, high: 8.5, owns: 'tower' },
]

/** Where somebody waits, the turn that faces the street and the wall behind, if there is one near. */
type Meet = { at: XY; yaw: number; wall?: XY }
/** Somebody standing, looking along -x like every other model. The right arm is apart, to wave. */
function figure(o: Look) {
  const body = new Kit(matt), arm = new Kit(matt), s = o.stout ?? 1, top = o.coat ?? o.top, shoe = 0x1c1c1d
  for (const e of both) body.rod(o.legs, [0, 0.08, e * 0.1], [0, 0.9, e * 0.09], 0.075, matt, 0.095 * s, 8).block(shoe, -0.05, 0.045, e * 0.1, 0.27, 0.09, 0.1)
  body.rod(top, [0, o.coat ? 0.62 : 0.86, 0], [0, 1.12, 0], 0.17 * s, matt, 0.155 * s, 10).rod(top, [0, 1.12, 0], [0, 1.44, 0], 0.155 * s, matt, 0.185, 10).ball(top, 0, 1.44, 0, 0.18)
  if (o.coat) body.chip(o.top, -0.165 * s, 1.24, 0, 0.03, 0.36, 0.12)
  if (o.tie) body.chip(o.tie, -0.185 * s, 1.24, 0, 0.02, 0.34, 0.045)
  if (o.apron) body.block(o.apron, -0.135 * s, 0.95, 0, 0.1, 0.72, 0.27)
  body.rod(o.skin, [0, 1.5, 0], [0, 1.6, 0], 0.052, matt, 0.052, 8).ball(o.skin, -0.012, 1.7, 0, 0.112).ball(o.hair, 0.022, 1.735, 0, 0.117).chip(o.skin, -0.125, 1.69, 0, 0.03, 0.035, 0.026)
  if (o.bun) body.ball(o.hair, 0.12, 1.79, 0, 0.058)
  if (o.cap) body.ball(o.cap, 0.005, 1.765, 0, 0.12).chip(o.cap, -0.15, 1.765, 0, 0.12, 0.018, 0.15)
  // Left arm down; the other hangs from its shoulder.
  body.rod(top, [0, 1.42, 0.2 * s], [-0.03, 1.12, 0.26 * s], 0.055, matt, 0.047, 8).rod(top, [-0.03, 1.12, 0.26 * s], [-0.07, 0.88, 0.25 * s], 0.047, matt, 0.04, 8).ball(o.skin, -0.075, 0.85, 0.25 * s, 0.045)
  arm.rod(top, [0, 0, 0], [0, -0.3, -0.05], 0.055, matt, 0.047, 8).rod(top, [0, -0.3, -0.05], [-0.03, -0.55, -0.05], 0.047, matt, 0.04, 8).ball(o.skin, -0.035, -0.59, -0.05, 0.045)
  const root = new T.Group(), shoulder = new T.Group()
  body.build(root)
  arm.build(shoulder)
  shoulder.position.set(0, 1.42, -0.2 * s)
  const blob = new T.Mesh(new T.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), shadow)
  blob.position.y = 0.02
  root.add(shoulder, blob)
  return { root, shoulder }
}
function board({ text, ground, ink, width }: Sign, shape = 0.19) {
  const tall = width * shape, map = surface(1024, Math.round(1024 * shape), (c) => {
    const h = Math.round(1024 * shape)
    c.fillStyle = ground; c.fillRect(0, 0, 1024, h)
    c.strokeStyle = ink; c.globalAlpha = 0.5; c.lineWidth = 5; c.strokeRect(14, 14, 996, h - 28); c.globalAlpha = 1
    c.fillStyle = ink; c.font = `800 ${Math.round(Math.min(h * 0.58, 230))}px Inter, Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText(text, 512, h * 0.53, 930)
  })
  const mat = new T.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0 })
  return { mesh: new T.Mesh(new T.BoxGeometry(width, tall, 0.12), [matte, matte, matte, matte, mat, mat]), mat }
}
const matte = new T.MeshLambertMaterial({ color: 0x3a3c3e })

/** People of the story on the pavement, and the signs of their places and of the player's businesses. */
export class CastView {
  readonly group = new T.Group()
  private people = {} as Record<Person, ReturnType<typeof figure> & { at?: XY; yaw: number }>
  private signs: { sign: Sign; mesh: T.Mesh; mat: T.MeshLambertMaterial }[] = []
  private spots = new Map<PlaceId, Meet | undefined>()
  private lit: T.MeshLambertMaterial[] = []
  private career: Career
  private time = 0
  /** `free` tells whether somebody can stand at a point; `wall` gives the metres to the first wall in a direction. */
  constructor(career: Career, city: { net: Network; at: (id: PlaceId) => XY; free: (x: number, z: number) => boolean; wall: (x: number, z: number, dx: number, dz: number) => number | undefined }) {
    this.career = career
    const { net, at, free, wall } = city
    this.locate = (id) => {
      if (this.spots.has(id)) return this.spots.get(id)
      const [x, z] = at(id), { link } = net.nearest(x, z), path = net.of[link].at(-1)!.path, s = path.near(x, z).s
      let found: Meet | undefined
      for (const along of [2, 4, 0, 6, -3, 9]) for (const out of [2.9, 3.5, 4.2, 5]) {
        const p = path.at(Math.max(1, Math.min(path.length - 1, s + along))), rx = -p.dz, rz = p.dx, q: XY = [p.x + rx * out, p.z + rz * out]
        if (found || !free(...q)) continue
        const d = wall(p.x, p.z, rx, rz)
        // Facing the street; the sign goes on the wall behind.
        found = { at: q, yaw: Math.atan2(-rz, rx), wall: d === undefined ? undefined : [p.x + rx * (d - 0.09), p.z + rz * (d - 0.09)] }
      }
      this.spots.set(id, found)
      return found
    }
    for (const who of Object.keys(LOOKS) as Person[]) {
      const f = figure(LOOKS[who])
      f.root.visible = false
      f.root.name = CAST[who].name
      this.people[who] = { ...f, yaw: 0 }
      this.group.add(f.root)
    }
    for (const sign of SIGNS) {
      const spot = this.locate(sign.place)
      if (!spot) continue
      const { mesh, mat } = board(sign), ox = -Math.cos(spot.yaw), oz = Math.sin(spot.yaw)
      if (spot.wall) {
        mesh.position.set(spot.wall[0], sign.high, spot.wall[1])
        mesh.rotation.y = spot.yaw - Math.PI / 2
        if (sign.blade) {
          // Across the pavement, to be read on the way there.
          const { mesh: blade } = board({ ...sign, text: sign.blade, width: 2.1 }, 0.42)
          ;(blade.material as T.Material[])[4] = (blade.material as T.Material[])[5]
          blade.rotation.y = Math.PI / 2
          blade.position.set(-sign.width / 2 - 0.25, 0.55, 1.2)
          this.lit.push((blade.material as T.MeshLambertMaterial[])[5])
          mesh.add(blade)
        }
      } else {
        // No wall nearby: on two posts, facing those who arrive.
        mesh.position.set(spot.at[0] - ox * 5, sign.high, spot.at[1] - oz * 5)
        mesh.rotation.y = spot.yaw
        for (const e of both) { const post = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, sign.high, 10), matte); post.position.set(e * sign.width * 0.36, -sign.high / 2, 0); post.castShadow = true; mesh.add(post) }
      }
      this.signs.push({ sign, mesh, mat })
      this.group.add(mesh)
    }
    this.group.name = 'cast'
  }
  private locate: (id: PlaceId) => Meet | undefined
  /** Signs that found a wall. */
  get boards() { return this.signs.length }
  update(x: number, z: number, dt: number) {
    this.time += dt
    const { host, owned } = this.career, waiting = host && this.career.meeting
    for (const who of Object.keys(this.people) as Person[]) {
      const p = this.people[who], here = host === who, id = here ? waiting : HOMES[who], spot = id && this.locate(id), d = spot ? Math.hypot(spot.at[0] - x, spot.at[1] - z) : Infinity
      p.root.visible = d < 170
      if (!spot || d >= 170) continue
      // They turn to whoever comes near, and call the one they are waiting for.
      const want = d < 26 ? Math.atan2(z - spot.at[1], spot.at[0] - x) : spot.yaw, off = Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw))
      p.yaw += off * Math.min(1, dt * 4)
      p.root.position.set(spot.at[0], 0.0, spot.at[1])
      p.root.rotation.set(0, p.yaw, Math.sin(this.time * 1.3 + spot.at[0]) * 0.012)
      const wave = here && d < 60 ? 1 : 0, up = p.shoulder.rotation.x + (wave * 2.55 - p.shoulder.rotation.x) * Math.min(1, dt * 5)
      p.shoulder.rotation.x = up
      p.shoulder.rotation.z = wave * Math.sin(this.time * 7) * 0.22
    }
    for (const { sign, mesh, mat } of this.signs) {
      mesh.visible = (!sign.owns || owned.has(sign.owns)) && (!sign.without || !owned.has(sign.without)) && Math.hypot(mesh.position.x - x, mesh.position.z - z) < 420
      mat.emissiveIntensity = air.airLamps.value * 0.75
    }
    for (const mat of this.lit) mat.emissiveIntensity = air.airLamps.value * 0.75
  }
}
