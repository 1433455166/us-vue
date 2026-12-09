<template>
  <div class="fireworks-page" @pointerdown="handleClick">
    <AppTopSpace />
    <canvas ref="canvas" class="canvas"></canvas>
    <div class="hint">✨ 点击屏幕任意位置发射礼花 (冷却 0.5 秒) ✨</div>
    <div class="cooldown-bar"><div ref="cooldownFill" class="cooldown-fill"></div></div>
    <button class="sound-toggle" :class="{ muted: isMuted }" type="button" @pointerdown.stop="toggleSound">{{ isMuted ? '🔇' : '🔊' }}</button>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import AppTopSpace from '../../components/AppTopSpace.vue'

const canvas = ref(null)
const cooldownFill = ref(null)
const isMuted = ref(false)

let ctx = null
let W = 0
let H = 0
let rafId = 0
let time = 0

let audioCtx = null
let soundInitialized = false
let noiseBuffer = null

const GRAVITY = 0.08
const PALETTES = [
  ['#ff0055', '#ffbe0b', '#fb5607', '#ff006e', '#8338ec'],
  ['#00f5d4', '#00bbf9', '#9b5de5', '#f15bb5', '#fee440'],
  ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'],
  ['#ff9f1c', '#ffbf69', '#ffffff', '#cbf3f0', '#2ec4b6'],
  ['#7b2cbf', '#c77dff', '#e0aaff', '#ff9e00', '#ff0055'],
]

let rockets = []
let particles = []
let sparks = []
let shockwaves = []
let shakeIntensity = 0
let bgStars = []
const BG_STAR_COUNT = 160

let lastLaunchTime = 0
const COOLDOWN_MS = 500

function rand(min, max) { return Math.random() * (max - min) + min }
function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)] }

function initAudio() {
  if (soundInitialized) return
  try {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    soundInitialized = true
  } catch (e) {
    console.warn('Web Audio API 不受支持。')
  }
}

function getNoiseBuffer() {
  if (!noiseBuffer && audioCtx) {
    const bufferSize = audioCtx.sampleRate * 2
    noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1
  }
  return noiseBuffer
}

function playLaunchSound() {
  if (!audioCtx || isMuted.value) return
  const now = audioCtx.currentTime
  const duration = 0.6

  const osc = audioCtx.createOscillator()
  const oscGain = audioCtx.createGain()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(1200, now)
  osc.frequency.exponentialRampToValueAtTime(300, now + duration * 0.8)
  oscGain.gain.setValueAtTime(0.001, now)
  oscGain.gain.exponentialRampToValueAtTime(0.12, now + 0.05)
  oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.9)
  osc.connect(oscGain)
  oscGain.connect(audioCtx.destination)
  osc.start(now)
  osc.stop(now + duration)

  const noise = audioCtx.createBufferSource()
  noise.buffer = getNoiseBuffer()
  const noiseFilter = audioCtx.createBiquadFilter()
  noiseFilter.type = 'bandpass'
  noiseFilter.frequency.setValueAtTime(800, now)
  noiseFilter.frequency.exponentialRampToValueAtTime(2000, now + duration * 0.5)
  noiseFilter.Q.value = 1.5
  const noiseGain = audioCtx.createGain()
  noiseGain.gain.setValueAtTime(0.001, now)
  noiseGain.gain.exponentialRampToValueAtTime(0.06, now + 0.1)
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  noise.connect(noiseFilter)
  noiseFilter.connect(noiseGain)
  noiseGain.connect(audioCtx.destination)
  noise.start(now)
  noise.stop(now + duration)

  const subOsc = audioCtx.createOscillator()
  const subGain = audioCtx.createGain()
  subOsc.type = 'sine'
  subOsc.frequency.setValueAtTime(80, now)
  subOsc.frequency.linearRampToValueAtTime(40, now + duration)
  subGain.gain.setValueAtTime(0.001, now)
  subGain.gain.exponentialRampToValueAtTime(0.08, now + 0.1)
  subGain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  subOsc.connect(subGain)
  subGain.connect(audioCtx.destination)
  subOsc.start(now)
  subOsc.stop(now + duration)
}

