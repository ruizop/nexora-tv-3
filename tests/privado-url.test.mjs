import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

test('Lista privada por URL con revisión, mando, cifrado y bloqueo durante la descarga', async (t) => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  })
  t.after(() => browser.close())
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(5000)
  const addr = 'https://github.com/ejemplo/listas/blob/main/privada.m3u'
  const raw = 'https://raw.githubusercontent.com/ejemplo/listas/main/privada.m3u'
  const requests = []
  let finish
  const waitForLock = new Promise((done) => {
    finish = done
  })
  // Sin conexión externa. Las solicitudes pasan por los límites y permisos del navegador.
  await page.route('**/*', async (route) => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    if (origin === 'https://nexora.invalid' && /^\/[\w.-]+$/.test(pathname)) {
      const path = fileURLToPath(new URL('../dist' + pathname, import.meta.url))
      return existsSync(path) ? route.fulfill({ path }) : route.abort()
    }
    requests.push(req.url())
    if (req.url() !== raw) return route.abort()
    assert.equal(req.headers().referer, undefined)
    if (requests.length > 1) await waitForLock
    return route.fulfill({
      body: '#EXTM3U\n#EXTINF:-1,Reservada\nhttps://canal.invalid/uno.m3u8',
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  await page.goto('https://nexora.invalid/privado.html')
  await page.fill('#pin', '512084')
  await page.fill('#confirmPin', '512084')
  await page.check('#adult')
  await page.click('#unlock')
  await page.waitForSelector('#lock')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('details[open]').count(), 1)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.click('#fromURL')
  await page.fill('#privateURL', addr)
  await page.click('#importList')
  assert.deepEqual(requests, [])
  await page.check('#authorized')
  await page.fill('#privateURL', addr + '?token=secreto')
  await page.click('#importList')
  assert.deepEqual(requests, [])
  await page.fill('#privateURL', addr)
  await page.click('#importList')
  await page.waitForSelector('#review li')
  assert.equal(await page.locator('.play').count(), 0)
  assert.deepEqual(requests, [raw])
  await page.click('#accept')
  await page.waitForSelector('.play')
  assert.ok(
    await page.evaluate(
      () => !/Reservada|canal.invalid|privada.m3u/.test(JSON.stringify(localStorage)),
    ),
  )
  await page.click('#fromURL')
  await page.fill('#privateURL', addr)
  await page.check('#authorized')
  const started = page.waitForRequest(raw)
  await page.click('#importList')
  await started
  await page.keyboard.press('Escape')
  finish()
  assert.ok(await page.isVisible('#gate'))
  assert.equal(await page.inputValue('#privateURL'), '')
  assert.equal(await page.locator('#review li, .play, #collections button').count(), 0)
  await page.fill('#pin', '512084')
  await page.click('#unlock')
  await page.waitForSelector('.play')
  assert.equal(await page.locator('.play').count(), 1)
  assert.equal(await page.locator('.play').textContent(), 'Reservada')
  assert.deepEqual(requests, [raw, raw])
})
