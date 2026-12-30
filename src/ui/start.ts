import { PLACEMENTS } from '../mission/landmarks.ts'
import { icon } from './icons.ts'
import { recall } from '../story/memory.ts'

/** What the start screen says of each landmark. */
const cards: Record<string, { zone: string; art: string }> = {
  hemisferic: { zone: 'Ciutat de les Arts', art: 'M8 46h84M12 46C20 16 80 16 88 46M36 46a14 14 0 0 1 28 0M24 27v19M76 27v19' },
  assut: { zone: 'Ciutat de les Arts', art: 'M4 46h92M70 46C74 30 76 16 84 4M84 4 14 46M83 8 28 46M81 13 42 46M78 20 56 46' },
  montolivet: { zone: 'Ciutat de les Arts', art: 'M4 34h92M4 40h92M22 40v8M50 40v8M78 40v8M14 34l4-8M86 34l-4-8' },
  museu: { zone: 'Ciutat de les Arts', art: 'M4 46h92M8 46 20 14 30 46M28 46 40 14 50 46M48 46 60 14 70 46M68 46 80 14 92 46M20 14h60' },
  palau: { zone: 'Ciutat de les Arts', art: 'M4 46h92M12 44C10 20 60 4 90 26M12 44c24-16 50-20 78-18M26 44c14-10 40-10 52 0' },
  agora: { zone: 'Ciutat de les Arts', art: 'M4 46h92M20 46C24 14 44 4 50 4s26 10 30 42M35 46C38 20 48 10 50 4M65 46C62 20 52 10 50 4' },
  ajuntament: { zone: "Plaça de l'Ajuntament", art: 'M4 46h92M8 46V24h84v22M44 24V8h12v16M50 8V2M12 24v-6a6 6 0 0 1 12 0v6M76 24v-6a6 6 0 0 1 12 0v6M18 46V32M32 46V32M50 46V34M68 46V32M82 46V32' },
  nord: { zone: 'Carrer de Xàtiva', art: 'M4 46h92M6 46V14l4-6 4 6v32M86 46V14l4-6 4 6v32M14 46V24h26V14c0-8 20-8 20 0v10h26v22M50 8V2M14 32h72M22 46v-8h6v8M32 46v-8h6v8M46 46V36h8v10M62 46v-8h6v8M72 46v-8h6v8M46 17h8' },
  bous: { zone: 'Carrer de Xàtiva', art: 'M4 46h92M8 46V16c26-6 58-6 84 0v30M8 24c26-5 58-5 84 0M8 32c26-4 58-4 84 0M8 39c26-3 58-3 84 0M20 46V14M34 46V12M50 46V11M66 46V12M80 46V14' },
  serrans: { zone: 'Ciutat Vella · Túria', art: 'M4 46h92M14 46V12h26v34M60 46V12h26v34M40 24h20M44 46V36a6 6 0 0 1 12 0v10M14 12V8m6 4V8m7 4V8m7 4V8m6 4V8M60 12V8m6 4V8m7 4V8m7 4V8m6 4V8' },
  mestalla: { zone: 'Avinguda de Suècia', art: 'M4 46h92M8 46 4 20l20 8h52l20-8-4 26M24 28v18M76 28v18M4 20l10-8 14 6M96 20l-10-8-14 6' },
  'nou-mestalla': { zone: 'Corts Valencianes', art: 'M4 46h92M10 46V18c20-8 60-8 80 0v28M10 26c20-8 60-8 80 0M22 46V15M36 46V12M50 46V12M64 46V12M78 46V15' },
}
/** An explicit URL chooses where to start; the default URL shows the city. */
export function placeFrom(search: string) {
  const asked = new URLSearchParams(search), id = asked.has('story') ? 'nord' : asked.get('mission')
  const index = id === 'arts' ? 0 : PLACEMENTS.findIndex((p) => p.id === id)
  return index < 0 ? undefined : index
}
export function enter(search: string) {
  const index = placeFrom(search), node = (id: string) => document.getElementById(id)!
  node('scenarios').hidden = index !== undefined
  node('loading').hidden = node('view').hidden = index === undefined
  if (index === undefined) {
    node('driveIcon').innerHTML = icon('car')
    node('storyIcon').innerHTML = icon('scooter')
    const kept = recall()
    if (kept) {
      node('storyNote').textContent = 'Modo historia · continuar la partida'
      node('storyAgain').hidden = false
      node('storyAgain').onclick = (e) => { if (!confirm('¿Borrar la partida guardada y empezar de nuevo?')) e.preventDefault() }
    }
    node('places').innerHTML = PLACEMENTS.map(({ id, name }) => {
      const { zone, art } = cards[id]
      return `<a class="place" href="?mission=${id}"><svg viewBox="0 0 100 50" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="${art}"/></svg><small>${zone}</small><b>${name}</b></a>`
    }).join('')
  }
  return index
}
