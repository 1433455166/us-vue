<script setup>
import { ref } from 'vue'

defineProps({
  accept: { type: String, default: '' },
  multiple: { type: Boolean, default: false },
})
const emit = defineEmits(['files'])
const input = ref(null)

function onChange(event) {
  emit('files', Array.from(event.target.files ?? []))
  event.target.value = ''
}
</script>

<template>
  <button type="button" class="secondary" @click="input?.click()">
    <slot />
  </button>
  <input
    ref="input"
    tabindex="-1"
    hidden
    type="file"
    :accept="accept"
    :multiple="multiple"
    @change="onChange"
  />
</template>