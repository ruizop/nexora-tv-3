import { createTVKeyboard } from './tv-keyboard.js'
// En algunos mandos de Samsung event.key llega como "Unidentified".
const tvKeys = {
  19: 'MediaPause',
  404: 'ColorF1Green',
  405: 'ColorF2Yellow',
  413: 'MediaStop',
  415: 'MediaPlay',
  427: 'ChannelUp',
  428: 'ChannelDown',
  10252: 'MediaPlayPause',
}
const codes = {
  ...tvKeys,
  8: 'Backspace',
  13: 'Enter',
  27: 'Escape',
  32: ' ',
  33: 'PageUp',
  34: 'PageDown',
  37: 'ArrowLeft',
  38: 'ArrowUp',
  39: 'ArrowRight',
  40: 'ArrowDown',
  461: 'Back',
  10009: 'Back',
}

function registerRemote(input) {
  const registered = []
  if (input) {
    for (const key of [...Object.values(tvKeys), ...'0123456789']) {
      try {
        input.registerKey(key)
        registered.push(key)
      } catch (_) {
        /* El modelo puede no incluir esta tecla. */
      }
    }
  }
  return () => {
    for (const key of registered) {
      try {
        input.unregisterKey(key)
      } catch (_) {
        /* App en cierre. */
      }
    }
  }
}

function buttons(selector) {
  return Array.from(document.querySelectorAll(selector)).filter(
    (button) =>
      !button.disabled &&
      !button.hidden &&
      button.getClientRects().length &&
      window.getComputedStyle(button).visibility !== 'hidden',
  )
}

function preferred(items) {
  return (
    items.find((el) => el.matches('.selected, [aria-pressed="true"], [aria-selected="true"]')) ||
    items[0]
  )
}

function transport(items) {
  return items.find((el) => ['play', 'stop'].includes(el.dataset.action)) || items[0]
}

function focus(button) {
  if (button) button.focus()
}

// En TV el contenedor ya ocupa la pantalla. En web CSS sigue funcionando
// aunque el navegador deniegue la API por permisos o falta de gesto.
function browserFullscreen(enabled) {
  if (window.tizen || window.NexoraAndroid) return
  const root = document.documentElement
  const current = document.fullscreenElement || document.webkitFullscreenElement
  try {
    let pending
    if (enabled && !current) {
      const request = root.requestFullscreen || root.webkitRequestFullscreen
      if (request) pending = request.call(root)
    } else if (!enabled && current === root) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen
      if (exit) pending = exit.call(document)
    }
    if (pending) pending.catch(() => {})
  } catch (_) {
    /* API opcional en navegadores antiguos. */
  }
}

