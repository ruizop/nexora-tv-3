// Comprobación opcional sobre el servidor local. Usa datos de las emisoras.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  proxy: process.env.HTTPS_PROXY
    ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' }
    : undefined,
})
try {
  const page = await browser.newPage()
  page.on('response', (r) => {
    if (r.status() >= 400 || process.env.VERBOSE)
      console.log(r.status(), new URL(r.url()).hostname, r.headers()['content-type'])
  })
  page.on('requestfailed', (r) => {
    const error = r.failure().errorText
    if (error !== 'net::ERR_ABORTED') console.warn(new URL(r.url()).hostname, error)
  })
  await page.goto('http://127.0.0.1:' + (process.env.PORT || 3000))
  const rows = page.locator('.channel')
  await rows.first().waitFor()
  for (const row of await rows.all()) {
    const name = await row.locator('strong').textContent()
    if (process.argv.length > 2 && !process.argv.slice(2).includes(await row.getAttribute('data-id')))
      continue
    await row.click()
    try {
      await page.waitForFunction(
        () => {
          const v = document.querySelector('video')
          return (
            document.querySelector('#frame').dataset.state === 'error' ||
            (document.querySelector('#frame').dataset.state === 'playing' &&
              v.videoWidth &&
              v.currentTime > 0 &&
              v.webkitAudioDecodedByteCount > 0)
          )
        },
        null,
        { timeout: 18000 },
      )
      if ((await page.locator('#frame').getAttribute('data-state')) === 'error') throw Error()
      console.log(name, await page.locator('video').evaluate((v) => [v.videoWidth, v.videoHeight]))
    } catch {
      console.error(name, await page.locator('#status').textContent())
      process.exitCode = 1
    }
    if (await page.locator('[data-action=stop]').count()) await page.locator('#transport').click()
  }
} finally {
  await browser.close()
}
