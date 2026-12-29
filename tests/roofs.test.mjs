import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import * as T from 'three'
import { RoofCatalog, roofCatalog, roofKey } from '../src/geo/roofs.ts'
import { cityFrom } from '../src/geo/city.ts'
import { CityView } from '../src/view/city.ts'
import { city } from './support/city.mjs'

const text = readFileSync(new URL('../src/geo/roofs.json', import.meta.url), 'utf8'), source = JSON.parse(text)

test('PNOA measurements are attributed and match the actual city geometry', () => {
  assert.match(source.source, /Obra derivada de PNOA.*CC-BY 4\.0 scne\.es/)
  assert.equal(source.service, 'https://www.ign.es/wms-inspire/pnoa-ma')
  assert.equal(source.layer, 'OI.OrthoimageCoverage')
  assert.ok(source.dates.length > 0)
  assert.equal(source.citySha256, createHash('sha256').update(readFileSync(new URL('../src/geo/city.json', import.meta.url))).digest('hex'))
  // As mapped: the game corrects the height of the buildings with a front of their own.
  const mapped = cityFrom(readFileSync(new URL('../src/geo/city.json', import.meta.url), 'utf8')).blocks, keys = new Set(mapped.map(roofKey))
  assert.ok(source.records.length > mapped.length * .8)
  assert.equal(new Set(source.records.map((r) => r[0])).size, source.records.length)
  for (const [key, color, slot, confidence] of source.records) {
    assert.ok(keys.has(key), 'a measurement must match a complete footprint and height')
    assert.ok(Number.isInteger(color) && color >= 0 && color <= 0xffffff)
    assert.ok(Number.isInteger(slot) && slot >= 0 && slot < mapped.length)
    assert.ok(confidence >= 25 && confidence <= 100)
  }
})

test('roof identity survives reordered buildings and rejects changed footprints', () => {
  const block = city.blocks.find((b) => roofCatalog.get(b)), record = roofCatalog.get(block)
  assert.deepEqual(roofCatalog.get({ ...block, seed: block.seed + 50000 }), record)
  assert.equal(roofCatalog.get({ ...block, height: block.height + .5 }), undefined)
  const ring = block.ring.map((p) => [...p]); ring[0][0] += .2
  assert.equal(roofCatalog.get({ ...block, ring }), undefined)
})

test('atlas coordinates preserve orientation and stay inside their padded tile', () => {
  const catalog = new RoofCatalog(source), record = roofCatalog.get(city.blocks.find((b) => roofCatalog.get(b)))
  const a = catalog.uv(record, 10, 20, [10, 30, 20, 50]), b = catalog.uv(record, 30, 50, [10, 30, 20, 50])
  const { columns, cell, size, interior } = catalog.atlas, col = record.slot % columns, row = Math.floor(record.slot / columns)
  assert.ok(a[0] < b[0] && a[1] > b[1], 'world +z points down the source image')
  assert.ok(a[0] * size > col * cell + 1 && b[0] * size < col * cell + cell - 1)
  assert.ok((1 - a[1]) * size > row * cell + 1 && (1 - b[1]) * size < row * cell + cell - 1)
  assert.ok(Math.abs((b[0] - a[0]) * size - (interior - 1)) < 1e-6)
  const jpeg = Buffer.from(catalog.atlas.image.split(',')[1], 'base64')
  assert.equal(jpeg.readUInt16BE(0), 0xffd8)
  assert.ok(jpeg.length < 1500000 && size === 2048, 'keep one roof texture within its GPU and download budget')
})

test('city meshes apply PNOA UVs only to roofs and retain the existing facade material', () => {
  const view = new CityView(city); view.update(-3085, -650, true)
  let observed = 0, roofVertices = 0, facade
  view.group.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry.getAttribute('wall')) return
    facade = mesh.material
    const wall = mesh.geometry.getAttribute('wall'), uv = mesh.geometry.getAttribute('roofUV')
    assert.equal(wall.count, uv.count)
    for (let i = 0; i < wall.count; i++) {
      if (wall.getX(i) === -1) {
        roofVertices++
        if (uv.getX(i) > 0) { observed++; assert.ok(uv.getY(i) > 0 && uv.getY(i) <= 1) }
      } else assert.equal(uv.getX(i) + uv.getY(i), 0, 'wall faces cannot sample aerial photographs')
    }
  })
  assert.ok(observed > roofVertices * .8)
  const shader = { uniforms: {}, vertexShader: T.ShaderLib.lambert.vertexShader, fragmentShader: T.ShaderLib.lambert.fragmentShader }
  facade.onBeforeCompile(shader)
  assert.ok(shader.uniforms.roofAtlas)
  assert.equal(shader.uniforms.roofAtlas.value.generateMipmaps, false)
  assert.match(shader.fragmentShader, /texture2D\(roofAtlas, vRoof\)/)
})
