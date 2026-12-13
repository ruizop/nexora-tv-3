import { createPlayer } from './player.js'
import { parseList, maxBytes, maxChannels } from './playlists.js'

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
    el('upload').reset()
    el('access').reset()
    el('importList').disabled = false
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
    busy = true
    el('importList').disabled = true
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
      el('upload').reset()
      render()
      el('notice').textContent = message
    } catch (error) {
      if (id === generation)
        el('notice').textContent =
          error instanceof DOMException
            ? 'No se pudo guardar. Comprueba el archivo y el espacio disponible.'
            : error.message
    } finally {
      if (id === generation) {
        busy = false
        el('importList').disabled = false
      }
    }
  }

  el('upload').onsubmit = (event) => {
    event.preventDefault()
    const file = el('file').files[0]
    if (!file || !el('authorized').checked) return
    edit(async (lists) => {
      if (file.size > maxBytes) throw Error('El archivo supera 1 MB.')
      const { channels, skipped } = parseList(await file.text())
      if (
        lists.reduce((count, list) => count + list.channels.length, channels.length) > maxChannels
      )
        throw Error('El máximo es de 200 canales privados. Quita una lista antes de continuar.')
      const name = file.name
        .replace(/\.[^.]+$/, '')
        .replace(/[\u202a-\u202e\u2066-\u2069]/g, '')
        .slice(0, 48)
      return {
        lists: [...lists, { name: name || 'Lista privada', channels }],
        message: 'Canales guardados: ' + channels.length + '. Omitidos: ' + skipped + '.',
      }
    })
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
        if (busy || !confirm('¿Borrar esta lista privada del navegador?')) return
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
    if (event.key === 'Escape' && session && !document.fullscreenElement) lock()
  })
  showGate()
}

if (typeof document !== 'undefined') {
  if (window.isSecureContext && window.crypto?.subtle) start()
  else
    document.getElementById('alert').textContent =
      'Usa una conexión HTTPS o la aplicación de escritorio para acceder al área privada.'
}
