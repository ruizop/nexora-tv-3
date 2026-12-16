import { build } from 'esbuild'
import { cp, copyFile, readFile, writeFile, rm } from 'node:fs/promises'
import { validateCatalog, validateCatalogURL } from '../src/catalog.js'
import qrcode from 'qrcode-generator'

// La dirección pública jamás incluye la URL de prueba, consultas privadas o el canal elegido.
const publicUrl = 'https://nexora-tv-3.vercel.app/'
const qr = qrcode(0, 'M')
qr.addData(publicUrl)
qr.make()
const remoteURL = validateCatalogURL(process.env.NEXORA_CATALOG_URL || '')

const { version, nexoraBuild: buildNumber } = JSON.parse(await readFile('package.json', 'utf8'))
if (!Number.isSafeInteger(buildNumber) || buildNumber < 1 || !/^\d+\.\d+\.\d+$/.test(version)) {
  throw Error('Revisa la versión y número de edición de Nexora TV')
}
const serial = 'NXTV-' + String(buildNumber).padStart(4, '0')
const channels = validateCatalog(JSON.parse(await readFile('public/channels.json', 'utf8')))
const release = { version, buildNumber, serial, channels: channels.length }
const config = await readFile('tizen/config.xml', 'utf8')
if (!config.includes('version="' + version + '" viewmodes='))
  throw Error('Revisa la versión de Tizen')
await rm('dist', { recursive: true, force: true })
await cp('public', 'dist', { recursive: true })
await writeFile('dist/compartir.svg', qr.createSvgTag({ cellSize: 6, margin: 24, scalable: true }))
await writeFile('dist/version.json', JSON.stringify(release, null, 2) + '\n')
for (const file of ['dist/index.html', 'dist/manual.html']) {
  const page = await readFile(file, 'utf8')
  await writeFile(
    file,
    page
      .replace(/{{publicUrl}}/g, publicUrl)
      .replace(/{{serial}}/g, serial)
      .replace(/{{version}}/g, version),
  )
}
await copyFile('node_modules/hls.js/dist/hls.min.js', 'dist/hls.min.js')
await copyFile('node_modules/hls.js/LICENSE', 'dist/hls-LICENSE.txt')
const font = 'node_modules/@fontsource-variable/manrope/'
await copyFile(font + 'files/manrope-latin-wght-normal.woff2', 'dist/manrope.woff2')
await copyFile(font + 'LICENSE', 'dist/manrope-LICENSE.txt')
await build({
  define: { __CATALOG_URL__: JSON.stringify(remoteURL) },
  entryPoints: {
    administrar: 'src/admin.js',
    app: 'src/app.js',
    listas: 'src/lists-page.js',
    privado: 'src/privado.js',
  },
  bundle: true,
  minify: true,
  target: 'chrome63',
  outdir: 'dist',
})
await rm('dist-tizen', { recursive: true, force: true })
await cp('dist', 'dist-tizen', { recursive: true })
await cp('tizen', 'dist-tizen', { recursive: true })
const html = await readFile('dist/index.html', 'utf8')
await writeFile(
  'dist-tizen/index.html',
  html.replace('<!-- TV -->', '<script src="$WEBAPIS/webapis/webapis.js"></script>'),
)
