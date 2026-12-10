#!/usr/bin/env node
// Bouwt een vak: per deck een Slidev-site (+ PDF en notes.html) en een vakpagina.
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import fg from 'fast-glob'
import fse from 'fs-extra'
import { PDFDocument, PDFName } from 'pdf-lib'
import {
  engineRoot,
  engineDescription,
  checkOutDir,
  copyIfExists,
  readCli,
  runMain,
  runSlidev,
  UserError,
  writeNotesHtml,
  writeCourseIndex,
} from './lib.mjs'
import { courseWorkName, loadCourse, prepareDeckWorkdir, renderDeck, deckEntry, normalizeNotesMode, overviewOf } from './course.mjs'
import { lintCourse } from './lint.mjs'

// Een vak met varianten (variants: in course.yml) wordt per variant een eigen
// site, in <out>/<variant>/, met op <out>/ een pagina om de variant te kiezen.

const USAGE = `Gebruik: npm run build:course -- --course <vakrepo> [opties]

  --course <map>        de vakrepo (standaard: de huidige map)
  --out <map>           uitvoer (standaard: <vakrepo>/dist); wordt eerst leeggemaakt
  --base <pad>          URL-pad van de site, bv. /mijn-vak/ (standaard: /)
  --decks <a,b>         enkel deze decks (slugs, met komma's)
  --skip-export         geen PDF's (veel sneller)
  --notes-mode <modus>  external, presenter of inline voor deze build
  --strict              stop bij een waarschuwing (een tikfout in een sleutel,
                        klasse, lay-out of component); voor CI
  --cache <map>         bewaar elk gebouwd deck in deze map; een deck dat niet
                        veranderde (Markdown, bestanden, vak, engine) komt de
                        volgende keer uit de cache in plaats van opnieuw
                        gebouwd te worden; voor CI
  -h, --help            deze uitleg`

let courseDir, outDir, baseRoot, skipExport, notesModeArg, onlyDecks, strict, cacheDir
const usedCache = new Set()
let cacheHits = 0

async function main() {
  const args = readCli(process.argv.slice(2), {
    'course': { type: 'string' },
    'out': { type: 'string' },
    'base': { type: 'string' },
    'decks': { type: 'string' },
    'skip-export': { type: 'boolean' },
    'notes-mode': { type: 'string' },
    'strict': { type: 'boolean' },
    'cache': { type: 'string' },
  }, USAGE)
  courseDir = path.resolve(args.course || process.cwd())
  outDir = path.resolve(args.out || path.join(courseDir, 'dist'))
  baseRoot = normalizeBase(args.base || '/')
  skipExport = Boolean(args['skip-export'])
  notesModeArg = args['notes-mode'] ? normalizeNotesMode(args['notes-mode']) : undefined
  onlyDecks = args.decks ? args.decks.split(',').map(s => s.trim()).filter(Boolean) : null
  strict = Boolean(args.strict)
  cacheDir = args.cache ? path.resolve(args.cache) : null

  console.log(engineDescription())
  // Eerst alles nakijken, pas dan iets wissen.
  const course = await loadCourse(courseDir)
  const sites = course.variants.length
    ? await Promise.all(course.variants.map(variant => loadCourse(courseDir, { variant: variant.name })))
    : [course]
  if (onlyDecks) {
    const known = [...new Set(sites.flatMap(config => config.decks.map(d => d.slug)))]
    const unknown = onlyDecks.filter(slug => !known.includes(slug))
    if (unknown.length) throw new UserError(`Geen deck ${unknown.join(', ')}. Decks van dit vak: ${known.join(', ')}`)
  }
  const warnings = await lintCourse(courseDir, sites.flatMap(config => config.decks))
  for (const warning of warnings) console.warn(`[engine] ${warning}`)
  if (strict && warnings.length)
    throw new UserError(`--strict: ${warnings.length} ${warnings.length === 1 ? 'waarschuwing' : 'waarschuwingen'} (hierboven). Verbeter ze, of bouw zonder --strict.`)
  if (!skipExport) await checkChromium()
  await checkOutDir(outDir, courseDir)
  await fse.emptyDir(outDir)
  // GitHub Pages draait anders Jekyll op de site, en Jekyll laat mappen die
  // met een _ beginnen weg. Ook het teken voor checkOutDir: dit is een build.
  // Meteen, zodat ook een build die halverwege stopt opnieuw mag.
  await fs.writeFile(path.join(outDir, '.nojekyll'), '')

  if (course.variants.length) {
    for (const config of sites) await buildSite(config, path.join(outDir, config.variant), `${baseRoot}${config.variant}/`)
    await copyThemeAssets(outDir)
    await writeCourseIndex({
      outFile: path.join(outDir, 'index.html'),
      title: course.courseTitle,
      description: course.courseDescription,
      author: course.author,
      date: course.date,
      decks: sites.map(config => ({
        slug: config.variant,
        label: course.variants.find(v => v.name === config.variant).label,
        title: config.title,
        outline: config.decks.map(deck => ({ title: deck.title, slide: deck.slug })),
        count: `${config.decks.length} ${config.decks.length === 1 ? 'deck' : 'decks'}`,
        open: 'Openen',
      })),
    })
    await writeOldUrlRedirects(outDir, baseRoot, sites)
  }
  else {
    await buildSite(course, outDir, baseRoot)
  }
  if (cacheDir) {
    console.log(`\n[build] ${cacheHits} van ${usedCache.size} decks uit de cache.`)
    // Wat deze build niet gebruikte, is voorbij (enkel bij een volledige build).
    if (!onlyDecks && existsSync(cacheDir))
      for (const entry of await fs.readdir(cacheDir))
        if (!usedCache.has(entry)) await fse.remove(path.join(cacheDir, entry))
  }
  // Opnieuw geëxporteerd: zichtbaar houden, ook als het daarna lukte.
  if (exportRetries) console.warn(`\n[build] ${exportRetries} PDF-export(s) moesten opnieuw.`)
  console.log(`\nKlaar: ${outDir}`)
}