function playExplosionSound(pan = 0) {
  if (!audioCtx || isMuted.value) return
  const now = audioCtx.currentTime
  const duration = 1.2

  let panner = null
  try {
    panner = audioCtx.createStereoPanner()
    panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), now)
    panner.connect(audioCtx.destination)
  } catch (e) {
    panner = null
  }
  const destination = panner || audioCtx.destination

  const subOsc = audioCtx.createOscillator()
  const subGain = audioCtx.createGain()
  subOsc.type = 'sine'
  subOsc.frequency.setValueAtTime(120, now)
  subOsc.frequency.exponentialRampToValueAtTime(30, now + 0.3)
  subGain.gain.setValueAtTime(0.3, now)
  subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)
  subOsc.connect(subGain)
  subGain.connect(destination)
  subOsc.start(now)
  subOsc.stop(now + 0.4)

  const noise = audioCtx.createBufferSource()
  noise.buffer = getNoiseBuffer()
  const noiseFilter = audioCtx.createBiquadFilter()
  noiseFilter.type = 'lowpass'
  noiseFilter.frequency.setValueAtTime(3000, now)
  noiseFilter.frequency.exponentialRampToValueAtTime(200, now + 0.3)
  const noiseGain = audioCtx.createGain()
  noiseGain.gain.setValueAtTime(0.4, now)
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5)
  noise.connect(noiseFilter)
  noiseFilter.connect(noiseGain)
  noiseGain.connect(destination)
  noise.start(now)
  noise.stop(now + 0.6)

  const hiss = audioCtx.createBufferSource()
  hiss.buffer = getNoiseBuffer()
  const hissFilter = audioCtx.createBiquadFilter()
  hissFilter.type = 'highpass'
  hissFilter.frequency.value = 4000
  const hissGain = audioCtx.createGain()
  hissGain.gain.setValueAtTime(0.001, now + 0.05)
  hissGain.gain.linearRampToValueAtTime(0.08, now + 0.1)
  hissGain.gain.exponentialRampToValueAtTime(0.001, now + duration)
  hiss.connect(hissFilter)
  hissFilter.connect(hissGain)
  hissGain.connect(destination)
  hiss.start(now + 0.05)
  hiss.stop(now + duration)
}

function initStars() {
  bgStars = []
  for (let i = 0; i < BG_STAR_COUNT; i++) {
    bgStars.push({
      x: Math.random() * W,
      y: Math.random() * H,
      radius: Math.random() * 1.5 + 0.5,
      alpha: Math.random() * 0.6 + 0.2,
      phase: Math.random() * Math.PI * 2,
    })
  }
}

function resize() {
  const el = canvas.value
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = el.clientWidth
  const h = el.clientHeight
  if (w === W && h === H) return
  W = w
  H = h
  el.width = W * dpr
  el.height = H * dpr
  ctx = el.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  initStars()
}

function launchRocket(targetX, targetY) {
  const startX = W * 0.5 + rand(-W * 0.15, W * 0.15)
  const startY = H + 10
  const dx = targetX - startX
  const dy = targetY - startY
  const dist = Math.hypot(dx, dy)
  const speed = rand(9, 14)
  const vx = (dx / dist) * speed
  const vy = (dy / dist) * speed
  const color = pick(pick(PALETTES))
  rockets.push({ x: startX, y: startY, vx, vy, color, targetY, life: 200 })
  playLaunchSound()
}

function explode(x, y, baseColor) {
  const palette = pick(PALETTES)
  const mainColors = [baseColor]
  if (Math.random() > 0.5) mainColors.push(pick(palette))
  if (Math.random() > 0.5) mainColors.push(pick(palette))

  const baseCount = Math.min(140, Math.floor((W * H) / 7000))
  const count = randInt(baseCount * 0.7, baseCount * 1.2)

  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2
    const speed = rand(2, 14)
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      color: Math.random() < 0.7 ? pick(mainColors) : pick(palette),
      size: rand(1.5, 5),
      shape: Math.random() < 0.6 ? 0 : (Math.random() < 0.5 ? 1 : 2),
      life: rand(50, 130),
      maxLife: 130,
      rotation: Math.random() * Math.PI * 2,
      rotationSpeed: (Math.random() - 0.5) * 0.2,
      gravityFactor: rand(0.6, 1.4),
      drag: rand(0.96, 0.995),
    })
  }

  shockwaves.push({
    x, y,
    radius: 5,
    maxRadius: rand(100, 180),
    alpha: 1,
    color: mainColors[0],
    speed: rand(4, 8),
  })

  shakeIntensity = Math.min(shakeIntensity + rand(4, 9), 15)
  const pan = (x / W) * 2 - 1
  playExplosionSound(pan)
}

