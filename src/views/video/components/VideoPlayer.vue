<template>
  <div ref="playerAreaRef" class="player-area" :class="{ 'fullscreen-active': isFullscreen }">
    <video
      v-if="source.url"
      ref="videoRef"
      class="video-element"
      autoplay
      playsinline
      @click="togglePlay"
      @play="onVideoPlay"
      @pause="onVideoPause"
      @playing="isLoading = false"
      @waiting="isLoading = true"
      @timeupdate="onTimeUpdate"
      @loadedmetadata="onLoadedMeta"
      @durationchange="onDurationChange"
      @error="onVideoError"
      @webkitbeginfullscreen="isFullscreen = true"
      @webkitendfullscreen="isFullscreen = false"
    />
    <div v-else class="empty-player" @click="$emit('empty-click')">
      <div class="empty-icon">🎬</div>
      <p class="empty-title">还没有视频</p>
      <p class="empty-desc">{{ emptyDesc }}</p>
    </div>

    <div v-if="isLoading" class="video-loading">
      <div class="loading-spinner"></div>
      <span class="loading-text">加载中…</span>
    </div>

    <div v-if="source.url" class="control-bar" @click.stop>
      <button class="ctrl-btn" aria-label="播放/暂停" @click="togglePlay">
        {{ isPlaying ? '⏸' : '▶' }}
      </button>

      <template v-if="source.live">
        <span class="live-badge">LIVE</span>
        <span class="ctrl-name">{{ source.name }}</span>
      </template>

      <template v-else>
        <span class="ctrl-time">{{ formatTime(currentTime) }}</span>
        <input
          type="range"
          class="seek-bar"
          :min="0"
          :max="duration || 0"
          step="0.1"
          :value="currentTime"
          @input="onSeek"
        />
        <span class="ctrl-time">{{ formatTime(duration) }}</span>
      </template>

      <button v-if="source.live" class="ctrl-btn" aria-label="刷新直播" @click="refreshLive">⟳</button>
      <button class="ctrl-btn" aria-label="静音" @click="toggleMute">{{ isMuted ? '🔇' : '🔊' }}</button>
      <button class="ctrl-btn" aria-label="全屏" @click="toggleFullscreen">⛶</button>
    </div>
  </div>
</template>

<script setup>
import { ref, nextTick, onBeforeUnmount } from 'vue'
import Hls from 'hls.js/light'
import message from '../../../utils/message'
import { formatTime } from '../utils'

defineProps({
  emptyDesc: { type: String, default: '切换到对应标签开始播放' }
})
defineEmits(['empty-click'])

const playerAreaRef = ref(null)
const videoRef = ref(null)
let hls = null

const source = ref({ url: '', name: '', kind: '', live: false })
const isPlaying = ref(false)
const isMuted = ref(false)
const currentTime = ref(0)
const duration = ref(0)
const isFullscreen = ref(false)
const isLoading = ref(false)

function destroyHls() {
  if (hls) {
    hls.destroy()
    hls = null
  }
}

function setupPlayer() {
  destroyHls()
  const video = videoRef.value
  const { url, kind } = source.value
  if (!video || !url) return

  if (kind === 'm3u8') {
    if (Hls.isSupported()) {
      hls = new Hls({ enableWorker: true })
      hls.loadSource(url)
      hls.attachMedia(video)
      hls.on(Hls.Events.MANIFEST_PARSED, () => video.play().catch(() => {}))
      hls.on(Hls.Events.ERROR, (e, data) => {
        if (!data.fatal) return
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad()
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError()
        } else {
          destroyHls()
          message.error('直播流加载失败')
        }
      })
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url
      video.play().catch(() => {})
    } else {
      message.error('当前浏览器不支持 HLS 播放')
    }
  } else {
    video.src = url
    video.play().catch(() => {})
  }
}

// 供父组件调用：传入 { url, name, kind, live } 开始播放
function play(nextSource) {
  source.value = nextSource || { url: '', name: '', kind: '', live: false }
  currentTime.value = 0
  duration.value = 0
  isPlaying.value = false
  isMuted.value = false
  isLoading.value = true
  nextTick(setupPlayer)
}

// 停止播放并清空播放器：切换 tab / 离开页面时调用，释放已缓冲的视频数据
function reset() {
  destroyHls()
  const v = videoRef.value
  if (v) {
    try {
      // 先静音再暂停，确保声音立即停止；不置空 src / 调 load()，避免触发空源 error
      v.muted = true
      v.pause()
      v.removeAttribute('src')
    } catch (e) { /* ignore */ }
  }
  source.value = { url: '', name: '', kind: '', live: false }
  currentTime.value = 0
  duration.value = 0
  isPlaying.value = false
  isMuted.value = false
  isLoading.value = false
}

