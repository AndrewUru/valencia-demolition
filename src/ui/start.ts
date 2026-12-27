import { PLACEMENTS } from '../mission/complex.ts'

/** An explicit URL opens a site; the default URL is the scenario selector. */
export function scenarioFrom(search: string) {
  const id = new URLSearchParams(search).get('mission')
  if (id === 'vara') return { arts: false, index: 0 }
  const index = id === 'arts' ? 0 : PLACEMENTS.findIndex((p) => p.id === id)
  return index < 0 ? undefined : { arts: true, index }
}

export function enterScenario(search: string) {
  const choice = scenarioFrom(search)
  document.getElementById('scenarios')!.hidden = !!choice
  document.getElementById('loading')!.hidden = !choice
  document.getElementById('view')!.hidden = !choice
  if (!choice) document.title = 'València Demolition · Elige escenario'
  return choice
}
