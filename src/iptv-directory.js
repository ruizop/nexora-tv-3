import { countries } from './places.js'

const directory = 'https://iptv-org.github.io/iptv/countries/'

export function countryURL(code) {
  if (!Object.prototype.hasOwnProperty.call(countries, code)) return ''
  return directory + code.toLowerCase() + '.m3u'
}

// El texto de una guía de instalación es solo texto. Se reconoce exclusivamente
// la portada del directorio o una URL concreta de país, sin cambiar otros enlaces.
export function directoryEntry(value) {
  const text = value
    .trim()
    .replace(/^#\s*install dependencies\\?\s*/i, '')
    .replace(/^https\\:/i, 'https:')
  const home = /^https:\/\/iptv-org\.github\.io(?:\/iptv(?:\/index\.m3u)?)?\/?$/i.test(text)
  const match = text.match(/^https:\/\/iptv-org\.github\.io\/iptv\/countries\/([a-z]{2})\.m3u$/i)
  const code = home ? 'CL' : match?.[1]?.toUpperCase()
  if (!countryURL(code)) return null
  return { code, home, url: countryURL(code), title: 'IPTV-org · ' + countries[code] }
}
