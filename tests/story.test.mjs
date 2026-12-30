import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Career, euros } from '../src/story/career.ts'
import { CAST, GOODS, MISSIONS, PLACES } from '../src/story/script.ts'
import { Police } from '../src/traffic/police.ts'
import { Signals } from '../src/traffic/signals.ts'
import { Traffic } from '../src/traffic/traffic.ts'
import { city, Rider, sight } from './support/story.mjs'
import { close, net, overlap, town } from './support/traffic.mjs'

await R.init()
const standing = (at, heat = 0) => ({ x: at[0], z: at[1], speed: 0, heat })
/** Career in a city where everything is where it should be, without driving. */
function play(career, until, visit = () => {}) {
  for (let i = 0; i < 4000 && career.done < until; i++) {
    const to = career.goal?.at ?? [0, 0]
    visit(career)
    career.step(standing(to), 0.1)
    career.news.length = 0
  }
}

test('every place of the story is on its street, reachable and clear of walls', () => {
  const ids = Object.keys(PLACES)
  for (const id of ids) {
    const at = city.at(id), { link, d } = net.nearest(...at)
    assert.ok(d < 9, id)
    assert.ok([...net.around(...at, 6)].some((l) => l.link.name === PLACES[id].street), `${id}: ${net.links[link].name}`)
    assert.ok(!town.push(...at, 1), id)
    assert.ok(Math.hypot(at[0] - PLACES[id].near[0], at[1] - PLACES[id].near[1]) < 90, id)
  }
  for (const m of MISSIONS) { let a = m.from; for (const s of m.stages) if (s.to) { assert.ok(city.way(city.at(a), city.at(s.to)) > 200, `${m.id}: ${s.to}`); a = s.to } }
})
test('the script holds together', () => {
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, MISSIONS.length)
  for (const m of MISSIONS) {
    for (const [who, text] of [...m.intro, ...m.outro, ...m.stages.flatMap((s) => s.say ?? [])]) assert.ok(CAST[who] && text.length < 170, text)
    for (const s of m.stages) assert.ok(s.to || s.lose, m.id)
  }
  for (const g of Object.values(GOODS)) assert.ok(g.after <= MISSIONS.length)
})
test('from twelve euros to owning the city, with a business paying meanwhile', () => {
  const c = new Career(city)
  assert.equal(c.title, 'Sin nada')
  play(c, MISSIONS.length)
  assert.equal(c.done, MISSIONS.length)
  assert.equal(c.next, undefined)
  assert.ok(c.owned.has('car') && c.money > 150000)
  assert.ok(c.buy('tower') && !c.buy('tower'))
  assert.equal(c.title, 'Dueño de la ciudad')
  const before = c.money
  for (let i = 0; i < 600; i++) c.step(standing([0, 0]), 0.1)
  assert.ok(Math.abs(c.money - before - GOODS.tower.income) < 2)
})
test('late, broken or caught: the mission fails and can be tried again', () => {
  const c = new Career(city, { version: 1, money: 1000, done: 2, owned: [], trips: 0 })
  const start = city.at('amparo')
  c.step(standing(start), 0.1); c.step(standing(start), 0.1)
  assert.ok(c.task && c.task.left > 60)
  c.knock(1); assert.equal(c.task.cargo, 1)
  c.knock(6); assert.ok(c.task.cargo < 0.8)
  for (let i = 0; i < 6; i++) c.knock(9)
  assert.equal(c.task, undefined)
  assert.deepEqual(c.retry(), start)
  c.step(standing(start), 0.1)
  assert.equal(c.task.cargo, 1)
  c.step(standing(start), 9999)
  assert.equal(c.task, undefined)
  assert.ok(c.news.some((n) => n.kind === 'fail' && /tiempo/.test(n.why)))
  c.retry()
  assert.equal(c.busted(), 120)
  assert.ok(!c.task && c.money === 880 && c.done === 2)
})
test('nothing is handed over with the police behind', () => {
  const c = new Career(city, { version: 1, money: 0, done: 4, owned: [], trips: 0 })
  for (let i = 0; i < 9 && !c.news.some((n) => n.kind === 'heat'); i++) c.step(standing(c.goal?.at ?? [0, 0]), 0.1)
  const level = c.news.find((n) => n.kind === 'heat')
  assert.equal(level?.level, 1)
  for (let i = 0; i < 20; i++) c.step(standing(city.at('campanar'), 1), 0.1)
  assert.equal(c.done, 4)
  for (let i = 0; i < 20; i++) c.step(standing(city.at('campanar'), 0), 0.1)
  assert.equal(c.done, 5)
})
test('trying again starts from the last place reached, with the same trouble', () => {
  const c = new Career(city, { version: 1, money: 0, done: 4, owned: [], trips: 0 })
  for (let i = 0; i < 9 && c.task?.stage !== 1; i++) c.step(standing(c.goal?.at ?? [0, 0], 0), 0.1)
  c.busted()
  c.news.length = 0
  assert.deepEqual(c.retry(), city.at('quart'))
  assert.ok(c.task.stage === 1 && c.news.some((n) => n.kind === 'heat' && n.level === 1))
})
test('loose errands pay, and the saved game comes back; a broken one starts afresh', () => {
  const c = new Career(city, { version: 1, money: 500, done: 4, owned: ['bag'], trips: 1 }), here = standing(city.at('colon'))
  assert.ok(c.errand(here) && !c.errand(here))
  c.step(here, 0.1)
  c.step(standing(c.goal.at), 0.1)
  assert.ok(c.trips === 2 && c.money > 510 && c.done === 4)
  const copy = new Career(city, JSON.parse(JSON.stringify(c.save())))
  assert.deepEqual(copy.save(), c.save())
  for (const bad of [null, 'x', {}, { version: 1, money: -5, done: 1, owned: [], trips: 0 }, { version: 1, money: 5, done: NaN, owned: [], trips: 0 }, { version: 2 }]) assert.equal(new Career(city, bad).money, 12)
  assert.ok(!new Career(city, { version: 1, money: 1, done: 1, owned: ['zzz'], trips: 0 }).owned.size)
  assert.equal(euros(1234567.8), '1.234.567 €')
})

