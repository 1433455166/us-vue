<template>
  <div class="video-page">
    <PasswordGuard v-if="!isAuthorized" @success="handleAuthSuccess" />
    <header class="video-header">
      <AppTopSpace />
      <div class="video-header-inner">
        <div class="video-toolbar">
          <button class="back-btn" aria-label="返回" @click="goBack">←</button>
          <span class="video-title">视频播放</span>
        </div>
        <div class="video-tabs">
          <button
            v-for="t in tabs"
            :key="t.key"
            class="tab"
            :class="{ active: activeTab === t.key }"
            @click="switchTab(t)"
          >
            {{ t.label }}
          </button>
        </div>
      </div>
    </header>

    <input
      ref="fileInputRef"
      type="file"
      class="hidden-input"
      :accept="acceptAttr"
      multiple
      @change="handleFiles"
    />

    <div class="player-wrap">
      <VideoPlayer
        ref="playerRef"
        :empty-desc="activeTab === 'local' ? '点击选择本地视频文件' : '切换到对应标签开始播放'"
        @empty-click="onEmptyClick"
      />
    </div>

    <div class="panel">
      <!-- 本地 -->
      <div v-if="activeTab === 'local'" class="local-panel">
        <button class="pick-btn" @click="openPicker">＋ 添加本地视频</button>
        <div v-if="videos.length" class="playlist">
          <div class="playlist-title">播放列表（{{ videos.length }}）</div>
          <div
            v-for="(v, index) in videos"
            :key="v.id"
            class="playlist-item"
            :class="{ active: currentIndex === index }"
            @click="playLocal(index)"
          >
            <div class="thumb">
              <img v-if="v.thumb" :src="v.thumb" alt="" />
              <span v-else class="thumb-placeholder">🎞️</span>
            </div>
            <div class="meta">
              <div class="name">{{ v.name }}</div>
              <div class="info">
                {{ formatSize(v.size) }}
                <span v-if="v.duration"> · {{ formatDuration(v.duration) }}</span>
              </div>
            </div>
            <button class="remove-btn" aria-label="移除" @click.stop="removeVideo(index)">×</button>
          </div>
          <div class="playlist-total">
            <span>已占用空间：{{ formatSize(localTotalSize) }}</span>
            <span class="playlist-total-tip">删除列表项清除缓存</span>
          </div>
        </div>
        <div v-else class="hint">还没有本地视频，点击上方按钮选择</div>
      </div>

    </div>
  </div>
</template>

<script setup>
import { ref, computed, reactive, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Cookies from 'js-cookie'
import message from '../../utils/message'
import AppTopSpace from '../../components/AppTopSpace.vue'
import PasswordGuard from '../../components/PasswordGuard.vue'
import VideoPlayer from './components/VideoPlayer.vue'
import { getPasswordLevel, PASSWORD_LEVEL } from '../../common/const'
import { tabs } from './constants'
import { formatSize, formatDuration, probeVideo, guessVideoMime, detectVideoCodec } from './utils'

const router = useRouter()

// 仅管理员可用
const isAuthorized = ref(false)

function isAdmin() {
  return getPasswordLevel(Cookies.get('accessPassword')) >= PASSWORD_LEVEL.ADMIN
}

function handleAuthSuccess() {
  if (isAdmin()) {
    isAuthorized.value = true
  } else {
    message.error('视频播放器仅管理员可用')
  }
}

const activeTab = ref('local')

const playerRef = ref(null)
const fileInputRef = ref(null)
const videos = ref([])
const currentIndex = ref(-1)
let idCounter = 0

// Android 上 accept="video/*" 会走系统相册/媒体选择器，多数机型不支持多选，导致选 2 个只返回 1 个；
// 放宽为 */* 改走系统文件选择器（支持多选），再在 handleFiles 里过滤出视频。iOS/PC 保持 video/*。
const isAndroid = typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)
const acceptAttr = isAndroid ? '*/*' : 'video/*'

// 夸克 iOS 无法用 blob: URL 播放本地视频，且这类浏览器可能禁用 Service Worker，
// 这里把视频 Blob 上传到 dev server，以同源 http 地址播放（见 vite.config.js localVideoPlugin）
const isQuarkIOS = typeof navigator !== 'undefined'
  && /quark/i.test(navigator.userAgent)
  && /iphone|ipad|ipod/i.test(navigator.userAgent)

