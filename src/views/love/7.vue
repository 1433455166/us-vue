<template>
  <div class="love-page">
    <!-- 漂浮爱心粒子背景 -->
    <div class="love-particles" aria-hidden="true">
      <span
        v-for="(p, i) in particles"
        :key="i"
        :style="{
          left: p.left,
          fontSize: p.size + 'px',
          animationDuration: p.duration,
          animationDelay: p.delay,
          opacity: p.opacity,
        }"
      >{{ p.emoji }}</span>
    </div>

    <!-- 点击反馈的临时飘浮爱心 -->
    <span
      v-for="b in bursts"
      :key="b.id"
      class="burst"
      :style="{
        left: b.left,
        top: b.top,
        fontSize: b.fontSize,
        '--dy': b.dy + 'px',
        '--sc': b.scale,
        '--rot': b.rotate + 'deg',
      }"
    >{{ b.emoji }}</span>

    <!-- 主卡片 -->
    <div class="love-card" @dblclick="burst('💘💞💕', 12)">
      <div class="heart-beat" @click="burst('❤️‍🔥', 10)">{{ bigHeart }}</div>

      <h1 class="love-title">
        <span>L</span><span>O</span><span>V</span><span>E</span>
      </h1>

      <div class="love-sub">✨ 你是我所有的浪漫与偏爱 ✨</div>

      <div class="typewriter-wrap">
        <div>
          <span class="typewriter">{{ typewriterText }}</span><span class="cursor"></span>
        </div>
      </div>

      <div class="love-buttons">
        <button class="love-btn" @click="hug"><i>🤗</i></button>
        <button class="love-btn" @click="kiss"><i>💋</i></button>
        <button class="love-btn" @click="more"><i>💖</i></button>
      </div>

      <div class="love-footer"><i>❤️</i> 心跳为你 · 永恒如一 <i>❤️</i></div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'

// 主题：心跳频率（打字机 + 漂浮爱心 + 互动按钮）

const bigHeart = ref('❤️')
const typewriterText = ref('')
const bursts = ref([])

const hearts = ['❤️', '💗', '💓', '💕', '💖', '💘', '💝', '🌸', '✨']

// 背景漂浮爱心粒子（一次性生成，静态随机样式）
const particles = Array.from({ length: 18 }, () => ({
  emoji: hearts[Math.floor(Math.random() * hearts.length)],
  size: Math.floor(Math.random() * 24 + 16),
  left: Math.random() * 100 + '%',
  duration: Math.random() * 12 + 8 + 's',
  delay: Math.random() * 10 + 's',
  opacity: Math.random() * 0.3 + 0.1,
}))

// 打字机文案库
const phrases = [
  '你是我心中的唯一 💗',
  '爱你，从日出到日落 🌅',
  '每一次心跳都是为你 💓',
  '你是我的今天和所有明天 ✨',
  '想和你一起看遍世界 🌍',
  'Love you more each day 💕',
  '你是我最温柔的奇迹 🌸',
  '遇见你，是我最美的意外 ❤️',
]

const typingSpeed = 100
const deletingSpeed = 60
const pauseBetweenPhrases = 1800

let phraseIndex = 0
let charIndex = 0
let isDeleting = false
let typeTimer = null
let flashTimer = null

function typeEffect() {
  const full = phrases[phraseIndex]
  if (!isDeleting) {
    typewriterText.value = full.slice(0, charIndex + 1)
    charIndex++
    if (charIndex === full.length) {
      isDeleting = true
      typeTimer = setTimeout(typeEffect, pauseBetweenPhrases)
      return
    }
    typeTimer = setTimeout(typeEffect, typingSpeed)
  } else {
    typewriterText.value = full.slice(0, charIndex - 1)
    charIndex--
    if (charIndex === 0) {
      isDeleting = false
      phraseIndex = (phraseIndex + 1) % phrases.length
      typeTimer = setTimeout(typeEffect, 400)
      return
    }
    typeTimer = setTimeout(typeEffect, deletingSpeed)
  }
}

