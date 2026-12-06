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

      <!-- 直播 -->
      <div v-else-if="activeTab === 'live'" class="live-panel">
        <div class="panel-bar">
          <span class="panel-title">直播频道</span>
          <button class="refresh-btn" @click="loadChannels">{{ liveLoading ? '加载中…' : '刷新' }}</button>
        </div>
        <div v-if="liveError" class="error-hint">{{ liveError }}</div>
        <div v-else-if="liveLoading" class="hint">正在加载频道列表…</div>
        <div v-else-if="!channels.length" class="hint">暂无频道</div>
        <div v-else class="channel-list">
          <div v-for="g in liveGroups" :key="g.name" class="channel-group">
            <div class="group-title">{{ g.name }}（{{ g.list.length }}）</div>
            <div
              v-for="c in g.list"
              :key="c.url"
              class="channel-item"
              :class="{ active: activeChannelUrl === c.url }"
              @click="playChannel(c)"
            >
              <span class="channel-name">{{ c.name }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 解析 -->
      <div v-else-if="activeTab === 'parse'" class="parse-panel">
        <div class="panel-title">在线解析</div>
        <input
          v-model="parseInput"
          class="parse-input"
          type="text"
          placeholder="粘贴视频链接，例如 https://v.qq.com/..."
        />
        <select v-model="selectedParse" class="parse-select">
          <option v-for="(p, i) in parseApis" :key="i" :value="i">{{ p.name }}</option>
        </select>
        <div class="parse-btns">
          <button class="parse-btn primary" :disabled="parseLoading" @click="parsePlay">
            {{ parseLoading ? '解析中…' : '接口解析' }}
          </button>
          <button class="parse-btn" :disabled="parseLoading" @click="directPlay">直接播放</button>
        </div>
      </div>

      <!-- 影探4K -->
      <div v-else-if="activeTab === 'yt4k'" class="yt4k-panel">
        <div class="yt4k-search">
          <input
            v-model="yt4kSearchKey"
            class="yt4k-search-input"
            type="text"
            placeholder="搜索影视名称"
            @keyup.enter="searchYt4k"
          />
          <button class="yt4k-search-btn" :disabled="yt4kLoading" @click="searchYt4k">搜索</button>
        </div>

        <div v-if="yt4kDetail" class="yt4k-detail">
          <button class="yt4k-back" @click="closeYt4kDetail">← 返回列表</button>
          <div class="yt4k-detail-head">
            <div class="yt4k-poster">
              <img v-if="yt4kDetail.vod.pic" :src="yt4kDetail.vod.pic" :alt="yt4kDetail.vod.name" />
              <span v-else class="yt4k-poster-ph">🎬</span>
            </div>
            <div class="yt4k-detail-info">
              <div class="yt4k-detail-name">{{ yt4kDetail.vod.name }}</div>
              <div class="yt4k-detail-meta">{{ yt4kMeta }}</div>
              <div v-if="yt4kDesc" class="yt4k-detail-desc">{{ yt4kDesc }}</div>
            </div>
          </div>

          <div class="yt4k-sources">
            <span
              v-for="(s, i) in yt4kDetail.sources"
              :key="i"
              class="yt4k-source"
              :class="{ active: yt4kActiveSource === i }"
              @click="yt4kActiveSource = i"
            >{{ s.name }}</span>
          </div>

          <div class="yt4k-episodes">
            <span
              v-for="(ep, i) in currentSourceEpisodes"
              :key="i"
              class="yt4k-episode"
              :class="{ active: yt4kActiveEpisode === i }"
              @click="playYt4kEpisode(i)"
            >{{ ep.name }}</span>
          </div>
        </div>

        <template v-else>
          <div class="yt4k-classes">
            <span
              v-for="c in yt4kClasses"
              :key="c.id"
              class="yt4k-class"
              :class="{ active: !yt4kSearchMode && yt4kActiveTid === c.id }"
              @click="selectYt4kClass(c)"
            >{{ c.name }}</span>
          </div>

          <div v-if="yt4kError" class="error-hint">{{ yt4kError }}</div>
          <div v-else-if="yt4kLoading && !yt4kList.length" class="hint">正在加载…</div>
          <div v-else-if="!yt4kList.length" class="hint">暂无内容</div>
          <div v-else class="yt4k-grid">
            <div v-for="v in yt4kList" :key="v.vod_id" class="yt4k-card" @click="openYt4kDetail(v)">
              <div class="yt4k-card-poster">
                <img v-if="v.pic" :src="v.pic" :alt="v.name" loading="lazy" />
                <span v-else class="yt4k-card-ph">🎬</span>
                <span v-if="v.remarks" class="yt4k-card-remarks">{{ v.remarks }}</span>
              </div>
              <div class="yt4k-card-name">{{ v.name }}</div>
              <div v-if="v.score" class="yt4k-card-score">{{ v.score }} 分</div>
            </div>
          </div>

          <button
            v-if="yt4kList.length && yt4kHasMore"
            class="yt4k-more"
            :disabled="yt4kLoading"
            @click="loadYt4kMore"
          >{{ yt4kLoading ? '加载中…' : '加载更多' }}</button>
        </template>
      </div>

      <!-- 网盘 -->
      <div v-else-if="activeTab === 'quark'" class="quark-panel">
        <div class="panel-title">夸克网盘</div>
        <input
          v-model="quarkLink"
          class="parse-input"
          type="text"
          placeholder="粘贴夸克分享链接，例如 https://pan.quark.cn/s/xxx"
        />
        <input
          v-model="quarkPasscode"
          class="parse-input"
          type="text"
          placeholder="提取码（没有则留空）"
        />
        <button class="parse-btn primary" :disabled="quarkLoading" @click="loadQuarkFiles">
          {{ quarkLoading ? '解析中…' : '解析文件列表' }}
        </button>
        <div class="quark-note">提示：夸克分享页对未登录用户只开放约 2 分钟的转码「试看」流，完整视频需登录夸克客户端转存后播放。</div>
        <div v-if="quarkError" class="error-hint">{{ quarkError }}</div>
        <div v-else-if="quarkFiles.length" class="quark-list">
          <div v-for="f in quarkFiles" :key="f.fid" class="quark-item" @click="playQuarkFile(f)">
            <div class="meta">
              <div class="name">{{ f.name }}</div>
              <div class="info">{{ formatSize(f.size) }}</div>
            </div>
            <span class="quark-type">{{ f.type || '文件' }}</span>
          </div>
        </div>
        <div v-else class="hint">粘贴分享链接后点「解析文件列表」</div>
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
import { LIVE_SOURCE_URL, parseApis, tabs } from './constants'
import { proxyUrl, resolveUrl, parseM3u, formatSize, formatDuration, probeVideo, guessVideoMime, detectVideoCodec } from './utils'

const router = useRouter()

// 仅管理员可用
const isAuthorized = ref(false)

function isAdmin() {
  return getPasswordLevel(Cookies.get('accessPassword')) >= PASSWORD_LEVEL.ADMIN
}

function handleAuthSuccess() {
  if (isAdmin()) {
    isAuthorized.value = true
    loadChannels()
  } else {
    message.error('视频播放器仅管理员可用')
  }
}

const selectedParse = ref(0)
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

const channels = ref([])
const liveLoading = ref(false)
const liveError = ref('')
const activeChannelUrl = ref('')

const parseInput = ref('')
const parseLoading = ref(false)

const quarkLink = ref('')
const quarkPasscode = ref('')
const quarkFiles = ref([])
const quarkLoading = ref(false)
const quarkError = ref('')

const yt4kClasses = ref([])
const yt4kActiveTid = ref(null)
const yt4kList = ref([])
const yt4kPage = ref(1)
const yt4kPagecount = ref(1)
const yt4kLoading = ref(false)
const yt4kError = ref('')
const yt4kSearchKey = ref('')
const yt4kSearchMode = ref(false)
const yt4kDetail = ref(null)
const yt4kActiveSource = ref(0)
const yt4kActiveEpisode = ref(-1)

const yt4kHasMore = computed(() => !yt4kSearchMode.value && yt4kPage.value < yt4kPagecount.value)
const currentSourceEpisodes = computed(() => yt4kDetail.value?.sources?.[yt4kActiveSource.value]?.episodes || [])
const yt4kMeta = computed(() => {
  const v = yt4kDetail.value?.vod
  if (!v) return ''
  return [v.year, v.area, v.remarks].filter(Boolean).join(' · ')
})
const yt4kDesc = computed(() => {
  const c = yt4kDetail.value?.vod?.content
  return c ? String(c).replace(/<[^>]*>/g, '').trim() : ''
})

const liveGroups = computed(() => {
  const map = new Map()
  for (const c of channels.value) {
    const g = c.group || '默认'
    if (!map.has(g)) map.set(g, [])
    map.get(g).push(c)
  }
  return Array.from(map.entries()).map(([name, list]) => ({ name, list }))
})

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
  activeChannelUrl.value = ''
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

async function loadChannels() {
  liveLoading.value = true
  liveError.value = ''
  try {
    const res = await fetch(proxyUrl(LIVE_SOURCE_URL))
    if (!res.ok) throw new Error('HTTP ' + res.status)
    const text = await res.text()
    channels.value = parseM3u(text)
    if (!channels.value.length) liveError.value = '未解析到频道'
  } catch (e) {
    liveError.value = '频道列表加载失败：' + (e.message || '')
  } finally {
    liveLoading.value = false
  }
}

async function playChannel(ch) {
  activeChannelUrl.value = ch.url
  currentIndex.value = -1

  if (/\.m3u8($|\?)/i.test(ch.url)) {
    playerRef.value?.play({ url: proxyUrl(ch.url), name: ch.name, kind: 'm3u8', live: true })
    return
  }

  const r = await resolveUrl(ch.url)
  if (r.kind === 'html') {
    message.error('该频道返回网页，无法播放')
    return
  }
  playerRef.value?.play({ url: proxyUrl(r.url), name: ch.name, kind: r.kind === 'm3u8' ? 'm3u8' : 'direct', live: true })
}

async function parsePlay() {
  const input = parseInput.value.trim()
  if (!input) {
    message.warning('请先粘贴视频链接')
    return
  }

  parseLoading.value = true
  try {
    const parseUrl = parseApis[selectedParse.value].url + encodeURIComponent(input)
    const r = await resolveUrl(parseUrl)
    if (r.kind === 'html') {
      message.error('解析接口返回网页，可能已失效')
      return
    }
    currentIndex.value = -1
    activeChannelUrl.value = ''
    playerRef.value?.play({ url: proxyUrl(r.url), name: input, kind: r.kind === 'm3u8' ? 'm3u8' : 'direct', live: false })
  } catch (e) {
    message.error('解析失败：' + (e.message || ''))
  } finally {
    parseLoading.value = false
  }
}

async function directPlay() {
  const input = parseInput.value.trim()
  if (!input) {
    message.warning('请先粘贴视频链接')
    return
  }
  if (!/^https?:\/\//i.test(input)) {
    message.warning('请输入完整的 http/https 链接')
    return
  }

  parseLoading.value = true
  try {
    const r = await resolveUrl(input)
    if (r.kind === 'html') {
      message.error('该链接返回网页，无法直接播放')
      return
    }
    currentIndex.value = -1
    activeChannelUrl.value = ''
    playerRef.value?.play({ url: proxyUrl(r.url), name: input, kind: r.kind === 'm3u8' ? 'm3u8' : 'direct', live: false })
  } catch (e) {
    message.error('播放失败：' + (e.message || ''))
  } finally {
    parseLoading.value = false
  }
}

function extractQuarkShareId(link) {
  const m = String(link || '').match(/pan\.quark\.cn\/s\/([A-Za-z0-9]+)/)
  return m ? m[1] : ''
}

async function loadQuarkFiles() {
  const shareId = extractQuarkShareId(quarkLink.value)
  if (!shareId) {
    message.warning('请粘贴有效的夸克分享链接')
    return
  }

  quarkLoading.value = true
  quarkError.value = ''
  quarkFiles.value = []
  try {
    const params = new URLSearchParams({ action: 'list', share_id: shareId, passcode: quarkPasscode.value.trim() })
    const res = await fetch('/quark?' + params.toString())
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || 'HTTP ' + res.status)
    quarkFiles.value = json.list || []
    if (!quarkFiles.value.length) quarkError.value = '该分享下没有文件'
  } catch (e) {
    quarkError.value = '解析失败：' + (e.message || '')
  } finally {
    quarkLoading.value = false
  }
}

