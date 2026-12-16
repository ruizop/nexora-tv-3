import {
  readLists,
  writeLists,
  reviewList,
  fetchList,
  listURL,
  publicURL,
  maxBytes,
  maxChannels,
} from './playlists.js'
import { countries, chile, availableCountries } from './places.js'
import { countryURL, directoryEntry } from './iptv-directory.js'
import { setupReview } from './review.js'
import catalog from '../public/channels.json'

const $ = (id) => document.getElementById(id)
let lists = [],
  mode = 'url',
  pending,
  request,
  updating = ''
const form = $('import')
const picker = setupReview()
const directoryHint = $('directoryHint').textContent
const locationCodes = availableCountries(Object.keys(countries))
for (const code of locationCodes) {
  $('directory').appendChild(new Option(countries[code] + ' · ' + code, code))
}
for (const [title, entries] of [
  ['Países y territorios', locationCodes],
  ['Regiones de Chile', Object.keys(chile)],
]) {
  const group = document.createElement('optgroup')
  group.label = title
  for (const code of entries)
    group.appendChild(new Option((chile[code] || countries[code]) + ' · ' + code, code))
  $('defaultPlace').appendChild(group)
}
function message(text) {
  $('alert').textContent = text
  if (text) $('alert').scrollIntoView({ block: 'nearest' })
}
function clear() {
  if (request) request.abort()
  request = null
  $('notice').textContent = ''
  pending = null
  $('preview').hidden = true
  $('authorized').checked = false
  $('saveList').disabled = true
  $('quickReview').disabled = form.querySelector('[type=submit]').disabled = false
  message('')
}
function switchMode(next) {
  clear()
  mode = next
  $('directoryBox').hidden = mode !== 'url'
  if ($('directory').value) $('defaultPlace').value = ''
  $('directory').value = ''
  $('quickReview').hidden = true
  $('directoryHint').textContent = directoryHint
  updating = ''
  document
    .querySelectorAll('[data-mode]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)))
  for (const [kind, parent] of [
    ['url', 'fromURL'],
    ['file', 'fromFile'],
    ['signal', 'fromSignal'],
  ]) {
    $(parent).hidden = kind !== mode
    $(parent).querySelector('input').disabled = kind !== mode
  }
  $('labelName').textContent = mode === 'signal' ? 'Nombre del canal' : 'Nombre de la lista'
  $('title').placeholder = mode === 'signal' ? 'Ej. Canal local' : 'Ej. Canales del sur'
}
function node(tag, text, cls) {
  const el = document.createElement(tag)
  el.textContent = text
  if (cls) el.className = cls
  return el
}
function count(n) {
  return n + ' ' + (n === 1 ? 'canal' : 'canales')
}
function draw() {
  $('savedLists').textContent = ''
  $('capacity').textContent =
    count(lists.reduce((n, l) => n + l.channels.length, 0)) +
    ' de ' +
    maxChannels +
    ' posibles en tus listas.'
  if (!lists.length)
    $('savedLists').append(
      node(
        'p',
        'Aún no hay listas. Puedes probar con el ejemplo regional para conocer el proceso.',
      ),
    )
  for (const l of lists) {
    const article = node('article', '')
    const actions = node('div', '', 'actions')
    const view = node('a', 'Ver lista')
    view.href = './?lista=' + l.id
    actions.append(view)
    if (l.url) {
      const refresh = node('button', 'Actualizar')
      refresh.onclick = () => {
        switchMode('url')
        updating = l.id
        $('address').value = l.url
        $('title').value = l.name
        $('defaultPlace').value = ''
        fillDirectory(directoryEntry(l.url), true)
        review()
      }
      actions.append(refresh)
    }
    const backup = node('button', 'Exportar')
    backup.onclick = () => {
      const contents = JSON.stringify({ version: 1, channels: l.channels }, null, 2)
      const objectURL = URL.createObjectURL(new Blob([contents], { type: 'application/json' }))
      const link = document.createElement('a')
      link.href = objectURL
      link.download = (l.name.replace(/[^a-z0-9éíóúáñ_-]+/gi, '-') || 'nexora') + '.json'
      link.click()
      setTimeout(() => URL.revokeObjectURL(objectURL), 30000)
    }
    actions.append(backup)
    const remove = node('button', 'Quitar', 'remove')
    remove.onclick = () => {
      if (!confirm('¿Quitar «' + l.name + '» de este navegador?')) return
      try {
        const next = lists.filter((item) => item.id !== l.id)
        writeLists(next)
        lists = next
        switchMode(mode)
        draw()
        $('notice').textContent = 'Lista eliminada.'
      } catch (err) {
        message(err.message)
      }
    }
    actions.append(remove)
    article.append(
      node('h3', l.name),
      node('p', count(l.channels.length) + ' · ' + (l.url ? new URL(l.url).hostname : 'Local')),
      actions,
    )
    $('savedLists').append(article)
  }
}
function randomID() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
async function review(sample = false) {
  clear()
  $('notice').textContent = ''
  const token = new AbortController()
  request = token
  $('quickReview').disabled = form.querySelector('[type=submit]').disabled = true
  try {
    const directory = mode === 'url' && directoryEntry($('address').value)
    if (directory) fillDirectory(directory, true)
    const name = $('title').value.trim()
    if (!name) throw Error('Escribe un nombre.')
    const prior = lists.find(
      (l) => l.name.toLowerCase() === name.toLowerCase() || l.id === updating,
    )
    let url = '',
      text = ''
    if (sample) text = JSON.stringify(catalog.channels.filter((c) => ['tvu', 'c9'].includes(c.id)))
    else if (mode === 'file') {
      const file = $('file').files[0]
      if (!file || file.size > maxBytes) throw Error('Selecciona un archivo de hasta 1 MB.')
      text = await file.text()
    } else if (mode === 'signal')
      text = JSON.stringify([{ name, stream: publicURL($('stream').value, true) }])
    else {
      url = listURL($('address').value)
      $('notice').textContent = 'Leyendo la lista…'
      text = await fetchList(url, token)
    }
    if (request !== token) return
    const { channels, skipped } = reviewList(text)
    const place = $('defaultPlace').value
    for (const c of channels) {
      if (!c.country && prior) {
        const existing = prior.channels.find((item) => item.stream === c.stream)
        if (existing?.country)
          Object.assign(c, {
            country: existing.country,
            region: existing.region,
            category: existing.category,
          })
      }
      if (chile[place] && (!c.country || c.country === 'CL') && !c.region) {
        Object.assign(c, { country: 'CL', region: place, category: 'Regional' })
      } else if (!c.country && countries[place]) {
        c.country = place
        if (place !== 'CL') c.category = 'Internacional'
      }
    }
    const capacity =
      maxChannels - lists.reduce((n, l) => (l === prior ? n : n + l.channels.length), 0)
    pending = { name, url, id: prior?.id || randomID() }
    $('summary').textContent =
      (prior ? 'Reemplazar «' + prior.name + '»' : 'Revisar «' + name + '»') +
      ' · ' +
      count(channels.length)
    $('omitted').textContent = skipped
      ? 'Se omitieron ' + skipped + ' entradas duplicadas o incompatibles.'
      : 'Comprueba los nombres y los servidores antes de guardar.'
    picker.start(channels, capacity, prior, !!directory)
    $('saveList').textContent = prior ? 'Reemplazar lista' : 'Guardar lista'
    $('preview').hidden = false
    $('preview').scrollIntoView({ block: 'nearest' })
    const first = $('pickTools').hidden ? $('authorized') : $('pickCountry')
    first.focus({ preventScroll: true })
  } catch (err) {
    if (request === token) message(err.message)
  } finally {
    if (request === token) {
      $('quickReview').disabled = form.querySelector('[type=submit]').disabled = false
      $('notice').textContent = ''
      request = null
    }
  }
}
function fillDirectory(entry, keepTitle = false) {
  if (!entry) return
  const last = $('directory').value
  const title = $('title').value
  if (!title.trim() || (!keepTitle && title === 'IPTV-org · ' + countries[last])) {
    $('title').value = entry.title
  }
  $('quickReview').hidden = false
  $('quickReview').textContent = 'Revisar canales de ' + countries[entry.code]
  $('directory').value = entry.code
  $('address').value = entry.url
  if (entry.home || !$('defaultPlace').value || $('defaultPlace').value === last) {
    $('defaultPlace').value = entry.code
  }
  $('directoryHint').textContent =
    (entry.home ? 'Elegimos Chile como punto de partida. Puedes cambiar de país. ' : '') +
    'Pulsa Revisar canales y marca solo las señales autorizadas. Algunas listas incluyen canales de otros países.'
}

$('directory').onchange = () => {
  clear()
  updating = ''
  const code = $('directory').value
  if (!code) {
    $('quickReview').hidden = true
    $('directoryHint').textContent = directoryHint
    $('address').value = $('title').value = $('defaultPlace').value = ''
    return
  }
  $('title').value = ''
  $('defaultPlace').value = code
  fillDirectory(directoryEntry(countryURL(code)))
}
$('address').addEventListener('paste', (e) => {
  const entry = directoryEntry(e.clipboardData?.getData('text') || '')
  if (!entry) return
  e.preventDefault()
  updating = ''
  clear()
  fillDirectory(entry)
})
$('address').onchange = () => {
  const entry = directoryEntry($('address').value)
  if (entry) fillDirectory(entry)
  else if ($('directory').value) {
    if ($('defaultPlace').value === $('directory').value) $('defaultPlace').value = ''
    if ($('title').value === 'IPTV-org · ' + countries[$('directory').value]) $('title').value = ''
    $('directory').value = ''
    $('quickReview').hidden = true
    $('directoryHint').textContent = directoryHint
  }
}
$('quickReview').onclick = () => form.querySelector('[type=submit]').click()
function openShortcut() {
  const code = location.hash.match(/^#iptv-([a-z]{2})$/i)?.[1].toUpperCase()
  if (!countryURL(code)) return
  switchMode('url')
  $('directory').value = code
  $('directory').onchange()
  $('directory').focus()
}
openShortcut()
window.addEventListener('hashchange', openShortcut)
document
  .querySelectorAll('[data-mode]')
  .forEach((b) => (b.onclick = () => switchMode(b.dataset.mode)))
form.oninput = () => {
  updating = ''
  clear()
  $('notice').textContent = ''
}
form.onsubmit = (e) => {
  e.preventDefault()
  review()
}
$('sample').onclick = () => {
  switchMode('file')
  form.reset()
  $('title').value = 'Regionales del Biobío'
  review(true)
}
$('saveList').onclick = () => {
  if (!pending || !$('authorized').checked) return
  const channels = picker.selected()
  if (!channels.length) return
  try {
    const next = [{ ...pending, channels }, ...lists.filter((l) => l.id !== pending.id)]
    writeLists(next)
    lists = next
    form.reset()
    switchMode('url')
    draw()
    $('notice').textContent = 'Lista guardada en este navegador. Pulsa «Ver lista» para abrirla.'
    $('savedLists').querySelector('a').focus()
  } catch (err) {
    message(err.message)
  }
}
try {
  lists = readLists()
  draw()
} catch {
  message('No se pudieron leer tus listas. Comprueba los permisos de almacenamiento del navegador.')
  $('saveList').hidden = true
}
window.addEventListener('storage', (event) => {
  if (event.key === 'nexora.lists.v1') location.reload()
})
