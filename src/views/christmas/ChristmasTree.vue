<template>
  <div class="love-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <audio ref="audioEl" src="https://upload.wikimedia.org/wikipedia/commons/a/a6/We_Wish_you_a_Merry_Christmas_%28ISRC_USUAN1100369%29.mp3" loop preload="auto"></audio>
    <button class="music-btn" :class="{ on: playing }" @click="toggleMusic" title="背景音乐">♪</button>
    <!-- 主题：3D 粒子圣诞树（优化版） -->
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'

const canvas = ref(null)
const audioEl = ref(null)
const playing = ref(false)
let ctx = null
let W = 0
let H = 0
let treeParticles = []
let snowflakes = []
let stars = []
let rafId = 0
let angleY = 0
let targetAngleY = 0

const TREE_HEIGHT = 340
const BASE_RADIUS = 120
const TREE_COLORS = ['#1f7a3d', '#2e9e55', '#43c86f', '#8ee6a5', '#0e5c2c']
const DECOR_COLORS = ['#ffd54f', '#ff6b6b', '#4fc3f7', '#ffffff', '#ff9ff3']

function createTreeParticles() {
  const count = Math.max(500, Math.min(1200, Math.floor((W * H) / 750)))
  treeParticles = []
  for (let i = 0; i < count; i++) {
    const hRatio = Math.pow(Math.random(), 0.75)
    const radiusAtH = BASE_RADIUS * (1 - hRatio)
    const angle = Math.random() * Math.PI * 2
    const r = radiusAtH * Math.sqrt(Math.random())
    const x = Math.cos(angle) * r
    const z = Math.sin(angle) * r
    const y = TREE_HEIGHT * hRatio - TREE_HEIGHT * 0.5

    let color = TREE_COLORS[Math.floor(Math.random() * TREE_COLORS.length)]
    let size = Math.random() * 1.4 + 0.9
    if (Math.random() < 0.08) {
      color = DECOR_COLORS[Math.floor(Math.random() * DECOR_COLORS.length)]
      size = Math.random() * 1.6 + 1.4
    }
    treeParticles.push({ x, y, z, color, size, phase: Math.random() * Math.PI * 2 })
  }

  for (let i = 0; i < 30; i++) {
    treeParticles.push({
      x: (Math.random() - 0.5) * 16,
      y: -TREE_HEIGHT * 0.5 - Math.random() * 24,
      z: (Math.random() - 0.5) * 16,
      color: '#ffe082',
      size: Math.random() * 1.8 + 1.6,
      phase: Math.random() * Math.PI * 2,
    })
  }
}

function initSnowflakes() {
  const count = Math.max(40, Math.min(120, Math.floor(W / 8)))
  snowflakes = []
  for (let i = 0; i < count; i++) {
    snowflakes.push({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 2.5 + 0.8,
      vy: Math.random() * 1.2 + 0.4,
      vx: Math.random() * 0.6 - 0.3,
      alpha: Math.random() * 0.5 + 0.3,
    })
  }
}

function initStars() {
  const count = Math.max(30, Math.min(100, Math.floor(W / 12)))
  stars = []
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H * 0.6,
      r: Math.random() * 1.2 + 0.4,
      alpha: Math.random() * 0.8 + 0.2,
      twinkle: Math.random() * Math.PI * 2,
    })
  }
}

function resize() {
  const el = canvas.value
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = el.clientWidth
  H = el.clientHeight
  el.width = W * dpr
  el.height = H * dpr
  ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  createTreeParticles()
  initSnowflakes()
  initStars()
}

function render(time) {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  for (const st of stars) {
    const tw = 0.5 + 0.5 * Math.sin(time * 0.004 + st.twinkle)
    ctx.globalAlpha = st.alpha * tw
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2)
    ctx.fill()
  }

  const isPortrait = H > W
  const scale = Math.min(W, H) / (isPortrait ? 260 : 360)
  const cx = W / 2
  const cy = H / 2 + Math.min(W, H) * 0.03

  angleY += (targetAngleY - angleY) * 0.08
  targetAngleY += 0.012

  const cos = Math.cos(angleY)
  const sin = Math.sin(angleY)
  const persp = 900
  const depthOffset = 320

  ctx.globalCompositeOperation = 'lighter'

  for (const p of treeParticles) {
    const rx = p.x * cos + p.z * sin
    const rz = -p.x * sin + p.z * cos
    const s = persp / (persp + rz + depthOffset)
    const x = cx + rx * s * scale
    const y = cy - p.y * s * scale
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue

    const radius = Math.max(0.5, p.size * s * scale)
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 0.003 + p.phase)
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1

  for (const s of snowflakes) {
    s.y += s.vy
    s.x += s.vx
    if (s.y > H + 5) {
      s.y = -5
      s.x = Math.random() * W
    }
    if (s.x > W + 5) s.x = -5
    if (s.x < -5) s.x = W + 5
    ctx.globalAlpha = s.alpha
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.globalAlpha = 1
  rafId = requestAnimationFrame(render)
}

function toggleMusic() {
  const a = audioEl.value
  if (!a) return
  if (a.paused) {
    a.play().then(() => { playing.value = true }).catch(() => {})
  } else {
    a.pause()
    playing.value = false
  }
}

onMounted(() => {
  resize()
  rafId = requestAnimationFrame(render)
  window.addEventListener('resize', resize)

  const a = audioEl.value
  if (a) {
    a.volume = 0.6
    a.addEventListener('play', () => { playing.value = true })
    a.addEventListener('pause', () => { playing.value = false })
    a.play().then(() => { playing.value = true }).catch(() => {})
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', resize)
  if (audioEl.value) audioEl.value.pause()
})
</script>

<style scoped>
.love-page {
  position: relative;
  height: var(--app-full-vh);
  overflow: hidden;
  background: linear-gradient(180deg, #061a2a 0%, #04101c 100%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.music-btn {
  position: absolute;
  padding: 0;
  right: 16px;
  bottom: 24px;
  z-index: 10;
  width: 44px;
  height: 44px;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 22px;
  line-height: 44px;
  text-align: center;
  cursor: pointer;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  transition: background 0.3s, transform 0.15s;
}
.music-btn.on {
  background: rgba(255, 215, 0, 0.9);
  color: #3a2a00;
}
.music-btn:active {
  transform: scale(0.9);
}
</style>
