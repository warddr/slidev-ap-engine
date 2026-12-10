#!/usr/bin/env node
// Live preview van één deck. Slidev toont een gegenereerde kopie in
// .slidev-work; dit script maakt die opnieuw zodra het deck, course.yml of een
// vakbrede map (components/, styles/, public/, …) verandert.
import fs from 'node:fs'
import path from 'node:path'
import { engineRoot, readCli, runMain, runSlidev, UserError } from './lib.mjs'
import { courseWorkName, loadCourse, prepareDeckWorkdir, renderDeck, syncDeckFile, syncCourseFile, deckEntry, normalizeNotesMode, COURSE_DIRS } from './course.mjs'
import { knownNames, lintDeckFile } from './lint.mjs'

const USAGE = `Gebruik: npm run preview:course -- --course <vakrepo> [--deck] <slug> [opties]

  --course <map>        de vakrepo (standaard: de huidige map)
  --deck <slug>         het deck (standaard: het eerste); ook decks met draft: true.
                        --deck mag weg: npm run preview:course -- --course ../vak les02
  --variant <naam>      bij een vak met varianten: welke (standaard: de eerste)
  --port <nummer>       poort van de preview (standaard: 3030)
  --notes-mode <modus>  external, presenter of inline
  -h, --help            deze uitleg`

async function main() {
  const args = readCli(process.argv.slice(2), {
    'course': { type: 'string' },
    'deck': { type: 'string' },
    'variant': { type: 'string' },
    'port': { type: 'string' },
    'notes-mode': { type: 'string' },
  }, USAGE, { positionals: 1 })
  if (args._[0] && args.deck) throw new UserError(`Twee decks: --deck ${args.deck} en ${args._[0]}. Kies er één.`)
  args.deck ||= args._[0]
  const courseDir = path.resolve(args.course || process.cwd())
  const port = String(args.port || '3030')
  const notesMode = args['notes-mode'] ? normalizeNotesMode(args['notes-mode']) : undefined
  const findDeck = decks => (args.deck
    ? decks.find(d => d.slug === args.deck || d.file === args.deck || path.basename(d.file, '.md') === args.deck)
    : decks[0])

  const load = () => loadCourse(courseDir, { includeDrafts: true, variant: args.variant })
  const config = await load()
  const deck = findDeck(config.decks)
  if (!deck) throw new UserError(`Geen deck ${args.deck}. Decks van dit vak: ${config.decks.map(d => d.slug).join(', ')}`)

  // Per vak en variant een eigen map: twee vakken met een deck "les01" botsen niet.
  const workDir = path.join(engineRoot, '.slidev-work', 'preview', courseWorkName(config), config.variant, deck.slug)
  const entry = deckEntry(deck, workDir)
  await prepareDeckWorkdir({ config, deck, workDir, themeAssets: true })

  // Telkens het vak opnieuw lezen: front matter en course.yml tellen ook.
  // Een tikfout (sleutel, klasse, component) één keer melden, bij elke wijziging.
  const known = await knownNames(courseDir)
  const reported = new Set()
  const render = async () => {
    const fresh = await load()
    const current = findDeck(fresh.decks) || deck
    const rendered = await renderDeck({ config: fresh, deck: current, base: '/', notesMode, pdf: false })
    fs.writeFileSync(entry, rendered.markdown, 'utf8')
    for (const warning of await lintDeckFile(current.absolute, { courseDir, known })) {
      if (!reported.has(warning)) console.warn(`[engine] ${warning}`)
      reported.add(warning)
    }
  }
  await render()

  // Enkel wat veranderde wordt opnieuw gekopieerd; de Markdown wordt altijd
  // opnieuw gemaakt (dat is goedkoop).
  const changed = new Set()
  let timer
  const schedule = (file) => {
    if (file && !file.endsWith('.md')) changed.add(file)
    clearTimeout(timer)
    timer = setTimeout(async () => {
      const files = [...changed]
      changed.clear()
      try {
        for (const file of files) await syncDeckFile({ deck, workDir, file })
        await render()
      }
      catch (err) { console.error(`\n[preview] ${err.message}`) }
    }, 150)
  }
  const deckDir = path.dirname(deck.absolute)
  const watchers = [
    fs.watch(deckDir, { recursive: true }, (_event, name) => schedule(name ? path.join(deckDir, name) : null)),
    fs.watch(courseDir, (_event, name) => { if (name === 'course.yml') schedule(null) }),
  ]
  // components/, styles/, public/ … van het vak: het gewijzigde bestand kopiëren.
  for (const dir of COURSE_DIRS) {
    const source = path.join(courseDir, dir)
    if (!fs.existsSync(source)) continue
    watchers.push(fs.watch(source, { recursive: true }, (_event, name) => {
      if (name) syncCourseFile({ config, workDir, dir, name }).catch(err => console.error(`\n[preview] ${err.message}`))
    }))
  }

  const variant = config.variant ? ` (variant ${config.variant}; andere: ${config.variants.map(v => `--variant ${v.name}`).join(', ')})` : ''
  console.log(`\n[preview] ${deck.slug}${deck.draft ? ' (draft)' : ''}${variant}: bewerk ${path.relative(process.cwd(), deck.absolute)}, de browser volgt vanzelf.\n`)
  try {
    await runSlidev([entry, '--port', port], { cwd: workDir })
  }
  finally {
    for (const watcher of watchers) watcher.close()
  }
}

runMain(main)
