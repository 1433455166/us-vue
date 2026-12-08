<template>
  <div class="love-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <!-- 主题：粉色粒子爱心 -->
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'

const canvas = ref(null)
let ctx = null
let W = 0
let H = 0
let particles = []
let rafId = 0

const COLORS = ['#ff6b9d', '#ff3e6c', '#ff8fab', '#ffb3c6', '#ff4d94', '#ff7eb3', '#ffd1dc']

function heartPoint(t) {
  const x = 16 * Math.pow(Math.sin(t), 3)
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
  return { x, y: -y }
}

function initParticles() {
  const count = Math.max(200, Math.min(450, Math.floor((W * H) / 5000)))
  particles = []
  for (let i = 0; i < count; i++) {
    particles.push({
      t: Math.random() * Math.PI * 2,
      jitter: (Math.random() - 0.5) * 0.4,
      size: Math.random() * 2.2 + 1,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      phase: Math.random() * Math.PI * 2,
    })
  }
}

function resize() {
  const el = canvas.value
  const dpr = window.devicePixelRatio || 1
  W = el.clientWidth
  H = el.clientHeight
  el.width = W * dpr
  el.height = H * dpr
  ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  initParticles()
}

function render(time) {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  const beat = 1 + 0.06 * Math.sin(time * 0.004)
  const scale = (Math.min(W, H) / 46) * beat
  const cx = W / 2
  const cy = H / 2 - Math.min(W, H) * 0.03

  for (const p of particles) {
    const t = p.t + p.jitter + 0.04 * Math.sin(time * 0.002 + p.phase)
    const pos = heartPoint(t)
    const wobble = 0.03 * Math.sin(time * 0.003 + p.phase)
    const x = cx + (pos.x + wobble) * scale
    const y = cy + pos.y * scale
    const alpha = 0.5 + 0.5 * Math.sin(time * 0.003 + p.phase)
    ctx.globalAlpha = Math.max(0.2, alpha)
    ctx.fillStyle = p.color
    ctx.shadowBlur = 10
    ctx.shadowColor = p.color
    ctx.beginPath()
    ctx.arc(x, y, p.size, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  rafId = requestAnimationFrame(render)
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
  background: radial-gradient(circle at 50% 35%, #3a0d2a 0%, #16040f 75%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
