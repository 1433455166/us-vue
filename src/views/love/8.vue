<template>
  <div class="love-page" :style="{ background: current.background }">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <div class="theme-bar">
      <button
        v-for="t in themeList"
        :key="t.key"
        type="button"
        class="theme-btn"
        :class="{ active: theme === t.key }"
        @click="switchTheme(t.key)"
      >{{ t.label }}</button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AppTopSpace from '../../components/AppTopSpace.vue'

const route = useRoute()
const router = useRouter()

const canvas = ref(null)
let ctx = null
let W = 0
let H = 0
let particles = []
let orbiters = []
let stars = []
let rafId = 0

const THEMES = {
  '8': {
    key: '8',
    label: '经典粉红',
    colors: ['#ff5c8a', '#ff2e63', '#ff7eb3', '#ff9ecb', '#ff4466', '#ffd1dc'],
    background: 'radial-gradient(circle at 50% 35%, #2a0a1c 0%, #0d030a 80%)',
    glow: false,
    glowColor: 'rgba(255, 110, 140, 0.20)',
    stars: false,
    orbiters: false,
  },
  '9': {
    key: '9',
    label: '玫瑰金',
    colors: ['#ff4d6d', '#ff758f', '#ffb199', '#ffd6ba', '#e63946', '#f7a1c4', '#ffc94d'],
    background: 'radial-gradient(circle at 50% 35%, #3a0d1f 0%, #14040d 80%)',
    glow: true,
    glowColor: 'rgba(255, 110, 140, 0.20)',
    stars: false,
    orbiters: false,
  },
  '10': {
    key: '10',
    label: '星空银河',
    colors: ['#7b9cff', '#9b8cff', '#c38bff', '#7fd8ff', '#ffffff', '#ff9ecb'],
    background: 'radial-gradient(circle at 50% 40%, #14122e 0%, #060614 80%)',
    glow: false,
    glowColor: 'rgba(255, 255, 255, 0)',
    stars: true,
    orbiters: true,
  },
}

const themeList = Object.values(THEMES)
const initialTheme = route.query.theme && THEMES[route.query.theme] ? route.query.theme : '8'
const theme = ref(initialTheme)
const current = computed(() => THEMES[theme.value])

function heartPoint(t) {
  const x = 16 * Math.pow(Math.sin(t), 3)
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
  return { x, y }
}

function initParticles() {
  const count = Math.max(400, Math.min(1200, Math.floor((W * H) / 900)))
  particles = []
  orbiters = []
  const colors = current.value.colors
  for (let i = 0; i < count; i++) {
    const t = Math.random() * Math.PI * 2
    const hp = heartPoint(t)
    const jitter = 0.35
    particles.push({
      x: hp.x + (Math.random() - 0.5) * jitter,
      y: hp.y + 2.5 + (Math.random() - 0.5) * jitter,
      z: (Math.random() - 0.5) * 5,
      size: Math.random() * 0.14 + 0.1,
      color: colors[Math.floor(Math.random() * colors.length)],
      phase: Math.random() * Math.PI * 2,
    })
  }
  if (current.value.orbiters) {
    for (let i = 0; i < 60; i++) {
      orbiters.push({
        a0: (i / 60) * Math.PI * 2,
        r: 20 + (Math.random() - 0.5) * 4,
        y: (Math.random() - 0.5) * 6,
        size: Math.random() * 0.12 + 0.06,
        color: Math.random() < 0.5 ? '#ffffff' : '#ff9ecb',
        phase: Math.random() * Math.PI * 2,
      })
    }
  }
}

function initStars() {
  stars = []
  if (!current.value.stars) return
  const count = Math.max(40, Math.min(120, Math.floor(W / 10)))
  for (let i = 0; i < count; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.4 + 0.4,
      alpha: Math.random() * 0.7 + 0.2,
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
  initParticles()
  initStars()
}

function render(time) {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)
  const cfg = current.value

  if (cfg.stars) {
    for (const st of stars) {
      const tw = 0.5 + 0.5 * Math.sin(time * 0.004 + st.twinkle)
      ctx.globalAlpha = st.alpha * tw
      ctx.fillStyle = '#ffffff'
      ctx.beginPath()
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  const cx = W / 2
  const cy = H / 2

  if (cfg.glow) {
    const glowR = Math.min(W, H) * 0.42
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, glowR)
    grad.addColorStop(0, cfg.glowColor)
    grad.addColorStop(1, 'rgba(255, 110, 140, 0)')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
  }

  const beat = 1 + 0.05 * Math.sin(time * 0.004)
  const scale = (Math.min(W, H) / 40) * beat
  const angleY = time * 0.001
  const cos = Math.cos(angleY)
  const sin = Math.sin(angleY)
  const persp = 40
  const depthOffset = 15

  ctx.globalCompositeOperation = 'lighter'

  for (const p of particles) {
    const breath = Math.sin(time * 0.02 + p.phase) * 0.15
    const px = p.x + breath
    const py = p.y + breath
    const rx = px * cos + p.z * sin
    const rz = -px * sin + p.z * cos
    const s = persp / (persp + rz + depthOffset)
    const x = cx + rx * s * scale
    const y = cy - py * s * scale
    if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue

    const radius = Math.max(0.5, p.size * s * scale)
    const alpha = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 0.003 + p.phase))
    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
  }

  if (cfg.orbiters) {
    for (const o of orbiters) {
      const a = o.a0 + angleY * 1.5
      const ox = Math.cos(a) * o.r
      const oz = Math.sin(a) * o.r
      const s = persp / (persp + oz + depthOffset)
      const x = cx + ox * s * scale
      const y = cy - o.y * s * scale
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue
      const radius = Math.max(0.5, o.size * s * scale)
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 0.005 + o.phase)
      ctx.fillStyle = o.color
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.globalCompositeOperation = 'source-over'
  ctx.globalAlpha = 1
  rafId = requestAnimationFrame(render)
}

function switchTheme(key) {
  if (theme.value === key) return
  theme.value = key
  initParticles()
  initStars()
  router.replace({ query: { ...route.query, theme: key } })
}

onMounted(() => {
  resize()
  rafId = requestAnimationFrame(render)
  window.addEventListener('resize', resize)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', resize)
})
</script>

<style scoped>
.love-page {
  position: relative;
  height: var(--app-full-vh);
  overflow: hidden;
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.theme-bar {
  position: absolute;
  left: 50%;
  bottom: calc(24px + env(safe-area-inset-bottom));
  transform: translateX(-50%);
  display: flex;
  gap: 10px;
  z-index: 10;
}
.theme-btn {
  padding: 8px 16px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 999px;
  background: rgba(0, 0, 0, 0.35);
  color: rgba(255, 255, 255, 0.85);
  font-size: 14px;
  cursor: pointer;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
  transition: all 0.2s ease;
}
.theme-btn.active {
  background: rgba(255, 255, 255, 0.92);
  color: #111;
  border-color: rgba(255, 255, 255, 0.9);
}
</style>
