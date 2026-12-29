import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { strict as assert } from 'node:assert'

const root = 'dist'
const read = (path) => readFileSync(path, 'utf8')
const asset = (file) => join(root, 'assets', file)
const output = join(root, 'Valencia-Demolition.html')
const assets = readdirSync(asset('.'))
function single(suffix) {
  const found = assets.filter((n) => n.endsWith(suffix))
  assert.equal(found.length, 1, 'Expected a single ' + suffix + ' asset')
  return found[0]
}
const js = read(asset(single('.js'))).replace(/<\/script/gi, '<\\/script')
const font = single('.woff2')
const css = read(asset(single('.css'))).replace(
  '/assets/' + font,
  'data:font/woff2;base64,' + readFileSync(asset(font)).toString('base64'),
)
const licenses = ['three', '@dimforge/rapier3d-compat', '@fontsource-variable/inter']
  .map((name) => name + '\n' + read(join('node_modules', name, 'LICENSE')))
  .join('\n\n')
const roofs = JSON.parse(read('src/geo/roofs.json'))
const roofCredits = [roofs.source, 'Colores y textura de cubiertas derivados de la ortofoto; sin inferencia de alturas ni pendientes.', roofs.service, roofs.conditions, roofs.licence, 'Consulta: ' + roofs.retrieved].join('\n')
const page = read(join(root, 'index.html'))
  .replace(/<script [^>]+src="\/assets\/[^"]+"><\/script>/, () => '<script type="module">' + js + '</script>')
  .replace(/<link [^>]+href="\/assets\/[^"]+">/, () => '<style>' + css + '</style>')
  .replace(
    '</body>',
    () =>
      '<template id="licencias"><pre>' +
      (licenses + '\n\n' + roofCredits).replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</pre></template>\n</body>',
  )
assert.ok(page.includes(js) && page.includes(css) && page.includes('data:font/woff2;base64,'))
assert.ok(!page.includes('/assets/'), 'Found a non-embedded resource')
assert.equal(page.match(/<\/script>/gi)?.length, 1)
writeFileSync(output, page)
console.log(output, Buffer.byteLength(page), 'bytes')
