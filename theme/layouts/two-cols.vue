<!-- Twee kolommen, zoals two-cols in Slidev:
       # Titel                 ← bovenaan over de volle breedte
       links …
       ::right::
       rechts …
     Zonder ::right:: loopt de inhoud vanzelf over twee kolommen. Ook
     two-cols-header (titel, ::left::, ::right::) gebruikt deze lay-out. -->
<script setup lang="ts">
import { Comment, Fragment, Text, h, useSlots, type VNode } from 'vue'
import ApFitContent from '../internal/ApFitContent.vue'

const slots = useSlots()

// De slotinhoud zonder lege tekst en commentaar, fragmenten opengevouwen.
function visible(list: VNode[], out: VNode[] = []): VNode[] {
  for (const node of list) {
    if (node.type === Fragment && Array.isArray(node.children)) visible(node.children as VNode[], out)
    else if (node.type === Comment) continue
    else if (node.type === Text && !String(node.children ?? '').trim()) continue
    else out.push(node)
  }
  return out
}
const isHeading = (node?: VNode) => typeof node?.type === 'string' && /^h[12]$/.test(node.type)

function Columns() {
  let head: VNode[] = []
  let left = visible(slots.default?.() ?? [])
  if (slots.left) {
    head = left
    left = visible(slots.left())
  }
  else if (isHeading(left[0])) {
    head = [left.shift()!]
  }
  const right = slots.right ? visible(slots.right()) : null
  const body = right
    ? h('div', { class: 'ap-two-cols ap-two-cols-split' }, [h('div', { class: 'ap-col' }, left), h('div', { class: 'ap-col' }, right)])
    : h('div', { class: 'ap-two-cols' }, left)
  return [...head, body]
}
</script>

<template>
  <main class="ap-slide ap-slide-default">
    <ApFitContent>
      <Columns />
    </ApFitContent>
  </main>
</template>
