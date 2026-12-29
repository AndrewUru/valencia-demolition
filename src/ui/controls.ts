import type { Operator } from '../view/operator.ts'
import type { DigDrive } from '../physics/excavator.ts'
import type { Drive } from '../physics/crane.ts'
import type { Pilot } from '../physics/arsenal.ts'
import { icon, renderIcons } from './icons.ts'

export const el = (id: string) => document.getElementById(id)!
export class Controls {
  private keys = new Set<string>()
  private pads = new Map<number, HTMLElement>()
  private pointers = new Map<number, { x: number; y: number }>()
  private drag = 0
  private pulling = false
  private toastTime = 0
  private menu = el('menu') as HTMLDialogElement
  exploring = false
  /** On board a train only the commands of the trip answer. */
  riding = false
  paused = false
  slow = false
  hit = false
  /** Pointer over the scene, in CSS pixels, and whether it has moved since it was last read. */
  pointer = { x: innerWidth / 2, y: innerHeight * 0.42, moved: false }
  constructor(
    view: HTMLCanvasElement,
    orbit: Operator,
    actions: {
      swing: () => void
      reset: () => void
      unlock: () => void
      audio: () => boolean
      guide: () => void
      map: () => void
      vehicle: () => void
      /** Number keys choose a machine directly. */
      pick?: (index: number) => void
      special?: () => void
      objective?: () => void
      travel?: () => void
      roads?: () => void
      train?: () => void
      camera: () => void
      silence: () => void
    },
  ) {
    renderIcons()
    const bind = (id: string, fn: () => void) => {
      el(id).onclick = (e) => {
        fn()
        if (e.detail) el(id).blur()
      }
    }
    const pause = () => {
      this.paused = !this.paused
      if (this.paused) actions.silence()
      this.clear()
      if (typeof this.menu.showModal === 'function') {
        if (this.paused) this.menu.showModal()
        else this.menu.close()
      } else {
        this.menu.toggleAttribute('open', this.paused)
        el('hud').inert = this.paused
      }
    }
    const slow = () => {
      this.slow = !this.slow
      el('slow').setAttribute('aria-pressed', String(this.slow))
      this.notify(this.slow ? 'Cámara lenta · ×0,26' : 'Velocidad normal', 1200)
    }
    const showMap = () => {
      if (this.paused || this.exploring) return
      this.clear()
      this.exploring = true
      actions.silence()
      el('hud').inert = true
      el('hud').style.visibility = 'hidden'
      el('stats').style.visibility = 'hidden'
      actions.map()
    }
    const swap = () => {
      this.clear()
      actions.unlock()
      actions.vehicle()
    }
    bind('vehicle', swap)
    bind('objective', () => actions.objective?.())
    bind('travel', () => actions.travel?.())
    bind('camera', actions.camera)
    bind('align', () => {
      actions.unlock()
      actions.guide()
    })
    bind('map', showMap)
    bind('pause', pause)
    bind('resume', pause)
    bind('help', pause)
    bind('slow', slow)
    bind('reset', actions.reset)
    bind('hit', actions.swing)
    bind('guide', actions.guide)
    bind('audio', () => {
      const on = actions.audio()
      el('audio').innerHTML = icon(on ? 'volume' : 'mute')
      el('audio').setAttribute('aria-pressed', String(on))
    })
    el('full').hidden = !document.fullscreenEnabled
    bind('full', () => {
      void (
        document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
      ).catch(() => this.notify('Pantalla completa no disponible'))
    })
    document.addEventListener(
      'fullscreenchange',
      () => (el('full').innerHTML = icon(document.fullscreenElement ? 'shrink' : 'full')),
    )
    this.menu.oncancel = (e) => {
      e.preventDefault()
      pause()
    }
    window.addEventListener('keydown', (e) => {
      if (this.exploring || e.altKey || e.ctrlKey || e.metaKey) return
      if (e.defaultPrevented || (e.code === 'Space' && e.target instanceof HTMLButtonElement)) return
      if (['Space', 'F3', 'F4', 'F5', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code))
        e.preventDefault()
      if (e.repeat) return
      if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault()
        pause()
        return
      }
      if (this.paused) return
      actions.unlock()
      this.keys.add(e.code)
      const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code)
      if (this.riding && !['KeyX', 'KeyC', 'KeyH', 'F3'].includes(e.code)) return
      if (digit) actions.pick?.((Number(digit[1]) + 9) % 10)
      switch (e.code) {
        case 'Space':
          actions.swing()
          break
        case 'KeyF':
          actions.special?.()
          break
        case 'KeyH':
          el('hud').hidden = !el('hud').hidden
          el('stats').hidden = true
          break
        case 'KeyM':
          e.preventDefault()
          showMap()
          break
        case 'KeyT':
          slow()
          break
        case 'KeyV':
          swap()
          break
        case 'KeyN':
          this.clear()
          actions.objective?.()
          break
        case 'KeyB':
          actions.travel?.()
          break
        case 'KeyX':
          actions.train?.()
          break
        case 'KeyC':
          actions.camera()
          break
        case 'KeyG':
          actions.guide()
          break
        case 'KeyR':
          actions.reset()
          break
        case 'F5':
          if (confirm('¿Reconstruir este monumento?')) actions.reset()
          break
        case 'F4':
          actions.roads?.()
          break
        case 'F3':
          el('stats').hidden = !el('stats').hidden
          break
      }
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener('blur', () => this.clear())
    for (const node of document.querySelectorAll<HTMLElement>('[data-key]')) {
      node.oncontextmenu = (e) => e.preventDefault()
      node.onkeydown = (e) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault()
          if (!e.repeat && !this.exploring && !this.paused) {
            actions.unlock()
            this.keys.add(node.dataset.key!)
          }
        }
      }
      node.onkeyup = node.onblur = () => {
        this.keys.delete(node.dataset.key!)
      }

