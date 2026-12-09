#!/usr/bin/env node
// Live preview van één deck. Slidev toont een gegenereerde kopie in
// .slidev-work; dit script maakt die opnieuw zodra het deck, course.yml of een
// vakbrede map (components/, styles/, public/, …) verandert.
import fs from 'node:fs'
import path from 'node:path'
import fse from 'fs-extra'
import { engineRoot, readCli, runMain, runSlidev, UserError } from './lib.mjs'
import { loadCourse, prepareDeckWorkdir, renderDeck, syncDeckFile, deckEntry, normalizeNotesMode, COURSE_DIRS } from './course.mjs'

const USAGE = `Gebruik: npm run preview:course -- --course <vakrepo> [--deck] <slug> [opties]

  --course <map>        de vakrepo (standaard: de huidige map)
  --deck <slug>         het deck (standaard: het eerste); ook decks met draft: true.
                        --deck mag weg: npm run preview:course -- --course ../vak les02
  --port <nummer>       poort van de preview (standaard: 3030)
  --notes-mode <modus>  external, presenter of inline
  -h, --help            deze uitleg`

async function main() {
  const args = readCli(process.argv.slice(2), {
    'course': { type: 'string' },
    'deck': { type: 'string' },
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

  const config = await loadCourse(courseDir, { includeDrafts: true })
  const deck = findDeck(config.decks)
  if (!deck) throw new UserError(`Geen deck ${args.deck}. Decks van dit vak: ${config.decks.map(d => d.slug).join(', ')}`)

  const workDir = path.join(engineRoot, '.slidev-work', 'preview', deck.slug)
  const entry = deckEntry(deck, workDir)
  await prepareDeckWorkdir({ config, deck, workDir, themeAssets: true })

  // Telkens het vak opnieuw lezen: front matter en course.yml tellen ook.
  const render = async () => {
    const fresh = await loadCourse(courseDir, { includeDrafts: true })
    const rendered = await renderDeck({ config: fresh, deck: findDeck(fresh.decks) || deck, base: '/', notesMode, pdf: false })
    fs.writeFileSync(entry, rendered.markdown, 'utf8')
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
    watchers.push(fs.watch(source, { recursive: true }, async (_event, name) => {
      if (!name) return
      const from = path.join(source, name)
      const to = path.join(workDir, dir, name)
      try {
        if (!fs.existsSync(from)) await fse.remove(to)
        else if (fs.statSync(from).isFile()) await fse.copy(from, to, { overwrite: true })
      }
      catch (err) { console.error(`\n[preview] ${err.message}`) }
    }))
  }

  console.log(`\n[preview] ${deck.slug}${deck.draft ? ' (draft)' : ''}: bewerk ${path.relative(process.cwd(), deck.absolute)}, de browser volgt vanzelf.\n`)
  try {
    await runSlidev([entry, '--port', port], { cwd: workDir })
  }
  finally {
    for (const watcher of watchers) watcher.close()
  }
}

runMain(main)
