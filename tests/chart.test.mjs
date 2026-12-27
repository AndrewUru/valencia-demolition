import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sectorFrom } from '../src/geo/sector.ts'
import { Controls } from '../src/ui/controls.ts'
import { sectorPlan } from '../src/ui/plan.ts'

const raw = readFileSync(new URL('../src/geo/vara.geojson', import.meta.url), 'utf8')
const sector = sectorFrom(raw)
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

test('map disables crane inputs, toggles projection and restores the same session using M, Escape or button', () => {
  const { el, key, click } = mount()
  let hits = 0,
    draws = 0
  const controls = new Controls(
    el('view'),
    {},
    {
      swing: () => hits++,
      map: () => open(),
      guide() {},
      silence() {},
      vehicle() {},
      camera() {},
      reset() {},
      unlock() {},
      audio: () => true,
    },
  )
  const open = sectorPlan(sector, raw, {
    aerial: () => draws++,
    progress: () => 43,
    close: () => controls.leaveMap(),
  })
  for (let i = 0; i < 12; i++) {
    key('KeyM', 'm')
    assert.ok(controls.exploring && !el('sector').hidden)
    assert.equal(el('pinText').textContent, 'Obra · 43 %')
    key('KeyM', 'm', true)
    key('Space', ' ')
    key('KeyA', 'a')
    assert.equal(controls.drive().turn, 0)
    assert.equal(hits, 0)
    click('planMode')
    assert.equal(el('planMode').getAttribute('aria-pressed'), 'true')
    click('zoomIn')
    click('labels')
    click('pin')
    click('recenter')
    click('aerialMode')
    assert.equal(el('aerialMode').getAttribute('aria-pressed'), 'true')
    if (i % 3 === 0) key('Escape', 'Escape')
    else if (i % 3 === 1) key('KeyM', 'm')
    else click('back')
    assert.ok(!controls.exploring && !controls.paused && el('sector').hidden)
    assert.equal(el('chart').width, 1)
  }
  assert.equal(draws, 24)
  key('Space', ' ')
  assert.equal(hits, 1)
})

test('without WebGL only the interactive 2D plan and data export are offered', () => {
  const { el, click, flush } = mount()
  sectorPlan(sector, raw)
  flush()
  assert.ok(el('loading').hidden && el('back').hidden && el('views').hidden)
  assert.ok(!el('sector').hidden && !el('noGL').hidden)
  click('zoomIn')
  assert.equal(el('zoomOut').getAttribute('disabled'), false)
  click('recenter')
  assert.equal(el('zoomOut').getAttribute('disabled'), true)
})

test('keyboard inputs are cleared when switching tools, disabling motion in the sector view', () => {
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
  assert.deepEqual(pad.drive(), { throttle: 1, steer: 1, turn: 0, lift: 0, pull: false })
  key('KeyQ', 'q')
  key('KeyI', 'i')
  assert.deepEqual(pad.drive(), { throttle: 1, steer: 1, turn: 1, lift: 1, pull: false })
  pad.clear()
  key('KeyW', 'w')
  key('KeyA', 'a')
  key('KeyL', 'l')
  assert.deepEqual(pad.digDrive(), { throttle: 1, steer: 1, slew: 0, boom: 0, elbow: -1, wrist: 0 })
  key('KeyV', 'v')
  assert.equal(toggles, 1)
  assert.ok(Object.values(pad.digDrive()).every((n) => n === 0))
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

test('N changes objective once, clears movement, and R rebuilds only while playing', () => {
  const { el, key } = mount()
  let next = 0, resets = 0
  const controls = new Controls(el('view'), {}, {
    swing() {}, unlock() {}, guide() {}, map() {}, vehicle() {}, camera() {}, silence() {}, audio: () => true,
    mapAvailable: false, objective: () => next++, reset: () => resets++,
  })
  key('KeyW', 'w')
  key('KeyN', 'n')
  key('KeyN', 'n', true)
  assert.equal(next, 1)
  assert.equal(controls.digDrive().throttle, 0)
  key('KeyR', 'r')
  assert.equal(resets, 1)
  key('Escape', 'Escape')
  key('KeyN', 'n')
  key('KeyR', 'r')
  assert.equal(next, 1)
  assert.equal(resets, 1)
})