function animate() {
  time += 0.02

  let shakeX = 0
  let shakeY = 0
  if (shakeIntensity > 0.1) {
    shakeX = (Math.random() - 0.5) * shakeIntensity
    shakeY = (Math.random() - 0.5) * shakeIntensity
    shakeIntensity *= 0.9
  } else {
    shakeIntensity = 0
  }

  ctx.fillStyle = 'rgba(2, 6, 23, 0.25)'
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.translate(shakeX, shakeY)

  for (let i = 0; i < bgStars.length; i++) {
    const s = bgStars[i]
    const twinkle = Math.sin(time * 2 + s.phase) * 0.3 + 0.7
    ctx.globalAlpha = s.alpha * twinkle
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i]
    const prevX = r.x
    const prevY = r.y
    r.x += r.vx
    r.y += r.vy
    r.vy += GRAVITY * 0.4
    r.vx *= 0.998
    const speed = Math.hypot(r.vx, r.vy)

    if (Math.random() < 0.8) {
      const sparkCount = randInt(1, 2)
      for (let s = 0; s < sparkCount; s++) {
        const sparkX = r.x - (r.vx / speed) * rand(2, 6)
        const sparkY = r.y - (r.vy / speed) * rand(2, 6)
        const spreadAngle = Math.atan2(-r.vy, -r.vx) + rand(-0.6, 0.6)
        const sparkSpeed = rand(1, 4)
        sparks.push({
          x: sparkX, y: sparkY,
          vx: Math.cos(spreadAngle) * sparkSpeed + r.vx * 0.3,
          vy: Math.sin(spreadAngle) * sparkSpeed + r.vy * 0.3,
          color: Math.random() < 0.5 ? r.color : '#ffbe0b',
          size: rand(1, 2.5),
          life: rand(15, 30),
          maxLife: 30,
        })
      }
    }

    ctx.fillStyle = r.color
    ctx.shadowColor = r.color
    ctx.shadowBlur = 25
    ctx.beginPath()
    ctx.arc(r.x, r.y, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = r.color
    ctx.lineWidth = 3
    ctx.globalAlpha = 0.6
    ctx.beginPath()
    ctx.moveTo(prevX, prevY)
    ctx.lineTo(r.x, r.y)
    ctx.stroke()
    ctx.globalAlpha = 1

    r.life--
    if (r.y <= r.targetY || r.life <= 0 || r.vy > 0) {
      explode(r.x, r.y, r.color)
      rockets.splice(i, 1)
    }
  }
  ctx.shadowBlur = 0

  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i]
    s.x += s.vx
    s.y += s.vy
    s.vy += GRAVITY * 0.5
    s.vx *= 0.97
    s.vy *= 0.97
    s.life--
    if (s.life <= 0) { sparks.splice(i, 1); continue }
    const alpha = s.life / s.maxLife
    ctx.globalAlpha = alpha
    ctx.fillStyle = s.color
    ctx.shadowColor = s.color
    ctx.shadowBlur = 10
    ctx.beginPath()
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i]
    sw.radius += sw.speed
    sw.alpha -= 0.02
    sw.speed *= 0.97
    if (sw.alpha <= 0 || sw.radius > sw.maxRadius) { shockwaves.splice(i, 1); continue }
    ctx.globalAlpha = sw.alpha * 0.7
    ctx.strokeStyle = sw.color
    ctx.lineWidth = 2 + sw.alpha * 6
    ctx.shadowColor = sw.color
    ctx.shadowBlur = 30
    ctx.beginPath()
    ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.shadowBlur = 0
  ctx.globalAlpha = 1

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.vx *= p.drag
    p.vy *= p.drag
    p.vy += GRAVITY * p.gravityFactor
    p.x += p.vx
    p.y += p.vy
    p.rotation += p.rotationSpeed
    p.life -= 1

    if (p.life <= 0 || p.x < -100 || p.x > W + 100 || p.y < -100 || p.y > H + 100) {
      particles.splice(i, 1)
      continue
    }

    const lifeRatio = p.life / p.maxLife
    const flicker = lifeRatio > 0.2 ? 1 : (Math.random() * 0.5 + 0.5)
    const alpha = (lifeRatio < 0.5 ? lifeRatio * 2 : 1) * flicker
    const size = p.size * (0.4 + lifeRatio * 0.6)

    ctx.globalAlpha = alpha
    ctx.fillStyle = p.color
    ctx.shadowColor = p.color
    ctx.shadowBlur = 12

    if (p.shape === 0) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, size, 0, Math.PI * 2)
      ctx.fill()
    } else if (p.shape === 1) {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rotation)
      ctx.fillRect(-size / 2, -size / 2, size, size)
      ctx.restore()
    } else {
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rotation)
      ctx.beginPath()
      for (let j = 0; j < 5; j++) {
        const a = (j * 2 * Math.PI) / 5
        const rr = size * 1.8
        const x1 = Math.cos(a) * rr
        const y1 = Math.sin(a) * rr
        if (j === 0) ctx.moveTo(x1, y1)
        else ctx.lineTo(x1, y1)
      }
      ctx.closePath()
      ctx.fill()
      ctx.restore()
    }
  }
  ctx.shadowBlur = 0
  ctx.globalAlpha = 1
  ctx.restore()

  const elapsed = Date.now() - lastLaunchTime
  const progress = Math.min((elapsed / COOLDOWN_MS) * 100, 100)
  if (cooldownFill.value) cooldownFill.value.style.width = progress + '%'

  rafId = requestAnimationFrame(animate)
}

