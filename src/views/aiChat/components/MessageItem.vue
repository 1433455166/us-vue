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
        <div v-else-if="message.content" class="msg-text markdown" v-html="contentHtml"></div>
        <div v-else-if="loading && message.role === 'assistant' && mode === 'image'" class="gen-skeleton">
          <div class="gen-skeleton-img"></div>
          <div class="gen-progress">
            <div class="gen-progress-bar" :style="{ width: genProgress + '%' }"></div>
          </div>
          <div class="gen-progress-text">正在生成图片 {{ genProgress }}%</div>
        </div>
        <span v-else-if="loading && message.role === 'assistant'" class="msg-text">正在思考…</span>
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
import { ref, computed, watch, onBeforeUnmount } from 'vue'

const props = defineProps({
  message: { type: Object, required: true },
  loading: { type: Boolean, default: false },
  mode: { type: String, default: 'chat' }
})
const emit = defineEmits(['copy', 'preview', 'download', 'delete'])

const menu = ref({ show: false, x: 0, y: 0 })
let pressTimer = null

const genProgress = ref(0)
let progressTimer = null

function startGenProgress() {
  stopGenProgress()
  genProgress.value = 0
  progressTimer = setInterval(() => {
    if (genProgress.value < 90) {
      const step = Math.max(1, Math.round((90 - genProgress.value) / 8))
      genProgress.value = Math.min(90, genProgress.value + step)
    }
  }, 600)
}

function stopGenProgress() {
  if (progressTimer) {
    clearInterval(progressTimer)
    progressTimer = null
  }
}

watch(
  () => props.loading && props.message.role === 'assistant' && props.mode === 'image' && !props.message.image,
  (active) => {
    if (active) startGenProgress()
    else stopGenProgress()
  },
  { immediate: true }
)