// 临时飘浮爱心反馈
function burst(emoji, count) {
  if (count > 3) {
    const original = bigHeart.value
    bigHeart.value = emoji
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      bigHeart.value = original
    }, 700)
  }

  const items = Array.from({ length: count }, () => ({
    id: Math.random(),
    emoji,
    left: Math.random() * 80 + 10 + '%',
    top: Math.random() * 60 + 20 + '%',
    fontSize: Math.random() * 24 + 20 + 'px',
    dy: -(Math.random() * 150 + 80),
    scale: Math.random() * 0.8 + 0.7,
    rotate: Math.random() * 30 - 15,
  }))
  bursts.value.push(...items)
  setTimeout(() => {
    bursts.value = bursts.value.filter((b) => !items.includes(b))
  }, 1300)
}

function hug() {
  bigHeart.value = '🤗❤️'
  restoreHeart()
  burst('🤗', 6)
}

function kiss() {
  bigHeart.value = '💋❤️'
  restoreHeart()
  burst('💋', 6)
}

function more() {
  bigHeart.value = '💖💗💓'
  restoreHeart()
  burst('💖', 8)
}

function restoreHeart() {
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => {
    bigHeart.value = '❤️'
  }, 700)
}

onMounted(() => {
  setTimeout(typeEffect, 500)
})

onBeforeUnmount(() => {
  clearTimeout(typeTimer)
  clearTimeout(flashTimer)
})
</script>

