// Tikfouten in een vak vinden vóór ze stil niets doen: een sleutel in
// course.yml of in de front matter die de engine, Slidev en het thema niet
// kennen, een onbekende lay-out, klasse of component, of een oude
// schrijfwijze. Elk wordt een waarschuwing, met "bedoelde je …?" als iets
// erop lijkt. build-course --strict maakt er een fout van.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import fg from 'fast-glob'
import { parseSync } from '@slidev/parser'
import YAML from 'yaml'
import { engineRoot, manimHash, nextFence } from './lib.mjs'

// Slidev 53: de headmatter (eerste slide van een deck) en de front matter van
// een slide (@slidev/types: HeadmatterConfig, Frontmatter, TransitionOptions).
// Bij een nieuwe versie van Slidev: nakijken (docs/ONDERHOUD.md).
const SLIDEV_HEADMATTER = [
  'title', 'titleTemplate', 'theme', 'addons', 'remoteAssets', 'download', 'codeCopy', 'magicMoveCopy', 'author', 'info',
  'highlighter', 'twoslash', 'lineNumbers', 'colorSchema', 'routerMode', 'aspectRatio', 'canvasWidth', 'selectable',
  'themeConfig', 'fonts', 'favicon', 'drawings', 'plantUmlServer', 'record', 'remote', 'css', 'presenter',
  'browserExporter', 'htmlAttrs', 'comark', 'mdc', 'editor', 'mcp', 'contextMenu', 'wakeLock', 'pwa', 'exportFilename',
  'monaco', 'monacoTypesSource', 'monacoTypesAdditionalPackages', 'monacoTypesIgnorePackages', 'monacoRunAdditionalDeps',
  'monacoRunUseStrict', 'seoMeta', 'notesAutoRuby', 'duration', 'timer', 'magicMoveDuration', 'shiki', 'clickAnimation',
  'preloadImages', 'defaults', 'export',
]
const SLIDEV_SLIDE = [
  'layout', 'class', 'clicks', 'clicksStart', 'preload', 'hide', 'disabled', 'hideInToc', 'title', 'level', 'routeAlias',
  'zoom', 'clickAnimation', 'dragPos', 'src', 'transition',
  // props van de lay-outs van Slidev zelf (image-right, iframe, …)
  'image', 'backgroundSize', 'url', 'layoutClass',
]
// De engine en het thema.
const ENGINE_DECK = ['slug', 'order', 'notesMode', 'titlePage', 'draft', 'image', 'label', 'only', 'date', 'author', 'course', 'aiLabel']
const ENGINE_SLIDE = ['only', 'outline', 'fit']
export const COURSE_KEYS = ['title', 'course', 'description', 'author', 'date', 'notesMode', 'titlePage', 'numbering', 'variants', 'decks', 'headmatter', 'engine']
const VARIANT_KEYS = ['label', ...COURSE_KEYS.filter(key => !['variants', 'decks', 'engine'].includes(key))]
const DECK_ENTRY_KEYS = ['file', ...ENGINE_DECK.filter(key => key !== 'aiLabel')]

const DECK_KEYS = new Set([...SLIDEV_HEADMATTER, ...SLIDEV_SLIDE, ...ENGINE_DECK, ...ENGINE_SLIDE])
const SLIDE_KEYS = new Set([...SLIDEV_SLIDE, ...ENGINE_SLIDE])

// Oude schrijfwijzen die de engine niet meer leest.
const RENAMED = {
  notes_mode: 'notesMode', title_page: 'titlePage', ai_label: 'aiLabel', subject: 'course', apDate: 'date',
  publish: 'draft: true (in plaats van publish: false)', path: 'file',
}

const VUE_BUILTINS = ['Transition', 'TransitionGroup', 'KeepAlive', 'Teleport', 'Suspense', 'Component', 'Only']

// "bedoelde je …?": de dichtste kandidaat, als die dicht genoeg is.
export function didYouMean(word, candidates) {
  const squash = value => String(value).toLowerCase().replace(/[-_\s]/g, '')
  const target = squash(word)
  let best
  let bestDistance = Infinity
  for (const candidate of candidates) {
    const d = levenshtein(target, squash(candidate))
    if (d < bestDistance) [best, bestDistance] = [candidate, d]
  }
  const limit = target.length <= 4 ? 1 : target.length <= 8 ? 2 : 3
  return bestDistance <= limit ? best : undefined
}

function levenshtein(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]
}

function unknownKey(key, known, where) {
  const hint = RENAMED[key] ? `; schrijf ${RENAMED[key]}` : maybe(didYouMean(key, known))
  return `${where}: onbekende sleutel ${key}${hint}`
}

const maybe = suggestion => (suggestion ? `; bedoelde je ${suggestion}?` : '')

