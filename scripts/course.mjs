// Shared by build-course.mjs and preview-course.mjs: finding the decks of a
// course repo and turning one deck into the Markdown file Slidev builds.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import fs from 'node:fs/promises'
import path from 'node:path'
import YAML from 'yaml'
import fg from 'fast-glob'
import fse from 'fs-extra'
import { parseSync } from '@slidev/parser'
import {
  md,
  engineRoot,
  checkEngineVersion,
  copyIfExists,
  readTextIfExists,
  slugify,
  splitFrontmatter,
  normalizeRelativeAssetPaths,
  normalizeCodeLanguages,
  blankLinesInComponents,
  markdownImages,
  keyboardKeys,
  alertTitles,
  expandManimForPdf,
  fillManimSteps,
  injectFrontmatter,
  nextFence,
  collapseBlankLines,
  variantList,
  variantBlocks,
  writeViteConfig,
  UserError,
} from './lib.mjs'
import { inOutline } from '../theme/utils/outline.mjs'

// Front matter keys that only steer the engine; they never reach Slidev.
const BUILD_KEYS = ['slug', 'order', 'notesMode', 'titlePage', 'draft', 'image', 'label', 'only']

// A deck in slides/<naam>/index.md takes its slug from the folder. In order of
// preference: one folder has one deck, other .md files there are just files.
const FOLDER_ENTRY_NAMES = ['index', '_index', 'slides', 'readme']

const NOTES_MODES = ['external', 'presenter', 'inline']

// De map van een vak in .slidev-work: de naam van het vak plus een stukje
// hash van zijn pad, zodat twee vakken met dezelfde naam niet botsen.
export function courseWorkName(config) {
  const hash = createHash('sha1').update(path.resolve(config.courseDir)).digest('hex').slice(0, 6)
  return `${slugify(config.courseTitle || path.basename(config.courseDir))}-${hash}`
}

// Mappen van de vakrepo die voor elk deck meegaan (Slidev leest ze naast het deck).
export const COURSE_DIRS = ['public', 'components', 'snippets', 'layouts', 'styles', 'setup']

