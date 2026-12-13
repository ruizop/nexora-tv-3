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

export async function loadCatalog(bundled) {
  if (/^https?:$/.test(location.protocol)) {
    let timer
    try {
      const remote = (async () => {
        const res = await fetch('./channels.json', { cache: 'no-cache' })
        if (res.ok) return validateCatalog(await res.json(), bundled)
        return validateCatalog(bundled)
      })()
      // El servidor puede aceptar la conexión y nunca enviar el cuerpo.
      const deadline = new Promise((resolve) => {
        timer = setTimeout(() => resolve(validateCatalog(bundled)), 2500)
      })
      return await Promise.race([remote, deadline])
    } catch (_) {
      /* Se puede iniciar con el catálogo integrado. */
    } finally {
      clearTimeout(timer)
    }
  }
  return validateCatalog(bundled)
}
