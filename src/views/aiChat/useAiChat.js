import { ref, reactive, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import message from '../../utils/message'
import { normalizeBaseUrl, resolveRequestBaseUrl, fetchModels, streamChat, generateImage } from './aiApi'

const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000
const STORAGE_KEY = 'ai_chat_sessions_v1'
const CONFIG_KEY = 'ai_chat_config_v1'
const IMAGE_MODEL_KEYWORDS = [
  'dall', 'gpt-image', 'image', 'flux', 'stable-diffusion', 'sdxl', 'sd_xl',
  'midjourney', 'imagen', 'cogview', 'wanx', 'seedream', 'kolors',
  'playground', 'recraft', 'ideogram', 'hunyuan-image', 'text-to-image'
]

function isImageModel(model) {
  const text = `${model?.id || ''} ${model?.name || ''}`.toLowerCase()
  return IMAGE_MODEL_KEYWORDS.some((keyword) => text.includes(keyword))
}

const VIDEO_MODEL_KEYWORDS = [
  'video', 'sora', 'veo', 'kling', 'runway', 'pika', 'luma', 'hailuo',
  'vidu', 'pixverse', 'cogvideo', 'seedance', 'mochi'
]

function isVideoModel(model) {
  const text = `${model?.id || ''} ${model?.name || ''}`.toLowerCase()
  return VIDEO_MODEL_KEYWORDS.some((keyword) => text.includes(keyword))
}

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
  const chatModelId = ref('')
  const imageModelId = ref('')
  const isLoadingModels = ref(false)

  let abortController = null
  let idCounter = 0

  const activeSession = computed(() => sessions.value.find((s) => s.id === activeSessionId.value) || sessions.value[0] || null)
  const mode = computed(() => activeSession.value?.type || 'chat')

  const chatModels = computed(() => config.models.filter((m) => !isImageModel(m) && !isVideoModel(m)))

  const imageModels = computed(() => config.models.filter((m) => isImageModel(m) && !isVideoModel(m)))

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
      chatModelId.value = data.chatModelId || ''
      imageModelId.value = data.imageModelId || ''
    } catch (e) {}
  }

  function saveConfig() {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({ ...config, chatModelId: chatModelId.value, imageModelId: imageModelId.value }))
    } catch (e) {}
  }

  function toggleConfig() {
    showConfig.value = !showConfig.value
  }

  function applyModelDefaults() {
    if (!chatModels.value.some((m) => m.id === chatModelId.value)) {
      chatModelId.value = chatModels.value[0]?.id || ''
    }
    if (!imageModels.value.some((m) => m.id === imageModelId.value)) {
      imageModelId.value = imageModels.value[0]?.id || ''
    }
  }

  function saveModelConfig() {
    saveConfig()
  }

  function buildCandidates(selectedId, models) {
    const list = []
    const push = (m) => {
      if (m?.id && !list.some((x) => x.id === m.id)) list.push(m)
    }
    const selected = models.find((m) => m.id === selectedId)
    if (selected) push(selected)
    models.forEach(push)
    return list
  }

  function cleanupExpired() {
    const now = Date.now()
    const before = sessions.value.length
    sessions.value = sessions.value.filter((s) => !s.startedAt || now - s.startedAt <= SEVEN_DAYS)
    if (sessions.value.length !== before && !sessions.value.some((s) => s.id === activeSessionId.value)) {
      activeSessionId.value = sessions.value[0]?.id ?? null
    }
  }

  function createSession(type = 'chat') {
    const session = {
      id: genId(),
      title: '新会话',
      type: type === 'image' ? 'image' : 'chat',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      startedAt: null,
      messages: []
    }
    sessions.value.unshift(session)
    return session
  }

  function newSession(type = 'chat') {
    const t = type === 'image' ? 'image' : 'chat'
    const models = t === 'image' ? imageModels.value : chatModels.value
    if (!models.length) {
      message.warning(t === 'image' ? '请先配置生图模型' : '请先配置对话模型')
      return
    }
    const session = createSession(t)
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
    applyModelDefaults()
    saveConfig()
    showConfig.value = false
    message.success(`API 配置已保存，共 ${list.length} 个可用模型`)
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
      const created = createSession()
      activeSessionId.value = created.id
      session = activeSession.value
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
    session.messages.push({ id: aiId, role: 'assistant', content: '', image: '', model: '', timestamp: Date.now() })
    const aiMsg = session.messages.find((m) => m.id === aiId)
    nextTick(scrollToBottom)

    const controller = new AbortController()
    abortController = controller

    try {
      if (session.type === 'image') {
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
    const candidates = buildCandidates(chatModelId.value, chatModels.value)
    if (!candidates.length) {
      aiMsg.content = '未选择对话模型'
      return
    }

    let full = ''
    let lastError = null
    let usedModel = null

    for (const model of candidates) {
      if (controller.signal.aborted) break
      full = ''
      aiMsg.content = ''
      usedModel = model
      aiMsg.model = model.name || model.id
      try {
        full = await streamChat({
          baseUrl,
          apiKey: config.apiKey,
          model: model.id,
          messages: history,
          signal: controller.signal,
          proxyTarget,
          onDelta: (t) => {
            full = t
            aiMsg.content = t
            session.updatedAt = Date.now()
            nextTick(scrollToBottom)
          }
        })
        break
      } catch (e) {
        lastError = e
        if (e?.name === 'AbortError') break
        full = ''
        aiMsg.content = ''
      }
    }

    if (full) {
      aiMsg.content = full
      if (usedModel && usedModel.id !== chatModelId.value) {
        chatModelId.value = usedModel.id
        saveConfig()
      }
    } else if (lastError?.name === 'AbortError') {
      aiMsg.content = '（已停止生成）'
    } else if (lastError) {
      aiMsg.content = `请求失败：${lastError?.message || '模型调用失败'}`
    } else {
      aiMsg.content = '（无回复内容）'
    }
  }

  async function runImageGeneration(text, aiMsg, controller) {
    const { baseUrl, proxyTarget } = resolveRequestBaseUrl(config.baseUrl)
    const candidates = buildCandidates(imageModelId.value, imageModels.value)
    if (!candidates.length) {
      aiMsg.content = '未选择生图模型'
      return
    }

    let imageUrl = ''
    let lastError = null
    let usedModel = null

    for (const model of candidates) {
      if (controller.signal.aborted) break
      usedModel = model
      aiMsg.model = model.name || model.id
      try {
        imageUrl = await generateImage({
          baseUrl,
          apiKey: config.apiKey,
          model: model.id,
          prompt: text,
          signal: controller.signal,
          proxyTarget
        })
        break
      } catch (e) {
        lastError = e
        if (e?.name === 'AbortError') break
      }
    }

    if (imageUrl) {
      aiMsg.image = imageUrl
      if (usedModel && usedModel.id !== imageModelId.value) {
        imageModelId.value = usedModel.id
        saveConfig()
      }
    } else if (lastError?.name === 'AbortError') {
      aiMsg.content = '（已停止生成）'
    } else if (lastError) {
      aiMsg.content = `生图失败：${lastError?.message || '模型调用失败'}`
    } else {
      aiMsg.content = '（未生成图片）'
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
    applyModelDefaults()
    saveConfig()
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

    sessions.value = list.map((s) => ({ ...s, type: s.type === 'image' ? 'image' : 'chat' }))
    activeSessionId.value = activeId
    cleanupExpired()

    if (!sessions.value.length) {
      if (config.models.length) {
        activeSessionId.value = null
      } else {
        const session = createSession()
        activeSessionId.value = session.id
      }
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
    chatModelId,
    imageModelId,
    chatModels,
    imageModels,
    isLoadingModels,
    activeSession,
    newSession,
    switchSession,
    deleteSession,
    renameSession,
    deleteMessage,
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
  }
}
