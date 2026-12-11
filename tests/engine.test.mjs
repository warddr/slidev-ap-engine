// Snelle tests van de Markdown-verwerking (npm test). De volledige build met
// PDF's test .github/workflows/test.yml op het voorbeeldvak.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import { didYouMean, lintCourseYml } from '../scripts/lint.mjs'
import { alertTitles, blankLinesInComponents, checkOutDir, engineRoot, expandManimForPdf, fillManimSteps, keyboardKeys, markdownImages, normalizeCodeLanguages, normalizeRelativeAssetPaths, normalizeRevealClasses, splitCodeFences, splitFrontmatter, UserError, variantBlocks, viteCacheDir } from '../scripts/lib.mjs'
import { extractNotes, findDeckFiles, loadCourse, outlineOf, overviewOf, prepareDeckWorkdir, renderDeck, syncCourseFile, syncDeckFile } from '../scripts/course.mjs'
import { convertHugoDeck } from '../scripts/migrate-hugo-to-slidev.mjs'
import { codeShape, isShortCode, SHORT_CODE_LINES } from '../theme/utils/code.mjs'
import { splitTerminalLine, terminalCommands } from '../theme/utils/terminal.mjs'
import { edgeStep, mermaidName, stepOfClasses, stepsInCode } from '../theme/utils/mermaid-steps.mjs'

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
  test(':::note en {{% note %}} zijn geen notes (de controle meldt ze)', () => {
    assert.equal(extractNotes('{{% note %}}hugo{{% /note %}}').notes.length, 0)
    assert.equal(extractNotes(':::note\nx\n:::\n').notes.length, 0)
  })
})

describe('normalizeCodeLanguages', () => {
  test('onbekende taal wordt text, hoofdletters worden klein', () => {
    const unknown = new Set()
    const out = normalizeCodeLanguages('```flux\nx\n```\n```Python {1}\ny\n```\n```\nz\n```\n', unknown)
    assert.equal(out, '```text\nx\n```\n```python {1}\ny\n```\n```\nz\n```\n')
    assert.deepEqual([...unknown], ['flux'])
  })
  test('console (terminal) blijft console', () => {
    const unknown = new Set()
    assert.equal(normalizeCodeLanguages('```console\n$ ls\n```\n', unknown), '```console\n$ ls\n```\n')
    assert.equal(unknown.size, 0)
  })
})

describe('blankLinesInComponents: ook HTML-blokken als <details> en <td>', () => {
  test('Markdown meteen onder de tag wordt Markdown', () => {
    assert.equal(blankLinesInComponents('<details>\n**vet**\n</details>'), '<details>\n\n**vet**\n</details>')
    assert.equal(blankLinesInComponents('<td>\n- a\n</td>'), '<td>\n\n- a\n</td>')
    assert.equal(blankLinesInComponents('<span>\n**x**\n</span>'), '<span>\n**x**\n</span>')
  })
})

describe('markdownImages', () => {
  test('de lay-out van de eerste slide in de headmatter telt ook', () => {
    assert.doesNotMatch(markdownImages('# A\n\n![x](images/x.png)\n', 'two-cols'), /ApImage/)
    assert.match(markdownImages('# A\n\n![x](images/x.png)\n'), /ApImage/)
  })
  test('een tag in inline code is geen component', () => {
    assert.match(markdownImages('# A\n\nDruk op `<Enter>`.\n\n![foto](images/x.png)\n'), /<ApImage src="images\/x.png"/)
  })
  test('een afbeelding alleen op een regel vult de slide, de titel wordt het onderschrift', () => {
    assert.equal(markdownImages('# A\n\n![Tux, "de" pinguïn](images/tux.png "Tux")\n'),
      '# A\n\n<ApImage src="images/tux.png" alt="Tux, &quot;de&quot; pinguïn" caption="Tux" />\n')
    assert.equal(markdownImages("# A\n\n![](images/a.png 'een')\n"), '# A\n\n<ApImage src="images/a.png" alt="" caption="een" />\n')
  })
  test('in tekst, in een component, in code of op een two-cols-slide blijft het Markdown', () => {
    const same = [
      '# A\ntekst\n![a](images/a.png)\n',
      '# A\n\n- lijst\n\n  ![a](images/a.png)\n',
      '<Column>\n\n![a](images/a.png)\n\n</Column>\n',
      '```md\n\n![a](images/a.png)\n\n```\n',
      '# A\n\n---\nlayout: two-cols\n---\n\n![a](images/a.png)\n',
    ]
    for (const md of same) assert.equal(markdownImages(md), md)
  })
  test('in <Images> wordt elke afbeelding een ApImage, ook zonder lege regels', () => {
    assert.equal(markdownImages('<Images height="200px">\n\n![a](images/a.png "een")\n![b](images/b.png)\n\n</Images>\n\n![c](images/c.png)\n'),
      '<Images height="200px">\n\n<ApImage src="images/a.png" alt="a" caption="een" />\n<ApImage src="images/b.png" alt="b" />\n\n</Images>\n\n<ApImage src="images/c.png" alt="c" />\n')
  })
  test('de eerste regel na de front matter telt als vrijstaand', () => {
    assert.equal(markdownImages('# A\n\n---\nlayout: center\n---\n![a](images/a.png)\n'),
      '# A\n\n---\nlayout: center\n---\n<ApImage src="images/a.png" alt="a" />\n')
  })
})

