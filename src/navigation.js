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
    for (const key of Object.values(tvKeys)) {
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
  topics,
  genreButton,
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
    if (topics?.open) {
      topics.close()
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

    const list = fullscreen ? [] : channels()
    const tabs = fullscreen ? [] : filters()
    const player = controls()
    if (listsButton && active === listsButton) {
      if (key === 'ArrowDown') focus(genreButton || preferred(tabs))
    } else if (genreButton && active === genreButton) {
      if (key === 'ArrowDown') focus(preferred(tabs))
      if (key === 'ArrowUp' && listsButton && !listsButton.hidden) focus(listsButton)
    } else if (list.includes(active)) {
      const rect=active.getBoundingClientRect()
      const candidates=list.filter(el=>el!==active).map(el=>{const r=el.getBoundingClientRect();const dx=r.left-rect.left,dy=r.top-rect.top;return {el,dx,dy}})
      const next=candidates.filter(p=>vertical ? p.dy*step>5 : p.dx*step>5).sort((a,b)=>(vertical?Math.abs(a.dy)+Math.abs(a.dx)*3:Math.abs(a.dx)+Math.abs(a.dy)*3)-(vertical?Math.abs(b.dy)+Math.abs(b.dx)*3:Math.abs(b.dx)+Math.abs(b.dy)*3))[0]
      if(next) focus(next.el)
      else if(key==='ArrowLeft'||key==='ArrowUp') focus(preferred(tabs))
      else if(key==='ArrowRight'){lastChannel=active;focus(transport(player))}
    } else if (tabs.includes(active)) {
      if(key==='ArrowUp') focus(tabs[tabs.indexOf(active)-1]||genreButton)
      else if(key==='ArrowDown') focus(tabs[tabs.indexOf(active)+1]||preferred(list))
      else if(key==='ArrowRight') focus(preferred(list)||transport(player))
      else if(key==='ArrowLeft') focus(genreButton)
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
    let key = codes[event.keyCode || event.which] || ({MediaChannelUp:'ChannelUp',MediaChannelDown:'ChannelDown',Accept:'Enter','+':'ChannelUp','-':'ChannelDown'}[event.key] || event.key || '')
    if (topics?.open) {
      const options = buttons('#topics button')
      const i = options.indexOf(document.activeElement)
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) {
        const step = ['ArrowUp', 'ArrowLeft'].includes(key) ? -1 : 1
        focus(options[(i + options.length + step) % options.length])
      } else if (['Back', 'GoBack', 'Backspace', 'Return', 'Escape'].includes(key)) back()
      else if (['Enter', 'Select', 'OK', ' '].includes(key)) options[i]?.click()
      else return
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
  window.addEventListener ? window.addEventListener('keydown', handleKey, true) : document.addEventListener('keydown', handleKey)
  document.addEventListener(pointerEvent, pointer)
  document.addEventListener('fullscreenchange', syncFullscreen)
  document.addEventListener('webkitfullscreenchange', syncFullscreen)
  focusActive()

  return {
    setFullscreen,
    isFullscreen: () => fullscreen,
    focusActive,
    destroy() {
      window.removeEventListener ? window.removeEventListener('keydown', handleKey, true) : document.removeEventListener('keydown', handleKey)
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
