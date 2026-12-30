import { euros, type Career } from '../story/career.ts'
import { CAST, GOODS, MISSIONS, type GoodId, type Line } from '../story/script.ts'
import type { Police } from '../traffic/police.ts'
import { icon } from './icons.ts'

const make = (tag: string, name: string, parent: HTMLElement, text = '') => { const e = document.createElement(tag); e.className = name; e.textContent = text; parent.append(e); return e }
const put = (e: HTMLElement, text: string) => { if (e.textContent !== text) e.textContent = text }
type Choice = { text: string; act: () => void }

/** Everything the story shows over the game: money, search, mission in progress, conversations and the phone. */
export class StoryPanel {
  /** While somebody talks, or with the phone in hand, the game waits. */
  get busy() { return !this.talk.hidden || !this.phone.hidden }
  private root = document.createElement('section')
  private stars: HTMLElement
  private money: HTMLElement
  private title: HTMLElement
  private card: HTMLElement
  private name: HTMLElement
  private text: HTMLElement
  private clock: HTMLElement
  private cargo: HTMLElement
  private hold: HTMLElement
  private talk: HTMLElement
  private phone: HTMLElement
  private banner: HTMLElement
  private queue: { lines: Line[]; choices?: Choice[] }[] = []
  private left = 0
  private choices: Choice[] = []
  private career: Career
  private actions: { errand: () => void; bought: (id: GoodId) => void; calm: () => boolean; quiet: () => void }
  constructor(career: Career, actions: StoryPanel['actions']) {
    this.career = career
    this.actions = actions
    const { root } = this
    root.id = 'story'
    document.body.classList.add('story')
    const top = make('div', 'story-top', root)
    this.money = make('strong', 'story-money', top)
    this.title = make('span', 'story-title', top)
    this.stars = make('span', 'story-stars', top)
    this.stars.setAttribute('role', 'img')
    this.card = make('div', 'story-card', root)
    this.name = make('b', '', this.card)
    this.text = make('p', '', this.card)
    const row = make('div', 'story-row', this.card)
    this.clock = make('span', 'story-clock', row)
    this.cargo = make('span', 'story-cargo', row)
    const open = make('button', 'story-phone', this.card) as HTMLButtonElement
    open.innerHTML = `<i>${icon('phone')}</i><span>Móvil</span><kbd>J</kbd>`
    open.title = 'Negocios y encargos (J)'
    open.onclick = () => { this.togglePhone(); open.blur() }
    this.hold = make('div', 'story-arrest', root, 'Te están deteniendo: ¡muévete!')
    this.banner = make('div', 'story-banner', root)
    this.banner.setAttribute('role', 'status')
    this.talk = make('div', 'story-talk', root)
    this.talk.setAttribute('role', 'dialog')
    this.talk.setAttribute('aria-live', 'polite')
    this.phone = make('div', 'story-panel', root)
    this.phone.setAttribute('role', 'dialog')
    this.phone.setAttribute('aria-label', 'Móvil')
    this.talk.hidden = this.phone.hidden = this.hold.hidden = this.banner.hidden = true
    document.getElementById('hud')!.append(root)
    // Before the controls of the game, which must not hear these keys.
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || !document.getElementById('city')!.hidden) return
      const stop = () => { e.preventDefault(); e.stopImmediatePropagation() }
      if (!this.talk.hidden) {
        const digit = Number(e.key)
        if (this.choices.length && digit >= 1 && digit <= this.choices.length) this.choose(this.choices[digit - 1])
        else if (!e.repeat && ['Space', 'Enter', 'NumpadEnter'].includes(e.code)) { if (this.choices.length) this.choose(this.choices[0]); else this.turn() }
        else if (e.code === 'Escape' && !this.choices.length) this.skip()
        if (!/^(Tab|F\d+)$/.test(e.code)) stop()
      } else if (!this.phone.hidden) {
        if (['KeyJ', 'Escape'].includes(e.code)) this.togglePhone(false)
        if (!/^(Tab|Enter|Space|Shift.*|F\d+)$/.test(e.code)) stop()
        else if (e.code === 'Space' || e.code === 'Enter') e.stopImmediatePropagation()
      } else if (e.code === 'KeyJ' && !e.repeat) { stop(); this.togglePhone() }
    }, true)
  }
  /** Lines are heard in order, after whatever is being said. */
  say(lines: readonly Line[], choices?: Choice[]) {
    if (!lines.length) return
    this.togglePhone(false)
    // A conversation must be seen, even with the interface put away.
    document.getElementById('hud')!.hidden = false
    this.queue.push({ lines: [...lines], choices })
    if (this.talk.hidden) { this.actions.quiet(); this.turn() }
  }
  private skip() { const now = this.queue[0]; if (now?.choices) now.lines.splice(0, Math.max(0, now.lines.length - 1)); else this.queue.shift(); this.turn() }
  private turn() {
    while (this.queue.length && !this.queue[0].lines.length) this.queue.shift()
    const now = this.queue[0], line = now?.lines.shift()
    this.talk.hidden = !line
    this.choices = []
    if (!line) return
    const who = CAST[line[0]], end = !now.lines.length
    this.talk.replaceChildren()
    const face = make('span', 'story-face', this.talk, who.name.replace('Inspectora ', '')[0])
    face.style.background = who.color
    const body = make('div', 'story-words', this.talk)
    const head = make('div', 'story-who', body)
    make('b', '', head, who.name); make('small', '', head, who.role)
    make('p', '', body, line[1])
    const foot = make('div', 'story-foot', body)
    if (end && now.choices) this.choices = now.choices
    const buttons = this.choices.length ? this.choices.map((c, i) => ({ text: c.text, key: String(i + 1), act: () => this.choose(c) })) : [{ text: 'Seguir', key: 'Espacio', act: () => this.turn() }]
    for (const b of buttons) { const e = make('button', '', foot, b.text) as HTMLButtonElement; make('kbd', '', e, b.key); e.onclick = b.act }
  }
  private choose(c: Choice) { this.queue.shift(); this.choices = []; this.turn(); c.act() }

  /** Large letters for a moment. */
  flash(title: string, below = '', bad = false) {
    this.banner.replaceChildren()
    make('b', '', this.banner, title)
    if (below) make('span', '', this.banner, below)
    this.banner.classList.toggle('bad', bad)
    this.banner.hidden = false
    this.left = 3.4
  }
  togglePhone(open = this.phone.hidden) {
    if (!open) { this.phone.hidden = true; return }
    if (!this.actions.calm()) { this.flash('Ahora no', 'Con la policía detrás no se mira el móvil', true); return }
    this.actions.quiet()
    this.list()
    this.phone.hidden = false
    this.phone.querySelector('button')?.focus({ preventScroll: true })
  }
  private list() {
    const { career: c, phone } = this
    phone.replaceChildren()
    const head = make('header', '', phone)
    make('h2', '', head, c.title)
    make('strong', '', head, euros(c.money))
    make('p', 'story-sum', phone, `Historia: ${c.done} de ${MISSIONS.length} · Encargos: ${c.trips} · Ingresos: ${euros(c.income)} por minuto`)
    const row = (title: string, text: string, side: string, act?: () => void) => {
      const b = make('button', 'story-item', phone) as HTMLButtonElement
      make('b', '', b, title); make('em', '', b, side); make('small', '', b, text)
      b.disabled = !act
      if (act) b.onclick = act
    }
    if (c.task) row('Dejar esta misión', c.task.mission.title, '', () => { this.togglePhone(false); c.fail('Has dejado la misión') })
    else row('Buscar un encargo suelto', c.done < 2 ? 'Disponible después del primer reparto' : 'Dinero rápido entre misiones', '', c.done < 2 ? undefined : () => { this.togglePhone(false); this.actions.errand() })
    make('h3', '', phone, 'Negocios')
    for (const id of Object.keys(GOODS) as GoodId[]) {
      const g = GOODS[id]
      if (c.owned.has(id)) row(g.name, g.about, 'Tuyo')
      else if (c.offered(id)) row(g.name, g.about, euros(g.price), c.money >= g.price ? () => { if (c.buy(id)) { this.actions.bought(id); this.list() } } : undefined)
      else if (id !== 'car') row(g.name, `Después de la misión ${g.after}`, euros(g.price))
    }
    const close = make('button', 'story-close', phone, 'Guardar el móvil') as HTMLButtonElement
    close.onclick = () => this.togglePhone(false)
  }

  sync(dt: number, police: Police) {
    const c = this.career, t = c.task, s = c.stage
    put(this.money, euros(c.money))
    put(this.title, c.title)
    const cold = police.cold > 0
    put(this.stars, police.level ? '★'.repeat(police.level) + '☆'.repeat(3 - police.level) : '')
    this.stars.classList.toggle('cold', cold)
    this.stars.setAttribute('aria-label', police.level ? `Nivel de búsqueda ${police.level} de 3${cold ? ', te están perdiendo' : ''}` : 'Nadie te busca')
    this.card.classList.toggle('between', !t)
    document.body.classList.toggle('one-ride', !c.owned.has('car'))
    put(this.name, t ? t.mission.title : c.next ? `Siguiente: ${c.next.title}` : 'Historia completa')
    put(this.text, s ? (s.lose && police.level ? 'Despista a la policía' : s.text) : c.next ? 'Detente en el punto marcado para empezar' : 'La ciudad es tuya. Quedan los encargos y los negocios.')
    this.clock.hidden = t?.left === undefined
    if (t?.left !== undefined) {
      const n = Math.max(0, Math.ceil(t.left))
      put(this.clock, `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`)
      this.clock.classList.toggle('late', t.left < 20)
    }
    this.cargo.hidden = !s?.fragile
    if (s?.fragile) put(this.cargo, `Carga ${Math.round(t!.cargo * 100)} %`)
    this.hold.hidden = police.arrest < 0.08
    this.hold.style.setProperty('--held', Math.round(police.arrest * 100) + '%')
    if (this.left > 0 && (this.left -= dt) <= 0) this.banner.hidden = true
  }
}
