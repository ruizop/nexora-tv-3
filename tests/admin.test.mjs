import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  applySelection,
  loadCatalogState,
  maxSelectionBytes,
  validateCatalogURL,
} from '../src/catalog.js'

const catalog = JSON.parse(readFileSync(new URL('../public/channels.json', import.meta.url)))
const url = 'https://raw.githubusercontent.com/equipo/catalogo-tv/main/nexora.json'
const selected = { version: 1, ids: ['tvu', 'tvn3'] }

test('La compilación solo admite la ruta pública de nexora.json sin credenciales', () => {
  assert.equal(validateCatalogURL(''), '')
  assert.equal(validateCatalogURL(url), url)
  for (const value of [
    null,
    url.replace('https:', 'http:'),
    url.replace('raw.', 'token@raw.'),
    url.replace('.com', '.com.example.org'),
    url.replace('/main/', '/../'),
    url.replace('/main/', '/./'),
    url.replace('nexora.json', 'channels.json'),
    url + '?token=abc',
    url + '#config',
    url + '\n',
  ])
    assert.throws(() => validateCatalogURL(value))
})

test('La propuesta solo permite reordenar y ocultar canales del inventario', () => {
  const [a, b] = applySelection(selected, catalog.channels)
  assert.equal(
    a,
    catalog.channels.find((c) => c.id === 'tvu'),
  )
  assert.equal(
    b,
    catalog.channels.find((c) => c.id === 'tvn3'),
  )
  for (const data of [
    null,
    { version: 2, ids: ['tvu'] },
    { version: 1, ids: [] },
    { version: 1, ids: ['tvu', 'tvu'] },
    { version: 1, ids: ['tvu', 'constructor'] },
    { version: 1, ids: [{ id: 'tvu' }] },
    { version: 1, ids: ['tvu'], stream: 'https://example.com/live.m3u8' },
    { version: 1, ids: ['https://example.com/live.m3u8'] },
  ])
    assert.throws(() => applySelection(data, catalog.channels))
})

function useMock(t, respond) {
  global.location = { protocol: 'https:' }
  t.after(() => {
    delete global.location
  })
  return t.mock.method(global, 'fetch', (path, opts) => {
    if (path === './channels.json') return Response.json(catalog)
    assert.equal(path, url)
    assert.equal(opts.credentials, 'omit')
    assert.equal(opts.redirect, 'error')
    assert.equal(opts.referrerPolicy, 'no-referrer')
    return respond(opts)
  })
}

test('Sin URL solo se consulta el catálogo local. Con URL se aplica la selección al abrir', async (t) => {
  const requests = useMock(t, () => Response.json(selected))
  const local = await loadCatalogState(catalog, '')
  assert.deepEqual(local.channels, catalog.channels)
  assert.equal(requests.mock.callCount(), 1)
  const remote = await loadCatalogState(catalog, url)
  assert.equal(requests.mock.callCount(), 3)
  assert.ok(remote.applied)
  assert.deepEqual(
    remote.channels.map((c) => c.id),
    selected.ids,
  )
  assert.deepEqual(remote.inventory, catalog.channels)
})

test('Un archivo inválido, excesivo o ausente deja el catálogo intacto', async (t) => {
  const cases = [
    new Response('{"version":1}'),
    new Response('No disponible', { status: 404 }),
    Response.json({ ...selected, stream: 'https://example.com/b.m3u8' }),
    new Response(' '.repeat(maxSelectionBytes) + JSON.stringify(selected)),
  ]
  useMock(t, () => cases.pop())
  while (cases.length) {
    const state = await loadCatalogState(catalog, url)
    assert.equal(state.applied, false)
    assert.deepEqual(state.channels, catalog.channels)
  }
})

test('Se cancela una respuesta remota detenida sin alargar el inicio', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let signal
  useMock(t, (opts) => {
    signal = opts.signal
    return new Promise(() => {})
  })
  const request = loadCatalogState(catalog, url)
  t.mock.timers.tick(2500)
  const state = await request
  assert.equal(signal.aborted, true)
  assert.equal(state.applied, false)
  assert.deepEqual(state.channels, catalog.channels)
})
