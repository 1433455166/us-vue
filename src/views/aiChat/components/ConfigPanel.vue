<template>
  <div class="config-panel">
    <label class="config-label">API 地址</label>
    <input v-model="baseUrl" class="config-input" placeholder="http://localhost:8317/" />

    <label class="config-label">API Key</label>
    <input v-model="apiKey" class="config-input" placeholder="sk-..." />

    <button class="config-confirm" :disabled="loading" @click="$emit('confirm')">
      {{ loading ? '查询模型中…' : '确定' }}
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  baseUrl: { type: String, default: '' },
  apiKey: { type: String, default: '' },
  loading: { type: Boolean, default: false }
})
const emit = defineEmits(['update:baseUrl', 'update:apiKey', 'confirm'])

const baseUrl = computed({
  get: () => props.baseUrl,
  set: (v) => emit('update:baseUrl', v)
})
const apiKey = computed({
  get: () => props.apiKey,
  set: (v) => emit('update:apiKey', v)
})
</script>

<style scoped>
.config-panel {
  display: flex;
  flex-direction: column;
  gap: 6px;
  background: rgba(255, 255, 255, 0.12);
  border-radius: 12px;
  padding: 12px;
}

.config-label {
  font-size: 13px;
  color: rgba(255, 255, 255, 0.9);
}

.config-input {
  width: 100%;
  padding: 8px 12px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  outline: none;
  color: #333;
  background: #fff;
}

.config-confirm {
  margin-top: 6px;
  padding: 9px;
  border: none;
  border-radius: 8px;
  background: #fff;
  color: #6a11cb;
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
}
</style>
