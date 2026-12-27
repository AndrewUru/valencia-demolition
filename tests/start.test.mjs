import test from 'node:test'
import assert from 'node:assert/strict'
import { enterScenario, scenarioFrom } from '../src/ui/start.ts'
import { PLACEMENTS } from '../src/mission/complex.ts'

test('default and unknown URLs show the selector; explicit URLs open the requested playable site', () => {
  assert.equal(scenarioFrom(''), undefined)
  assert.equal(scenarioFrom('?mission=unknown'), undefined)
  assert.equal(scenarioFrom('?mission=umbracle'), undefined)
  assert.deepEqual(scenarioFrom('?mission=vara'), { arts: false, index: 0 })
  assert.deepEqual(scenarioFrom('?mission=arts'), { arts: true, index: 0 })
  for (const [index, p] of PLACEMENTS.entries())
    assert.deepEqual(scenarioFrom('?mission=' + p.id), { arts: true, index })
})

test('entry hides the game until a scenario is chosen and preserves direct Museu entry', () => {
  const nodes = Object.fromEntries(['scenarios', 'loading', 'view'].map((id) => [id, { hidden: true }]))
  globalThis.document = { title: '', getElementById: (id) => nodes[id] }
  assert.equal(enterScenario(''), undefined)
  assert.equal(nodes.scenarios.hidden, false)
  assert.ok(nodes.loading.hidden && nodes.view.hidden)
  assert.match(document.title, /Elige escenario/)
  const choice = enterScenario('?mission=museu')
  assert.equal(PLACEMENTS[choice.index].id, 'museu')
  assert.equal(nodes.scenarios.hidden, true)
  assert.ok(!nodes.loading.hidden && !nodes.view.hidden)
})
