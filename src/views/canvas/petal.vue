<template>
  <div class="canvas-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <!-- 主题：玫瑰花瓣 -->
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

let petals = []
const COLORS = ['#ff3e6c', '#ff5c8a', '#e91e63', '#ff7eb3', '#d81b60']

function resize() {
  const el = canvas.value
  const dpr = window.devicePixelRatio || 1
  W = el.clientWidth
  H = el.clientHeight
  el.width = W * dpr
  el.height = H * dpr
  ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  petals = []
  const n = Math.max(20, Math.min(50, Math.floor((W * H) / 25000)))
  for (let i = 0; i < n; i++) petals.push(spawnPetal(true))
}

function spawnPetal(randomY) {
  const size = Math.random() * 14 + 8
  return {
    x: Math.random() * W,
    y: randomY ? Math.random() * H : -size,
    size,
    vy: Math.random() * 1.2 + 0.6,
    sway: Math.random() * Math.PI * 2,
    swaySpeed: Math.random() * 0.02 + 0.01,
    swayAmp: Math.random() * 30 + 15,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.03,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    alpha: Math.random() * 0.4 + 0.5,
  }
}

function render() {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  for (let i = 0; i < petals.length; i++) {
    const p = petals[i]
    p.y += p.vy
    p.sway += p.swaySpeed
    p.rot += p.rotSpeed
    const x = p.x + Math.sin(p.sway) * p.swayAmp
    ctx.save()
    ctx.translate(x, p.y)
    ctx.rotate(p.rot)
    ctx.globalAlpha = p.alpha
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size)
    grad.addColorStop(0, p.color)
    grad.addColorStop(1, 'rgba(120, 10, 40, 0)')
    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.ellipse(0, 0, p.size, p.size * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    if (p.y > H + p.size * 2) petals[i] = spawnPetal(false)
  }
  ctx.globalAlpha = 1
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
.canvas-page {
  position: relative;
  height: var(--app-full-vh);
  overflow: hidden;
  background: linear-gradient(180deg, #2b0a1a 0%, #0d0210 100%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
