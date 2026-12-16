import { collections } from './colecciones.js'
import { createPlayer } from './player.js'
import { fetchList, listURL, parseList, maxBytes, maxChannels } from './playlists.js'

const vaultId = 'nexora.private.v1'
const limitsId = 'nexora.private.limits.v1'
const encoder = new TextEncoder()

function encode(bytes) {
  let data = ''
  for (let i = 0; i < bytes.length; i += 8192)
    data += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(data)
}

function decode(data) {
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
}

async function derive(pin, salt) {
  if (!/^\d{6}$/.test(pin)) throw Error('Se requieren seis dígitos.')
  const input = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256' },
    input,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

// El PIN nunca se guarda. Cada escritura usa un IV independiente con la misma clave.
export async function encryptLists({ key, salt }, lists) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(JSON.stringify(lists)),
  )
  return JSON.stringify({ salt: encode(salt), iv: encode(iv), data: encode(new Uint8Array(data)) })
}

export async function openLists(pin, record) {
  const saved = record === null ? null : JSON.parse(record)
  if (!saved && record !== null) throw Error('Registro inválido.')
  const salt = saved ? decode(saved.salt) : crypto.getRandomValues(new Uint8Array(16))
  const key = await derive(pin, salt)
  if (!saved) return { key, salt, lists: [] }
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: decode(saved.iv) },
    key,
    decode(saved.data),
  )
  const lists = JSON.parse(new TextDecoder().decode(plain))
  return { key, salt, lists }
}

export function nextFailure(previous, now) {
  if (previous.until > now) return previous
  const failures = previous.failures + 1
  return failures >= 5 ? { failures: 0, until: now + 60000 } : { failures, until: 0 }
}

