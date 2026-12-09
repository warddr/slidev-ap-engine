// npm run manim -- <vak>/manim/<deck>/<naam>.py [--quality draft|normal|high] [--deck …]
// Start manim/render.py met de Python uit manim/.venv (Linux/macOS: bin/python,
// Windows: Scripts\python.exe). Zonder venv: uitleg hoe je die maakt.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { engineRoot } from './lib.mjs'

const venv = path.join(engineRoot, 'manim', '.venv')
const python = process.platform === 'win32'
  ? path.join(venv, 'Scripts', 'python.exe')
  : path.join(venv, 'bin', 'python')

if (!existsSync(python)) {
  console.error(`Geen manim-omgeving gevonden (${path.relative(process.cwd(), venv)}). Eén keer, in de engine:

  cd manim
  uv venv -p 3.12 .venv
  uv pip install -p .venv -r requirements.txt

uv: https://docs.astral.sh/uv/ — daarnaast zijn LaTeX en ffmpeg nodig (zie de README, Animaties).`)
  process.exit(1)
}

const child = spawn(python, [path.join(engineRoot, 'manim', 'render.py'), ...process.argv.slice(2)], { stdio: 'inherit' })
child.on('exit', code => process.exit(code ?? 1))
