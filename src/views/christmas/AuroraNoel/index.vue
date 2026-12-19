<script setup>
// 源代码来自 https://github.com/65636/aurora-noel-one
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { createWorld } from './utils/scene'
import { useSound, defaultTrack } from './utils/sound'
import { getAssetUrl } from '../../../utils/asset'
import { dateCountdown, defaultPhotos, localRead, localWrite, photoStorage } from './utils/data'
import StarCover from './components/StarCover.vue'
import Panel from './components/Panel.vue'
import Settings from './components/Settings.vue'
import Gallery from './components/Gallery.vue'
import BlessingForm from './components/BlessingForm.vue'
import Help from './components/Help.vue'
import Icon from './components/Icon.vue'
import './styles.css'

const router = useRouter()
const route = useRoute()
const lite = 'lite' in route.query
const music = route.query.music
const autoPlay = music !== '0' && music !== 'false'
const lowPower = (navigator.deviceMemory || 8) <= 4 || (navigator.hardwareConcurrency || 8) <= 4

const initialSettings = {
  particles: lite ? 1500 : lowPower ? 2800 : 6000,
  boxes: lite ? 80 : lowPower ? 120 : 220,
  bells: lite ? 80 : lowPower ? 120 : 220,
  primary: '#ffd98a',
  accent: '#ff5964',
  box1: '#a02a41',
  box2: '#2d7561',
  bellColor: '#f2c14e',
}

const defaultMessage = '愿今夜的星光，落在你身旁。'
const storageKeys = {
  name: 'aurora-noel:name',
  message: 'aurora-noel:message',
  removed: 'ct_removed_defaults',
}

const prepareScene = ref(false)
const scenePrepared = ref(false)
const sceneVisible = ref(false)
const coverVisible = ref(true)
const name = ref(localRead(storageKeys.name, ''))
const message = ref(localRead(storageKeys.message, defaultMessage))
const panel = ref(null)
const mode = ref('tree')
const settings = ref(initialSettings)
const status = ref('idle')
const sceneReady = ref(false)
const error = ref(false)
const removed = ref(localRead(storageKeys.removed, []))
const uploads = ref([])
const galleryReady = ref(false)
const photoTasks = ref(0)
const sharing = ref(false)
const shareNotice = ref('')
const notice = ref('')

const view = ref(null)
const audioLevel = { current: 0 }
const sound = useSound(audioLevel)
const photoUrls = new Set()
let world = null
let stopSound = null

const defaults = defaultPhotos()
const photos = computed(() => [
  ...defaults.filter(item => !removed.value.includes(item.id)),
  ...uploads.value,
])
const shareDisabled = computed(() => !galleryReady.value || photoTasks.value > 0 || sharing.value)

const statusLabel = computed(() => ({ idle: '静待星光', burst: '绽放', hover: '悬停' }[status.value]))
const musicLabel = computed(() => (sound.state.playing ? '暂停音乐' : sound.state.blocked ? '点击播放音乐' : '播放音乐'))
const liteLink = computed(() => router.resolve({ name: 'AuroraTree', query: { lite: '1' } }).href)

const now = ref(new Date())
const countdown = computed(() => dateCountdown(now.value))
let countdownTimer = null

function onRootClick(event) {
  if (sceneReady.value && !coverVisible.value && !event.target.closest('[data-sound-toggle]')) sound.unlock()
}
function goBack() {
//   if (window.history.length > 1) router.go(-1)
//   else router.push('/index')
    router.push('/index')
}
function onSettingsChange(value) { settings.value = value }
function onModeChange(value) { mode.value = value }
function onEnter() {
  if (world) world.start()
  else sceneVisible.value = true
}