function start() {
  const el = (id) => document.getElementById(id)
  const feedback = (text) => {
    el('alert').textContent = text
  }
  let session, player, countdown, record
  let download, pending
  let generation = 0
  let busy = false

  function limits() {
    return JSON.parse(localStorage.getItem(limitsId) || '{"failures":0,"until":0}')
  }

  function showGate() {
    clearTimeout(countdown)
    try {
      const isNew = localStorage.getItem(vaultId) === null
      el('signup').hidden = !isNew
      el('adult').required = el('confirmPin').required = isNew
      el('accessTitle').textContent = isNew ? 'Crea tu PIN' : 'Ingresa tu PIN'
      el('unlock').textContent = isNew ? 'Crear y entrar' : 'Desbloquear'
      const remaining = Math.ceil((limits().until - Date.now()) / 1000)
      el('unlock').disabled = remaining > 0
      if (remaining > 0) {
        feedback('Demasiados intentos. Espera ' + remaining + ' segundos.')
        countdown = setTimeout(showGate, 1000)
      } else feedback('')
    } catch {
      el('unlock').disabled = true
      feedback('No se puede acceder al almacenamiento de este navegador.')
    }
  }

  function lock() {
    // Invalida también los descifrados y lecturas de archivos todavía en curso.
    generation++
    session = record = null
    busy = false
    el('vault').hidden = true
    el('collections').textContent = ''
    el('total').textContent = ''
    el('gate').hidden = false
    if (player) player.destroy()
    player = null
    if (document.fullscreenElement && document.exitFullscreen)
      document.exitFullscreen().catch(() => {})
    el('lists').textContent = ''
    el('now').textContent = 'Reproductor'
    el('status').textContent = 'Selecciona un canal de una lista privada.'
    el('controls').hidden = true
    el('mute').textContent = 'Silenciar'
    el('notice').textContent = ''
    download?.abort()
    download = null
    setSource(false)
    el('access').reset()
    showGate()
  }

  function createViewer() {
    const video = el('video')
    el('full').hidden = !video.requestFullscreen && !video.webkitEnterFullscreen
    return createPlayer({
      video,
      container: el('screen'),
      onState(state, detail) {
        el('controls').hidden = state === 'stopped' || state === 'error'
        el('status').textContent =
          detail || (state === 'playing' ? 'En vivo' : 'Reproducción detenida.')
      },
    })
  }

  el('access').onsubmit = async (event) => {
    event.preventDefault()
    if (el('unlock').disabled || document.hidden || session) return
    const id = generation
    const pin = el('pin').value
    const isNew = !el('signup').hidden
    if (isNew && (pin !== el('confirmPin').value || !el('adult').checked)) {
      feedback('Confirma tu edad y escribe el mismo PIN en ambos campos.')
      return
    }
    el('access').reset()
    el('unlock').disabled = true
    feedback('Comprobando…')
    try {
      const stored = localStorage.getItem(vaultId)
      if (isNew !== (stored === null) || limits().until > Date.now()) return lock()
      let unlocked
      try {
        unlocked = await openLists(pin, stored)
      } catch {
        if (id !== generation) return
        const result = nextFailure(limits(), Date.now())
        localStorage.setItem(limitsId, JSON.stringify(result))
        showGate()
        if (!result.until)
          feedback(
            'PIN incorrecto o datos dañados. Intentos restantes: ' + (5 - result.failures) + '.',
          )
        return
      }
      const encrypted = isNew ? await encryptLists(unlocked, []) : stored
      if (id !== generation || document.hidden) return
      if (localStorage.getItem(vaultId) !== stored || limits().until > Date.now()) return lock()
      if (isNew) localStorage.setItem(vaultId, encrypted)
      localStorage.removeItem(limitsId)
      session = unlocked
      record = encrypted
      player = createViewer()
      showCollections()
      render()
      el('gate').hidden = true
      el('vault').hidden = false
      el('lock').focus()
    } catch {
      lock()
      feedback('No se pudo abrir el área privada. Comprueba los permisos del navegador.')
    }
  }

  async function edit(change) {
    if (busy || !session) return
    const id = generation
    setBusy(true)
    el('notice').textContent = 'Guardando…'
    try {
      const { lists, message } = await change(session.lists)
      if (id !== generation) return
      const encrypted = await encryptLists(session, lists)
      if (id !== generation || document.hidden) return
      if (localStorage.getItem(vaultId) !== record) return lock()
      localStorage.setItem(vaultId, encrypted)
      record = encrypted
      session.lists = lists
      setSource(false)
      render()
      el('lists').querySelector('.play')?.focus()
      el('notice').textContent = message
    } catch (error) {
      if (id === generation)
        el('notice').textContent =
          error instanceof DOMException
            ? 'No se pudo guardar. Comprueba el archivo y el espacio disponible.'
            : error.message
    } finally {
      if (id === generation) setBusy(false)
    }
  }

  function setBusy(value) {
    busy = value
    for (const id of ['importList', 'accept', 'cancel', 'fromFile', 'fromURL', 'authorized'])
      el(id).disabled = value
    el('privateURL').disabled = value || el('remoteSource').hidden
    el('file').disabled = value || el('localSource').hidden
  }

  function setSource(remote) {
    pending = null
    el('review').textContent = ''
    el('reviewTitle').textContent = ''
    el('notice').textContent = ''
    el('confirmation').hidden = true
    el('upload').hidden = false
    el('upload').reset()
    el('fromFile').setAttribute('aria-pressed', String(!remote))
    el('fromURL').setAttribute('aria-pressed', String(remote))
    el('localSource').hidden = remote
    el('remoteSource').hidden = !remote
    el('privateURL').required = remote
    el('file').required = !remote
    el('importList').textContent = remote ? 'Revisar lista' : 'Importar lista'
    setBusy(false)
  }

  el('fromFile').onclick = () => setSource(false)
  el('fromURL').onclick = () => setSource(true)
  el('jump').onclick = () => {
    const first = el('lists').querySelector('.play')
    const source = el('remoteSource').hidden ? 'fromFile' : 'fromURL'
    const target = first || (pending ? el('review') : el(source))
    if (!target.disabled) target.focus()
    el('privateTitle').scrollIntoView({ block: 'start' })
  }

  function addList(lists, name, { channels, skipped }) {
    if (lists.reduce((count, list) => count + list.channels.length, channels.length) > maxChannels)
      throw Error('El máximo es de 200 canales privados. Quita una lista antes de continuar.')
    const label = name
      .replace(/\.[^.]+$/, '')
      .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '')
      .slice(0, 48)
    return {
      lists: [...lists, { name: label || 'Lista privada', channels }],
      message: 'Canales guardados: ' + channels.length + '. Omitidos: ' + skipped + '.',
    }
  }

  async function reviewURL() {
    const id = generation
    setBusy(true)
    el('notice').textContent = 'Leyendo la lista…'
    try {
      const url = new URL(listURL(el('privateURL').value))
      if (url.search) throw Error('Usa un enlace sin parámetros ni claves.')
      download = new AbortController()
      const text = await fetchList(url.href, download)
      if (id !== generation || document.hidden) return
      const parsed = parseList(text)
      let name = url.pathname.split('/').pop()
      try {
        name = decodeURIComponent(name)
      } catch {
        /* El nombre puede contener un signo de porcentaje literal. */
      }
      pending = addList(session.lists, name, parsed)
      const review = el('review')
      review.textContent = ''
      for (const channel of parsed.channels) {
        const item = document.createElement('li')
        item.textContent = channel.name
        const host = document.createElement('small')
        host.textContent = new URL(channel.stream).hostname
        item.append(host)
        review.append(item)
      }
      el('privateURL').value = ''
      el('reviewTitle').textContent =
        'Canales válidos: ' + parsed.channels.length + ' · Omitidos: ' + parsed.skipped
      el('notice').textContent = ''
      el('upload').hidden = true
      el('confirmation').hidden = false
      review.focus()
    } catch (error) {
      if (id === generation) el('notice').textContent = error.message
    } finally {
      if (id === generation) {
        download = null
        setBusy(false)
      }
    }
  }

  el('cancel').onclick = () => {
    setSource(true)
    el('privateURL').focus()
  }
  el('accept').onclick = () => {
    if (pending && session) edit(() => pending)
  }
  el('upload').onsubmit = (event) => {
    event.preventDefault()
    if (!session || busy || !el('authorized').checked || document.hidden) return
    if (!el('remoteSource').hidden) return reviewURL()
    const file = el('file').files[0]
    if (!file) return
    edit(async (lists) => {
      if (file.size > maxBytes) throw Error('El archivo supera 1 MB.')
      return addList(lists, file.name, parseList(await file.text()))
    })
  }

  function showCollections() {
    const root = el('collections')
    root.textContent = ''
    const count = collections.reduce((total, c) => total + c.films.length, 0)
    const catalogs = collections
      .filter((c) => c.catalogs)
      .reduce((total, c) => total + c.films.length, 0)
    el('total').textContent = count - catalogs + ' obras · ' + catalogs + ' catálogos'
    const glyphs = [
      'M12 20C3 14 2 11 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 3-1 6-10 12Z',
      'M14 2C-3 2 0 24 14 21c4-1 6-3 7-6A9 9 0 0 1 14 2ZM19 3v6m-3-3h6',
      'M3 4h18v16H3zM8 4v16M16 4v16M3 9h5m8 0h5M3 15h5m8 0h5',
      'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
    ]
    for (const [i, collection] of collections.entries()) {
      const group = document.createElement('details')
      const label = document.createElement('summary')
      label.innerHTML =
        '<svg aria-hidden="true" viewBox="0 0 24 24" class="glyph"><path d="' +
        glyphs[i % glyphs.length] +
        '"/></svg>'
      const name = document.createElement('span')
      name.textContent = collection.name
      const size = document.createElement('small')
      size.textContent = collection.films.length + (collection.catalogs ? ' catálogos' : ' obras')
      label.append(name, size)
      const intro = document.createElement('p')
      intro.textContent = collection.intro
      group.append(label, intro)
      for (const film of collection.films) {
        const button = document.createElement('button')
        button.type = 'button'
        const title = document.createElement('strong')
        title.textContent = film.title + ' ↗'
        const detail = document.createElement('span')
        detail.textContent = film.detail
        const host = document.createElement('small')
        host.textContent = 'Abrir en ' + new URL(film.url).hostname.replace(/^www\./, '')
        button.append(title, detail, host)
        button.onclick = () => {
          if (!session || !root.contains(button)) return
          lock()
          location.assign(film.url)
        }
        group.appendChild(button)
      }
      root.appendChild(group)
    }
  }

  function render() {
    el('lists').textContent = ''
    el('empty').hidden = session.lists.length > 0
    for (const list of session.lists) {
      const section = document.createElement('article')
      const title = document.createElement('div')
      title.className = 'list-title'
      const name = document.createElement('h3')
      name.textContent = list.name
      const remove = document.createElement('button')
      remove.textContent = 'Borrar lista'
      remove.className = 'remove'
      remove.onclick = () => {
        if (!session || busy || !confirm('¿Borrar esta lista privada del navegador?')) return
        player.stop()
        el('now').textContent = 'Reproductor'
        edit((lists) => ({
          lists: lists.filter((item) => item !== list),
          message: 'Lista borrada.',
        }))
      }
      title.append(name, remove)
      const channels = document.createElement('div')
      channels.className = 'channels'
      for (const channel of list.channels) {
        const play = document.createElement('button')
        play.className = 'play'
        play.textContent = channel.name
        play.onclick = () => {
          el('now').textContent = channel.name
          player.play(channel)
          el('screen').scrollIntoView({ block: 'nearest' })
        }
        channels.append(play)
      }
      section.append(title, channels)
      el('lists').append(section)
    }
  }

  el('stop').onclick = () => player.stop()
  el('mute').onclick = () => {
    el('mute').textContent = player.toggleMute() ? 'Activar sonido' : 'Silenciar'
  }
  el('full').onclick = async () => {
    const video = el('video')
    try {
      if (video.requestFullscreen) await video.requestFullscreen()
      else video.webkitEnterFullscreen()
    } catch {
      el('status').textContent = 'Pantalla completa no disponible.'
    }
  }
  el('lock').onclick = lock
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) lock()
  })
  window.addEventListener('pagehide', lock)
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === vaultId || event.key === limitsId) lock()
  })
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    if (document.fullscreenElement || el('video').webkitDisplayingFullscreen) return
    const active = document.activeElement
    const input = active.matches('input[type=password], input[type=url]')
    const key = event.keyCode === 10009 || event.keyCode === 461 ? 'Back' : event.key
    if (['Back', 'Escape', 'GoBack', 'Return'].includes(key) || (key === 'Backspace' && !input)) {
      if (!session) return
      event.preventDefault()
      lock()
      el('pin').focus()
      return
    }
    if (
      ['OK', 'Enter', 'Select'].includes(key) &&
      !input &&
      active.matches('a, button, input, summary')
    ) {
      event.preventDefault()
      if (!event.repeat) active.click()
      return
    }
    const vertical = key === 'ArrowUp' || key === 'ArrowDown'
    if (!vertical && (input || !['ArrowLeft', 'ArrowRight'].includes(key))) return
    const step = key === 'ArrowUp' || key === 'ArrowLeft' ? -1 : 1
    if (active === el('review') && vertical) {
      const canScroll =
        step < 0
          ? active.scrollTop > 0
          : active.scrollTop + active.clientHeight < active.scrollHeight - 1
      if (canScroll) return
    }
    event.preventDefault()
    const nodes = Array.from(
      document.querySelectorAll(
        'header a, main button:enabled, main input:enabled, summary, #review',
      ),
    ).filter((node) => node.getClientRects().length && !node.closest('details:not([open]) button'))
    const index = nodes.indexOf(active)
    if (index < 0) (session ? el('lock') : el('pin')).focus()
    else nodes[(index + step + nodes.length) % nodes.length].focus()
  })
  showGate()
}

if (typeof document !== 'undefined') {
  if (window.isSecureContext && window.crypto?.subtle) start()
  else
    document.getElementById('alert').textContent =
      'Usa una conexión HTTPS o la aplicación de escritorio para acceder al área privada.'
}
