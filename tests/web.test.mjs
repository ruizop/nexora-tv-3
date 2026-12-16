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
  for (const key of ['ArrowUp', 'ArrowRight', 'ArrowRight', 'Enter', 'Enter']) await press(key)
  const rows = page.locator('.channel')
  assert.ok((await rows.count()) >= 2)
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
test('La región elegida completa el M3U, conserva países explícitos y admite el mando', async (t) => {
  const page = await openApp(t)
  await page.click('#myLists')
  await page.click('[data-mode=file]')
  await page.fill('#title', 'Mi selección')
  await page.selectOption('#defaultPlace', 'CL-AP')
  await page.setInputFiles('#file', {
    name: 'mi-seleccion.m3u',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      [
        '#EXTM3U',
        '#EXTINF:-1,Señal local',
        'https://ejemplo.invalid/local.m3u8',
        '#EXTINF:-1 tvg-country="AR",Señal argentina',
        'https://ejemplo.invalid/argentina.m3u8',
      ].join('\n'),
    ),
  })
  await page.click('button[type=submit]')
  await page.locator('#preview').waitFor()
  const places = await page.locator('#review li small').allTextContents()
  assert.match(places[0], /Arica y Parinacota/)
  assert.match(places[1], /Argentina/)
  await page.check('#authorized')
  await page.click('#saveList')
  await page.click('#savedLists a')
  await page.locator('.channel.selected').waitFor()
  assert.equal(await page.locator('.channel').count(), 2)
  for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowRight', 'Enter', 'ArrowDown'])
    await page.keyboard.press(key)
  assert.equal(await page.locator('#options :focus').getAttribute('data-place'), 'CL-AP')
  await page.keyboard.press('Enter')
  assert.deepEqual(await page.locator('.channel strong').allTextContents(), ['Señal local'])
  assert.equal(await page.locator('.channel:focus').count(), 1)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.channel').count(), 2)
  await page.fill('#search', 'AR')
  assert.deepEqual(await page.locator('.channel strong').allTextContents(), ['Señal argentina'])
  await page.goto(origin)
  await page.locator('.channel.selected').waitFor()
  assert.equal(await page.locator('[data-filter=all]').getAttribute('aria-pressed'), 'true')
})

test('URL de repositorio, país elegido, actualización revisada y conservación ante error', async (t) => {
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
  await page.selectOption('#defaultPlace', 'PE')
  await page.click('button[type=submit]')
  for (const text of ['Uno', 'Dos']) {
    if (text === 'Dos') {
      value = text
      await page.getByText('Actualizar', { exact: true }).click()
    }
    await page.locator('#review').getByText(text).waitFor()
    assert.match(await page.locator('#review li small').textContent(), /Perú/)
    await page.check('#authorized')
    await page.click('#saveList')
  }
  value = ''
  await page.getByText('Actualizar', { exact: true }).click()
  await page.getByText(/HTTP 403/).waitFor()
  await page.locator('#savedLists a').click()
  await page.locator('.channel strong').getByText('Dos').waitFor()
  await page.fill('#search', 'PE')
  assert.equal(await page.locator('.channel').count(), 1)
})

