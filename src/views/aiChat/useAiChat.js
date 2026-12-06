import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import message from '../../utils/message'
import { normalizeBaseUrl, resolveRequestBaseUrl, fetchModels, streamChat, generateImage } from './aiApi'

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000
const STORAGE_KEY = 'ai_chat_sessions_v1'
const CONFIG_KEY = 'ai_chat_config_v1'

export function useAiChat() {
  const router = useRouter()

  const sessions = ref([])
  const activeSessionId = ref(null)
  const input = ref('')
  const loading = ref(false)
  const showConfig = ref(false)
  const showScrollBottom = ref(false)
  const previewUrl = ref('')
  const messagesRef = ref(null)

  const config = reactive({ baseUrl: '', apiKey: '', models: [] })
  const currentModelId = ref('')
  const mode = ref('chat')
  const isLoadingModels = ref(false)

  let abortController = null
  let idCounter = 0

  const activeSession = computed(() => sessions.value.find((s) => s.id === activeSessionId.value) || sessions.value[0] || null)

  function genId() {
    return `${Date.now()}_${idCounter++}`
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ sessions: sessions.value, activeSessionId: activeSessionId.value }))
    } catch (e) {}
  }

  function loadConfig() {
    try {
      const raw = localStorage.getItem(CONFIG_KEY)
      if (!raw) return
      const data = JSON.parse(raw)
      config.baseUrl = data.baseUrl || ''
      config.apiKey = data.apiKey || ''
      config.models = Array.isArray(data.models) ? data.models : []
      currentModelId.value = data.currentModelId || config.models[0]?.id || ''
    } catch (e) {}
  }

  function saveConfig() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...config, currentModelId: currentModelId.value }))
    } catch (e) {}
  }

  function toggleConfig() {
    showConfig.value = !showConfig.value
  }

  function cleanupExpired() {
    const now = Date.now()
    const before = sessions.value.length
    sessions.value = sessions.value.filter((s) => !s.startedAt || now - s.startedAt <= SEVEN_DAYS)
    if (sessions.value.length !== before && !sessions.value.some((s) => s.id === activeSessionId.value)) {
      activeSessionId.value = sessions.value[0]?.id ?? null
    }
  }

  function createSession() {
    const session = {
      id: genId(),
      title: '新会话',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      startedAt: null,
      messages: []
    }
    sessions.value.unshift(session)
    return session
  }

  function newSession() {
    const session = createSession()
    activeSessionId.value = session.id
    persist()
    nextTick(scrollToBottom)
  }

  function switchSession(id) {
    cleanupExpired()
    if (id === activeSessionId.value) return
    activeSessionId.value = id
    persist()
    nextTick(scrollToBottom)
  }

  function deleteSession(id) {
    if (sessions.value.length <= 1) {
      const s = sessions.value[0]
      s.messages = []
      s.title = '新会话'
      s.startedAt = null
      s.updatedAt = Date.now()
      activeSessionId.value = s.id
      persist()
      return
    }
    sessions.value = sessions.value.filter((s) => s.id !== id)
    if (activeSessionId.value === id) {
      activeSessionId.value = sessions.value[0]?.id ?? null
    }
    persist()
  }

  function renameSession(id, title) {
    const s = sessions.value.find((x) => x.id === id)
    if (s) {
      s.title = title
      s.updatedAt = Date.now()
      persist()
    }
  }

  function deleteMessage(sessionId, messageId) {
    const s = sessions.value.find((x) => x.id === sessionId)
    if (!s) return
    s.messages = s.messages.filter((m) => m.id !== messageId)
    s.updatedAt = Date.now()
    persist()
  }

  async function confirmConfig() {
    if (!config.baseUrl.trim()) {
      message.warning('请输入 API 地址')
      return
    }
    if (!config.apiKey.trim()) {
      message.warning('请输入 API Key')
      return
    }
    config.baseUrl = normalizeBaseUrl(config.baseUrl)
    isLoadingModels.value = true
    let list = []
    try {
      list = await fetchModels({ baseUrl: config.baseUrl, apiKey: config.apiKey })
    } catch (e) {
      message.warning(`获取模型列表失败：${e?.message || '请检查 API 服务是否可用'}`)
      return
    } finally {
      isLoadingModels.value = false
    }
    if (!list.length) {
      message.warning('未获取到可用模型，请检查 API 地址与 Key')
      return
    }
    config.models = list
    if (!config.models.some((m) => m.id === currentModelId.value)) {
      currentModelId.value = list[0].id
    }
    saveConfig()
    showConfig.value = false
    message.success(`API 配置已保存，共 ${list.length} 个可用模型`)
  }

  function setMode(m) {
    mode.value = m
  }

  function buildCandidates() {
    const list = config.models || []
    if (!list.length) return []
    const ids = list.map((m) => m.id)
    if (currentModelId.value && ids.includes(currentModelId.value)) {
      const idx = ids.indexOf(currentModelId.value)
      return [...ids.slice(idx), ...ids.slice(0, idx)]
    }
    return ids
  }

  function goBack() {
    router.push('/index')
  }

  function scrollToBottom() {
    const el = messagesRef.value
    if (el) {
      el.scrollTop = el.scrollHeight
      showScrollBottom.value = false
    }
  }

  function onMessagesScroll() {
    const el = messagesRef.value
    if (!el) return
    showScrollBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight > 60
  }

  async function send() {
    const text = input.value.trim()
    if (!text || loading.value) return
    if (!config.baseUrl || !config.apiKey) {
      message.warning('请先配置 API 地址与 Key')
      showConfig.value = true
      return
    }
    if (!config.models.length) {
      message.warning('请先配置并获取可用模型')
      showConfig.value = true
      return
    }

    cleanupExpired()

    let session = activeSession.value
    if (!session) {
      session = createSession()
      activeSessionId.value = session.id
    }
    if (!session.startedAt) {
      session.startedAt = Date.now()
    }

    session.messages.push({ id: genId(), role: 'user', content: text, timestamp: Date.now() })
    if (!session.title || session.title === '新会话') {
      session.title = text.length > 20 ? text.slice(0, 20) : text
    }
    session.updatedAt = Date.now()
    input.value = ''
    persist()
    nextTick(scrollToBottom)

    loading.value = true

    const aiId = genId()
    const aiMsg = { id: aiId, role: 'assistant', content: '', image: '', model: '', timestamp: Date.now() }
    session.messages.push(aiMsg)
    nextTick(scrollToBottom)

    const controller = new AbortController()
    abortController = controller

    try {
      if (mode.value === 'image') {
        await runImageGeneration(text, aiMsg, controller)
      } else {
        await runChat(session, aiMsg, controller)
      }
    } finally {
      loading.value = false
      abortController = null
      session.updatedAt = Date.now()
      persist()
    }
  }

  async function runChat(session, aiMsg, controller) {
    const history = session.messages
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && m.content)
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }))

    const { baseUrl, proxyTarget } = resolveRequestBaseUrl(config.baseUrl)
    const candidates = buildCandidates()
    let full = ''
    let usedModelId = ''
    let lastError = null

    for (const modelId of candidates) {
      if (controller.signal.aborted) break
      try {
        full = await streamChat({
          baseUrl,
          apiKey: config.apiKey,
          model: modelId,
          messages: history,
          signal: controller.signal,
          proxyTarget,
          onDelta: (t) => {
            full = t
            aiMsg.content = t
            session.updatedAt = Date.now()
            persist()
            nextTick(scrollToBottom)
          }
        })
        usedModelId = modelId
        break
      } catch (e) {
        if (e?.name === 'AbortError') {
          lastError = e
          break
        }
        lastError = e
        full = ''
        aiMsg.content = ''
      }
    }

    if (usedModelId) {
      currentModelId.value = usedModelId
      saveConfig()
      const usedModel = config.models.find((m) => m.id === usedModelId)
      aiMsg.model = usedModel?.name || usedModel?.id || usedModelId
      if (!full) aiMsg.content = '（无回复内容）'
    } else if (lastError?.name === 'AbortError') {
      aiMsg.content = full ? `${full} （已停止生成）` : '（已停止生成）'
    } else {
      aiMsg.content = `请求失败：${lastError?.message || '无可用模型'}`
    }
  }

  async function runImageGeneration(text, aiMsg, controller) {
    const { baseUrl, proxyTarget } = resolveRequestBaseUrl(config.baseUrl)
    const candidates = buildCandidates()
    let imageUrl = ''
    let usedModelId = ''
    let lastError = null

    for (const modelId of candidates) {
      if (controller.signal.aborted) break
      try {
        imageUrl = await generateImage({
          baseUrl,
          apiKey: config.apiKey,
          model: modelId,
          prompt: text,
          signal: controller.signal,
          proxyTarget
        })
        usedModelId = modelId
        break
      } catch (e) {
        if (e?.name === 'AbortError') {
          lastError = e
          break
        }
        lastError = e
      }
    }

    if (usedModelId) {
      currentModelId.value = usedModelId
      saveConfig()
      const usedModel = config.models.find((m) => m.id === usedModelId)
      aiMsg.model = usedModel?.name || usedModel?.id || usedModelId
      aiMsg.image = imageUrl
    } else if (lastError?.name === 'AbortError') {
      aiMsg.content = '（已停止生成）'
    } else {
      aiMsg.content = `生图失败：${lastError?.message || '无可用模型'}`
    }
  }

  function stop() {
    abortController?.abort()
  }

  function triggerDownload(href, filename) {
    const a = document.createElement('a')
    a.href = href
    a.download = filename
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }

  function downloadImage(url) {
    if (!url) return
    if (url.startsWith('data:')) {
      triggerDownload(url, `ai_image_${Date.now()}.png`)
      return
    }
    fetch(url)
      .then((r) => r.blob())
      .then((blob) => {
        const objectUrl = URL.createObjectURL(blob)
        triggerDownload(objectUrl, `ai_image_${Date.now()}.png`)
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
      })
      .catch(() => {
        window.open(url, '_blank')
      })
  }

  async function copyText(text) {
    if (!text) return
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text)
      } else {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
      message.success('已复制')
    } catch (e) {
      message.warning('复制失败')
    }
  }

  function openPreview(url) {
    previewUrl.value = url
  }

  function closePreview() {
    previewUrl.value = ''
  }

  onMounted(() => {
    loadConfig()
    let list = []
    let activeId = null
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const data = JSON.parse(raw)
        list = Array.isArray(data?.sessions) ? data.sessions : []
        activeId = data?.activeSessionId || null
      }
    } catch (e) {}

    sessions.value = list
    activeSessionId.value = activeId
    cleanupExpired()

    if (!sessions.value.length) {
      const session = createSession()
      activeSessionId.value = session.id
    } else if (!sessions.value.some((s) => s.id === activeSessionId.value)) {
      activeSessionId.value = sessions.value[0].id
    }
    persist()
    nextTick(scrollToBottom)
  })

  onBeforeUnmount(() => {
    abortController?.abort()
  })

  return {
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
    renameSession,
    deleteMessage,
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
  }
}
