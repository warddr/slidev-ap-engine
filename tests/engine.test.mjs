// Snelle tests van de Markdown-verwerking (npm test). De volledige build met
// PDF's test .github/workflows/test.yml op het voorbeeldvak.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import { blankLinesInComponents, checkOutDir, normalizeCodeLanguages, normalizeRelativeAssetPaths, normalizeRevealClasses, splitCodeFences, splitFrontmatter, UserError } from '../scripts/lib.mjs'
import { extractNotes, findDeckFiles, loadCourse, outlineOf, overviewOf, prepareDeckWorkdir, renderDeck, syncCourseFile, syncDeckFile } from '../scripts/course.mjs'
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

describe('splitCodeFences', () => {
  test('een blok sluit met hetzelfde teken, minstens even lang, zonder iets erachter', () => {
    const md = 'a\n````md\n```js\nx\n```\n~~~~\n```` nog code\n````\nb\n~~~\nopen'
    assert.deepEqual(splitCodeFences(md), [
      { code: false, text: 'a\n' },
      { code: true, text: '````md\n```js\nx\n```\n~~~~\n```` nog code\n````\n' },
      { code: false, text: 'b\n' },
      { code: true, text: '~~~\nopen' },
    ])
  })
})

describe('normalizeRelativeAssetPaths', () => {
  test('./ voor paden naast het deck, niet in code en niet voor andere paden', () => {
    const md = '![a](images/a.png) [b](downloads/b.pdf) <img src="img/c.png"> <a href=\'files/d.zip\'> url(media/e.jpg) ![f](./images/f.png) ![g](/images/g.png) [h](https://x.be/images/h.png)\n```md\n![a](images/a.png)\n```\n'
    assert.equal(normalizeRelativeAssetPaths(md), '![a](./images/a.png) [b](./downloads/b.pdf) <img src="./img/c.png"> <a href=\'./files/d.zip\'> url(./media/e.jpg) ![f](./images/f.png) ![g](/images/g.png) [h](https://x.be/images/h.png)\n```md\n![a](images/a.png)\n```\n')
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

describe('blankLinesInComponents', () => {
  test('lege regel na een openingstag met Markdown eronder', () => {
    assert.equal(blankLinesInComponents('<Card title="a > b">\nelke **client**\n</Card>'), '<Card title="a > b">\n\nelke **client**\n</Card>')
    assert.equal(blankLinesInComponents('<v-clicks>\n- a\n- b\n</v-clicks>'), '<v-clicks>\n\n- a\n- b\n</v-clicks>')
    assert.equal(blankLinesInComponents('<Cards>\n  <Card>\n  tekst\n  </Card>\n</Cards>'), '<Cards>\n  <Card>\n\n  tekst\n  </Card>\n</Cards>')
  })
  test('Markdown in een component op één regel', () => {
    assert.equal(blankLinesInComponents('<Caption>Bron: [AP](https://ap.be)</Caption>'), '<Caption>\n\nBron: [AP](https://ap.be)\n\n</Caption>')
    assert.equal(blankLinesInComponents('  <Card icon="x">geen **wachtrij**</Card>'), '  <Card icon="x">\n\ngeen **wachtrij**\n\n  </Card>')
  })
  test('wat al werkte blijft ongewijzigd', () => {
    for (const md of [
      '<Card>\n\ntekst\n\n</Card>',
      '<Cards>\n<Card title="x">\n\ntekst\n\n</Card>\n</Cards>',
      '<Card title="x">geen wachtrij</Card>',
      '<Card>an_id en 5 * 3</Card>',
      '<Card>\n    ingesprongen\n</Card>',
      '<span>\n**vet**\n</span>',
      '<ApImage src="images/a.png" />\ntekst',
      '```html\n<Card>\n**vet**\n</Card>\n```',
    ]) assert.equal(blankLinesInComponents(md), md)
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
  test('vak, auteur en datum: van het deck, anders van het vak', async () => {
    const dir = await course({
      'course.yml': 'title: Vak\nauthor: Ann\ndate: 2026–2027',
      'slides/a/index.md': '---\ntitle: Een\n---\n# a',
      'slides/b/index.md': '---\ntitle: Twee\ncourse: Ander vak\nauthor: Bob\ndate: 3 maart\n---\n# b',
    })
    const pick = ({ course, author, date, ownDate }) => ({ course, author, date, ownDate })
    assert.deepEqual((await loadCourse(dir)).decks.map(pick), [
      { course: 'Vak', author: 'Ann', date: '2026–2027', ownDate: '' },
      { course: 'Ander vak', author: 'Bob', date: '3 maart', ownDate: '3 maart' },
    ])
  })
  test('zonder course.yml: het vak en de auteur van het eerste deck', async () => {
    const dir = await course({
      'slides/a/index.md': '---\ntitle: Een\ncourse: Vak\nauthor: Ann\n---\n# a',
      'slides/b/index.md': '---\ntitle: Twee\n---\n# b',
    })
    const config = await loadCourse(dir)
    assert.deepEqual([config.title, config.decks[1].course, config.decks[1].author], ['Vak', 'Vak', 'Ann'])
    const { markdown } = await renderDeck({ config, deck: config.decks[1], base: '/b/', pdf: false })
    assert.match(markdown, /<h1>Vak<\/h1>\n<h2>Twee<\/h2>\n<p>Ann<\/p>/)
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

describe('werkmap van een deck', () => {
  test('deckmap naast het deck en in public/, en een wijziging volgt (preview)', async () => {
    const dir = await course({
      'slides/a/index.md': '# a',
      'slides/a/opdracht.md': 'opdracht',
      'slides/a/images/x.txt': 'een',
      'public/logo.txt': 'logo',
    })
    const config = await loadCourse(dir)
    const deck = config.decks[0]
    const workDir = path.join(dir, 'werk')
    const there = (...parts) => existsSync(path.join(workDir, ...parts))
    await prepareDeckWorkdir({ config, deck, workDir })
    // het deck zelf schrijft renderDeck; andere .md enkel naast het deck
    assert.deepEqual(
      [there('index.md'), there('opdracht.md'), there('public', 'opdracht.md'), there('images', 'x.txt'), there('public', 'images', 'x.txt'), there('public', 'logo.txt')],
      [false, true, false, true, true, true],
    )

    const image = path.join(dir, 'slides/a/images/x.txt')
    await writeFile(image, 'twee')
    await syncDeckFile({ deck, workDir, file: image })
    assert.equal(await readFile(path.join(workDir, 'public', 'images', 'x.txt'), 'utf8'), 'twee')
    assert.equal(await readFile(path.join(workDir, 'images', 'x.txt'), 'utf8'), 'twee')
    await rm(image)
    await syncDeckFile({ deck, workDir, file: image })
    assert.deepEqual([there('images', 'x.txt'), there('public', 'images', 'x.txt')], [false, false])

    await writeFile(path.join(dir, 'public/logo.txt'), 'nieuw')
    await syncCourseFile({ config, workDir, dir: 'public', name: 'logo.txt' })
    assert.equal(await readFile(path.join(workDir, 'public', 'logo.txt'), 'utf8'), 'nieuw')
    await rm(path.join(dir, 'public/logo.txt'))
    await syncCourseFile({ config, workDir, dir: 'public', name: 'logo.txt' })
    assert.equal(there('public', 'logo.txt'), false)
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
  test('titelslide met twee keer #: vak en les', () => {
    const { markdown } = convertHugoDeck('+++\ntitle = "x"\noutputs = ["Reveal"]\n+++\n{{< slide class="title">}}\n# Netwerken IOT\n# Fysieke laag\nWard\n\n---\n\n## Slide\n')
    assert.match(markdown, /course: Netwerken IOT\ntitle: Fysieke laag/)
  })
  test('één kop: vak als de Hugo-titel ermee begint, anders les met een melding', () => {
    const een = convertHugoDeck('+++\ntitle = "IoT Datalab - Flux"\n+++\n{{< slide class="title">}}\n# IoT Datalab\n\n---\n\n## S\n')
    assert.match(een.markdown, /course: IoT Datalab\ntitle: Flux/)
    const twee = convertHugoDeck('+++\ntitle = "DevOps opdracht"\n+++\n{{< slide class="title">}}\n# Git Intermediate\n\n---\n\n## S\n')
    assert.match(twee.markdown, /title: Git Intermediate/)
    assert.ok(twee.warnings.some(w => w.includes('DevOps opdracht')))
  })
  test('onbekende shortcode blijft ongewijzigd', () => {
    const { markdown, warnings } = convertHugoDeck('## S\n\n{{< foo bar="1" >}}\n')
    assert.match(markdown, /\{\{< foo bar="1" >\}\}/)
    assert.equal(warnings.length, 1)
  })
  test('# binnen aanhalingstekens is geen commentaar', () => {
    const { markdown } = convertHugoDeck('+++\ntitle = "Vak — Les 3 #linux" # opmerking\noutputs = ["Reveal"]\n+++\n\n## Slide\n')
    assert.match(markdown, /title: "Les 3 #linux"/)
  })
})
