import { defineShikiSetup } from '@slidev/types'
import type { ShikiTransformer } from 'shiki'
import { codeShape, isShortCode } from '../utils/code.mjs'
import { splitTerminalLine, TERMINAL_LANGUAGES } from '../utils/terminal.mjs'

type Node = { type: string, value?: string, children?: Node[] }
const textOf = (node: Node): string => node.type === 'text' ? node.value || '' : (node.children || []).map(textOf).join('')

// ```console: een terminal. Elke regel wordt prompt, commando of output, met
// een klasse per stuk (ap-term-user, -path, -sym, -cmd, -out); de kleuren staan
// in styles/index.css bij .ap-terminal.
const terminal: ShikiTransformer = {
  name: 'ap:terminal',
  pre(node) {
    if (!TERMINAL_LANGUAGES.has(this.options.lang)) return
    this.addClassToHast(node, 'ap-terminal')
  },
  line(node) {
    if (!TERMINAL_LANGUAGES.has(this.options.lang)) return
    node.children = splitTerminalLine(textOf(node as Node)).map(([kind, value]) => ({
      type: 'element',
      tagName: 'span',
      properties: { class: `ap-term-${kind}` },
      children: [{ type: 'text', value }],
    }))
  },
}

// Een kort codeblok krijgt de klasse ap-code-short en de lengte van zijn
// langste regel (--ap-code-chars): styles/index.css maakt het dan groter, zo
// groot als past. Een terminal is al groot.
const shortCode: ShikiTransformer = {
  name: 'ap:short-code',
  pre(node) {
    if (TERMINAL_LANGUAGES.has(this.options.lang) || !isShortCode(this.source)) return
    this.addClassToHast(node, 'ap-code-short')
    const style = String(node.properties.style ?? '').replace(/;?\s*$/, '')
    node.properties.style = `${style ? `${style};` : ''}--ap-code-chars:${codeShape(this.source).width}`
  },
}

// Monokai, zoals de codeblokken van de Hugo-site (Chroma, standaardstijl).
export default defineShikiSetup(() => ({
  themes: {
    dark: 'monokai',
    light: 'monokai',
  },
  transformers: [terminal, shortCode],
}))
