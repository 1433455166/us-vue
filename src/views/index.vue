<template>
  <div class="app">
    <header ref="headerRef" class='header'>
        <AppTopSpace />
        <div class="header-icons">
            <button class="icon-entry" title="网站声明" aria-label="网站声明" @click="goDeclaration">📜</button>
            <button class="icon-entry" title="访问密码" aria-label="访问密码" @click="showPasswordGuardFlag = true">🔑</button>
        </div>
        <div class="width-300">
            <h2>陈大爷</h2>
            <div class="clock">{{ currentTime }}</div>
        </div>
    </header>

    <main class="main-content">
      <DeviceCard
        v-for="(item, index) in cards"
        :key="index"
        :title="item.title"
        :content="item.content"
        @click="handleCardClick(item)"
      />
    </main>
    <BaseModal
        v-model="showModal"
        ref="baseModalRef"
        title="基础提示"
        :animation="true"
        animation-type="zoom"
        @confirm="handleConfirm"
    >
        <DailyPop v-if="showModal" :daily-data="dailyPopData" />
    </BaseModal>
    <PasswordModal v-model="showPasswordGuardFlag" />
    <BaseModal
        v-model="showMoreModal"
        title="更多页面"
        :animation="true"
        animation-type="zoom"
        width="280px"
        :show-footer="false"
    >
        <div class="more-list">
            <div
                v-for="page in morePages"
                :key="page.path"
                class="more-item"
                @click="goTo(page.path)"
            >{{ page.title }}</div>
        </div>
    </BaseModal>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ROUTER_TYPE } from '../common/enum'
import { getPasswordLevel, PASSWORD_LEVEL } from '../common/const'
import Cookies from 'js-cookie'
import message from '../utils/message'
import { getPopDailyV2 } from '../utils/api'
import DeviceCard from '../components/DeviceCard.vue'
import DailyPop from '../components/DailyPop.vue'
import PasswordModal from '../components/PasswordModal.vue'
import BaseModal from '../components/Modal/BaseModal.vue';
import AppTopSpace from '../components/AppTopSpace.vue';

// 卡片数据
const cards = ref([
  { title: '小说列表', content: '点击跳转小说列表页面', router: ROUTER_TYPE.bookList },
  { title: '音乐列表', content: '点击跳转音乐列表页面', router: ROUTER_TYPE.musicList },
  { title: '游戏列表', content: '点击进入游戏列表页面', router: ROUTER_TYPE.gameList },
  { title: '更多页面', content: '隐藏页面入口（仅管理员）', more: true },
  { title: '弹窗测试', content: '点击弹出一个测试弹窗, 已弃用' },
  { title: '卡片3', content: '卡片3 内容' },
])

// 更多页面内的页面入口
const morePages = [
  { title: '💗 Love', path: '/love' },
  { title: '💬 Chat', path: '/chat' },
  { title: '🤖 AI 聊天', path: '/aiChat' },
  { title: '🎬 视频播放', path: '/video' }
]

const showModal = ref(false);
const showPasswordGuardFlag = ref(false);
const showMoreModal = ref(false);
const baseModalRef = ref(null);
const router = useRouter();
const dailyPopData = ref({
  title: '提高情商的八个口诀',
  data: [
    '1.经常夸人',
    '2.不要轻易说出自己的秘密',
    '3.不要在背后议论任何人',
    '4.当你愤怒时忍住最伤人的那句话',
    '5.别人自嘲可以，但你千万别去附和',
    '6.别人骂你要听别人，夸你别信',
    '7.和别人聊天时不要打断别人，学会倾听',
    '8.如果遇到了傻子，不要和他争论，同意他的所有观点'
  ],
  style: {
    fontSize: 24,
    lineHeight: 1.6
  }
});

// 时钟相关
const currentTime = ref('')
let timer = null

const updateTime = () => {
  const now = new Date()
  const date = now.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short'
  })
  const time = now.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
  currentTime.value = `${date} ${time}`
}

