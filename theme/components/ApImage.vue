<!-- Afbeelding met de opties van de Hugo-image-shortcode:
       height="300px"              → vult de rest van de slide, hoogstens 300 px
       width="60%" maxwidth="600px" → vaste breedte, gecentreerd
       geen maat                   → vult de beschikbare ruimte
       zoom of zoom="images/groot/foto.jpg" → klikken toont de (grote) foto schermvullend
       caption="tekst"             → onderschrift
     Een Markdown-afbeelding alleen op een regel (![alt](src "onderschrift"))
     maakt de engine zelf een ApImage. -->
<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, watch } from 'vue'
import type { Ref } from 'vue'
import { useNav } from '@slidev/client'
import { resolveAsset } from '../utils/asset'

const props = withDefaults(defineProps<{
  src: string
  alt?: string
  width?: string
  height?: string
  maxwidth?: string
  zoom?: boolean | string
  caption?: string
}>(), { alt: '', zoom: false })

// In <Images zoom> zoomt elke afbeelding.
const row = inject<{ zoom: Ref<boolean> } | null>('ap-images', null)

const { isPrintMode, currentPage } = useNav()
const url = computed(() => resolveAsset(props.src))
const zoomUrl = computed(() => {
  const zoom = props.zoom === false || props.zoom === 'false' ? row?.zoom.value ?? false : props.zoom
  if (!zoom || isPrintMode.value) return ''
  return zoom === true || zoom === 'true' ? url.value : resolveAsset(zoom)
})
const centered = computed(() => Boolean(props.maxwidth))
const imgStyle = computed(() => centered.value
  ? { width: props.width || '80%', maxWidth: props.maxwidth }
  // Een hoogte in % volgde in reveal.js de vrije ruimte; hier vult de foto die
  // ruimte altijd. Een vaste hoogte (bv. 300px) werkt wel als maximum.
  : { width: props.width, maxHeight: props.height && !props.height.endsWith('%') ? props.height : undefined })
// De vergroting sluit met een klik, met Esc en bij een andere slide.
const open = ref(false)
const onKey = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    event.stopPropagation()
    open.value = false
  }
}
watch(open, (value) => {
  if (value) window.addEventListener('keydown', onKey, true)
  else window.removeEventListener('keydown', onKey, true)
})
watch(currentPage, () => { open.value = false })
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
</script>

<template>
  <div class="ap-image" :class="[centered ? 'ap-image-center' : 'ap-image-stretch', { 'ap-image-captioned': caption }]">
    <img
      :src="url"
      :alt="alt"
      :style="imgStyle"
      :class="{ 'ap-zoomable': zoomUrl }"
      @click="zoomUrl && (open = true)"
    >
    <div v-if="caption" class="caption">{{ caption }}</div>
    <Teleport v-if="open" to="body">
      <div class="ap-zoom-overlay" role="dialog" aria-modal="true" :aria-label="alt || 'Vergrote afbeelding'" title="Klik of Esc om te sluiten" @click="open = false">
        <img :src="zoomUrl" :alt="alt">
      </div>
    </Teleport>
  </div>
</template>
