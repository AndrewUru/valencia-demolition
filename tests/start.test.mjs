import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { enter, placeFrom } from '../src/ui/start.ts'
import { PLACEMENTS } from '../src/mission/landmarks.ts'

test('default, unknown and retired URLs show the start screen; explicit ones choose where to start', () => {
  for (const search of ['', '?mission=unknown', '?mission=vara', '?mission=umbracle']) assert.equal(placeFrom(search), undefined)
  assert.equal(placeFrom('?mission=arts'), 0)
  for (const [index, p] of PLACEMENTS.entries()) assert.equal(placeFrom('?mission=' + p.id), index)
})

test('the start screen offers every landmark and hides the game until one is chosen', () => {
  const nodes = Object.fromEntries(['scenarios', 'loading', 'view', 'places', 'driveIcon', 'storyIcon', 'storyNote', 'storyAgain'].map((id) => [id, { hidden: true, innerHTML: '' }]))
  globalThis.document = { getElementById: (id) => nodes[id] }
  assert.equal(enter(''), undefined)
  assert.equal(nodes.scenarios.hidden, false)
  assert.ok(nodes.loading.hidden && nodes.view.hidden)
  for (const p of PLACEMENTS) assert.ok(nodes.places.innerHTML.includes(`?mission=${p.id}"`) && nodes.places.innerHTML.includes(p.name))
  assert.equal(PLACEMENTS[enter('?mission=museu')].id, 'museu')
  assert.equal(nodes.scenarios.hidden, true)
  assert.ok(!nodes.loading.hidden && !nodes.view.hidden)
  assert.ok(nodes.storyAgain.hidden, 'no saved game, nothing to start again')
  assert.equal(PLACEMENTS[enter('?story=1')].id, 'nord')
})

test('nothing of the first scenario is left in the page', () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
  assert.doesNotMatch(page, /Vara de Quart|mission=vara/i)
  assert.match(page, /OpenStreetMap contributors/)
  assert.match(page, /mission=serrans&amp;vehicle=car/)
})
