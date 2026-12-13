import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { basename, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const dist = fileURLToPath(new URL('../dist/', import.meta.url))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.png': 'image/png',
}
let browser, server, origin, mediaDir

before(async () => {
  assert.ok(existsSync(join(dist, 'index.html')), 'Ejecuta npm run build antes de las pruebas web.')
  server = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://localhost').pathname
      const file = resolve(dist, path === '/' ? 'index.html' : '.' + path)
      if (!file.startsWith(dist)) return res.writeHead(403).end()
      const data = await readFile(file)
      res
        .writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' })
        .end(data)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done))
  origin = 'http://127.0.0.1:' + server.address().port
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  })
})

after(async () => {
  await browser?.close()
  server?.close()
  if (mediaDir) await rm(mediaDir, { recursive: true, force: true })
})

// Solo se sirve una señal sintética. Los tests no dependen de la programación,
// de la disponibilidad de los emisores ni de su cobertura geográfica.
async function generateHls() {
  mediaDir = await mkdtemp(join(tmpdir(), 'nexora-hls-'))
  execFileSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      'testsrc2=size=320x180:rate=12',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:sample_rate=48000',
      '-t',
      '20',
      '-c:v',
      'libx264',
      '-profile:v',
      'baseline',
      '-g',
      '24',
      '-sc_threshold',
      '0',
      '-preset',
      'ultrafast',
      '-threads',
      '1',
      '-c:a',
      'aac',
      '-b:a',
      '32k',
      '-f',
      'hls',
      '-hls_time',
      '2',
      '-hls_list_size',
      '0',
      '-hls_segment_filename',
      'nexora-%03d.ts',
      'prueba.m3u8',
    ],
    { cwd: mediaDir },
  )
}

async function openApp(t, { viewport = { width: 1280, height: 720 }, intercept, init } = {}) {
  const page = await browser.newPage({ viewport, serviceWorkers: 'block' })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.setDefaultTimeout(8000)
  t.after(async () => {
    await page.close()
    assert.deepEqual(errors, [], 'Errores JavaScript en la aplicación')
  })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin === origin) return route.continue()
    return intercept && url.protocol === 'https:' ? intercept(route, url) : route.abort()
  })
  if (init) await page.addInitScript(init)
  await page.goto(origin)
  await page.locator('#channels .channel.selected').waitFor()
  return page
}

for (const [width, height] of [
  [1280, 720],
  [1920, 1080],
  [390, 844],
]) {
  test('Catálogo y controles visibles a ' + width + '×' + height, async (t) => {
    const page = await openApp(t, { viewport: { width, height } })
    await page.evaluate(() => document.fonts.ready)
    if (process.env.NEXORA_SCREENSHOTS) {
      await mkdir(process.env.NEXORA_SCREENSHOTS, { recursive: true })
      await page.screenshot({
        path: join(process.env.NEXORA_SCREENSHOTS, width + 'x' + height + '.png'),
      })
    }
    assert.ok((await page.locator('#channels .channel').count()) > 1)
    assert.ok((await page.locator('#filters button').count()) >= 2)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1))
    for (const selector of ['#channels .channel.selected', '#screen [data-action=play]']) {
      const box = await page.locator(selector).boundingBox()
      assert.ok(box && box.width >= 40 && box.height >= 40, 'Tamaño insuficiente en ' + selector)
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1, 'Recorte horizontal de ' + selector)
      if (width >= 1280)
        assert.ok(box.y >= 0 && box.y + box.height <= height + 1, 'Recorte vertical de ' + selector)
    }
  })
}

test('El mando mueve el foco y los favoritos persisten tras recargar', async (t) => {
  const page = await openApp(t)
  const channels = page.locator('#channels .channel')
  await channels.first().focus()
  await page.keyboard.press('ArrowDown')
  assert.ok(await channels.nth(1).evaluate((el) => el === document.activeElement))
  await page.keyboard.press('ArrowUp')
  assert.ok(await channels.first().evaluate((el) => el === document.activeElement))
  await page.keyboard.press('a')
  await page.reload()
  await page.locator('#channels .channel.selected').waitFor()
  await page
    .locator('#filters')
    .getByRole('button', { name: /favoritos/i })
    .click()
  assert.equal(await channels.count(), 1)
  await channels.first().locator('[data-action=favorite]').click()
  assert.equal(await channels.count(), 0)
})

