<template>
  <div class="ai-chat">
    <header class="ai-header">
      <AppTopSpace />
      <div class="ai-toolbar">
        <button class="icon-btn" aria-label="返回" @click="goBack">←</button>
        <span class="ai-title">AI 聊天</span>
        <div class="toolbar-actions">
          <button class="icon-btn panel-toggle" aria-label="会话列表" @click="toggleSessions">
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <path d="M8 6h13M8 12h13M8 18h13"></path>
              <path d="M3 6h.01M3 12h.01M3 18h.01"></path>
            </svg>
          </button>
          <button class="icon-btn" :class="{ active: showConfig }" aria-label="API 设置" @click="toggleConfig">⚙️</button>
          <button class="icon-btn add" aria-label="新建会话" @click="showNewDialog = true">＋</button>
        </div>
      </div>

      <ConfigPanel
        v-if="showConfig"
        v-model:base-url="config.baseUrl"
        v-model:api-key="config.apiKey"
        :loading="isLoadingModels"
        @confirm="confirmConfig"
      />

      <div class="model-bar">
        <label class="model-label">对话</label>
        <select v-model="chatModelId" class="model-select" :disabled="!chatModels.length" @change="saveModelConfig">
          <option value="" disabled>请选择对话模型</option>
          <option v-for="m in chatModels" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select>
        <label class="model-label">生图</label>
        <select v-model="imageModelId" class="model-select" :disabled="!imageModels.length" @change="saveModelConfig">
          <option value="" disabled>请选择生图模型</option>
          <option v-for="m in imageModels" :key="m.id" :value="m.id">{{ m.name }}</option>
        </select>
      </div>
    </header>

    <div class="ai-body">
      <div class="ai-main">
        <div class="messages" ref="messagesRef" @scroll="onMessagesScroll">
          <div v-if="!activeSession" class="empty">
            <div class="empty-icon">👋</div>
            <p class="empty-title">选择会话类型</p>
            <p class="empty-desc">开始对话或生成图片</p>
            <div class="welcome-actions">
              <button class="welcome-btn" @click="showNewDialog = true">＋ 新建会话</button>
            </div>
          </div>

          <div v-else-if="activeSession.messages.length === 0" class="empty">
            <div class="empty-icon">{{ mode === 'image' ? '🎨' : '🤖' }}</div>
            <p class="empty-title">{{ mode === 'image' ? '开始生成图片' : '开始新的对话' }}</p>
            <p class="empty-desc">发送第一条消息后，会话将保留 7 天</p>
          </div>

          <MessageItem
            v-for="m in (activeSession ? activeSession.messages : [])"
            :key="m.id"
            :message="m"
            :loading="loading"
            :mode="mode"
            @copy="copyText"
            @preview="openPreview"
            @download="downloadImage"
            @delete="handleDelete"
          />

          <button v-if="showScrollBottom" class="scroll-bottom" aria-label="回到底部" @click="scrollToBottom">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 5v14"></path>
              <path d="m19 12-7 7-7-7"></path>
            </svg>
          </button>
        </div>

        <ChatInput
          v-if="activeSession"
          v-model="input"
          :mode="mode"
          :loading="loading"
          @send="send"
          @stop="stop"
        />

        <p class="disclaimer">内容由 AI 生成，可能不准确，请仔细甄别；聊天记录仅保存在本机</p>
      </div>

      <SessionPanel
        :sessions="sessions"
        :active-id="activeSessionId"
        :open="showSessions"
        @close="showSessions = false"
        @switch="handleSwitch"
        @delete="askDeleteSession"
        @rename="renameSession"
      />
    </div>

    <div v-if="showNewDialog" class="new-session-mask" @click="showNewDialog = false">
      <div class="new-session-box" @click.stop>
        <p class="new-session-title">选择会话类型</p>
        <button class="new-session-btn chat" :disabled="!chatModels.length" @click="createNewSession('chat')">💬 对话会话</button>
        <button class="new-session-btn image" :disabled="!imageModels.length" @click="createNewSession('image')">🎨 生图会话</button>
        <p v-if="!chatModels.length || !imageModels.length" class="new-session-hint">请先在右上角 ⚙️ 配置可用模型</p>
        <button class="new-session-cancel" @click="showNewDialog = false">取消</button>
      </div>
    </div>

    <div v-if="showDeleteDialog" class="new-session-mask" @click="showDeleteDialog = false">
      <div class="new-session-box" @click.stop>
        <p class="new-session-title">删除会话</p>
        <p class="delete-tip">确定要删除该会话吗？删除后不可恢复。</p>
        <button class="new-session-btn danger" @click="confirmDeleteSession">确认删除</button>
        <button class="new-session-cancel" @click="showDeleteDialog = false">取消</button>
      </div>
    </div>

    <div v-if="previewUrl" class="preview-mask" @click="closePreview">
      <div class="preview-box" @click.stop>
        <img :src="previewUrl" class="preview-img" alt="大图预览" />
        <div class="preview-actions">
          <button class="preview-btn" @click="downloadImage(previewUrl)">下载</button>
          <button class="preview-btn" @click="closePreview">关闭</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'
import ConfigPanel from './components/ConfigPanel.vue'
import SessionPanel from './components/SessionPanel.vue'
import MessageItem from './components/MessageItem.vue'
import ChatInput from './components/ChatInput.vue'
import { useAiChat } from './useAiChat'

