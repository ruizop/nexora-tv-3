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
// Solo durante la vista previa privada que incluye las descargas de escritorio.
const packages = new Set(['/Nexora-TV-Windows.exe', '/Nexora-TV-Mac.zip'])
// Descargas opcionales de la compilación de pruebas, fuera de dist y de Vercel.
const files = new Set([
  '/Nexora-TV-1.1.zip', '/Nexora-TV-1.1-debug.apk', '/Nexora-TV-Tizen-1.1.zip',
  '/Manual-Nexora-TV-1.1.pdf', '/Chile.m3u', '/Mundo.m3u',
  '/Nexora-TV-GitHub-1.1.zip', '/SHA256-1.1.txt',
])
const port = Number(process.env.PORT || 3000)
createServer(async (req, res) => {
  try {
    let path = new URL(req.url, 'http://localhost').pathname
    if (path === '/') path = '/index.html'
    const download = process.env.NEXORA_DOWNLOADS && files.has(path)
    if (process.env.NEXORA_DESKTOP === '1' && (packages.has(path) || download)) {
      const body = await readFile((download ? process.env.NEXORA_DOWNLOADS : './desktop/out') + path)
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