      node.onpointerdown = (e) => {
        node.setPointerCapture(e.pointerId)
        e.preventDefault()
        this.pads.set(e.pointerId, node)
        node.classList.add('pressed')
        actions.unlock()
      }
      node.onlostpointercapture = (e) => {
        this.pads.delete(e.pointerId)
        if (!Array.from(this.pads.values()).includes(node)) node.classList.remove('pressed')
      }
    }
    view.oncontextmenu = (e) => e.preventDefault()
    view.onpointerdown = (e) => {
      if (this.paused) return
      actions.unlock()
      view.setPointerCapture(e.pointerId)
      this.point(e)
      if (e.button === 2) {
        this.pulling = true
        actions.special?.()
        return
      }
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      this.drag = this.pointers.size > 1 ? 10 : 0
    }
    view.onpointermove = (e) => {
      this.point(e)
      const prev = this.pointers.get(e.pointerId)
      if (!prev || this.paused) return
      const x = e.clientX,
        y = e.clientY
      this.drag += Math.hypot(x - prev.x, y - prev.y)
      if (this.pointers.size > 1) {
        const other = Array.from(this.pointers.values()).find((v) => v !== prev)!
        orbit.dolly(
          3 * (Math.hypot(prev.x - other.x, prev.y - other.y) - Math.hypot(x - other.x, y - other.y)),
        )
      } else if (this.drag > 4) orbit.rotate(x - prev.x, y - prev.y)
      this.pointers.set(e.pointerId, { x, y })
    }
    view.onpointerup = (e) => {
      if (e.button === 2) this.pulling = false
      if (this.pointers.delete(e.pointerId) && this.drag < 5 && !this.paused) actions.swing()
    }
    view.onpointercancel = () => this.clear()
    view.onwheel = (e) => {
      e.preventDefault()
      if (!this.paused) orbit.dolly(Math.sign(e.deltaY) * 91)
    }
  }
  /** Close the pause menu. */
  resume() {
    if (this.paused) el('resume').click()
  }
  leaveMap() {
    this.clear()
    this.exploring = false
    el('hud').inert = false
    el('hud').style.visibility = ''
    el('stats').style.visibility = ''
  }
  clear() {
    for (const node of this.pads.values()) node.classList.remove('pressed')
    this.pads.clear()
    this.keys.clear()
    this.pointers.clear()
    this.pulling = false
    this.hit = false
  }
  private held(...codes: string[]) {
    for (const code of codes) {
      if (this.keys.has(code)) return 1
      for (const node of this.pads.values()) if (node.dataset.key === code) return 1
    }
    return 0
  }
  private point(e: PointerEvent) {
    if (Math.hypot(e.clientX - this.pointer.x, e.clientY - this.pointer.y) < 2) return
    this.pointer = { x: e.clientX, y: e.clientY, moved: true }
  }
  private get boost() { return !!this.held('ShiftLeft', 'ShiftRight') }
  pilot(): Pilot {
    const { throttle, steer, slew, boom, boost } = this.digDrive()
    return { boost, throttle, steer, strafe: slew, lift: boom, fire: !!this.held('Space'), special: this.pulling || !!this.held('KeyF') }
  }
  digDrive(): DigDrive {
    return {
      boost: this.boost,
      throttle: this.held('KeyW', 'ArrowUp') - this.held('KeyS', 'ArrowDown'),
      steer: this.held('KeyA', 'ArrowLeft') - this.held('KeyD', 'ArrowRight'),
      slew: this.held('KeyQ') - this.held('KeyE'),
      boom: this.held('KeyI') - this.held('KeyK'),
      elbow: this.held('KeyJ') - this.held('KeyL'),
      wrist: this.held('KeyO') - this.held('KeyU'),
    }
  }
  drive(): Drive {
    const k = (...codes: string[]) => this.held(...codes)
    this.hit = this.keys.has('Space')
    return {
      boost: this.boost,
      throttle: k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'),
      steer: k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight'),
      turn: k('KeyQ') - k('KeyE'),
      lift: k('KeyI') - k('KeyK'),
      pull: this.pulling,
    }
  }
  notify(text: string, ms = 2300) {
    clearTimeout(this.toastTime)
    el('message').textContent = text
    this.toastTime = window.setTimeout(() => (el('message').textContent = ''), ms)
  }
}