test('Se actualiza el catálogo y se descarta una señal ajena al inventario', async (t) => {
  const page = await openApp(t)
  const data = JSON.parse(await readFile(join(dist, 'channels.json'), 'utf8'))
  const ids = () =>
    page.locator('#channels .channel').evaluateAll((rows) => rows.map((row) => row.dataset.id))
  const original = data.channels.map((channel) => channel.id)
  data.channels.reverse()
  await page.route('**/channels.json', (route) => route.fulfill({ json: data }))
  await page.reload()
  await page.locator('#channels .channel.selected').waitFor()
  assert.deepEqual(await ids(), [...original].reverse())
  data.channels[0].stream = 'https://senal-no-revisada.invalid/vivo.m3u8'
  await page.reload()
  await page.locator('#channels .channel.selected').waitFor()
  assert.deepEqual(await ids(), original)
})

test('HLS decodifica audio y vídeo tras un 503 transitorio y permite pantalla completa', async (t) => {
  await generateHls()
  let requests = 0
  const intercept = async (route, url) => {
    const file = basename(url.pathname)
    const headers = { 'access-control-allow-origin': '*' }
    if (/\.m3u8$/i.test(file)) {
      return route.fulfill({
        headers,
        contentType: 'application/vnd.apple.mpegurl',
        path: join(mediaDir, 'prueba.m3u8'),
      })
    }
    if (/^nexora-\d{3}\.ts$/.test(file)) {
      if (file === 'nexora-000.ts' && ++requests === 1) {
        return route.fulfill({ status: 503, headers, body: 'Interrupción de prueba' })
      }
      return route.fulfill({ headers, contentType: 'video/mp2t', path: join(mediaDir, file) })
    }
    return route.abort()
  }
  const page = await openApp(t, { intercept })
  await page.locator('#screen [data-action=play]').click()
  await page.waitForFunction(
    () => {
      const video = document.querySelector('#screen video')
      return (
        video.videoWidth === 320 &&
        video.webkitAudioDecodedByteCount > 0 &&
        !video.paused &&
        video.currentTime > 0.35
      )
    },
    null,
    { timeout: 15000 },
  )
  assert.ok(requests >= 2, 'El segmento que falló debe volver a solicitarse')
  const video = page.locator('#screen video')
  const muted = await video.evaluate((el) => el.muted)
  await page.keyboard.press('m')
  assert.equal(await video.evaluate((el) => el.muted), !muted)
  await page.keyboard.press('f')
  await page.locator('body.fullscreen').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('body.fullscreen').waitFor({ state: 'detached' })
  assert.equal(await video.evaluate((el) => el.paused), false)
})

test('Integración Samsung simulada en Chromium: AVPlay, escala 1080p y Atrás', async (t) => {
  const page = await openApp(t, {
    init: () => {
      const tv = (window.mockTV = { keys: [] })
      window.tizen = { tvinputdevice: { registerKey: (key) => tv.keys.push(key) } }
      window.webapis = {
        avplay: {
          open(url) {
            tv.url = url
          },
          setDisplayRect(...rect) {
            tv.rect = rect
          },
          setDisplayMethod() {},
          setListener(listener) {
            tv.listener = listener
          },
          prepareAsync(ready) {
            setTimeout(ready, 0)
          },
          play() {
            tv.listener.oncurrentplaytime(500)
          },
          close() {
            tv.url = null
          },
        },
      }
    },
  })
  await page.locator('#channels .channel.selected').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await page.locator('#media object[type="application/avplayer"]').waitFor({ state: 'attached' })
  assert.ok(await page.evaluate(() => window.mockTV.keys.includes('ChannelUp')))
  const firstURL = await page.evaluate(() => window.mockTV.url)
  assert.match(firstURL, /^https:\/\//)
  assert.ok(await page.evaluate(() => window.mockTV.rect[2] > 0 && window.mockTV.rect[2] < 1920))
  await page.keyboard.press('f')
  await page.waitForFunction(() => window.mockTV.rect.join(',') === '0,0,1920,1080')
  await page.evaluate(() =>
    document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 10009 })),
  )
  await page.waitForFunction(
    () => !document.body.classList.contains('fullscreen') && window.mockTV.rect[2] < 1920,
  )
  await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { keyCode: 427 })))
  await page.waitForFunction((url) => window.mockTV.url && window.mockTV.url !== url, firstURL)
  assert.equal(await page.locator('#media object').count(), 1)
  assert.equal(await page.evaluate(() => typeof window.Hls), 'undefined')
})

