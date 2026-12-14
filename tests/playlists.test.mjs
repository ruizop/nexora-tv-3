import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseList, listURL, catalogForWeb, publicURL, maxBytes } from '../src/playlists.js'
const stream = 'https://senal.example/vivo.m3u8'
test('M3U con BOM y grupo, campos no admitidos y duplicados', () => {
  const result = parseList(
    '\ufeff#EXTM3U\r\n#EXTINF:-1 group-title="Regional",Mi TV\n' +
      stream +
      '\n' +
      stream +
      '\nhttp://host.example/trampa.m3u8',
  )
  assert.equal(result.skipped, 2)
  assert.equal(result.channels[0].name, 'Mi TV')
  assert.equal(result.channels[0].category, 'Regional')
})
test('Manifiestos de segmentos, URLs inseguras y tamaños excesivos se rechazan', () => {
  for (const text of [
    '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\n' + stream,
    '{}',
    '[',
    'x'.repeat(maxBytes + 1),
  ])
    assert.throws(() => parseList(text))
  for (const addr of [
    'http://host.example/a',
    'https://127.0.0.1/',
    'https://user:pw@host.example/a',
    'https://host.example/a?token=x',
    'javascript:alert(1)',
  ])
    assert.throws(() => publicURL(addr))
  assert.equal(
    listURL('https://github.com/usuario/tv/blob/main/listas/tv.json'),
    'https://raw.githubusercontent.com/usuario/tv/main/listas/tv.json',
  )
})
test('Los canales importados no reemplazan a los originales ni inyectan identificadores', () => {
  const base = [{ stream, id: 'tv', name: 'TV' }]
  const channels = parseList(
    JSON.stringify({
      channels: [
        { stream, name: 'Falso' },
        { url: 'https://otra.example/uno.m3u8', id: '"onclick="alert(1)', name: 'Otra' },
      ],
    }),
  ).channels
  const lists = [{ channels, id: 'a'.repeat(24), name: 'Grupo' }]
  const combined = catalogForWeb(base, lists)
  assert.equal(combined.length, 2)
  assert.equal(combined[0].name, 'TV')
  assert.match(combined[1].id, /^personal-[a-f0-9-]+$/)
  assert.equal(catalogForWeb(base, lists, lists[0].id)[1].id, combined[1].id)
})

test('Importa más de 200 canales', () => { const data=Array.from({length:1500},(_,i)=>stream+'?n='+i).join('\n'); assert.equal(parseList(data).channels.length,1500) })
