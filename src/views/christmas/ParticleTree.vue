<template>
  <div class="particle-tree-page">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <audio
      ref="audioEl"
      src="https://upload.wikimedia.org/wikipedia/commons/a/a6/We_Wish_you_a_Merry_Christmas_%28ISRC_USUAN1100369%29.mp3"
      loop
      preload="auto"
    ></audio>
    <div class="title">
      <div class="title-main">Merry Christmas</div>
      <div class="title-sub">🎄 圣诞快乐 🎄</div>
    </div>
    <button
      class="music-btn"
      :class="{ on: playing }"
      @click="toggleMusic"
      title="背景音乐"
    >
      ♪
    </button>
  </div>
</template>

<script setup>
// 源代码参考：https://github.com/lan0720/christmas-tree-html
// 原始实现为 ZekangLi-Zico/Christmas-Tree 的 Canvas 2D 优化移植，
// 采用 96 桶深度排序 + getContext('2d', {alpha:false}) + 帧率无关旋转 + 径向渐变雪花
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'

const TAU = Math.PI * 2
const CAM_DIST = 13
const CAM_HEIGHT = 6.0
const PITCH = -0.25
const TREE_HEIGHT = 12.0
const SNOW_COUNT = 10
const BUCKET_COUNT = 96

const canvas = ref(null)
const audioEl = ref(null)
const playing = ref(false)

let ctx = null
let W = 0
let H = 0
let scale = 1
let points = []
let visible = new Float32Array(0)
let buckets = []
let snow = []
let angle = 0
let lastTime = 0
let rafId = 0

const random = (a, b) => a + Math.random() * (b - a)
const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)))
const rgb = (r, g, b) => `rgb(${clamp255(r)},${clamp255(g)},${clamp255(b)})`
const cp = Math.cos(PITCH)
const sp = Math.sin(PITCH)

function addPolar(radius, ang, y, color) {
  points.push([radius * Math.cos(ang), y, radius * Math.sin(ang), color])
}

function genTreePoints(treeCount) {
  const spiralN = Math.floor(treeCount * 0.7)
  for (let i = 0; i < spiralN; i++) {
    const u = Math.random()
    const h = u ** 1.6
    const branch = 1 + 0.65 * Math.max(0, Math.sin((h * 5.8 + 0.15) * TAU))
    const radius = (1 - h) ** 1.1 * branch * 3.2 * random(0.85, 1.08)
    const ang = u * 9 * TAU + random(-0.22, 0.22)
    const boost = Math.max(0.15, 1 - Math.abs(h - 0.55) * 1.5)
    const color = Math.random() < 0.08
      ? rgb(255, random(220, 255), random(230, 255))
      : rgb(255, 155 + 90 * boost + random(-15, 20), 185 + 70 * boost + random(-15, 35))
    addPolar(radius, ang, 12 * h + 0.2, color)
  }
  for (let i = spiralN; i < treeCount; i++) {
    const h = Math.random() ** 1.9
    const branch = 1 + 0.65 * Math.max(0, Math.sin((h * 5.8 + 0.15) * TAU))
    const radius = (1 - h) ** 1.1 * branch * 4.3 * Math.sqrt(Math.random())
    const ang = random(0, TAU)
    const color = rgb(255, random(165, 225), random(190, 250))
    addPolar(radius, ang, 12 * h + 0.2 + random(-0.08, 0.08), color)
  }
}

function genGroundPoints(groundCount) {
  const rings = [4.6, 6, 7.4, 8.8, 10.2, 11.4]
  for (let i = 0; i < groundCount; i++) {
    const radius = rings[Math.floor(random(0, rings.length))] +
      0.3 * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(random(0, TAU))
    const c = Math.random() < 0.15 ? random(235, 255) : random(190, 235)
    addPolar(radius, random(0, TAU), -0.25, rgb(c, c, 255))
  }
}

function genStarPoints(starCount) {
  for (let i = 0; i < starCount; i++) {
    const c = random(215, 255)
    points.push([random(-18, 18), random(3, 18), random(-18, 18), rgb(c, c, 255)])
  }
}

function genHeartPoints(heartCount) {
  for (let i = 0; i < heartCount;) {
    const x = random(-1.3, 1.3)
    const y = random(-1.4, 1.4)
    if ((x * x + y * y - 1) ** 3 - x * x * y ** 3 > 0) continue
    const light = Math.max(0.35, 1.15 - 0.5 * Math.hypot(x, y))
    points.push([x * 0.72, 12.05 + (y + 1) * 0.45, random(-0.18, 0.18), rgb(255, 130 * light + 80, 190 * light + 70)])
    i++
  }
}