test('Puente Android simulado en Chromium con mando y retroceso del sistema', async (t) => {
  const page = await openApp(t, {
    init: () => {
      const state = (window.mockAndroid = {})
      window.NexoraAndroid = {
        play(url, id) {
          state.url = url
          setTimeout(() => window.nexoraAndroidState(id, 'playing'), 0)
        },
        resize(...rect) {
          state.rect = rect
        },
        setMuted(value) {
          state.muted = value
        },
        stop() {
          state.url = null
        },
      }
    },
  })
  await page.locator('#screen [data-action=play]').focus()
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => window.mockAndroid.url)
  await page.keyboard.press('m')
  assert.equal(await page.evaluate(() => window.mockAndroid.muted), true)
  await page.keyboard.press('f')
  await page.waitForFunction(() => window.mockAndroid.rect.join(',') === '0,0,1280,720,1280,720')
  assert.equal(await page.evaluate(() => window.nexoraBack()), true)
  await page.waitForFunction(
    () => !document.body.classList.contains('fullscreen') && window.mockAndroid.rect[2] < 1280,
  )
  assert.equal(await page.evaluate(() => typeof window.Hls), 'undefined')
})

test('El filtro regional se recorre con el mando y se puede volver desde favoritos vacíos', async (t) => {
  const page = await openApp(t, { viewport: { width: 960, height: 540 } })
  const press = (key) => page.keyboard.press(key)
  await page.locator('.channel.selected').focus()
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowRight', 'Enter']) await press(key)
  const rows = page.locator('.channel')
  assert.ok((await rows.count()) >= 2)
  await press('ArrowDown')
  await press('ArrowDown')
  const id = await page.locator('.channel:focus').getAttribute('data-id')
  assert.equal(id, await rows.nth(1).getAttribute('data-id'))
  await press('a')
  await press('ArrowUp')
  await press('ArrowUp')
  await press('ArrowRight')
  await press('ArrowRight')
  await press('Enter')
  assert.equal(await rows.count(), 1)
  await press('ArrowDown')
  await press('a')
  assert.equal(await rows.count(), 0)
  await press('Escape')
  assert.ok((await rows.count()) > 2)
  assert.equal(await page.locator('.channel:focus').count(), 1)
})

