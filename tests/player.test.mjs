import { getEventListeners } from 'node:events'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPlayer } from '../src/player.js'

const first = { stream: 'https://canal.example/uno.m3u8' }
const second = { stream: 'https://canal.example/dos.m3u8' }

function simulate(t, platform = {}) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  global.window = Object.assign(new EventTarget(), {
    navigator: { onLine: true },
    innerWidth: 1280,
    innerHeight: 720,
    ...platform,
  })
  const attributes = new Map()
  global.document = Object.assign(new EventTarget(), {
    hidden: false,
    createElement: () => ({ style: {}, remove() {} }),
    documentElement: {
      setAttribute: (k, v) => attributes.set(k, v),
      removeAttribute: (k) => attributes.delete(k),
    },
  })
  const video = Object.assign(new EventTarget(), {
    canPlayType: () => 'maybe',
    play() {},
    pause() {},
    load() {},
    removeAttribute(key) {
      delete video[key]
    },
  })
  const container = {
    insertBefore() {},
    getBoundingClientRect: () => ({ left: 320, top: 80, width: 800, height: 450 }),
  }
  const states = []
  const player = createPlayer({ video, container, onState: (state) => states.push(state) })
  t.after(() => {
    player.destroy()
    delete global.window
    delete global.document
  })
  return { states, player, video, container, attributes, tick: (ms) => t.mock.timers.tick(ms) }
}

test('HLS nativo rechaza URL insegura y conserva el silencio al cambiar de canal', (t) => {
  const { states, player, video } = simulate(t)
  for (const stream of ['http://canal.example/live', 'https://a:b@canal.example', null]) {
    player.play({ stream })
    assert.equal(video.src, undefined)
    assert.equal(states.at(-1), 'error')
  }
  player.play(first)
  assert.equal(video.src, first.stream)
  assert.equal(player.toggleMute(), true)
  player.play(second)
  assert.equal(video.muted, true)
  assert.equal(video.src, second.stream)
  video.dispatchEvent(new Event('playing'))
  player.stop()
  assert.equal(video.src, undefined)
  assert.deepEqual(states.slice(-2), ['playing', 'stopped'])
})

test('Una interrupción repetida reintenta a 1, 2 y 4 segundos y después permite reiniciar', (t) => {
  const { player, states, video, tick } = simulate(t)
  player.play(first)
  for (const delay of [1000, 2000, 4000]) {
    video.dispatchEvent(new Event('error'))
    tick(delay - 1)
    assert.equal(states.at(-1), 'retrying')
    tick(1)
    assert.equal(states.at(-1), 'loading')
    video.dispatchEvent(new Event('playing'))
  }
  video.dispatchEvent(new Event('ended'))
  tick(90000)
  assert.equal(states.at(-1), 'error')
  player.play(first)
  assert.equal(states.at(-1), 'loading')
})

test('Un reloj detenido fuerza reconexión, volver a internet reanuda y detener cancela', (t) => {
  const { player, states, video, tick } = simulate(t)
  player.play(first)
  tick(20000)
  video.currentTime = 1
  video.dispatchEvent(new Event('timeupdate'))
  tick(24000)
  assert.equal(states.at(-1), 'playing')
  window.navigator.onLine = false
  video.dispatchEvent(new Event('timeupdate'))
  tick(1000)
  tick(120000)
  assert.equal(states.at(-1), 'retrying')
  window.navigator.onLine = true
  window.dispatchEvent(new Event('online'))
  assert.equal(states.at(-1), 'loading')
  video.dispatchEvent(new Event('error'))
  player.stop()
  tick(10000)
  assert.equal(states.at(-1), 'stopped')
})

test('AVPlay descarta callbacks de otra señal y ajusta la ventana a 1920 × 1080', (t) => {
  let listener, ready, rect
  let starts = 0
  const avplay = {
    open() {},
    setDisplayMethod() {},
    close() {},
    setDisplayRect(...args) {
      rect = args
    },
    setListener(callbacks) {
      listener = callbacks
    },
    prepareAsync(callback) {
      ready = callback
    },
    play() {
      starts++
    },
  }
  const saver = []
  const appcommon = {
    AppCommonScreenSaverState: { SCREEN_SAVER_OFF: 0, SCREEN_SAVER_ON: 1 },
    setScreenSaver: (value) => saver.push(value),
  }
  const { player, container, attributes, states, tick } = simulate(t, { webapis: { avplay, appcommon } })
  assert.equal(player.canMute, false)
  player.play(first)
  assert.equal(attributes.get('data-player'), 'tizen')
  assert.deepEqual(rect, [480, 120, 1200, 675])
  const stale = { ready, listener }
  player.play(second)
  stale.ready()
  stale.listener.onerror()
  ready()
  assert.equal(starts, 1)
  listener.oncurrentplaytime(300)
  assert.equal(states.at(-1), 'playing')
  container.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1280, height: 720 })
  player.resize()
  assert.deepEqual(rect, [0, 0, 1920, 1080])
  listener.onbufferingstart()
  assert.deepEqual(saver, [0, 1])
  tick(25000)
  assert.equal(states.at(-1), 'retrying')
  assert.equal(attributes.has('data-player'), false)
})