const checkAndShowDailyPop = async () => {
  try {
    const res = await getPopDailyV2();
    console.log("pop.daily.v2 response for check", res);
    
    if (res?.success && res?.data) {
      const hasShownToday = res.data.hasShownToday;
      // 只有当今日未显示过时才打开弹窗
      if (!hasShownToday) {
        dailyPopData.value = res.data.dailyData; // 保存弹窗数据
        showModal.value = true;
      }
    }
  } catch (err) {
    console.error('检查弹窗显示状态失败:', err);
    // 如果检查失败，也不显示弹窗
  }
}

// 新增：获取 header 高度
const headerRef = ref(null)
const headerHeight = ref(0)

onMounted(() => {
  updateTime()
  timer = setInterval(updateTime, 1000)
  
  // 检查并决定是否显示弹窗
  checkAndShowDailyPop()
  
  // 获取 header 实际高度并设置 CSS 变量
  if (headerRef.value) {
    // 使用 clientHeight 包含 padding 但不包含 border
    // 或使用 offsetHeight 包含 padding 和 border
    const computedStyle = window.getComputedStyle(headerRef.value)
    const topSpace = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-top-space')) || 0
    const height = headerRef.value.clientHeight - topSpace +
                   parseFloat(computedStyle.paddingTop) + 
                   parseFloat(computedStyle.paddingBottom)
    
    // console.log('Header clientHeight:', headerRef.value.clientHeight)
    // console.log('Header paddingTop:', parseFloat(computedStyle.paddingTop))
    // console.log('Header paddingBottom:', parseFloat(computedStyle.paddingBottom))
    // console.log('Header calculated height:', height)
    
    headerHeight.value = height
    document.documentElement.style.setProperty('--header-height', `${headerHeight.value}px`)
  }
})

const handleCardClick = (data) => {
  // 更多页面：仅管理员（等级2）可打开
  if (data?.more) {
    const level = getPasswordLevel(Cookies.get('accessPassword'))
    if (level >= PASSWORD_LEVEL.ADMIN) {
      showMoreModal.value = true
    } else {
      message.error('更多页面需要管理员身份访问')
    }
    return
  }
  if (data?.router) {
    router.push(`/${data?.router}`)
  }
}

const goTo = (path) => {
  showMoreModal.value = false
  router.push(path)
}

const goDeclaration = () => {
  router.push(`/${ROUTER_TYPE.declaration}`)
}

const handleConfirm = () => {
    showModal.value = false;
    console.log('确认操作');
}
</script>

<style scoped>
.app {
  min-height: var(--app-full-vh);
  background-color: #f7f9fc;
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  color: #333;
  margin: 0;
  padding: 0;
}

.header {
  text-align: center;
  padding: 1rem 1rem;
  background: linear-gradient(135deg, #6a11cb 0%, #2575fc 100%);
  color: white;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  /* 确保没有 transform 干扰 */
  transform: none;
  position: relative;
}

.header-icons {
  position: absolute;
  right: 1rem;
  top: calc(var(--app-top-space) + 1rem);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.icon-entry {
  width: 40lpx;
  height: 40lpx;
  padding: 0;
  border: none;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.2);
  font-size: 18lpx;
  cursor: pointer;
  transition: background 0.2s;
}

.icon-entry:hover {
  background: rgba(255, 255, 255, 0.35);
}

.more-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.more-item {
  padding: 12px;
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  text-align: center;
  font-size: 16px;
  color: #333;
  cursor: pointer;
  transition: border-color 0.2s, background-color 0.2s, color 0.2s;
}

.more-item:hover {
  border-color: #6a11cb;
  background: #f5f0ff;
  color: #6a11cb;
}

.header h1 {
  margin: 0;
  font-size: 2rem;
}

.clock {
  margin-top: 0.5rem;
  font-size: 1rem;
  font-weight: bold;
  font-family: 'Courier New', monospace;
}

.device-info {
  font-size: 1rem;
  opacity: 0.9;
  margin-top: 0.5rem;
}

.main-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1.5rem;
  padding: 1rem;
  margin: 0 auto;
  max-height: calc(var(--app-vh) - var(--header-height));
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  scrollbar-color: #6a11cb #f0f0f0;
  max-width: 800px;
}

/* 桌面端布局 */
@media (min-width: 1024px) {
  .main-content {
    flex-wrap: wrap;
    max-width: 1111px;
  }
}
</style>