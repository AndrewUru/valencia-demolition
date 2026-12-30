import { clamp, random } from '../config.ts'
import type { XY } from '../geo/projection.ts'
import { GOODS, MISSIONS, PLACES, RESIDENTS, TITLES, type GoodId, type Line, type Mission, type PlaceId, type Stage, type Who } from './script.ts'

/** What the story needs from the city. */
export type City = { at: (id: PlaceId) => XY; way: (from: XY, to: XY) => number }
export type Player = { x: number; z: number; speed: number; heat: number }
export type News =
  | { kind: 'talk'; lines: readonly Line[] }
  | { kind: 'goal' }
  | { kind: 'begin'; title: string }
  | { kind: 'done'; title: string; paid: number }
  | { kind: 'fail'; why: string }
  | { kind: 'heat'; level: number }
  | { kind: 'hint'; text: string }
export type Save = { version: 1; money: number; done: number; owned: GoodId[]; trips: number; at?: XY }
type Task = { mission: Mission; stage: number; left?: number; whole?: number; cargo: number; free: boolean }
/** Metres and metres per second within which something is handed over. */
const REACH = 11, SLOW = 2.5
export const START_MONEY = 12

/** Money, missions and businesses of the player. Nothing here knows about the screen. */
export class Career {
  money = START_MONEY
  /** Missions of the story completed, always in order. */
  done = 0
  /** Loose errands completed. */
  trips = 0
  readonly owned = new Set<GoodId>()
  news: News[] = []
  task?: Task
  /** Where the player last got something done, to carry on from there. */
  at?: XY
  private city: City
  private rand: () => number
  private earned = 0
  private hinted = 0
  constructor(city: City, save?: unknown, seed = 41) {
    this.city = city
    this.rand = random(seed)
    if (isSave(save)) {
      this.money = save.money; this.done = Math.min(save.done, MISSIONS.length); this.trips = save.trips; this.at = save.at
      for (const id of save.owned) if (GOODS[id]) this.owned.add(id)
    }
  }
  save(): Save { return { version: 1, money: Math.round(this.money), done: this.done, owned: [...this.owned], trips: this.trips, at: this.at } }

  get next(): Mission | undefined { return MISSIONS[this.done] }
  get stage(): Stage | undefined { return this.task?.mission.stages[this.task.stage] }
  /** Where to go now, if anywhere. */
  get goal(): { name: string; at: XY } | undefined {
    const id = this.task ? this.stage!.to : this.next?.from
    return id && { name: PLACES[id].name, at: this.city.at(id) }
  }
  /** Who is waiting where the player has to go: whoever speaks first on getting there. */
  get host(): Exclude<Who, 'alex' | 'movil'> | undefined {
    const t = this.task, s = this.stage, last = !!t && t.stage === t.mission.stages.length - 1
    const lines = t ? s!.say ?? (last ? t.mission.outro : []) : this.next?.auto ? [] : this.next?.intro ?? []
    const speak = lines.map(([who]) => who), at = this.meeting, local = at && RESIDENTS[at]
    return local && speak.includes(local) ? local : speak.find((who): who is Exclude<Who, 'alex' | 'movil'> => who !== 'alex' && who !== 'movil')
  }
  /** Place of that meeting. */
  get meeting(): PlaceId | undefined { return this.task ? this.stage!.to : this.next?.from }
  get income() { let n = 0; for (const id of this.owned) n += GOODS[id].income ?? 0; return n }
  get worth() { let n = this.money; for (const id of this.owned) n += GOODS[id].price; return n }
  get title() { return TITLES.filter(([least]) => this.worth >= least).at(-1)?.[1] ?? TITLES[0][1] }

  /** Take on the next mission of the story, wherever the player is. */
  begin(mission = this.next, free = false) {
    if (!mission) return
    this.task = { mission, stage: 0, cargo: 1, free }
    this.news.push({ kind: 'begin', title: mission.title }, { kind: 'goal' }, { kind: 'talk', lines: mission.intro })
  }
  /** Ways are measured from where the player really is when each stage starts. */
  private enter(p: Player) {
    const t = this.task!, s = this.stage!
    t.left = t.whole = undefined
    t.cargo = 1
    if (s.pace && s.to) t.left = t.whole = Math.ceil(this.city.way([p.x, p.z], this.city.at(s.to)) / s.pace + 14)
    this.news.push({ kind: 'goal' })
  }
  /** A loose errand, for some money between missions. */
  errand(p: Player) {
    if (this.task || this.done < 2) return false
    const ids = (Object.keys(PLACES) as PlaceId[]).filter((id) => { const [x, z] = this.city.at(id), d = Math.hypot(x - p.x, z - p.z); return d > 350 && d < 2600 })
    if (!ids.length) return false
    const to = ids[Math.floor(this.rand() * ids.length)], far = this.city.way([p.x, p.z], this.city.at(to)), fragile = this.rand() < 0.4
    this.begin({
      id: 'encargo', title: 'Encargo suelto', from: to, reward: Math.round((8 + far * 0.02) * (1 + this.done * 0.4)),
      intro: [], outro: [], stages: [{ text: `Entrega en ${PLACES[to].name}${fragile ? ', sin golpes' : ''}`, to, pace: 5.2, fragile }],
    }, true)
    return true
  }
  buy(id: GoodId) {
    const g = GOODS[id]
    if (!this.offered(id) || this.money < g.price) return false
    this.money -= g.price
    this.owned.add(id)
    return true
  }
  offered(id: GoodId) { return id !== 'car' && !this.owned.has(id) && this.done >= GOODS[id].after }

