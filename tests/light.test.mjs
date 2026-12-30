import test from 'node:test'
import assert from 'node:assert/strict'
import { airAt, HOURS, setGlow, shine, sunAt } from '../src/view/air.ts'
import { LEVELS, Pace } from '../src/view/quality.ts'
import { MeshBasicMaterial } from 'three'

test('the sun rises in the east, is highest at noon in the south and sets in the west', () => {
  const [e0] = sunAt(8), [, up, south] = sunAt(13.2), [e1] = sunAt(18)
  assert.ok(e0 > 0.5 && e1 < -0.5 && south > 0.3 && up > 0.75)
  for (let h = 0; h < 24; h += 0.25) { const d = sunAt(h); assert.ok(Math.abs(Math.hypot(...d) - 1) < 1e-9 && d[1] <= up + 1e-9) }
})
test('light changes little by little through the whole day', () => {
  let before = airAt(0)
  for (let h = 0.02; h <= 24.001; h += 0.02) {
    const now = airAt(h % 24)
    for (const k of ['power', 'soft', 'lamps']) assert.ok(Math.abs(now[k] - before[k]) < 0.12, `${k} at ${h.toFixed(2)}`)
    for (const k of ['zenith', 'horizon', 'fog']) assert.ok(Math.abs(now[k].r - before[k].r) < 0.05, `${k} at ${h.toFixed(2)}`)
    // Whatever casts shadows is above the ground, and changes place only when it gives no light.
    assert.ok(now.light[1] > 0.1)
    if (now.moon !== before.moon) assert.ok(Math.max(now.power, before.power) < 0.12)
    before = now
  }
})
test('lamps are on at night, starting at sunset and off by day', () => {
  assert.equal(airAt(HOURS.afternoon).lamps, 0)
  assert.equal(airAt(HOURS.morning).lamps, 0)
  assert.equal(airAt(HOURS.night).lamps, 1)
  const dusk = airAt(HOURS.sunset)
  assert.ok(dusk.height > -4 && dusk.height < 5 && dusk.lamps > 0.3 && dusk.lamps < 1)
})
test('what shines goes back to its own colour without the finish', () => {
  const m = shine(new MeshBasicMaterial({ color: 0xff8800 })), r = m.color.r
  setGlow(2.6); assert.ok(Math.abs(m.color.r - r * 2.6) < 1e-6)
  setGlow(1); assert.equal(m.color.r, r)
})

const run = (pace, fps, seconds) => { let n = 0; for (let i = 0; i < fps * seconds; i++) n += Number(pace.frame(1 / fps)); return n }
test('the quality goes down on slow computers, never below the last one, and does not swing', () => {
  const p = new Pace()
  assert.equal(run(p, 20, 60), 2)
  assert.ok(p.level === 0 && p.scale === 0.7)
  assert.equal(run(p, 60, 120), 0)
})
test('it goes up with plenty to spare, stays put in between, and ignores pauses', () => {
  const quick = new Pace()
  assert.equal(run(quick, 60, 60), 1)
  assert.equal(quick.level, 2)
  const fair = new Pace()
  assert.equal(run(fair, 45, 120), 0)
  for (let i = 0; i < 50; i++) assert.ok(!fair.frame(2))
  assert.equal(fair.level, 1)
  assert.ok(LEVELS[0].ratio < LEVELS[2].ratio)
  const phone = new Pace(0)
  assert.equal(run(phone, 60, 20), 1)
  assert.equal(phone.level, 1)
})