// includeDrafts: ook decks met `draft: true` (voor de preview).
// variant: welke variant (zie variantsOf); standaard de eerste.
export async function loadCourse(courseDir, { includeDrafts = false, variant } = {}) {
  if (!existsSync(courseDir) || !statSync(courseDir).isDirectory())
    throw new UserError(`De vakrepo ${courseDir} bestaat niet. Geef het pad met --course.`)
  const raw = await readTextIfExists(path.join(courseDir, 'course.yml'))
  const course = raw ? yamlObject(raw, 'course.yml') : {}
  checkEngineVersion(course.engine)
  const variants = variantsOf(course)
  const chosen = variant ? variants.find(v => v.name === variant) : variants[0]
  if (variant && !chosen)
    throw new UserError(variants.length ? `Geen variant ${variant}. Varianten van dit vak: ${variants.map(v => v.name).join(', ')}` : `Dit vak heeft geen varianten (variants: in course.yml), dus ook geen ${variant}.`)
  const parsed = withVariant(course, chosen)
  const checkOnly = onlyChecker(variants)
  if (parsed.notesMode) normalizeNotesMode(parsed.notesMode, 'course.yml')

  // course.yml is optional. Prefer metadata in each slide deck's Markdown front matter.
  // When no decks are listed in course.yml, every deck under slides/ is found.
  let decks = Array.isArray(parsed.decks) && parsed.decks.length ? parsed.decks : []
  if (!decks.length) {
    if (!existsSync(path.join(courseDir, 'slides')))
      throw new UserError(`Geen map slides/ in ${courseDir}. Zet elk deck in slides/<naam>/index.md (zie examples/course-repo).`)
    decks = findDeckFiles(await fg('slides/**/*.md', { cwd: courseDir })).map(file => ({ file }))
  }

  const normalized = []
  let skippedDrafts = 0
  for (const [index, deck] of decks.entries()) {
    const file = deck.file
    if (!file) throw new UserError('course.yml: elk deck onder decks: heeft een file: nodig (bv. file: slides/les01/index.md).')
    const absolute = path.resolve(courseDir, file)
    if (!existsSync(absolute)) throw new UserError(`course.yml noemt ${file}, maar dat bestand bestaat niet.`)
    const { frontmatter, body } = splitFrontmatter(await fs.readFile(absolute, 'utf8'))
    const fm = yamlObject(frontmatter, file)

    const draft = fm.draft === true || deck.draft === true
    if (draft && !includeDrafts) {
      skippedDrafts++
      continue
    }
    const only = deck.only ?? fm.only
    if (only !== undefined && !checkOnly(variantList(only), file).includes(chosen?.name)) continue

    const name = path.basename(file, '.md')
    const defaultSlug = isFolderEntry(file) ? path.basename(path.dirname(absolute)) : name
    const notesMode = deck.notesMode || fm.notesMode
    if (notesMode) normalizeNotesMode(notesMode, file)
    const ownDate = deck.date || fm.date || ''

    normalized.push({
      ...deck,
      file,
      absolute,
      draft,
      frontmatterObject: fm,
      title: String(deck.title || fm.title || firstHeading(body) || defaultSlug),
      course: deck.course || fm.course || parsed.course || parsed.title || '',
      slug: slugify(deck.slug || fm.slug || defaultSlug),
      order: numberOrDefault(deck.order ?? fm.order, index),
      author: deck.author || fm.author || parsed.author || '',
      date: ownDate || parsed.date || '',
      ownDate,
      notesMode,
      titlePage: deck.titlePage ?? fm.titlePage,
    })
  }

  normalized.sort((a, b) => a.order - b.order || a.file.localeCompare(b.file))

  const slugs = new Map()
  for (const deck of normalized) {
    if (slugs.has(deck.slug)) throw new UserError(`Twee decks met dezelfde slug "${deck.slug}": ${slugs.get(deck.slug)} en ${deck.file}. Zet een eigen slug in de front matter.`)
    slugs.set(deck.slug, deck.file)
  }

  if (!normalized.length) {
    throw new UserError(`Geen decks gevonden in ${path.join(courseDir, 'slides')}${skippedDrafts ? ` (${skippedDrafts} met draft: true tellen niet mee)` : ''}. Zet elk deck in slides/<naam>/index.md.`)
  }

  numberDecks(normalized, parsed.numbering)

  const firstDeck = normalized[0]
  const title = parsed.title || parsed.course || firstDeck.course || path.basename(courseDir)
  const date = parsed.date || firstDeck.date || ''
  const author = parsed.author || firstDeck.author || ''
  // Een deck zonder eigen vak, auteur of datum krijgt die van het vak.
  for (const deck of normalized) {
    deck.course ||= title
    deck.author ||= author
    deck.date ||= date
  }
  return {
    courseDir,
    title,
    description: parsed.description || '',
    date,
    author,
    notesMode: parsed.notesMode || 'external',
    titlePage: parsed.titlePage ?? true,
    // Extra Slidev headmatter for every deck of this course (aspectRatio, aiLabel, ...).
    headmatter: parsed.headmatter && typeof parsed.headmatter === 'object' ? parsed.headmatter : {},
    decks: normalized,
    // Het vak zelf, zonder de variant: voor de keuzepagina.
    courseTitle: course.title || course.course || title,
    courseDescription: course.description || '',
    variant: chosen?.name || '',
    variants,
    checkOnly,
  }
}

// Varianten van een vak: hetzelfde vak voor twee richtingen, of een basis- en
// een verdiepingsvak. In course.yml:
//
//   variants:
//     iot:
//       label: Graduaat IoT
//     snb:
//       label: Graduaat SNB
//
// Elke variant wordt een eigen site, met de lessen die bij haar horen. Wat
// onder een variant staat (title, description, headmatter, …) vervangt dat van
// het vak; zonder eigen title is het "<titel van het vak> (<label>)".
function variantsOf(parsed) {
  const list = parsed.variants
  if (list === undefined) return []
  if (!list || typeof list !== 'object' || Array.isArray(list) || !Object.keys(list).length)
    throw new UserError('course.yml: variants: is een lijst van namen, elk met eventueel label: en title: (zie de README).')
  return Object.entries(list).map(([name, settings]) => {
    if (!/^[a-z0-9-]+$/.test(name)) throw new UserError(`course.yml: de variant "${name}" mag enkel kleine letters, cijfers en - bevatten (ze komt in de URL).`)
    const own = settings && typeof settings === 'object' ? settings : {}
    return { ...own, name, label: String(own.label || name.toUpperCase()) }
  })
}

function withVariant(parsed, variant) {
  const { variants: _, ...course } = parsed
  if (!variant) return course
  const { name: _name, label, ...own } = variant
  return {
    ...course,
    ...own,
    title: own.title || `${course.title || course.course || ''} (${label})`.trim(),
    headmatter: { ...course.headmatter, ...own.headmatter },
  }
}

