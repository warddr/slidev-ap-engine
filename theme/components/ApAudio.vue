<!-- Geluidsfragment met afspeelknop (Hugo: {{< audio >}}). In de PDF staat
     een luidspreker met het bijschrift (een speler kan je niet afdrukken). -->
<script setup lang="ts">
import { useNav } from '@slidev/client'
import { resolveAsset } from '../utils/asset'

defineProps<{ src: string, caption?: string }>()
const { isPrintMode } = useNav()
</script>

<template>
  <div class="audio-player">
    <div v-if="isPrintMode" class="audio-print" aria-hidden="true">🔊</div>
    <audio v-else controls :src="resolveAsset(src)" />
    <div v-if="caption || $slots.default" class="caption"><slot>{{ caption }}</slot></div>
  </div>
</template>