onBeforeUnmount(() => stopGenProgress())

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function inlineMarkdown(text) {
  return text
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/~~([^~\n]+)~~/g, '<del>$1</del>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    // 流式输出末尾常是未闭合标记，这里兜底渲染并去掉孤立符号，避免闪出 ** * ` ~~
    .replace(/\*\*([^*\n]+)$/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)$/g, '$1<em>$2</em>')
    .replace(/~~([^~\n]+)$/g, '<del>$1</del>')
    .replace(/`([^`\n]+)$/g, '<code>$1</code>')
    .replace(/\*\*$/g, '')
    .replace(/(^|[^*])\*$/g, '$1')
    .replace(/~~$/g, '')
    .replace(/`$/g, '')
}

function renderMarkdown(src) {
  if (!src) return ''
  let text = escapeHtml(src)
  const codeBlocks = []
  text = text.replace(/```([\s\S]*?)```/g, (m, code) => {
    codeBlocks.push('<pre><code>' + code.replace(/^\n/, '') + '</code></pre>')
    return '\u0000' + (codeBlocks.length - 1) + '\u0000'
  })

  const lines = text.split('\n')
  const out = []
  let listType = null
  const closeList = () => {
    if (listType) {
      out.push('</' + listType + '>')
      listType = null
    }
  }

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) {
      closeList()
      continue
    }
    if (/^\u0000\d+\u0000$/.test(trimmed)) {
      closeList()
      out.push(trimmed)
      continue
    }
    let m = trimmed.match(/^(#{1,6})\s+(.*)$/)
    if (m) {
      closeList()
      const level = m[1].length
      out.push('<h' + level + '>' + inlineMarkdown(m[2]) + '</h' + level + '>')
      continue
    }
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      closeList()
      out.push('<hr/>')
      continue
    }
    if (/^&gt;\s?/.test(trimmed)) {
      closeList()
      out.push('<blockquote>' + inlineMarkdown(trimmed.replace(/^&gt;\s?/, '')) + '</blockquote>')
      continue
    }
    m = trimmed.match(/^[-*+]\s+(.*)$/)
    if (m) {
      if (listType !== 'ul') {
        closeList()
        out.push('<ul>')
        listType = 'ul'
      }
      out.push('<li>' + inlineMarkdown(m[1]) + '</li>')
      continue
    }
    m = trimmed.match(/^\d+[.)]\s+(.*)$/)
    if (m) {
      if (listType !== 'ol') {
        closeList()
        out.push('<ol>')
        listType = 'ol'
      }
      out.push('<li>' + inlineMarkdown(m[1]) + '</li>')
      continue
    }
    closeList()
    out.push('<p>' + inlineMarkdown(trimmed) + '</p>')
  }
  closeList()

  return out.join('').replace(/\u0000(\d+)\u0000/g, (m, i) => codeBlocks[Number(i)])
}

const contentHtml = computed(() => {
  if (props.message.role === 'assistant') return renderMarkdown(props.message.content)
  return escapeHtml(props.message.content)
})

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
  max-width: 100%;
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

.markdown {
  text-align: left;
  display: block;
}

.markdown :deep(p) {
  margin: 0 0 8px;
}

.markdown :deep(p:last-child) {
  margin-bottom: 0;
}

.markdown :deep(h1),
.markdown :deep(h2),
.markdown :deep(h3),
.markdown :deep(h4),
.markdown :deep(h5),
.markdown :deep(h6) {
  margin: 12px 0 6px;
  font-weight: 700;
  line-height: 1.4;
}

.markdown :deep(h1) { font-size: 18px; }
.markdown :deep(h2) { font-size: 17px; }
.markdown :deep(h3) { font-size: 16px; }
.markdown :deep(h4) { font-size: 15px; }
.markdown :deep(h5),
.markdown :deep(h6) { font-size: 14px; }

.markdown :deep(ul),
.markdown :deep(ol) {
  margin: 0 0 8px;
  padding-left: 20px;
}

.markdown :deep(li) {
  margin: 2px 0;
}

.markdown :deep(strong) {
  font-weight: 700;
}

.markdown :deep(em) {
  font-style: italic;
}

.markdown :deep(code) {
  padding: 1px 5px;
  border-radius: 4px;
  background: #f0f0f0;
  font-family: Menlo, Monaco, Consolas, 'Courier New', monospace;
  font-size: 12px;
  color: #d14;
}

.markdown :deep(pre) {
  margin: 8px 0;
  padding: 10px;
  border-radius: 8px;
  background: #f6f8fa;
  overflow-x: auto;
}

.markdown :deep(pre code) {
  padding: 0;
  background: transparent;
  color: #333;
}

.markdown :deep(a) {
  color: #667eea;
  text-decoration: none;
}

.markdown :deep(a:hover) {
  text-decoration: underline;
}

.markdown :deep(blockquote) {
  margin: 8px 0;
  padding: 4px 12px;
  border-left: 3px solid #ddd;
  color: #666;
}

.markdown :deep(hr) {
  margin: 10px 0;
  border: none;
  border-top: 1px solid #eee;
}

.gen-skeleton {
  width: 220px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.gen-skeleton-img {
  width: 100%;
  height: 140px;
  border-radius: 8px;
  background: linear-gradient(90deg, #f0f0f0 25%, #e6e6e6 37%, #f0f0f0 63%);
  background-size: 400% 100%;
  animation: skeleton-shimmer 1.4s ease infinite;
}

@keyframes skeleton-shimmer {
  0% { background-position: 100% 0; }
  100% { background-position: 0 0; }
}

.gen-progress {
  height: 6px;
  border-radius: 3px;
  background: #eee;
  overflow: hidden;
}

.gen-progress-bar {
  height: 100%;
  border-radius: 3px;
  background: linear-gradient(90deg, #f093fb 0%, #f5576c 100%);
  transition: width 0.5s ease;
}

.gen-progress-text {
  font-size: 12px;
  color: #999;
  text-align: center;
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
  .msg-wrap {
    max-width: 76%;
  }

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