// Kijkt de namen achter only: na: elke naam moet een variant van het vak zijn.
function onlyChecker(variants) {
  const names = variants.map(v => v.name)
  return (list, where) => {
    const unknown = list.filter(name => !names.includes(name))
    if (unknown.length)
      throw new UserError(names.length ? `${where}: ${unknown.join(', ')} is geen variant van dit vak (varianten: ${names.join(', ')}).` : `${where}: only: of <Only> werkt enkel als course.yml varianten heeft (variants:).`)
    return list
  }
}

// Wat niet bij de gekozen variant hoort, gaat eruit: slides met `only:` in hun
// front matter en stukken tussen <Only …> en </Only> (zie variantBlocks).
function keepVariant(markdown, config, file) {
  const where = path.basename(file)
  let text = markdown.replace(/^\s*\n/, '')
  if (/^only\s*:/m.test(text)) {
    const lines = text.split('\n')
    const slides = parseSync(text, file).slides.filter(slide => slide.frontmatter?.only !== undefined)
    for (const slide of slides.reverse()) {
      if (!config.checkOnly(variantList(slide.frontmatter.only), where).includes(config.variant))
        lines.splice(slide.start, slide.end - slide.start)
    }
    // Viel de eerste slide weg, dan begint de tekst met een --- zonder front
    // matter: die hoort er dan niet meer.
    text = lines.join('\n').replace(/^\s*---[ \t]*\n(?=[ \t]*\n)/, '')
  }
  return variantBlocks(text, config.variant, names => config.checkOnly(names, where))
}

// Copies everything Slidev needs for one deck into workDir, which becomes the
// Slidev project root (Slidev serves public/, components/, ... next to the
// entry file): the course-wide folders and the deck's folder. The theme's
// images are bundled by Vite; ap-theme/ (favicon, background of the course
// pages) lives once in the root of the built site, so only a preview, which
// has no site root, gets its own copy.
export async function prepareDeckWorkdir({ config, deck, workDir, themeAssets = false }) {
  const { courseDir } = config
  await fse.emptyDir(workDir)
  await fse.ensureDir(path.join(workDir, 'public'))
  await writeViteConfig(workDir)

  if (themeAssets) await copyIfExists(path.join(engineRoot, 'theme', 'assets'), path.join(workDir, 'public', 'ap-theme'))
  for (const dir of COURSE_DIRS) {
    await copyIfExists(path.join(courseDir, dir), path.join(workDir, dir))
  }
  await syncDeckAssets({ deck, workDir })
}

export function deckEntry(deck, workDir) {
  return path.join(workDir, path.basename(deck.file))
}

// The deck's folder is copied next to the entry (for Markdown images, which
// Vite bundles) and into public/ (so <ApImage src="images/x.png"> and
// notes.html find the same files next to the built deck).
async function syncDeckAssets({ deck, workDir }) {
  const sourceDir = path.dirname(deck.absolute)
  // The deck itself is written separately by renderDeck(); copying the raw
  // file over it would briefly show the unprocessed Markdown in a preview.
  // A flat deck (slides/h01.md) shares its folder with the folders of other
  // decks (slides/les02/index.md): those stay out.
  const ownFolder = isFolderEntry(deck.file)
  const keep = src => src !== deck.absolute && (ownFolder || src === sourceDir || !isDeckFolder(src))
  await fse.copy(sourceDir, workDir, { overwrite: true, filter: keep })
  await fse.copy(sourceDir, path.join(workDir, 'public'), { overwrite: true, filter: src => keep(src) && !src.endsWith('.md') })
}

// One changed file of the deck's folder (for the preview), or its removal.
export async function syncDeckFile({ deck, workDir, file }) {
  const sourceDir = path.dirname(deck.absolute)
  const relative = path.relative(sourceDir, file)
  const top = path.join(sourceDir, relative.split(path.sep)[0])
  if (!isFolderEntry(deck.file) && top !== file && existsSync(top) && isDeckFolder(top)) return
  await mirrorFile(file, [path.join(workDir, relative), path.join(workDir, 'public', relative)])
}

// Eén gewijzigd bestand van een vakbrede map (COURSE_DIRS), voor de preview.
export function syncCourseFile({ config, workDir, dir, name }) {
  return mirrorFile(path.join(config.courseDir, dir, name), [path.join(workDir, dir, name)])
}

