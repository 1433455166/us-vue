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
          <button class="icon-btn add" aria-label="新建会话" @click="newSession">＋</button>
        </div>
      </div>

      <ConfigPanel
        v-if="showConfig"
        v-model:base-url="config.baseUrl"
        v-model:api-key="config.apiKey"
        :loading="isLoadingModels"
        @confirm="confirmConfig"
      />
    </header>

    <div class="ai-body">
      <div class="ai-main">
        <div class="messages" ref="messagesRef" @scroll="onMessagesScroll">
          <div v-if="activeSession && activeSession.messages.length === 0" class="empty">
            <div class="empty-icon">🤖</div>
            <p class="empty-title">开始新的对话</p>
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
          v-model="input"
          :mode="mode"
          :loading="loading"
          @set-mode="setMode"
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
        @delete="deleteSession"
        @rename="renameSession"
      />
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
import { ref } from 'vue'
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
  isLoadingModels,
  activeSession,
  newSession,
  switchSession,
  deleteSession,
  deleteMessage,
  renameSession,
  toggleConfig,
  confirmConfig,
  setMode,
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

function toggleSessions() {
  showSessions.value = !showSessions.value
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

@media (min-width: 768px) {
  .panel-toggle {
    display: none;
  }
}
</style>
