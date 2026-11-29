<template>
  <router-view v-slot="{ Component }">
    <keep-alive include="music">
      <component :is="Component" />
    </keep-alive>
  </router-view>
  <FloatingMusicWidget />
</template>

<script setup>
import { watch } from 'vue'
import { useRoute } from 'vue-router'
import FloatingMusicWidget from './views/music/components/FloatingMusicWidget.vue'
import { DEFAULT_TOP_SPACE, isTopSpaceOff } from './common/const'

const route = useRoute()

// 读取当前生效的 topSpace 参数：
// 1. 优先 hash 内的 query（可随路由跳转变化）
// 2. 兜底 hash 前的 query（整页加载时注入，SPA 内固定）
function readTopSpaceValue() {
  if (route.query.topSpace !== undefined) return route.query.topSpace
  return new URLSearchParams(location.search).get('topSpace')
}

// 解析顶部预留空间：默认 44px；topSpace=0/false/no/off 关闭
function resolveTopSpace(value) {
  if (value == null || value === '') return DEFAULT_TOP_SPACE
  return isTopSpaceOff(value) ? 0 : DEFAULT_TOP_SPACE
}

// 将顶部预留空间同步到全局 CSS 变量，供所有页面使用
function applyTopSpace() {
  document.documentElement.style.setProperty(
    '--app-top-space',
    `${resolveTopSpace(readTopSpaceValue())}px`
  )
}

applyTopSpace()
watch(() => route.query.topSpace, applyTopSpace)
</script>