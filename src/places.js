import { flag } from './icons.js'
import data from './places.json' with { type: 'json' }

export const { countries, chile, regions } = data
export const groups = {
  LATAM: 'Latinoamérica',
  SOUTHAM: 'Sudamérica',
  CENAMER: 'Centroamérica',
  CARIB: 'Caribe',
  WORLD: 'Otros países',
}
const labels = {
  all: 'Todos los países',
  Regional: 'Todas las regiones',
  Nacional: 'Nacionales de Chile',
  Internacional: 'Internacionales',
  saved: 'Favoritos',
  ...groups,
  ...countries,
  ...chile,
}

export function placeName(code) {
  return Object.prototype.hasOwnProperty.call(labels, code) ? labels[code] : ''
}

export function matchesPlace(c, code) {
  if (code === 'all') return true
  if (code === 'Internacional')
    return c.country ? c.country !== 'CL' : c.category === 'Internacional'
  if (code === 'WORLD')
    return (
      !!c.country &&
      !['LATAM', 'CARIB', 'SOUTHAM', 'CENAMER'].some((g) => regions[g].includes(c.country))
    )
  if (Object.prototype.hasOwnProperty.call(regions, code)) return regions[code].includes(c.country)
  return (
    c.category === code || c.country === code || c.region === code || !!c.coverage?.includes(code)
  )
}

export function placeSummary(c) {
  const place = countries[c.country]
  if (c.personal) return [place, c.personal].filter(Boolean).join(' · ')
  if (c.country !== 'CL') return [place || c.city, c.country].filter(Boolean).join(' · ')
  if (c.category === 'Nacional') return 'Chile · Nacional'
  const region = chile[c.region]
  return [c.city, region && region !== c.city ? region : 'Chile'].join(' · ')
}

export function searchPlace(c) {
  return [
    countries[c.country],
    chile[c.region],
    ...(c.coverage || []).map((k) => chile[k]),
    ...Object.keys(groups)
      .filter((k) => matchesPlace(c, k))
      .map((k) => groups[k]),
  ].join(' ')
}

// Chile, los países con frontera terrestre y luego las demás capitales
// latinoamericanas por distancia aproximada a Santiago. No requiere GPS.
const nearChile =
  'CL AR BO PE UY PY BR EC CO GF PA VE CR NI MQ HN GP SV GT BL DO HT MF PR CU MX'.split(' ')
const order = new Map(nearChile.map((code, index) => [code, index]))
const countryRank = (code) => (order.has(code) ? order.get(code) : nearChile.length)

export function availableCountries(codes) {
  return [...new Set(codes)]
    .filter((code) => Object.prototype.hasOwnProperty.call(countries, code))
    .sort(
      (a, b) => countryRank(a) - countryRank(b) || countries[a].localeCompare(countries[b], 'es'),
    )
}

// Un solo nivel por zona. Las flechas recorren solo las opciones disponibles.
export function createPicker(dialog, channels, choose) {
  const options = dialog.querySelector('#options')
  const title = dialog.querySelector('#placeTitle')
  const backButton = dialog.querySelector('#parentPlaces')
  const known = availableCountries(channels.map((c) => c.country))
  const counts = new Map()
  for (const c of channels) {
    if (c.country) counts.set(c.country, (counts.get(c.country) || 0) + 1)
  }
  function count(code) {
    if (!counts.has(code)) counts.set(code, channels.filter((c) => matchesPlace(c, code)).length)
    return counts.get(code)
  }
  let section = ''
  let current = 'all'

  function draw(group, preferred) {
    section = group
    backButton.hidden = !group
    title.textContent =
      group === 'Regional' ? 'Regiones de Chile' : groups[group] || 'País y región'
    options.textContent = ''
    let target
    function add(code, label, child = false) {
      const total = count(code)
      const button = document.createElement('button')
      button.dataset.place = code
      const name = document.createElement('span')
      name.textContent = label || placeName(code)
      if (countries[code]) name.insertAdjacentHTML('afterbegin', flag(code))
      const detail = document.createElement('span')
      detail.textContent = total ? (child ? total + ' ›' : String(total)) : 'Sin señal'
      button.appendChild(name)
      button.appendChild(detail)
      button.disabled = !total
      if (!child) button.setAttribute('aria-pressed', String(code === current))
      if (code === preferred && total) target = button
      button.onclick = () => {
        if (child) {
          draw(code, current)
          return
        }
        dialog.close()
        choose(code)
      }
      options.appendChild(button)
    }
    function heading(text) {
      const label = document.createElement('div')
      label.className = 'place-heading'
      label.textContent = text
      options.appendChild(label)
    }
    function countryOption(code) {
      add(code, countries[code] + ' · ' + code)
    }
    if (!group) {
      let lastHeading
      for (const code of known) {
        const title =
          countryRank(code) < 4
            ? 'Chile y países vecinos'
            : order.has(code)
              ? 'Más de Latinoamérica'
              : 'Otros países'
        if (title !== lastHeading) heading(title)
        lastHeading = title
        countryOption(code)
      }
      if (known.length) heading('Ver por zona')
      add('all', 'Todos los canales')
      if (count('Nacional')) add('Nacional')
      if (count('Regional')) add('Regional', 'Regiones de Chile', true)
      if (count('Internacional')) add('Internacional', 'Fuera de Chile')
      for (const code of Object.keys(groups)) if (count(code)) add(code, groups[code], true)
      if (preferred === 'all') target = null
    } else if (group === 'Regional') {
      add('Regional')
      for (const code of Object.keys(chile)) add(code)
    } else {
      for (const code of known) {
        if (matchesPlace({ country: code }, group)) countryOption(code)
      }
      add(group, 'Ver todos · ' + groups[group])
    }
    options.scrollTop = 0
    ;(target || options.querySelector('button:not(:disabled)') || backButton).focus()
  }

  function back() {
    if (section) draw('', section)
    else dialog.close()
  }
  backButton.onclick = back
  dialog.querySelector('#closeTopics').onclick = () => dialog.close()
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault()
    back()
  })
  return {
    back,
    open(code, group = '') {
      current = code
      dialog.showModal()
      draw(group, code)
    },
  }
}
