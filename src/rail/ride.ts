import { dist, type XY } from '../geo/projection.ts'
import type { Barrier, Railway, Train } from './railway.ts'
import type { Route } from './route.ts'

export type Call = { route: Route; stop: number }
/** Metres from which a station can be used: from the street to a platform, a station of the main line or an entrance. */
const REACH = { tram: 32, metro: 45, cercanias: 80, ave: 80 } as const
/** Lines that can be taken from a point of the street. `hall` says that the player stands before the terminus. */
export function boardable(rail: Railway, entrances: XY[], at: XY, hall: boolean): { name: string; calls: Call[] } | undefined {
  const door = entrances.some((e) => dist(e, at) < 36)
  const near = rail.calls(at, 260).filter(({ route, stop, d }) => {
    if (rail.shut && route.system === 'cercanias' && rail.leaving(route)) return false
    if (route.y(route.stops[stop].s - route.length / 2) < -3) return door
    return d < REACH[route.system] || (hall && route.system === 'cercanias' && !route.stops[stop].name.includes('Isidre'))
  }).sort((a, b) => a.d - b.d)
  if (!near.length) return
  const first = near[0].route.stops[near[0].stop].name, words = (s: string) => s.toLowerCase(), main = hall && near.find((c) => c.route.system === 'cercanias')
  const name = main && words(first) !== words(main.route.stops[main.stop].name) ? `${main.route.stops[main.stop].name} · ${first}` : first
  return { name, calls: near.filter((c) => words(c.route.stops[c.stop].name) === words(first) || c.d < 60 || (hall && c.route.system === 'cercanias')).map(({ route, stop }) => ({ route, stop })) }
}
/** A trip on board: the passenger may ask to leave at the next station and has to at the last one. */
export class Ride {
  leaving = false
  outside = false
  readonly train: Train
  readonly route: Route
  /** Index of the station where the passenger got on. */
  private from: number
  constructor(train: Train) { this.train = train; this.route = train.route; this.from = train.next }
  get last() { return this.route.stops.length - 1 }
  /** Station at which the train stands or towards which it runs. */
  get next() { return this.route.stops[this.train.at && this.train.next === this.from ? Math.min(this.from + 1, this.last) : Math.min(this.train.next, this.last)] }
  /** Beyond its last station the train runs off the map. */
  get bound() { return !!this.train.at && this.train.next === this.last && this.from === this.last || this.train.next > this.last }
  get deep() { return this.route.y(this.train.s) < -4.4 }
  /** Index of the station where to get off right now, if any; one more than the last at the edge of the map. */
  arrived(rail: Railway): number | undefined {
    const t = this.train
    if (t.route !== this.route || !rail.trains.includes(t)) return this.last
    if (t.s > this.route.path.length - 40 && t.next > this.last) return this.last + 1
    if (t.dwell > 0 && t.at && t.next !== this.from && (this.leaving || t.next === this.last)) return t.next
  }
  /** Place on the street for a station: the closest entrance, or the platform itself. */
  static exit(route: Route, stop: number, entrances: XY[]): XY {
    const s = (route.stops[stop]?.s ?? route.path.length - 60) - route.length / 2, p = route.path.at(s), at: XY = [p.x, p.z]
    if (route.y(s) > -3) return at
    return entrances.reduce((a, b) => (dist(b, at) < dist(a, at) ? b : a), entrances[0] ?? at)
  }
}
/** Wait on the platform until the chosen train opens its doors. */
export function board(rail: Railway, call: Call, barriers: Barrier[] = []) {
  const t = rail.await(call.route, call.stop, barriers)
  return t && new Ride(t)
}
