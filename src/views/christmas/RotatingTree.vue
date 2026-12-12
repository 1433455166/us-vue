<template>
  <div class="rotating-tree-page">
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
// 源代码参考：https://github.com/ZekangLi-Zico/Christmas-Tree
// 原始实现为 Python + Pygame 的 3D 旋转圣诞树动画，此处移植为 Vue + Canvas 2D
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'

const TAU = Math.PI * 2
const CAM_DIST = 13
const CAM_HEIGHT = 6.0
const PITCH = -0.25
const TREE_HEIGHT = 12.0
const SNOW2D_POINTS = 10

const canvas = ref(null)
const audioEl = ref(null)
const playing = ref(false)

let ctx = null
let W = 0
let H = 0
let unit = 0
let FOCAL = 0
let points = []
let snowflakes = []
let angle = 0
let lastTime = 0
let rafId = 0

const randint = (a, b) => a + Math.floor(Math.random() * (b - a + 1))
const uniform = (a, b) => a + Math.random() * (b - a)
const clamp255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v))

function randn() {
  let u = 0
  let v = 0
  while (u === 0) u = Math.random()
  while (v === 0) v = Math.random()
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v)
}
const gauss = (mu, sigma) => mu + randn() * sigma

function genTreePoints(treeCount) {
  const pts = []
  const loops = 9
  const spiralN = Math.floor(treeCount * 0.7)

  for (let i = 0; i < spiralN; i++) {
    const u = Math.random()
    const h = Math.pow(u, 1.6)
    const y = TREE_HEIGHT * h + 0.2

    let baseR = Math.pow(1 - h, 1.1) * 3.2
    const branchWave = Math.max(0, Math.sin((h * 5.8 + 0.15) * TAU))
    baseR *= 1 + 0.65 * branchWave

    const t = u * loops * TAU
    const a = t + uniform(-0.22, 0.22)
    const r = baseR * uniform(0.85, 1.08)
    const x = Math.cos(a) * r
    const z = Math.sin(a) * r

    const midBoost = Math.max(0.15, 1 - Math.abs(h - 0.55) * 1.5)
    if (Math.random() < 0.08) {
      const g = 255 - Math.floor(Math.random() * 36)
      const b = 230 + Math.floor(Math.random() * 26)
      pts.push([x, y, z, `rgb(255,${clamp255(g)},${clamp255(b)})`])
    } else {
      const g = clamp255(155 + 90 * midBoost + randint(-15, 20))
      const b = clamp255(185 + 70 * midBoost + randint(-15, 35))
      pts.push([x, y, z, `rgb(255,${g},${b})`])
    }
  }

  for (let i = spiralN; i < treeCount; i++) {
    const h = Math.pow(Math.random(), 1.9)
    const y = TREE_HEIGHT * h + 0.2 + uniform(-0.08, 0.08)

    let baseR = Math.pow(1 - h, 1.1) * 4.3
    const branchWave = Math.max(0, Math.sin((h * 5.8 + 0.15) * TAU))
    baseR *= 1 + 0.65 * branchWave

    const r = baseR * Math.sqrt(Math.random())
    const a = Math.random() * TAU
    const x = Math.cos(a) * r + uniform(-0.08, 0.08)
    const z = Math.sin(a) * r + uniform(-0.08, 0.08)

    const g = randint(165, 225)
    const b = randint(190, 250)
    pts.push([x, y, z, `rgb(255,${g},${b})`])
  }
  return pts
}

function genGroundPoints(groundCount) {
  const pts = []
  const rings = [4.6, 6.0, 7.4, 8.8, 10.2, 11.4]
  for (let i = 0; i < groundCount; i++) {
    const ring = rings[Math.floor(Math.random() * rings.length)]
    const r = gauss(ring, 0.3)
    const theta = Math.random() * TAU
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    const c = Math.random() < 0.15 ? randint(235, 255) : randint(190, 235)
    pts.push([x, -0.25, z, `rgb(${c},${c},255)`])
  }
  return pts
}

function genStarPoints(starCount) {
  const pts = []
  for (let i = 0; i < starCount; i++) {
    const base = randint(215, 255)
    pts.push([uniform(-18, 18), uniform(3, 18), uniform(-18, 18), `rgb(${base},${base},255)`])
  }
  return pts
}

function genHeartPoints(heartCount) {
  const pts = []
  const scale = 0.9
  const topY = TREE_HEIGHT + 0.05

  while (pts.length < heartCount) {
    const x = uniform(-1.3, 1.3)
    const y = uniform(-1.4, 1.4)
    const f = Math.pow(x * x + y * y - 1, 3) - x * x * Math.pow(y, 3)
    if (f <= 0) {
      const wx = x * scale * 0.8
      const wy = topY + (y + 1.0) * scale * 0.5
      const wz = uniform(-0.18, 0.18)
      const dist = Math.hypot(x, y)
      const factor = Math.max(0.35, 1.15 - 0.5 * dist)
      const g = Math.max(120, Math.min(255, 130 * factor + 80))
      const b = Math.max(120, Math.min(255, 190 * factor + 70))
      pts.push([wx, wy, wz, `rgb(255,${Math.round(g)},${Math.round(b)})`])
    }
  }
  return pts
}

