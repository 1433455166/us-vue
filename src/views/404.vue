<template>
  <div class="not-found">
    <AppTopSpace />
    <div class="content">
      <div class="code">404</div>
      <p class="tip">页面走丢了</p>
      <button class="btn" @click="goHome">返回首页</button>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'
import AppTopSpace from '../components/AppTopSpace.vue'

const router = useRouter()
const goHome = () => router.push('/index')
</script>

<style scoped>
.not-found {
  min-height: var(--app-full-vh);
  background: #f7f9fc;
  display: flex;
  flex-direction: column;
}
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
}
.code {
  font-size: 72px;
  font-weight: bold;
  color: #0d47a1;
}
.tip {
  color: #666;
  font-size: 18px;
}
.btn {
  padding: 10px 24px;
  border: none;
  border-radius: 20px;
  background: #0d47a1;
  color: #fff;
  cursor: pointer;
}
</style>