/** Somebody standing still on a street, and a patrol force around. */
function chase(level, seed = 3) {
  const traffic = new Traffic(net, 14, (x, z, r) => town.push(x, z, r), seed), police = new Police(traffic, net, sight, seed), [x, z] = city.at('colon')
  traffic.signals = new Signals(net)
  traffic.fill(x, z)
  police.raise(level)
  const body = { x, z, vx: 0, vz: 0, radius: 0.4, heavy: false, mass: 0.1, circles: [[x, z]] }
  return { traffic, police, x, z, step: (hidden = false) => { police.step({ x, z, speed: 0, heading: 0, hidden }, () => false); traffic.step(hidden ? undefined : body, { x, z }) } }
}
for (const level of [1, 3])
  test(`a search of level ${level} finds whoever stands still and arrests him`, () => {
    const c = chase(level)
    let most = 0, caught = -1, hard = 0
    for (let i = 0; i < 60 * 90 && caught < 0; i++) {
      c.step()
      most = Math.max(most, c.police.units.size)
      hard += c.traffic.events.splice(0).filter((e) => e.kind === 'crash' && Math.hypot(e.x - c.x, e.z - c.z) < 3).length
      for (const p of c.police.units.keys()) assert.ok([p.x, p.z, p.heading, p.v].every(Number.isFinite) && !town.push(p.x, p.z, 0.4), 'never inside a wall')
      if (c.police.events.splice(0).some((e) => e.kind === 'busted')) caught = i / 60
    }
    assert.ok(caught > 2 && caught < 80, String(caught))
    assert.equal(hard, 0, 'they stop before running him over')
    assert.ok(most <= [0, 1, 2, 4][level])
    assert.equal(c.police.level, 0)
  })
test('out of sight the search goes cold, and patrols go back to the traffic', () => {
  const c = chase(2)
  let lost = -1
  for (let i = 0; i < 60 * 120; i++) {
    c.step(true)
    if (c.police.events.splice(0).some((e) => e.kind === 'lost')) { lost = i / 60; break }
  }
  assert.ok(lost > 20 && lost < 60, String(lost))
  for (let i = 0; i < 60 * 10; i++) c.step(true)
  assert.ok(c.traffic.cars.every((p) => !p.steer) && !c.police.units.size)
})
test('only what a patrol sees is an offence', () => {
  for (const near of [true, false]) {
    const traffic = new Traffic(net, 1, undefined, 5), police = new Police(traffic, net, () => true), [x, z] = city.at('colon')
    const c = traffic.dispatch('police', { x, z }, () => false)
    Object.assign(c, near ? { x: x + 20, z } : { x: x + 400, z })
    police.step({ x, z, speed: 5, heading: 0, hidden: false }, () => false, 6)
    assert.equal(police.level, near ? 1 : 0)
  }
})
test('a scooter bounces off a car without wrecking it', () => {
  const traffic = new Traffic(net, 1, undefined, 2), [x, z] = city.at('colon')
  while (!traffic.cars.length) traffic.fill(x, z)
  const c = traffic.cars[0]
  c.v = 0
  traffic.step()
  const fx = -Math.cos(c.heading), fz = Math.sin(c.heading), px = c.x - fx * (c.length / 2 + 0.3), pz = c.z - fz * (c.length / 2 + 0.3)
  const push = traffic.step({ x: px, z: pz, vx: fx * 9, vz: fz * 9, radius: 0.4, heavy: false, mass: 0.1, circles: [[px, pz]] })
  assert.ok(!c.wreck && push.loss > 7)
})

/** The first missions, really driven with the keys through traffic and lights. */
test('the first two missions can be completed on the scooter, in time and within the law', () => {
  const r = new Rider('scooter', 7)
  try {
    r.put(city.at('estacio'))
    let least = 1
    while (r.career.done < 2 && r.time < 520) {
      r.step(r.keys(r.career.goal?.at ?? city.at('amparo')))
      const t = r.career.task
      if (t?.left !== undefined) least = Math.min(least, t.left / t.whole)
      assert.ok(!r.log.some((l) => l[1] === 'fail'), r.log.join(' | '))
    }
    assert.equal(r.career.done, 2)
    assert.equal(r.career.money, 92)
    assert.ok(least > 0.1, String(least))
  } finally { close(r.world) }
})
test('patrols never drive through other cars while they follow a scooter that flees', () => {
  const r = new Rider('scooter', 21)
  try {
    r.put(city.at('colon'))
    r.police.raise(3)
    let touching = 0, met = 0, n = 0
    for (let i = 0; i < 60 * 70; i++) {
      r.step(r.keys(city.at(['serrans', 'taller', 'regne'][Math.floor(i / 1500)]), 99, false))
      if (r.police.level === 0) r.police.raise(3)
      if (i % 10) continue
      for (const p of r.police.units.keys()) {
        n++
        if (Math.hypot(p.x - r.at.x, p.z - r.at.z) < 40) met++
        for (const o of r.traffic.cars) if (o !== p && !o.wreck && !p.wreck && overlap(p, o)) touching++
      }
    }
    assert.ok(met > 20, String(met))
    assert.ok(touching < n * 0.03, `${touching} of ${n}`)
  } finally { close(r.world) }
})