  /** Something hit the vehicle, with this change of speed in metres per second. */
  knock(power: number) {
    const t = this.task
    if (!t || !this.stage!.fragile || power < 1.5) return
    t.cargo = Math.max(0, t.cargo - clamp(power * 0.05, 0.08, 0.6) * (this.owned.has('bag') ? 0.5 : 1))
    if (t.cargo <= 0) this.fail('El paquete ha quedado destrozado')
  }
  /** Caught by the police. Returns the fine. */
  busted() {
    const fine = Math.round(Math.min(this.money, Math.max(15, this.money * 0.12)) * (this.owned.has('lawyer') ? 0.5 : 1))
    this.money -= fine
    if (this.task) this.fail(`Te han detenido · multa de ${euros(fine)}`)
    return fine
  }
  private failed?: Task
  fail(why: string) {
    this.failed = this.task
    this.task = undefined
    this.news.push({ kind: 'fail', why }, { kind: 'goal' })
  }
  /** Take up the mission just failed from the last place reached, which is returned. */
  retry() {
    const t = this.failed
    this.failed = undefined
    if (!t) return
    const { stages, from } = t.mission, before = stages.slice(0, t.stage)
    this.task = { mission: t.mission, stage: t.stage, cargo: 1, free: t.free }
    this.news.push({ kind: 'begin', title: t.mission.title }, { kind: 'goal' })
    const heat = before.at(-1)?.heat
    if (heat) this.news.push({ kind: 'heat', level: heat })
    return t.free ? undefined : this.city.at(before.filter((s) => s.to).at(-1)?.to ?? from)
  }

  step(p: Player, dt: number) {
    // Paid a little at a time, in whole euros.
    this.earned += (this.income * dt) / 60
    if (this.earned >= 1) { const n = Math.floor(this.earned); this.money += n; this.earned -= n }
    this.hinted = Math.max(0, this.hinted - dt)
    const t = this.task
    if (!t) {
      const next = this.next
      if (next && (next.auto || (this.near(p, next.from) && p.heat === 0))) this.begin()
      return
    }
    const s = this.stage!
    // The clock starts once the conversation is over.
    if (!this.entered.has(t)) { this.entered.add(t); this.enter(p); return }
    if (t.left !== undefined && (t.left -= dt) <= 0) { this.fail('Se ha acabado el tiempo'); return }
    if (s.to ? !this.near(p, s.to) : p.heat > 0) return
    if (s.lose && p.heat > 0) {
      if (this.hinted <= 0) { this.hinted = 8; this.news.push({ kind: 'hint', text: 'Primero despista a la policía' }) }
      return
    }
    this.advance(p)
  }
  private entered = new WeakSet<Task>()
  private near(p: Player, id: PlaceId) { const [x, z] = this.city.at(id); return Math.hypot(x - p.x, z - p.z) < REACH && Math.abs(p.speed) < SLOW }
  private advance(p: Player) {
    const t = this.task!, s = this.stage!, { mission } = t
    if (s.say) this.news.push({ kind: 'talk', lines: s.say })
    if (s.heat) this.news.push({ kind: 'heat', level: s.heat })
    if (++t.stage < mission.stages.length) { this.enter(p); return }
    this.task = undefined
    this.at = [p.x, p.z]
    // A load that arrives in worse shape is paid a little less.
    const paid = Math.round(mission.reward * (s.fragile ? 0.7 + 0.3 * t.cargo : 1))
    this.money += paid
    if (t.free) this.trips++
    else { this.done++; if (mission.gift) this.owned.add(mission.gift) }
    this.news.push({ kind: 'done', title: mission.title, paid })
    this.news.push({ kind: 'goal' })
    if (mission.outro.length) this.news.push({ kind: 'talk', lines: mission.outro })
  }
}
export const euros = (n: number) => Math.floor(n).toString().replace(/\B(?=(\d{3})+$)/g, '.') + ' €'
function isSave(s: unknown): s is Save {
  const v = s as Save | undefined, whole = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && n >= 0
  return !!v && typeof v === 'object' && v.version === 1 && whole(v.money) && whole(v.done) && whole(v.trips) && Array.isArray(v.owned) &&
    (v.at === undefined || (Array.isArray(v.at) && v.at.length === 2 && v.at.every((n) => Number.isFinite(n))))
}
