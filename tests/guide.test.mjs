import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createGuide, createDial } from '../src/guide.js'

const base = JSON.parse(readFileSync('public/channels.json')).channels

test('Los números sobreviven a los filtros, las bajas y la reordenación remota', () => {
  const extra = { id: 'personal-123', name: 'Mi canal' }
  const guide = createGuide(base, [base[4], base[1], extra])
  assert.equal(guide.label(base[4]), '005')
  assert.equal(guide.lookup('005'), base[4])
  assert.equal(guide.lookup('1'), undefined)
  assert.equal(guide.lookup(base.length + 1), extra)
  guide.search('cONCEPCION biobio')
  assert.equal(guide.matches(base[4]), true)
  assert.equal(guide.matches(base[1]), false)
})

test('El mando permite anticipar, confirmar o cancelar el cambio sin abrir otras señales', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const starts = []
  const panel = {}
  const dial = createDial(panel, createGuide(base, base), (c) => starts.push(c.id))
  dial.handle('0')
  dial.handle('5')
  assert.ok(panel.textContent.includes('TVU'))
  assert.equal(starts.length, 0)
  dial.handle('Escape')
  t.mock.timers.tick(2400)
  assert.equal(starts.length, 0)
  dial.handle('5')
  dial.handle('Enter')
  dial.handle('1')
  t.mock.timers.tick(1999)
  assert.deepEqual(starts, ['tvu'])
  t.mock.timers.tick(1)
  assert.deepEqual(starts, ['tvu', 'tvn3'])
  dial.handle('9')
  dial.handle('9')
  dial.handle('9')
  dial.handle('Enter')
  assert.deepEqual(starts, ['tvu', 'tvn3'])
  assert.match(panel.textContent, /fuera/)
  t.mock.timers.tick(1900)
  assert.equal(panel.hidden, true)
})

import { countries, chile, matchesPlace } from '../src/places.js'
import { parseList } from '../src/playlists.js'

test('Códigos de GitHub, regiones de Chile y cobertura de los veinte países latinoamericanos', () => {
  assert.equal(Object.keys(countries).length, 250)
  assert.equal(Object.keys(chile).length, 16)
  for (const code of 'AR BO BR CL CO CR CU DO EC GT HN HT MX NI PA PE PY SV UY VE PR'.split(' ')) {
    assert.ok(
      base.some((c) => c.country === code && matchesPlace(c, 'LATAM')),
      code,
    )
  }
  for (const c of base) {
    assert.ok(countries[c.country])
    if (c.region) assert.ok(c.country === 'CL' && chile[c.region])
  }
  for (const name of ['Chile', 'Mundo']) {
    const { channels, skipped } = parseList(readFileSync('docs/' + name + '.m3u', 'utf8'))
    assert.equal(skipped, 0)
    assert.ok(
      channels.every((c) => countries[c.country] && (c.country === 'CL') === (name === 'Chile')),
    )
  }
})
test('Reconoce tvg-id y los códigos explícitos de país o región sin importar el género', () => {
  const { channels } = parseList(
    '#EXTM3U\n#EXTINF:-1 tvg-id="Canal.co@HD" group-title="Sports",Canal\nhttps://test.example/c.m3u8\n#EXTINF:-1 tvg-region="CL-AP",Local\nhttps://test.example/a.m3u8',
  )
  assert.equal(channels[0].country, 'CO')
  assert.equal(channels[1].region, 'CL-AP')
  assert.equal(channels[1].country, 'CL')
})