export function setupNavigation({
  share,
  search,
  dial,
  topics,
  placeButton,
  picker,
  listsButton,
  onBack,
  onChannel,
  onFavorite,
  onFullscreen,
  onMute,
}) {
  const unregister = registerRemote(window.tizen && window.tizen.tvinputdevice)
  const classes = document.body.classList
  const filters = () => buttons('#filters button')
  const channels = () => buttons('#channels .channel')
  const controls = () => buttons('#screen button')
  const previousBack = window.nexoraBack
  let fullscreen = false
  const keyboard = createTVKeyboard(search, focusActive)
  let lastChannel

  function focusActive() {
    focus(fullscreen ? transport(controls()) : preferred(channels()) || preferred(filters()))
  }

  function setFullscreen(enabled) {
    if (fullscreen === enabled) return
    fullscreen = enabled
    classes.toggle('fullscreen', enabled)
    browserFullscreen(enabled)
    onFullscreen(enabled)
    focusActive()
  }

  function syncFullscreen() {
    const current = document.fullscreenElement || document.webkitFullscreenElement
    if (!current) setFullscreen(false)
    else if (!fullscreen) browserFullscreen(false) // Solicitud resuelta después de salir.
  }

  function back() {
    if (share?.close() || keyboard?.close()) return true
    if (dial?.cancel()) return true
    if (topics?.open) {
      picker.back()
      return true
    }
    if (!fullscreen) return onBack() !== false
    setFullscreen(false)
    return true
  }

  function move(key) {
    const active = document.activeElement
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    const step = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
    if (fullscreen && vertical) {
      onChannel(-step)
      return
    }

    // Evita medir hasta 417 elementos por pulsación en televisores antiguos.
    if (!fullscreen && vertical && active?.classList?.contains('channel')) {
      const next = step === 1 ? active.nextElementSibling : active.previousElementSibling
      if (next) {
        focus(next)
        return
      }
    }
    const list = fullscreen ? [] : channels()
    const tabs = fullscreen ? [] : filters()
    const player = controls()
    if (listsButton && active === listsButton) {
      if (key === 'ArrowDown') focus(search || placeButton || preferred(tabs))
    } else if (placeButton && active === placeButton) {
      if (key === 'ArrowDown') focus(preferred(tabs))
      if (key === 'ArrowUp') focus(search || (listsButton && !listsButton.hidden && listsButton))
    } else if (list.includes(active)) {
      if (key === 'ArrowRight') {
        lastChannel = active
        focus(transport(player))
      } else if (key === 'ArrowLeft' || (key === 'ArrowUp' && active === list[0])) {
        focus(preferred(tabs))
      } else if (vertical) {
        focus(list[list.indexOf(active) + step])
      }
    } else if (tabs.includes(active)) {
      if (key === 'ArrowUp' && placeButton) focus(placeButton)
      else if (key === 'ArrowUp' && listsButton && !listsButton.hidden) focus(listsButton)
      else if (key === 'ArrowDown') focus(preferred(list) || transport(player))
      else if (key === 'ArrowRight' && active === tabs[tabs.length - 1]) focus(transport(player))
      else if (!vertical) focus(tabs[tabs.indexOf(active) + step])
    } else if (player.includes(active)) {
      const next = player[player.indexOf(active) + step]
      if (!vertical && !next && step < 0 && !fullscreen) {
        focus(list.includes(lastChannel) ? lastChannel : preferred(list) || preferred(tabs))
      } else {
        focus(vertical && step < 0 ? transport(player) : next)
      }
    } else {
      focusActive()
    }
  }

  function handleKey(event) {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey) return
    let key = codes[event.keyCode] || event.key || ''
    if (share?.handle(key, event) || keyboard?.handle(key, event)) return
    if (topics?.open) {
      const options = buttons('#topics button')
      const i = options.indexOf(document.activeElement)
      if (key === 'ArrowLeft') back()
      else if (key === 'ArrowRight') {
        if (
          !event.repeat &&
          ['LATAM', 'Regional', 'CARIB', 'CENAMER', 'SOUTHAM', 'WORLD'].includes(
            options[i]?.dataset.place,
          ) &&
          !options[i].hasAttribute('aria-pressed')
        )
          options[i].click()
      } else if (['ArrowUp', 'ArrowDown'].includes(key)) {
        const step = ['ArrowUp', 'ArrowLeft'].includes(key) ? -1 : 1
        focus(options[(i + options.length + step) % options.length])
      } else if (['Back', 'GoBack', 'Backspace', 'Return', 'Escape'].includes(key)) back()
      else if (['Enter', 'Select', 'OK', ' '].includes(key)) {
        if (!event.repeat) options[i]?.click()
      } else return
      event.preventDefault()
      return
    }
    if (search && document.activeElement === search) {
      if (key === 'ArrowDown') focus(placeButton)
      else if (key === 'ArrowUp' && listsButton && !listsButton.hidden) focus(listsButton)
      else if (['Enter', 'OK', 'Select'].includes(key)) {
        if (keyboard && !event.repeat) keyboard.open()
        else if (!event.repeat) focusActive()
      } else if (['Back', 'GoBack', 'Return', 'Escape'].includes(key)) back()
      else return // Texto, espacio, retroceso y atajos propios del campo.
      event.preventDefault()
      classes.add('remote-focus')
      return
    }
    if (search && key === '/' && !fullscreen) {
      event.preventDefault()
      search.focus()
      return
    }
    if (event.keyCode >= 48 && event.keyCode <= 57 && !event.shiftKey)
      key = String(event.keyCode - 48)
    if (event.keyCode >= 96 && event.keyCode <= 105) key = String(event.keyCode - 96)
    if (dial?.handle(key, event.repeat)) {
      event.preventDefault()
      return
    }
    if (key.length === 1) key = key.toLowerCase()
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
      event.preventDefault()
      classes.add('remote-focus')
      move(key)
      return
    }
    let action
    switch (key) {
      case 'Enter':
      case 'OK':
      case ' ':
      case 'Select':
        action = () => {
          if (!document.activeElement || !document.activeElement.matches('button')) focusActive()
          if (document.activeElement && document.activeElement.matches('button'))
            document.activeElement.click()
        }
        break
      case 'MediaPlay':
      case 'MediaPlayPause':
      case 'MediaPause':
      case 'MediaStop':
        action = () => {
          const target =
            key === 'MediaPlayPause' ? ['play', 'stop'] : [key === 'MediaPlay' ? 'play' : 'stop']
          const button = controls().find((el) => target.includes(el.dataset.action))
          if (button) button.click()
        }
        break
      case 'ChannelUp':
      case 'PageUp':
        action = () => onChannel(1)
        break
      case 'ChannelDown':
      case 'PageDown':
        action = () => onChannel(-1)
        break
      case 'ColorF1Green':
      case 'ColorF2Yellow':
      case 'a':
        action = onFavorite
        break
      case 'm':
        action = onMute
        break
      case 'f':
        action = () => setFullscreen(!fullscreen)
        break
      case 'Escape':
      case 'Backspace':
      case 'Back':
      case 'GoBack':
      case 'Return':
        action = back
        break
      default:
        return
    }
    event.preventDefault()
    classes.add('remote-focus')
    if (!event.repeat) action()
  }

  function pointer() {
    classes.remove('remote-focus')
  }
  const pointerEvent = window.PointerEvent ? 'pointerdown' : 'mousedown'
  window.nexoraBack = back
  document.addEventListener('keydown', handleKey)
  document.addEventListener(pointerEvent, pointer)
  document.addEventListener('fullscreenchange', syncFullscreen)
  document.addEventListener('webkitfullscreenchange', syncFullscreen)
  focusActive()

  return {
    setFullscreen,
    isFullscreen: () => fullscreen,
    focusActive,
    destroy() {
      document.removeEventListener('keydown', handleKey)
      document.removeEventListener(pointerEvent, pointer)
      document.removeEventListener('fullscreenchange', syncFullscreen)
      document.removeEventListener('webkitfullscreenchange', syncFullscreen)
      if (previousBack === undefined) delete window.nexoraBack
      else window.nexoraBack = previousBack
      unregister()
      setFullscreen(false)
      pointer()
    },
  }
}
