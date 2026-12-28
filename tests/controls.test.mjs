import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Controls } from '../src/ui/controls.ts'

const markup = readFileSync(new URL('../index.html', import.meta.url), 'utf8')

function mount() {
  const nodes = new Map()
  const queue = []
  const ctx = new Proxy(
    { measureText: (s) => ({ width: s.length * 7 }) },
    { get: (target, k) => target[k] ?? (() => {}) },
  )
  for (const [tag, id] of markup.matchAll(/<[^>]*\sid="([^"]+)"[^>]*>/g)) {
    const attrs = new Map()
    nodes.set(id, {
      hidden: /\bhidden\b/.test(tag),
      style: {},
      classList: { toggle() {}, add() {} },
      getContext: () => ctx,
      setAttribute: (a, k) => attrs.set(a, k),
      getAttribute: (a) => attrs.get(a),
      toggleAttribute: (a, k) => attrs.set(a, k),
      focus() {},
      blur() {},
      setPointerCapture() {},
    })
  }
  globalThis.innerWidth = 1024
  globalThis.innerHeight = 640
  globalThis.devicePixelRatio = 1
  globalThis.HTMLButtonElement = class {}
  globalThis.document = {
    querySelectorAll: () => [],
    getElementById: (id) => nodes.get(id),
    addEventListener() {},
    createElement: () => ({ getContext: () => ctx }),
  }
  globalThis.window = new EventTarget()
  globalThis.requestAnimationFrame = (cb) => queue.push(cb)
  const flush = () => {
    while (queue.length) queue.shift()()
  }
  const key = (code, k, repeat = false) => {
    window.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, key: k, repeat }))
    flush()
  }
  const click = (id) => {
    nodes.get(id).onclick({ detail: 1 })
    flush()
  }
  return { el: (id) => nodes.get(id), key, click, flush }
}

test('keyboard inputs are cleared when switching tools, and nothing moves behind the map', () => {
  const { el, key, click } = mount()
  let toggles = 0,
    aimed = 0,
    cameras = 0
  const pad = new Controls(
    el('view'),
    {},
    {
      swing() {},
      reset() {},
      unlock() {},
      audio: () => true,
      map() {},
      silence() {},
      vehicle: () => toggles++,
      guide: () => aimed++,
      camera: () => cameras++,
    },
  )
  key('KeyW', 'w')
  key('KeyA', 'a')
  assert.deepEqual(pad.drive(), { boost: false, throttle: 1, steer: 1, turn: 0, lift: 0, pull: false })
  key('KeyQ', 'q')
  key('KeyI', 'i')
  assert.deepEqual(pad.drive(), { boost: false, throttle: 1, steer: 1, turn: 1, lift: 1, pull: false })
  pad.clear()
  key('KeyW', 'w')
  key('KeyA', 'a')
  key('KeyL', 'l')
  assert.deepEqual(pad.digDrive(), { boost: false, throttle: 1, steer: 1, slew: 0, boom: 0, elbow: -1, wrist: 0 })
  key('KeyV', 'v')
  assert.equal(toggles, 1)
  assert.ok(Object.values(pad.digDrive()).every((n) => !n))
  key('ShiftLeft', 'Shift')
  assert.ok(pad.drive().boost && pad.digDrive().boost && pad.pilot().boost)
  click('camera')
  key('KeyC', 'c')
  click('align')
  key('KeyG', 'g')
  assert.equal(cameras, 2)
  assert.equal(aimed, 2)
  key('KeyM', 'm')
  key('KeyV', 'v')
  key('KeyW', 'w')
  key('KeyC', 'c')
  assert.equal(cameras, 2)
  assert.equal(toggles, 1)
  assert.equal(pad.digDrive().throttle, 0)
})

test('N changes destination once, B travels there, and R rebuilds only while playing', () => {
  const { el, key } = mount()
  let next = 0, resets = 0, trips = 0
  const controls = new Controls(el('view'), {}, {
    swing() {}, unlock() {}, guide() {}, map() {}, vehicle() {}, camera() {}, silence() {}, audio: () => true,
    travel: () => trips++, objective: () => next++, reset: () => resets++,
  })
  key('KeyW', 'w')
  key('KeyN', 'n')
  key('KeyN', 'n', true)
  assert.equal(next, 1)
  assert.equal(controls.digDrive().throttle, 0)
  key('KeyR', 'r')
  key('KeyB', 'b')
  assert.equal(resets, 1)
  assert.equal(trips, 1)
  key('Escape', 'Escape')
  key('KeyN', 'n')
  key('KeyR', 'r')
  assert.equal(next, 1)
  assert.equal(resets, 1)
})

test('M opens the map with the crane stopped, and leaving it gives the controls back', () => {
  const { el, key } = mount()
  let opened = 0, hits = 0
  const controls = new Controls(el('view'), {}, {
    swing: () => hits++, unlock() {}, guide() {}, map: () => opened++, vehicle() {}, camera() {}, silence() {}, audio: () => true, reset() {},
  })
  key('KeyW', 'w')
  key('KeyM', 'm')
  assert.ok(opened === 1 && controls.exploring)
  key('Space', ' ')
  assert.equal(controls.drive().throttle, 0)
  assert.equal(hits, 0)
  controls.leaveMap()
  key('Space', ' ')
  assert.equal(hits, 1)
})
