import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openLists, encryptLists, nextFailure } from '../src/privado.js'
import { parseList } from '../src/playlists.js'

const pin = '014938'
const lists = [{
  name: 'Canales de prueba',
  channels: parseList('#EXTM3U\n#EXTINF:-1,Ejemplo local\nhttps://prueba.example/live.m3u8').channels,
}]

test('El área privada cifra títulos y URL sin almacenar el PIN ni exportar la clave', async () => {
  const initial = await openLists(pin, null)
  assert.equal(initial.key.extractable, false)
  assert.deepEqual(initial.lists, [])
  const record = await encryptLists(initial, lists)
  assert.deepEqual(Object.keys(JSON.parse(record)).sort(), ['data', 'iv', 'salt'])
  for (const label of [lists[0].name, lists[0].channels[0].name, 'prueba.example'])
    assert.ok(!record.includes(label))
  assert.deepEqual((await openLists(pin, record)).lists, lists)
  const next = await encryptLists(initial, lists)
  assert.notEqual(JSON.parse(record).iv, JSON.parse(next).iv)
  assert.notEqual(JSON.parse(record).data, JSON.parse(next).data)
})

test('Un PIN incorrecto o un registro manipulado no revelan la lista', async () => {
  const saved = await encryptLists(await openLists(pin, null), lists)
  await assert.rejects(openLists('123456', saved))
  const damaged = JSON.parse(saved)
  damaged.data = (damaged.data[0] === 'A' ? 'B' : 'A') + damaged.data.slice(1)
  await assert.rejects(openLists(pin, JSON.stringify(damaged)))
  for (const invalid of ['12345', '1234567', 'abcdef']) await assert.rejects(openLists(invalid, null))
})

test('El quinto intento fallido bloquea el acceso durante un minuto', () => {
  const now = 2500
  let limits = { failures: 0, until: 0 }
  for (let i = 1; i <= 4; i++) {
    limits = nextFailure(limits, now)
    assert.deepEqual(limits, { failures: i, until: 0 })
  }
  limits = nextFailure(limits, now)
  assert.deepEqual(limits, { failures: 0, until: now + 60000 })
  assert.deepEqual(nextFailure(limits, now + 59999), limits)
  assert.deepEqual(nextFailure(limits, now + 60000), { failures: 1, until: 0 })
})
