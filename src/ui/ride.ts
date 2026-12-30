import type { System } from '../geo/rail.ts'
import { eta, type Railway } from '../rail/railway.ts'
import type { Call, Ride } from '../rail/ride.ts'
import { STOCK } from '../rail/route.ts'

const node = (id: string) => document.getElementById(id)!
const badge = (system: System, ref: string, color: string) => `<i class="line" style="background:${/^#[0-9a-f]{3,8}$/i.test(color) ? color : '#59656c'}">${system === 'ave' ? 'AVE' : text(ref)}</i>`
const text = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)
/** Station board, invitation to board and trip panel. */
export class RidePanel {
  private shown = ''
  private board = node('departures')
  private pick: (c: Call) => void
  constructor(open: () => void, pick: (c: Call) => void, leave: () => void) {
    this.pick = pick
    node('station').onclick = () => { open(); node('station').blur() }
    node('alight').onclick = () => { leave(); node('alight').blur() }
  }
  get open() { return !this.board.hidden }
  /** Offer the station nearby, or nothing. */
  offer(name?: string) {
    if (name === undefined) this.close()
    node('station').hidden = name === undefined
    if (name !== undefined && node('stationName').textContent !== name) node('stationName').textContent = name
  }
  close() { this.board.hidden = true }
  list(name: string, calls: Call[], rail: Railway) {
    this.board.replaceChildren()
    const title = document.createElement('h2')
    title.textContent = name
    this.board.append(title)
    calls.map((c) => ({ c, wait: rail.wait(c.route, c.stop) })).sort((a, b) => a.wait - b.wait).slice(0, 12).forEach(({ c, wait }, i) => {
      const b = document.createElement('button')
      b.innerHTML = `${badge(c.route.system, c.route.ref, c.route.color)}<span><b>${text(c.route.to)}</b><small>${STOCK[c.route.system].name}</small></span><em>${eta(wait)}</em>${i < 10 ? `<kbd>${(i + 1) % 10}</kbd>` : '<span></span>'}`
      b.onclick = () => { this.close(); this.pick(c) }
      this.board.append(b)
    })
    this.board.hidden = false
  }
  /** Number keys choose from the board while it is open. */
  key(i: number) { this.board.querySelectorAll('button')[i]?.click() }
  ride(ride?: Ride) {
    node('hud').classList.toggle('riding', !!ride)
    node('ride').hidden = !ride
    if (!ride) { this.shown = ''; return }
    const { train: t, route: r } = ride, state = [t.at, ride.next.name, ride.bound, ride.leaving, Math.round(t.v * 3.6)].join()
    if (state === this.shown) return
    this.shown = state
    node('rideLine').innerHTML = badge(r.system, r.ref, r.color) + `<span>${text(r.to)}</span>`
    node('rideStop').textContent = t.at ? t.at : ride.bound ? 'Sin más paradas en el mapa' : `Próxima: ${ride.next.name}`
    node('rideSpeed').textContent = `${Math.round(t.v * 3.6)} km/h`
    node('alight').hidden = ride.bound
    node('alightName').textContent = ride.leaving ? 'Bajarás en la próxima' : ride.next === r.stops[ride.last] ? 'Última parada en el mapa' : 'Bajar en la próxima'
    node('alight').setAttribute('aria-pressed', String(ride.leaving))
  }
}
