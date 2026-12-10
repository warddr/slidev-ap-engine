#!/usr/bin/env node
// Schrijft de Markdown die de engine van elk deck maakt (wat Slidev te zien
// krijgt), zonder Slidev te starten: in een paar seconden. Om twee versies
// van de engine te vergelijken op een echt vak, vóór een release:
//
//   git checkout v1        && npm run render:course -- --course ../vak --out /tmp/oud
//   git checkout main      && npm run render:course -- --course ../vak --out /tmp/nieuw
//   diff -r /tmp/oud /tmp/nieuw
import fs from 'node:fs/promises'
import path from 'node:path'
import fse from 'fs-extra'
import { loadCourse, renderDeck } from './course.mjs'
import { readCli, runMain } from './lib.mjs'

const USAGE = `Gebruik: npm run render:course -- --course <vakrepo> --out <map>

  --course <map>   de vakrepo (standaard: de huidige map)
  --out <map>      waar de Markdown komt: <variant>/<deck>.md (en .pdf.md als
                   de PDF andere slides heeft); wordt eerst leeggemaakt
  -h, --help       deze uitleg`

async function main() {
  const args = readCli(process.argv.slice(2), { course: { type: 'string' }, out: { type: 'string' } }, USAGE)
  if (!args.out) throw new Error(`--out ontbreekt.\n\n${USAGE}`)
  const courseDir = path.resolve(args.course || process.cwd())
  const out = path.resolve(args.out)
  const base = await loadCourse(courseDir, { includeDrafts: true })
  const sites = base.variants.length
    ? await Promise.all(base.variants.map(variant => loadCourse(courseDir, { variant: variant.name, includeDrafts: true })))
    : [base]
  await fse.emptyDir(out)
  let count = 0
  for (const config of sites) {
    for (const deck of config.decks) {
      const rendered = await renderDeck({ config, deck, base: `/${deck.slug}/`, siteBase: '/' })
      const file = path.join(out, config.variant, `${deck.slug}.md`)
      await fse.ensureDir(path.dirname(file))
      await fs.writeFile(file, rendered.markdown)
      if (rendered.pdfMarkdown) await fs.writeFile(file.replace(/\.md$/, '.pdf.md'), rendered.pdfMarkdown)
      count++
    }
  }
  console.log(`${count} decks in ${out}`)
}

runMain(main)
