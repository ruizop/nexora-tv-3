import { createPicker, matchesPlace, placeSummary, placeName, chile, regions } from './places.js'
import { readLists, catalogForWeb } from './playlists.js'
import bundled from '../public/channels.json'
import { loadCatalog } from './catalog.js'
import { setupNavigation } from './navigation.js'
import { createGuide, createDial } from './guide.js'
import { createPlayer } from './player.js'
import { icon, logo, flag } from './icons.js'
import { setupShare } from './share.js'

const $ = (selector) => document.querySelector(selector)
const list = $('#channels'),
  frame = $('#frame'),
  save = $('#save'),
  transport = $('#transport')
const mute = $('[data-action=mute]'),
  expand = $('[data-action=fullscreen]')
const storageKey = 'nexora.favorites.v1'
let favorites = new Set()
try {
  favorites = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'))
} catch (_) {}
let channels,
  selected,
  navigation,
  filter = 'all',
  busy = false,
  hideTimer

function control(button, symbol, label) {
  button.innerHTML = icon(symbol)
  button.title = label
  button.setAttribute('aria-label', label)
}

function wake() {
  frame.classList.remove('quiet')
  clearTimeout(hideTimer)
  if (frame.dataset.state === 'playing') {
    hideTimer = setTimeout(() => frame.classList.add('quiet'), 3700)
  }
}

