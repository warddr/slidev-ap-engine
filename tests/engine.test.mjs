// Snelle tests van de Markdown-verwerking (npm test). De volledige build met
// PDF's test .github/workflows/test.yml op het voorbeeldvak.
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import { checkOutDir, normalizeCodeLanguages, normalizeRevealClasses, splitFrontmatter, UserError } from '../scripts/lib.mjs'
import { extractNotes, findDeckFiles, loadCourse, outlineOf, overviewOf, renderDeck } from '../scripts/course.mjs'
import { convertHugoDeck } from '../scripts/migrate-hugo-to-slidev.mjs'

const tmp = await mkdtemp(path.join(os.tmpdir(), 'ap-engine-test-'))
after(() => rm(tmp, { recursive: true, force: true }))

async function course(files) {
  const dir = await mkdtemp(path.join(tmp, 'vak-'))
  for (const [name, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true })
    await writeFile(path.join(dir, name), text)
  }
  return dir
}

describe('splitFrontmatter', () => {
  test('gewone front matter', () => {
    assert.deepEqual(splitFrontmatter('---\ntitle: x\n---\n# a'), { frontmatter: 'title: x', body: '# a' })
  })
  test('lege front matter slikt de eerste slide niet in', () => {
    assert.deepEqual(splitFrontmatter('---\n---\n# Een'), { frontmatter: '', body: '# Een' })
  })
  test('CRLF en BOM', () => {
    assert.deepEqual(splitFrontmatter('﻿---\r\ntitle: y\r\n---\r\n# b'), { frontmatter: 'title: y', body: '# b' })
  })
  test('zonder front matter', () => {
    assert.equal(splitFrontmatter('# geen').body, '# geen')
  })
})

describe('findDeckFiles', () => {
  test('één deck per map, andere .md-bestanden horen erbij', () => {
    assert.deepEqual(findDeckFiles([
      'slides/les02/index.md', 'slides/les02/opdracht.md', 'slides/les02/extra/x.md',
      'slides/h01.md', 'slides/README.md', 'slides/les03/README.md', 'slides/les03/index.md',
    ]), ['slides/h01.md', 'slides/les02/index.md', 'slides/les03/index.md'])
  })
})

describe('extractNotes', () => {
  test('een codeblok in een note hoort bij de note', () => {
    const { text, notes } = extractNotes('# S\n\n:::notes\n- a\n```bash\n:::\n```\n:::\n')
    assert.deepEqual(notes, ['- a\n```bash\n:::\n```'])
    assert.ok(!text.includes(':::'))
  })
  test(':::notes in een codevoorbeeld is geen note', () => {
    const { notes } = extractNotes('```md\n:::notes\nx\n:::\n```\n')
    assert.equal(notes.length, 0)
  })
  test('{{% note %}} uit Hugo', () => {
    assert.deepEqual(extractNotes('{{% note %}}hugo{{% /note %}}').notes, ['hugo'])
  })
})

describe('normalizeCodeLanguages', () => {
  test('onbekende taal wordt text, hoofdletters worden klein', () => {
    const unknown = new Set()
    const out = normalizeCodeLanguages('```flux\nx\n```\n```Python {1}\ny\n```\n```\nz\n```\n', unknown)
    assert.equal(out, '```text\nx\n```\n```python {1}\ny\n```\n```\nz\n```\n')
    assert.deepEqual([...unknown], ['flux'])
  })
})

describe('normalizeRevealClasses', () => {
  test('r-fit-text weg, r-stretch wordt ApImage, niet in code', () => {
    const found = new Set()
    const out = normalizeRevealClasses('## Titel{.r-fit-text}\n![hidden "node"](./images/h.png){.r-stretch}\n```md\n## X{.r-fit-text}\n```\n', found)
    assert.equal(out, '## Titel\n<ApImage src="./images/h.png" alt="hidden &quot;node&quot;" />\n```md\n## X{.r-fit-text}\n```\n')
    assert.deepEqual([...found], ['{.r-fit-text}', '{.r-stretch}'])
  })
})

