<template>
  <div v-if="open" class="panel-mask" @click="$emit('close')"></div>

  <aside class="session-panel" :class="{ open }">
    <div class="panel-head">
      <span class="panel-title">会话列表</span>
      <button class="panel-close" aria-label="关闭" @click="$emit('close')">×</button>
    </div>

    <div class="session-list">
      <div
        v-for="s in sessions"
        :key="s.id"
        class="session-item"
        :class="{ active: s.id === activeId }"
        @click="$emit('switch', s.id)"
      >
        <div class="item-main">
          <input
            v-if="editingId === s.id"
            ref="editInputRef"
            v-model="draftTitle"
            class="item-input"
            @click.stop
            @keydown.enter.prevent="commitRename(s.id)"
            @keydown.esc.prevent="cancelEdit"
            @blur="commitRename(s.id)"
          />
          <template v-else>
            <span class="item-title">
              <span class="item-type" :class="s.type">{{ s.type === 'image' ? '生图' : '对话' }}</span>
              {{ s.title }}
            </span>
            <span class="item-expire" :class="{ expired: isExpired(s) }">{{ formatRemaining(s) }}</span>
          </template>
        </div>

        <div v-if="editingId !== s.id" class="item-actions">
          <button class="item-btn" title="重命名" @click.stop="startEdit(s)">✎</button>
          <button class="item-btn" title="删除会话" @click.stop="$emit('delete', s.id)">×</button>
        </div>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { ref, nextTick, onMounted, onBeforeUnmount } from 'vue'

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000

const props = defineProps({
  sessions: { type: Array, default: () => [] },
  activeId: { type: String, default: '' },
  open: { type: Boolean, default: false }
})
const emit = defineEmits(['switch', 'delete', 'rename', 'close'])

const editingId = ref('')
const draftTitle = ref('')
const editInputRef = ref(null)
const now = ref(Date.now())
let timer = null

function startEdit(s) {
  editingId.value = s.id
  draftTitle.value = s.title
  nextTick(() => {
    editInputRef.value?.focus()
    editInputRef.value?.select()
  })
}

function commitRename(id) {
  if (editingId.value !== id) return
  editingId.value = ''
  const title = draftTitle.value.trim()
  if (title && title !== props.sessions.find((s) => s.id === id)?.title) {
    emit('rename', id, title)
  }
}

function cancelEdit() {
  editingId.value = ''
}

function isExpired(s) {
  return !!s.startedAt && s.startedAt + SEVEN_DAYS - now.value <= 0
}

function formatRemaining(s) {
  if (!s.startedAt) return '有效期 7 天'
  const remain = s.startedAt + SEVEN_DAYS - now.value
  if (remain <= 0) return '已到期'
  const days = Math.floor(remain / 86400000)
  if (days >= 1) return `剩余 ${days} 天`
  const hours = Math.floor(remain / 3600000)
  if (hours >= 1) return `剩余 ${hours} 小时`
  const mins = Math.max(1, Math.floor(remain / 60000))
  return `剩余 ${mins} 分钟`
}

onMounted(() => {
  timer = setInterval(() => {
    now.value = Date.now()
  }, 60 * 1000)
})

onBeforeUnmount(() => clearInterval(timer))
</script>

<style scoped>
.panel-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  z-index: 80;
}

.session-panel {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: 280px;
  max-width: 82vw;
  background: #fff;
  z-index: 90;
  display: flex;
  flex-direction: column;
  transform: translateX(100%);
  transition: transform 0.25s ease;
  box-shadow: -4px 0 16px rgba(0, 0, 0, 0.1);
}

.session-panel.open {
  transform: translateX(0);
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid #ececec;
  flex-shrink: 0;
}

.panel-title {
  font-size: 16px;
  font-weight: 700;
  color: #333;
}

.panel-close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: 50%;
  background: #f0f0f5;
  color: #666;
  font-size: 18px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.session-list {
  flex: 1;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.session-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px;
  border-radius: 12px;
  background: #f7f7fa;
  cursor: pointer;
  transition: all 0.2s;
}

.session-item:hover {
  background: #eeeef4;
}

.session-item.active {
  background: linear-gradient(135deg, #6a11cb 0%, #2575fc 100%);
  color: #fff;
}

.item-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  text-align: left;
  gap: 4px;
}

.item-title {
  font-size: 14px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.item-type {
  display: inline-block;
  margin-right: 4px;
  padding: 1px 6px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 600;
  background: #e0e7ff;
  color: #4f46e5;
  vertical-align: 1px;
}

.item-type.image {
  background: #fce7f3;
  color: #db2777;
}

.session-item.active .item-type {
  background: rgba(255, 255, 255, 0.3);
  color: #fff;
}

.item-expire {
  font-size: 11px;
  color: #999;
}

.session-item.active .item-expire {
  color: rgba(255, 255, 255, 0.8);
}

.item-expire.expired {
  color: #e05c5c;
}

.session-item.active .item-expire.expired {
  color: #ffd1d1;
}

.item-actions {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.item-btn {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 6px;
  background: transparent;
  color: #888;
  font-size: 14px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.item-btn:hover {
  background: rgba(0, 0, 0, 0.1);
}

.session-item.active .item-btn {
  color: #fff;
}

.session-item.active .item-btn:hover {
  background: rgba(255, 255, 255, 0.2);
}

.item-input {
  width: 100%;
  padding: 4px 8px;
  border: 1px solid #6a11cb;
  border-radius: 8px;
  font-size: 13px;
  outline: none;
  color: #333;
  background: #fff;
}

@media (min-width: 768px) {
  .panel-mask {
    display: none;
  }

  .session-panel {
    position: static;
    width: 260px;
    max-width: none;
    transform: none;
    box-shadow: none;
    border-left: 1px solid #ececec;
    flex-shrink: 0;
  }

  .panel-close {
    display: none;
  }
}
</style>
