// Ensayo de la interfaz y del ciclo de vida del lanzador Linux.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const proc = spawn('./out/prueba', [], { cwd: new URL('.', import.meta.url) })
const exited = once(proc, 'exit')
let browser
try {
  const [line] = await once(proc.stdout, 'data')
  const home = line.toString().trim()
  assert.equal(home, 'http://127.0.0.1:38726/inicio.html')
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(home)
  await page.evaluate(() => document.fonts.ready)
  const version = await page.evaluate(async () => (await fetch('/version.json')).json())
  assert.ok((await page.locator('main p').textContent()).includes(version.serial))
  await page.screenshot({ path: 'desktop/out/Inicio-Nexora-TV.png' })
  await page.keyboard.press('Enter')
  await page.locator('.channel.selected').waitFor()
  assert.ok((await page.locator('.channel').count()) > 90)
  await page.click('.desktop-home')
  await page.locator('[href="listas.html"]').click()
  await page.click('#sample')
  await page.check('#authorized')
  await page.click('#saveList')
  await page.locator('#savedLists a').click()
  await page.locator('.channel').first().waitFor()
  assert.equal(await page.locator('.channel').count(), 2)
  await page.click('.desktop-home')
  await page.locator('[href="manual.html"]').click()
  await page.locator('h1').first().waitFor()
  await page.click('.desktop-home')
  for (const size of [
    { width: 1024, height: 600 },
    { width: 1440, height: 900 },
    { width: 390, height: 840 },
  ]) {
    await page.setViewportSize(size)
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('nav a:last-child').getBoundingClientRect().bottom <= innerHeight,
      ),
    )
  }
  page.once('dialog', (d) => d.accept())
  await page.click('#exit')
  await page.getByText('Nexora TV se cerró.').waitFor()
  assert.equal((await exited)[0], 0)
  assert.deepEqual(errors, [])
  console.log('Inicio, navegación, listas, manual y salida correctos.')
} finally {
  if (proc.exitCode === null) proc.kill()
  await browser?.close()
}