async function uploadPhotos(files) {
  const valid = files.filter(file =>
    ['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name)))
  if (!valid.length) {
    if (files.length) notice.value = '请选择 JPG、PNG 或 WEBP 格式的照片。'
    return
  }
  photoTasks.value++
  try {
    const results = await Promise.all(valid.map(async file => {
      const preview = URL.createObjectURL(file)
      try {
        const image = new Image()
        image.src = preview
        await image.decode()
      } catch {
        URL.revokeObjectURL(preview)
        return null
      }
      const record = {
        id: crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2),
        name: file.name,
        blob: file,
      }
      let persisted = true
      try { await photoStorage('put', record) } catch { persisted = false }
      photoUrls.add(preview)
      return { ...record, url: preview, persisted }
    }))
    const pictures = results.filter(Boolean)
    uploads.value = [...uploads.value, ...pictures]
    notice.value = pictures.length !== files.length
      ? '部分文件无法作为照片读取。'
      : pictures.some(item => !item.persisted)
        ? '浏览器未能保存部分照片，刷新后可能丢失。'
        : ''
  } finally {
    photoTasks.value--
  }
}

async function deletePhoto(item) {
  if (item.default || !item.blob) {
    removed.value = [...removed.value, item.id]
    localWrite(storageKeys.removed, removed.value)
    return
  }
  photoTasks.value++
  try {
    if (item.persisted !== false) await photoStorage('delete', item.id)
    uploads.value = uploads.value.filter(photo => photo.id !== item.id)
    photoUrls.delete(item.url)
    URL.revokeObjectURL(item.url)
  } catch {
    notice.value = '照片未能删除，请重试。'
  } finally {
    photoTasks.value--
  }
}

function saveBlessing(next) {
  const value = (next.name || '').trim().replace(/\s+/g, ' ')
  const wish = (next.message || '').trim().replace(/\s+/g, ' ') || defaultMessage
  name.value = value
  message.value = wish
  localWrite(storageKeys.name, value)
  localWrite(storageKeys.message, wish)
}

async function shareBlessing() {
  sharing.value = true
  shareNotice.value = ''
  try {
    const text = `${name.value ? name.value + '，' : ''}${message.value}`
    const data = { title: '极光圣诞树', text, url: window.location.href }
    if (navigator.share) {
      await navigator.share(data)
    } else if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(`${text}\n${window.location.href}`)
      shareNotice.value = '链接已复制到剪贴板。'
    } else {
      shareNotice.value = '当前浏览器不支持分享，请手动复制地址栏链接。'
    }
  } catch (shareError) {
    if (shareError?.name !== 'AbortError') shareNotice.value = '分享失败，请重试。'
  } finally {
    sharing.value = false
  }
}

watch(prepareScene, ready => {
  if (!ready) return
  try {
    world = createWorld(view.value, {
      lite,
      config: settings.value,
      audio: audioLevel,
      onPrepared: () => { scenePrepared.value = true },
      onFirstFrame: () => { sceneVisible.value = true },
      onStatus: next => {
        status.value = next
        if (next === 'idle') sceneReady.value = true
      },
    })
    world.photos(photos.value)
    world.setMode(mode.value)
  } catch (err) {
    console.error(err)
    error.value = true
    scenePrepared.value = true
    sceneReady.value = true
  }
})

watch(settings, value => world?.config(value), { deep: true })
watch(mode, value => world?.setMode(value))
watch(photos, value => world?.photos(value))

let prepareTimer = null
let prepareIdle = null
onMounted(() => {
  stopSound = sound.start(autoPlay)
  countdownTimer = setInterval(() => { now.value = new Date() }, 1000)

  prepareTimer = setTimeout(() => {
    if ('requestIdleCallback' in window) {
      prepareIdle = window.requestIdleCallback(() => { prepareScene.value = true }, { timeout: 650 })
    } else {
      prepareScene.value = true
    }
  }, 220)

  photoStorage('getAll').then(items => {
    const stored = items.map(item => {
      const url = URL.createObjectURL(item.blob)
      photoUrls.add(url)
      return { ...item, url }
    })
    const active = new Set(uploads.value.map(item => item.id))
    uploads.value = [...stored.filter(item => !active.has(item.id)), ...uploads.value]
  }).catch(() => {}).finally(() => {
    galleryReady.value = true
  })
})

onBeforeUnmount(() => {
  clearTimeout(prepareTimer)
  if (prepareIdle != null) window.cancelIdleCallback(prepareIdle)
  clearInterval(countdownTimer)
  stopSound?.()
  for (const url of photoUrls) URL.revokeObjectURL(url)
  photoUrls.clear()
  world?.dispose()
  world = null
})
</script>