test('Carga de M3U personal, confirmación, reproducción, favoritos, recarga y eliminación', async (t) => {
  const page = await openApp(t, {
    init: () => {
      window.Hls = class FakeHls {
        static isSupported() {
          return true
        }
        static Events = { ERROR: 'error' }
        on() {}
        loadSource(src) {
          window.chosen = src
        }
        attachMedia() {}
        destroy() {}
      }
    },
  })
  const count = await page.locator('.channel').count()
  await page.locator('#myLists').click()
  await page.locator('[data-mode=file]').click()
  await page.fill('#title', 'Mi familia')
  const signal = 'https://ejemplo.invalid/uno.m3u8'
  await page.setInputFiles('#file', {
    name: 'mis-canales.m3u',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '#EXTM3U\n#EXTINF:-1,Prueba <i>texto</i>\n' + signal + '\nhttp://invalido.invalid/a.m3u8',
    ),
  })
  await page.click('button[type=submit]')
  await page.locator('#preview').waitFor()
  assert.equal(await page.locator('#review li').count(), 1)
  assert.equal(await page.locator('#review i').count(), 0)
  assert.ok(await page.isDisabled('#saveList'))
  await page.check('#authorized')
  await page.click('#saveList')
  await page.locator('#savedLists a').click()
  await page.locator('.channel').first().waitFor()
  assert.equal(await page.locator('.channel').count(), 1)
  assert.equal(await page.locator('#catalogName').textContent(), 'Mi familia')
  await page.click('.channel')
  await page.waitForFunction((src) => window.chosen === src, signal)
  await page.click('#save')
  await page.reload()
  await page.locator('.channel.saved').waitFor()
  await page.goto(origin)
  await page.locator('.channel').first().waitFor()
  assert.equal(await page.locator('.channel').count(), count + 1)
  await page.click('#myLists')
  const [backup] = await Promise.all([
    page.waitForEvent('download'),
    page.getByText('Exportar', { exact: true }).click(),
  ])
  assert.equal(JSON.parse(await readFile(await backup.path(), 'utf8')).channels[0].stream, signal)
  page.once('dialog', (dialog) => dialog.accept())
  await page.click('.remove')
  await page.goto(origin)
  await page.locator('.channel').first().waitFor()
  assert.equal(await page.locator('.channel').count(), count)
})
test('URL de repositorio, actualización revisada y conservación ante error', async (t) => {
  const page = await openApp(t)
  await page.goto(origin + '/listas.html')
  let value = 'Uno'
  await page.route('https://raw.githubusercontent.com/demo/tv/main/canales.json', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      status: value ? 200 : 403,
      json: [{ name: value, stream: 'https://tv.invalid/m.m3u8' }],
    }),
  )
  await page.fill('#address', 'https://github.com/demo/tv/blob/main/canales.json')
  await page.fill('#title', 'Noticias')
  await page.click('button[type=submit]')
  for (const text of ['Uno', 'Dos']) {
    if (text === 'Dos') {
      value = text
      await page.getByText('Actualizar', { exact: true }).click()
    }
    await page.locator('#review').getByText(text).waitFor()
    await page.check('#authorized')
    await page.click('#saveList')
  }
  value = ''
  await page.getByText('Actualizar', { exact: true }).click()
  await page.getByText(/HTTP 403/).waitFor()
  await page.locator('#savedLists a').click()
  await page.locator('.channel strong').getByText('Dos').waitFor()
})

test('Mando en Mundo, selección de tema, salida y restablecimiento', async (t) => {
  const page = await openApp(t)
  const all = await page.locator('.channel').count()
  const keys = async (...steps) => {
    for (const k of steps) await page.keyboard.press(k)
  }
  await keys('ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter')
  const group = await page.locator('.channel').count()
  assert.ok(group > 1 && group < all)
  await keys('ArrowUp', 'Enter', 'ArrowDown', 'Enter')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  const subset = await page.locator('.channel').count()
  assert.ok(subset > 0 && subset < group)
  await keys('ArrowLeft', 'ArrowUp', 'Enter')
  assert.equal(await page.evaluate(() => window.nexoraBack()), true)
  await keys('Escape')
  assert.equal(await page.locator('.channel').count(), all)
})

test('El PIN separa el área privada del catálogo y de Mis listas', async (t) => {
  const page = await openApp(t)
  await page.click('#myLists')
  await page.click('a[href="privado.html"]')
  await page.fill('#pin', '824191')
  await page.fill('#confirmPin', '824191')
  await page.check('#adult')
  await page.click('#unlock')
  await page.setInputFiles('#file', {
    name: 'reservada.m3u',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '#EXTM3U\n#EXTINF:-1,Mi señal privada\nhttps://prueba.invalid/reservada.m3u8',
    ),
  })
  await page.check('#authorized')
  await page.click('#importList')
  await page.locator('.play').waitFor()
  await page.click('#lock')
  assert.equal(await page.locator('.play').count(), 0)
  assert.ok(!(await page.evaluate(() => JSON.stringify(localStorage).includes('reservada'))))
  await page.reload()
  await page.fill('#pin', '824191')
  await page.click('#unlock')
  await page.locator('.play').waitFor()
  await page.goto(origin)
  await page.locator('.channel').first().waitFor()
  assert.equal(await page.getByText('Mi señal privada').count(), 0)
})
