// La URL de cada señal debe coincidir con el inventario revisado al compilar.
// Se permiten cambios de orden, presentación y bajas sin instalar otra versión.
export function validateCatalog(data, trusted) {
  if (!data || data.version !== 1 || !Array.isArray(data.channels) || !data.channels.length) {
    throw new Error('Catálogo incompatible o vacío')
  }
  const reviewed = trusted && new Map(trusted.channels.map((c) => [c.id, c]))
  const ids = new Set()
  for (const c of data.channels) {
    if (
      !c ||
      typeof c.id !== 'string' ||
      !/^[a-z0-9-]+$/.test(c.id) ||
      ids.has(c.id) ||
      !['Nacional', 'Regional', 'Internacional'].includes(c.category) ||
      ![c.name, c.city, c.genre].every((v) => typeof v === 'string' && v.trim() && v.length <= 36)
    ) {
      throw new Error('Ficha de canal inválida')
    }
    ids.add(c.id)
    for (const url of [c.source, c.stream]) {
      const parsed = new URL(url)
      if (
        parsed.protocol !== 'https:' ||
        parsed.username ||
        parsed.password ||
        parsed.href !== url
      ) {
        throw new Error('Origen inseguro')
      }
    }
    if (!new URL(c.stream).pathname.endsWith('.m3u8')) throw new Error('Se requiere HLS')
    if (
      reviewed &&
      (reviewed.get(c.id)?.source !== c.source || reviewed.get(c.id)?.stream !== c.stream)
    ) {
      throw new Error('Señal sin revisar')
    }
  }
  return data.channels
}

// Validar antes de incrustar la dirección en los paquetes públicos.
// Se admite una sola rama, sin credenciales, parámetros ni redirecciones.
export function validateCatalogURL(url) {
  if (url === '') return ''
  if (
    typeof url !== 'string' ||
    !/^https:\/\/raw\.githubusercontent\.com\/[a-zA-Z0-9-]{1,39}\/[a-zA-Z0-9_.-]{1,100}\/[a-zA-Z0-9_.-]{1,100}\/nexora\.json$/.test(
      url,
    ) ||
    url.includes('..') ||
    new URL(url).href !== url
  )
    throw Error('NEXORA_CATALOG_URL debe apuntar al archivo público nexora.json en GitHub Raw.')
  return url
}

export const catalogURL = typeof __CATALOG_URL__ === 'undefined' ? '' : __CATALOG_URL__
export const maxSelectionBytes = 64 * 1024

// El documento remoto solo puede filtrar y ordenar objetos del catálogo revisado.
// Rechazar todo el documento evita presentar como válido un cambio parcial.
export function applySelection(data, channels) {
  if (
    !data ||
    data.version !== 1 ||
    Object.keys(data).length !== 2 ||
    !Array.isArray(data.ids) ||
    !data.ids.length ||
    data.ids.length > channels.length ||
    new Set(data.ids).size !== data.ids.length
  )
    throw Error(
      'Revisa la versión y el listado de identificadores. Deben ser únicos y no estar vacíos.',
    )
  const byID = new Map(channels.map((channel) => [channel.id, channel]))
  return data.ids.map((id) => {
    if (!byID.has(id)) throw Error('Hay canales que no pertenecen a esta versión de Nexora TV.')
    return byID.get(id)
  })
}

async function fetchSelection(url, signal) {
  const res = await fetch(validateCatalogURL(url), {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    cache: 'no-store',
    signal,
  })
  if (!res.ok || Number(res.headers.get('Content-Length')) > maxSelectionBytes)
    throw Error('No se pudo leer la selección.')
  const reader = res.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > maxSelectionBytes) {
      reader.cancel().catch(() => {})
      throw Error('La selección supera los 64 KB.')
    }
    text += decoder.decode(value, { stream: true })
  }
  return JSON.parse(text + decoder.decode())
}

// El mismo plazo rige para la conexión y la recepción del cuerpo completo.
async function limited(request, fallback) {
  const controller = typeof AbortController !== 'undefined' && new AbortController()
  let timer
  try {
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => resolve(fallback), 2500)
    })
    return await Promise.race([request(controller ? controller.signal : undefined), deadline])
  } catch {
    return fallback
  } finally {
    clearTimeout(timer)
    if (controller) controller.abort()
  }
}

export async function loadCatalogState(bundled, url = catalogURL) {
  const fallback = validateCatalog(bundled)
  const web = /^https?:$/.test(location.protocol)
  const useRemote = web && url && !(typeof window !== 'undefined' && window.NexoraAndroid)
  const [inventory, rule] = await Promise.all([
    web
      ? limited(async (signal) => {
          const res = await fetch('./channels.json', { cache: 'no-cache', signal })
          return res.ok ? validateCatalog(await res.json(), bundled) : fallback
        }, fallback)
      : fallback,
    useRemote ? limited((signal) => fetchSelection(url, signal), null) : null,
  ])
  if (rule) {
    try {
      return { inventory, channels: applySelection(rule, inventory), applied: true }
    } catch {
      /* Una selección inválida deja el inventario local intacto. */
    }
  }
  return { inventory, channels: inventory, applied: false }
}

export async function loadCatalog(bundled) {
  return (await loadCatalogState(bundled)).channels
}
