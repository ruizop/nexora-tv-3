import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateCatalog, loadCatalog } from '../src/catalog.js'

const catalog = JSON.parse(readFileSync(new URL('../public/channels.json', import.meta.url)))
test('Cada señal HTTPS tiene procedencia, categoría y URL HLS única', () => {
  const valid = validateCatalog(catalog)
  assert.deepEqual(new Set(valid.map((c) => c.category)), new Set(['Nacional', 'Regional', 'Internacional']))
  assert.equal(new Set(valid.map((c) => c.stream)).size, valid.length)
  for (const c of valid) assert.match(c.source, /^https:\/\/([\w-]+\.)+[a-z]{2,}\//)
})
test('El catálogo descarta identificadores repetidos, URL inseguras y versiones desconocidas', () => {
  const first = catalog.channels[0]
  assert.throws(() => validateCatalog({ version: 2, channels: [first] }))
  assert.throws(() => validateCatalog({ version: 1, channels: [first, first] }))
  for (const stream of [
    'http://tv.cl/a.m3u8',
    'https://usuario@tv.cl/live.m3u8',
    'javascript:alert(1)',
  ]) {
    assert.throws(() => validateCatalog({ version: 1, channels: [{ ...first, stream }] }))
  }
})
test('El catálogo integrado permite iniciar con una red que no responde', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  global.location = { protocol: 'https:' }
  t.mock.method(global, 'fetch', () => new Promise(() => {}))
  t.after(() => {
    delete global.location
  })
  const loading = loadCatalog(catalog)
  t.mock.timers.tick(2500)
  assert.deepEqual(await loading, catalog.channels)
})