async function playQuarkFile(f) {
  const shareId = extractQuarkShareId(quarkLink.value)
  if (!shareId || !f?.fid) return

  try {
    const params = new URLSearchParams({ action: 'download', share_id: shareId, passcode: quarkPasscode.value.trim(), fid: f.fid })
    const res = await fetch('/quark?' + params.toString())
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || 'HTTP ' + res.status)
    if (!json.url) throw new Error('未返回下载直链')

    if (json.preview) {
      const minutes = Math.max(1, Math.round((json.duration || 120) / 60))
      message.info(`夸克分享仅支持约 ${minutes} 分钟试看，完整视频需在夸克客户端转存`)
    }

    currentIndex.value = -1
    activeChannelUrl.value = ''
    const kind = /\.m3u8($|\?)/i.test(f.name) ? 'm3u8' : 'direct'
    playerRef.value?.play({ url: proxyUrl(json.url), name: f.name, kind, live: false })
  } catch (e) {
    message.error('获取直链失败：' + (e.message || ''))
  }
}

function switchTab(t) {
  activeTab.value = t.key
  // 切换 tab 时重置播放器：停止播放并清空缓冲，避免切换后残留旧视频
  playerRef.value?.reset()
  currentIndex.value = -1
  activeChannelUrl.value = ''
  if (t.key === 'yt4k' && !yt4kClasses.value.length && !yt4kLoading.value) {
    loadYt4kNav()
  }
}

