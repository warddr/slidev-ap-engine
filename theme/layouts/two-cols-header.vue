<!-- two-cols-header van Slidev (titel, ::left::, ::right::): zie two-cols.vue. -->
<script setup lang="ts">
import TwoCols from './two-cols.vue'
</script>

<template>
  <TwoCols>
    <template v-for="(_, name) in $slots" #[name]>
      <slot :name="name" />
    </template>
  </TwoCols>
</template>
