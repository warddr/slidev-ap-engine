import { defineShikiSetup } from '@slidev/types'
import type { ShikiTransformer } from 'shiki'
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

// Monokai, zoals de codeblokken van de Hugo-site (Chroma, standaardstijl).
export default defineShikiSetup(() => ({
  themes: {
    dark: 'monokai',
    light: 'monokai',
  },
  transformers: [terminal],
}))