async function loadYt4kNav() {
  yt4kLoading.value = true
  yt4kError.value = ''
  try {
    const res = await fetch('/yt4k?action=nav')
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || 'HTTP ' + res.status)
    yt4kClasses.value = json.classes || []
    if (yt4kClasses.value.length) {
      await loadYt4kCategory(yt4kClasses.value[0].id, 1)
    } else {
      yt4kError.value = '未获取到分类'
    }
  } catch (e) {
    yt4kError.value = '分类加载失败：' + (e.message || '')
  } finally {
    yt4kLoading.value = false
  }
}

async function loadYt4kCategory(tid, page) {
  yt4kLoading.value = true
  yt4kError.value = ''
  yt4kSearchMode.value = false
  try {
    const res = await fetch(`/yt4k?action=category&tid=${tid}&pg=${page}`)
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || 'HTTP ' + res.status)
    yt4kActiveTid.value = tid
    yt4kPage.value = json.page || page
    yt4kPagecount.value = json.pagecount || 1
    yt4kList.value = page === 1 ? (json.list || []) : yt4kList.value.concat(json.list || [])
    if (!yt4kList.value.length) yt4kError.value = '该分类暂无内容'
  } catch (e) {
    yt4kError.value = '列表加载失败：' + (e.message || '')
  } finally {
    yt4kLoading.value = false
  }
}

