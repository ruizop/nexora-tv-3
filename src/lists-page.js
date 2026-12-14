import {
  readLists,
  writeLists,
  parseList,
  fetchList,
  listURL,
  publicURL,
  maxBytes,
} from './playlists.js'
import catalog from '../public/channels.json'

const $ = (id) => document.getElementById(id)
let lists = [],
  mode = 'url',
  pending,
  request,
  updating = ''
const form = $('import')
for (const b of document.querySelectorAll('[data-github-list]')) b.onclick = () => { switchMode('url'); $('title').value=b.textContent; $('address').value=b.dataset.githubList; review() }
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
  form.querySelector('button').disabled = false
  message('')
}
function switchMode(next) {
  clear()
  mode = next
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
    ' guardados en tus listas.'
  if (!lists.length)
    $('savedLists').append(
      node('p', 'Aún no hay listas. Puedes probar con el ejemplo regional para conocer el proceso.'),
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
  form.querySelector('button').disabled = true
  try {
    const name = $('title').value.trim()
    if (!name) throw Error('Escribe un nombre.')
    const prior = lists.find((l) => l.name.toLowerCase() === name.toLowerCase() || l.id === updating)
    let url = '',
      text = ''
    if (sample) text = JSON.stringify(catalog.channels.filter((c) => ['tvu', 'c9'].includes(c.id)))
    else if (mode === 'file') {
      const file = $('file').files[0]
      if (!file || file.size > maxBytes) throw Error('Selecciona un archivo de hasta 8 MB.')
      text = await file.text()
    } else if (mode === 'signal')
      text = JSON.stringify([{ name, stream: publicURL($('stream').value, true) }])
    else {
      url = listURL($('address').value)
      $('notice').textContent = 'Leyendo la lista…'
      text = await fetchList(url, token)
    }
    if (request !== token) return
    const { channels, skipped } = parseList(text)
    pending = { name, url, channels, id: prior?.id || randomID() }
    $('summary').textContent =
      (prior ? 'Reemplazar «' + prior.name + '»' : 'Revisar «' + name + '»') +
      ' · ' +
      count(channels.length)
    $('omitted').textContent = skipped
      ? 'Se omitieron ' + skipped + ' entradas duplicadas o incompatibles.'
      : 'Comprueba los nombres y los servidores antes de guardar.'
    $('review').textContent = ''
    for (const c of channels.slice(0, 100)) {
      const li = node('li', c.name)
      li.append(node('small', new URL(c.stream).hostname))
      $('review').append(li)
    }
    if (channels.length > 100) $('review').append(node('li', 'Vista previa: 100 de ' + channels.length + ' canales. Se guardará la lista completa.'))
    $('saveList').textContent = prior ? 'Reemplazar lista' : 'Guardar lista'
    $('preview').hidden = false
    $('preview').scrollIntoView({ block: 'nearest' })
    $('authorized').focus({ preventScroll: true })
  } catch (err) {
    if (request === token) message(err.message)
  } finally {
    if (request === token) {
      form.querySelector('button').disabled = false
      $('notice').textContent = ''
      request = null
    }
  }
}
document.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => switchMode(b.dataset.mode)))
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
$('authorized').onchange = () => {
  $('saveList').disabled = !$('authorized').checked
}
$('saveList').onclick = () => {
  if (!pending || !$('authorized').checked) return
  try {
    const next = [pending, ...lists.filter((l) => l.id !== pending.id)]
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
