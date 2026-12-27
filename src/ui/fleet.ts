import { icon } from './icons.ts'
import type { Crane } from '../physics/crane.ts'
import type { Excavator } from '../physics/excavator.ts'

const node = (id: string) => document.getElementById(id)!
export function changeTool(active: boolean, inside: boolean) {
  node('hud').classList.toggle('digging', active)
  node('vehicleIcon').innerHTML = icon(active ? 'crane' : 'excavator')
  node('vehicleName').textContent = active ? 'Grúa' : 'Excavadora'
  node('vehicle').title = active ? 'Cambiar a la grúa (V)' : 'Cambiar a la excavadora (V)'
  node('align').hidden = false
  node('alignName').textContent = active ? 'Alinear' : 'Apuntar'
  node('align').title = active ? 'Alinear la torreta y recoger el brazo (G)' : 'Colocar la grúa y apuntar (G)'
  node('heightLabel').textContent = active ? 'CAZO' : 'BOLA'
  node('boomLabel').textContent = active ? 'Pluma' : 'Cable'
  node('hydraulics').setAttribute('aria-label', active ? 'Mandos de excavadora' : 'Mandos de grúa')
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
