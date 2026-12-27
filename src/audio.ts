import type { Burst } from './physics/simulation.ts'
import type { Weapon } from './physics/arsenal.ts'

export class AudioFX {
  enabled = true
  private ctx?: AudioContext
  private noise?: AudioBuffer
  private last = 0
  private engine?: { low: OscillatorNode; buzz: OscillatorNode; master: GainNode; valves: GainNode }
  private rpm = -1
  private pressure = -1
  unlock() {
    if (!this.enabled || typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
  }
  toggle() {
    this.enabled = !this.enabled
    if (this.enabled) this.unlock()
    else {
      this.motor(-1, 0)
      void this.ctx?.suspend()
    }
  }
  // Reuse a single motor and filtered hydraulic loop for the lifetime of the scene.
  motor(load: number, pressure: number) {
    const c = this.ctx
    if (!c || (!this.engine && load < 0)) return
    if (!this.enabled) load = -1
    if (load < 0) pressure = 0
    if (!this.engine) {
      const master = c.createGain(),
        low = c.createOscillator(),
        buzz = c.createOscillator()
      master.gain.value = 0
      low.type = 'triangle'
      buzz.type = 'sine'
      low.connect(master)
      buzz.connect(master)
      master.connect(c.destination)
      low.start()
      buzz.start()
      const hiss = c.createBufferSource(),
        filter = c.createBiquadFilter(),
        valves = c.createGain()
      hiss.buffer = this.noise!
      hiss.loop = true
      filter.type = 'bandpass'
      filter.frequency.value = 870
      filter.Q.value = 1.65
      valves.gain.value = 0
      hiss.connect(filter).connect(valves).connect(c.destination)
      hiss.start()
      this.engine = { master, low, buzz, valves }
    }
    const { master, low, buzz, valves } = this.engine
    const rpm = Math.round(load * 30)
    const t = c.currentTime
    if (rpm !== this.rpm) {
      this.rpm = rpm
      low.frequency.setTargetAtTime(37 + Math.max(0, rpm) * 1.44, t, 0.12)
      buzz.frequency.setTargetAtTime(74.8 + Math.max(0, rpm) * 2.87, t, 0.095)
      master.gain.setTargetAtTime(load < 0 ? 0 : 0.028 + load * 0.031, t, 0.06)
    }
    if (this.pressure !== pressure) {
      this.pressure = pressure
      valves.gain.setTargetAtTime(0.071 * pressure, t, 0.055)
    }
  }
  private play(hz: number, duration: number, level: number, noise = false) {
    const c = this.ctx
    if (!c || !this.enabled) return
    const t = c.currentTime
    const gain = c.createGain()
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(level, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration)
    gain.connect(c.destination)
    if (noise) {
      const src = c.createBufferSource(),
        filter = c.createBiquadFilter()
      src.buffer = this.noise!
      filter.type = 'bandpass'
      filter.frequency.value = hz
      filter.Q.value = 0.85
      src.connect(filter).connect(gain)
      src.start(t)
      src.stop(t + duration)
    } else {
      const src = c.createOscillator()
      src.frequency.setValueAtTime(hz, t)
      src.frequency.exponentialRampToValueAtTime(hz * 0.36, t + duration)
      src.connect(gain)
      src.start(t)
      src.stop(t + duration)
    }
  }
  swing() {
    this.play(326, 0.55, 0.09)
    this.play(1200, 0.32, 0.073, true)
  }
  private lastShot = 0
  fire({ kind, energy }: Weapon) {
    const t = this.ctx?.currentTime ?? 0, quick = kind === 'round' || kind === 'beam'
    if (quick && t - this.lastShot < 0.075) return
    this.lastShot = t
    if (kind === 'shell') { this.play(92, 0.7, 0.42); this.play(300, 0.5, 0.5, true) }
    else if (kind === 'round') this.play(620, 0.09, 0.2, true)
    else if (kind === 'rocket') this.play(900, 0.6, 0.2, true)
    else if (kind === 'bolt') { this.play(energy > 3 ? 520 : 1500, energy > 3 ? 0.7 : 0.2, 0.12); this.play(energy > 3 ? 260 : 2100, 0.16, 0.05) }
    else if (kind === 'bomb') this.play(1100, 0.8, 0.05)
    else if (kind === 'beam') this.play(230, 0.2, 0.06)
    else { this.play(180, 1.2, 0.35); this.play(1400, 0.9, 0.07) }
  }
  impact(e: Burst) {
    const t = this.ctx?.currentTime ?? 0
    if (!this.enabled || !this.ctx || (!e.hit && t - this.last < 0.045)) return
    this.last = t
    if (e.hit) {
      this.play(106, 0.82, 0.39)
      this.play(420, 0.84, 0.64, true)
    }
    if (e.material === 'glass') {
      this.play(3700 + Math.random() * 1700, 0.48, 0.29, true)
      this.play(2550 + Math.random() * 650, 0.24, 0.055)
    } else {
      const pitch = e.material === 'brick' ? 760 : 202
      this.play(pitch + Math.random() * 235, 0.45, 0.18, true)
      this.play(74 + Math.random() * 46, 0.32, 0.09)
    }
  }
}
