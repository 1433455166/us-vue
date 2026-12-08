<template>
  <div class="love-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <!-- 主题：心动漂浮 -->
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'

const canvas = ref(null)
let ctx = null
let W = 0
let H = 0
let hearts = []
let rafId = 0

const COLORS = ['#ff4d94', '#ff6b9d', '#ff8fab', '#ff3e6c', '#f86ba8', '#ffb3c6', '#ffd1dc']

function drawHeart(x, y, scale, color, alpha, rot) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(rot)
  ctx.scale(scale, scale)
  ctx.globalAlpha = alpha
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.moveTo(0, 0.3)
  ctx.bezierCurveTo(0, 0.1, -0.4, -0.1, -0.4, -0.4)
  ctx.bezierCurveTo(-0.4, -0.7, -0.1, -0.8, 0, -0.5)
  ctx.bezierCurveTo(0.1, -0.8, 0.4, -0.7, 0.4, -0.4)
  ctx.bezierCurveTo(0.4, -0.1, 0, 0.1, 0, 0.3)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function spawnHeart(randomY) {
  const width = Math.random() * 26 + 12
  return {
    x: Math.random() * W,
    y: randomY ? Math.random() * H : H + width,
    size: width,
    vy: Math.random() * 0.8 + 0.4,
    sway: Math.random() * Math.PI * 2,
    swaySpeed: Math.random() * 0.02 + 0.008,
    swayAmp: Math.random() * 1.2 + 0.4,
    rot: (Math.random() - 0.5) * 0.6,
    rotSpeed: (Math.random() - 0.5) * 0.008,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    alpha: Math.random() * 0.5 + 0.35,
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

  const count = Math.max(24, Math.min(60, Math.floor((W * H) / 30000)))
  hearts = []
  for (let i = 0; i < count; i++) hearts.push(spawnHeart(true))
}

function render() {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  for (let i = 0; i < hearts.length; i++) {
    const h = hearts[i]
    h.y -= h.vy
    h.sway += h.swaySpeed
    h.rot += h.rotSpeed
    const x = h.x + Math.sin(h.sway) * h.swayAmp * 12
    drawHeart(x, h.y, h.size / 0.8, h.color, h.alpha, h.rot)
    if (h.y < -h.size * 2) hearts[i] = spawnHeart(false)
  }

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
  background: linear-gradient(180deg, #2b0a3d 0%, #12041a 100%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