function onState(state, detail) {
  busy = ['playing', 'loading', 'retrying'].includes(state)
  frame.dataset.state = state
  $('#status').textContent = detail
  transport.dataset.action = busy ? 'stop' : 'play'
  control(transport, transport.dataset.action, busy ? 'Detener' : 'Reproducir')
  wake()
}
const player = createPlayer({ video: $('video'), container: $('#media'), onState })
const topics = $('#topics')
const placeButton = $('#places')
const search = $('#search')
let guide
const placeKey = 'nexora.place.v1'
let rememberPlace = true
const rows = new Map()
let previous
function setPlace(code, persist = true) {
  filter = code
  clearSearch()
  const active = chile[code]
    ? 'Regional'
    : regions.LATAM.includes(code) && code !== 'CL'
      ? 'LATAM'
      : code
  document
    .querySelectorAll('#filters button')
    .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.filter === active)))
  const name = ['all', 'saved', 'CL', 'Regional'].includes(code) ? 'País y región' : placeName(code)
  placeButton.textContent = name + ' ▾'
  placeButton.title = name
  if (rememberPlace && persist && code !== 'saved') {
    try {
      localStorage.setItem(placeKey, code)
    } catch {
      /* Sesión sin almacenamiento. */
    }
  }
  refresh()
}
function inGroup(c) {
  return filter === 'saved' ? favorites.has(c.id) : matchesPlace(c, filter)
}
function refresh() {
  const items = visible()
  if (!busy && items.length && !items.includes(selected)) {
    selected = items[0]
    onState('stopped', '')
  }
  render()
  const row = rows.get(selected.id)
  if (row && list.scrollHeight > list.clientHeight) list.scrollTop = row.offsetTop - list.offsetTop
}
function visible() {
  return channels.filter((c) => inGroup(c) && guide.matches(c))
}
function update(changed) {
  $('#name').textContent = selected.name
  const detail = $('#detail')
  detail.innerHTML = icon('pin')
  detail.appendChild(document.createTextNode(placeSummary(selected)))
  const saved = favorites.has(selected.id)
  save.setAttribute('aria-pressed', String(saved))
  save.innerHTML = icon('star') + (saved ? 'En favoritos' : 'Agregar a favoritos')
  for (const id of new Set([previous, selected.id, changed])) mark(rows.get(id))
  previous = selected.id
}
function mark(row) {
  if (!row) return
  const active = row.dataset.id === selected.id
  const marked = favorites.has(row.dataset.id)
  row.classList.toggle('selected', active)
  row.classList.toggle('saved', marked)
  row.setAttribute('aria-current', String(active))
  row.querySelector('[data-action]').title = marked ? 'Quitar de favoritos' : 'Agregar a favoritos'
  row.setAttribute(
    'aria-label',
    row.querySelector('.number').textContent +
      ', ' +
      row.querySelector('.label').textContent +
      (marked ? ', favorito' : ''),
  )
}
function render() {
  const items = visible()
  $('#count').textContent = items.length
  list.textContent = ''
  list.scrollTop = 0
  rows.clear()
  const fragment = document.createDocumentFragment()
  for (const c of items) {
    const row = document.createElement('button')
    row.className = 'channel'
    row.dataset.id = c.id
    row.innerHTML =
      '<span class="number">' +
      guide.label(c) +
      '</span>' +
      logo(c.id, c.name) +
      '<span class="label"><strong></strong> <small></small></span>' +
      '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
      '<span class="star" data-action="favorite">' +
      icon('star') +
      '</span>'
    row.querySelector('strong').textContent = c.name
    const place = row.querySelector('small')
    place.textContent = placeSummary(c)
    if (c.country && c.country !== 'CL') place.insertAdjacentHTML('afterbegin', flag(c.country))
    row.onclick = (event) => {
      if (event.target.closest('[data-action=favorite]')) toggleFavorite(c)
      else tune(c)
    }
    rows.set(c.id, row)
    mark(row)
    fragment.appendChild(row)
  }
  list.appendChild(fragment)
  if (!items.length)
    list.innerHTML = search.value.trim()
      ? '<p>Sin coincidencias en este grupo. Prueba otro término o elige Todos.</p>'
      : filter === 'saved'
        ? '<p>Sin favoritos en esta lista.<br>Selecciona la estrella de un canal para guardarlo aquí.</p>'
        : '<p>Esta lista no tiene canales en esta zona. Elige Todos.</p>'
  update()
}
function tune(c) {
  selected = c
  update()
  player.play(c)
  if (
    window.matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)').matches &&
    !navigation.isFullscreen()
  ) {
    window.scrollTo(0, 0)
  }
}
function toggleFavorite(c) {
  if (favorites.has(c.id)) favorites.delete(c.id)
  else favorites.add(c.id)
  try {
    localStorage.setItem(storageKey, JSON.stringify([...favorites]))
  } catch (_) {
    /* Solo esta sesión. */
  }
  if (filter === 'saved') {
    const refocus = list.contains(document.activeElement)
    render()
    if (refocus) navigation.focusActive()
  } else update(c.id)
}
function change(delta) {
  const items = visible()
  if (!items.length) return
  const index = items.indexOf(selected)
  const start = index < 0 ? (delta > 0 ? -1 : 0) : index
  tune(items[(start + delta + items.length) % items.length])
  navigation.focusActive()
}
function toggleMute() {
  if (!player.canMute) return
  const muted = player.toggleMute()
  control(mute, muted ? 'unmute' : 'mute', muted ? 'Activar sonido' : 'Silenciar')
  wake()
}
function clearSearch() {
  search.value = ''
  guide.search('')
}

function back() {
  if (search.value || document.activeElement === search) {
    clearSearch()
    refresh()
    navigation.focusActive()
    return true
  }
  if (busy) {
    player.stop()
    return true
  }
  if (filter !== 'all') {
    $('[data-filter=all]').click()
    navigation.focusActive()
    return true
  }
  if (new URLSearchParams(location.search).has('lista')) {
    location.href = './'
    return true
  }
  if (window.tizen && window.tizen.application)
    window.tizen.application.getCurrentApplication().exit()
  return false
}

