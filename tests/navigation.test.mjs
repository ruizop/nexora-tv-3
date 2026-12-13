import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setupNavigation } from '../src/navigation.js'

// El DOM sintético permite simular las teclas sin el SDK de Samsung.
function remote(t, platform = {}) {
  const events = []
  const classes = new Set()
  classes.toggle = (name, value) => (value ? classes.add(name) : classes.delete(name))
  classes.remove = (name) => classes.delete(name)
  const doc = new EventTarget()
  doc.body = { classList: classes }
  doc.documentElement = {}
  globalThis.document = doc
  globalThis.window = { getComputedStyle: (el) => el, ...platform }

  function button(action, selected = false) {
    return {
      dataset: { action },
      getClientRects: () => [1],
      matches: (selector) => selector === 'button' || selected,
      focus() {
        doc.activeElement = this
      },
      click() {
        events.push(action)
      },
    }
  }
  const groups = {
    '#channels .channel': [button('canal 1', true), button('canal 2')],
    '#filters button': [button('todos', true), button('favoritos')],
    '#screen button': [button('play'), button('stop'), button('mute'), button('fullscreen')],
  }
  const [play, stop] = groups['#screen button']
  stop.hidden = true
  doc.querySelectorAll = (selector) => groups[selector]
  const nav = setupNavigation({
    onBack: () => {
      events.push('volver')
      return false
    },
    onMute: () => events.push('mute'),
    onFavorite: () => events.push('favorito'),
    onChannel: (delta) => events.push(delta),
    onFullscreen: (enabled) => events.push(enabled),
  })
  t.after(() => {
    nav.destroy()
    delete globalThis.document
    delete globalThis.window
  })
  function key(code, extra) {
    const event = new Event('keydown', { cancelable: true })
    Object.assign(event, typeof code === 'string' ? { key: code } : { keyCode: code }, extra)
    doc.dispatchEvent(event)
    return event.defaultPrevented
  }
  return { nav, key, events, classes, play, stop, focus: () => doc.activeElement.dataset.action }
}

test('Las flechas conectan filtros, canales y controles visibles sin activar la señal', (t) => {
  const { key, events, focus } = remote(t)
  assert.equal(focus(), 'canal 1')
  key(38)
  assert.equal(focus(), 'todos')
  key('ArrowRight')
  assert.equal(focus(), 'favoritos')
  key('ArrowDown')
  key('ArrowDown')
  assert.equal(focus(), 'canal 2')
  key('ArrowRight')
  assert.equal(focus(), 'play')
  key('ArrowRight')
  assert.equal(focus(), 'mute')
  key('ArrowLeft')
  key('ArrowLeft')
  assert.equal(focus(), 'canal 2')
  assert.deepEqual(events, [])
  key(13)
  key(13, { repeat: true })
  assert.deepEqual(events, ['canal 2'])
  assert.equal(key('Tab'), false)
  assert.equal(key('f', { ctrlKey: true }), false)
})

test('Tizen 5.5 gestiona códigos numéricos, teclas opcionales y cierre', (t) => {
  const registered = new Set()
  const tvinputdevice = {
    registerKey(name) {
      if (name === 'MediaPause') throw new Error('No disponible')
      registered.add(name)
    },
    unregisterKey: (name) => registered.delete(name),
  }
  const { nav, key, play, stop, events } = remote(t, { tizen: { tvinputdevice } })
  assert.ok(registered.has('ColorF2Yellow'))
  assert.ok(registered.has('MediaPlayPause'))
  key(415, { key: 'Unidentified' })
  play.hidden = true
  stop.hidden = false
  key(415)
  key(10252)
  key(427)
  key(428)
  key(405)
  key(404)
  key(10009)
  assert.deepEqual(events, ['play', 'stop', 1, -1, 'favorito', 'favorito', 'volver'])
  nav.destroy()
  assert.equal(registered.size, 0)
  assert.equal(key(427), false)
  assert.equal(window.nexoraBack, undefined)
})

test('Android retrocede primero del modo completo y después permite cerrar la app', (t) => {
  const { key, nav, events, classes } = remote(t, { NexoraAndroid: {} })
  key('f')
  assert.ok(nav.isFullscreen())
  assert.ok(classes.has('fullscreen'))
  key('ArrowUp')
  key('ArrowDown')
  assert.equal(window.nexoraBack(), true)
  assert.equal(nav.isFullscreen(), false)
  assert.equal(window.nexoraBack(), false)
  assert.deepEqual(events, [true, 1, -1, false, 'volver'])
})

test('La pantalla completa respeta el cierre nativo y funciona sin permiso de navegador', (t) => {
  const { key, events, classes } = remote(t)
  document.documentElement.requestFullscreen = () => {
    document.fullscreenElement = document.documentElement
  }
  key('f')
  assert.equal(document.fullscreenElement, document.documentElement)
  document.fullscreenElement = null
  document.dispatchEvent(new Event('fullscreenchange'))
  assert.ok(!classes.has('fullscreen'))
  document.documentElement.requestFullscreen = () => Promise.reject(new Error('No autorizado'))
  key('f')
  assert.ok(classes.has('fullscreen'))
  key('Escape')
  key('m')
  assert.deepEqual(events, [true, false, true, false, 'mute'])
})