// Kopieert een gewijzigd bestand naar zijn plaats(en) in de werkmap, of wist
// het daar als het weg is. Mappen volgen vanzelf met hun bestanden.
async function mirrorFile(file, targets) {
  try {
    if (!existsSync(file)) await Promise.all(targets.map(t => fse.remove(t)))
    else if (statSync(file).isFile()) await Promise.all(targets.map(t => fse.copy(file, t, { overwrite: true })))
  }
  catch (err) {
    // Een editor bewaart soms via een tijdelijk bestand dat meteen weer weg
    // is; de volgende melding van fs.watch kopieert het echte bestand.
    if (err.code !== 'ENOENT') throw err
  }
}

function isFolderEntry(file) {
  return FOLDER_ENTRY_NAMES.includes(path.basename(file, '.md').toLowerCase())
}

// Elk slides/**/*.md is een deck, behalve slides/README.md en andere
// .md-bestanden in (of onder) een deckmap: slides/les02/opdracht.md hoort bij
// het deck les02. Heeft een
// map meer dan één ingang (index.md én README.md), dan telt de eerste uit
// FOLDER_ENTRY_NAMES.
export function findDeckFiles(files) {
  const posix = files.map(f => f.split(path.sep).join('/')).sort()
  const entryOf = new Map()
  for (const name of FOLDER_ENTRY_NAMES) {
    for (const file of posix) {
      const dir = path.posix.dirname(file)
      if (dir !== 'slides' && path.posix.basename(file, '.md').toLowerCase() === name && !entryOf.has(dir)) entryOf.set(dir, file)
    }
  }
  return posix.filter((file) => {
    const dir = path.posix.dirname(file)
    if (dir === 'slides' && path.posix.basename(file).toLowerCase() === 'readme.md') return false // uitleg, geen deck
    if (entryOf.has(dir)) return entryOf.get(dir) === file
    // onder een deckmap (slides/les02/extra/x.md) is het geen deck
    for (let d = path.posix.dirname(dir); d !== 'slides' && d !== '.'; d = path.posix.dirname(d))
      if (entryOf.has(d)) return false
    return true
  })
}

function isDeckFolder(dir) {
  return statSync(dir).isDirectory() && FOLDER_ENTRY_NAMES.some(name => existsSync(path.join(dir, `${name}.md`)))
}

