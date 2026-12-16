import { availableCountries, countries, chile } from './places.js'

const pageSize = 40
const fold = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()

// Limita los elementos en pantalla aunque el archivo traiga cientos de canales.
export function setupReview() {
  const $ = (id) => document.getElementById(id)
  const list = $('review')
  const marked = new Set()
  let rows = [],
    visible = [],
    page = 0,
    limit = 0
  function refresh() {
    $('saveList').disabled = !marked.size || !$('authorized').checked
    $('authorized').disabled = !marked.size
    $('pickCount').textContent =
      limit === 0
        ? 'No hay cupos libres. Quita una lista o actualiza una ya guardada.'
        : 'Marcados ' + marked.size + ' de ' + limit + ' cupos disponibles'
    $('pickPage').disabled = !visible.length || marked.size >= limit
    $('pickNone').disabled = !marked.size
    for (const item of list.querySelectorAll('input')) {
      item.disabled = !item.checked && marked.size >= limit
    }
  }
  function changed() {
    $('authorized').checked = false
    refresh()
  }
  function currentPage() {
    return visible.slice(page * pageSize, (page + 1) * pageSize)
  }
  function draw() {
    list.textContent = ''
    const pages = Math.ceil(visible.length / pageSize)
    $('pager').hidden = pages < 2
    $('reviewPage').textContent = page + 1 + ' / ' + pages
    $('previousPage').disabled = page === 0
    $('nextPage').disabled = page + 1 >= pages
    if (!visible.length) list.textContent = 'No hay coincidencias.'
    for (const channel of currentPage()) {
      const li = document.createElement('li')
      const label = document.createElement('label')
      const box = document.createElement('input')
      box.type = 'checkbox'
      box.checked = marked.has(channel)
      box.onchange = () => {
        if (box.checked && marked.size < limit) marked.add(channel)
        else marked.delete(channel)
        box.checked = marked.has(channel)
        changed()
      }
      const span = document.createElement('span')
      span.textContent = channel.name
      const small = document.createElement('small')
      small.textContent = [
        chile[channel.region] || countries[channel.country],
        new URL(channel.stream).hostname,
      ]
        .filter(Boolean)
        .join(' · ')
      span.appendChild(small)
      label.append(box, span)
      li.appendChild(label)
      list.appendChild(li)
    }
    list.scrollTop = 0
    refresh()
  }
  function filter() {
    const code = $('pickCountry').value
    const search = fold($('pickName').value)
    visible = rows.filter(
      (c) => (!code || c.country === code) && (!search || fold(c.name).includes(search)),
    )
    page = 0
    draw()
  }
  $('pickName').oninput = filter
  $('pickCountry').onchange = filter
  $('previousPage').onclick = () => {
    page--
    draw()
  }
  $('nextPage').onclick = () => {
    page++
    draw()
  }
  $('authorized').onchange = refresh
  $('pickPage').onclick = () => {
    for (const c of currentPage()) {
      if (marked.size >= limit) break
      marked.add(c)
    }
    changed()
    draw()
  }
  $('pickNone').onclick = () => {
    marked.clear()
    changed()
    draw()
  }
  return {
    start(channels, capacity, prior, community) {
      rows = channels
      limit = capacity
      marked.clear()
      if (prior) {
        const previous = new Set(prior.channels.map((c) => c.stream))
        for (const c of rows) if (previous.has(c.stream) && marked.size < limit) marked.add(c)
      } else if (!community && rows.length <= limit) {
        for (const c of rows) marked.add(c)
      }
      $('pickTools').hidden = rows.length < 6
      $('pickName').value = ''
      const select = $('pickCountry')
      select.textContent = ''
      select.appendChild(new Option('Todos los países · ' + rows.length, ''))
      const counts = new Map()
      for (const { country } of rows) counts.set(country, (counts.get(country) || 0) + 1)
      for (const code of availableCountries([...counts.keys()])) {
        select.appendChild(new Option(countries[code] + ' · ' + counts.get(code), code))
      }
      select.value = ''
      filter()
    },
    selected: () => rows.filter((c) => marked.has(c)),
  }
}
