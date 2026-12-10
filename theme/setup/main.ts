import { defineAppSetup } from '@slidev/types'
import { terminalCommands } from '../utils/terminal.mjs'

// De kopieerknop van een terminal (```console) kopieert enkel de commando's,
// zonder prompt en output: klaar om te plakken. Slidev kopieert anders alles.
// Na het kopiëren toont de knop even een vinkje (.ap-copied in index.css).
export default defineAppSetup(() => {
  if (typeof document === 'undefined') return
  document.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest?.('.slidev-code-copy')
    const terminal = button?.parentElement?.querySelector('pre.ap-terminal')
    if (!button || !terminal) return
    event.stopPropagation()
    navigator.clipboard?.writeText(terminalCommands(terminal.textContent))
    button.classList.add('ap-copied')
    setTimeout(() => button.classList.remove('ap-copied'), 1500)
  }, true)
})