// Eén site: de decks (van één variant) en hun vakpagina, in siteDir op siteBase.
async function buildSite(config, siteDir, siteBase) {
  const decks = onlyDecks ? config.decks.filter(d => onlyDecks.includes(d.slug)) : config.decks
  const workRoot = path.join(engineRoot, '.slidev-work', courseWorkName(config), config.variant)
  await copyThemeAssets(siteDir)
  const builtDecks = []
  for (const deck of decks) builtDecks.push(await buildDeck({ config, deck, workRoot, siteDir, siteBase }))
  await writeCourseIndex({
    outFile: path.join(siteDir, 'index.html'),
    title: config.title,
    description: config.description,
    author: config.author,
    date: config.date,
    decks: builtDecks,
  })
}

// Kreeg een vak later varianten, dan staat les01 niet meer op /vak/les01/ maar
// op /vak/iot/les01/: een link uit Digitap gaf dan een 404. GitHub Pages toont
// bij een onbekend adres /404.html; die stuurt /vak/les01/… door naar de
// eerste variant met dat deck (ook /vak/les01/5/ en slides.pdf).
async function writeOldUrlRedirects(outDir, base, sites) {
  const decks = {}
  for (const config of sites)
    for (const deck of config.decks) decks[deck.slug] ??= config.variant
  const data = JSON.stringify({ base, decks }).replace(/</g, '\\u003c')
  await fs.writeFile(path.join(outDir, '404.html'), `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Niet gevonden</title>
<script>
const { base, decks } = ${data}
const rest = location.pathname.startsWith(base) ? location.pathname.slice(base.length) : ''
const [slug, ...more] = rest.split('/')
if (decks[slug]) location.replace(\`\${base}\${decks[slug]}/\${slug}/\${more.join('/')}\${location.search}\${location.hash}\`)
</script>
<style>body{font-family:Helvetica,Arial,sans-serif;margin:4rem auto;max-width:32rem;color:#222}a{color:#0b6fb8}</style>
</head>
<body>
<h1>Niet gevonden</h1>
<p>Deze pagina bestaat niet (meer). <a href="${base}">Naar het vak</a></p>
</body>
</html>
`)
}

// Favicon, achtergrond en letters van index.html en notes.html, één keer per site.
async function copyThemeAssets(siteDir) {
  await copyIfExists(path.join(engineRoot, 'theme', 'assets'), path.join(siteDir, 'ap-theme'))
  await copyIfExists(path.join(engineRoot, 'theme', 'fonts'), path.join(siteDir, 'ap-theme', 'fonts'))
}

