<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'

const props = defineProps({
  kind: { type: String, required: true },
})
const emit = defineEmits(['close'])

const titles = { settings: '圣诞布置', gallery: '回忆相册', name: '编辑祝福', help: '操作指南' }
const dialogRef = ref(null)

onMounted(() => {
  const dialog = dialogRef.value
  if (dialog && !dialog.open) dialog.showModal()
})
onBeforeUnmount(() => {
  if (dialogRef.value?.open) dialogRef.value.close()
})
</script>

<template>
  <dialog class="panel" ref="dialogRef" aria-labelledby="panel-title"
    @cancel.prevent="emit('close')"
    @click="e => { if (e.target === e.currentTarget) emit('close') }">
    <div class="panel-inner">
      <header class="panel-heading">
        <h2 id="panel-title">{{ titles[kind] }}</h2>
        <button type="button" class="icon-button" aria-label="关闭面板" @click="emit('close')">
          <Icon name="x" :size="19"/>
        </button>
      </header>
      <div class="panel-content"><slot/></div>
    </div>
  </dialog>
</template>