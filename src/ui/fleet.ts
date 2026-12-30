import { icon } from './icons.ts'
import type { Crane } from '../physics/crane.ts'
import type { Excavator } from '../physics/excavator.ts'
import { CRAFTS, CRAFT_IDS, type Arsenal, type Craft } from '../physics/arsenal.ts'
import type { ToolId } from '../physics/simulation.ts'

export const TOOLS: ToolId[] = ['crane', 'excavator', ...CRAFT_IDS]
const about = (id: ToolId) =>
  id === 'crane' ? { name: 'Grúa', about: 'Bola de demolición con ayuda de puntería.' }
    : id === 'excavator' ? { name: 'Excavadora', about: 'Cazo y brazo articulado, de cerca.' } : CRAFTS[id]
/** Panel with every machine. Returns a function that opens, closes or toggles it. */
export function hangar(pick: (id: ToolId) => void) {
  const panel = node('hangar')
  const toggle = (open = panel.hidden, active?: ToolId) => {
    panel.hidden = !open
    node('vehicle').setAttribute('aria-expanded', String(open))
    if (active) panel.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(TOOLS[i] === active)))
  }
  TOOLS.forEach((id, i) => {
    const { name, about: text } = about(id), b = document.createElement('button')
    b.innerHTML = `<i>${icon(id)}</i><b>${name}</b><kbd>${i + 1}</kbd><small>${text}</small>`
    b.onclick = () => {
      toggle(false)
      b.blur()
      pick(id)
    }
    panel.append(b)
  })
  return toggle
}

const node = (id: string) => document.getElementById(id)!
export function changeTool(active: boolean, inside: boolean) {
  node('hud').classList.toggle('digging', active)
  node('hud').classList.remove('combat', 'airborne', 'hovering', 'driving')
  node('hit').hidden = false
  node('carHelp').hidden = true
  node('special').hidden = node('reticle').hidden = node('craftHelp').hidden = true
  node('speedLabel').textContent = 'ORUGAS'
  node('headingLabel').textContent = 'TORRETA'
  node('slewLabel').textContent = 'Torreta'
  node('vehicleIcon').innerHTML = icon(active ? 'excavator' : 'crane')
  node('vehicleName').textContent = active ? 'Excavadora' : 'Grúa'
  node('align').hidden = false
  node('alignName').textContent = active ? 'Alinear' : 'Apuntar'
  node('align').title = active ? 'Alinear la torreta y recoger el brazo (G)' : 'Colocar la grúa y apuntar (G)'
  node('heightLabel').textContent = active ? 'CAZO' : 'BOLA'
  node('boomLabel').textContent = active ? 'Pluma' : 'Cable'
  node('hydraulics').setAttribute('aria-label', active ? 'Mandos de excavadora' : 'Mandos de grúa')
  for (const [key, side] of [['KeyQ', 'izquierda'], ['KeyE', 'derecha']]) {
    const button = document.querySelector<HTMLElement>(`#hydraulics [data-key=${key}]`)!
    button.setAttribute('aria-label', `Girar torreta a la ${side}`)
    button.title = `Girar torreta a la ${side} (${key.slice(-1)})`
  }
  for (const [key, verb] of [['KeyI', 'Subir'], ['KeyK', 'Bajar']]) {
    const button = document.querySelector<HTMLElement>(`#hydraulics [data-key=${key}]`)!
    const label = `${verb} ${active ? 'pluma' : 'bola'}`
    button.setAttribute('aria-label', label)
    button.title = `${label} (${key.slice(-1)})`
  }
  node('camera').hidden = !active
  node('cameraName').textContent = inside ? 'Exterior' : 'Cabina'
  node('camera').title = inside ? 'Vista exterior (C)' : 'Cámara de cabina (C)'
  node('telemetry').hidden = false
  node('hitIcon').innerHTML = icon(active ? 'bucket' : 'ball')
  node('hitLabel').textContent = active ? 'EXCAVAR' : 'GOLPEAR'
  node('hit').title = active
    ? 'Extender, arrastrar y recoger el cazo (Espacio)'
    : 'Golpear con la bola (Espacio)'
  node('view').setAttribute(
    'aria-label',
    active
      ? 'Excavadora. Arrastra para mirar y pulsa Espacio para excavar.'
      : 'Grúa de demolición. Arrastra para orbitar y pulsa Espacio para golpear.',
  )
  node('craneHelp').hidden = active
  node('digHelp').hidden = !active
  node('pauseText').textContent = active
    ? 'Pulsa Espacio para hacer un ciclo de excavación. Puedes tomar el control del brazo en cualquier momento. G alinea la cabina con las orugas y recoge el brazo.'
    : 'Conduce con W/S y gira las orugas con A/D. Orienta la torreta con Q/E y sube o baja la bola con I/K. G coloca la grúa y apunta; cualquier mando manual cancela la ayuda.'
}
export function instruments(e: Excavator) {
  const put = (id: string, s: string) => {
    const a = node(id)
    if (a.textContent !== s) a.textContent = s
  }
  const angle = Math.round((e.slew * 180) / Math.PI)
  put('kmh', (Math.abs(e.speed) * 3.6).toFixed(1))
  put('gear', e.blocked ? 'LÍMITE' : e.speed < -0.01 ? 'R' : e.speed > 0.01 ? 'D' : 'N')
  put('heading', (angle === 0 ? '' : angle > 0 ? '← ' : '→ ') + Math.abs(angle) + '°')
  put('bucketHeight', e.pose.min.toFixed(1) + ' m')
}

