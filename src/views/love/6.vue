<template>
  <div class="love-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <!-- 主题：粒子告白 -->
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

function sampleTextPoints() {
  const text = 'LOVE'
  const off = document.createElement('canvas')
  off.width = 600
  off.height = 200
  const octx = off.getContext('2d')
  octx.fillStyle = '#fff'
  octx.font = 'bold 130px sans-serif'
  octx.textAlign = 'center'
  octx.textBaseline = 'middle'
  octx.fillText(text, off.width / 2, off.height / 2)
  const data = octx.getImageData(0, 0, off.width, off.height).data
  const pts = []
  const step = 4
  for (let y = 0; y < off.height; y += step) {
    for (let x = 0; x < off.width; x += step) {
      if (data[(y * off.width + x) * 4 + 3] > 128) pts.push({ x, y })
    }
  }
  return pts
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

  const colors = ['#ff4d94', '#ff6b9d', '#ff8fab', '#ff3e6c', '#ffd1dc']
  const pts = sampleTextPoints()
  const scale = (W * 0.92) / 600
  particles = pts.map((p) => ({
    sx: Math.random() * W,
    sy: Math.random() * H,
    tx: W / 2 + (p.x - 300) * scale,
    ty: H / 2 + (p.y - 100) * scale,
    r: Math.random() * 1.6 + 0.7,
    color: colors[Math.floor(Math.random() * colors.length)],
    phase: Math.random() * Math.PI * 2,
  }))
}

function ease(x) {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2
}

function render(time) {
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)

  const cycle = (time % 8000) / 8000
  let t
  if (cycle < 0.2) t = ease(cycle / 0.2)
  else if (cycle < 0.85) t = 1
  else t = 1 - ease((cycle - 0.85) / 0.15)

  const breath = 1 + 0.05 * Math.sin(time * 0.004)

  for (const p of particles) {
    const cx = W / 2 + (p.tx - W / 2) * breath
    const cy = H / 2 + (p.ty - H / 2) * breath
    const x = p.sx + (cx - p.sx) * t
    const y = p.sy + (cy - p.sy) * t
    const tw = 0.5 + 0.5 * Math.sin(time * 0.006 + p.phase)
    ctx.globalAlpha = 0.5 + 0.5 * tw
    ctx.fillStyle = p.color
    ctx.beginPath()
    ctx.arc(x, y, p.r, 0, Math.PI * 2)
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
  background: radial-gradient(circle at 50% 45%, #1c0a2e 0%, #060110 85%);
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
</style>