function handleClick(e) {
  initAudio()
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume()

  const now = Date.now()
  if (now - lastLaunchTime < COOLDOWN_MS) return

  const x = e.clientX
  const y = e.clientY
  const targetY = Math.min(y, H * 0.8)
  launchRocket(x, targetY)
  lastLaunchTime = now

  if (particles.length > 3500) particles.splice(0, 1500)
  if (sparks.length > 1000) sparks.splice(0, 500)
}

function toggleSound() {
  isMuted.value = !isMuted.value
}

onMounted(() => {
  resize()
  rafId = requestAnimationFrame(animate)
  window.addEventListener('resize', resize)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', resize)
})
</script>

<style scoped>
.fireworks-page {
  position: relative;
  height: var(--app-full-vh);
  overflow: hidden;
  background: radial-gradient(circle at 50% 30%, #0f172a, #020617);
  user-select: none;
  cursor: pointer;
  touch-action: none;
  -webkit-tap-highlight-color: transparent;
}
.canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  z-index: 1;
}
.hint {
  position: absolute;
  bottom: 30px;
  left: 50%;
  transform: translateX(-50%);
  color: rgba(255, 255, 255, 0.6);
  font-size: 15px;
  letter-spacing: 3px;
  pointer-events: none;
  z-index: 10;
  text-shadow: 0 0 20px rgba(100, 200, 255, 0.4);
  animation: pulse 2s infinite ease-in-out;
  white-space: nowrap;
}
@keyframes pulse {
  0% { opacity: 0.5; }
  50% { opacity: 1; }
  100% { opacity: 0.5; }
}
.cooldown-bar {
  position: absolute;
  bottom: 70px;
  left: 50%;
  transform: translateX(-50%);
  width: 200px;
  height: 4px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 2px;
  overflow: hidden;
  z-index: 10;
  pointer-events: none;
  opacity: 0.8;
}
.cooldown-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #ff0055, #ffbe0b, #00f5d4);
  border-radius: 2px;
}
.sound-toggle {
  position: absolute;
  top: calc(var(--app-top-space, 44px) + 16px);
  right: 20px;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.2);
  color: rgba(255, 255, 255, 0.8);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  z-index: 100;
  font-size: 20px;
  transition: all 0.2s;
}
.sound-toggle.muted {
  opacity: 0.5;
}
</style>
