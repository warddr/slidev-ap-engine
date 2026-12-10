<!-- Een manim-animatie die per klik één stap verder speelt.

     <Manim name="golflengte" />

     manim/render.py zet naast het deck media/<name>.mp4, media/<name>.json
     (waar elke stap eindigt) en media/<name>.png (het laatste beeld). Een stap
     is een `self.step()` in de scène (zie manim/ap_manim.py). Het aantal
     stappen (`steps`) vult de engine zelf in uit media/<name>.json.
     - Komt de slide in beeld, dan speelt stap 1. Met `:auto="false"` wacht
       stap 1 op een klik (de animatie telt dan `steps` kliks, anders één minder).
     - Elke klik speelt de volgende stap en stopt aan het einde ervan. Terugklikken
       toont het eindbeeld van de vorige stap. Klikken op de video herhaalt de stap.
     - In het overzicht en de preview staat het laatste beeld (de png). De PDF
       krijgt een pagina per stap: de build herhaalt de slide met
       :print-step="1", "2", … (media/<name>.step-1.png, …) vóór het eindbeeld.
     `loop` herhaalt een animatie van één stap zonder einde, `height` begrenst de
     hoogte (standaard 560px), `:frame="false"` laat de rand weg, `at` zoals bij
     v-click, `alt` beschrijft het eindbeeld (voor wie de PDF met een schermlezer leest). -->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useSlideContext } from '@slidev/client'
import { resolveAsset } from '../utils/asset'

const props = withDefaults(defineProps<{
  name: string
  steps?: number | string
  auto?: boolean
  loop?: boolean
  frame?: boolean
  height?: string
  at?: string | number
  alt?: string
  printStep?: number | string
}>(), { steps: 1, auto: true, loop: false, frame: true, at: '+1' })

const { $clicksContext: clicks, $renderContext, $nav, $page } = useSlideContext()
const n = computed(() => Math.max(1, Math.round(Number(props.steps) || 1)))
const video = ref<HTMLVideoElement>()
const stops = ref<number[] | null>(null)
const missing = ref(false)
// -1: nog niets gespeeld (enkel met :auto="false", vóór de eerste klik)
const step = ref(props.auto ? 0 : -1)
const id = `ap-manim-${Math.random().toString(36).slice(2)}`

// Bij een export (Playwright: navigator.webdriver) altijd het eindbeeld tonen:
// een animatie van één stap zou anders nog spelen bij de schermafdruk.
const automated = typeof navigator !== 'undefined' && navigator.webdriver === true
const live = computed(() => !automated && !$nav.value.isPrintMode && ['slide', 'presenter'].includes($renderContext.value))
const active = computed(() => $nav.value.currentPage === $page.value)
const src = computed(() => resolveAsset(`media/${props.name}.mp4`))
// Een stap uit de PDF (zie printStep) of het eindbeeld. Ontbreekt het
// stapbeeld, dan toch het eindbeeld.
const printStep = computed(() => {
  const k = Math.round(Number(props.printStep))
  return k >= 1 && k < n.value ? k : 0
})
const stepMissing = ref(false)
const poster = computed(() => resolveAsset(printStep.value && !stepMissing.value ? `media/${props.name}.step-${printStep.value}.png` : `media/${props.name}.png`))
const shownSteps = computed(() => (live.value ? step.value + 1 : printStep.value || n.value))
const style = computed(() => (props.height ? { '--ap-manim-height': props.height } : {}))

function boundary(k: number): number {
  const s = stops.value || [0]
  return s[Math.min(Math.max(k, 0), s.length - 1)]
}

let raf = 0
function play(from: number, to: number) {
  const v = video.value
  if (!v)
    return
  cancelAnimationFrame(raf)
  if (Math.abs(v.currentTime - from) > 0.04)
    v.currentTime = from
  v.play().catch(() => {})
  if (props.loop && n.value === 1)
    return
  const watchEnd = () => {
    if (v.ended || v.currentTime >= to - 0.02) {
      v.pause()
      if (Number.isFinite(v.duration) && to < v.duration)
        v.currentTime = to
      return
    }
    raf = requestAnimationFrame(watchEnd)
  }
  raf = requestAnimationFrame(watchEnd)
}

function show(t: number) {
  const v = video.value
  if (!v)
    return
  cancelAnimationFrame(raf)
  v.pause()
  v.currentTime = t
}

let previous = -1
let wasActive = false
function update() {
  if (!live.value || !video.value || !stops.value)
    return
  const k = step.value
  if (!active.value) {
    wasActive = false
    previous = -1
    show(0)
    return
  }
  if (!wasActive) {
    wasActive = true
    if (k === 0 && props.auto)
      play(boundary(0), boundary(1))
    else
      show(boundary(k + 1))
  }
  else if (k === previous + 1) {
    play(boundary(k), boundary(k + 1))
  }
  else if (k !== previous) {
    show(boundary(k + 1))
  }
  previous = k
}

function replay() {
  const k = Math.max(step.value, 0)
  if (stops.value)
    play(boundary(k), boundary(k + 1))
}

async function load() {
  try {
    const response = await fetch(resolveAsset(`media/${props.name}.json`))
    if (!response.ok)
      throw new Error(String(response.status))
    const info = await response.json()
    stops.value = info.stops
    if (info.steps !== n.value)
      console.warn(`[ap-theme] animatie "${props.name}" heeft ${info.steps} stappen, de slide zegt :steps="${n.value}"`)
  }
  catch {
    missing.value = true
  }
}

onMounted(() => {
  // Met auto speelt stap 1 vanzelf: een klik per volgende stap. Zonder auto
  // ook een klik voor stap 1.
  const size = props.auto ? n.value - 1 : n.value
  if (size > 0) {
    const info = clicks.calculateSince(props.at, size)
    if (info) {
      clicks.register(id, info)
      watch(() => info.currentOffset.value, (o) => {
        step.value = Math.min(Math.max(props.auto ? o + 1 : o, props.auto ? 0 : -1), n.value - 1)
      }, { immediate: true })
    }
  }
  load()
})
onUnmounted(() => {
  cancelAnimationFrame(raf)
  clicks.unregister(id)
})
watch([step, active, stops, live], update)
</script>

<template>
  <div class="ap-manim" :class="{ frame }" :style="style">
    <div v-if="missing" class="ap-manim-missing">
      De animatie <b>{{ name }}</b> is nog niet gerenderd.<br>
      <code>npm run manim -- &lt;vak&gt;/manim/&lt;deck&gt;/{{ name }}.py</code>
    </div>
    <template v-else>
      <div class="ap-manim-screen">
        <video
          v-if="live"
          ref="video"
          :src="src"
          muted
          playsinline
          preload="auto"
          :loop="loop && n === 1"
          @loadedmetadata="update"
          @click="replay"
        />
        <img v-else :src="poster" :alt="alt || `animatie ${name}`" @error="stepMissing = true">
      </div>
      <div v-if="n > 1" class="ap-manim-steps">
        <span v-for="i in n" :key="i" :class="{ on: i <= shownSteps }" />
      </div>
    </template>
  </div>
</template>