// videoId -> Blob（非响应式，避免大 Blob 被 Vue 代理）；videoId -> 已上传的远程 id
const localBlobs = new Map()
const localRemoteIds = new Map()

// 本地视频列表存入 IndexedDB：把视频文件(Blob) + 元信息落盘，刷新后能直接重建播放地址、点击即播
const VIDEO_DB = 'us-video-db'
const VIDEO_STORE = 'videos'

// 当前列表内视频大小合计（即已占用 IndexedDB 的空间，删除列表项即释放）
const localTotalSize = computed(() => videos.value.reduce((sum, v) => sum + (v.size || 0), 0))

function goBack() {
  router.push('/index')
}

function onEmptyClick() {
  if (activeTab.value === 'local') openPicker()
}

function openPicker() {
  fileInputRef.value?.click()
}

// 部分手机相册/文件管理器取到的 File.type 为空字符串，需要按扩展名兜底识别视频。
// 这里只排除“明确是图片/音频/文档”等非视频扩展名，其余（含 type 为空、无扩展名、未知扩展名）一律放行，避免误删相册视频。
const NON_VIDEO_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'heic', 'heif', 'mp3', 'wav', 'aac', 'flac', 'm4a', 'ogg', 'wma', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'zip', 'rar', '7z', 'apk']
function isVideoFile(file) {
  if (file.type) return file.type.startsWith('video/')
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  return !NON_VIDEO_EXTS.includes(ext)
}

// ---- IndexedDB 持久化：把视频文件(Blob) + 元信息落盘，刷新后直接重建播放地址 ----
function openVideoDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'))
      return
    }
    const req = indexedDB.open(VIDEO_DB, 1)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(VIDEO_STORE)) {
        db.createObjectStore(VIDEO_STORE, { keyPath: 'id' })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// 写入/覆盖一条记录（含文件本身），探测出时长/缩略图后再次调用以更新元信息
async function saveVideo(video, blob) {
  if (!video || !video.id || !blob) return
  try {
    const db = await openVideoDB()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(VIDEO_STORE, 'readwrite')
      tx.objectStore(VIDEO_STORE).put({
        id: video.id,
        name: video.name,
        size: video.size || 0,
        duration: video.duration || 0,
        thumb: video.thumb || '',
        blob
      })
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => { db.close(); reject(tx.error) }
    })
  } catch (e) {
    // 配额不足/隐私模式等场景写入失败时静默降级，不影响本次播放
    if (e && e.name === 'QuotaExceededError') {
      message.warning('本地存储空间不足，刷新后可能无法直接播放')
    }
  }
}

// 删除列表项时同步删除落盘的视频文件，释放空间
async function removeStoredVideo(id) {
  if (!id) return
  try {
    const db = await openVideoDB()
    await new Promise((resolve, reject) => {
      const tx = db.transaction(VIDEO_STORE, 'readwrite')
      tx.objectStore(VIDEO_STORE).delete(id)
      tx.oncomplete = () => { db.close(); resolve() }
      tx.onerror = () => { db.close(); reject(tx.error) }
    })
  } catch (e) {
    // ignore
  }
}

// 刷新后从 IndexedDB 恢复列表：为每个存储的 blob 重建 objectURL，点击即可直接播放
async function restoreVideos() {
  let records = []
  try {
    const db = await openVideoDB()
    records = await new Promise((resolve, reject) => {
      const tx = db.transaction(VIDEO_STORE, 'readonly')
      const req = tx.objectStore(VIDEO_STORE).getAll()
      req.onsuccess = () => { db.close(); resolve(req.result || []) }
      req.onerror = () => { db.close(); reject(req.error) }
    })
  } catch (e) {
    records = []
  }

  // 按 id 的 `时间戳_序号` 恢复原始添加顺序（字符串排序会把 _10 排在 _2 前）
  records.sort((a, b) => {
    const [ta, ca] = String(a.id || '').split('_').map((s) => parseInt(s, 10))
    const [tb, cb] = String(b.id || '').split('_').map((s) => parseInt(s, 10))
    return (ta || 0) - (tb || 0) || (ca || 0) - (cb || 0)
  })

  for (const r of records) {
    if (!r || !r.blob || !r.name) continue
    localBlobs.set(r.id, r.blob)
    videos.value.push(reactive({
      id: r.id,
      name: r.name,
      size: r.size || 0,
      duration: r.duration || 0,
      thumb: r.thumb || '',
      url: URL.createObjectURL(r.blob)
    }))
  }
}

