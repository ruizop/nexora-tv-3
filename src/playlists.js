import { countries, chile } from './places.js'
// Los canales personales son independientes del inventario aprobado al compilar.
const key = 'nexora.lists.v1'
export const maxBytes = 1024 * 1024
export const maxChannels = 200

export function publicURL(value, hls = false) {
  let url
  try {
    url = new URL(String(value).trim())
  } catch {
    throw Error('Introduce una dirección HTTPS completa.')
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.href.length > 2048 ||
    !host.includes('.') ||
    host.startsWith('[') ||
    /(^|\.)(localhost|local|internal|lan)$/.test(host) ||
    /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host) ||
    [...url.searchParams.keys()].some((k) =>
      /^(token|access_token|auth|password|signature|key|api_key|x-amz-signature)$/i.test(k),
    )
  ) {
    throw Error('Usa HTTPS público, sin usuarios, claves ni tokens privados.')
  }
  if (hls && !/\.m3u8$/i.test(url.pathname)) throw Error('La señal HLS debe terminar en .m3u8.')
  url.hash = ''
  return url.href
}

export function listURL(value) {
  const url = new URL(publicURL(value))
  if (url.hostname === 'github.com') {
    const parts = url.pathname.split('/')
    if (parts[3] !== 'blob' || parts.length < 6)
      throw Error('En GitHub abre el archivo M3U o JSON y copia su enlace Raw.')
    parts.splice(3, 1)
    url.hostname = 'raw.githubusercontent.com'
    url.pathname = parts.join('/')
    url.search = ''
  }
  return url.href
}

function label(value, fallback) {
  return typeof value === 'string'
    ? value
        .replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '')
        .trim()
        .slice(0, 48) || fallback
    : fallback
}

// Algunas listas describen el país en group-title en vez de tvg-id.
// Se aceptan nombres completos, sin interpretar temas ni abreviaturas ambiguas.
const plainName = (text) =>
  text
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
const namedCountries = new Map(
  Object.keys(countries).map((code) => [plainName(countries[code]), code]),
)
const namedRegions = new Map(Object.keys(chile).map((code) => [plainName(chile[code]), code]))
function groupLocation(value) {
  const name = typeof value === 'string' ? plainName(value) : ''
  const region = namedRegions.get(name)
  return { country: region ? 'CL' : namedCountries.get(name), region }
}

