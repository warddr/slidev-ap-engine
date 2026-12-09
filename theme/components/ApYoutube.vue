<!-- YouTube-video via youtube-nocookie.com: geen tracking-cookies tot iemand
     op play drukt (de ingebouwde <Youtube> van Slidev gebruikt youtube.com).
     `id` is de video-id of een volledige link (youtube.com/watch?v=…,
     youtu.be/…, ook met ?t=90 om bij 1:30 te beginnen); `start` in seconden.
     Enkel op de slide zelf en in de sprekersweergave staat de speler; in de
     PDF, het overzicht en de preview een kader met de link (een speler kan je
     niet afdrukken, en hij zou de export laten wachten op het netwerk). -->
<script setup lang="ts">
import { computed } from 'vue'
import { useNav, useSlideContext } from '@slidev/client'

const props = withDefaults(defineProps<{ id: string, title?: string, width?: string, start?: number | string }>(), { title: 'YouTube-video', width: '70%' })
const { isPrintMode } = useNav()
const { $renderContext } = useSlideContext()
const live = computed(() => !isPrintMode.value && ['slide', 'presenter'].includes($renderContext.value))

const video = computed(() => {
  const raw = String(props.id || '').trim()
  let id = raw
  let start = Number(props.start) || 0
  try {
    if (/^https?:\/\//.test(raw)) {
      const url = new URL(raw)
      id = url.hostname.endsWith('youtu.be')
        ? url.pathname.slice(1)
        : url.searchParams.get('v') || url.pathname.match(/\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || ''
      const t = url.searchParams.get('t') || url.searchParams.get('start')
      if (t && !start) start = parseTime(t)
    }
  }
  catch {}
  if (!/^[\w-]{6,}$/.test(id)) console.warn(`[ap-theme] ApYoutube: geen geldige video-id in "${raw}"`)
  return { id, start }
})

// 90, 90s, 1m30s, 1h2m3s
function parseTime(t: string): number {
  if (/^\d+$/.test(t)) return Number(t)
  const m = t.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0
}

const embed = computed(() => `https://www.youtube-nocookie.com/embed/${video.value.id}${video.value.start ? `?start=${video.value.start}` : ''}`)
const watchUrl = computed(() => `https://www.youtube.com/watch?v=${video.value.id}${video.value.start ? `&t=${video.value.start}s` : ''}`)
</script>

<template>
  <div v-if="live" class="ap-youtube" :style="{ width }">
    <iframe
      :src="embed"
      :title="title"
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerpolicy="strict-origin-when-cross-origin"
      allowfullscreen
    />
  </div>
  <div v-else class="ap-youtube ap-youtube-print" :style="{ width }">
    <div class="ap-youtube-play">▶</div>
    <div>{{ title }}</div>
    <a :href="watchUrl">{{ watchUrl.replace('https://www.', '') }}</a>
  </div>
</template>
