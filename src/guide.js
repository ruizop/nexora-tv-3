import { countries, chile, matchesPlace, searchPlace } from './places.js'
// La numeración sigue el orden integrado, aunque la actualización remota
// reordene canales o se esté viendo un subconjunto de favoritos.
function fold(value) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function createGuide(bundled, channels) {
  const numbers = new Map(bundled.map((c, i) => [c.id, i + 1]))
  const entries = new Map()
  const byNumber = new Map()
  for (const c of channels) {
    if (!numbers.has(c.id)) numbers.set(c.id, numbers.size + 1)
    const number = numbers.get(c.id)
    const label = String(number).padStart(3, '0')
    const text = fold([c.name, c.city, c.category, c.personal, searchPlace(c)].join(' '))
    entries.set(c, { label, text })
    byNumber.set(number, c)
  }
  let terms = []
  let code
  return {
    label: (c) => entries.get(c).label,
    lookup: (digits) => byNumber.get(Number(digits)),
    search(value) {
      const key = value.trim().toUpperCase().replace(/^GB$/, 'UK')
      code = countries[key] || chile[key] ? key : null
      terms = fold(value).split(/\s+/).filter(Boolean)
    },
    matches(c) {
      if (code) return matchesPlace(c, code)
      const entry = entries.get(c)
      return terms.every(
        (word) =>
          entry.text.includes(word) ||
          entry.label.startsWith(word) ||
          (/^\d+$/.test(word) && Number(word) === Number(entry.label)),
      )
    },
  }
}

// No descargamos la señal mientras se está escribiendo el número.
export function createDial(panel, guide, tune) {
  let digits = ''
  let timer
  function cancel() {
    clearTimeout(timer)
    const pending = digits.length > 0
    digits = ''
    panel.hidden = true
    panel.textContent = ''
    return pending
  }
  function confirm() {
    const channel = guide.lookup(digits)
    cancel()
    if (channel) tune(channel)
    else {
      panel.hidden = false
      panel.textContent = 'Número fuera de la lista'
      timer = setTimeout(cancel, 1800)
    }
  }
  function handle(key, repeat) {
    if (/^[0-9]$/.test(key)) {
      if (repeat) return true
      if (digits.length === 3) digits = ''
      digits += key
      const channel = guide.lookup(digits)
      panel.hidden = false
      panel.textContent = digits + (channel ? ' · ' + channel.name : ' …')
      clearTimeout(timer)
      timer = setTimeout(confirm, 2000)
      return true
    }
    if (!digits) return false
    if (['Enter', 'OK', 'Select'].includes(key)) {
      if (!repeat) confirm()
      return true
    }
    cancel()
    return ['Back', 'Backspace', 'Escape', 'Return', 'GoBack'].includes(key)
  }
  return { cancel, handle }
}