// course.yml: de sleutels van het vak, van elke variant en van elk deck onder decks:.
export function lintCourseYml(course) {
  const warnings = []
  for (const key of Object.keys(course || {}))
    if (!COURSE_KEYS.includes(key)) warnings.push(unknownKey(key, COURSE_KEYS, 'course.yml'))
  for (const [name, variant] of Object.entries(course?.variants || {}))
    for (const key of Object.keys(variant || {}))
      if (!VARIANT_KEYS.includes(key)) warnings.push(unknownKey(key, VARIANT_KEYS, `course.yml, variant ${name}`))
  for (const [i, deck] of (Array.isArray(course?.decks) ? course.decks : []).entries())
    for (const key of Object.keys(deck || {}))
      if (!DECK_ENTRY_KEYS.includes(key)) warnings.push(unknownKey(key, DECK_ENTRY_KEYS, `course.yml, deck ${deck?.file || i + 1}`))
  return warnings
}

// Wat het vak en het thema kennen: lay-outs, componenten en CSS-klassen.
export async function knownNames(courseDir) {
  const names = (pattern, cwd) => fg.sync(pattern, { cwd }).map(file => path.basename(file).replace(/\.(vue|ts|js)$/, ''))
  const slidevClient = path.join(engineRoot, 'node_modules', '@slidev', 'client')
  const styleFiles = [
    ...fg.sync(['theme/styles/**/*.css', 'theme/{layouts,components,internal}/**/*.vue'], { cwd: engineRoot, absolute: true }),
    ...fg.sync(['styles/**/*.css', 'style.css', '{layouts,components}/**/*.vue'], { cwd: courseDir, absolute: true }),
  ]
  const classes = new Set()
  for (const file of styleFiles) addClasses(classes, readFileSync(file, 'utf8'), file.endsWith('.vue'))
  return {
    layouts: new Set([...names('*.vue', path.join(engineRoot, 'theme', 'layouts')), ...names('*.vue', path.join(slidevClient, 'layouts'))]),
    courseLayouts: new Set(names('**/*.vue', path.join(courseDir, 'layouts'))),
    components: new Set([
      ...names('*.vue', path.join(engineRoot, 'theme', 'components')),
      ...names('*.{vue,ts}', path.join(slidevClient, 'builtin')),
      ...names('**/*.vue', path.join(courseDir, 'components')),
      ...VUE_BUILTINS,
    ]),
    classes,
    utility: await utilityChecker(),
  }
}

// Klassen uit CSS: alles na een punt in een selector. In een .vue enkel uit <style>.
function addClasses(set, text, vue = false) {
  const css = vue || /<style/.test(text) ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n') : text
  const selectors = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{[^{}]*\}/g, '{}')
  for (const [, name] of selectors.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) set.add(name)
}

// UnoCSS met de instellingen van Slidev: text-sm, grid-cols-2, … Lukt dat
// laden niet, dan gaat elke klasse door (liever geen valse waarschuwing).
async function utilityChecker() {
  try {
    const { loadConfig } = await import('@unocss/config')
    const { createGenerator } = await import('@unocss/core')
    const { config } = await loadConfig(engineRoot, path.join(engineRoot, 'node_modules', '@slidev', 'client', 'uno.config.ts'))
    const uno = await createGenerator(config)
    return async token => (await uno.generate(token, { preflights: false })).matched.has(token)
  }
  catch {
    return async () => true
  }
}