const {
  sessions,
  activeSessionId,
  input,
  loading,
  showConfig,
  showScrollBottom,
  previewUrl,
  messagesRef,
  config,
  mode,
  chatModelId,
  imageModelId,
  chatModels,
  imageModels,
  isLoadingModels,
  activeSession,
  newSession,
  switchSession,
  deleteSession,
  deleteMessage,
  renameSession,
  toggleConfig,
  confirmConfig,
  saveModelConfig,
  goBack,
  send,
  stop,
  copyText,
  downloadImage,
  openPreview,
  closePreview,
  scrollToBottom,
  onMessagesScroll
} = useAiChat()

const showSessions = ref(false)
const showNewDialog = ref(false)
const showDeleteDialog = ref(false)
const pendingDeleteId = ref('')

function toggleSessions() {
  showSessions.value = !showSessions.value
}

function createNewSession(type) {
  newSession(type)
  showNewDialog.value = false
}

function askDeleteSession(id) {
  pendingDeleteId.value = id
  showDeleteDialog.value = true
}

function confirmDeleteSession() {
  if (pendingDeleteId.value) {
    deleteSession(pendingDeleteId.value)
  }
  pendingDeleteId.value = ''
  showDeleteDialog.value = false
}

function handleSwitch(id) {
  switchSession(id)
  showSessions.value = false
}

function handleDelete(id) {
  if (activeSession.value) {
    deleteMessage(activeSession.value.id, id)
  }
}

onMounted(() => {
  if (!activeSession.value) {
    showNewDialog.value = true
  }
})
</script>

<style scoped>
.ai-chat {
  height: var(--app-full-vh);
  display: flex;
  flex-direction: column;
  background: #f5f6fa;
  color: #333;
}

.ai-header {
  background: linear-gradient(135deg, #6a11cb 0%, #2575fc 100%);
  color: #fff;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.ai-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.ai-title {
  font-size: 18px;
  font-weight: 700;
  flex: 1;
}

.toolbar-actions {
  display: flex;
  gap: 8px;
}

.icon-btn {
  width: 34px;
  height: 34px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  font-size: 18px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.2s;
}

.icon-btn:hover,
.icon-btn.active {
  background: rgba(255, 255, 255, 0.35);
}

.icon-btn.add {
  font-size: 20px;
}

.ai-body {
  flex: 1;
  display: flex;
  min-height: 0;
}

.ai-main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.messages {
  flex: 1;
  padding: 16px 14px;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.empty {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #999;
  gap: 8px;
}

.empty-icon {
  font-size: 44px;
}

.empty-title {
  font-size: 17px;
  color: #555;
  font-weight: 600;
}

.empty-desc {
  font-size: 13px;
}

.welcome-actions {
  display: flex;
  gap: 12px;
  margin-top: 8px;
}

.welcome-btn {
  padding: 10px 22px;
  border: none;
  border-radius: 24px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
}

.scroll-bottom {
  position: sticky;
  bottom: 10px;
  padding: 0;
  display: flex;
  width: 36px;
  height: 36px;
  margin: 0 auto;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
}

.disclaimer {
  font-size: 11px;
  color: #aaa;
  text-align: center;
  padding: 6px 12px;
  background: #fff;
  flex-shrink: 0;
}

.preview-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.preview-box {
  max-width: 92vw;
  max-height: 92vh;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.preview-img {
  max-width: 92vw;
  max-height: 78vh;
  border-radius: 8px;
  object-fit: contain;
}

.preview-actions {
  display: flex;
  gap: 12px;
}

.preview-btn {
  padding: 8px 20px;
  border: none;
  border-radius: 20px;
  background: #fff;
  color: #333;
  font-size: 14px;
  cursor: pointer;
}

.new-session-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 110;
}

.new-session-box {
  width: 260px;
  padding: 20px;
  border-radius: 16px;
  background: #fff;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.new-session-title {
  margin: 0;
  text-align: center;
  font-size: 16px;
  font-weight: 700;
  color: #333;
}

.new-session-btn {
  padding: 12px;
  border: none;
  border-radius: 12px;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  color: #fff;
}

.new-session-btn.chat {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}

.new-session-btn.image {
  background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
}

.new-session-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.new-session-hint {
  margin: 0;
  text-align: center;
  font-size: 12px;
  color: #e67e22;
}

.new-session-cancel {
  padding: 10px;
  border: none;
  border-radius: 12px;
  background: #f0f0f5;
  color: #666;
  font-size: 14px;
  cursor: pointer;
}

.new-session-btn.danger {
  background: linear-gradient(135deg, #ff6b6b 0%, #ee5a24 100%);
}

.delete-tip {
  margin: 0;
  text-align: center;
  font-size: 13px;
  color: #888;
}

.model-bar {
  width: 640px;
  display: none;
}

@media (min-width: 768px) {
  .model-bar {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .model-label {
    flex-shrink: 0;
    font-size: 12px;
    color: rgba(255, 255, 255, 0.9);
  }

  .model-select {
    flex: 1;
    min-width: 0;
    padding: 6px 8px;
    border: none;
    border-radius: 8px;
    font-size: 13px;
    color: #333;
    background: #fff;
    outline: none;
  }

  .panel-toggle {
    display: none;
  }
}
</style>
