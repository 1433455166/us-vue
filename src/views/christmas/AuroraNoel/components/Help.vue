<script setup>
import Icon from './Icon.vue'
</script>

<template>
  <div class="help-list">
    <p>
      <Icon name="mouse" :size="19" />
      <span><strong>旋转和缩放</strong>拖动画面旋转，滚轮或双指缩放。</span>
    </p>
    <p>
      <Icon name="sparkles" :size="19" />
      <span><strong>星光绽放</strong>按住画面让星光散开，松手后回到树上。</span>
    </p>
    <p>
      <Icon name="images" :size="19" />
      <span><strong>查看照片</strong>用鼠标悬停或在触屏上轻点相框可翻转拉近。</span>
    </p>
  </div>
</template>