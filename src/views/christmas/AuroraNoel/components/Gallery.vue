<script setup>
import Icon from './Icon.vue'
import FileButton from './FileButton.vue'

defineProps({
  items: { type: Array, required: true },
  notice: { type: String, default: '' },
})
const emit = defineEmits(['upload', 'remove'])
</script>

<template>
  <div class="gallery-panel">
    <p>添加照片后，相框会出现在树旁。照片仅保存在当前浏览器。</p>
    <FileButton accept="image/jpeg,image/png,image/webp" multiple @files="emit('upload', $event)">
      <Icon name="image-plus" :size="16" /> 上传照片
    </FileButton>
    <p v-if="notice" class="notice" role="status">{{ notice }}</p>
    <div class="gallery-grid">
      <figure v-for="item in items" :key="item.id" class="gallery-tile">
        <img :src="item.url" :alt="item.name" loading="lazy" />
        <button
          type="button"
          class="remove-photo"
          :aria-label="'删除 ' + item.name"
          @click="emit('remove', item)"
        >
          <Icon name="trash-2" :size="15" />
        </button>
      </figure>
    </div>
    <p v-if="!items.length" class="gallery-empty">相册里还没有照片。</p>
  </div>
</template>