<style scoped>
.love-page {
  position: relative;
  height: 100vh;
  overflow-y: auto;
  display: flex;
  padding: 1.5rem;
  background: linear-gradient(145deg, #fff0f5 0%, #ffe4ec 40%, #ffd9e6 100%);
}

/* 漂浮爱心粒子 */
.love-particles {
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.love-particles span {
  position: absolute;
  display: block;
  font-size: 1.8rem;
  opacity: 0.2;
  animation: floatHeart 14s infinite linear;
  user-select: none;
}

@keyframes floatHeart {
  0% {
    transform: translateY(110vh) rotate(0deg) scale(0.8);
    opacity: 0.15;
  }
  20% {
    opacity: 0.3;
  }
  80% {
    opacity: 0.3;
  }
  100% {
    transform: translateY(-20vh) rotate(360deg) scale(1.2);
    opacity: 0;
  }
}

/* 点击反馈飘浮爱心 */
.burst {
  position: fixed;
  z-index: 999;
  pointer-events: none;
  opacity: 0.9;
  filter: drop-shadow(0 0 8px rgba(255, 120, 150, 0.8));
  animation: burstFloat 1.2s ease-out forwards;
}

@keyframes burstFloat {
  from {
    transform: translateY(0) scale(1) rotate(0deg);
    opacity: 0.9;
  }
  to {
    transform: translateY(var(--dy)) scale(var(--sc)) rotate(var(--rot));
    opacity: 0;
  }
}

/* 主卡片 */
.love-card {
  position: relative;
  z-index: 10;
  margin: auto;
  background: rgba(255, 250, 252, 0.75);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-radius: 60px 60px 80px 80px;
  padding: 3rem 2.5rem 2.8rem;
  max-width: 650px;
  width: 100%;
  box-shadow: 0 25px 45px -10px rgba(230, 120, 150, 0.3),
    0 0 0 1px rgba(255, 220, 230, 0.7) inset;
  text-align: center;
  transition: all 0.3s ease;
  animation: cardGlow 4s infinite alternate;
}

@keyframes cardGlow {
  0% {
    box-shadow: 0 25px 45px -10px rgba(230, 120, 150, 0.3),
      0 0 0 1px rgba(255, 220, 230, 0.7) inset;
  }
  100% {
    box-shadow: 0 30px 55px -5px rgba(240, 120, 160, 0.5),
      0 0 0 1.5px rgba(255, 180, 200, 0.9) inset;
  }
}

.heart-beat {
  display: inline-block;
  font-size: 5.5rem;
  line-height: 1;
  filter: drop-shadow(0 10px 15px rgba(220, 60, 110, 0.3));
  animation: heartPulse 1.5s infinite ease-in-out;
  transform-origin: center;
  cursor: pointer;
  transition: transform 0.2s;
  margin-bottom: 1rem;
}

.heart-beat:hover {
  transform: scale(1.1);
}

@keyframes heartPulse {
  0% {
    transform: scale(1);
  }
  30% {
    transform: scale(1.18);
  }
  50% {
    transform: scale(0.95);
  }
  70% {
    transform: scale(1.12);
  }
  100% {
    transform: scale(1);
  }
}

.love-title {
  font-size: 3.5rem;
  font-weight: 600;
  letter-spacing: 2px;
  color: #b3406e;
  text-shadow: 2px 2px 8px rgba(255, 180, 200, 0.7);
  margin-bottom: 0.25rem;
  font-family: 'Georgia', 'Times New Roman', serif;
  word-break: break-word;
}

.love-title span {
  display: inline-block;
  animation: letterFloat 3s infinite alternate;
}

.love-title span:nth-child(2) {
  animation-delay: 0.2s;
}
.love-title span:nth-child(3) {
  animation-delay: 0.4s;
}
.love-title span:nth-child(4) {
  animation-delay: 0.6s;
}

@keyframes letterFloat {
  0% {
    transform: translateY(0);
  }
  100% {
    transform: translateY(-6px);
  }
}

.love-sub {
  font-size: 1.25rem;
  color: #a13e64;
  letter-spacing: 1px;
  margin: 1rem 0 1.8rem;
  font-weight: 400;
  line-height: 1.7;
  background: rgba(255, 240, 245, 0.6);
  padding: 0.9rem 1.2rem;
  border-radius: 50px;
  display: inline-block;
  backdrop-filter: blur(4px);
  box-shadow: 0 4px 12px rgba(230, 150, 170, 0.15);
  border: 1px solid rgba(255, 210, 220, 0.8);
  transition: all 0.2s;
}

.love-sub:hover {
  background: rgba(255, 230, 240, 0.9);
  box-shadow: 0 6px 16px rgba(230, 140, 170, 0.25);
}

.typewriter-wrap {
  background: rgba(255, 235, 240, 0.7);
  border-radius: 40px;
  padding: 1rem;
  margin: 1.2rem 0 1.8rem;
  border: 1px dashed #e8a0b8;
  box-shadow: 0 2px 10px rgba(220, 130, 160, 0.1);
  min-height: 6rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  transition: 0.2s;
}

.typewriter {
  font-size: 1rem;
  font-weight: 500;
  color: #b13e63;
  display: inline;
  font-family: 'Georgia', 'Times New Roman', serif;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.cursor {
  display: inline-block;
  width: 3px;
  margin-left: 4px;
  background-color: #d14b77;
  animation: blink 0.9s infinite;
  font-weight: 200;
  font-size: 1rem;
  vertical-align: middle;
  height: 1.4em;
  line-height: 1;
  transform: translateY(3px);
  border-radius: 2px;
}

@keyframes blink {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0;
  }
}

.love-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
  justify-content: center;
  margin-top: 2rem;
}

.love-btn {
  background: #ffdae6;
  border: 1px solid #ffb7c9;
  color: #a1365c;
  font-size: 1.1rem;
  font-weight: 500;
  padding: 0.8rem 2rem;
  border-radius: 40px;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  box-shadow: 0 6px 15px rgba(210, 110, 140, 0.2);
  transition: all 0.2s ease;
  letter-spacing: 0.5px;
  backdrop-filter: blur(2px);
}

.love-btn i {
  font-style: normal;
  font-size: 1.3rem;
}

.love-btn:hover {
  background: #ffcad9;
  box-shadow: 0 10px 20px rgba(210, 90, 130, 0.3);
  transform: translateY(-3px);
  color: #8f2b4b;
}

.love-btn:active {
  transform: translateY(1px);
  box-shadow: 0 4px 10px rgba(200, 80, 120, 0.3);
}

.love-footer {
  margin-top: 2.2rem;
  font-size: 0.9rem;
  color: #b27a90;
  letter-spacing: 1px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;
  opacity: 0.85;
}

.love-footer i {
  font-style: normal;
  animation: smallHeartBeat 1.8s infinite;
  display: inline-block;
}

@keyframes smallHeartBeat {
  0% {
    transform: scale(1);
  }
  40% {
    transform: scale(1.3);
  }
  70% {
    transform: scale(1);
  }
  100% {
    transform: scale(1);
  }
}

@media (max-width: 500px) {
  .love-card {
    padding: 2rem 1.5rem 2rem;
    border-radius: 40px 40px 60px 60px;
  }
  .heart-beat {
    font-size: 4rem;
  }
  .love-title {
    font-size: 2.5rem;
  }
  .typewriter,
  .cursor {
    font-size: 1rem;
  }
  .love-sub {
    font-size: 1rem;
  }
  .love-btn {
    padding: 0.6rem 1.2rem;
    font-size: 1rem;
  }
}
</style>