describe('keyboardKeys', () => {
  test('++Ctrl+Z++ wordt toetsen', () => {
    assert.equal(keyboardKeys('| ++Ctrl+X++ ++Ctrl+S++ | opslaan |'), '| <span class="ap-keys"><kbd>Ctrl</kbd>+<kbd>X</kbd></span> <span class="ap-keys"><kbd>Ctrl</kbd>+<kbd>S</kbd></span> | opslaan |')
    assert.equal(keyboardKeys('druk ++Esc++, dan ++Page Up++ of ++↑++'), 'druk <kbd>Esc</kbd>, dan <kbd>Page Up</kbd> of <kbd>↑</kbd>')
    assert.equal(keyboardKeys('++<++'), '<kbd>&lt;</kbd>')
    assert.equal(keyboardKeys('++(++'), '<kbd>(</kbd>')
  })
  test('geen toets: haakjes of een lange zin tussen ++ en ++', () => {
    for (const md of ['for (i ++j) en (k++ ok', 'a ++ dit is veel te lang voor een toets ++ b'])
      assert.equal(keyboardKeys(md), md)
  })
  test('C++, inline code en codeblokken blijven', () => {
    for (const md of ['C++ en C++ zijn talen', 'i++ ++j', 'typ `++a++` of ``x ` ++b++``', '```\n++Ctrl+Z++\n```\n'])
      assert.equal(keyboardKeys(md), md)
  })
  test('een losse backtick (een teken in een tabel) is geen code', () => {
    assert.equal(keyboardKeys('| 6_ | ` | a |\n\ntyp ++Alt+X++, dan `x`'), '| 6_ | ` | a |\n\ntyp <span class="ap-keys"><kbd>Alt</kbd>+<kbd>X</kbd></span>, dan `x`')
  })
})

describe('fillManimSteps', () => {
  const stepsOf = name => ({ paden: 3, leeg: 0 })[name]
  test('zonder steps: het aantal uit de gerenderde animatie', () => {
    assert.equal(fillManimSteps('<Manim name="paden" />', stepsOf), '<Manim :steps="3" name="paden" />')
    assert.equal(fillManimSteps('<Manim\n  name="paden"\n  :auto="false"\n/>', stepsOf), '<Manim :steps="3"\n  name="paden"\n  :auto="false"\n/>')
  })
  test('een eigen steps, een onbekende animatie en code blijven', () => {
    for (const md of ['<Manim name="paden" :steps="2" />', '<Manim name="paden" steps="2" />', '<Manim name="nieuw" />', '<Manim name="leeg" />', '```\n<Manim name="paden" />\n```\n'])
      assert.equal(fillManimSteps(md, stepsOf), md)
  })
})

