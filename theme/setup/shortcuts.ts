import { defineShortcutsSetup } from '@slidev/types'

// Sneltoetsen zoals in de reveal.js-decks, bovenop die van Slidev (F voor
// volledig scherm heeft Slidev zelf al):
//   S  sprekersweergave (notes, volgende slide, timer) in een nieuw venster
//   B  scherm op zwart (nog eens B, of Esc, om terug te keren). Ook vanuit de
//      sprekersweergave: dan wordt het venster van het publiek zwart, en
//      toont de sprekersweergave enkel een melding.
function currentSlide(): string {
  const base = import.meta.env.BASE_URL || '/'
  const rest = location.pathname.startsWith(base) ? location.pathname.slice(base.length) : ''
  return rest.match(/^(\d+)/)?.[1] || '1'
}

const isPresenter = () => location.pathname.includes('/presenter')
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('ap-blackout') : undefined

const blackoutClass = () => (isPresenter() ? 'ap-blackout-remote' : 'ap-blackout')

function applyBlackout(on: boolean) {
  document.documentElement.classList.toggle(blackoutClass(), on)
}
channel?.addEventListener('message', event => applyBlackout(Boolean(event.data)))

function toggleBlackout(force?: boolean) {
  const on = force ?? !document.documentElement.classList.contains(blackoutClass())
  applyBlackout(on)
  channel?.postMessage(on)
}

export default defineShortcutsSetup((_nav, base) => [
  ...base,
  {
    name: 'ap_presenter',
    key: 's',
    fn: () => {
      if (isPresenter()) return
      // met / op het einde: zo bestaat de map ook op een gewone webserver
      window.open(`${import.meta.env.BASE_URL}presenter/${currentSlide()}/`, 'ap-presenter', 'width=1280,height=800')
    },
  },
  { name: 'ap_blackout', key: 'b', fn: () => toggleBlackout() },
  { name: 'ap_blackout_off', key: 'escape', fn: () => toggleBlackout(false) },
])