test('Mando en Latinos, selección de país, persistencia y salida', async (t) => {
  const page = await openApp(t)
  const all = await page.locator('.channel').count()
  const keys = async (...steps) => {
    for (const k of steps) await page.keyboard.press(k)
  }
  await keys('ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'Enter')
  assert.equal(await page.locator('#topics[open]').count(), 1)
  await keys('ArrowDown', 'Enter')
  assert.equal(await page.locator('dialog[open]').count(), 0)
  assert.ok(
    await page
      .locator('#places')
      .textContent()
      .then((s) => s.includes('Argentina')),
  )
  assert.equal(await page.locator('.channel').count(), 10)
  await page.reload()
  await page.locator('.channel.selected').waitFor()
  assert.equal(await page.locator('.channel').count(), 10)
  await keys('ArrowLeft', 'ArrowUp', 'Enter')
  assert.equal(await page.evaluate(() => window.nexoraBack()), true)
  await keys('Escape')
  assert.equal(await page.locator('.channel').count(), all)
})

test('Regiones muestra las 16 opciones, omite las no disponibles al navegar y vuelve al país', async (t) => {
  const page = await openApp(t)
  await page.click('[data-filter=Regional]')
  assert.equal(await page.locator('#options [data-place^="CL-"]').count(), 16)
  await page.keyboard.press('ArrowDown')
  assert.ok(await page.locator('#options :focus').isEnabled())
  await page.keyboard.press('ArrowLeft')
  assert.equal(await page.locator('#placeTitle').textContent(), 'País y región')
  await page.keyboard.press('Enter')
  await page.click('[data-place=CL-BI]')
  assert.ok(await page.locator('.channel[data-id=tvu]').count())
  await page.click('[data-filter=all]')
  await page.fill('#search', 'PE')
  assert.equal(await page.locator('.channel small').first().textContent(), 'Perú · PE')
  await page.fill('#search', 'CL-NB')
  assert.match(await page.locator('.channel small').first().textContent(), /Ñuble/)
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

test('Las colecciones solo aparecen con PIN y se bloquean antes de salir al sitio oficial', async (t) => {
  const external = []
  const page = await openApp(t, {
    intercept(route, url) {
      external.push(url.href)
      return route.fulfill({ contentType: 'text/html', body: '<p>Ficha de prueba</p>' })
    },
  })
  await page.click('#myLists')
  await page.click('.private-link')
  const titles = page.locator('#collections button')
  assert.equal(await titles.count(), 0)
  await page.fill('#pin', '349071')
  await page.fill('#confirmPin', '349071')
  await page.check('#adult')
  await page.click('#unlock')
  await page.locator('#collections summary').first().waitFor()
  assert.equal(await page.locator('#collections summary').count(), 4)
  assert.equal(await titles.count(), 14)
  assert.equal(await page.locator('#total').textContent(), '12 obras · 2 catálogos')
  await page.locator('#collections summary').first().click()
  assert.deepEqual(external, [])
  await page.click('#lock')
  assert.equal(await titles.count(), 0)
  await page.fill('#pin', '349071')
  await page.click('#unlock')
  await page.locator('#collections summary').first().click()
  await titles.first().click()
  await page.waitForURL('https://erikalust.com/film/wash-me')
  assert.deepEqual(external, ['https://erikalust.com/film/wash-me'])
  await page.goBack()
  await page.locator('#pin').waitFor()
  assert.equal(await titles.count(), 0)
})

test('La edición, el buscador y los números de canal coinciden con el catálogo', async (t) => {
  const page = await openApp(t)
  const version = await page.evaluate(async () => (await fetch('/version.json')).json())
  assert.ok((await page.locator('#release').textContent()).includes(version.serial))
  assert.equal(version.channels, await page.locator('.channel').count())
  await page.keyboard.press('/')
  await page.keyboard.type('concepcion biobio')
  assert.equal(await page.locator('#search:focus').count(), 1)
  assert.equal(await page.locator('.channel[data-id=tvu] .number').textContent(), '005')
  assert.equal(await page.locator('.channel.saved').count(), 0)
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('.channel:focus').count(), 1)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.channel').count(), version.channels)
  await page.locator('[data-filter=Regional]').click()
  await page.keyboard.press('Enter')
  await page.keyboard.press('5')
  assert.match(await page.locator('#dial').textContent(), /TVU/)
  assert.equal(await page.evaluate(() => window.nexoraBack()), true)
  assert.equal(await page.locator('#dial').isVisible(), false)
  await page.keyboard.press('1')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('#name').textContent(), 'TVN 3')
  assert.equal(await page.locator('.channel').count(), version.channels)
  assert.equal(await page.locator('#dial').isVisible(), false)
})

test('Compartir solo abre la dirección pública y el mando permite cerrar el QR', async (t) => {
  const page = await openApp(t)
  await page.evaluate(() => history.replaceState({}, '', '/?lista=secreta#privado'))
  await page.click('#share')
  const root = 'https://nexora-tv-3.vercel.app/'
  assert.equal(await page.locator('#publicLink').textContent(), root)
  const wa = new URL(await page.locator('#whatsapp').getAttribute('href'))
  assert.equal(wa.origin, 'https://wa.me')
  assert.ok(wa.searchParams.get('text').endsWith(root))
  assert.ok(!wa.href.includes('secreta') && !wa.href.includes('privado'))
  assert.ok(await page.locator('#shareDialog img').evaluate((e) => e.naturalWidth > 0))
  await page.keyboard.press('ArrowDown')
  assert.ok(await page.locator('#copyLink:focus').count())
  assert.ok(await page.evaluate(() => window.nexoraBack()))
  assert.ok(await page.locator('#share:focus').count())
  assert.equal(await page.locator('dialog[open]').count(), 0)
})

test('El teclado de TV escribe con flechas y OK, permite cancelar y abre resultados', async (t) => {
  const page = await openApp(t, {
    init: () => {
      window.tizen = {}
    },
  })
  const press = async (...keys) => {
    for (const key of keys) await page.keyboard.press(key)
  }
  await page.focus('.channel.selected')
  await press('ArrowLeft', 'ArrowUp', 'ArrowUp', 'Enter', 'Enter', 'Escape')
  assert.equal(await page.inputValue('#search'), '')
  await press('Enter', 'Enter', 'ArrowLeft', 'Enter')
  assert.equal(await page.inputValue('#search'), 'A')
  assert.ok(await page.locator('.channel:focus').count())
  await page.focus('#search')
  await press('Enter', 'ArrowRight', 'Enter')
  assert.equal(await page.inputValue('#search'), 'AB')
  assert.ok(await page.evaluate(() => window.nexoraBack()))
  assert.equal(await page.inputValue('#search'), 'A')
  assert.equal(await page.locator('dialog[open]').count(), 0)
})

test('País y región abre en Chile, los vecinos siguen por orden y los demás aparecen según la lista', async (t) => {
  const page = await openApp(t)
  await page.click('#places')
  const first = await page
    .locator('#options [data-place]')
    .evaluateAll((nodes) => nodes.slice(0, 7).map((n) => n.dataset.place))
  assert.deepEqual(first, ['CL', 'AR', 'BO', 'PE', 'UY', 'PY', 'BR'])
  assert.equal(await page.locator('#options :focus').getAttribute('data-place'), 'CL')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.match(await page.locator('#places').textContent(), /Bolivia/)
})

test('IPTV-org por país no consulta sin revisar y permite elegir señales en varias páginas', async (t) => {
  const page = await openApp(t)
  const url = 'https://iptv-org.github.io/iptv/countries/cl.m3u'
  let hits = 0
  await page.route(url, (route) => {
    hits++
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*' },
      body:
        '#EXTM3U\n' +
        Array.from(
          { length: 234 },
          (_, i) =>
            '#EXTINF:-1 ' +
            (i === 233 ? 'tvg-id="Prueba.is@SD"' : '') +
            ',Estación ' +
            i +
            '\nhttps://senal.invalid/' +
            i +
            '.m3u8',
        ).join('\n'),
    })
  })
  await page.goto(origin + '/listas.html#iptv-cl')
  assert.equal(await page.inputValue('#address'), url)
  await page.selectOption('#directory', 'PE')
  assert.equal(await page.inputValue('#defaultPlace'), 'PE')
  assert.match(await page.inputValue('#address'), /pe\.m3u$/)
  await page.selectOption('#directory', '')
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', '# install dependencies\\\nhttps\\://iptv-org.github.io')
    document
      .querySelector('#address')
      .dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      )
  })
  assert.equal(await page.inputValue('#title'), 'IPTV-org · Chile')
  assert.equal(await page.inputValue('#address'), url)
  assert.equal(hits, 0)
  await page.getByRole('button', { name: 'Revisar canales de Chile' }).click()
  await page.waitForSelector('#review li')
  assert.equal(hits, 1)
  assert.equal(await page.locator('#review li').count(), 40)
  assert.equal(await page.isDisabled('#authorized'), true)
  await page.click('#nextPage')
  await page.locator('#review input').first().check()
  await page.check('#authorized')
  await page.selectOption('#pickCountry', 'IS')
  await page.locator('#review input').first().check()
  assert.equal(await page.isDisabled('#saveList'), true)
  await page.check('#authorized')
  await page.click('#saveList')
  await page.click('#savedLists a')
  await page.waitForSelector('.channel.selected')
  assert.equal(await page.locator('.channel').count(), 2)
  await page.click('#places')
  assert.deepEqual(
    await page
      .locator('#options [data-place]')
      .evaluateAll((nodes) => nodes.slice(0, 2).map((n) => n.dataset.place)),
    ['CL', 'IS'],
  )
  await page.click('[data-place="IS"]')
  assert.equal(await page.locator('.channel strong').textContent(), 'Estación 233')
})