// Een deckbestand en wat het met src: binnenhaalt. `first`: het deckbestand
// zelf, waarvan de eerste front matter de headmatter is. `deckDir`: de map van
// het deck (daar staat media/, ook voor wat met src: binnenkomt).
export async function lintDeckFile(file, { courseDir, known, first = true, seen = new Set(), deckDir = path.dirname(file) }) {
  if (seen.has(file) || !existsSync(file)) return []
  seen.add(file)
  const text = readFileSync(file, 'utf8').replace(/^﻿/, '').replace(/\r\n?/g, '\n')
  const where = path.relative(courseDir, file).split(path.sep).join('/')
  const lines = text.split('\n')
  const warnings = []
  const classes = new Set(known.classes)
  addClasses(classes, text)

  let slides
  try {
    slides = parseSync(text, file).slides
  }
  catch {
    return [] // de build zelf meldt dat
  }
  for (const slide of slides) {
    const fm = slide.frontmatter || {}
    const lineOf = (key) => {
      for (let i = slide.start; i < slide.contentStart; i++)
        if (new RegExp(`^\\s*${key}\\s*:`).test(lines[i])) return i + 1
      return slide.start + 1
    }
    const at = key => `${where}:${lineOf(key)}`
    const custom = known.courseLayouts.has(fm.layout) // eigen lay-out: eigen props
    const allowed = first && slide.index === 0 ? DECK_KEYS : SLIDE_KEYS
    if (!custom) {
      for (const key of Object.keys(fm))
        if (!allowed.has(key)) warnings.push(unknownKey(key, allowed, at(key)))
    }
    if (fm.layout !== undefined && !known.layouts.has(fm.layout) && !custom)
      warnings.push(`${at('layout')}: onbekende lay-out ${fm.layout}${maybe(didYouMean(fm.layout, [...known.layouts, ...known.courseLayouts]))}`)
    for (const token of classTokens(fm.class)) {
      if (!classes.has(token) && !(await known.utility(token)))
        warnings.push(`${at('class')}: onbekende klasse ${token}${maybe(didYouMean(token, classes))}`)
    }
    if (fm.src) {
      const imported = path.resolve(path.dirname(file), String(fm.src).replace(/^\//, ''))
      warnings.push(...await lintDeckFile(imported, { courseDir, known, first: false, seen, deckDir }))
    }
    warnings.push(...lintContent(lines, slide, where, known))
    warnings.push(...lintManim(lines, slide, where, { courseDir, deckDir }))
  }
  return warnings
}

function classTokens(value) {
  if (value === undefined || value === null) return []
  const list = Array.isArray(value) ? value : String(value).split(/\s+/)
  return list.map(token => String(token).trim()).filter(Boolean)
}

const INLINE_CODE = /(`+)[^`\n]*?\1/g
const COMPONENT = /<([A-Z][A-Za-z0-9]*)\b/g

function lintContent(lines, slide, where, known) {
  const warnings = []
  let fence = null
  let inNotes = false
  for (let i = slide.contentStart; i < slide.end; i++) {
    const line = lines[i]
    const inCode = fence
    fence = nextFence(line, fence)
    if (inCode || fence) continue
    const at = `${where}:${i + 1}`
    if (/^:::\s*notes\s*$/.test(line)) inNotes = true
    else if (inNotes && /^:::\s*$/.test(line)) inNotes = false
    if (/^:::\s*(?:note|course-note)\s*$/.test(line)) warnings.push(`${at}: ${line.trim()} kent de engine niet; schrijf :::notes`)
    if (/\{\{%\s*\/?note\s*%\}\}/.test(line)) warnings.push(`${at}: {{% note %}} komt uit Hugo; schrijf :::notes (of zet het deck om met npm run migrate:hugo)`)
    if (/\{\.r-(?:fit-text|stretch)\}/.test(line)) warnings.push(`${at}: {.r-fit-text} en {.r-stretch} komen uit reveal.js en mogen weg: een titel past vanzelf, een afbeelding alleen op een regel vult de slide`)
    if (inNotes) continue
    for (const [, name] of line.replace(INLINE_CODE, '').matchAll(COMPONENT)) {
      if (!known.components.has(name))
        warnings.push(`${at}: onbekend component <${name}>${maybe(didYouMean(name, known.components))}`)
    }
  }
  return warnings
}

// <Manim name="x" />: is de animatie gerenderd, en is ze nog bij? (de
// vingerafdruk in media/x.json tegen die van de scène nu, zie manimHash)
const MANIM_NAME = /<Manim\b[^>]*?\sname\s*=\s*(?:"([^"]+)"|'([^']+)')/g

function lintManim(lines, slide, where, { courseDir, deckDir }) {
  const warnings = []
  let fence = null
  for (let i = slide.contentStart; i < slide.end; i++) {
    const inCode = fence
    fence = nextFence(lines[i], fence)
    if (inCode || fence) continue
    for (const [, n1, n2] of lines[i].replace(INLINE_CODE, '').matchAll(MANIM_NAME)) {
      const name = n1 ?? n2
      const at = `${where}:${i + 1}`
      const json = path.join(deckDir, 'media', `${name}.json`)
      if (!existsSync(json)) {
        warnings.push(`${at}: animatie ${name} is nog niet gerenderd (media/${name}.json ontbreekt): npm run manim -- manim/<deck>/${name}.py`)
        continue
      }
      let meta
      try { meta = JSON.parse(readFileSync(json, 'utf8')) }
      catch { continue }
      const source = String(meta.source || '').replace(/\\/g, '/')
      const scene = path.join(courseDir, source)
      if (!meta.hash || !source || !existsSync(scene)) continue
      // telkens opnieuw (een paar kleine bestanden): in de preview verandert de scène
      if (manimHash(scene).hash !== meta.hash)
        warnings.push(`${at}: animatie ${name} is verouderd: ${source} veranderde na het renderen. Render opnieuw: npm run manim -- ${source} (of npm run manim -- --stale)`)
    }
  }
  return warnings
}

// Alles van een vak: course.yml en elk deck (van elke variant, één keer).
export async function lintCourse(courseDir, decks) {
  const raw = existsSync(path.join(courseDir, 'course.yml')) ? readFileSync(path.join(courseDir, 'course.yml'), 'utf8') : ''
  const warnings = raw ? lintCourseYml(YAML.parse(raw) || {}) : []
  const known = await knownNames(courseDir)
  const seen = new Set()
  for (const deck of decks) warnings.push(...await lintDeckFile(deck.absolute, { courseDir, known, seen }))
  return [...new Set(warnings)]
}
