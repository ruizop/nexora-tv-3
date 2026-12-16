import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
const types = {
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
}
// En la vista privada solo se sirven los archivos de esta edición con nombre exacto.
const directory = process.env.NEXORA_DOWNLOADS
const release = JSON.parse(await readFile('./dist/version.json', 'utf8'))
const files = new Set(
  [
    'Mac.zip',
    'Windows.exe',
    'Proyecto.zip',
    'GitHub.zip',
    'Tizen.zip',
    'Android.apk',
    'Manual.pdf',
    'Chile.m3u',
    'Mundo.m3u',
    'SHA256.txt',
  ].map((suffix) => '/' + release.serial + '-' + suffix),
)
const previous = new Set([
  '/Nexora-TV-GitHub-1.1.zip',
  '/Nexora-TV-1.1.zip',
  '/github.html',
  '/escritorio.html',
  '/descargar-listas.html',
  '/descargar.html',
  '/descargas.html',
  '/Nexora-TV-Mac.zip',
  '/Nexora-TV-Windows.exe',
])
const port = Number(process.env.PORT || 3000)
createServer(async (req, res) => {
  try {
    let path = new URL(req.url, 'http://localhost').pathname
    if (path === '/') path = '/index.html'
    if (
      directory &&
      (previous.has(path) ||
        /^\/NXTV-0006-(?:Mac\.zip|Proyecto\.zip|Tizen\.zip|Windows\.exe|Android\.apk|Manual\.pdf|Chile\.m3u|Mundo\.m3u|SHA256\.txt)$/.test(
          path,
        ))
    ) {
      res.writeHead(302, { Location: '/pruebas.html', 'Cache-Control': 'no-store' }).end()
      return
    }
    if (directory && path === '/pruebas.html') {
      const page = await readFile('./desktop/descargas.html', 'utf8')
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(page.replace(/{{(serial|version|channels)}}/g, (_, name) => release[name]))
      return
    }
    if (directory && files.has(path)) {
      const body = await readFile(directory + path)
      res.writeHead(200, {
        'Content-Type': path.endsWith('.zip') ? 'application/zip' : 'application/octet-stream',
        'Content-Disposition': 'attachment; filename="' + path.slice(1) + '"',
        'Content-Length': body.length,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      })
      res.end(body)
      return
    }
    if (!/^\/[\w.-]+$/.test(path) || !types[extname(path)]) throw Error()
    const body = await readFile('./dist' + path)
    res.writeHead(200, { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-store' })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, process.env.HOST || '127.0.0.1', () => console.log('Nexora TV en puerto ' + port))
