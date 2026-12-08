<template>
  <div class="love-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <!-- 主题：爱心烟花 -->
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'

const canvas = ref(null)
let ctx = null
let W = 0
let H = 0
let rafId = 0

let particles = []
const COLORS = ['#ff4d94', '#ff6b9d', '#ff8fab', '#ff3e6c', '#ffd1dc']

function heartPoint(t) {
  const x = 16 * Math.pow(Math.sin(t), 3)
  const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
  return { x, y: -y }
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
  particles = []
}

function spawn() {
  const cx = Math.random() * W
  const cy = Math.random() * H * 0.5 + H * 0.1
  const size = Math.random() * 45 + 30
  const color = COLORS[Math.floor(Math.random() * COLORS.length)]
  const n = 70
  for (let i = 0; i < n; i++) {
    const t = Math.random() * Math.PI * 2
    const p = heartPoint(t)
    const j = 1 + (Math.random() - 0.5) * 0.25
    particles.push({
      x: cx,
      y: cy,
      tx: cx + p.x * size * j,
      ty: cy + p.y * size * j,
      life: 0,
      maxLife: 50 + Math.random() * 35,
      color,
      size: Math.random() * 2 + 1,
    })
  }
}

function render() {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  if (particles.length < 500 && Math.random() < 0.04) spawn()

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.life++
    const t = p.life / p.maxLife
    const ease = 1 - Math.pow(1 - t, 2)
    const x = p.x + (p.tx - p.x) * ease
    const y = p.y + (p.ty - p.y) * ease
    ctx.globalAlpha = Math.max(0, 1 - t)
    ctx.fillStyle = p.color
    ctx.shadowBlur = 8
    ctx.shadowColor = p.color
    ctx.beginPath()
    ctx.arc(x, y, p.size * (1 - t * 0.5), 0, Math.PI * 2)
    ctx.fill()
    if (p.life >= p.maxLife) particles.splice(i, 1)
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
  background: radial-gradient(circle at 50% 40%, #1a0533 0%, #05010a 80%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
