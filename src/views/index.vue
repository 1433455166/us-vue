<template>
  <div class="app">
    <header ref="headerRef" class='header'>
        <AppTopSpace />
        <div class="header-icons">
            <button class="icon-entry" title="网站声明" aria-label="网站声明" @click="goDeclaration">📜</button>
            <button class="icon-entry" title="登录" aria-label="登录" @click="goLogin">🔑</button>
        </div>
        <div class="width-300">
            <h2>陈大爷</h2>
            <div class="clock">{{ currentTime }}</div>
        </div>
    </header>

    <main class="main-content">
      <DeviceCard
        v-for="(item, index) in visibleCards"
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
                v-for="page in visibleMorePages"
                :key="page.path"
                class="more-item"
                @click="goTo(page.path)"
            >{{ page.title }}</div>
        </div>
    </BaseModal>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { ROUTER_TYPE } from '../common/enum'
import { isAdmin } from '../common/auth'
import { isChristmasActivityActive } from '../common/const'
import message from '../utils/message'
import { getPopDailyV2 } from '../utils/api'
import DeviceCard from '../components/DeviceCard.vue'
import DailyPop from '../components/DailyPop.vue'
import BaseModal from '../components/Modal/BaseModal.vue';
import AppTopSpace from '../components/AppTopSpace.vue';

// 圣诞活动期内展示「圣诞快乐」卡片；活动期外该入口移到「更多页面」
const christmasActive = isChristmasActivityActive()

// 卡片数据（show 为 false 时不展示）
const cards = ref([
  { title: '小说阅读', content: '热门小说，点击畅快阅读', router: ROUTER_TYPE.bookList },
  { title: '听歌曲', content: '精选好歌，点击随时聆听', router: ROUTER_TYPE.musicList },
  { title: '视频播放器', content: '视频播放器，流畅播放', router: ROUTER_TYPE.video },
  { title: '玩游戏', content: '休闲益智游戏，趣味挑战', router: ROUTER_TYPE.gameList },
  { title: '地图', content: '查看地图，定位导航测试', router: ROUTER_TYPE.map },
  { title: '圣诞快乐', content: '圣诞节快乐，快看圣诞树', router: ROUTER_TYPE.christmas, show: christmasActive },
  { title: '更多页面', content: '隐藏页面入口（仅管理员）', more: true },
  { title: '卡片7', content: '卡片7 开发中' },
])

// 更多页面内的页面入口（show 为 false 时不展示）
const morePages = [
  { title: '💗 Love', path: '/love' },
  { title: '💬 Chat', path: '/chat' },
  { title: '🎄 Christmas', path: '/christmas', show: !christmasActive },
  { title: '🎨 Canvas', path: '/canvas' }
]

// 按 show 参数过滤展示项，未设置 show 时默认展示
const visibleCards = computed(() => cards.value.filter(item => item.show !== false))
const visibleMorePages = computed(() => morePages.filter(item => item.show !== false))

const showModal = ref(false);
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
    if (isAdmin()) {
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

const goLogin = () => {
  router.push(`/${ROUTER_TYPE.login}`)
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
  background: #0d47a1;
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

.header h2,
.clock {
  color: #ffd700;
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
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  align-items: stretch;
  gap: 1rem;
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

.main-content :deep(.card) {
  width: 100%;
  max-width: none;
  margin: 0;
}

.main-content :deep(.card .card-title) {
  color: #fff;
}

.main-content :deep(.card .card-content) {
  color: #000;
}

.main-content :deep(.card:nth-child(7n+1)) { background: linear-gradient(135deg, #ff6b6b 0%, #ee0979 100%); }
.main-content :deep(.card:nth-child(7n+2)) { background: linear-gradient(135deg, #ff9a3d 0%, #ff6b35 100%); }
.main-content :deep(.card:nth-child(7n+3)) { background: linear-gradient(135deg, #ffd93d 0%, #f7971e 100%); }
.main-content :deep(.card:nth-child(7n+4)) { background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%); }
.main-content :deep(.card:nth-child(7n+5)) { background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); }
.main-content :deep(.card:nth-child(7n+6)) { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); }
.main-content :deep(.card:nth-child(7n+7)) { background: linear-gradient(135deg, #c471f5 0%, #fa71cd 100%); }
</style>