test('Media3 libera al ocultarse y solo acepta eventos del identificador vigente', (t) => {
  let id, rect, muted
  const bridge = {
    play(url, session) {
      id = session
    },
    resize(...args) {
      rect = args
    },
    stop() {},
    setMuted(value) {
      muted = value
    },
  }
  const { player, states, tick } = simulate(t, { NexoraAndroid: bridge })
  player.play(first)
  const stale = id
  player.toggleMute()
  assert.deepEqual(rect, [320, 80, 800, 450, 1280, 720])
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(window.nexoraAndroidState, undefined)
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  assert.ok(muted)
  assert.notEqual(id, stale)
  window.nexoraAndroidState(stale, 'error')
  window.nexoraAndroidState(id, 'playing')
  tick(60000)
  assert.deepEqual(states, ['loading', 'loading', 'playing'])
  window.nexoraAndroidState(id, 'loading')
  tick(25000)
  assert.equal(states.at(-1), 'retrying')
})

test('Hls.js no insiste ante una restricción del emisor', async (t) => {
  let emit
  class Hls {
    static Events = { ERROR: 'error' }
    static isSupported() {
      return true
    }
    on(key, callback) {
      emit = callback
    }
    loadSource() {}
    attachMedia() {}
    destroy() {}
  }
  const { player, states, tick } = simulate(t, { Hls, MediaSource: {} })
  player.play(first)
  await Promise.resolve()
  emit('error', { fatal: true, response: { code: 403 } })
  tick(60000)
  assert.deepEqual(states, ['loading', 'error'])
})

test('120 cambios de canal mantienen un motor HLS y liberan sus escuchas al detener', async (t) => {
  let active = 0
  let peak = 0
  let starts = 0
  let config
  class Hls {
    static Events = { ERROR: 'error' }
    static isSupported() {
      return true
    }
    constructor(options) {
      config = options
      starts++
      peak = Math.max(peak, ++active)
    }
    on() {}
    loadSource() {}
    attachMedia() {}
    destroy() {
      active--
    }
  }
  const { player, video, states, tick } = simulate(t, { Hls, MediaSource: {} })
  for (let i = 0; i < 120; i++) {
    const channel = i % 2 ? second : first
    player.play(channel)
    player.play(channel)
    await Promise.resolve()
    assert.equal(getEventListeners(video, 'timeupdate').length, 1)
    assert.equal(active, 1)
  }
  assert.equal(starts, 120)
  assert.equal(peak, 1)
  assert.equal(config.maxMaxBufferLength, 16)
  assert.equal(config.maxBufferSize, 5 * 1024 * 1024)
  assert.equal(config.backBufferLength, 0)
  player.stop()
  tick(60000)
  assert.equal(states.at(-1), 'stopped')
  assert.equal(active, 0)
  for (const key of ['waiting', 'playing', 'timeupdate', 'error', 'ended']) {
    assert.equal(getEventListeners(video, key).length, 0)
  }
})

test('Cambiar entre carga y reproducción sin avance no evita el plazo de recuperación', (t) => {
  const { player, states, video, tick } = simulate(t)
  player.play(first)
  video.dispatchEvent(new Event('playing'))
  for (let i = 0; i < 4; i++) {
    tick(5000)
    video.dispatchEvent(new Event('waiting'))
    video.dispatchEvent(new Event('playing'))
  }
  tick(5000)
  assert.equal(states.at(-1), 'retrying')
  tick(1000)
  assert.equal(states.at(-1), 'loading')
})

test('Una descarga colgada de Hls.js se libera y se puede volver a solicitar', async (t) => {
  const { player, states, video, tick } = simulate(t, { MediaSource: {} })
  video.canPlayType = () => ''
  const requests = []
  document.head = { appendChild: (script) => requests.push(script) }
  player.play(first)
  player.play(second)
  assert.equal(requests.length, 1)
  tick(12000)
  await Promise.resolve()
  assert.equal(requests[0].onload, null)
  assert.equal(states.at(-1), 'retrying')
  tick(1000)
  assert.equal(requests.length, 2)
  player.stop()
  requests[1].onerror()
  await Promise.resolve()
  assert.equal(states.at(-1), 'stopped')
})
