// Uso: node scripts/estabilidad.mjs 300 tvn3 tvu > estabilidad.json
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const [duration, ...ids] = process.argv.slice(2)
const seconds = Number(duration)
if (!Number.isSafeInteger(seconds) || seconds < 5 || !ids.length || ids.some(id => !/^[a-z0-9-]+$/.test(id))) {
  console.error('Uso: node scripts/estabilidad.mjs SEGUNDOS ID [ID ...] (mínimo 5 segundos por canal)')
  process.exit(2)
}
const server = 'http://127.0.0.1:' + (process.env.PORT || 3000)
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } : undefined,
})
const report = { chromium: browser.version(), secondsPerChannel: seconds, results: [] }
const round = n => Math.round(n * 100) / 100

async function measure(id) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const result = { id, startedAt: new Date().toISOString(), stable: false, failedRequests: 0, httpErrors: {}, jsErrors: 0 }
  page.on('pageerror', () => result.jsErrors++)
  page.on('requestfailed', req => {
    if (req.failure()?.errorText !== 'net::ERR_ABORTED') result.failedRequests++
  })
  page.on('response', res => {
    if (res.status() >= 400) result.httpErrors[res.status()] = (result.httpErrors[res.status()] || 0) + 1
  })
  try {
    await page.goto(server)
    await page.locator('.channel').first().waitFor()
    const row = page.locator('.channel[data-id="' + id + '"]')
    if (await row.count() !== 1) return { ...result, error: 'ID ausente del catálogo' }
    result.name = await row.locator('strong').textContent()
    const cdp = await page.context().newCDPSession(page)
    await page.evaluate(() => {
      const frame = document.querySelector('#frame')
      window.diagnostics = { retries: 0, waits: 0 }
      new MutationObserver(() => {
        if (frame.dataset.state === 'retrying') window.diagnostics.retries++
      }).observe(frame, { attributes: true, attributeFilter: ['data-state'] })
      document.querySelector('video').addEventListener('waiting', () => window.diagnostics.waits++)
    })
    async function sample() {
      return page.evaluate(() => {
        const v = document.querySelector('video')
        const quality = v.getVideoPlaybackQuality()
        return {
          ...window.diagnostics, state: document.querySelector('#frame').dataset.state,
          time: v.currentTime, frames: quality.totalVideoFrames - quality.droppedVideoFrames,
          dropped: quality.droppedVideoFrames, audio: v.webkitAudioDecodedByteCount,
          size: [v.videoWidth, v.videoHeight],
        }
      })
    }
    const click = performance.now()
    await row.click()
    let last
    while (true) {
      last = await sample()
      if (last.state === 'playing' && last.time > 0 && last.frames > 0 && last.audio > 0) break
      if (last.state === 'error' || performance.now() - click >= 30000) {
        return { ...result, error: 'Sin inicio audiovisual en 30 s o error del reproductor', last }
      }
      await sleep(250)
    }
    const start = performance.now()
    const heap = async () => round((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576)
    const initial = await heap()
    Object.assign(result, {
      startupSec: round((start - click) / 1000), resolution: last.size,
      observedSec: 0, activeSec: 0, mediaAdvanceSec: 0, frames: 0, dropped: 0,
      audioDecodedBytes: 0, stalls: [], longestStallSec: 0,
      heapMiB: { initial, peak: initial, final: initial },
    })
    console.error(id, 'Inicio audiovisual', result.startupSec, 's')
    let previous = 0, stalledAt = null, nextLog = 30
    function endStall(at) {
      if (stalledAt === null) return
      const length = round(at - stalledAt)
      result.longestStallSec = Math.max(result.longestStallSec, length)
      if (length >= 3) result.stalls.push({ atSec: round(stalledAt), durationSec: length })
      stalledAt = null
    }
    while (previous < seconds) {
      await sleep(Math.min(1000, (seconds - previous) * 1000))
      const now = await sample()
      const elapsed = (performance.now() - start) / 1000
      const delta = metric => Math.max(0, now[metric] - last[metric])
      const secondsAdvanced = delta('time')
      if (now.state === 'playing' && secondsAdvanced > 0 && delta('frames') > 0 && delta('audio') > 0) {
        result.activeSec += elapsed - previous
        endStall(previous)
      } else if (stalledAt === null) stalledAt = previous
      result.frames += delta('frames')
      result.dropped += delta('dropped')
      result.audioDecodedBytes += delta('audio')
      result.mediaAdvanceSec += secondsAdvanced
      result.heapMiB.final = await heap()
      result.heapMiB.peak = Math.max(result.heapMiB.peak, result.heapMiB.final)
      previous = elapsed
      last = now
      if (elapsed >= nextLog) {
        console.error(id, round(elapsed), 's, activos', round(result.activeSec), 's, reintentos', last.retries)
        nextLog += 30
      }
      if (now.state === 'error') break
    }
    endStall(previous)
    result.observedSec = round(previous)
    result.activeSec = round(result.activeSec)
    result.mediaAdvanceSec = round(result.mediaAdvanceSec)
    result.activePercent = round(100 * result.activeSec / previous)
    result.retries = last.retries
    result.waitingEvents = last.waits
    result.finalState = last.state
    result.stable = previous >= seconds && last.state === 'playing' && result.activePercent >= 98 &&
      !result.stalls.length && !result.retries && !result.jsErrors
    return result
  } catch (error) {
    return { ...result, error: error.name }
  } finally {
    await page.close()
  }
}

try {
  for (const id of ids) {
    const result = await measure(id)
    report.results.push(result)
    if (!result.stable) process.exitCode = 1
  }
  console.log(JSON.stringify(report, null, 2))
} finally {
  await browser.close()
}
