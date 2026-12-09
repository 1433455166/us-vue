<template>
  <div class="love-placeholder">
    <AppTopSpace />
    <BackButton />
    <div class="placeholder-content">
      <div class="heart">💗</div>
      <h1>{{ title }}</h1>
      <p>{{ subtitle }}</p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import AppTopSpace from '../../components/AppTopSpace.vue'
import BackButton from '../../components/BackButton.vue'

const route = useRoute()
const num = computed(() => route.path.split('/').pop())
const isLove = computed(() => route.path.startsWith('/love'))
const title = computed(() => (isLove.value ? `Love ${num.value}` : '待开发'))
const subtitle = computed(() => (isLove.value ? '等待开发' : num.value))
</script>

<style scoped>
.love-placeholder {
  min-height: var(--app-full-vh);
  background: linear-gradient(160deg, #0d47a1 0%, #7b2ff7 100%);
  color: #fff;
  display: flex;
  flex-direction: column;
}
.placeholder-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
}
.heart {
  font-size: 64px;
}
h1 {
  margin: 0;
  font-size: 32px;
}
p {
  margin: 0;
  opacity: 0.85;
  font-size: 18px;
}
</style>
