<!-- Inhoudsvlak van een slide. Loopt de inhoud toch over (lange lijst, grote
     tabel), dan wordt ze proportioneel verkleind tot ze past — op het scherm
     en in de PDF. Is er veel plaats over, dan wordt ze iets groter (tot
     GROW). Zo loopt er nooit inhoud van de slide af en komt er geen extra
     PDF-pagina. De titel (de # bovenaan) blijft even groot, zodat hij op elke
     slide hetzelfde staat. In de console staat welke slide verkleind werd. Korte
     code in een tabelcel breekt niet af en een kort codeblok is groter (zie
     utils/code.mjs), tenzij de slide daardoor te vol wordt.
     `fit: false` in de front matter van een slide (of in de headmatter van
     het vak, voor alle slides) zet dat uit; `fit: shrink` verkleint enkel.
     De zoom staat in data-ap-zoom. Een nieuwe versie van de engine kan net
     iets anders schalen: de grootte van de tekst ligt niet op de pixel vast. -->
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useSlideContext } from '@slidev/client'
import { keepShortTableCodeTogether } from '../utils/code.mjs'

const { $page, $frontmatter, $slidev } = useSlideContext()
// true (standaard), 'shrink' of false
const mode = () => $frontmatter?.fit ?? $slidev?.configs?.fit ?? true
const box = ref<HTMLElement>()
const inner = ref<HTMLElement>()
let observer: ResizeObserver | undefined
let frame = 0
let reported = 0

// Een korte slide: groter is beter leesbaar en oogt minder leeg. Hoogstens
// 15 %, zodat de tekst van slide tot slide ongeveer even groot blijft, en
// hoogstens tot GROW_ROOM van de hoogte: zo blijft de tekst weg van het
// AP-logo linksonder.
const GROW = [1.15, 1.1, 1.05]
const GROW_ROOM = 0.85

function fit() {
  const el = inner.value
  if (!el || !box.value) return
  const style = getComputedStyle(box.value)
  const available = box.value.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
  if (available <= 0) return
  const title = el.firstElementChild?.tagName === 'H1' ? el.firstElementChild as HTMLElement : undefined
  // Enkel wat onder de titel staat zoomt; de titel krijgt de omgekeerde zoom.
  const zoomTo = (scale: number, room = available) => {
    el.style.zoom = scale === 1 ? '' : String(scale)
    box.value!.dataset.apZoom = String(Math.round(scale * 100) / 100)
    if (title) title.style.zoom = scale === 1 ? '' : String(1 / scale)
    return el.scrollHeight * scale <= room + 1
  }
  // Groter maakt de regels korter: niets mag dan opzij uitsteken.
  const fitsSideways = () => el.scrollWidth <= el.clientWidth + 1
    && [...el.querySelectorAll('pre')].every(pre => pre.scrollWidth <= pre.clientWidth + 1)
  zoomTo(1)
  if (mode() === false) return
  const fixed = title ? title.offsetHeight + parseFloat(getComputedStyle(title).marginBottom) : 0
  el.classList.remove('ap-tight')
  keepShortTableCodeTogether(el)
  let needed = el.scrollHeight
  // Te vol? Eerst wat mooi is maar plaats kost terugdraaien, als dat helpt:
  // tabelcode mag weer afbreken, een kort codeblok wordt weer klein (0,55 em).
  const extras: [() => void, () => void][] = [
    [() => keepShortTableCodeTogether(el, false), () => keepShortTableCodeTogether(el)],
    [() => el.classList.add('ap-tight'), () => el.classList.remove('ap-tight')],
  ]
  for (const [undo, redo] of extras) {
    if (needed <= available + 1) break
    undo()
    if (el.scrollHeight < needed) needed = el.scrollHeight
    else redo()
  }
  if (needed <= available + 1) {
    if (mode() === 'shrink') return
    const room = available * GROW_ROOM
    for (const scale of GROW) {
      if (fixed + (needed - fixed) * scale <= room && zoomTo(scale, room) && fitsSideways()) return
    }
    zoomTo(1)
    return
  }
  // Eerste schatting: alles krimpt evenredig. Maar kleiner maakt de regels
  // breder, en dan is er minder hoogte nodig: zoek de grootste zoom die past.
  let scale = Math.max(0.5, (available - fixed) / (needed - fixed))
  if (zoomTo(scale)) {
    let too = 1
    for (let i = 0; i < 5; i++) {
      const mid = (scale + too) / 2
      if (zoomTo(mid)) scale = mid
      else too = mid
    }
  }
  zoomTo(scale)
  if (Math.round(scale * 100) < 100 && Math.abs(reported - scale) > 0.01) {
    reported = scale
    console.warn(`[ap-theme] slide ${$page.value} is te vol: verkleind tot ${Math.round(scale * 100)} %`)
  }
}

onMounted(() => {
  // Pas in het volgende frame: fit() verandert zelf de grootte van wat de
  // observer bewaakt, en dat binnen de callback doen geeft "ResizeObserver
  // loop completed with undelivered notifications".
  observer = new ResizeObserver(() => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; fit() })
  })
  if (box.value) observer.observe(box.value)
  if (inner.value) observer.observe(inner.value)
  fit()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>

<template>
  <section ref="box" class="ap-content">
    <div ref="inner" class="ap-content-inner">
      <slot />
    </div>
  </section>
</template>
