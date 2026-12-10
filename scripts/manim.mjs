// npm run manim -- <vak>/manim/<deck>/<naam>.py [--quality draft|normal|high] [--deck …] [--frames-only]
// npm run manim -- --stale [--course <vak>] [--list] [--quality …]
//
// Start manim/render.py met de Python uit manim/.venv (Linux/macOS: bin/python,
// Windows: Scripts\python.exe). Zonder venv: uitleg hoe je die maakt. Geeft de
// vingerafdruk van de scène mee (manimHash), zodat de build ziet wanneer een
// animatie verouderd is. --stale rendert opnieuw wat verouderd is, of nog nooit
// gerenderd werd.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import fg from 'fast-glob'
import { engineRoot, manimHash, SCENE_CLASS } from './lib.mjs'

const venv = path.join(engineRoot, 'manim', '.venv')
const python = process.platform === 'win32'
  ? path.join(venv, 'Scripts', 'python.exe')
  : path.join(venv, 'bin', 'python')
const renderPy = path.join(engineRoot, 'manim', 'render.py')

// Een pad zoals je het typte: npm run zet de werkmap op de engine, INIT_CWD is waar je stond.
function userPath(arg) {
  if (path.isAbsolute(arg) || existsSync(arg) || !process.env.INIT_CWD) return path.resolve(arg)
  return path.resolve(process.env.INIT_CWD, arg)
}

function render(args) {
  const { status } = spawnSync(python, [renderPy, ...args], { stdio: 'inherit' })
  return status ?? 1
}

const args = process.argv.slice(2)

if (!existsSync(python)) {
  console.error(`Geen manim-omgeving gevonden (${path.relative(process.cwd(), venv)}). Eén keer, in de engine:

  cd manim
  uv venv -p 3.12 .venv
  uv pip install -p .venv -r requirements.lock

uv: https://docs.astral.sh/uv/ — daarnaast zijn LaTeX en ffmpeg nodig (zie de README, Animaties).`)
  process.exit(1)
}

if (args.includes('--stale')) process.exit(renderStale(args.filter(a => a !== '--stale')))

const scene = args.find(a => a.endsWith('.py'))
const extra = []
if (scene && !args.includes('--frames-only') && existsSync(userPath(scene))) {
  const { hash, engineHash } = manimHash(userPath(scene))
  extra.push('--hash', hash, '--engine-hash', engineHash)
}
process.exit(render([...args, ...extra]))

// Alle animaties van een vak: welke zijn verouderd (de scène, een hulpmodule
// of ap_manim veranderde) of nog niet gerenderd? Die opnieuw, elk naar alle
// decks waar ze al stond.
function renderStale(rest) {
  const option = (name) => {
    const i = rest.indexOf(name)
    if (i < 0) return undefined
    const [value] = rest.splice(i, 2).slice(1)
    return value
  }
  // Eerst de eigen opties eruit; de rest gaat naar render.py.
  const courseArg = option('--course')
  const quality = option('--quality')
  const listOnly = rest.includes('--list')
  const passOn = rest.filter(a => a !== '--list')
  const courseDir = courseArg ? userPath(courseArg) : path.resolve(process.env.INIT_CWD || process.cwd())
  if (!existsSync(path.join(courseDir, 'slides')) || !existsSync(path.join(courseDir, 'manim'))) {
    console.error(`${courseDir} is geen vakrepo met slides/ en manim/. Geef het vak met --course <map>.`)
    return 1
  }

  const scenes = new Map() // bron → { decks, reasons }
  for (const file of fg.sync('manim/*/*.py', { cwd: courseDir })) {
    if (SCENE_CLASS.test(readFileSync(path.join(courseDir, file), 'utf8')))
      scenes.set(file, { decks: new Set(), reasons: new Set(['nog niet gerenderd']), rendered: false })
  }
  for (const json of fg.sync('slides/**/media/*.json', { cwd: courseDir })) {
    let meta
    try { meta = JSON.parse(readFileSync(path.join(courseDir, json), 'utf8')) }
    catch { continue }
    const source = String(meta.source || '').replace(/\\/g, '/')
    const scene = scenes.get(source)
    if (!scene) continue
    if (!scene.rendered) scene.reasons.clear()
    scene.rendered = true
    const deckFolder = path.basename(path.dirname(path.dirname(json)))
    if (deckFolder !== path.basename(path.dirname(source)) && deckFolder !== 'slides') scene.decks.add(deckFolder)
    const now = manimHash(path.join(courseDir, source))
    if (!meta.hash) scene.reasons.add('zonder vingerafdruk (oude render)')
    else if (meta.hash !== now.hash) scene.reasons.add('scène veranderd')
    else if (meta.engineHash !== now.engineHash) scene.reasons.add('nieuwe ap_manim of manim')
  }

  const todo = [...scenes].filter(([, scene]) => scene.reasons.size)
  if (!todo.length) {
    console.log('Alle animaties zijn bij.')
    return 0
  }
  for (const [source, scene] of todo) console.log(`  ${source}: ${[...scene.reasons].join(', ')}`)
  if (listOnly) return 0
  console.log(`\n${todo.length} ${todo.length === 1 ? 'animatie' : 'animaties'} renderen…\n`)
  let failed = 0
  for (const [source, scene] of todo) {
    const file = path.join(courseDir, source)
    const { hash, engineHash } = manimHash(file)
    const status = render([file, ...[...scene.decks].flatMap(d => ['--deck', d]), ...(quality ? ['--quality', quality] : []),
      '--hash', hash, '--engine-hash', engineHash, ...passOn])
    if (status) failed++
  }
  if (failed) console.error(`\n${failed} ${failed === 1 ? 'animatie' : 'animaties'} mislukt.`)
  return failed ? 1 : 0
}