function handleFiles(e) {
  const files = Array.from(e.target.files || [])
  e.target.value = ''
  if (!files.length) return

  let added = 0
  let totalSize = 0
  for (const file of files) {
    if (!isVideoFile(file)) continue
    // 仅夸克 iOS 拿到的 File.type 可能为空，导致 blob 视频无法识别播放，按扩展名补全 MIME；
    // 其他浏览器 / 安卓夸克保持原始 File 不变，不受影响
    const mime = file.type || guessVideoMime(file.name)
    const blob = isQuarkIOS && mime && mime !== file.type ? new Blob([file], { type: mime }) : file
    const video = reactive({
      id: `${Date.now()}_${idCounter++}`,
      name: file.name,
      size: file.size,
      url: URL.createObjectURL(blob),
      duration: 0,
      thumb: ''
    })
    videos.value.push(video)
    localBlobs.set(video.id, blob)
    // 先立即把文件落盘，再在探测完成后更新时长/缩略图，保证中途刷新也不丢
    saveVideo(video, blob)
    probeVideo(video.url, video, () => saveVideo(video, blob))
    totalSize += file.size || 0
    added++
  }

  if (!added) {
    message.warning('请选择视频文件')
    return
  }

  const sizeText = formatSize(totalSize)
  message.success(`已添加 ${added} 个视频，共 ${sizeText}`)
  // 体积较大时提醒：视频已落盘 IndexedDB，删除列表项可释放空间
  if (totalSize > 200 * 1024 * 1024) {
    message.warning(`本次导入体积较大（${sizeText}），已占用本地存储空间，删除列表项可释放`)
  }
  if (currentIndex.value === -1) {
    playLocal(videos.value.length - added)
  }
}

// 夸克 iOS：把本地视频 Blob 上传到 dev server，换取同源 http 播放地址
async function uploadLocalVideo(video) {
  const blob = localBlobs.get(video.id)
  if (!blob) return ''
  if (localRemoteIds.has(video.id)) return localRemoteIds.get(video.id)
  try {
    const res = await fetch(`/local-video?id=${encodeURIComponent(video.id)}`, { method: 'POST', body: blob })
    if (!res.ok) return ''
    const json = await res.json().catch(() => ({}))
    if (!json.id) return ''
    localRemoteIds.set(video.id, json.id)
    return json.id
  } catch (e) {
    return ''
  }
}

// 夸克 iOS 下用 dev server 同源 URL，其余浏览器用 blob URL
function localVideoSrc(video) {
  return isQuarkIOS ? `/local-video?id=${encodeURIComponent(video.id)}` : video.url
}

async function playLocal(index) {
  const v = videos.value[index]
  if (!v) return
  if (!v.url) {
    message.warning('该视频文件已失效，请删除后重新导入')
    return
  }
  if (isQuarkIOS) {
    // 上传/编码检测耗时较长（长视频更明显），先展示 loading，失败再关闭
    playerRef.value?.setLoading(true)
    const remoteId = await uploadLocalVideo(v)
    if (!remoteId) {
      playerRef.value?.setLoading(false)
      message.error('当前夸克浏览器无法播放本地视频，建议使用 Safari 打开本页面')
      return
    }
    // 首次播放前检测编码：HEVC 在夸克自带播放器里解码支持差，会出现「换解码器」后仍失败
    if (v.hevc === undefined) {
      const blob = localBlobs.get(v.id)
      v.hevc = blob ? (await detectVideoCodec(blob)).hevc : false
    }
    if (v.hevc) {
      message.warning('该视频为 HEVC/H.265 编码，夸克浏览器可能无法解码，建议使用 Safari 播放或转码为 H.264')
    }
  }
  currentIndex.value = index
  playerRef.value?.play({ url: localVideoSrc(v), name: v.name, kind: 'blob', live: false })
}

