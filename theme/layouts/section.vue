<!-- Tussentitel: rode AP-achtergrond, witte tekst in het midden. Eronder klein
     de agenda: de tussentitels van het deck, deze in het wit, zodat je ziet
     waar je zit in de les. Zoals op de vakpagina tellen "Vragen?", een pauze
     en `outline: false` niet mee; met maar één onderdeel is er geen agenda. -->
<script setup lang="ts">
import { computed } from 'vue'
import { useNav, useSlideContext } from '@slidev/client'
import { inOutline } from '../utils/outline.mjs'

const { slides } = useNav()
const { $page } = useSlideContext()
const agenda = computed(() => slides.value
  .filter(slide => slide.meta?.layout === 'section' && slide.meta.slide?.frontmatter?.outline !== false)
  .map(slide => ({ no: slide.no, title: String(slide.meta.slide?.title ?? '').replace(/[*`]/g, '').trim() }))
  .filter(item => inOutline(item.title)))
const showAgenda = computed(() => agenda.value.length > 1 && agenda.value.some(item => item.no === $page.value))
</script>

<template>
  <main class="ap-slide ap-title-master ap-slide-section">
    <section class="ap-title-content">
      <slot />
      <ol v-if="showAgenda" class="ap-agenda">
        <li v-for="item in agenda" :key="item.no" :class="{ 'ap-agenda-here': item.no === $page }">{{ item.title }}</li>
      </ol>
    </section>
  </main>
</template>