// 供父组件在长耗时操作（如夸克 iOS 上传本地视频）前手动展示/关闭 loading
function setLoading(v) {
  isLoading.value = !!v
}

function togglePlay() {
  const v = videoRef.value
  if (!v) return
  if (v.paused) v.play().catch(() => {})
  else v.pause()
}

function toggleMute() {
  const v = videoRef.value
  if (!v) return
  v.muted = !v.muted
  isMuted.value = v.muted
}

function toggleFullscreen() {
  const el = playerAreaRef.value
  const v = videoRef.value
  if (!el) return

  // iPhone/iPad 的 Safari 与多数 iOS WebView 不支持对普通 div 调用 Fullscreen API，
  // 需改用 video 元素的 webkitEnterFullscreen 进入系统原生全屏
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent)
  if (isIOS && v) {
    if (v.webkitDisplayingFullscreen) {
      v.webkitExitFullscreen?.()
    } else if (typeof v.webkitEnterFullscreen === 'function') {
      v.webkitEnterFullscreen()
    } else if (v.requestFullscreen) {
      v.requestFullscreen()
    }
    return
  }

  if (document.fullscreenElement) document.exitFullscreen?.()
  else el.requestFullscreen?.()
}

// 用 JS 状态而非 :fullscreen 伪类：规避移动端 WebView 与 scoped 样式下伪类不生效的问题
function onFullscreenChange() {
  isFullscreen.value = !!document.fullscreenElement
}
document.addEventListener('fullscreenchange', onFullscreenChange)

function refreshLive() {
  if (!source.value.url) return
  setupPlayer()
}

function onSeek(e) {
  const v = videoRef.value
  if (!v) return
  const t = Number(e.target.value)
  currentTime.value = t
  v.currentTime = t
}

function onVideoPlay() { isPlaying.value = true }
function onVideoPause() { isPlaying.value = false }
function onTimeUpdate() {
  const v = videoRef.value
  if (v) currentTime.value = v.currentTime
}
function onLoadedMeta() {
  const v = videoRef.value
  if (v && isFinite(v.duration)) duration.value = v.duration
}
function onDurationChange() {
  const v = videoRef.value
  if (v && isFinite(v.duration)) duration.value = v.duration
}
function onVideoError() {
  isLoading.value = false
  // reset 清空 src 后 media 元素可能派发空源 error，此时 source.url 已为空，忽略以免误弹提示
  if (!source.value.url) return
  const isQuarkIOS = /quark/i.test(navigator.userAgent) && /iphone|ipad|ipod/i.test(navigator.userAgent)
  if (isQuarkIOS && source.value.kind === 'blob') {
    message.error('夸克浏览器无法播放本地视频（多为 HEVC 编码限制），建议使用 Safari 打开本页面播放')
    return
  }
  message.error('视频加载失败，请检查地址是否有效')
}

defineExpose({ play, reset, setLoading })

onBeforeUnmount(() => {
  destroyHls()
  document.removeEventListener('fullscreenchange', onFullscreenChange)
})
</script>

<style scoped>
.player-area {
  position: relative;
  width: 100%;
  height: 100%;
  background: #000;
}

.video-element {
  width: 100%;
  height: 100%;
  max-height: 432lpx;
  margin: 0 auto;
  display: block;
  object-fit: contain;
}

/* 全屏时放开最大高度限制，让视频铺满屏幕 */
.player-area.fullscreen-active .video-element {
  max-height: none;
  height: 100%;
}

.empty-player {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #999;
  gap: 8px;
  cursor: pointer;
}

.empty-icon {
  font-size: 46px;
}

.empty-title {
  font-size: 17px;
  color: #555;
  font-weight: 600;
  margin: 0;
}

.empty-desc {
  font-size: 13px;
  margin: 0;
}

.video-loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  background: rgba(0, 0, 0, 0.35);
  z-index: 3;
}

.loading-spinner {
  width: 34px;
  height: 34px;
  border: 3px solid rgba(255, 255, 255, 0.25);
  border-top-color: #fff;
  border-radius: 50%;
  animation: player-spin 0.8s linear infinite;
}

.loading-text {
  font-size: 13px;
  color: #fff;
}

@keyframes player-spin {
  to { transform: rotate(360deg); }
}

.control-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  background: linear-gradient(to top, rgba(0, 0, 0, 0.75), transparent);
  z-index: 2;
}

.ctrl-btn {
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: background 0.2s;
}

.ctrl-btn:hover {
  background: rgba(255, 255, 255, 0.32);
}

.live-badge {
  padding: 2px 8px;
  border-radius: 4px;
  background: #ef4444;
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}

.ctrl-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: #fff;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ctrl-time {
  font-size: 12px;
  color: #eee;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.seek-bar {
  flex: 1;
  min-width: 60px;
  accent-color: #667eea;
  cursor: pointer;
}
</style>