import { readLists, catalogForWeb } from './playlists.js'
import bundled from '../public/channels.json'
import { loadCatalog } from './catalog.js'
import { setupNavigation } from './navigation.js'
import { createPlayer } from './player.js'
import { icon, logo } from './icons.js'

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
  filter = 'home',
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
const genreButton = $('#genres')
let genre = '', country = '', query = ''
let recent = []
try { recent = JSON.parse(localStorage.getItem('nexora.recent.v1') || '[]') } catch (_) {}
const countryOf = c => c.country || (c.category === 'Internacional' ? c.city : c.category === 'Personal' ? 'Sin país' : 'Chile')
Object.defineProperty(topics, 'open', {get: () => !topics.hidden})
topics.showModal = () => { topics.hidden = false }
topics.close = () => { topics.hidden = true; (document.querySelector('#filters [aria-pressed=true]') || genreButton).focus() }
function choose(title, choices) {
  const options = $('#options'); options.textContent = ''
  topics.setAttribute('aria-label', title); $('#topicTitle').textContent=title
  for (const [label, action] of choices) { const b=document.createElement('button'); b.textContent=label; b.onclick=action; options.appendChild(b) }
  topics.showModal(); options.firstChild.focus()
}
function chooseCountry() {
  choose('Países', [['Todos los países', () => applyCountry('')], ...Array.from(new Set(channels.map(countryOf))).sort((a,b)=>a.localeCompare(b,'es')).map(c=>[c,()=>applyCountry(c)])])
}
function applyCountry(c) { country=c; filter='countries'; syncFilter(); topics.close(); refresh(); navigation.focusActive() }
function syncFilter(){ document.querySelectorAll('#filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter===filter))); $('#catalogName').textContent=filter==='countries'?(country||'Países'):filter==='search'?'Buscar: '+query:filter==='home'?'Chile':({'all':'Todos','Nacional':'Nacionales','Regional':'Regiones','Internacional':'Mundo','news':'Noticias','recent':'Recientes','saved':'Favoritos'}[filter]||'Canales') }
function searchMenu() {
  choose('Buscar canal', [['Buscar: '+(query||'…'),()=>{filter='search';syncFilter();topics.close();refresh();navigation.focusActive()}], ...'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789'.split('').map(ch=>[ch,()=>{query+=ch;searchMenu()}]), ['Espacio',()=>{query+=' ';searchMenu()}], ['Borrar',()=>{query=query.slice(0,-1);searchMenu()}], ['Limpiar',()=>{query='';searchMenu()}]])
}
function about() { choose('Acerca de NEXORA TV', [['NEXORA TV · 1.2 Professional',()=>{}],['Desarrollado por NEXORA',()=>{}],['Diseño y desarrollo de aplicaciones a medida',()=>{}],['Soporte: ruizop@gmail.com',()=>{location.href='mailto:ruizop@gmail.com?subject=NEXORA%20TV%20-%20Soporte'}],['Volver',()=>topics.close()]]) }
const rows = new Map()
let previous
function openGenres() {
  $('#topicTitle').textContent='Categorías'; topics.setAttribute('aria-label','Categorías')
  const counts = new Map()
  for (const c of channels) {
    if (!inGroup(c)) continue
    const label = c.genre || 'Otros'
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  const options = $('#options')
  options.textContent = ''
  for (const label of ['', ...Array.from(counts.keys()).sort((a, b) => a.localeCompare(b, 'es'))]) {
    const button = document.createElement('button')
    button.textContent = label ? label + ' · ' + counts.get(label) : 'Todas las categorías'
    button.setAttribute('aria-pressed', String(genre === label))
    button.onclick = () => {
      topics.close()
      genre = label
      genreButton.textContent = (genre || 'Categorías') + ' ▾'
      refresh()
      navigation.focusActive()
    }
    options.appendChild(button)
  }
  topics.showModal()
  ;(options.querySelector('[aria-pressed=true]') || options.firstChild).focus()
}
function inGroup(c) {
  if(filter==='home') return countryOf(c)==='Chile'
  if(filter==='countries') return !country || countryOf(c)===country
  if(filter==='news') return /noticia|informaci/i.test(c.genre)
  if(filter==='recent') return recent.includes(c.id)
  if(filter==='search') return c.name.toLowerCase().includes(query.trim().toLowerCase())
  return filter === 'saved' ? favorites.has(c.id) : filter === 'all' || filter === c.category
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
  const result=channels.filter((c) => inGroup(c) && (!genre || genre === (c.genre || 'Otros')))
  return filter==='recent' ? result.sort((a,b)=>recent.indexOf(a.id)-recent.indexOf(b.id)) : result
}
function update(changed) {
  $('#name').textContent = selected.name
  const detail = $('#detail')
  detail.innerHTML = icon('pin')
  detail.appendChild(
    document.createTextNode(
      selected.city +
        '   ·   ' +
        selected.category +
        (selected.genre ? '   ·   ' + selected.genre : ''),
    ),
  )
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
    row.querySelector('.label').textContent + (marked ? ', favorito' : ''),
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
      logo(c.id, c.name) +
      '<span class="label"><strong></strong> <small></small></span>' +
      '<span class="bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
      '<span class="star" data-action="favorite">' +
      icon('star') +
      '</span>'
    row.querySelector('strong').textContent = c.name
    row.querySelector('small').textContent =
      c.personal || (c.category === 'Nacional' ? c.category : c.city) + ' · ' + c.genre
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
    list.innerHTML =
      filter === 'saved'
        ? '<p>Sin favoritos en esta lista.<br>Selecciona la estrella de un canal para guardarlo aquí.</p>'
        : '<p>Esta lista no tiene canales en esa categoría. Elige Todos.</p>'
  update()
}
function tune(c) {
  selected = c
  recent=[c.id,...recent.filter(id=>id!==c.id)].slice(0,30)
  try { localStorage.setItem('nexora.recent.v1',JSON.stringify(recent)) } catch (_) {}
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
function back() {
  if (busy) {
    player.stop()
    return true
  }
  if (genre || filter !== 'home') {
    $('[data-filter=home]').click()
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
        filter='all'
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
  genreButton.onclick = openGenres
  document.querySelectorAll('#filters button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.filter==='home')))
  $('#closeTopics').onclick = () => topics.close()
  selected = visible()[0] || channels[0]
  syncFilter()
  if ($('#catalogName').classList.contains('customTitle')) $('#catalogName').textContent=$('#catalogName').title
  render()
  control($('[data-filter=saved]'), 'star', 'Favoritos'); $('[data-filter=saved]').appendChild(document.createTextNode(' Favoritos'))
  document.querySelectorAll('#filters button').forEach((button) => {
    button.onclick = () => {
      const target = button.dataset.filter
      if(target==='about') {about();return}
      if(target==='countries') {genre='';genreButton.textContent='Categorías ▾';chooseCountry();return}
      if(target==='search') {genre='';genreButton.textContent='Categorías ▾';searchMenu();return}
      filter = target
      country=''; query=''
      document
        .querySelectorAll('#filters button')
        .forEach((el) => el.setAttribute('aria-pressed', String(el === button)))
      genre = ''
      genreButton.textContent = 'Categorías ▾'
      syncFilter()
      refresh()
      navigation.focusActive()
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
  navigation = setupNavigation({
    topics,
    genreButton,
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
