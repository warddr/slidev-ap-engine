<script lang="ts">
// Een mermaid-flowchart die per klik opbouwt.
//
// <MermaidSteps>
//
// ```mermaid
// flowchart LR
//   firmware --> bootloader:::k1 --> kernel:::k2
// ```
//
// </MermaidSteps>
//
// - Een blokje of subgraph met klasse k1 verschijnt bij de eerste klik, k2
//   bij de tweede, … (`:::k2` achter het blokje, of `class kernel k2`).
//   Zonder klasse staat het er meteen. Een subgraph is enkel het kader: geef
//   de blokjes erin ook een klasse.
// - Een pijl verschijnt met het laatste van zijn twee blokjes, met zijn label.
//   Een pijl met een naam die met kN begint, verschijnt bij klik N:
//   `systemd k4@--> service` (meer zulke pijlen bij dezelfde klik: k4a@, k4b@).
// - Het diagram wordt één keer getekend: niets verschuift. Het aantal klikken
//   komt uit de code (de hoogste kN); `at` zoals bij v-click.
// - Het overzicht en de PDF tonen het hele diagram.
// Enkel voor flowcharts (`flowchart` of `graph`). De logica staat in
// utils/mermaid-steps.mjs.

import type { VNode, WatchStopHandle } from 'vue'
import { defineComponent, h, onMounted, onUnmounted, onUpdated, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import lz from 'lz-string'
import { edgeStep, mermaidName, stepOfClasses, stepsInCode } from '../utils/mermaid-steps.mjs'

// De code van elk ```mermaid-blok erin: Slidev maakt er <Mermaid code-lz="…" /> van.
function mermaidCode(nodes: unknown): string[] {
  if (!Array.isArray(nodes))
    return []
  return nodes.flatMap((node: VNode) => {
    const packed = node?.props?.['code-lz'] ?? node?.props?.codeLz
    return [
      ...(typeof packed === 'string' ? [lz.decompressFromBase64(packed) || ''] : []),
      ...mermaidCode(node?.children),
    ]
  })
}

export default defineComponent({
  props: {
    at: { type: [String, Number], default: '+1' },
  },
  setup(props, { slots }) {
    const { $clicksContext: clicks } = useSlideContext()
    const id = `ap-mermaid-steps-${Math.random().toString(36).slice(2)}`
    const root = ref<HTMLElement>()
    let size = 0
    let registered = -1
    let stopWatch: WatchStopHandle | undefined
    // Hoeveel klikken van dit diagram al gebeurd zijn. Zonder klikken
    // (overzicht, PDF) alles.
    let shown = Number.POSITIVE_INFINITY
    let parts: [SVGElement, number][] = []
    let hosts: Element[] = []
    // Mermaid tekent asynchroon (en opnieuw na een wijziging): telkens het SVG
    // opnieuw lezen.
    const observer = new MutationObserver(() => index())

    function show(animate: boolean) {
      for (const [el, step] of parts) {
        el.style.transition = animate ? 'opacity .4s' : 'none'
        el.style.opacity = shown >= step ? '' : '0'
      }
    }

    function index() {
      parts = []
      for (const host of hosts) {
        const svg = host.shadowRoot?.querySelector('svg')
        if (!svg)
          continue
        const steps = new Map<string, number>()
        for (const el of svg.querySelectorAll<SVGElement>('g.node, g.cluster')) {
          const step = stepOfClasses(el.classList)
          steps.set(mermaidName(el.id, svg.id), step)
          if (step)
            parts.push([el, step])
        }
        // Een pijl en zijn label hebben dezelfde data-id.
        for (const el of svg.querySelectorAll<SVGElement>('[data-id]:not(.node):not(.cluster)')) {
          const step = edgeStep(el.getAttribute('data-id'), steps)
          if (step)
            parts.push([el, step])
        }
      }
      show(false)
    }

    function register() {
      if (size === registered)
        return
      registered = size
      stopWatch?.()
      clicks.unregister(id)
      shown = Number.POSITIVE_INFINITY
      if (size > 0) {
        const info = clicks.calculateSince(props.at, size)
        if (info) {
          clicks.register(id, info)
          stopWatch = watch(() => info.currentOffset.value, (offset) => {
            shown = offset + 1
            show(true)
          }, { immediate: true })
        }
      }
      show(false)
    }

    // Slidev maakt de shadow root van een diagram pas na het mounten aan: tot
    // die er is, elk beeld opnieuw kijken.
    const observed = new WeakSet<ShadowRoot>()
    let frame = 0
    function observe() {
      cancelAnimationFrame(frame)
      hosts = [...(root.value?.querySelectorAll('.mermaid') ?? [])]
      let waiting = false
      for (const host of hosts) {
        if (!host.shadowRoot)
          waiting = true
        else if (!observed.has(host.shadowRoot)) {
          observed.add(host.shadowRoot)
          observer.observe(host.shadowRoot, { childList: true, subtree: true })
        }
      }
      index()
      if (waiting)
        frame = requestAnimationFrame(observe)
    }

    onMounted(() => {
      register()
      observe()
    })
    onUpdated(() => {
      register()
      observe()
    })
    onUnmounted(() => {
      cancelAnimationFrame(frame)
      stopWatch?.()
      clicks.unregister(id)
      observer.disconnect()
    })

    return () => {
      const content = slots.default?.()
      size = Math.max(0, ...mermaidCode(content).map(stepsInCode))
      return h('div', { ref: root, class: 'ap-mermaid-steps' }, content)
    }
  },
})
</script>