async function buildDeck({ config, deck, workRoot, siteDir, siteBase }) {
  console.log(`\n=== ${config.variant ? `${config.variant}/` : ''}${deck.slug}: ${deck.title} ===`)
  const workDir = path.join(workRoot, deck.slug)
  await prepareDeckWorkdir({ config, deck, workDir })

  const deckBase = `${siteBase}${deck.slug}/`.replace(/\/+/g, '/')
  const rendered = await renderDeck({ config, deck, base: deckBase, siteBase, notesMode: notesModeArg, pdf: !skipExport })
  const entry = deckEntry(deck, workDir)
  await fs.writeFile(entry, rendered.markdown, 'utf8')

  const deckOut = path.join(siteDir, deck.slug)
  const result = {
    slug: deck.slug,
    ...overviewOf(deck),
    outline: rendered.outline,
    slideCount: rendered.slideCount,
    hasNotesPage: rendered.hasNotesPage,
    hasPdf: !skipExport,
  }
  const key = cacheDir ? await deckCacheKey({ workDir, rendered, deckBase }) : null
  const cached = key && path.join(cacheDir, key)
  if (cached) usedCache.add(key)
  if (cached && existsSync(path.join(cached, CACHE_DONE))) {
    await fse.copy(cached, deckOut, { filter: src => path.basename(src) !== CACHE_DONE })
    cacheHits++
    console.log('(niet veranderd: uit de cache)')
    return result
  }

  const pdf = path.join(deckOut, 'slides.pdf')
  // Zonder aparte PDF exporteert deze build zelf de PDF (download: true).
  const build = () => runSlidev(['build', entry, '--out', deckOut, '--base', deckBase, ...(skipExport || rendered.pdfMarkdown ? [] : EXPORT_FLAGS)], { cwd: workDir })
  if (skipExport || rendered.pdfMarkdown) await build()
  else await exportWith(build, { pdf, pages: rendered.pdfPages })

  if (rendered.pdfMarkdown) {
    // De PDF heeft andere slides (een pagina per stap van een animatie): een
    // eigen build, in de werkmap, met enkel de PDF als resultaat.
    const pdfEntry = path.join(workDir, 'pdf-export.md')
    const pdfOut = path.join(workDir, '.pdf-build')
    await fs.writeFile(pdfEntry, rendered.pdfMarkdown, 'utf8')
    await exportWith(async () => {
      await fse.remove(pdfOut)
      await runSlidev(['build', pdfEntry, '--out', pdfOut, '--base', deckBase, ...EXPORT_FLAGS], { cwd: workDir })
      await fse.move(path.join(pdfOut, 'slides.pdf'), pdf, { overwrite: true })
      await fse.remove(pdfOut)
    }, { pdf, pages: rendered.pdfPages })
  }

  // Slidev navigeert in de browser naar /2, /3, … Op een statische server
  // (GitHub Pages) geeft een rechtstreekse link naar /2 anders een 404: per
  // slide een kopie van index.html, zodat links uit notes.html en cursustekst werken.
  await writeSlideRouteFallbacks(deckOut, rendered.slideCount)

  if (rendered.hasNotesPage) {
    await writeNotesHtml({ outFile: path.join(deckOut, 'notes.html'), deckTitle: deck.title, courseTitle: deck.course, notes: rendered.notes })
  }

  if (cached) {
    await fse.remove(cached)
    await fse.copy(deckOut, cached)
    await fs.writeFile(path.join(cached, CACHE_DONE), '')
  }
  return result
}

// De cache per deck (--cache): de sleutel is een hash van alles wat de
// uitvoer bepaalt. De werkmap bevat het deck zoals Slidev het krijgt (de
// Markdown na renderDeck, de deckmap, public/, components/, … van het vak);
// daarbij de PDF-versie, het pad op de site, de opties, en de engine zelf
// (thema, scripts, package-lock.json, Node). Een map is pas bruikbaar als
// CACHE_DONE erin staat: een build die halverwege stopte, telt niet.
const CACHE_DONE = '.ap-cache-complete'
let engineFingerprint

