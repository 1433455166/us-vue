<template>
  <div class="input-area">
    <div class="input-tools">
      <div class="mode-tabs">
        <button class="mode-btn" :class="{ active: mode === 'chat' }" @click="$emit('setMode', 'chat')">对话</button>
        <button class="mode-btn" :class="{ active: mode === 'image' }" @click="$emit('setMode', 'image')">生图</button>
      </div>
    </div>
    <div class="input-row">
      <textarea
        ref="inputRef"
        v-model="text"
        class="input-textarea"
        rows="1"
        :placeholder="mode === 'image' ? '描述要生成的图片，Enter 发送' : '请输入消息，Enter 发送，Shift + Enter 换行'"
        @input="autoResize"
        @keydown="onKeydown"
      />
      <button
        v-if="!loading"
        class="send-btn"
        :disabled="!text.trim()"
        @click="$emit('send')"
      >发送</button>
      <button
        v-else
        class="send-btn stop"
        @click="$emit('stop')"
      >停止</button>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick } from 'vue'

defineProps({
  mode: { type: String, default: 'chat' },
  loading: { type: Boolean, default: false }
})
const emit = defineEmits(['send', 'stop', 'setMode'])

const text = defineModel({ type: String, default: '' })
const inputRef = ref(null)

function autoResize() {
  const el = inputRef.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = Math.min(el.scrollHeight, 120) + 'px'
}

function onKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    emit('send')
  }
}

watch(text, (v) => {
  if (!v) {
    nextTick(() => {
      if (inputRef.value) inputRef.value.style.height = 'auto'
    })
  }
})
</script>

<style scoped>
.input-area {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  background: #fff;
  border-top: 1px solid #ececec;
  flex-shrink: 0;
}

.input-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.mode-tabs {
  display: flex;
  gap: 4px;
  background: #f0f0f5;
  border-radius: 16px;
  padding: 3px;
}

.mode-btn {
  padding: 5px 12px;
  border: none;
  border-radius: 13px;
  background: transparent;
  color: #666;
  font-size: 13px;
  cursor: pointer;
}

.mode-btn.active {
  background: #fff;
  color: #6a11cb;
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.1);
}

.input-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.input-textarea {
  flex: 1;
  min-height: 38px;
  padding: 8px 12px;
  border: 1px solid #e0e0e0;
  border-radius: 12px;
  font-size: 14px;
  font-family: inherit;
  line-height: 1.5;
  outline: none;
  resize: none;
  max-height: 120px;
  overflow-y: auto;
}

.input-textarea::placeholder {
  font-size: 11px;
  color: #aaa;
}

.input-textarea:focus {
  border-color: #667eea;
}

.send-btn {
  padding: 10px 20px;
  border: none;
  border-radius: 22px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  flex-shrink: 0;
}

.send-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.send-btn.stop {
  background: #ef4444;
}
</style>
