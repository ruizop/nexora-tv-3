import { test } from 'node:test'
import assert from 'node:assert/strict'
import { directoryEntry, countryURL } from '../src/iptv-directory.js'
import { availableCountries, regions } from '../src/places.js'
import { parseList, reviewList } from '../src/playlists.js'

test('Chile y países vecinos primero, después el resto de Latinoamérica y los demás países', () => {
  const codes = ['PE', 'ES', 'NZ', 'BR', 'CL', 'CO', 'PE', 'AR', 'BO', 'CL', 'VE', 'UY', 'ZZ', 'MX']
  assert.deepEqual(availableCountries(codes), [
    'CL',
    'AR',
    'BO',
    'PE',
    'UY',
    'BR',
    'CO',
    'VE',
    'MX',
    'ES',
    'NZ',
  ])
  assert.deepEqual(availableCountries(['PA', 'UY', 'AR', 'JA', 'CH', 'TH']), [
    'AR',
    'UY',
    'PA',
    'CH',
    'TH',
  ])
  assert.equal(availableCountries(regions.LATAM).length, regions.LATAM.length)
})
test('Reconoce la portada, el texto de instalación y las listas de país sin aceptar dominios parecidos', () => {
  for (const input of [
    'https://iptv-org.github.io/',
    '# install dependencies\\\nhttps\\://iptv-org.github.io',
    'https://iptv-org.github.io/iptv/index.m3u',
  ]) {
    assert.equal(directoryEntry(input).url, 'https://iptv-org.github.io/iptv/countries/cl.m3u')
  }
  assert.equal(directoryEntry(countryURL('PE')).title, 'IPTV-org · Perú')
  for (const input of [
    'http://iptv-org.github.io',
    'https://iptv-org.github.io.fake.example',
    'https://iptv-org.github.io/iptv/countries/pe.m3u?token=hola',
    'https://example.org/',
    'https://iptv-org.github.io/iptv/countries/zz.m3u',
  ])
    assert.equal(directoryEntry(input), null)
})
test('La revisión permite seleccionar parte de una lista extensa. Solo se guardan hasta 200', () => {
  const raw = Array.from({ length: 412 }, (_, i) => 'https://signal.invalid/' + i + '.m3u8').join(
    '\n',
  )
  assert.equal(reviewList(raw).channels.length, 412)
  assert.throws(() => parseList(raw), /200/)
})
test('Grupo con país o región y país de tvg-id respetando metadatos más específicos', () => {
  const raw = [
    'group-title="Peru"',
    'group-title="Biobío"',
    'tvg-id="Canal.de@HD" group-title="Argentina"',
    'group-title="Deportes"',
    'tvg-country="MX" tvg-id="Canal.cl@SD"',
  ]
    .map(
      (tag, i) => '#EXTINF:-1 ' + tag + ',Canal ' + i + '\nhttps://signal.invalid/' + i + '.m3u8',
    )
    .join('\n')
  const { channels } = parseList(raw)
  assert.deepEqual(
    channels.map((c) => c.country),
    ['PE', 'CL', 'DE', '', 'MX'],
  )
  assert.equal(channels[1].region, 'CL-BI')
})
