<template>
  <div class="music-list-page">
    <AppTopSpace />
    <PasswordGuard v-if="!isAuthenticated" @success="handleAuthSuccess" />
    <template v-else>
      <BackButton />
      <MusicList 
        :music-list="musicList" 
        @play-song="handlePlaySong"
      />
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import BackButton from '../../components/BackButton.vue'
import AppTopSpace from '../../components/AppTopSpace.vue'
import MusicList from './components/MusicList.vue'
import PasswordGuard from '../../components/PasswordGuard.vue'
import Cookies from 'js-cookie'
import { getPasswordLevel, PASSWORD_LEVEL } from '../../common/const'
import musicListData from '../../data/musicList.json'
import audio, { playerState, playSong } from '../../utils/audioPlayer'

// 认证状态
const isAuthenticated = ref(false)

// 处理认证成功
const handleAuthSuccess = () => {
  isAuthenticated.value = true
}

// 音乐列表数据 - 从 JSON 文件导入
const musicList = ref(musicListData)

const router = useRouter()

// 处理播放歌曲 - 先通过全局播放器切歌/续播，再跳转到音乐播放页面
const handlePlaySong = (song) => {
  console.log('播放歌曲:', song.title)
  playSong(song)
  router.push({ path: '/music', query: { songId: song.id, playing: 'true' } })
}

// 音频播放结束：在列表页就地切到下一首，避免播放完直接暂停
function handleEnded() {
  const list = musicList.value
  if (!list.length) return
  let idx = list.findIndex((s) => s.id === playerState.songId)
  if (idx === -1) idx = 0
  idx = (idx + 1) % list.length
  playSong(list[idx])
}

// 页面加载时检查cookie
onMounted(() => {
  const storedPassword = Cookies.get('accessPassword')
  if (getPasswordLevel(storedPassword) > PASSWORD_LEVEL.GUEST) {
    isAuthenticated.value = true
  }
  audio.addEventListener('ended', handleEnded)
})

onBeforeUnmount(() => {
  audio.removeEventListener('ended', handleEnded)
})
</script>

<style scoped>
.music-list-page {
  min-height: var(--app-full-vh);
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  padding: 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .music-list-page {
    padding: 0;
  }
}
</style>