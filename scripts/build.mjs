import { build } from 'esbuild'
import { cp, copyFile, readFile, writeFile, rm } from 'node:fs/promises'
import { validateCatalog } from '../src/catalog.js'

validateCatalog(JSON.parse(await readFile('public/channels.json', 'utf8')))
await rm('dist', { recursive: true, force: true })
await cp('public', 'dist', { recursive: true })
await copyFile('node_modules/hls.js/dist/hls.min.js', 'dist/hls.min.js')
await copyFile('node_modules/hls.js/LICENSE', 'dist/hls-LICENSE.txt')
const font = 'node_modules/@fontsource-variable/manrope/'
await copyFile(font + 'files/manrope-latin-wght-normal.woff2', 'dist/manrope.woff2')
await copyFile(font + 'LICENSE', 'dist/manrope-LICENSE.txt')
await build({
  entryPoints: { app: 'src/app.js', listas: 'src/lists-page.js', privado: 'src/privado.js', samsung: 'src/samsung.js' },
  bundle: true,
  minify: true,
  target: 'chrome63',
  outdir: 'dist',
})
await rm('dist-tizen', { recursive: true, force: true })
await cp('dist', 'dist-tizen', { recursive: true })
await cp('tizen', 'dist-tizen', { recursive: true })
const html = await readFile('dist/samsung.html', 'utf8')
await writeFile(
  'dist-tizen/index.html',
  html.replace('<!-- TV -->', '<script src="$WEBAPIS/webapis/webapis.js"></script>'),
)