function selectYt4kClass(c) {
  if (!yt4kSearchMode.value && yt4kActiveTid.value === c.id && yt4kList.value.length) return
  yt4kDetail.value = null
  loadYt4kCategory(c.id, 1)
}

async function searchYt4k() {
  const key = yt4kSearchKey.value.trim()
  if (!key) {
    message.warning('请输入搜索关键词')
    return
  }
  yt4kLoading.value = true
  yt4kError.value = ''
  yt4kSearchMode.value = true
  yt4kDetail.value = null
  try {
    const res = await fetch('/yt4k?action=search&text=' + encodeURIComponent(key))
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || 'HTTP ' + res.status)
    yt4kList.value = json.list || []
    if (!yt4kList.value.length) yt4kError.value = '未搜索到相关内容'
  } catch (e) {
    yt4kError.value = '搜索失败：' + (e.message || '')
  } finally {
    yt4kLoading.value = false
  }
}

function loadYt4kMore() {
  if (yt4kSearchMode.value || yt4kPage.value >= yt4kPagecount.value) return
  loadYt4kCategory(yt4kActiveTid.value, yt4kPage.value + 1)
}

async function openYt4kDetail(v) {
  yt4kLoading.value = true
  yt4kError.value = ''
  try {
    const res = await fetch('/yt4k?action=detail&id=' + v.vod_id)
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || 'HTTP ' + res.status)
    if (!json.sources?.length) throw new Error('该影片暂无播放线路')
    yt4kDetail.value = { vod: json.vod, sources: json.sources }
    yt4kActiveSource.value = 0
    yt4kActiveEpisode.value = -1
  } catch (e) {
    message.error('详情加载失败：' + (e.message || ''))
  } finally {
    yt4kLoading.value = false
  }
}