// Turns the author's Markdown into the Markdown file Slidev builds: AP title
// page, headmatter, notes in the requested mode. Returns the generated text,
// the notes per (visible) slide number and the number of visible slides.
// base = URL of the deck, siteBase = URL of the course pages (ap-theme/).
export async function renderDeck({ config, deck, base, siteBase = base, notesMode: notesModeOverride, pdf = true }) {
  const notesMode = normalizeNotesMode(notesModeOverride || deck.notesMode || config.notesMode)
  const { body: source } = splitFrontmatter(await fs.readFile(deck.absolute, 'utf8'))
  const keeps = (only, where) => config.checkOnly(variantList(only), where).includes(config.variant)
  const body = keepVariant(await inlineImports(source, deck.absolute, [deck.absolute], keeps), config, deck.absolute)
  const extracted = extractNotes(body)
  let content = extracted.text

  const addTitlePage = (deck.titlePage ?? config.titlePage) !== false
  let firstSlide = {}
  if (addTitlePage) {
    // Notes before the first slide belong to the generated title page.
    const lead = content.match(/^\s*((?:@@AP_NOTE_\d+@@\s*)+)/)
    let titlePage = makeTitlePage(deck)
    if (lead) {
      titlePage += `\n\n${lead[1].trim()}`
      content = content.slice(lead[0].length)
    }
    content = appendBodyAfterTitlePage(titlePage, content)
  }
  else {
    // Zonder titelblad is de front matter van de eerste slide (---
    // layout: section ---) die van het document: anders maakt Slidev er een
    // lege eerste slide van.
    const lead = splitFrontmatter(content.replace(/^\s+/, ''))
    const parsed = lead.frontmatter ? yamlObject(lead.frontmatter) : null
    if (parsed) {
      firstSlide = parsed
      content = lead.body
    }
  }

  const hasNotesPage = notesMode !== 'presenter' && extracted.notes.length > 0
  const headmatterFor = exportPdf => buildHeadmatter(config, deck, {
    addTitlePage,
    firstSlide,
    pdfUrl: pdf ? `${base}slides.pdf` : '',
    exportPdf,
    notesUrl: hasNotesPage ? `${base}notes.html` : '',
    faviconUrl: `${siteBase}ap-theme/ap-logo-color.png`,
  })

  const unknownLanguages = new Set()
  const deckDir = path.dirname(deck.absolute)
  let markdown = markdownImages(content, firstSlide.layout)
  markdown = blankLinesInComponents(markdown)
  markdown = keyboardKeys(markdown)
  markdown = alertTitles(markdown)
  markdown = fillManimSteps(markdown, name => manimSteps(deckDir, name))
  markdown = normalizeRelativeAssetPaths(markdown)
  markdown = normalizeCodeLanguages(markdown, unknownLanguages)
  // De PDF: elke stap van een animatie een pagina. Is dat anders dan de
  // website, dan bouwt build-course de PDF apart (pdfMarkdown).
  const missingFrames = new Set()
  const pdfBody = pdf ? expandManimForPdf(markdown, name => manimFrames(deckDir, name), missingFrames) : markdown
  const separatePdf = pdfBody !== markdown
  const notes = extracted.notes.map(keyboardKeys)
  const pdfPlaced = separatePdf ? placeNotes(injectFrontmatter(pdfBody, headmatterFor(true)), notes, notesMode) : null
  markdown = injectFrontmatter(markdown, headmatterFor(pdf && !separatePdf))
  if (missingFrames.size)
    console.warn(`[engine] ${deck.slug}: animatie ${[...missingFrames].join(', ')} heeft geen stapbeelden, de PDF toont enkel het eindbeeld. Maak ze met: npm run manim -- manim/${deck.slug}/<naam>.py --frames-only`)
  if (unknownLanguages.size)
    console.warn(`[engine] ${deck.slug}: codeblok in een taal die Shiki niet kent (${[...unknownLanguages].join(', ')}), getoond als gewone tekst`)
  const placed = placeNotes(markdown, notes, notesMode)
  const outline = outlineOf(placed.markdown, [deck.course, deck.title])
  return {
    ...placed,
    outline,
    notesMode,
    hasNotesPage,
    // Enkel als de PDF andere slides heeft dan de website; anders exporteert
    // de build van de website zelf de PDF.
    pdfMarkdown: pdfPlaced?.markdown,
    pdfPages: pdf ? (pdfPlaced ?? placed).slideCount : 0,
  }
}

// Hoeveel stapbeelden een animatie heeft (media/<name>.step-1.png, -2, …).
function manimFrames(deckDir, name) {
  let k = 0
  while (existsSync(path.join(deckDir, 'media', `${name}.step-${k + 1}.png`))) k++
  return k
}

// Het aantal stappen van een gerenderde manim-animatie (media/<name>.json),
// of undefined als ze er (nog) niet is.
function manimSteps(deckDir, name) {
  try {
    return JSON.parse(readFileSync(path.join(deckDir, 'media', `${name}.json`), 'utf8')).steps
  }
  catch {
    return undefined
  }
}