function makeFlake() {
  const snowScale = Math.min(W, H) / 900
  const speedScale = H / 900
  const x = uniform(0, W)
  const y = uniform(-80, -10) * speedScale
  const radius = uniform(10, 16) * snowScale
  const speed = uniform(30, 45) * speedScale
  const travel = H + 80 - y
  const life = travel / speed
  return { x, y, r: radius, v: speed, life, maxLife: life }
}

function initSnow2d() {
  snowflakes = []
  for (let i = 0; i < SNOW2D_POINTS; i++) snowflakes.push(makeFlake())
}

function updateSnow2d(dt) {
  for (const f of snowflakes) {
    f.y += f.v * dt
    f.life -= dt
    if (f.life <= 0 || f.y > H + 50) {
      Object.assign(f, makeFlake())
    }
  }
}

function drawSnow2d() {
  for (const f of snowflakes) {
    const phase = f.life / f.maxLife
    const alpha = phase > 0.3 ? 1 : Math.max(0, Math.min(1, phase / 0.3))
    const radii = [f.r * 1.3, f.r, f.r * 0.75, f.r * 0.55, f.r * 0.45]
    const alphas = [alpha / 20, alpha / 12, alpha / 6, alpha / 3, alpha]
    for (let i = 0; i < 5; i++) {
      if (alphas[i] <= 0) continue
      ctx.fillStyle = `rgba(255,255,255,${alphas[i]})`
      ctx.beginPath()
      ctx.arc(f.x, f.y, Math.max(1, radii[i]), 0, TAU)
      ctx.fill()
    }
  }
}

function projectPoint(x, y, z, angleValue, out) {
  const cosA = Math.cos(angleValue)
  const sinA = Math.sin(angleValue)
  const xz = x * cosA - z * sinA
  const zz = x * sinA + z * cosA

  const cosP = Math.cos(PITCH)
  const sinP = Math.sin(PITCH)
  let yp = y * cosP - zz * sinP
  let zp = y * sinP + zz * cosP

  zp += CAM_DIST
  yp -= CAM_HEIGHT

  if (zp <= 0.1) return false

  const f = FOCAL / zp
  out[0] = W / 2 + xz * f
  out[1] = H / 2 - yp * f
  out[2] = zp
  return true
}

function resize() {
  const el = canvas.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = el.clientWidth
  H = el.clientHeight
  el.width = Math.round(W * dpr)
  el.height = Math.round(H * dpr)
  ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  unit = Math.min(W, H) / 20
  FOCAL = unit * CAM_DIST

  const areaRatio = (W * H) / (1600 * 900)
  const treeCount = Math.max(4000, Math.min(14000, Math.round(50000 * areaRatio)))
  const groundCount = Math.max(400, Math.min(2000, Math.round(4000 * areaRatio)))
  const starCount = Math.max(200, Math.min(800, Math.round(1200 * areaRatio)))
  const heartCount = Math.max(180, Math.min(600, Math.round(1000 * areaRatio)))

  points = [
    ...genTreePoints(treeCount),
    ...genGroundPoints(groundCount),
    ...genStarPoints(starCount),
    ...genHeartPoints(heartCount),
  ]
  initSnow2d()
}

function render(time) {
  if (!ctx) return
  const dt = lastTime ? Math.min(0.05, (time - lastTime) / 1000) : 0.016
  lastTime = time

  ctx.fillStyle = '#02030a'
  ctx.fillRect(0, 0, W, H)

  updateSnow2d(dt)

  const out = [0, 0, 0]
  const draw = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i]
    if (!projectPoint(p[0], p[1], p[2], angle, out)) continue
    const depth = out[2]
    const size = Math.max(1, Math.floor(3.6 - depth * 0.13))
    draw.push([depth, out[0], out[1], size, p[3]])
  }

  draw.sort((a, b) => b[0] - a[0])

  for (let i = 0; i < draw.length; i++) {
    const d = draw[i]
    if (d[1] < 0 || d[1] >= W || d[2] < 0 || d[2] >= H) continue
    ctx.fillStyle = d[4]
    ctx.fillRect(d[1] - d[3] / 2, d[2] - d[3] / 2, d[3], d[3])
  }

  drawSnow2d()

  angle += 0.0045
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
.rotating-tree-page {
  position: relative;
  height: var(--app-full-vh);
  overflow: hidden;
  background: #02030a;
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
  font-family: Georgia, 'Times New Roman', serif;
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