describe('expandManimForPdf', () => {
  const deck = '---\nlayout: cover\n---\n\n# Titel\n\n---\n\n# Streams\n\n<Manim :steps="3" name="streams" />\n\n@@AP_NOTE_0@@\n\n---\nlayout: center\n---\n\n# Eind\n'
  test('een pagina per stap, de notes enkel bij het eindbeeld', () => {
    const out = expandManimForPdf(deck, () => 2)
    assert.equal(out.match(/^# Streams$/gm).length, 3)
    assert.deepEqual(out.match(/<Manim[^>]*>/g), ['<Manim :print-step="1" :steps="3" name="streams" />', '<Manim :print-step="2" :steps="3" name="streams" />', '<Manim :steps="3" name="streams" />'])
    assert.equal(out.match(/@@AP_NOTE_0@@/g).length, 1)
    assert.ok(out.indexOf('@@AP_NOTE_0@@') > out.lastIndexOf('<Manim'))
    assert.match(out, /^---\nlayout: center\n---\n\n# Eind$/m)
  })
  test('met front matter op de slide: die komt mee', () => {
    const md = '# Titel\n\n---\nclass: x\n---\n\n<Manim :steps="2" name="a" />\n'
    assert.equal(expandManimForPdf(md, () => 1).match(/^class: x$/gm).length, 2)
  })
  test('zonder stapbeelden, met één stap, in code of verborgen: niets', () => {
    const missing = new Set()
    assert.equal(expandManimForPdf(deck, () => 0, missing), deck)
    assert.deepEqual([...missing], ['streams'])
    for (const md of [
      '# T\n\n---\n\n<Manim :steps="1" name="a" />\n',
      '# T\n\n---\n\n```md\n<Manim :steps="3" name="a" />\n```\n',
      '# T\n\n---\n\nTyp `<Manim :steps="3" name="a" />`\n',
      '# T\n\n---\nhide: true\n---\n\n<Manim :steps="3" name="a" />\n',
    ])
      assert.equal(expandManimForPdf(md, () => 2), md)
  })
})

describe('splitTerminalLine', () => {
  test('prompt met user@host, pad en $', () => {
    assert.deepEqual(splitTerminalLine('s123456@tuxhub:~$ cat /proc/1/cmdline'), [
      ['user', 's123456@tuxhub'], ['sep', ':'], ['path', '~'], ['sym', '$'], ['cmd', ' cat /proc/1/cmdline'],
    ])
  })
  test('root-prompt en prompt zonder commando', () => {
    assert.deepEqual(splitTerminalLine('root@server:/etc# ls -l'), [
      ['user', 'root@server'], ['sep', ':'], ['path', '/etc'], ['sym', '#'], ['cmd', ' ls -l'],
    ])
    assert.deepEqual(splitTerminalLine('jan@pc:~$'), [['user', 'jan@pc'], ['sep', ':'], ['path', '~'], ['sym', '$']])
  })
  test('kale $ en een Windows-prompt', () => {
    assert.deepEqual(splitTerminalLine('$ echo $HOME'), [['sym', '$'], ['cmd', ' echo $HOME']])
    assert.deepEqual(splitTerminalLine('C:\\Users\\jan> ssh jan@server'), [['path', 'C:\\Users\\jan'], ['sym', '>'], ['cmd', ' ssh jan@server']])
  })
  test('output, ook met $ of @ erin, en een lege regel', () => {
    assert.deepEqual(splitTerminalLine('/home/juan'), [['out', '/home/juan']])
    assert.deepEqual(splitTerminalLine('kost $5 per maand'), [['out', 'kost $5 per maand']])
    assert.deepEqual(splitTerminalLine('mail jan@ap.be'), [['out', 'mail jan@ap.be']])
    assert.deepEqual(splitTerminalLine(''), [['out', '']])
  })
})

describe('alertTitles', () => {
  test('een melding zonder titel krijgt een Nederlandse titel', () => {
    assert.equal(alertTitles('> [!IMPORTANT]\n> Lees eerst.'), '> [!IMPORTANT] Belangrijk\n> Lees eerst.')
    assert.equal(alertTitles('>[!warning]  \n> x'), '>[!WARNING] Opgelet\n> x')
  })
  test('een eigen titel, gewone blockquotes en code blijven', () => {
    for (const md of ['> [!WARNING] Back-up!\n> x', '> [!NOTE] Noot', '> gewoon citaat', '```\n> [!TIP]\n```\n', 'tekst [!TIP]'])
      assert.equal(alertTitles(md), md)
  })
})

describe('codeShape', () => {
  test('regels en de langste regel, tabs tellen voor twee', () => {
    assert.deepEqual(codeShape('#!/bin/bash\necho Hello world!\n'), { lines: 2, width: 17 })
    assert.deepEqual(codeShape('\tx\né'), { lines: 2, width: 3 })
  })
  test('kort tot en met SHORT_CODE_LINES regels', () => {
    assert.equal(isShortCode('a\n'.repeat(SHORT_CODE_LINES)), true)
    assert.equal(isShortCode('a\n'.repeat(SHORT_CODE_LINES + 1)), false)
  })
})

describe('terminalCommands', () => {
  test('enkel de commando\'s, zonder prompt en output', () => {
    assert.equal(terminalCommands('jan@pc:~$ ls -l\ntotaal 0\n$ cd /tmp\njan@pc:/tmp$\nC:\\Users\\jan> ssh jan@server'), 'ls -l\ncd /tmp\nssh jan@server')
  })
  test('zonder prompt: alles', () => {
    assert.equal(terminalCommands('sensoren/temperatuur 21.4\n'), 'sensoren/temperatuur 21.4\n')
  })
})

describe('MermaidSteps', () => {
  test('het aantal klikken: de hoogste kN achter een blokje, in class of als naam van een pijl', () => {
    assert.equal(stepsInCode('flowchart LR\n  a --> b:::k1 --> c:::k2'), 2)
    assert.equal(stepsInCode('flowchart LR\n  a --> b\n  class a, b k3;'), 3)
    assert.equal(stepsInCode('flowchart LR\n  a k4@--> b\n  b k12b@--> c'), 12)
  })
  test('geen kN: 0; classDef, een andere klasse of tekst in een blokje tellen niet', () => {
    assert.equal(stepsInCode('flowchart LR\n  a --> b'), 0)
    assert.equal(stepsInCode('flowchart LR\n  classDef k9 fill:#fff\n  a[k7 meter] --> b:::k1x\n  class a groot'), 0)
  })
  test('de klik van een blokje: zijn hoogste klasse kN', () => {
    assert.equal(stepOfClasses(['node', 'default', 'k2', 'k10']), 10)
    assert.equal(stepOfClasses(['node', 'k1x', 'kk2']), 0)
  })
  test('de naam van een blokje of subgraph uit de id in het SVG', () => {
    assert.equal(mermaidName('abc-flowchart-my_node-12', 'abc'), 'my_node')
    assert.equal(mermaidName('abc-flowchart-a-b-3', 'abc'), 'a-b')
    assert.equal(mermaidName('abc-Groep', 'abc'), 'Groep')
  })
  test('een pijl: met het laatste van zijn blokjes, ook met een _ in de naam', () => {
    const steps = new Map([['my_node', 0], ['B', 1], ['C', 2]])
    assert.equal(edgeStep('L_my_node_B_0', steps), 1)
    assert.equal(edgeStep('L_C_my_node_1', steps), 2)
    assert.equal(edgeStep('L_my_node_onbekend_0', steps), 0)
  })
  test('een pijl met een eigen naam kN…: bij klik N', () => {
    const steps = new Map([['a', 0], ['b', 1]])
    assert.equal(edgeStep('k3', steps), 3)
    assert.equal(edgeStep('k3b', steps), 3)
    assert.equal(edgeStep('e1', steps), 0)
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

describe('variantBlocks', () => {
  const both = ['iot', 'snb']
  const check = (names) => { for (const n of names) if (!both.includes(n)) throw new UserError(`geen variant ${n}`); return names }
  test('een <Only> die niet herkend wordt, is een fout (anders lekt de tekst naar elke variant)', () => {
    assert.throws(() => variantBlocks('<Only iot>tekst\nmeer</Only>', 'snb', check), /niet herkend/)
    assert.throws(() => variantBlocks('<only snb>x</only>', 'iot', check), /niet herkend/)
    assert.equal(variantBlocks('Typ `<Only iot>` in je deck', 'snb', check), 'Typ `<Only iot>` in je deck')
    assert.equal(variantBlocks('```md\n<Only iot>x\n```', 'snb', check), '```md\n<Only iot>x\n```')
  })
  test('een blok: enkel de inhoud, of weg', () => {
    const md = 'a\n<Only iot>\n\nsensor\n\n</Only>\n<Only snb>\nserver\n</Only>\nb'
    assert.equal(variantBlocks(md, 'iot', check), 'a\n\nsensor\n\nb')
    assert.equal(variantBlocks(md, 'snb', check), 'a\nserver\nb')
  })
  test('een codeblok in een blok, en <Only> in code blijft', () => {
    const md = '<Only snb>\n```console\n$ systemctl status nginx\n</Only>\n```\n</Only>\n`<Only iot>x</Only>`'
    assert.equal(variantBlocks(md, 'iot', check), '`<Only iot>x</Only>`')
    assert.equal(variantBlocks(md, 'snb', check), '```console\n$ systemctl status nginx\n</Only>\n```\n`<Only iot>x</Only>`')
  })
  test('binnen een regel, ook voor twee varianten', () => {
    const md = 'Voorbeeld: <Only iot>`mosquitto`</Only><Only snb>`nginx`</Only>, <Only iot snb>altijd</Only>.'
    assert.equal(variantBlocks(md, 'iot', check), 'Voorbeeld: `mosquitto`, altijd.')
    assert.equal(variantBlocks(md, 'snb', check), 'Voorbeeld: `nginx`, altijd.')
  })
  test('een tikfout, een blok in een blok en een blok zonder einde zijn een fout', () => {
    assert.throws(() => variantBlocks('<Only ito>\nx\n</Only>', 'iot', check), /geen variant ito/)
    assert.throws(() => variantBlocks('<Only iot>\n<Only snb>\n</Only>\n</Only>', 'iot', check), /binnen een ander/)
    assert.throws(() => variantBlocks('<Only iot>\nx', 'iot', check), /zonder <\/Only>/)
  })
})

describe('varianten', () => {
  const files = {
    'course.yml': 'title: Besturingssystemen\ndescription: Het vak\nvariants:\n  iot:\n    label: Graduaat IoT\n    description: Voor IoT\n  snb:\n    label: Graduaat SNB\n    title: OS voor SNB',
    'slides/a/index.md': '# Services\n\n---\nonly: snb\n---\n\n# Logs\n\n---\n\n<Only iot>\n\nmosquitto\n\n</Only>\n<Only snb>\n\nnginx\n\n</Only>\n',
    'slides/b/index.md': '---\nonly: iot\n---\n# MQTT',
  }
  test('elke variant haar decks, titel en slides', async () => {
    const dir = await course(files)
    const iot = await loadCourse(dir)
    assert.equal(iot.variant, 'iot')
    assert.equal(iot.title, 'Besturingssystemen (Graduaat IoT)')
    assert.equal(iot.description, 'Voor IoT')
    assert.equal(iot.courseDescription, 'Het vak')
    assert.deepEqual(iot.decks.map(d => d.slug), ['a', 'b'])
    const iotDeck = (await renderDeck({ config: iot, deck: iot.decks[0], base: '/a/', pdf: false })).markdown
    assert.match(iotDeck, /mosquitto/)
    assert.doesNotMatch(iotDeck, /nginx|Logs|only:/)

    const snb = await loadCourse(dir, { variant: 'snb' })
    assert.equal(snb.title, 'OS voor SNB')
    assert.deepEqual(snb.decks.map(d => d.slug), ['a'])
    const snbDeck = (await renderDeck({ config: snb, deck: snb.decks[0], base: '/a/', pdf: false })).markdown
    assert.match(snbDeck, /# Logs[\s\S]*nginx/)
    assert.doesNotMatch(snbDeck, /mosquitto/)
  })
  test('een onbekende variant of only: zonder varianten is een fout', async () => {
    await assert.rejects(loadCourse(await course(files), { variant: 'abc' }), /Geen variant abc/)
    await assert.rejects(loadCourse(await course({ 'slides/a/index.md': '---\nonly: iot\n---\n# A' })), /werkt enkel als course.yml varianten heeft/)
  })
  test('valt de eerste slide weg, dan geen lege eerste slide', async () => {
    const dir = await course({ ...files, 'course.yml': files['course.yml'] + '\ntitlePage: false', 'slides/a/index.md': '---\ntitle: Les\n---\n\n---\nonly: snb\n---\n\n# Logs\n\n---\n\n# Services\n' })
    const iot = await loadCourse(dir)
    const { markdown, slideCount } = await renderDeck({ config: iot, deck: iot.decks[0], base: '/a/', pdf: false })
    assert.equal(slideCount, 1)
    assert.match(markdown, /# Services/)
    assert.doesNotMatch(markdown, /Logs/)
  })
  test('only: op een src-slide geldt voor alle slides uit dat bestand', async () => {
    const dir = await course({
      ...files,
      'slides/a/index.md': '---\ntitle: A\n---\n\n# Start\n\n---\nsrc: deel.md\nonly: snb\n---\n',
      'slides/a/deel.md': '# Deel A\n\n---\n\n# Deel B\n',
    })
    const iot = await loadCourse(dir)
    const iotDeck = (await renderDeck({ config: iot, deck: iot.decks[0], base: '/a/', pdf: false })).markdown
    assert.doesNotMatch(iotDeck, /Deel A|Deel B/)
    const snb = await loadCourse(dir, { variant: 'snb' })
    const snbDeck = (await renderDeck({ config: snb, deck: snb.decks[0], base: '/a/', pdf: false })).markdown
    assert.match(snbDeck, /Deel A[\s\S]*Deel B/)
    assert.doesNotMatch(snbDeck, /only:/)
  })
  test('de PDF met een pagina per stap: een eigen build, de website exporteert dan niet', async () => {
    const dir = await course({
      'slides/a/index.md': '---\ntitle: A\n---\n\n# Een\n\n---\n\n<Manim name="x" />\n',
      'slides/a/media/x.json': '{"format":1,"stops":[0,1,2],"steps":2}',
      'slides/a/media/x.step-1.png': '',
    })
    const config = await loadCourse(dir)
    const rendered = await renderDeck({ config, deck: config.decks[0], base: '/a/' })
    assert.match(rendered.markdown, /^download: \/a\/slides\.pdf$/m)
    assert.match(rendered.pdfMarkdown, /^download: true$/m)
    assert.match(rendered.pdfMarkdown, /^exportFilename: slides$/m)
    assert.equal(rendered.pdfPages, rendered.slideCount + 1)
    await rm(path.join(dir, 'slides/a/media/x.step-1.png'))
    const plain = await renderDeck({ config, deck: config.decks[0], base: '/a/' })
    assert.equal(plain.pdfMarkdown, undefined)
    assert.match(plain.markdown, /^download: true$/m)
    assert.equal(plain.pdfPages, plain.slideCount)
    assert.match((await renderDeck({ config, deck: config.decks[0], base: '/a/', pdf: false })).markdown, /^download: false$/m)
  })
  test('een titel die een getal is', async () => {
    const dir = await course({ 'course.yml': 'numbering: Les', 'slides/a/index.md': '---\ntitle: 1984\n---\n# A' })
    assert.equal((await loadCourse(dir)).decks[0].title, 'Les 1: 1984')
  })
  test('numbering: Les nummert de lessen per variant', async () => {
    const dir = await course({
      'course.yml': 'title: OS\nnumbering: Les\nvariants:\n  iot:\n    label: IoT\n  snb:\n    label: SNB',
      'slides/data/index.md': '---\ntitle: Talstelsels\norder: 1\nonly: snb\n---\n# A',
      'slides/hardware/index.md': '---\ntitle: "Les 2: Hardware"\norder: 2\n---\n# B',
      'slides/arm/index.md': '---\ntitle: ARM\norder: 2.5\nonly: iot\n---\n# C',
      'slides/extra/index.md': '---\ntitle: Bash\norder: 9\nlabel: Extra\n---\n# D',
    })
    const iot = await loadCourse(dir)
    assert.deepEqual(iot.decks.map(d => d.title), ['Les 1: Hardware', 'Les 2: ARM', 'Bash'])
    const snb = await loadCourse(dir, { variant: 'snb' })
    assert.deepEqual(snb.decks.map(d => d.title), ['Les 1: Talstelsels', 'Les 2: Hardware', 'Bash'])
    const { markdown } = await renderDeck({ config: iot, deck: iot.decks[0], base: '/h/', pdf: false })
    assert.match(markdown, /^title: "Les 1: Hardware"$/m)
    assert.deepEqual([overviewOf(iot.decks[1]).label, overviewOf(iot.decks[1]).title], ['Les 2', 'ARM'])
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
  test('stappen van een animatie, sneltoetsen en afbeeldingen, ook in de notities', async () => {
    const dir = await course({
      'course.yml': 'title: Vak',
      'slides/a/index.md': '---\ntitle: Les\n---\n# Inhoud\n\n<Manim name="boom" />\n\n:::notes\nDruk ++Esc++\n:::\n\n---\n\n# Foto\n\n![Tux](images/tux.png "Tux")\n',
      'slides/a/media/boom.json': '{"stops": [0, 1, 2], "steps": 2}',
    })
    const config = await loadCourse(dir)
    const { markdown, notes } = await renderDeck({ config, deck: config.decks[0], base: '/a/', pdf: false })
    assert.match(markdown, /<Manim :steps="2" name="boom" \/>/)
    assert.match(markdown, /<ApImage src="\.\/images\/tux\.png" alt="Tux" caption="Tux" \/>/)
    assert.match(notes[0].html, /Druk <kbd>Esc<\/kbd>/)
  })
  test('titlePage: true in een deck wint van course.yml', async () => {
    const dir = await course({
      'course.yml': 'title: Vak\ntitlePage: false',
      'slides/a/index.md': '---\ntitle: Les\ntitlePage: true\n---\n# Inhoud',
    })
    const config = await loadCourse(dir)
    const { markdown } = await renderDeck({ config, deck: config.decks[0], base: '/a/', pdf: false })
    assert.match(markdown, /layout: cover/)
  })
  test('tekst is selecteerbaar, tenzij het vak het uitzet', async () => {
    const aan = await course({ 'course.yml': 'title: Vak', 'slides/a/index.md': '# A' })
    const config = await loadCourse(aan)
    assert.match((await renderDeck({ config, deck: config.decks[0], base: '/a/', pdf: false })).markdown, /selectable: true/)
    const uit = await course({ 'course.yml': 'title: Vak\nheadmatter:\n  selectable: false', 'slides/a/index.md': '# A' })
    const config2 = await loadCourse(uit)
    assert.match((await renderDeck({ config: config2, deck: config2.decks[0], base: '/a/', pdf: false })).markdown, /selectable: false/)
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

describe('src: slides uit een ander bestand', () => {
  test('binnengehaald vóór notes en tussentitels, front matter samengevoegd', async () => {
    const dir = await course({
      'slides/les1/index.md': '---\ntitle: Les 1\nnotesMode: inline\n---\n\n---\nsrc: deel1.md\n---\n\n---\nsrc: deel2.md\nclass: text-sm\n---\n\n---\n\n# Slot',
      'slides/les1/deel1.md': '---\nlayout: section\n---\n\n# Deel één\n\n---\n\n# Slide\n\n:::notes\nuitleg\n:::\n',
      'slides/les1/deel2.md': '# Deel twee\r\n\r\n---\r\n\r\n# Nog een',
    })
    const config = await loadCourse(dir)
    const { markdown, slideCount, outline, notes } = await renderDeck({ config, deck: config.decks[0], base: '/les1/', pdf: false })
    assert.equal(slideCount, 6) // titelblad, Deel één, Slide, Deel twee, Nog een, Slot
    assert.deepEqual(outline, [{ title: 'Deel één', slide: 2 }])
    assert.equal(notes[0].slide, 3)
    assert.match(markdown, /---\nclass: text-sm\n---\n\n# Deel twee\n\n---\n\n# Nog een\n\n---\n\n# Slot/)
    assert.doesNotMatch(markdown, /src:/)
  })
  test('eerste slide zonder titelblad, genest, en duidelijke fouten', async () => {
    const dir = await course({
      'course.yml': 'titlePage: false',
      'slides/a/index.md': '---\ntitle: A\n---\n---\nsrc: x.md\n---\n',
      'slides/a/x.md': '---\nsrc: sub/y.md\n---\n\n---\n\n# X',
      'slides/a/sub/y.md': '# Y',
      'slides/b/index.md': '---\ntitle: B\n---\n\n---\nsrc: weg.md\n---\n',
      'slides/c/index.md': '---\ntitle: C\n---\n\n---\nsrc: c.md\n---\n',
      'slides/c/c.md': '---\nsrc: index.md\n---\n',
    })
    const config = await loadCourse(dir)
    const { markdown, slideCount } = await renderDeck({ config, deck: config.decks[0], base: '/a/', pdf: false })
    assert.equal(slideCount, 2)
    assert.match(markdown, /\n---\n\n# Y\n\n---\n\n# X/)
    await assert.rejects(renderDeck({ config, deck: config.decks[1], base: '/b/', pdf: false }), /weg\.md bestaat niet/)
    await assert.rejects(renderDeck({ config, deck: config.decks[2], base: '/c/', pdf: false }), /haalt zichzelf binnen/)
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
  test('onderdelen: een deeltitel (subsection) telt niet mee', () => {
    const md = '# a\n\n---\nlayout: section\n---\n\n# Deel\n\n---\nlayout: subsection\n---\n\n# Stukje\n'
    assert.deepEqual(outlineOf(md), [{ title: 'Deel', slide: 2 }])
  })
  test('onderdelen: een tussentitel met outline: false telt niet mee', () => {
    const md = '# a\n\n---\nlayout: section\n---\n\n# Deel\n\n---\nlayout: section\noutline: false\n---\n\n# Stukje\n'
    assert.deepEqual(outlineOf(md), [{ title: 'Deel', slide: 2 }])
  })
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

describe('viteCacheDir', () => {
  test('een eigen cache per werkmap, buiten die map (die wordt leeggemaakt)', () => {
    const work = path.join(engineRoot, '.slidev-work', 'vak', 'iot', 'les01')
    assert.equal(viteCacheDir(work), path.join(engineRoot, '.slidev-work', '.vite', 'vak', 'iot', 'les01'))
    const elders = path.join(path.parse(engineRoot).root, 'elders', 'les01')
    assert.equal(viteCacheDir(elders), path.join(elders, 'node_modules', '.vite'))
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

describe('lint', () => {
  test('bedoelde je …?', () => {
    assert.equal(didYouMean('tittle', ['title', 'layout']), 'title')
    assert.equal(didYouMean('notes_mode', ['notesMode']), 'notesMode')
    assert.equal(didYouMean('xyz', ['title', 'layout']), undefined)
  })
  test('course.yml: onbekende sleutels, ook in een variant en onder decks:', () => {
    const warnings = lintCourseYml({ title: 'V', nummering: 'Les', variants: { iot: { lable: 'IoT' } }, decks: [{ file: 'a.md', path: 'b' }] })
    assert.deepEqual(warnings, [
      'course.yml: onbekende sleutel nummering; bedoelde je numbering?',
      'course.yml, variant iot: onbekende sleutel lable; bedoelde je label?',
      'course.yml, deck a.md: onbekende sleutel path; schrijf file',
    ])
  })
  test('een deck: sleutels, lay-out, klasse, component en oude schrijfwijzen, met de regel', async () => {
    const dir = await course({
      'styles/index.css': '.mijn-klasse { color: red }',
      'slides/a/index.md': [
        '---', 'title: A', 'notes_mode: inline', '---', '', '# Een', '',
        '---', 'layuot: center', 'class: text-sm mijn-klasse compact-tabel', '---', '', '<Calout>x</Calout>', '', 'Typ `<Enter>` of <Manim name="x" />', '',
        '---', 'layout: centre', '---', '', ':::note', 'x', ':::', '',
        '---', 'src: deel.md', '---', '',
      ].join('\n'),
      'slides/a/deel.md': '---\nonly: iot\nclas: x\n---\n\n# Deel\n',
    })
    const { knownNames, lintDeckFile } = await import('../scripts/lint.mjs')
    const warnings = await lintDeckFile(path.join(dir, 'slides/a/index.md'), { courseDir: dir, known: await knownNames(dir) })
    assert.deepEqual(warnings, [
      'slides/a/index.md:3: onbekende sleutel notes_mode; schrijf notesMode',
      'slides/a/index.md:9: onbekende sleutel layuot; bedoelde je layout?',
      'slides/a/index.md:10: onbekende klasse compact-tabel; bedoelde je compact-table?',
      'slides/a/index.md:13: onbekend component <Calout>; bedoelde je Callout?',
      'slides/a/index.md:15: animatie x is nog niet gerenderd (media/x.json ontbreekt): npm run manim -- manim/<deck>/x.py',
      'slides/a/index.md:18: onbekende lay-out centre; bedoelde je center?',
      'slides/a/index.md:21: :::note kent de engine niet; schrijf :::notes',
      'slides/a/deel.md:3: onbekende sleutel clas; bedoelde je class?',
    ])
  })
})

describe('lint: manim', () => {
  test('een animatie waarvan de scène veranderde na het renderen', async () => {
    const { manimHash } = await import('../scripts/lib.mjs')
    const { knownNames, lintDeckFile } = await import('../scripts/lint.mjs')
    const scene = 'from ap_manim import ApScene\n\nclass X(ApScene):\n    pass\n'
    const dir = await course({
      'manim/a/x.py': scene,
      'manim/a/hulp.py': 'KLEUR = 1\n',
      'slides/a/index.md': '# A\n\n<Manim name="x" />\n',
    })
    const { hash } = manimHash(path.join(dir, 'manim/a/x.py'))
    await mkdir(path.join(dir, 'slides/a/media'), { recursive: true })
    await writeFile(path.join(dir, 'slides/a/media/x.json'), JSON.stringify({ steps: 1, stops: [0, 1], source: 'manim/a/x.py', hash }))
    const lint = async () => lintDeckFile(path.join(dir, 'slides/a/index.md'), { courseDir: dir, known: await knownNames(dir) })
    assert.deepEqual(await lint(), [])
    await writeFile(path.join(dir, 'manim/a/hulp.py'), 'KLEUR = 2\n') // een hulpmodule telt mee
    assert.match((await lint())[0], /animatie x is verouderd: manim\/a\/x\.py veranderde/)
    // regeleindes van Windows tellen niet
    await writeFile(path.join(dir, 'manim/a/hulp.py'), 'KLEUR = 1\n')
    await writeFile(path.join(dir, 'manim/a/x.py'), scene.replace(/\n/g, '\r\n'))
    assert.equal(manimHash(path.join(dir, 'manim/a/x.py')).hash, hash)
  })
})

describe('engine: in course.yml', () => {
  test('dezelfde hoofdversie gaat, een andere niet', async () => {
    const { engineVersion } = await import('../scripts/lib.mjs')
    const major = engineVersion.split('.')[0]
    const files = { 'slides/a/index.md': '# A' }
    await loadCourse(await course({ ...files, 'course.yml': `engine: ${major}` }))
    await assert.rejects(loadCourse(await course({ ...files, 'course.yml': `engine: ${Number(major) + 1}` })), /Werk de engine bij/)
    await assert.rejects(loadCourse(await course({ ...files, 'course.yml': 'engine: 0' })), /CHANGELOG/)
  })
})