async function deckCacheKey({ workDir, rendered, deckBase }) {
  engineFingerprint ??= await hashFiles(engineRoot, ['theme/**', 'scripts/**', 'package-lock.json'], ['**/node_modules/**'])
  const work = await hashFiles(workDir, ['**'], ['vite.config.mjs', '.pdf-build/**', 'pdf-export.md'])
  const hash = createHash('sha256')
  for (const part of [engineFingerprint, process.version, work, rendered.pdfMarkdown ?? '', deckBase, String(skipExport), notesModeArg ?? ''])
    hash.update(`${part}\0`)
  return hash.digest('hex').slice(0, 24)
}

async function hashFiles(cwd, patterns, ignore) {
  const files = (await fg(patterns, { cwd, ignore, dot: true, onlyFiles: true })).sort()
  const hash = createHash('sha256')
  for (const file of files) {
    hash.update(`${file}\0`)
    hash.update(await fs.readFile(path.join(cwd, file)))
    hash.update('\0')
  }
  return hash.digest('hex')
}

// `slidev build` met download: true exporteert de PDF vanaf de gebouwde site
// (een statische server op poort 12445, geen dev-server): bouw dus nooit twee
// vakken tegelijk. --wait geeft de pagina na de laatste netwerkaanvraag nog
// even tijd.
const EXPORT_FLAGS = ['--timeout', '120000', '--wait', '500']
let exportRetries = 0

// Export (`run`) en controle: evenveel pagina's als slides, en op elke pagina
// iets (tekst of een afbeelding). Anders nog eens; nooit een lege of halve
// PDF publiceren.
async function exportWith(run, { pdf, pages }) {
  const attempts = 3
  for (let attempt = 1; attempt <= attempts; attempt++) {
    await fse.remove(pdf)
    await run()
    const problem = await pdfProblem(pdf, pages)
    if (!problem) return
    if (attempt < attempts) {
      exportRetries++
      console.warn(`\n[build] ${path.relative(outDir, pdf)}: ${problem}; poging ${attempt + 1} van ${attempts}`)
    }
    else throw new Error(`De PDF-export van ${path.relative(outDir, pdf)} lukte niet, ook na ${attempts} pogingen: ${problem}.`)
  }
}

async function pdfProblem(file, pages) {
  if (!existsSync(file)) return 'geen PDF gemaakt'
  const doc = await PDFDocument.load(await fs.readFile(file), { updateMetadata: false })
  if (doc.getPageCount() !== pages) return `${doc.getPageCount()} pagina's in plaats van ${pages}`
  const empty = doc.getPages().findIndex((page) => {
    const resources = page.node.Resources()
    return !resources || !['Font', 'XObject'].some(key => resources.has(PDFName.of(key)))
  })
  return empty >= 0 ? `pagina ${empty + 1} is leeg` : ''
}

// Chromium voor de PDF-export: zonder, faalt de build pas na het eerste deck.
async function checkChromium() {
  const { chromium } = await import('playwright-chromium')
  if (!existsSync(chromium.executablePath()))
    throw new UserError('Chromium voor de PDF-export ontbreekt: voer `npx playwright install chromium` uit in de engine, of bouw zonder PDF\'s met --skip-export.')
}

async function writeSlideRouteFallbacks(deckOut, slideCount) {
  const indexHtml = await fs.readFile(path.join(deckOut, 'index.html'), 'utf8')
  // /<n>/ voor links naar een slide, presenter/<n>/ voor de sprekersweergave (S).
  for (const prefix of ['', 'presenter']) {
    for (let i = 1; i <= slideCount; i++) {
      const dir = path.join(deckOut, prefix, String(i))
      await fse.ensureDir(dir)
      await fs.writeFile(path.join(dir, 'index.html'), indexHtml, 'utf8')
    }
  }
}

function normalizeBase(value) {
  let base = String(value || '/').trim()
  // Git Bash op Windows maakt van /mijn-vak/ een pad als C:/Program Files/Git/mijn-vak/.
  if (base.includes(':'))
    throw new UserError(`--base ${base} is geen URL-pad. In Git Bash: schrijf --base mijn-vak (zonder / vooraan), de engine zet de schuine strepen zelf.`)
  if (!base.startsWith('/')) base = '/' + base
  if (!base.endsWith('/')) base += '/'
  return base
}

runMain(main)
