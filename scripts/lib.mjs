import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { parseArgs as parseNodeArgs } from 'node:util'
import fse from 'fs-extra'
import MarkdownIt from 'markdown-it'
import { parseSync } from '@slidev/parser'
// Dezelfde Shiki als Slidev (één versie in package-lock.json).
import { bundledLanguages } from 'shiki'

export const engineRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

// De versie van de engine (package.json), en de commit als de engine een
// git-checkout is: om te tonen bij een build.
export const engineVersion = JSON.parse(readFileSync(path.join(engineRoot, 'package.json'), 'utf8')).version

export function engineDescription() {
  let commit = ''
  try {
    commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: engineRoot, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()
  }
  catch {}
  return `slidev-ap-engine ${engineVersion}${commit ? ` (${commit})` : ''}`
}

// `engine: 1` in course.yml: dit vak is gemaakt voor versie 1 van de engine.
// Een andere hoofdversie kan decks anders bouwen: dan stoppen, met uitleg.
export function checkEngineVersion(wanted) {
  if (wanted === undefined || wanted === null || wanted === '') return
  const major = Number(String(wanted).replace(/^v/, '').split('.')[0])
  const ours = Number(engineVersion.split('.')[0])
  if (!Number.isInteger(major))
    throw new UserError(`course.yml: engine: ${wanted} is geen versie; schrijf de hoofdversie, bv. engine: ${ours}.`)
  if (major !== ours)
    throw new UserError(major > ours
      ? `Dit vak vraagt engine ${major} (engine: ${wanted} in course.yml), dit is engine ${engineVersion}. Werk de engine bij (README, De engine bijwerken).`
      : `Dit vak is gemaakt voor engine ${major} (engine: ${wanted} in course.yml), dit is engine ${engineVersion}. Kijk in CHANGELOG.md wat er veranderde, pas het vak aan en zet engine: ${ours}.`)
}

export const md = new MarkdownIt({ html: true, linkify: true, typographer: true })

export function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'slides'
}

// Een fout van wie de engine gebruikt (verkeerde map, ongeldige YAML, …): enkel
// de boodschap tonen, geen stack trace.
export class UserError extends Error {}

export function runMain(main) {
  main().catch((err) => {
    if (err instanceof UserError) console.error(`\nFout: ${err.message}`)
    else console.error(err)
    process.exit(1)
  })
}

// Opties van de commandolijn. Een onbekende optie (bv. --deck in plaats van
// --decks) is een fout, geen stille gok. --help toont `usage`. Met
// `positionals` mag er zoveel losse argumenten volgen (in values._).
export function readCli(argv, options, usage, { positionals = 0 } = {}) {
  let parsed
  try {
    parsed = parseNodeArgs({ args: argv, options: { ...options, help: { type: 'boolean', short: 'h' } }, strict: true, allowPositionals: positionals > 0 })
    if (parsed.positionals.length > positionals)
      throw Object.assign(new Error(`Unexpected argument '${parsed.positionals[positionals]}'`), { code: 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL' })
  }
  catch (err) {
    const what = err.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' ? 'onbekende optie'
      : err.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE' ? 'optie zonder (geldige) waarde'
        : err.code === 'ERR_PARSE_ARGS_UNEXPECTED_POSITIONAL' ? 'argument zonder optie ervoor' : 'ongeldige opties'
    throw new UserError(`${what}: ${err.message.split('. ')[0]}\n\n${usage}`)
  }
  if (parsed.values.help) {
    console.log(usage)
    process.exit(0)
  }
  return { ...parsed.values, _: parsed.positionals }
}

// Vingerafdruk van een manim-scène, in <naam>.json gezet door scripts/manim.mjs.
// - hash: de scène en de hulpmodules van het vak ernaast (een .py zonder eigen
//   scène in <vak>/manim/ of <vak>/manim/<deck>/). Verschilt ze, dan veranderde
//   de scène na het renderen: de build waarschuwt.
// - engineHash: ap_manim.py en de versies van manim (requirements.lock) uit de
//   engine. Enkel voor `npm run manim -- --stale`; een nieuwe engine maakt
//   een animatie niet fout.
// Regeleindes tellen niet mee (Windows), paden enkel vanaf manim/.
export const SCENE_CLASS = /^class\s+(\w+)\s*\(\s*(?:ApScene|ApThreeDScene)\s*\)/m

export function manimHash(sceneFile) {
  const file = path.resolve(sceneFile)
  const deckDir = path.dirname(file)
  const manimDir = path.dirname(deckDir)
  const text = f => readFileSync(f, 'utf8').replace(/\r\n?/g, '\n')
  const pythonFiles = dir => (existsSync(dir) ? readdirSync(dir) : []).filter(f => f.endsWith('.py')).sort().map(f => path.join(dir, f))
  const helpers = [...pythonFiles(manimDir), ...pythonFiles(deckDir)].filter(f => f !== file && !SCENE_CLASS.test(text(f)))
  const digest = (files, name) => {
    const hash = createHash('sha256')
    for (const f of files) hash.update(`${name(f)}\0${text(f)}\0`)
    return hash.digest('hex').slice(0, 16)
  }
  const fromManim = f => path.relative(manimDir, f).split(path.sep).join('/')
  const engineFiles = ['ap_manim.py', 'requirements.lock'].map(f => path.join(engineRoot, 'manim', f)).filter(f => existsSync(f))
  return { hash: digest([file, ...helpers], fromManim), engineHash: digest(engineFiles, f => path.basename(f)) }
}

export async function readTextIfExists(file) {
  try { return await fs.readFile(file, 'utf8') }
  catch (err) { if (err.code === 'ENOENT') return null; throw err }
}

export async function copyIfExists(src, dest) {
  if (await fse.pathExists(src)) await fse.copy(src, dest, { overwrite: true })
}

// Slidev rechtstreeks met Node starten, zonder shell: zo werkt het ook op
// Windows en met spaties in een pad ("OneDrive - AP Hogeschool").
const slidevCli = path.join(engineRoot, 'node_modules', '@slidev', 'cli', 'bin', 'slidev.mjs')

// Vite bundelt de afhankelijkheden van Slidev (voor de dev-server) en bewaart
// dat in een cache. Standaard delen alle decks één cache, en die is ongeldig
// zodra een ander deck start (een andere map): elke start was dan koud.
// Daarom een eigen cache per werkmap, buiten die map (ze wordt bij elke build
// leeggemaakt).
const workRootDir = path.join(engineRoot, '.slidev-work')

export function viteCacheDir(workDir) {
  const relative = path.relative(workRootDir, workDir)
  return relative && !relative.startsWith('..') && !path.isAbsolute(relative)
    ? path.join(workRootDir, '.vite', relative)
    : path.join(workDir, 'node_modules', '.vite')
}

export async function writeViteConfig(workDir) {
  await fs.writeFile(path.join(workDir, 'vite.config.mjs'),
    `// Gemaakt door slidev-ap-engine: een eigen Vite-cache voor dit deck.\nexport default { cacheDir: ${JSON.stringify(viteCacheDir(workDir))} }\n`)
}

export function runSlidev(args, { cwd } = {}) {
  if (!existsSync(slidevCli)) throw new UserError('Slidev is niet geïnstalleerd: voer eerst `npm ci` uit in de engine.')
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [slidevCli, ...args], { stdio: 'inherit', cwd })
    child.on('error', reject)
    child.on('exit', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`slidev ${args[0]} stopte met code ${code}`))
    })
  })
}

