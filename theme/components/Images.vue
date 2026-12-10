<!-- Afbeeldingen naast elkaar, even hoog. Samen zo groot als de vrije ruimte op
     de slide toelaat, in de hoogte en in de breedte. Schrijf er gewone
     Markdown-afbeeldingen in; de tekst tussen aanhalingstekens wordt het
     onderschrift (de engine maakt er <ApImage>'s van):

       <Images>

       ![Een towerbehuizing](images/tower.jpg "tower")
       ![Een laptop](images/laptop.jpg "portable")

       </Images>

     height="200px" → hoogstens zo hoog
     zoom           → klikken toont een afbeelding schermvullend
     In een kolom (two-cols, Column) zijn ze even breed en vullen ze de kolom. -->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, provide, ref } from 'vue'

const props = withDefaults(defineProps<{
  height?: string
  zoom?: boolean
}>(), { zoom: false })

provide('ap-images', { zoom: computed(() => props.zoom) })

const row = ref<HTMLElement>()
let observer: ResizeObserver | undefined

const outerHeight = (el: Element) => {
  const style = getComputedStyle(el)
  return (el as HTMLElement).offsetHeight + parseFloat(style.marginTop) + parseFloat(style.marginBottom)
}

// De gemeenschappelijke hoogte: de vrije hoogte van de slide (wat de rest van
// de slide niet nodig heeft, gedeeld door het aantal rijen; min de
// onderschriften), en zo dat alle afbeeldingen samen in de breedte passen.
function commonHeight(el: HTMLElement, slide: HTMLElement) {
  const figures = [...el.querySelectorAll<HTMLElement>(':scope > .ap-image')]
  const ratios = figures.map((figure) => {
    const img = figure.querySelector('img')
    return img?.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0
  })
  if (!ratios.length || ratios.includes(0))
    return 0
  const rows = [...slide.children].filter(child => child.classList.contains('ap-images'))
  const rest = [...slide.children].filter(child => !rows.includes(child)).reduce((sum, child) => sum + outerHeight(child), 0)
  const style = getComputedStyle(el)
  const captions = Math.max(0, ...figures.map((figure) => {
    const caption = figure.querySelector<HTMLElement>('.caption')
    return caption ? outerHeight(caption) : 0
  }))
  const free = (slide.clientHeight - rest) / rows.length - parseFloat(style.marginTop) - parseFloat(style.marginBottom) - captions
  const width = el.clientWidth - (parseFloat(style.columnGap) || 0) * (figures.length - 1)
  return Math.max(40, Math.floor(Math.min(free, width / ratios.reduce((sum, r) => sum + r, 0))))
}

// Enkel rechtstreeks op de slide; in een kolom doet de CSS het werk. Een paar
// keer: smallere afbeeldingen kunnen een onderschrift doen omslaan.
function fit() {
  const el = row.value
  const slide = el?.parentElement
  if (!el || !slide?.classList.contains('ap-content-inner'))
    return
  for (let i = 0; i < 3; i++) {
    const h = commonHeight(el, slide)
    if (!h || el.style.getPropertyValue('--ap-images-h') === `${h}px`)
      return
    el.style.setProperty('--ap-images-h', `${h}px`)
  }
}

onMounted(() => {
  observer = new ResizeObserver(() => fit())
  if (row.value) {
    // De slide en wat erop staat: verandert de tekst, dan ook de vrije hoogte.
    const slide = row.value.parentElement
    if (slide) {
      observer.observe(slide)
      for (const child of slide.children) observer.observe(child)
    }
    // load bubbelt niet: luisteren in de capture-fase.
    row.value.addEventListener('load', fit, true)
  }
  fit()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  row.value?.removeEventListener('load', fit, true)
})
</script>

<template>
  <div ref="row" class="ap-images" :style="height ? { '--ap-images-max': height } : undefined">
    <slot />
  </div>
</template>
