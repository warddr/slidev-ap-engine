// Golden tests: de Markdown die de engine van elk voorbeelddeck maakt (wat
// Slidev te zien krijgt, website en PDF), vergeleken met tests/golden/. Zo
// valt elke wijziging aan de verwerking op, ook een die niemand bedoelde.
//
// Een bedoelde wijziging: UPDATE_GOLDEN=1 npm test, en bekijk het verschil in
// tests/golden/ met git diff vóór je commit.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { describe, test } from 'node:test'
import { loadCourse, renderDeck } from '../scripts/course.mjs'
import { engineRoot } from '../scripts/lib.mjs'

const update = Boolean(process.env.UPDATE_GOLDEN)
const goldenDir = path.join(engineRoot, 'tests', 'golden')

async function compare(file, actual) {
  const target = path.join(goldenDir, file)
  if (update || !existsSync(target)) {
    await mkdir(path.dirname(target), { recursive: true })
    await writeFile(target, actual)
    return
  }
  assert.equal(actual, await readFile(target, 'utf8'), `${file} is veranderd; bedoeld? UPDATE_GOLDEN=1 npm test`)
}

for (const name of ['course-repo', 'varianten']) {
  const courseDir = path.join(engineRoot, 'examples', name)
  const base = await loadCourse(courseDir, { includeDrafts: true })
  const sites = base.variants.length
    ? await Promise.all(base.variants.map(variant => loadCourse(courseDir, { variant: variant.name, includeDrafts: true })))
    : [base]
  describe(`golden: examples/${name}`, () => {
    for (const config of sites) {
      for (const deck of config.decks) {
        const id = path.join(name, config.variant, deck.slug)
        test(id, async () => {
          const rendered = await renderDeck({ config, deck, base: `/${deck.slug}/`, siteBase: '/' })
          await compare(`${id}.md`, rendered.markdown)
          if (rendered.pdfMarkdown) await compare(`${id}.pdf.md`, rendered.pdfMarkdown)
        })
      }
    }
  })
}