export function craneInstruments(c: Crane) {
  const put = (id: string, value: string) => { if (node(id).textContent !== value) node(id).textContent = value }
  const angle = Math.round(c.angle * 180 / Math.PI)
  put('kmh', (Math.abs(c.speed) * 3.6).toFixed(1))
  put('gear', c.blocked ? 'LÍMITE' : c.aiming ? 'GUÍA' : c.speed < -0.01 ? 'R' : c.speed > 0.01 ? 'D' : 'N')
  put('heading', (angle === 0 ? '' : angle > 0 ? '← ' : '→ ') + Math.abs(angle) + '°')
  put('bucketHeight', Math.max(0, c.ball.translation().y - c.rig.radius).toFixed(1) + ' m')
}

export function changeCraft(c: Craft, inside: boolean) {
  changeTool(false, inside)
  const hover = c.mode === 'hover', air = hover, car = c.mode === 'road'
  node('hud').classList.add('combat')
  node('hud').classList.toggle('airborne', air)
  node('hud').classList.toggle('hovering', hover)
  node('hud').classList.toggle('driving', car)
  for (const e of document.querySelectorAll<HTMLElement>('#craftHelp .airborne')) e.hidden = !air
  for (const e of document.querySelectorAll<HTMLElement>('#craftHelp .hovering')) e.hidden = !hover
  node('vehicleIcon').innerHTML = icon(c.id)
  node('vehicleName').textContent = c.name
  node('alignName').textContent = 'Fijar blanco'
  node('align').title = 'Apuntar a la pieza en pie más cercana (G)'
  node('camera').hidden = false
  node('speedLabel').textContent = 'VELOCIDAD'
  node('headingLabel').textContent = air ? 'ALTURA' : 'TORRETA'
  node('heightLabel').textContent = 'ESPECIAL'
  node('slewLabel').textContent = 'Lateral'
  node('boomLabel').textContent = 'Altura'
  for (const [key, label] of [['KeyI', 'Subir'], ['KeyK', 'Bajar'], ['KeyQ', 'Ir a la izquierda'], ['KeyE', 'Ir a la derecha']]) {
    const button = document.querySelector<HTMLElement>(`#hydraulics [data-key=${key}]`)!
    button.setAttribute('aria-label', label)
    button.title = `${label} (${key.slice(-1)})`
  }
  node('hydraulics').setAttribute('aria-label', 'Mandos de ' + c.name)
  node('hitIcon').innerHTML = icon('crosshair')
  node('craftHelp').hidden = car
  node('carHelp').hidden = !car
  node('align').hidden = car
  if (car) {
    node('hit').hidden = node('craftHelp').hidden = true
    node('reticle').hidden = true
    node('special').hidden = false
    node('special').classList.remove('busy')
    node('specialLabel').textContent = 'Claxon'
    node('special').title = 'Claxon (F)'
    node('headingLabel').textContent = 'LÍMITE'
    node('heightLabel').textContent = 'RUTA'
    node('view').setAttribute('aria-label', `${c.name}. Conduce con W, A, S y D; arrastra para mirar.`)
    node('craneHelp').hidden = node('digHelp').hidden = true
    node('pauseText').textContent = 'Conduce con W/S y A/D. Espacio es el freno de mano y F el claxon. Las flechas azules llevan al destino por calles abiertas al tráfico; N cambia de destino.'
    return
  }
  node('hitLabel').textContent = c.weapons[0].name.toUpperCase()
  node('hit').title = `${c.weapons[0].name} (Espacio)`
  node('special').hidden = node('reticle').hidden = node('craftHelp').hidden = false
  node('specialLabel').textContent = c.weapons[1].name
  node('special').title = `${c.weapons[1].name} (F)`
  node('view').setAttribute('aria-label', `${c.name}. Mueve el ratón para apuntar, arrastra para mirar y pulsa Espacio para disparar.`)
  node('craneHelp').hidden = node('digHelp').hidden = true
  node('pauseText').textContent = `${c.name}. ${c.about} Apunta con el ratón; Espacio dispara y F usa el arma especial. G fija la pieza en pie más cercana.`
}
export function craftInstruments(a: Arsenal) {
  const c = a.craft!, put = (id: string, s: string) => { if (node(id).textContent !== s) node(id).textContent = s }
  const angle = Math.round((a.yaw * 180) / Math.PI), wait = a.timers[1], w = c.weapons[1]
  put('kmh', (Math.hypot(a.speed, a.side) * 3.6).toFixed(0))
  put('gear', a.blocked ? 'LÍMITE' : a.speed < -0.05 ? 'R' : a.speed > 0.05 ? 'D' : 'N')
  put('heading', c.mode === 'ground' ? (angle === 0 ? '' : angle > 0 ? '← ' : '→ ') + Math.abs(angle) + '°' : a.altitude.toFixed(0) + ' m')
  put('bucketHeight', wait > 0 ? wait.toFixed(1) + ' s' : 'Lista')
  node('special').classList.toggle('busy', wait > 0)
  node('special').style.setProperty('--ready', 100 * (1 - wait / w.cooldown) + '%')
}
/** Speed limit of the street and metres left to the destination, when there are any. */
export function carInstruments(a: Arsenal, limit?: number, left?: number) {
  const put = (id: string, s: string) => { if (node(id).textContent !== s) node(id).textContent = s }
  put('kmh', (Math.abs(a.speed) * 3.6).toFixed(0))
  put('gear', a.speed < -0.1 ? 'R' : a.speed > 0.1 ? 'D' : 'N')
  put('heading', limit ? Math.round(limit * 3.6) + ' km/h' : '—')
  // On a phone it is a road sign, which only has the number.
  const sign = limit ? String(Math.round(limit * 3.6)) : ''
  if (node('heading').dataset.limit !== sign) node('heading').dataset.limit = sign
  put('bucketHeight', left === undefined ? '—' : left < 950 ? Math.round(left / 10) * 10 + ' m' : (left / 1000).toFixed(1).replace('.', ',') + ' km')
}
