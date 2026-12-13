<template>
  <div class="code-input">
    <input
      v-for="(_, i) in length"
      :key="i"
      :ref="el => { if (el) cells[i] = el }"
      class="code-cell"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      maxlength="1"
      :value="digits[i]"
      @input="handleInput(i, $event)"
      @keydown.backspace="handleBackspace(i, $event)"
      @focus="e => e.target.select()"
    />
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  length: { type: Number, default: 4 },
})
const emit = defineEmits(['update:modelValue', 'complete'])

const cells = ref([])

const digits = computed(() => {
  const s = String(props.modelValue || '').replace(/\D/g, '').slice(0, props.length)
  return Array.from({ length: props.length }, (_, i) => s[i] || '')
})

function sync(chars) {
  emit('update:modelValue', chars.join('').replace(/\D/g, '').slice(0, props.length))
}

function handleInput(i, e) {
  const v = e.target.value.replace(/\D/g, '')
  const chars = digits.value.slice()
  chars[i] = v
  sync(chars)
  if (v && chars.every(c => c)) {
    emit('complete')
  } else if (v && i < props.length - 1) {
    cells.value[i + 1]?.focus()
  }
}

function handleBackspace(i, e) {
  if (!e.target.value && i > 0) cells.value[i - 1]?.focus()
}
</script>

<style scoped>
.code-input {
  display: flex;
  gap: 8px;
  flex: 1;
}

.code-cell {
  flex: 1;
  width: 48px;
  height: 48px;
  box-sizing: border-box;
  text-align: center;
  font-size: 20px;
  color: #fff;
  background: #000;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 8px;
  outline: none;
  transition: border-color 0.2s;
}

.code-cell:focus {
  border-color: #fff;
}
</style>