function removeVideo(index) {
  const v = videos.value[index]
  if (!v) return
  // 删除的正是当前正在播放的视频：先重置播放器，停止播放并清空画面
  if (index === currentIndex.value) {
    playerRef.value?.reset()
  }
  if (v.url) URL.revokeObjectURL(v.url)
  removeStoredVideo(v.id)
  localBlobs.delete(v.id)
  localRemoteIds.delete(v.id)
  // 夸克 iOS 下同步删除 dev server 缓存，释放内存
  if (isQuarkIOS) {
    fetch(`/local-video?id=${encodeURIComponent(v.id)}`, { method: 'DELETE' }).catch(() => {})
  }
  videos.value.splice(index, 1)

  if (!videos.value.length) {
    currentIndex.value = -1
  } else if (index === currentIndex.value) {
    currentIndex.value = Math.min(index, videos.value.length - 1)
  } else if (index < currentIndex.value) {
    currentIndex.value--
  }
}

function switchTab(t) {
  activeTab.value = t.key
  // 切换 tab 时重置播放器：停止播放并清空缓冲，避免切换后残留旧视频
  playerRef.value?.reset()
  currentIndex.value = -1
}

onMounted(() => {
  restoreVideos()
  if (isAdmin()) {
    isAuthorized.value = true
  }
})

onBeforeUnmount(() => {
  // 离开页面时重置播放器并释放 blob 地址，避免 app/页面缓存越积越大
  playerRef.value?.reset()
  videos.value.forEach((v) => {
    if (v.url) URL.revokeObjectURL(v.url)
  })
})
</script>

<style scoped>
.video-page {
  height: var(--app-full-vh);
  display: flex;
  flex-direction: column;
  background: #f5f6fa;
  color: #333;
}

.video-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  flex-shrink: 0;
}

.video-header-inner {
  width: 100%;
  /* max-width: 1200px; */
  margin: 0 auto;
  padding: 8px 12px 10px;
  box-sizing: border-box;
}

.video-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.back-btn {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  color: #fff;
  font-size: 18px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.back-btn:hover {
  background: rgba(255, 255, 255, 0.35);
}

.video-title {
  font-size: 18px;
  font-weight: 700;
  flex: 1;
}

.video-tabs {
  display: flex;
  gap: 8px;
  margin-top: 10px;
}

.tab {
  flex: 1;
  padding: 7px 0;
  border: none;
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.18);
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.tab.active {
  background: #fff;
  color: #667eea;
}

.hidden-input {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.player-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: #000;
  flex-shrink: 0;
}

.panel {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  -webkit-overflow-scrolling: touch;
}

.hint {
  font-size: 13px;
  color: #999;
  text-align: center;
  padding: 24px 0;
}

.pick-btn {
  width: 100%;
  padding: 12px;
  border: 1px dashed #667eea;
  border-radius: 12px;
  background: #eef0ff;
  color: #667eea;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  margin-bottom: 12px;
}

.playlist {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.playlist-title {
  font-size: 14px;
  color: #666;
  margin-bottom: 4px;
  font-weight: 600;
}

.playlist-total {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: #999;
  padding-top: 2px;
}

.playlist-total-tip {
  font-size: 12px;
  color: #bbb;
}

.playlist-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  background: #fff;
  border-radius: 12px;
  border: 1px solid #ececec;
  cursor: pointer;
  transition: background 0.2s;
}

.playlist-item.active {
  background: #eef0ff;
  border-color: #667eea;
}

.thumb {
  width: 84px;
  height: 48px;
  border-radius: 6px;
  overflow: hidden;
  background: #000;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.thumb img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.thumb-placeholder {
  font-size: 22px;
}

.meta {
  flex: 1;
  min-width: 0;
}

.name {
  font-size: 14px;
  color: #333;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.info {
  font-size: 12px;
  color: #999;
  margin-top: 3px;
}

.remove-btn {
  width: 26px;
  height: 26px;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: #f0f0f5;
  color: #999;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  flex-shrink: 0;
}

.remove-btn:hover {
  background: #ffe1e1;
  color: #ef4444;
}

@media (min-width: 768px) {
  .video-page {
    /* max-width: 1200px; */
    margin: 0 auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 360px;
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas:
      'header header'
      'player panel';
    box-shadow: 0 0 40px rgba(0, 0, 0, 0.12);
  }

  .video-header {
    grid-area: header;
  }

  .player-wrap {
    grid-area: player;
    height: 100%;
    min-height: 0;
    aspect-ratio: auto;
  }

  .panel {
    grid-area: panel;
    height: 100%;
    min-height: 0;
    border-left: 1px solid #ececec;
  }
}
</style>