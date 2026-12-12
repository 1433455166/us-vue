<script setup>
import { ref, onMounted } from 'vue'

const props = defineProps({
  name: { type: String, default: '' },
  message: { type: String, default: '' },
  defaultMessage: { type: String, default: '' },
})
const emit = defineEmits(['save', 'close'])

const draftName = ref(props.name)
const draftMessage = ref(props.message)
const field = ref(null)

onMounted(() => field.value?.focus())

const nextName = () => draftName.value.trim().replace(/\s+/g, ' ')
const nextMessage = () => draftMessage.value.trim().replace(/\s+/g, ' ') || props.defaultMessage
const preview = () => (nextName() ? nextName() + '，' : '') + nextMessage()

function save() {
  emit('save', { name: nextName(), message: nextMessage() })
  emit('close')
}
</script>

<template>
  <div class="blessing-form">
    <section class="panel-section">
      <h3>祝福对象</h3>
      <input
        ref="field"
        v-model="draftName"
        class="text-field"
        maxlength="24"
        placeholder="输入名字（可留空）"
        autocomplete="off"
      />
      <h3 class="field-title">祝福语</h3>
      <textarea
        v-model="draftMessage"
        class="text-field"
        maxlength="60"
        rows="3"
        placeholder="写下想对朋友说的话"
      />
      <p class="name-preview">{{ preview() }}</p>
      <div class="name-actions">
        <button type="button" class="secondary" @click="save">保存祝福</button>
      </div>
    </section>
  </div>
</template>