// De uitvoermap wordt eerst leeggemaakt: weiger alles wat daarbij iets anders
// dan een vorige build zou wissen (de vakrepo zelf, de engine, een map erboven,
// een niet-lege map die geen build is).
export async function checkOutDir(outDir, courseDir) {
  const real = p => (existsSync(p) ? realpathSync(p) : path.resolve(p))
  const out = real(outDir)
  const inside = (child, parent) => child === parent || child.startsWith(parent.endsWith(path.sep) ? parent : parent + path.sep)
  for (const [dir, what] of [[real(courseDir), 'de vakrepo'], [real(engineRoot), 'de engine']]) {
    if (inside(dir, out)) throw new UserError(`--out ${outDir} zou ${what} wissen (${dir}). Kies een eigen map, bv. ${path.join(courseDir, 'dist')}.`)
  }
  if (!existsSync(out)) return
  const entries = await fs.readdir(out)
  if (entries.length && !entries.includes('.nojekyll'))
    throw new UserError(`--out ${outDir} is niet leeg en is geen eerdere build (geen .nojekyll). Kies een andere map of maak ze zelf leeg.`)
}

export function splitFrontmatter(source) {
  // Ook bestanden met Windows-regeleindes (CRLF) of een BOM, en een lege
  // front matter (---, meteen ---).
  const normalized = String(source || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const match = normalized.match(/^---[ \t]*\n(?:([\s\S]*?)\n)?---[ \t]*(?:\n|$)/)
  if (!match) return { frontmatter: '', body: normalized }
  return { frontmatter: (match[1] || '').trim(), body: normalized.slice(match[0].length) }
}

// Volgt regel per regel of we in een ```/~~~-codeblok zitten: geeft de
// opener van het blok na deze regel (null = buiten een codeblok). Een blok
// sluit met hetzelfde teken, minstens even lang, zonder iets erachter.
export function nextFence(line, fence) {
  const marker = line.match(/^\s*(`{3,}|~{3,})/)?.[1]
  if (!marker) return fence
  if (!fence) return marker
  return marker[0] === fence[0] && marker.length >= fence.length && !line.trim().slice(marker.length) ? null : fence
}

// Splits Markdown in stukken binnen en buiten ```/~~~-codeblokken.
export function splitCodeFences(markdown) {
  const parts = []
  let current = ''
  let fence = null
  for (const line of markdown.split(/(?<=\n)/)) {
    const next = nextFence(line, fence)
    if (!fence && next) {
      parts.push({ code: false, text: current })
      current = line
    }
    else if (fence && !next) {
      parts.push({ code: true, text: current + line })
      current = ''
    }
    else current += line
    fence = next
  }
  parts.push({ code: Boolean(fence), text: current })
  return parts
}

// Past `fn` toe op de tekst buiten codeblokken; codevoorbeelden blijven zoals
// ze geschreven zijn.
export function outsideCode(markdown, fn) {
  return splitCodeFences(String(markdown || ''))
    .map(part => part.code ? part.text : fn(part.text))
    .join('')
}

// Slidev leest een regel met enkel een openingstag (<Card …>, <div>,
// <details>, <td>, <v-click>; elk component en de HTML-tags in BLOCK_TAG)
// als begin van een HTML-blok dat pas stopt bij een lege regel:
// Markdown meteen eronder blijft dan letterlijke tekst (**vet**, - lijst).
// Hetzelfde voor Markdown in een component op één regel. De engine zet die
// lege regels er zelf in. Wat al werkte (een lege regel of een tag onder de
// openingstag, platte tekst op één regel) blijft zoals het is; een regel die
// vier spaties inspringt ook, want met een lege regel ervoor wordt dat code.
const BLOCK_TAG = '(?:[A-Z][\\w-]*|div|section|article|aside|header|footer|main|nav|figure|figcaption|blockquote|details|summary|center|td|th|li|dd|template|v-[a-z][\\w-]*)'
const TAG_ATTRS = `(?:\\s(?:[^<>"']|"[^"]*"|'[^']*')*)?`
const OPENING_TAG_LINE = new RegExp(`^ {0,3}<${BLOCK_TAG}${TAG_ATTRS}(?<!/)>\\s*$`)
const ONE_LINE_TAG = new RegExp(`^( {0,3})(<(${BLOCK_TAG})${TAG_ATTRS}>)([^<]*)(</\\3\\s*>)\\s*$`)
const MARKDOWN_SYNTAX = /\*\*|(?:^|[^\w*])[*_][^\s*_]|`|\[[^\]]*\]\(|\$/

export function blankLinesInComponents(markdown) {
  const lines = String(markdown || '').split('\n')
  const out = []
  let fence = null
  lines.forEach((line, i) => {
    const inCode = fence
    fence = nextFence(line, fence)
    if (inCode || fence) return out.push(line)
    const one = line.match(ONE_LINE_TAG)
    if (one && MARKDOWN_SYNTAX.test(one[4]))
      return out.push(one[1] + one[2], '', one[4].trim(), '', one[1] + one[5])
    out.push(line)
    const next = lines[i + 1]
    if (OPENING_TAG_LINE.test(line) && next?.trim() && !next.trimStart().startsWith('<') && !/^( {4}|\t)/.test(next))
      out.push('')
  })
  return out.join('\n')
}

// Hoogstens één lege regel na elkaar, behalve in codeblokken (Python heeft
// er bewust twee tussen functies).
export function collapseBlankLines(markdown) {
  return splitCodeFences(String(markdown || ''))
    .map((part, i, parts) => {
      if (part.code) return part.text
      const text = part.text.replace(/\n{3,}/g, '\n\n')
      // Een codeblok eindigt al op een regeleinde.
      return parts[i - 1]?.code ? text.replace(/^\n{2,}/, '\n') : text
    })
    .join('')
}

// Talen die Shiki kent zonder grammatica, of die Slidev zelf afhandelt.
const EXTRA_CODE_LANGUAGES = new Set(['text', 'txt', 'plain', 'plaintext', 'ansi', 'plantuml'])

function knownCodeLanguage(lang) {
  return Object.hasOwn(bundledLanguages, lang) || EXTRA_CODE_LANGUAGES.has(lang)
}

// Een codeblok in een taal die Shiki niet kent (```flux, ```math uit de
// Hugo-tijd) laat de hele Slidev-build falen. Zo'n blok wordt gewone tekst,
// zoals Hugo het toonde; de onbekende talen komen in `unknown` voor een
// waarschuwing. ```Python wordt ```python.
export function normalizeCodeLanguages(markdown, unknown = new Set()) {
  return splitCodeFences(String(markdown || ''))
    .map((part) => {
      if (!part.code) return part.text
      return part.text.replace(/^([ \t]*(?:`{3,}|~{3,})[ \t]*)([^\s{`~]+)/, (all, open, lang) => {
        if (knownCodeLanguage(lang)) return all
        if (knownCodeLanguage(lang.toLowerCase())) return open + lang.toLowerCase()
        unknown.add(lang)
        return `${open}text`
      })
    })
    .join('')
}

// reveal.js-klassen uit de Hugo-decks: `## Titel{.r-fit-text}` en
// `![](images/x.png){.r-stretch}`. Slidev kent die schrijfwijze niet en toonde
// ze als tekst. Een te volle slide verkleint het thema zelf (ApFitContent), en
// een <ApImage> vult vanzelf de vrije ruimte, zoals r-stretch. `found` krijgt
// de klassen die omgezet werden.
export function normalizeRevealClasses(markdown, found = new Set()) {
  return outsideCode(markdown, text => text
    .replace(/^(#{1,6}[ \t].*?)[ \t]*\{\.r-fit-text\}[ \t]*$/gm, (_, heading) => {
      found.add('{.r-fit-text}')
      return heading
    })
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)\{\.r-stretch\}/g, (_, alt, src) => {
      found.add('{.r-stretch}')
      return `<ApImage src="${src}" alt="${alt.replace(/"/g, '&quot;')}" />`
    }))
}

// Een afbeelding alleen op een regel, met een lege regel erboven en eronder,
// wordt een <ApImage>: ze vult de vrije ruimte van de slide, zoals een
// <ApImage> zonder opties. De titel tussen aanhalingstekens wordt het
// onderschrift: ![Een VT100-terminal](images/vt100.jpg "de VT100").
// Enkel op een gewone slide (geen two-cols, tussentitel …) en niet in een
// component; daar blijft het een gewone afbeelding. In <Images> wordt elke
// afbeelding een <ApImage>, ook zonder lege regels ertussen: het component
// zet ze naast elkaar, even hoog.
const IMAGE_LINE = /^!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+(?:"([^"]*)"|'([^']*)'))?\s*\)\s*$/
const STRETCH_LAYOUTS = new Set([undefined, 'default', 'center'])
const BLOCK_OPEN = new RegExp(`<(${BLOCK_TAG})${TAG_ATTRS}(?<!/)>`, 'g')
const BLOCK_CLOSE = new RegExp(`</(${BLOCK_TAG})\\s*>`, 'g')

function apImageTag([, alt, src, title1, title2]) {
  const caption = title1 ?? title2
  return `<ApImage src="${escapeHtml(src)}" alt="${escapeHtml(alt)}"${caption ? ` caption="${escapeHtml(caption)}"` : ''} />`
}

// firstLayout: de lay-out van de eerste slide als die al naar de headmatter
// verhuisd is (een deck zonder titelblad).
export function markdownImages(markdown, firstLayout) {
  const text = String(markdown || '')
  const lines = text.split('\n')
  for (const slide of parseSync(text, 'deck.md').slides) {
    const layout = slide.frontmatter?.layout ?? (slide.index === 0 ? firstLayout : undefined)
    const stretch = STRETCH_LAYOUTS.has(layout)
    const blank = i => i < slide.contentStart || i >= slide.end || !lines[i].trim()
    let fence = null
    let depth = 0
    let row = 0
    for (let i = slide.contentStart; i < slide.end; i++) {
      const line = lines[i]
      const inCode = fence
      fence = nextFence(line, fence)
      if (inCode || fence) continue
      const image = line.match(IMAGE_LINE)
      if (image && (row > 0 || (stretch && depth === 0 && blank(i - 1) && blank(i + 1)))) {
        lines[i] = apImageTag(image)
        continue
      }
      const prose = line.replace(INLINE_CODE, ' ') // `<Enter>` is geen component
      for (const [, tag] of prose.matchAll(BLOCK_OPEN)) {
        depth++
        if (tag === 'Images') row++
      }
      for (const [, tag] of prose.matchAll(BLOCK_CLOSE)) {
        depth = Math.max(0, depth - 1)
        if (tag === 'Images') row = Math.max(0, row - 1)
      }
    }
  }
  return lines.join('\n')
}

// Sneltoetsen: ++Ctrl+Z++ wordt <kbd>Ctrl</kbd>+<kbd>Z</kbd>, ++Esc++ wordt
// <kbd>Esc</kbd> (de schrijfwijze van MkDocs Material). Niet in code, en niet
// in C++ (een letter vlak voor de ++). Een combinatie staat in een
// <span class="ap-keys">, zodat ze niet over twee regels breekt. Een toets
// is één teken, of een naam tot 20 tekens zonder haakjes (++Page Up++): zo
// is `i ++j) en (k++` geen toets.
const KEY = '(?:[^\\s+()\\[\\]{}][^+\\n()\\[\\]{}]{0,18}[^\\s+()\\[\\]{}]|[^\\s+])'
const KEYS = new RegExp(`(?<![\\w+])\\+\\+(${KEY}(?:\\+${KEY})*)\\+\\+(?![\\w+])`, 'g')

export function keyboardKeys(markdown) {
  return outsideCode(markdown, text => outsideInlineCode(text, part => part.replace(KEYS, (_, keys) => {
    const html = keys.split('+').map(key => `<kbd>${escapeHtml(key.trim())}</kbd>`).join('+')
    return keys.includes('+') ? `<span class="ap-keys">${html}</span>` : html
  })))
}

// Inline code: tussen evenveel backticks, op één regel. Een losse backtick
// (een teken in een tabel) is gewone tekst.
const INLINE_CODE = /(?<!`)(`+)(?!`)[^\n]*?(?<!`)\1(?!`)/g

function outsideInlineCode(text, fn) {
  let out = ''
  let last = 0
  for (const match of text.matchAll(INLINE_CODE)) {
    out += fn(text.slice(last, match.index)) + match[0]
    last = match.index + match[0].length
  }
  return out + fn(text.slice(last))
}

// Zoals outsideInlineCode, maar `fn` ziet de hele tekst, met elk stuk inline
// code vervangen door een merkteken: zo mag code ook binnen <Only>…</Only>.
function withoutInlineCode(text, fn) {
  const codes = []
  const masked = text.replace(INLINE_CODE, code => `\u0000${codes.push(code) - 1}\u0000`)
  return fn(masked).replace(/\u0000(\d+)\u0000/g, (_, i) => codes[i])
}

// Varianten van een vak (variants: in course.yml), bv. twee richtingen. Een
// deck of slide met `only: iot` hoort enkel bij die variant; meer namen mag:
// `only: iot snb`, `only: [iot, snb]`.
export function variantList(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(/[\s,]+/)
  return list.map(name => String(name).trim()).filter(Boolean)
}

// <Only iot> … </Only>: een stuk van een slide voor één variant (of meer:
// <Only iot snb>). Als blok, met <Only …> en </Only> elk op een eigen regel
// (een codeblok erin mag), of binnen een regel. De build laat het stuk weg of
// houdt enkel de inhoud: de andere variant staat dus nergens, ook niet in de
// PDF. `check` krijgt de namen en meldt een naam die geen variant is.
const ONLY_OPEN = /^[ \t]*<Only((?:[ \t]+[\w-]+)+)[ \t]*>[ \t]*$/
const ONLY_CLOSE = /^[ \t]*<\/Only>[ \t]*$/
const ONLY_INLINE = /<Only((?:[ \t]+[\w-]+)+)[ \t]*>(.*?)<\/Only>/g

export function variantBlocks(markdown, variant, check = names => names) {
  const keeps = names => check(variantList(names)).includes(variant)
  const out = []
  let fence = null
  let block = null
  for (const line of String(markdown ?? '').split('\n')) {
    if (!fence) {
      const open = line.match(ONLY_OPEN)
      if (open) {
        if (block) throw new UserError('<Only> binnen een ander <Only>-blok kan niet.')
        block = { keep: keeps(open[1]) }
        continue
      }
      if (block && ONLY_CLOSE.test(line)) {
        block = null
        continue
      }
    }
    const next = nextFence(line, fence)
    const code = fence || next
    fence = next
    if (block && !block.keep) continue
    if (code) {
      out.push(line)
      continue
    }
    const kept = withoutInlineCode(line, text => {
      const rest = text.replace(ONLY_INLINE, (_, names, inner) => keeps(names) ? inner : '')
      // Een <Only> die hier nog staat, is niet herkend: dan zou de tekst bij
      // elke variant komen. Liever een fout.
      if (/<\/?only\b/i.test(rest)) throw new UserError(`<Only> niet herkend in "${line.trim()}". Een blok: <Only iot> en </Only> elk op een eigen regel. In een zin: <Only iot>tekst</Only> op één regel. Met een hoofdletter O.`)
      return rest
    })
    out.push(kept)
  }
  if (block) throw new UserError('Een <Only>-blok zonder </Only>.')
  return out.join('\n')
}

// Meldingen zoals op GitHub: een blockquote die begint met [!NOTE], [!TIP],
// [!IMPORTANT], [!WARNING] of [!CAUTION]. Groter dan een <Callout>, voor een
// boodschap die opvalt (opmaak: .markdown-alert in styles/index.css). Zonder
// eigen titel achter de [!…] krijgt de melding een Nederlandse titel; Slidev
// zet er anders het Engelse woord.
export const ALERT_TITLES = { NOTE: 'Opmerking', TIP: 'Tip', IMPORTANT: 'Belangrijk', WARNING: 'Opgelet', CAUTION: 'Gevaar' }
const ALERT_LINE = /^([ \t]*>[ \t]*)\[!(note|tip|important|warning|caution)\][ \t]*$/gim

export function alertTitles(markdown) {
  return outsideCode(markdown, text => text.replace(ALERT_LINE, (_, quote, kind) => {
    const type = kind.toUpperCase()
    return `${quote}[!${type}] ${ALERT_TITLES[type]}`
  }))
}

// <Manim name="paden" /> zonder steps: het aantal stappen komt uit de
// gerenderde animatie (media/paden.json, via stepsOf). Zo klopt het ook nadat
// iemand een stap toevoegt en opnieuw rendert. Een eigen steps blijft.
const MANIM_TAG = new RegExp(`<Manim(${TAG_ATTRS})(/?>)`, 'g')

export function fillManimSteps(markdown, stepsOf) {
  return outsideCode(markdown, text => text.replace(MANIM_TAG, (all, attrs, end) => {
    if (/(?:^|\s)(?::|v-bind:)?steps\s*=/.test(attrs)) return all
    const name = attrs.match(/(?:^|\s)name\s*=\s*(?:"([^"]*)"|'([^']*)')/)
    const steps = name && stepsOf(name[1] ?? name[2])
    return Number.isInteger(steps) && steps > 0 ? `<Manim :steps="${steps}"${attrs}${end}` : all
  }))
}

// Voor de PDF: een slide met een animatie van meer stappen staat er een keer
// per stap in. De kopieën ervoor tonen het einde van stap 1, 2, …
// (:print-step, media/<name>.step-<k>.png); de slide zelf, met de notes,
// toont het eindbeeld. framesOf(name) zegt hoeveel stapbeelden er zijn; een
// animatie zonder stapbeelden komt in `missing` en blijft één pagina. Enkel
// een slide met één animatie (buiten code), niet de eerste.
const NOTE_LINE = /^\s*@@AP_NOTE_\d+@@\s*$/
const STEPS_ATTR = /(?:^|\s):?steps\s*=\s*(?:"(\d+)"|'(\d+)')/

export function expandManimForPdf(markdown, framesOf, missing = new Set()) {
  const text = String(markdown || '')
  if (!text.includes('<Manim')) return text
  const lines = text.split('\n')
  const slides = parseSync(text, 'deck.md').slides
  for (const slide of [...slides].reverse()) {
    if (slide.start === 0 || slide.frontmatter?.hide || slide.frontmatter?.disabled) continue
    const tags = []
    let fence = null
    for (let i = slide.contentStart; i < slide.end; i++) {
      const inCode = fence
      fence = nextFence(lines[i], fence)
      if (inCode || fence) continue
      for (const match of outsideInlineCodeMatches(lines[i], MANIM_TAG)) tags.push({ line: i, match })
    }
    if (tags.length !== 1) continue
    const [{ line, match }] = tags
    const attrs = match[1]
    const name = attrs.match(/(?:^|\s)name\s*=\s*(?:"([^"]*)"|'([^']*)')/)
    const stepsAttr = attrs.match(STEPS_ATTR)
    const steps = stepsAttr ? Number(stepsAttr[1] ?? stepsAttr[2]) : 0
    if (!name || steps < 2) continue
    const frames = Math.min(framesOf(name[1] ?? name[2]), steps - 1)
    if (frames < steps - 1) missing.add(name[1] ?? name[2])
    if (frames < 1) continue

    // Zonder eigen front matter hoort de --- ervoor niet bij de slide.
    const hasFrontmatter = slide.contentStart > slide.start
    const at = hasFrontmatter ? slide.start : slide.start - 1
    const copies = []
    for (let k = 1; k <= frames; k++) {
      const copy = lines.slice(slide.start, slide.end).map((text, j) => {
        if (slide.start + j !== line) return text
        return text.slice(0, match.index) + text.slice(match.index).replace('<Manim', `<Manim :print-step="${k}"`)
      }).filter(text => !NOTE_LINE.test(text))
      copies.push(...(hasFrontmatter ? copy : ['---', ...copy]))
      if (copies.at(-1).trim()) copies.push('')
    }
    lines.splice(at, 0, ...copies)
  }
  return lines.join('\n')
}

// De treffers van `pattern` in een regel, buiten inline code; index in de hele regel.
function outsideInlineCodeMatches(line, pattern) {
  const found = []
  let last = 0
  const scan = (end) => {
    for (const m of line.slice(last, end).matchAll(pattern)) found.push(Object.assign(m, { index: m.index + last }))
  }
  for (const code of line.matchAll(INLINE_CODE)) {
    scan(code.index)
    last = code.index + code[0].length
  }
  scan(line.length)
  return found
}

// Slidev/Vite treats paths like "images/foo.png" inside Markdown/HTML as
// bare imports in some contexts. Prefix local chapter assets with "./" so
// they resolve relative to the deck file that the engine copies into the
// temporary build directory.
const ASSET_FOLDERS = '(?:images|img|media|audio|video|downloads|files)'
const ASSET_PATHS = [
  // Markdown images/links: ![](images/a.png) or [file](downloads/a.pdf)
  [new RegExp(`(\\[[^\\]]*\\]\\()(${ASSET_FOLDERS}\\/[^)\\s]+)`, 'g'), '$1./$2'],
  // HTML attributes: <img src="images/a.png">, <a href='downloads/a.pdf'>
  [new RegExp(`(\\b(?:src|href)=(["']))(${ASSET_FOLDERS}\\/[^"']+)(\\2)`, 'g'), '$1./$3$4'],
  // CSS-style urls in inline styles: url(images/a.png)
  [new RegExp(`url\\((['"]?)(${ASSET_FOLDERS}\\/[^)'"\\s]+)\\1\\)`, 'g'), 'url($1./$2$1)'],
]

export function normalizeRelativeAssetPaths(markdown) {
  return outsideCode(markdown, text => ASSET_PATHS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text))
}

export function injectFrontmatter(source, fm) {
  // The source passed to the engine has already had its original document
  // front matter removed. Always prepend the generated global front matter.
  // This preserves slide-level front matter blocks such as "layout: cover".
  return `---\n${String(fm || '').trim()}\n---\n\n${String(source || '').replace(/^\n+/, '')}`
}

export async function writeNotesHtml({ outFile, deckTitle, courseTitle, notes }) {
  const toc = notes.length
    ? `<nav class="toc"><strong>Inhoud</strong>${notes.map(n => `<a href="#slide-${n.slide}">Slide ${n.slide}</a>`).join('')}</nav>`
    : ''
  const noteSections = notes.length
    ? notes.map(n => `<section class="note" id="slide-${n.slide}"><div class="note-meta"><h2>Slide ${n.slide}</h2><a href="./${n.slide}/" class="slide-link">Open slide ${n.slide}</a></div>${n.html}</section>`).join('\n')
    : '<p>Er zijn geen cursusnotities gevonden voor dit hoofdstuk.</p>'

  const html = `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(deckTitle)} - cursusmateriaal</title>
<style>
:root{--ap-red:#ad0f0a;--ap-dark:#404040;--ap-light:#e7e6e6;--ap-bg:#fff;}
*{box-sizing:border-box;}
html{scroll-behavior:smooth;}
body{font-family:Arial,Helvetica,sans-serif;color:var(--ap-dark);margin:0;background:var(--ap-bg);line-height:1.62;font-size:18px;}
header{background:var(--ap-red);color:white;padding:2.6rem 3rem;background-image:linear-gradient(rgba(173,15,10,.55),rgba(173,15,10,.55)),url('../ap-theme/ap-background.jpg');background-size:cover;background-position:center;}
header h1{margin:0;font-size:2.5rem;line-height:1.06;max-width:980px;}header p{margin:.55rem 0 0;opacity:.94;font-size:1.05rem;}
.wrapper{display:grid;grid-template-columns:minmax(170px,230px) minmax(0,880px);gap:2rem;max-width:1180px;margin:2rem auto 4rem;padding:0 1.2rem;align-items:start;}
.toc{position:sticky;top:1rem;border-left:8px solid var(--ap-red);background:#f7f7f7;padding:.9rem 1rem;display:flex;flex-direction:column;gap:.45rem;font-size:.9rem;}
.toc strong{color:var(--ap-red);text-transform:uppercase;letter-spacing:.04em;font-size:.78rem;margin-bottom:.25rem;}
.note{border-left:8px solid var(--ap-red);background:#f8f8f8;margin:0 0 1.25rem;padding:1.15rem 1.35rem;box-shadow:0 1px 2px rgba(0,0,0,.08);}
.note-meta{display:flex;align-items:center;justify-content:space-between;gap:1rem;border-bottom:1px solid #e1e1e1;padding-bottom:.55rem;margin-bottom:.85rem;}
.note h2{color:var(--ap-red);font-size:.95rem;text-transform:uppercase;letter-spacing:.04em;margin:0;}
a{color:var(--ap-red);text-decoration:none;border-bottom:1px solid rgba(173,15,10,.25);}a:hover{border-bottom-color:currentColor;}
.slide-link{font-size:.82rem;font-weight:700;white-space:nowrap;}
main h1,main h2,main h3{line-height:1.2;}main h1{font-size:1.8rem;color:var(--ap-red);}main h2{font-size:1.45rem;color:var(--ap-red);}main h3{font-size:1.16rem;color:var(--ap-dark);} 
main p{margin:.55rem 0 .8rem;}main li+li{margin-top:.25rem;} code{color:var(--ap-red);} pre{overflow:auto;background:#eee;padding:1rem;border-left:4px solid #ddd;} img{max-width:100%;height:auto;}
@media (max-width:840px){body{font-size:16px;}header{padding:1.8rem 1.2rem;}header h1{font-size:2rem}.wrapper{display:block}.toc{position:relative;margin-bottom:1.2rem}.note-meta{align-items:flex-start;flex-direction:column;}}
@media print{body{font-size:12pt}.toc,.slide-link{display:none}.wrapper{display:block;max-width:none;margin:0;padding:0}.note{break-inside:avoid;background:white;box-shadow:none}.note{border-left:5pt solid var(--ap-red)}}
</style>
</head>
<body>
<header><h1>${escapeHtml(deckTitle)}</h1><p>${escapeHtml(courseTitle || '')} - cursusmateriaal bij de slides</p></header>
<div class="wrapper">${toc}<main>${noteSections}</main></div>
</body>
</html>`
  await fs.writeFile(outFile, html, 'utf8')
}

// De vakpagina: per deck een kaart met foto (of een band in AP-stijl), label,
// titel, datum, de onderdelen (elk een link naar zijn slide) en knoppen naar
// de slides, de PDF en het cursusmateriaal.
export async function writeCourseIndex({ outFile, title, description, author, date, decks }) {
  const withImages = decks.some(deck => deck.image)
  const cards = decks.map((deck) => {
    const href = `./${deck.slug}/`
    const visual = deck.image
      ? `<img src="./${escapeHtml(deck.slug)}/${escapeHtml(deck.image)}" alt="" loading="lazy">`
      : `<span class="band">${escapeHtml(deck.label)}</span>`
    const label = deck.image && deck.label ? `<span class="label">${escapeHtml(deck.label)}</span>` : ''
    const outline = deck.outline?.length
      ? `<ol>${deck.outline.map(part => `<li><a href="${href}${part.slide}/">${escapeHtml(part.title)}</a></li>`).join('')}</ol>`
      : ''
    const buttons = [
      `<a class="button primary" href="${href}">${escapeHtml(deck.open || 'Slides')}</a>`,
      deck.hasPdf ? `<a class="button" href="${href}slides.pdf">PDF</a>` : '',
      deck.hasNotesPage ? `<a class="button" href="${href}notes.html">Cursusmateriaal</a>` : '',
    ].filter(Boolean).join('')
    return `<article>
  <a class="visual" href="${href}" tabindex="-1" aria-hidden="true">${visual}</a>
  <div class="text">
    ${label}
    <h2><a href="${href}">${escapeHtml(deck.title)}</a></h2>
    ${deck.date ? `<p class="date">${escapeHtml(deck.date)}</p>` : ''}
    ${outline}
    <div class="foot"><span class="count">${escapeHtml(deck.count || `${deck.slideCount} slides`)}</span><span class="buttons">${buttons}</span></div>
  </div>
</article>`
  }).join('\n')
  const meta = [author, date].filter(Boolean).map(escapeHtml).join(' · ')
  const html = `<!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${description ? `<meta name="description" content="${escapeHtml(description)}">` : ''}
<link rel="icon" href="./ap-theme/ap-logo-color.png">
<style>
@font-face{font-family:"TeX Gyre Adventor";src:url("./ap-theme/fonts/texgyreadventor-regular.otf")}
@font-face{font-family:"TeX Gyre Adventor";font-weight:700;src:url("./ap-theme/fonts/texgyreadventor-bold.otf")}
@font-face{font-family:"Source Sans Pro";font-weight:600;src:url("./ap-theme/fonts/SourceSansPro-Semibold.otf")}
:root{--ap-red:#ad0f0a;--ap-gray:#404040;--ap-text:#222;--ap-muted:#666;--ap-light:#e7e6e6}
*{box-sizing:border-box}
body{margin:0;font-family:"TeX Gyre Adventor","Century Gothic",Helvetica,sans-serif;color:var(--ap-text);background:#f2f2f2}
a{color:inherit}
header{color:#fff;padding:40px 48px 36px;background:var(--ap-red) url("./ap-theme/ap-background.jpg") center/cover}
h1,h2,.band{font-family:"Source Sans Pro",Helvetica,sans-serif;font-weight:600;text-transform:uppercase}
h1{margin:0;font-size:44px;line-height:1.05}
header p{margin:10px 0 0;font-size:17px;max-width:820px;opacity:.95}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:24px;max-width:1360px;margin:32px auto;padding:0 32px}
article{display:flex;flex-direction:column;background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 4px 16px rgba(0,0,0,.07)}
article:hover{outline:3px solid var(--ap-red)}
.visual{display:block;text-decoration:none;height:${withImages ? 170 : 110}px;background:var(--ap-red) url("./ap-theme/ap-background.jpg") center/cover}
.visual img{display:block;width:100%;height:100%;object-fit:cover;background:var(--ap-light)}
.band{display:flex;align-items:flex-end;height:100%;padding:14px 22px;color:#fff;font-size:32px;line-height:1}
.text{display:flex;flex-direction:column;flex:1;padding:16px 22px 18px}
.label{font-size:13px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--ap-red)}
h2{margin:2px 0 4px;font-size:24px;line-height:1.15;color:var(--ap-gray);text-transform:none}
h2 a{text-decoration:none}h2 a:hover{color:var(--ap-red)}
.date{margin:0 0 6px;font-size:15px;font-weight:700;color:var(--ap-gray)}
ol{list-style:none;counter-reset:part;margin:6px 0 12px;padding:0;font-size:15px;line-height:1.45}
li{counter-increment:part;display:flex;gap:8px}
li::before{content:counter(part);min-width:1.1em;font-weight:700;color:var(--ap-red)}
li a{text-decoration:none}li a:hover{color:var(--ap-red);text-decoration:underline}
.foot{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:auto;padding-top:8px}
.count{font-size:13px;color:var(--ap-muted)}
.buttons{display:flex;gap:6px;flex-wrap:wrap}
.button{font-size:14px;font-weight:700;text-decoration:none;padding:5px 12px;border-radius:5px;border:2px solid var(--ap-red);color:var(--ap-red)}
.button.primary{background:var(--ap-red);color:#fff}
.button:hover{background:var(--ap-red);color:#fff}
@media (max-width:640px){header{padding:28px 20px}h1{font-size:32px}main{padding:0 16px;margin:20px auto}}
</style>
</head>
<body>
<header><h1>${escapeHtml(title)}</h1>${description ? `<p>${escapeHtml(description)}</p>` : ''}${meta ? `<p>${meta}</p>` : ''}</header>
<main>
${cards}
</main>
</body>
</html>
`
  await fs.writeFile(outFile, html, 'utf8')
}

function escapeHtml(value) {
  return String(value || '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
}
