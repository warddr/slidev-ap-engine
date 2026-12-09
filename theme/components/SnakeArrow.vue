<!-- Pijl die een procesflow naar de volgende rij laat "omslaan" (Hugo:
     {{< snakearrow >}}): dezelfde kolommen als de cards-rij erboven, met de
     pijl onder kolom `under` (standaard de laatste). Staan er in die rij geen
     CardArrows tussen de kaartjes, zet dan :arrows="false" (anders schuift de
     pijl een beetje op). -->
<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{ text?: string, columns?: number | string, under?: number | string, arrows?: boolean }>(), { text: '↓', columns: 3, arrows: true })
const cols = computed(() => Number(props.columns) || 3)
const at = computed(() => Number(props.under) || cols.value)
</script>

<template>
  <div class="card-row wrap-arrow-row">
    <template v-for="i in cols" :key="i">
      <!-- even breed als een CardArrow in de rij erboven -->
      <div v-if="arrows && i > 1" class="card-arrow wrap-arrow-gap" aria-hidden="true">→</div>
      <div v-if="i === at" class="wrap-arrow-cell">{{ text }}</div>
      <div v-else class="wrap-arrow-spacer" />
    </template>
  </div>
</template>
