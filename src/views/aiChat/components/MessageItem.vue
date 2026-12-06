<template>
  <div class="msg" :class="message.role">
    <div class="msg-wrap">
      <div
        class="msg-content"
        :class="{ typing: !message.content && !message.image, image: message.image }"
        @touchstart="startPress"
        @touchmove="cancelPress"
        @touchend="cancelPress"
      >
        <img
          v-if="message.image"
          :src="message.image"
          class="msg-image"
          alt="生成的图片"
          @click="$emit('preview', message.image)"
        />
        <span v-else-if="message.content" class="msg-text">{{ message.content }}</span>
        <span v-else-if="loading && message.role === 'assistant'" class="msg-text">
          {{ mode === 'image' ? '正在生成图片…' : '正在思考…' }}
        </span>
      </div>

      <div class="msg-meta">
        <div class="msg-actions">
          <button v-if="message.image" class="msg-action" title="下载" @click="$emit('download', message.image)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 3v12"></path>
              <path d="m7 10 5 5 5-5"></path>
              <path d="M5 21h14"></path>
            </svg>
          </button>
          <button v-if="message.content" class="msg-action msg-copy-btn" title="复制" @click="$emit('copy', message.content)">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="9" y="9" width="13" height="13" rx="2"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          </button>
          <span class="msg-time">{{ formatTime(message.timestamp) }}</span>
        </div>
        <span v-if="message.model" class="msg-model">{{ message.model }}</span>
      </div>
    </div>

    <div v-if="menu.show" class="msg-menu-mask" @click="closeMenu" @touchstart="closeMenu"></div>
    <div
      v-if="menu.show"
      class="msg-menu"
      :style="{ left: menu.x + 'px', top: menu.y + 'px' }"
      @click.stop
      @touchstart.stop
    >
      <button class="menu-btn" @click="doCopy">复制</button>
      <button class="menu-btn" @click="doDelete">删除</button>
    </div>
  </div>
</template>

<script setup>
import { ref } from 'vue'

const props = defineProps({
  message: { type: Object, required: true },
  loading: { type: Boolean, default: false },
  mode: { type: String, default: 'chat' }
})
const emit = defineEmits(['copy', 'preview', 'download', 'delete'])

const menu = ref({ show: false, x: 0, y: 0 })
let pressTimer = null

function startPress(e) {
  if (!props.message.content) return
  const t = e.touches && e.touches[0]
  if (!t) return
  pressTimer = setTimeout(() => {
    menu.value = {
      show: true,
      x: Math.min(t.clientX, window.innerWidth - 140),
      y: Math.min(t.clientY + 8, window.innerHeight - 90)
    }
  }, 500)
}

function cancelPress() {
  if (pressTimer) {
    clearTimeout(pressTimer)
    pressTimer = null
  }
}

function closeMenu() {
  menu.value.show = false
}

function doCopy() {
  emit('copy', props.message.content)
  closeMenu()
}

function doDelete() {
  emit('delete', props.message.id)
  closeMenu()
}

function pad(n) {
  return n < 10 ? '0' + n : '' + n
}

function formatTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const now = new Date()
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  if (d.toDateString() === now.toDateString()) return hm
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hm}`
}
</script>

<style scoped>
.msg {
  display: flex;
  margin-bottom: 12px;
}

.msg.user {
  justify-content: flex-end;
}

.msg.assistant {
  justify-content: flex-start;
}

.msg-wrap {
  max-width: 76%;
  display: flex;
  flex-direction: column;
}

.msg.user .msg-wrap {
  align-items: flex-end;
}

.msg.assistant .msg-wrap {
  align-items: flex-start;
}

.msg-content {
  max-width: 100%;
  padding: 10px 14px;
  border-radius: 16px;
  font-size: 14px;
  line-height: 1.6;
  word-break: break-word;
}

.msg-content.image {
  width: fit-content;
  padding: 6px;
}

.msg.user .msg-content {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  border-bottom-right-radius: 4px;
}

.msg.assistant .msg-content {
  background: #fff;
  color: #333;
  border: 1px solid #e8e8e8;
  border-bottom-left-radius: 4px;
}

.msg-content.typing {
  color: #999;
}

.msg-image {
  display: block;
  max-width: 70vw;
  max-height: 40vh;
  border-radius: 8px;
  cursor: zoom-in;
}

.msg-text {
  -webkit-user-select: none;
  user-select: none;
  -webkit-touch-callout: none;
}

.msg-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
}

.msg.assistant .msg-meta {
  align-items: center;
}

.msg-model {
  font-size: 11px;
  color: #999;
}

.msg-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.msg-action {
  width: 26px;
  height: 26px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 6px;
  background: #eee;
  color: #888;
  cursor: pointer;
}

.msg-action:hover {
  background: #ddd;
}

.msg-copy-btn {
  display: none;
}

.msg-time {
  display: none;
  font-size: 11px;
  color: #aaa;
}

.msg-menu-mask {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(0, 0, 0, 0.15);
}

.msg-menu {
  position: fixed;
  z-index: 201;
  display: flex;
  gap: 6px;
  padding: 6px;
  background: #fff;
  border-radius: 10px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
}

.menu-btn {
  padding: 6px 14px;
  border: none;
  border-radius: 6px;
  background: #f0f0f5;
  color: #333;
  font-size: 13px;
  cursor: pointer;
}

.menu-btn:active {
  background: #ddd;
}

@media (min-width: 768px) {
  .msg-copy-btn {
    display: inline-flex;
  }

  .msg-time {
    display: inline;
  }

  .msg-text {
    -webkit-user-select: text;
    user-select: text;
  }

  .msg-image {
    max-width: 360px;
    max-height: 320px;
  }
}
</style>