function entries(text) {
  const data = text.replace(/^\uFEFF/, '').trim()
  if (/^[\[{]/.test(data)) {
    let json
    try {
      json = JSON.parse(data)
    } catch {
      throw Error('El JSON está incompleto o tiene un error de sintaxis.')
    }
    const rows = Array.isArray(json) ? json : json?.channels
    if (!Array.isArray(rows)) throw Error('El JSON debe contener una colección channels.')
    return rows
  }
  if (/^#EXT-X-/im.test(data))
    throw Error('Es una emisión HLS. Usa la opción «Canal» con la dirección .m3u8.')
  const rows = []
  let meta = {}
  for (const line of data.split(/\r?\n/)) {
    const s = line.trim()
    if (/^#EXTINF:/i.test(s)) {
      const name = s
        .replace(/"[^"]*"/g, (m) => m.replace(/,/g, ' '))
        .split(',')
        .slice(1)
        .join(',')
      meta = {
        name,
        country:
          s.match(/tvg-country="([a-z]{2})"/i)?.[1] ||
          s.match(/tvg-id="[^"]+\.([a-z]{2})(?:@[^"]+)?"/i)?.[1],
        region: s.match(/tvg-region="(CL-[a-z]{2})"/i)?.[1],
        category: s.match(/group-title="([^"]+)"/i)?.[1],
      }
    } else if (s && !s.startsWith('#')) {
      rows.push({ ...meta, stream: s })
      meta = {}
    }
  }
  return rows
}

export function parseList(text) {
  return parseEntries(text, maxChannels)
}

// En la revisión se elige un subconjunto. El almacenamiento mantiene su límite habitual.
export function reviewList(text) {
  return parseEntries(text, 5000)
}

function parseEntries(text, limit) {
  if (new TextEncoder().encode(text).length > maxBytes) throw Error('La lista supera 1 MB.')
  const rows = entries(text)
  const unique = new Map()
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue
    let stream
    try {
      stream = publicURL(item.stream || item.url, true)
    } catch {
      continue
    }
    const group = groupLocation(item.category)
    const code = String(item.country || group.country || '')
      .trim()
      .toUpperCase()
      .replace(/^GB$/, 'UK')
    const region = String(item.region || group.region || '')
      .trim()
      .toUpperCase()
    const regional = Object.prototype.hasOwnProperty.call(chile, region) && (!code || code === 'CL')
    const country = regional
      ? 'CL'
      : Object.prototype.hasOwnProperty.call(countries, code)
        ? code
        : ''
    if (!unique.has(stream))
      unique.set(stream, {
        name: label(item.name, new URL(stream).hostname),
        stream,
        country,
        region: regional ? region : '',
        category:
          country && country !== 'CL'
            ? 'Internacional'
            : regional || /^regional$/i.test(item.category)
              ? 'Regional'
              : /^nacional$/i.test(item.category)
                ? 'Nacional'
                : /^internacional$/i.test(item.category)
                  ? 'Internacional'
                  : 'Personal',
        city: label(item.city, 'Mi lista'),
        genre: label(item.genre, ''),
      })
    if (unique.size > limit)
      throw Error('El límite es de ' + limit + ' señales. Divide la lista e inténtalo de nuevo.')
  }
  if (!unique.size)
    throw Error(
      'No hay señales válidas. Usa una lista M3U o JSON con enlaces HTTPS directos a .m3u8.',
    )
  return { channels: [...unique.values()], skipped: rows.length - unique.size }
}

export async function fetchList(url, controller) {
  const timer = setTimeout(() => controller.abort(), 12000)
  try {
    const response = await fetch(listURL(url), {
      signal: controller.signal,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
    if (!response.ok)
      throw Error(
        'El servidor respondió con HTTP ' + response.status + '. Prueba con un archivo local.',
      )
    if (Number(response.headers.get('Content-Length')) > maxBytes)
      throw Error('La lista supera 1 MB.')
    const reader = response.body.getReader(),
      decoder = new TextDecoder()
    let size = 0,
      text = ''
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      size += chunk.value.length
      if (size > maxBytes) {
        controller.abort()
        throw Error('La lista supera 1 MB.')
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    return text + decoder.decode()
  } catch (err) {
    if (err.name === 'AbortError') throw Error('Se agotó el tiempo de espera. Vuelve a intentarlo.')
    if (err instanceof TypeError)
      throw Error(
        'No se pudo leer la URL. Revisa la red, los permisos CORS o carga el archivo desde tu equipo.',
      )
    throw err
  } finally {
    clearTimeout(timer)
  }
}

export function readLists() {
  const raw = JSON.parse(localStorage.getItem(key) || '[]')
  if (!Array.isArray(raw)) throw Error('Almacenamiento de listas inválido.')
  return raw.map((item) => {
    if (!/^[a-f0-9]{24}$/.test(item.id)) throw Error('Identificador de lista inválido.')
    return {
      id: item.id,
      name: label(item.name, 'Mi lista'),
      url: item.url ? listURL(item.url) : '',
      channels: parseList(JSON.stringify(item.channels)).channels,
    }
  })
}
export function writeLists(lists) {
  if (lists.reduce((total, l) => total + l.channels.length, 0) > maxChannels)
    throw Error(
      'Se admiten hasta 200 canales personales en total. Quita una lista antes de guardar.',
    )
  try {
    localStorage.setItem(key, JSON.stringify(lists))
  } catch {
    throw Error(
      'No se pudo guardar. Revisa el espacio y los permisos de almacenamiento del navegador.',
    )
  }
}

export function catalogForWeb(base, lists, active) {
  const current = lists.find((l) => l.id === active)
  const seen = new Map(base.map((c) => [c.stream, c]))
  const result = current ? [] : base.slice()
  for (const list of current ? [current] : lists) {
    for (const c of list.channels) {
      const known = seen.get(c.stream)
      if (known && !current) continue
      // No se incorpora ningún identificador ni HTML recibido de la lista.
      let h = 2166136261
      for (let i = 0; i < c.stream.length; i++) h = Math.imul(h ^ c.stream.charCodeAt(i), 16777619)
      const id = 'personal-' + list.id + '-' + (h >>> 0).toString(16)
      result.push(known || { ...c, id, personal: list.name })
      seen.set(c.stream, c)
    }
  }
  return result
}
