#!/usr/bin/env node
// Toont een gebouwd vak (dist/) lokaal, zoals GitHub Pages het doet: een adres
// zonder slash op het einde (…/les03) en de lege root (http://localhost:4173/)
// sturen door naar de juiste pagina, in plaats van een lege 404.
import fs from 'node:fs'
import path from 'node:path'
import { preview } from 'vite'
import { readCli, runMain, UserError } from './lib.mjs'

const USAGE = `Gebruik: npm run serve [-- opties]

  --outDir <map>        de gebouwde site (standaard: dist)
  --port <nummer>       poort (standaard: 4173)
  --strictPort          stoppen als de poort bezet is, in plaats van de volgende te nemen
  -h, --help            deze uitleg`

const hasIndex = dir => fs.existsSync(path.join(dir, 'index.html'))

// De map van het vak in dist/ (dist/besturingssystemen), als er maar één is.
function courseFolder(root) {
  const folders = fs.readdirSync(root, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && hasIndex(path.join(root, entry.name)))
  return folders.length === 1 ? folders[0].name : undefined
}

async function main() {
  const args = readCli(process.argv.slice(2), {
    outDir: { type: 'string' },
    port: { type: 'string' },
    strictPort: { type: 'boolean' },
  }, USAGE)
  const root = path.resolve(args.outDir || 'dist')
  if (!fs.existsSync(root)) throw new UserError(`${root} bestaat niet. Eerst bouwen: npm run build (of build:fast).`)
  const course = hasIndex(root) ? undefined : courseFolder(root)

  const redirects = (req, res, next) => {
    const url = new URL(req.url, 'http://localhost')
    const target = url.pathname === '/' && course ? `/${course}/`
      : !url.pathname.endsWith('/') && hasIndex(path.join(root, decodeURIComponent(url.pathname))) ? `${url.pathname}/`
        : undefined
    if (!target) return next()
    res.statusCode = 302
    res.setHeader('Location', target + url.search)
    res.end()
  }

  const server = await preview({
    configFile: false,
    logLevel: 'warn',
    build: { outDir: root },
    preview: { port: Number(args.port || 4173), strictPort: Boolean(args.strictPort) },
    plugins: [{ name: 'ap-redirects', configurePreviewServer: server => { server.middlewares.use(redirects) } }],
  })
  const address = server.resolvedUrls?.local[0] || `http://localhost:${args.port || 4173}/`
  console.log(`Het vak staat op ${address}${course ? `${course}/` : ''}  (stoppen: Ctrl+C)`)
}

runMain(main)