function makeFlake() {
  return { x: Math.random(), y: random(-0.09, 1), r: random(10, 16), v: random(30, 45) / 900 }
}

function resize() {
  const el = canvas.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = el.clientWidth
  H = el.clientHeight
  el.width = Math.round(W * dpr)
  el.height = Math.round(H * dpr)
  ctx = el.getContext('2d', { alpha: false })
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  scale = Math.min(H / 900, W / (W < H ? 760 : 1050))

  const areaRatio = (W * H) / (1600 * 900)
  const treeCount = Math.max(4000, Math.min(16000, Math.round(50000 * areaRatio)))
  const groundCount = Math.max(400, Math.min(2000, Math.round(4000 * areaRatio)))
  const starCount = Math.max(200, Math.min(800, Math.round(1200 * areaRatio)))
  const heartCount = Math.max(180, Math.min(600, Math.round(1000 * areaRatio)))

  points = []
  genTreePoints(treeCount)
  genGroundPoints(groundCount)
  genStarPoints(starCount)
  genHeartPoints(heartCount)

  visible = new Float32Array(points.length * 3)
  buckets = Array.from({ length: BUCKET_COUNT }, () => [])
  snow = Array.from({ length: SNOW_COUNT }, makeFlake)
}

function render(time) {
  if (!ctx) return
  const dt = lastTime ? Math.min(0.05, (time - lastTime) / 1000) : 0
  lastTime = time
  angle = (angle + 0.27 * dt) % TAU
  const ca = Math.cos(angle)
  const sa = Math.sin(angle)

  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, W, H)

  for (const bucket of buckets) bucket.length = 0

  for (let i = 0; i < points.length; i++) {
    const [x, y, z] = points[i]
    const zz = x * sa + z * ca
    const d = y * sp + zz * cp + CAM_DIST
    if (d <= 0.1) continue
    const f = 567 * scale / d
    const sx = W / 2 + (x * ca - z * sa) * f
    const sy = H / 2 - (y * cp - zz * sp - CAM_HEIGHT) * f
    if (sx < 0 || sx >= W || sy < 0 || sy >= H) continue
    visible[i * 3] = sx
    visible[i * 3 + 1] = sy
    visible[i * 3 + 2] = Math.max(0.65, Math.max(1, Math.floor(3.6 - d * 0.13)) * scale)
    buckets[Math.min(95, Math.floor(d * 2))].push(i)
  }

  for (let b = BUCKET_COUNT - 1; b >= 0; b--) {
    const bucket = buckets[b]
    for (let k = 0; k < bucket.length; k++) {
      const i = bucket[k]
      ctx.fillStyle = points[i][3]
      ctx.beginPath()
      ctx.arc(visible[i * 3], visible[i * 3 + 1], visible[i * 3 + 2], 0, TAU)
      ctx.fill()
    }
  }

  for (const flake of snow) {
    flake.y += flake.v * dt
    if (flake.y > 1.06) Object.assign(flake, makeFlake(), { y: random(-0.09, -0.01) })
    const x = flake.x * W
    const y = flake.y * H
    const r = flake.r * Math.max(0.5, scale)
    const glow = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 1.3)
    glow.addColorStop(0, `rgba(255,255,255,${Math.max(0, Math.min(1, (1.06 - flake.y) / 0.3))})`)
    glow.addColorStop(0.5, 'rgba(255,255,255,0.18)')
    glow.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = glow
    ctx.fillRect(x - r * 1.3, y - r * 1.3, r * 2.6, r * 2.6)
  }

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
  lastTime = 0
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
.particle-tree-page {
  position: relative;
  height: var(--app-full-vh);
  overflow: hidden;
  background: #000000;
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
}
.title {
  position: absolute;
  left: 24px;
  top: 30%;
  z-index: 5;
  pointer-events: none;
  user-select: none;
}
.title-main {
  font-family: 'Monotype Corsiva', Georgia, 'Times New Roman', serif;
  font-style: italic;
  font-size: clamp(26px, 5vw, 46px);
  color: #ffffff;
  text-shadow: 0 0 18px rgba(180, 200, 255, 0.6);
}
.title-sub {
  margin-top: 8px;
  font-size: clamp(14px, 2.6vw, 22px);
  color: rgba(255, 220, 150, 0.9);
  text-shadow: 0 0 12px rgba(255, 200, 120, 0.5);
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