function start(data) {
  channels = data
  if (
    !window.tizen &&
    !window.webapis?.avplay &&
    !window.NexoraAndroid &&
    /^https?:$/.test(location.protocol)
  ) {
    const button = $('#myLists')
    button.hidden = false
    button.onclick = () => {
      location.href = './listas.html'
    }
    try {
      const lists = readLists()
      const id = new URLSearchParams(location.search).get('lista')
      const current = lists.find((l) => l.id === id)
      channels = catalogForWeb(data, lists, id)
      if (current) {
        rememberPlace = false
        $('#catalogName').textContent = current.name
        $('#catalogName').title = current.name
        $('#catalogName').classList.add('customTitle')
      }
    } catch {
      /* El catálogo oficial sigue disponible si falla el almacenamiento. */
    }
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) location.reload()
    })
  }
  guide = createGuide(bundled.channels, channels)
  search.value = ''
  search.oninput = () => {
    guide.search(search.value)
    refresh()
  }
  const dial = createDial($('#dial'), guide, (channel) => {
    if (!rows.has(channel.id)) $('[data-filter=all]').click()
    tune(channel)
    navigation.focusActive()
  })
  document.addEventListener('mousedown', dial.cancel)
  document.addEventListener('touchstart', dial.cancel, { passive: true })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) dial.cancel()
  })
  window.addEventListener('blur', dial.cancel)
  const picker = createPicker(topics, channels, (code) => {
    setPlace(code)
    navigation.focusActive()
  })
  placeButton.onclick = () => picker.open(filter)
  selected = channels[0]
  if (rememberPlace) {
    try {
      const last = localStorage.getItem(placeKey)
      if (
        last &&
        last !== 'saved' &&
        placeName(last) &&
        channels.some((c) => matchesPlace(c, last))
      )
        filter = last
    } catch {
      /* Mostrar todos. */
    }
  }
  setPlace(filter, false)
  control($('[data-filter=saved]'), 'star', 'Favoritos')
  document.querySelectorAll('#filters button').forEach((button) => {
    button.onclick = () => {
      const code = button.dataset.filter
      if (code === 'Regional' || code === 'LATAM') picker.open(filter, code)
      else setPlace(code)
    }
  })
  save.onclick = () => toggleFavorite(selected)
  transport.onclick = () => (busy ? player.stop() : tune(selected))
  control(mute, 'mute', 'Silenciar')
  mute.hidden = !player.canMute
  mute.onclick = toggleMute
  control(expand, 'fullscreen', 'Pantalla completa')
  expand.onclick = () => navigation.setFullscreen(!navigation.isFullscreen())
  onState('stopped', '')
  const share = setupShare()
  navigation = setupNavigation({
    share,
    search,
    dial,
    topics,
    placeButton,
    picker,
    listsButton: $('#myLists'),
    onChannel: change,
    onMute: toggleMute,
    onBack: back,
    onFavorite() {
      const row = document.activeElement.closest('.channel')
      toggleFavorite(row ? channels.find((c) => c.id === row.dataset.id) : selected)
    },
    onFullscreen(full) {
      control(
        expand,
        full ? 'shrink' : 'fullscreen',
        full ? 'Salir de pantalla completa' : 'Pantalla completa',
      )
      player.resize()
      wake()
    },
  })
  window.addEventListener('resize', player.resize)
  document.addEventListener('keydown', wake, true)
  frame.addEventListener('mousemove', wake)
  frame.addEventListener('touchstart', wake, { passive: true })
  frame.addEventListener('click', wake)
  frame.addEventListener('focusin', wake)
  window.addEventListener('pagehide', (event) => {
    dial.cancel()
    if (!event.persisted) {
      navigation.destroy()
      player.destroy()
    }
  })
}
function clock() {
  const now = new Date()
  try {
    $('#time').textContent = now.toLocaleTimeString('es-CL', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  } catch (_) {
    $('#time').textContent = now.toTimeString().slice(0, 5)
  }
}
function network() {
  $('#connection').innerHTML = navigator.onLine ? icon('wifi') : icon('offline') + ' Sin conexión'
  $('#connection').setAttribute(
    'aria-label',
    navigator.onLine ? 'Conectado a la red' : 'Sin conexión',
  )
}
$('#direction').innerHTML = icon('direction')
$('#return').innerHTML = icon('back')
$('#expand').innerHTML = '<kbd>F</kbd>Pantalla completa'
if (window.tizen || window.NexoraAndroid) $('#expand').innerHTML = '<i></i>Favorito'
clock()
setInterval(clock, 10000)
network()
window.addEventListener('online', network)
window.addEventListener('offline', network)
loadCatalog(bundled).then(start)
