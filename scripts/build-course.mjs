#!/usr/bin/env node
// Bouwt een vak: per deck een Slidev-site (+ PDF en notes.html) en een vakpagina.
import { existsSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import fse from 'fs-extra'
import {
  engineRoot,
  checkOutDir,
  copyIfExists,
  readCli,
  runMain,
  runSlidev,
  slugify,
  warmViteCache,
  UserError,
  writeNotesHtml,
  writeCourseIndex,
} from './lib.mjs'
import { loadCourse, prepareDeckWorkdir, renderDeck, deckEntry, normalizeNotesMode, overviewOf } from './course.mjs'

// Een vak met varianten (variants: in course.yml) wordt per variant een eigen
// site, in <out>/<variant>/, met op <out>/ een pagina om de variant te kiezen.

const USAGE = `Gebruik: npm run build:course -- --course <vakrepo> [opties]

  --course <map>        de vakrepo (standaard: de huidige map)
  --out <map>           uitvoer (standaard: <vakrepo>/dist); wordt eerst leeggemaakt
  --base <pad>          URL-pad van de site, bv. /mijn-vak/ (standaard: /)
  --decks <a,b>         enkel deze decks (slugs, met komma's)
  --skip-export         geen PDF's (veel sneller)
  --notes-mode <modus>  external, presenter of inline voor deze build
  -h, --help            deze uitleg`

let courseDir, outDir, baseRoot, skipExport, notesModeArg, onlyDecks

async function main() {
  const args = readCli(process.argv.slice(2), {
    'course': { type: 'string' },
    'out': { type: 'string' },
    'base': { type: 'string' },
    'decks': { type: 'string' },
    'skip-export': { type: 'boolean' },
    'notes-mode': { type: 'string' },
  }, USAGE)
  courseDir = path.resolve(args.course || process.cwd())
  outDir = path.resolve(args.out || path.join(courseDir, 'dist'))
  baseRoot = normalizeBase(args.base || '/')
  skipExport = Boolean(args['skip-export'])
  notesModeArg = args['notes-mode'] ? normalizeNotesMode(args['notes-mode']) : undefined
  onlyDecks = args.decks ? args.decks.split(',').map(s => s.trim()).filter(Boolean) : null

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
  }
  else {
    await buildSite(course, outDir, baseRoot)
  }
  console.log(`\nKlaar: ${outDir}`)
}

// Eén site: de decks (van één variant) en hun vakpagina, in siteDir op siteBase.
async function buildSite(config, siteDir, siteBase) {
  const decks = onlyDecks ? config.decks.filter(d => onlyDecks.includes(d.slug)) : config.decks
  const workRoot = path.join(engineRoot, '.slidev-work', slugify(config.courseTitle || path.basename(courseDir)), config.variant)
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
  await runSlidev(['build', entry, '--out', deckOut, '--base', deckBase], { cwd: workDir })

  // Slidev navigeert in de browser naar /2, /3, … Op een statische server
  // (GitHub Pages) geeft een rechtstreekse link naar /2 anders een 404: per
  // slide een kopie van index.html, zodat links uit notes.html en cursustekst werken.
  await writeSlideRouteFallbacks(deckOut, rendered.slideCount)

  if (!skipExport) await exportPdf({ entry, workDir, pdf: path.join(deckOut, 'slides.pdf'), slideCount: rendered.slideCount })

  if (rendered.hasNotesPage) {
    await writeNotesHtml({ outFile: path.join(deckOut, 'notes.html'), deckTitle: deck.title, courseTitle: deck.course, notes: rendered.notes })
  }

  return {
    slug: deck.slug,
    ...overviewOf(deck),
    outline: rendered.outline,
    slideCount: rendered.slideCount,
    hasNotesPage: rendered.hasNotesPage,
    hasPdf: !skipExport,
  }
}

// Bundelt Vite tijdens de export nog afhankelijkheden (lege cache, zoals in
// CI), dan herlaadt de pagina en wordt de PDF wit. Een lege pagina weegt een
// paar honderd bytes, een echte slide (lettertypes, achtergrond) veel meer:
// dan nog eens, met een warme cache. Nooit een lege PDF publiceren.
async function exportPdf({ entry, workDir, pdf, slideCount }) {
  const minimum = slideCount * 1024
  const attempts = 3
  for (let attempt = 1; attempt <= attempts; attempt++) {
    await warmViteCache({ entry, workDir })
    await runSlidev(['export', entry, '--output', pdf, '--timeout', '120000'], { cwd: workDir })
    const { size } = await fs.stat(pdf)
    if (size >= minimum) return
    if (attempt < attempts)
      console.warn(`\n[build] ${path.relative(outDir, pdf)} lijkt leeg (${size} bytes voor ${slideCount} slides), poging ${attempt + 1} van ${attempts}`)
  }
  throw new Error(`De PDF-export van ${path.relative(outDir, pdf)} bleef leeg, ook na ${attempts} pogingen.`)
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
