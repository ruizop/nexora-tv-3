import bundled from '../public/channels.json'
import { applySelection, catalogURL, loadCatalogState, maxSelectionBytes } from './catalog.js'
import { createGuide } from './guide.js'
import { placeSummary } from './places.js'

const el = (id) => document.getElementById(id)
function notify(message, error = false) {
  el('notice').classList.toggle('error', error)
  el('notice').textContent = message
}

async function start() {
  const { inventory, channels, applied } = await loadCatalogState(bundled)
  const guide = createGuide(bundled.channels, inventory)
  const initial = channels.map((c) => c.id)
  const byID = new Map(inventory.map((c) => [c.id, c]))
  let chosen = initial.slice()
  const rows = el('rows')
  if (catalogURL) {
    el('source').textContent = applied
      ? 'Selección de GitHub cargada'
      : 'GitHub no disponible o selección inválida · Usando catálogo local'
    el('source').classList.toggle('warning', !applied)
    const [, owner, repo, branch] = new URL(catalogURL).pathname.split('/')
    const link = el('repository')
    link.href = 'https://github.com/' + owner + '/' + repo + '/blob/' + branch + '/nexora.json'
    link.hidden = false
    el('mode').textContent =
      'Pide a la persona responsable de ' +
      owner +
      '/' +
      repo +
      ' que revise y actualice nexora.json en la rama ' +
      branch +
      '. La web consultará la selección al volver a abrirla.'
  } else {
    el('source').textContent = 'Borrador local · Sin conexión a GitHub'
    el('mode').textContent =
      'La sincronización está desactivada. Para activarla, el responsable debe guardar nexora.json en un repositorio público y configurar NEXORA_CATALOG_URL al compilar la web. Consulta docs/administracion.md en el proyecto.'
  }

  function reorder(id, shift) {
    const before = chosen.indexOf(id)
    chosen.splice(before, 1)
    chosen.splice(before + shift, 0, id)
    draw(id, shift)
  }
  function draw(activeID, step) {
    notify('')
    const enabled = new Set(chosen)
    const sorted = chosen
      .map((id) => byID.get(id))
      .concat(inventory.filter((c) => !enabled.has(c.id)))
    guide.search(el('query').value)
    const results = sorted.filter(guide.matches)
    const fragment = document.createDocumentFragment()
    let target
    for (const c of results) {
      const row = document.createElement('li')
      const label = document.createElement('label')
      const name = document.createElement('span')
      name.textContent = guide.label(c) + ' · ' + c.name
      const place = document.createElement('small')
      place.textContent = placeSummary(c)
      name.appendChild(place)
      const check = document.createElement('input')
      check.type = 'checkbox'
      check.checked = enabled.has(c.id)
      if (c.id === activeID) target = check
      check.onchange = () => {
        if (check.checked) chosen.push(c.id)
        else chosen.splice(chosen.indexOf(c.id), 1)
        draw(c.id)
      }
      label.append(check, name)
      row.appendChild(label)
      if (check.checked) {
        const i = chosen.indexOf(c.id)
        for (const shift of [-1, 1]) {
          const button = document.createElement('button')
          button.textContent = shift < 0 ? '↑' : '↓'
          button.title = (shift < 0 ? 'Subir ' : 'Bajar ') + c.name
          button.setAttribute('aria-label', button.title)
          button.disabled = i + shift < 0 || i + shift >= chosen.length
          button.onclick = () => reorder(c.id, shift)
          if (c.id === activeID && step === shift && !button.disabled) target = button
          row.appendChild(button)
        }
      }
      fragment.appendChild(row)
    }
    rows.textContent = ''
    rows.appendChild(fragment)
    if (target) target.focus()
    else rows.scrollTop = 0
    el('count').textContent = chosen.length + ' de ' + inventory.length + ' visibles'
    el('empty').hidden = results.length !== 0
    el('only').disabled = !el('query').value.trim() || !results.length
    el('only').onclick = () => {
      chosen = results.map((c) => c.id)
      resetSearch()
    }
    el('download').disabled = el('copy').disabled = !chosen.length
    if (!chosen.length) notify('Selecciona al menos un canal para guardar.', true)
  }
  function resetSearch() {
    el('query').value = ''
    draw()
  }
  el('query').oninput = () => draw()
  el('all').onclick = () => {
    const ids = new Set(chosen)
    chosen.push(...inventory.map((c) => c.id).filter((id) => !ids.has(id)))
    resetSearch()
  }
  el('reset').onclick = () => {
    chosen = initial.slice()
    resetSearch()
  }
  el('file').onchange = async (event) => {
    const input = event.target
    const file = input.files[0]
    if (!file) return
    try {
      if (file.size > maxSelectionBytes) throw Error('El archivo supera 64 KB.')
      const data = JSON.parse(await file.text())
      chosen = applySelection(data, inventory).map((c) => c.id)
      resetSearch()
      notify('Propuesta abierta en este navegador. Revisa el orden.')
    } catch (error) {
      notify(
        error instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : error.message,
        true,
      )
    } finally {
      input.value = ''
    }
  }
  function serialize() {
    const data = { version: 1, ids: chosen }
    applySelection(data, inventory)
    return JSON.stringify(data, null, 2) + '\n'
  }
  el('download').onclick = () => {
    const url = URL.createObjectURL(new Blob([serialize()], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'nexora.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    notify('Revisa la carpeta de descargas. El archivo sigue siendo un borrador.')
  }
  el('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(serialize())
      notify('Propuesta copiada. Puedes pegarla en el archivo nexora.json de GitHub.')
    } catch {
      notify('Este navegador impide copiar. Usa el botón de descarga.', true)
    }
  }
  el('editor').hidden = false
  draw()
}
start().catch(() => {
  el('source').textContent = 'No se pudo abrir el catálogo. Recarga la página.'
  el('source').classList.add('warning')
})