describe('loadCourse', () => {
  test('drafts enkel op vraag', async () => {
    const dir = await course({
      'slides/les01/index.md': '# Een',
      'slides/les02/index.md': '---\ndraft: true\n---\n# Twee',
    })
    assert.deepEqual((await loadCourse(dir)).decks.map(d => d.slug), ['les01'])
    assert.deepEqual((await loadCourse(dir, { includeDrafts: true })).decks.map(d => d.slug), ['les01', 'les02'])
  })
  test('titel valt terug op de map, niet op "index"', async () => {
    const dir = await course({ 'slides/les01/index.md': 'tekst zonder kop' })
    assert.equal((await loadCourse(dir)).decks[0].title, 'les01')
  })
  test('duidelijke fouten', async () => {
    await assert.rejects(loadCourse(path.join(tmp, 'bestaat-niet')), UserError)
    const leeg = await course({ 'course.yml': 'title: x' })
    await assert.rejects(loadCourse(leeg), /Geen map slides/)
    const yaml = await course({ 'slides/a/index.md': '---\ntitle: Les 2: MQTT\n---\n# a' })
    await assert.rejects(loadCourse(yaml), /aanhalingstekens/)
  })
})

describe('renderDeck', () => {
  test('titlePage: true in een deck wint van course.yml', async () => {
    const dir = await course({
      'course.yml': 'title: Vak\ntitlePage: false',
      'slides/a/index.md': '---\ntitle: Les\ntitlePage: true\n---\n# Inhoud',
    })
    const config = await loadCourse(dir)
    const { markdown } = await renderDeck({ config, deck: config.decks[0], base: '/a/', pdf: false })
    assert.match(markdown, /layout: cover/)
  })
  test('zonder titelblad geen lege eerste slide', async () => {
    const dir = await course({
      'course.yml': 'title: Vak\ntitlePage: false',
      'slides/a/index.md': '---\ntitle: Les\n---\n---\nlayout: section\n---\n\n# Deel 1\n\n---\n\n# Twee',
    })
    const config = await loadCourse(dir)
    const { markdown, slideCount } = await renderDeck({ config, deck: config.decks[0], base: '/a/', pdf: false })
    assert.equal(slideCount, 2)
    assert.match(markdown, /^---\n[\s\S]*layout: section[\s\S]*?\n---\n\n# Deel 1/)
  })
})

describe('vakpagina', () => {
  test('onderdelen: tussentitels met hun slide, zonder pauze en vragen', () => {
    const md = '---\nlayout: cover\n---\n# Titel\n\n---\nlayout: section\n---\n\n# Vak\n## Deel **één**\n\n---\n\n# Gewoon\n\n---\nhide: true\n---\n\n# Verborgen\n\n---\nlayout: section\n---\n\n## ☕ Pauze\n\n---\nlayout: section\n---\n\n# Deel twee\n\n---\nlayout: section\n---\n\n# Vragen?\n'
    assert.deepEqual(outlineOf(md, ['Vak']), [{ title: 'Deel één', slide: 2 }, { title: 'Deel twee', slide: 5 }])
  })
  test('label uit de titel of uit label:', () => {
    const deck = (title, fm = {}) => overviewOf({ title, frontmatterObject: fm, absolute: '/x/index.md', slug: 'x' })
    assert.deepEqual([deck('Les 2 — MQTT').label, deck('Les 2 — MQTT').title], ['Les 2', 'MQTT'])
    assert.deepEqual([deck('Les 6: InfluxDB: data').label, deck('Les 6: InfluxDB: data').title], ['Les 6', 'InfluxDB: data'])
    assert.deepEqual([deck('Extra — thuis op je Pi').label, deck('Extra — thuis op je Pi').title], ['Extra', 'Thuis op je Pi'])
    assert.deepEqual([deck('Netwerklaag - labo').label, deck('Netwerklaag - labo').title], ['', 'Netwerklaag - labo'])
    assert.deepEqual([deck('Week 3: Docker', { label: 'Week 3' }).title, deck('Docker', { label: 'Labo' }).label], ['Docker', 'Labo'])
  })
})

describe('checkOutDir', () => {
  test('weigert de vakrepo, een map erboven en een vreemde niet-lege map', async () => {
    const dir = await course({ 'slides/a/index.md': '# a' })
    await assert.rejects(checkOutDir(dir, dir), /vakrepo/)
    await assert.rejects(checkOutDir(path.dirname(dir), dir), /vakrepo/)
    const vreemd = await course({ 'iets.txt': 'x' })
    await assert.rejects(checkOutDir(vreemd, dir), /niet leeg/)
    const build = await course({ '.nojekyll': '' })
    await checkOutDir(build, dir)
    await checkOutDir(path.join(dir, 'dist'), dir)
  })
})

describe('migrate:hugo', () => {
  test('# binnen aanhalingstekens is geen commentaar', () => {
    const { markdown } = convertHugoDeck('+++\ntitle = "Vak — Les 3 #linux" # opmerking\noutputs = ["Reveal"]\n+++\n\n## Slide\n')
    assert.match(markdown, /title: "Les 3 #linux"/)
  })
})