<template>
  <div class="aurora-noel" :data-lite="lite" @click.capture="onRootClick">
    <audio :ref="sound.element" :src="getAssetUrl(defaultTrack)" crossorigin="anonymous" preload="auto" loop />

    <button type="button" class="aurora-back" aria-label="返回" @click="goBack">
      <Icon name="arrow-left" :size="19" />
    </button>

    <div class="scene-view" :data-covered="coverVisible" :data-reveal="sceneVisible">
      <div ref="view" class="world" />
      <div class="scene-shade" aria-hidden="true" />
    </div>

    <div class="scene-ui" :inert="!sceneReady">
      <header class="topbar">
        <div class="brand">
          <div class="brand-icon"><Icon name="snowflake" :size="23" :stroke-width="1.35" /></div>
          <span>Aurora <em>Noël</em></span>
        </div>
        <div class="header-actions">
          <div class="status" :data-active="status !== 'idle'" aria-live="polite">
            <span class="status-dot" />
            <span>{{ mode === 'tree' ? '圣诞树' : '星光漂浮' }}</span>
            <i />
            <span>{{ statusLabel }}</span>
            <small v-if="lite">LITE</small>
          </div>
          <button
            type="button"
            class="icon-button music-toggle"
            data-sound-toggle
            :aria-label="musicLabel"
            :title="musicLabel"
            :aria-pressed="sound.state.playing"
            @click="sound.toggle"
          >
            <Icon :name="sound.state.playing ? 'pause' : 'music-2'" :size="sound.state.playing ? 17 : 19" />
          </button>
        </div>
      </header>

      <main class="hero">
        <div class="hero-copy">
          <h1 lang="en">Merry <em>Christmas</em></h1>
          <p class="hero-wish" :class="{ 'is-personal': !!name }">
            <template v-if="name"><strong>{{ name }}</strong>，{{ message }}</template>
            <template v-else>{{ message }}</template>
          </p>
          <div class="hero-actions">
            <div class="countdown" aria-label="圣诞倒计时">
              <div class="countdown-label"><span />{{ countdown.festive ? '今天是圣诞节' : '距离圣诞节' }}<span /></div>
              <div class="countdown-digits">
                <div v-for="(value, index) in countdown.values" :key="index" class="countdown-unit">
                  <strong>{{ String(value).padStart(2, '0') }}</strong>
                  <span>{{ ['天', '时', '分', '秒'][index] }}</span>
                </div>
              </div>
            </div>
            <button type="button" class="name-button" @click="panel = 'name'">
              <Icon name="pen-line" :size="13" />
              {{ name ? '编辑祝福' : '定制祝福' }}
              <Icon name="arrow-up-right" :size="12" class="name-arrow" />
            </button>
          </div>
        </div>
      </main>

      <nav class="dock" aria-label="场景工具">
        <button type="button" @click="panel = 'settings'"><Icon name="settings-2" :size="20" /><span>圣诞布置</span></button>
        <button type="button" @click="panel = 'gallery'"><Icon name="images" :size="20" /><span>回忆相册</span></button>
        <button type="button" :disabled="shareDisabled" :aria-busy="sharing" @click="shareBlessing">
          <Icon name="share-2" :size="20" /><span>分享给朋友</span>
        </button>
      </nav>

      <p v-if="shareNotice" class="share-notice notice" role="status">{{ shareNotice }}</p>

      <footer class="footer">
        <div class="quick-hints">
          <span>
            <Icon name="mouse" :size="15" />
            <span class="mouse-text">拖动旋转 · 滚轮缩放</span>
            <span class="touch-text">拖动旋转 · 双指缩放</span>
          </span>
          <i />
          <span><Icon name="sparkles" :size="15" />按住绽放</span>
        </div>
        <button type="button" class="help-button" @click="panel = 'help'"><Icon name="circle-help" :size="17" /><span>操作指南</span></button>
      </footer>
    </div>

    <div v-if="error" class="world-error" role="alert">
      <Icon name="aperture" :size="21" /> 当前设备无法打开 3D 场景。请检查浏览器的 WebGL 支持。
      <a :href="liteLink">试用轻量模式</a>
    </div>

    <Panel v-if="panel" :key="panel" :kind="panel" @close="panel = null">
      <Settings
        v-if="panel === 'settings'"
        :settings="settings"
        :mode="mode"
        :sound="sound"
        @update:settings="onSettingsChange"
        @update:mode="onModeChange"
      />
      <Gallery v-else-if="panel === 'gallery'" :items="photos" :notice="notice" @upload="uploadPhotos" @remove="deletePhoto" />
      <BlessingForm
        v-else-if="panel === 'name'"
        :name="name"
        :message="message"
        :default-message="defaultMessage"
        @save="saveBlessing"
        @close="panel = null"
      />
      <Help v-else-if="panel === 'help'" />
    </Panel>

    <StarCover
      v-if="coverVisible"
      :scene-prepared="scenePrepared"
      :scene-visible="sceneVisible"
      @unlock="sound.unlock"
      @request="prepareScene = true"
      @enter="onEnter"
      @finish="coverVisible = false"
    />
  </div>
</template>