// Een slide met enkel `src: talstelsels.md` in zijn front matter haalt de
// slides van dat bestand binnen, zoals in Slidev: zo bestaat een les uit één
// bestand per onderwerp. Hier, vóór alles, zodat notes, tussentitels en
// componenten ook in die bestanden werken. De andere velden van de slide
// (layout: …) gaan naar de eerste binnengehaalde slide; wat er onder de front
// matter staat, telt niet (ook zo in Slidev). Paden vanuit het bestand zelf.
// keeps(only, where): hoort een src-slide met only: bij deze variant? Dan
// geldt only: voor alle slides uit dat bestand (niet enkel de eerste).
export async function inlineImports(markdown, file, chain = [file], keeps) {
  if (!/^src\s*:/m.test(markdown)) return markdown
  const text = markdown.replace(/^\s*\n/, '')
  const lines = text.split('\n')
  const imports = parseSync(text, file).slides.filter(slide => slide.frontmatter?.src)
  let removedFirst = false
  for (const slide of imports.reverse()) {
    const { src, ...rest } = slide.frontmatter
    const name = String(src)
    const where = `${path.basename(file)}, src: ${name}`
    if (keeps && rest.only !== undefined) {
      const keep = keeps(rest.only, where)
      delete rest.only
      if (!keep) {
        lines.splice(slide.start, slide.end - slide.start)
        removedFirst ||= slide.start === 0
        continue
      }
    }
    if (name.includes('#'))
      throw new UserError(`${where}: een deel van een bestand (#…) kan niet; zet die slides in een eigen bestand.`)
    const absolute = path.resolve(path.dirname(file), name.replace(/^\//, ''))
    if (!existsSync(absolute))
      throw new UserError(`${where}: ${path.relative(path.dirname(file), absolute)} bestaat niet (het pad is vanuit ${path.basename(file)}).`)
    if (chain.includes(absolute))
      throw new UserError(`${where}: haalt zichzelf binnen (${[...chain, absolute].map(f => path.basename(f)).join(' → ')}).`)

    const imported = (await fs.readFile(absolute, 'utf8')).replace(/^﻿/, '').replace(/\r\n?/g, '\n')
    const { frontmatter, body } = splitFrontmatter(await inlineImports(imported, absolute, [...chain, absolute], keeps))
    const own = frontmatter ? yamlObject(frontmatter, path.relative(path.dirname(file), absolute)) : {}
    const merged = { ...own, ...rest }
    // Een gewone slide begint met --- en een lege regel; de eerste slide van
    // het deck zonder front matter met niets (anders lijkt de rest front matter).
    const head = Object.keys(merged).length ? `---\n${YAML.stringify(merged).trim()}\n---\n\n` : slide.start ? '---\n\n' : ''
    lines.splice(slide.start, slide.end - slide.start, ...`${head}${body.trim()}\n`.split('\n'))
  }
  // Viel de eerste slide weg, dan geen --- zonder front matter vooraan.
  return removedFirst ? lines.join('\n').replace(/^\s*---[ \t]*\n(?=[ \t]*\n)/, '') : lines.join('\n')
}

// De onderdelen van een deck voor de vakpagina: de tussentitels (layout:
// section), met het nummer van hun slide. De # van een tussentitel, of de ##
// als er geen # is of als die enkel de naam van het vak of deck herhaalt
// ("# Netwerken IoT / ## ARP"). Pauzes, "Vragen?", een deeltitel binnen een
// onderwerp (layout: subsection) en `outline: false` tellen niet mee.
export function outlineOf(markdown, skip = []) {
  const same = new Set(skip.filter(Boolean).map(t => plainText(t).toLowerCase()))
  const outline = []
  let visible = 0
  for (const slide of parseSync(markdown, 'deck.md').slides) {
    if (isHidden(slide)) continue
    visible++
    if (slide.frontmatter?.layout !== 'section' || slide.frontmatter.outline === false) continue
    const heading = level => plainText(slide.content.match(new RegExp(`^${level}[ \\t]+(.+)$`, 'm'))?.[1] || '')
    let title = heading('#')
    if (!title || same.has(title.toLowerCase())) title = heading('##') || title
    if (!inOutline(title) || outline.at(-1)?.title === title) continue
    outline.push({ title, slide: visible })
  }
  return outline
}

// Een slide met `hide: true` of `disabled: true` telt niet mee in de nummering.
function isHidden(slide) {
  return Boolean(slide.frontmatter?.disabled || slide.frontmatter?.hide)
}

function plainText(text) {
  return String(text)
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Wat de vakpagina over een deck toont, naast de onderdelen: een label ("Les 2",
// uit `label:` of uit een titel als "Les 2 — MQTT"), de titel zonder dat label,
// een eigen datum (niet die van het vak) en een foto (`image:`, naast het deck).
export function overviewOf(deck) {
  const fm = deck.frontmatterObject || {}
  let label = deck.label ?? fm.label ?? deck.numberLabel
  let title = deck.title
  if (deck.numberLabel && label === deck.numberLabel) title = title.slice(label.length).replace(/^\s*:\s*/, '')
  else if (label === undefined) {
    const dash = title.match(/^(.{1,25}?)\s+[—–]\s+(.+)$/)
    const numbered = title.match(/^((?:les|hoofdstuk|week|labo|deel|module|sessie|dag|h)\s*\d+\w*)\s*[:—–-]\s+(.+)$/i)
    const split = numbered || (dash && dash[1].split(/\s+/).length <= 3 ? dash : null)
    if (split) [, label, title] = split
  }
  else if (label) {
    const prefix = new RegExp(`^${String(label).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:—–-]\\s+`, 'i')
    title = title.replace(prefix, '')
  }
  title = title.charAt(0).toUpperCase() + title.slice(1)

  let image = deck.image ?? fm.image
  if (image && !/^(?:[a-z]+:)?\/\//i.test(image)) {
    image = String(image).replace(/^\.?\//, '')
    if (!existsSync(path.resolve(path.dirname(deck.absolute), image))) {
      console.warn(`[engine] ${deck.slug}: image ${image} bestaat niet (naast ${deck.file}); de vakpagina toont geen foto`)
      image = ''
    }
  }
  return {
    label: label ? String(label) : '',
    title,
    date: String(deck.ownDate || ''),
    image: image || '',
  }
}

export function normalizeNotesMode(value, source = '--notes-mode') {
  const mode = String(value || 'external').toLowerCase().trim()
  if (NOTES_MODES.includes(mode)) return mode
  throw new UserError(`${source}: notesMode "${value}" bestaat niet. Kies external, presenter of inline.`)
}

// Replaces every note block by a placeholder line, so the slide it belongs to
// can be looked up later with Slidev's own parser.
export function extractNotes(markdown) {
  const notes = []
  const placeholder = (inner) => {
    notes.push(inner.trim())
    return `@@AP_NOTE_${notes.length - 1}@@`
  }
  // :::notes … ::: regel per regel: een codeblok in een note hoort bij de note,
  // en een :::notes in een codevoorbeeld is geen note.
  const out = []
  let fence = null
  let note = null
  for (const line of String(markdown || '').split('\n')) {
    fence = nextFence(line, fence)
    if (!fence && note === null && /^:::\s*notes\s*$/.test(line)) {
      note = []
      continue
    }
    if (!fence && note !== null && /^:::\s*$/.test(line)) {
      out.push('', placeholder(note.join('\n')), '')
      note = null
      continue
    }
    if (note !== null) note.push(line)
    else out.push(line)
  }
  if (note !== null) out.push(':::notes', ...note) // niet afgesloten: laten staan zoals het was
  return { text: out.join('\n'), notes }
}

function placeNotes(markdown, notes, notesMode) {
  const lines = markdown.split('\n')
  const { slides } = parseSync(markdown, 'deck.md')
  const appendAfter = new Map()
  const collected = []
  let visible = 0

  for (const slide of slides) {
    const hidden = isHidden(slide)
    if (!hidden) visible++
    const ids = []
    // Without other content the note goes right after the slide's front
    // matter (or separator); never inside the front matter itself.
    let lastContentLine = slide.contentStart - 1
    for (let i = slide.contentStart; i < slide.end; i++) {
      const match = lines[i].trim().match(/^@@AP_NOTE_(\d+)@@$/)
      if (match) {
        const id = Number(match[1])
        ids.push(id)
        lines[i] = notesMode === 'inline' ? renderNoteHtml(notes[id]) : null
        if (notesMode === 'inline') lastContentLine = i
      }
      else if (lines[i].trim()) lastContentLine = i
    }
    if (!ids.length) continue

    const noteMarkdown = ids.map(id => notes[id]).join('\n\n')
    if (!hidden) collected.push({ slide: visible, markdown: noteMarkdown, html: md.render(noteMarkdown) })
    // Slidev only reads a comment at the very end of a slide as its note.
    if (notesMode === 'presenter') appendAfter.set(lastContentLine, `\n<!--\n${noteMarkdown.replace(/-->/g, '→')}\n-->`)
  }

  const out = []
  lines.forEach((line, i) => {
    if (line !== null) out.push(line)
    if (appendAfter.has(i)) out.push(appendAfter.get(i))
  })
  return {
    markdown: collapseBlankLines(out.join('\n')),
    notes: collected,
    slideCount: visible,
  }
}

function renderNoteHtml(noteMarkdown) {
  const html = md.render(noteMarkdown.trim())
  return `<div class="ap-course-note">\n<div class="ap-course-note__title">Cursusmateriaal</div>\n<div class="ap-course-note__body">\n${html}\n</div>\n</div>`
}

// exportPdf: `slidev build` exporteert zelf de PDF (download: true) naar
// <out>/slides.pdf, vanaf de gebouwde site. Anders is download de URL van de
// PDF: de knop in Slidev wijst ernaar, maar de build exporteert niets.
function buildHeadmatter(config, deck, { addTitlePage, firstSlide = {}, pdfUrl, exportPdf = false, notesUrl, faviconUrl }) {
  const base = {
    theme: 'slidev-theme-ap',
    title: deck.title,
    titleTemplate: deck.course !== deck.title ? `%s – ${deck.course}` : '%s',
    course: deck.course,
    chapter: deck.title,
    apDate: deck.date,
    author: deck.author,
    favicon: faviconUrl,
    download: pdfUrl || false,
    apPdf: pdfUrl,
    apNotes: notesUrl,
    drawings: { persist: false },
    // Tekst op de slides selecteren en kopiëren (een commando, een URL):
    // Slidev zet dat standaard uit. Een vak kan het uitzetten met
    // headmatter: { selectable: false } in course.yml.
    selectable: true,
    defaults: { layout: 'default' },
  }

  // Original Markdown front matter wins for normal Slidev options,
  // but build-only keys are removed so they do not leak into Slidev config.
  const original = { ...deck.frontmatterObject }
  for (const key of BUILD_KEYS) delete original[key]
  // De titel van het deck zelf: die kan uit course.yml komen of genummerd zijn.
  delete original.title

  const merged = stripEmpty({ ...base, ...config.headmatter, ...original, ...firstSlide })

  // When the AP title page is generated, it is the first Slidev slide.
  // Its layout must therefore live in the document front matter.
  // Adding a separate `--- layout: cover ---` block before the first slide
  // creates an empty slide in Slidev's build/PDF output.
  if (addTitlePage) merged.layout = 'cover'
  if (pdfUrl) {
    merged.download = exportPdf ? true : pdfUrl
    merged.exportFilename = 'slides'
  }

  return YAML.stringify(merged).trim()
}

function makeTitlePage(deck) {
  const esc = (v) => String(v || '').replace(/</g, '&lt;').replace(/>/g, '&gt;')

  // Zoals de titelslide van de reveal-decks: vak, les, auteur. HTML i.p.v.
  // Markdown-koppen, zodat er nooit een losse '#' in de PDF belandt.
  return [
    deck.course ? `<h1>${esc(deck.course)}</h1>` : '',
    deck.title ? `<h2>${esc(deck.title)}</h2>` : '',
    deck.author ? `<p>${esc(deck.author)}</p>` : '',
  ].filter(Boolean).join('\n')
}

function appendBodyAfterTitlePage(titlePage, body) {
  const trimmedBody = String(body || '').trimStart()
  if (!trimmedBody) return titlePage
  const separator = trimmedBody.startsWith('---') ? '\n\n' : '\n\n---\n\n'
  return `${titlePage}${separator}${trimmedBody}`
}

function stripEmpty(value) {
  return Object.fromEntries(Object.entries(value).filter(([, val]) => val !== undefined && val !== null && val !== ''))
}

// Een YAML-object, of null als de tekst geen (geldig) object is. Met `file`
// is ongeldige YAML een fout voor de gebruiker (en geen object een leeg object).
function yamlObject(text, file) {
  try {
    const parsed = YAML.parse(text)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  }
  catch (err) {
    if (file) throw new UserError(`Ongeldige YAML in ${file}: ${err.message.split('\n')[0]}\nTip: een waarde met een dubbelpunt tussen aanhalingstekens, bv. title: "Les 2: MQTT".`)
  }
  return file ? {} : null
}

function firstHeading(markdown) {
  return String(markdown || '').match(/^#\s+(.+?)\s*$/m)?.[1]?.trim()
}

// numbering: Les in course.yml: de engine nummert de lessen zelf, "Les 1: …",
// "Les 2: …", in de volgorde van order. Per variant, dus een les die één
// richting niet heeft, schuift de nummers niet op. Een deck met een label
// (Extra, Voorbeeld) of in draft krijgt geen nummer. Een nummer dat al in de
// titel staat ("Les 3: Linux"), wordt vervangen.
export function numberDecks(decks, numbering) {
  if (!numbering) return
  const word = numbering === true ? 'Les' : String(numbering).trim()
  const existing = new RegExp(`^${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\d+\\w*\\s*[:—–-]\\s+`, 'i')
  let number = 0
  for (const deck of decks) {
    if (deck.draft || (deck.label ?? deck.frontmatterObject?.label) !== undefined) continue
    // Voor de vakpagina: "Les 2" als label boven "ARM", ook bij een woord
    // dat overviewOf niet kent (numbering: Thema).
    deck.numberLabel = `${word} ${++number}`
    deck.title = `${deck.numberLabel}: ${deck.title.replace(existing, '')}`
  }
}

function numberOrDefault(value, fallback) {
  const number = Number(value)
  return value !== undefined && value !== null && value !== '' && Number.isFinite(number) ? number : fallback
}