function closeYt4kDetail() {
  yt4kDetail.value = null
}

async function playYt4kEpisode(index) {
  const source = yt4kDetail.value?.sources?.[yt4kActiveSource.value]
  const ep = source?.episodes?.[index]
  if (!ep) return
  yt4kActiveEpisode.value = index
  yt4kLoading.value = true
  try {
    const res = await fetch('/yt4k?action=play&url=' + encodeURIComponent(ep.url))
    const json = await res.json()
    if (!res.ok || json.error) throw new Error(json.error || 'HTTP ' + res.status)
    if (!json.url) throw new Error('未返回播放地址')

    currentIndex.value = -1
    activeChannelUrl.value = ''
    const kind = /\.m3u8($|\?)/i.test(json.url) ? 'm3u8' : 'direct'
    playerRef.value?.play({ url: proxyUrl(json.url), name: ep.name || yt4kDetail.value.vod.name, kind, live: false })
  } catch (e) {
    message.error('播放失败：' + (e.message || ''))
  } finally {
    yt4kLoading.value = false
  }
}

onMounted(() => {
  restoreVideos()
  if (isAdmin()) {
    isAuthorized.value = true
    loadChannels()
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

.error-hint {
  font-size: 13px;
  color: #e6a23c;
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

.panel-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}

.panel-title {
  font-size: 15px;
  font-weight: 700;
  color: #333;
}

.refresh-btn {
  padding: 5px 14px;
  border: none;
  border-radius: 14px;
  background: #667eea;
  color: #fff;
  font-size: 13px;
  cursor: pointer;
}

.channel-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.channel-group {
  background: #fff;
  border-radius: 12px;
  border: 1px solid #ececec;
  overflow: hidden;
}

.group-title {
  padding: 10px 12px;
  background: #f7f8fc;
  font-size: 13px;
  font-weight: 700;
  color: #555;
}

.channel-item {
  padding: 10px 12px;
  font-size: 14px;
  color: #333;
  border-top: 1px solid #f2f2f2;
  cursor: pointer;
}

.channel-item.active {
  background: #eef0ff;
  color: #667eea;
}

.channel-name {
  display: block;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.parse-input {
  width: 100%;
  box-sizing: border-box;
  padding: 12px;
  border: 1px solid #dcdcdc;
  border-radius: 12px;
  font-size: 14px;
  margin-bottom: 12px;
  background: #fff;
  color: #333;
}

.parse-select {
  width: 100%;
  box-sizing: border-box;
  padding: 11px;
  border: 1px solid #dcdcdc;
  border-radius: 12px;
  font-size: 14px;
  margin-bottom: 12px;
  background: #fff;
  color: #333;
}

.parse-btns {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
}

.parse-btn {
  flex: 1;
  padding: 11px;
  border: 1px solid #667eea;
  border-radius: 12px;
  background: #fff;
  color: #667eea;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.parse-btn.primary {
  background: #667eea;
  color: #fff;
}

.parse-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.quark-note {
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.5;
  color: #b8860b;
  background: #fff8e1;
  border-radius: 8px;
  padding: 8px 10px;
}

.quark-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
}

.quark-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: #fff;
  border-radius: 12px;
  border: 1px solid #ececec;
  cursor: pointer;
}

.quark-item:hover {
  background: #eef0ff;
}

.quark-type {
  flex-shrink: 0;
  font-size: 11px;
  color: #667eea;
  background: #eef0ff;
  padding: 2px 8px;
  border-radius: 10px;
}

.yt4k-search {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.yt4k-search-input {
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  padding: 11px 12px;
  border: 1px solid #dcdcdc;
  border-radius: 12px;
  font-size: 14px;
  background: #fff;
  color: #333;
}

.yt4k-search-btn {
  flex-shrink: 0;
  padding: 0 18px;
  border: none;
  border-radius: 12px;
  background: #667eea;
  color: #fff;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.yt4k-search-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.yt4k-classes {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.yt4k-class {
  padding: 5px 12px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid #ececec;
  color: #666;
  font-size: 13px;
  cursor: pointer;
}

.yt4k-class.active {
  background: #667eea;
  border-color: #667eea;
  color: #fff;
}

.yt4k-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 10px;
}

.yt4k-card {
  cursor: pointer;
}

.yt4k-card-poster {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: 10px;
  overflow: hidden;
  background: #e4e6f0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.yt4k-card-poster img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.yt4k-card-ph,
.yt4k-poster-ph {
  font-size: 28px;
}

.yt4k-card-remarks {
  position: absolute;
  right: 4px;
  bottom: 4px;
  padding: 1px 6px;
  border-radius: 8px;
  background: rgba(0, 0, 0, 0.65);
  color: #fff;
  font-size: 11px;
}

.yt4k-card-name {
  margin-top: 6px;
  font-size: 13px;
  color: #333;
  line-height: 1.3;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.yt4k-card-score {
  margin-top: 2px;
  font-size: 11px;
  color: #e6a23c;
}

.yt4k-more {
  display: block;
  width: 100%;
  margin-top: 12px;
  padding: 10px;
  border: 1px solid #667eea;
  border-radius: 12px;
  background: #fff;
  color: #667eea;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

.yt4k-more:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.yt4k-back {
  margin-bottom: 10px;
  padding: 6px 14px;
  border: none;
  border-radius: 14px;
  background: #eef0ff;
  color: #667eea;
  font-size: 13px;
  cursor: pointer;
}

.yt4k-detail-head {
  display: flex;
  gap: 12px;
}

.yt4k-poster {
  flex-shrink: 0;
  width: 96px;
  height: 128px;
  border-radius: 10px;
  overflow: hidden;
  background: #e4e6f0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.yt4k-poster img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.yt4k-detail-info {
  flex: 1;
  min-width: 0;
}

.yt4k-detail-name {
  font-size: 16px;
  font-weight: 700;
  color: #333;
}

.yt4k-detail-meta {
  margin-top: 6px;
  font-size: 12px;
  color: #999;
}

.yt4k-detail-desc {
  margin-top: 8px;
  font-size: 12px;
  line-height: 1.5;
  color: #666;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.yt4k-sources {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 14px 0 10px;
}

.yt4k-source {
  padding: 5px 12px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid #ececec;
  color: #666;
  font-size: 13px;
  cursor: pointer;
}

.yt4k-source.active {
  background: #667eea;
  border-color: #667eea;
  color: #fff;
}

.yt4k-episodes {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 8px;
}

.yt4k-episode {
  padding: 8px 0;
  text-align: center;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #ececec;
  color: #555;
  font-size: 12px;
  cursor: pointer;
}

.yt4k-episode.active {
  background: #eef0ff;
  border-color: #667eea;
  color: #667eea;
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