<template>
  <div class="love-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <!-- 主题：爱心粒子汇聚 -->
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

function heartPoint(t) {
  const x = 16 * Math.pow(Math.sin(t), 3)
  const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))
  return { x, y }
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

  const m = Math.min(W, H)
  const scale = m / 34
  const colors = ['#ff4d94', '#ff6b9d', '#ff8fab', '#ff3e6c', '#ffd1dc']
  particles = []
  const n = 420
  for (let i = 0; i < n; i++) {
    const t = Math.random() * Math.PI * 2
    const hp = heartPoint(t)
    particles.push({
      sx: Math.random() * W,
      sy: Math.random() * H,
      hx: W / 2 + hp.x * scale,
      hy: H / 2 + hp.y * scale,
      r: Math.random() * 1.6 + 0.6,
      color: colors[Math.floor(Math.random() * colors.length)],
      phase: Math.random() * Math.PI * 2,
    })
  }
}

function render(time) {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  const cycle = (time % 6000) / 6000
  const p = cycle < 0.5 ? cycle * 2 : (1 - cycle) * 2
  const t = p * p * (3 - 2 * p)

  for (const pt of particles) {
    const x = pt.sx + (pt.hx - pt.sx) * t
    const y = pt.sy + (pt.hy - pt.sy) * t
    const tw = 0.5 + 0.5 * Math.sin(time * 0.005 + pt.phase)
    ctx.globalAlpha = 0.5 + 0.5 * tw
    ctx.fillStyle = pt.color
    ctx.beginPath()
    ctx.arc(x, y, pt.r, 0, Math.PI * 2)
    ctx.fill()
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
.love-page {
  position: relative;
  height: var(--app-full-vh);
  overflow: hidden;
  background: radial-gradient(circle at 50% 50%, #240a1e 0%, #08010d 85%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
