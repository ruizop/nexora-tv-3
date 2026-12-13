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
const port = Number(process.env.PORT || 3000)
createServer(async (req, res) => {
  try {
    let path = new URL(req.url, 'http://localhost').pathname
    if (path === '/') path = '/index.html'
    if (!/^\/[\w.-]+$/.test(path) || !types[extname(path)]) throw Error()
    const body = await readFile('./dist' + path)
    res.writeHead(200, { 'Content-Type': types[extname(path)], 'Cache-Control': 'no-store' })
    res.end(body)
  } catch {
    res.writeHead(404).end()
  }
}).listen(port, process.env.HOST || '127.0.0.1', () => console.log('Nexora TV en puerto ' + port))
