import type { ComplexMap } from '../geo/complex.ts'
import { PLACEMENTS } from '../mission/complex.ts'

const names: Record<string, string> = {
  palau: 'Palau de les Arts', hemisferic: 'Hemisfèric', museu: 'Museu de les Ciències',
  umbracle: 'Umbracle', agora: 'Àgora', assut: "Pont de l'Assut de l'Or", montolivet: 'Pont de Montolivet',
}
const node = (tag: string, attributes: Record<string, string>) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag)
  for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v)
  return e
}
/** Plan of the complex. Modelled objectives can be picked with pointer or keyboard. */
export function complexPlan(host: HTMLElement, map: ComplexMap, choose: (index: number) => void) {
  const svg = node('svg', { viewBox: '-345 -470 930 790', role: 'group', 'aria-label': 'Plano del complejo' })
  const targets = new Map<number, Element>()
  const order = ['green', 'water', 'umbracle', 'museu', 'palau', 'agora', 'montolivet', 'assut', 'hemisferic']
  for (const s of map.shapes) {
    if (s.kind === 'road') svg.append(node('polyline', { points: s.ring.map((p) => p.join()).join(' '), class: 'plan-road', 'stroke-width': String(s.width ?? 8) }))
    if (s.kind === 'roundabout') svg.append(node('circle', { cx: String(s.ring[0][0]), cy: String(s.ring[0][1]), r: String((s.width ?? 50) - 8), class: 'plan-road', 'stroke-width': '26' }))
    if (s.kind === 'building') {
      const block = node('path', { d: 'M' + s.ring.map((p) => p.join(' ')).join('L') + 'Z', class: 'plan-block' })
      if (s.name) { const title = node('title', {}); title.textContent = s.name; block.append(title) }
      svg.append(block)
    }
  }
  for (const kind of order)
    for (const s of map.shapes.filter((v) => v.kind === kind)) {
      const shape = node('path', { d: 'M' + s.ring.map((p) => p.join(' ')).join('L') + 'Z', class: 'plan-' + kind })
      const index = PLACEMENTS.findIndex((p) => p.id === kind)
      if (index >= 0) {
        shape.classList.add('plan-target')
        shape.setAttribute('role', 'button')
        shape.setAttribute('tabindex', '0')
        shape.addEventListener('click', () => choose(index))
        shape.addEventListener('keydown', (e) => {
          const key = (e as KeyboardEvent).key
          if (key !== 'Enter' && key !== ' ') return
          e.preventDefault()
          choose(index)
        })
        targets.set(index, shape)
      }
      if (names[kind]) {
        const title = node('title', {})
        title.textContent = names[kind] + (index < 0 ? ' · sin modelar' : '')
        shape.append(title)
      }
      svg.append(shape)
    }
  host.replaceChildren(svg)
  return (active: number, percents: number[]) => {
    for (const [i, shape] of targets) {
      shape.classList.toggle('active', i === active)
      shape.classList.toggle('done', percents[i] === 100)
      shape.setAttribute('aria-label', `${PLACEMENTS[i].name}: ${percents[i]} %${i === active ? ', objetivo actual' : ''}`)
    }
  }
}
