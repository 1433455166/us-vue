<template>
  <div class="canvas-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <!-- 主题：流星雨 -->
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

let stars = []
let meteors = []

function resize() {
  const el = canvas.value
  const dpr = window.devicePixelRatio || 1
  W = el.clientWidth
  H = el.clientHeight
  el.width = W * dpr
  el.height = H * dpr
  ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  stars = []
  const n = Math.floor((W * H) / 6000)
  for (let i = 0; i < n; i++) {
    stars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.random() * 1.2 + 0.4,
      phase: Math.random() * Math.PI * 2,
    })
  }
  meteors = []
}

function spawnMeteor() {
  meteors.push({
    x: Math.random() * W * 1.2,
    y: Math.random() * H * 0.4,
    vx: -(Math.random() * 6 + 6),
    vy: Math.random() * 3 + 2,
    life: 0,
    maxLife: 60 + Math.random() * 30,
  })
}

function render(time) {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  for (const s of stars) {
    ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.002 + s.phase))
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2)
    ctx.fill()
  }

  if (meteors.length < 6 && Math.random() < 0.02) spawnMeteor()

  for (let i = meteors.length - 1; i >= 0; i--) {
    const m = meteors[i]
    m.x += m.vx
    m.y += m.vy
    m.life++
    const t = m.life / m.maxLife
    const tail = 14
    const grad = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * tail, m.y - m.vy * tail)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.strokeStyle = grad
    ctx.lineWidth = 2
    ctx.shadowBlur = 12
    ctx.shadowColor = '#b58cff'
    ctx.beginPath()
    ctx.moveTo(m.x, m.y)
    ctx.lineTo(m.x - m.vx * tail, m.y - m.vy * tail)
    ctx.stroke()
    ctx.shadowBlur = 0
    if (m.life >= m.maxLife || m.y > H || m.x < -50) meteors.splice(i, 1)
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
  background: radial-gradient(circle at 50% 20%, #141033 0%, #03020a 85%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
