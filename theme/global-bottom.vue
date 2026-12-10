<!-- Voortgang: een dunne lijn onderaan, zo ver als je in het deck bent. Enkel
     op het scherm, niet in de PDF. Op een rode slide (titel, tussentitel,
     slotslide) is ze wit. -->
<script setup lang="ts">
import { computed } from 'vue'
import { useNav } from '@slidev/client'

const { currentPage, total, currentLayout, isPrintMode } = useNav()
const width = computed(() => `${(100 * currentPage.value) / total.value}%`)
const onRed = computed(() => ['cover', 'section', 'subsection', 'end'].includes(currentLayout.value))
</script>

<template>
  <div v-if="!isPrintMode && total > 1" class="ap-progress" :class="{ 'ap-progress-light': onRed }" :style="{ width }" />
</template>
