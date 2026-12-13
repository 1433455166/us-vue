<template>
  <div class="login-page">
    <BackButton />
    <div class="login-content">
      <!-- <AppTopSpace /> -->
      <h1 class="login-title">登录</h1>

      <template v-if="loginUser">
        <div class="logged-in">
          <p class="welcome">欢迎，{{ loginUser.nickname || loginUser.email }}</p>
          <p class="email">{{ loginUser.email }}</p>
          <button class="primary-btn" @click="logout">退出登录</button>
        </div>
      </template>

      <template v-else>
        <div class="tabs">
          <button
            v-for="tab in tabs"
            :key="tab.key"
            type="button"
            class="tab"
            :class="{ active: activeTab === tab.key }"
            @click="switchTab(tab.key)"
          >{{ tab.label }}</button>
        </div>

        <form class="form" @submit.prevent="submit">
          <div class="field">
            <label class="label">邮箱</label>
            <input
              v-model.trim="form.email"
              class="input"
              type="email"
              placeholder="请输入邮箱"
              autocomplete="email"
            />
          </div>

          <div v-if="activeTab === 'code'" class="field">
            <label class="label">验证码</label>
            <div class="code-row">
              <CodeInput v-if="codeSent" v-model="form.code" class="code-cells" @complete="submit" />
              <button
                type="button"
                class="code-btn"
                :disabled="countdown > 0"
                @click="sendCode"
              >{{ countdown > 0 ? countdown + 's' : (codeSent ? '重新发送' : '发送验证码') }}</button>
            </div>
          </div>

          <div v-if="activeTab !== 'code'" class="field">
            <label class="label">密码</label>
            <input
              v-model="form.password"
              class="input"
              type="password"
              placeholder="请输入密码"
              autocomplete="current-password"
            />
          </div>

          <button type="submit" class="primary-btn" :disabled="loading">
            {{ loading ? '请稍候…' : '登录' }}
          </button>
        </form>

        <p class="register-hint">
          还没有账号？
          <a class="link" @click="goRegister">去注册</a>
        </p>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Cookies from 'js-cookie'
import message from '../../utils/message'
import AppTopSpace from '../../components/AppTopSpace.vue'
import BackButton from '../../components/BackButton.vue'
import CodeInput from '../../components/CodeInput.vue'
import { sendLoginCode, verifyLoginCode, passwordLogin } from '../../utils/api'

const router = useRouter()
const route = useRoute()

const LOGIN_USER_KEY = 'loginUser'

const tabs = [
  { key: 'password', label: '密码登录' },
  { key: 'code', label: '验证码登录' },
]

const activeTab = ref('password')
const form = reactive({ email: '', password: '', code: '' })
const loading = ref(false)
const countdown = ref(0)
const codeSent = ref(false)
let countdownTimer = null

const loginUser = ref(readLoginUser())

const EMAIL_REGEX = /^[^@\s]+@[^@\s]+\.[^@\s]+$/

function readLoginUser() {
  try {
    return JSON.parse(Cookies.get(LOGIN_USER_KEY) || 'null')
  } catch (e) {
    return null
  }
}

function switchTab(key) {
  activeTab.value = key
  form.code = ''
  codeSent.value = false
}

function validateEmail() {
  if (!EMAIL_REGEX.test(form.email)) {
    message.error('邮箱格式不正确')
    return false
  }
  return true
}

function startCountdown() {
  countdown.value = 60
  countdownTimer = setInterval(() => {
    countdown.value -= 1
    if (countdown.value <= 0) {
      clearInterval(countdownTimer)
      countdownTimer = null
    }
  }, 1000)
}

async function sendCode() {
  if (!validateEmail()) return
  try {
    await sendLoginCode({ email: form.email, scene: 'login' })
    message.success('验证码已发送，请查收邮件')
    codeSent.value = true
    startCountdown()
  } catch (e) {
    // 未注册（404）时引导去注册，其余错误已由 request 层 toast 提示
    if (e && e.code === 404) {
      goRegister()
    }
  }
}

function handleLoginSuccess(res) {
  const user = res && res.data
  Cookies.set(LOGIN_USER_KEY, JSON.stringify(user), { expires: 7 })
  loginUser.value = user
  message.success((res && res.message) || '登录成功')
  const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/index'
  setTimeout(() => router.push(redirect), 800)
}

async function submit() {
  if (loading.value) return
  if (!validateEmail()) return
  loading.value = true
  try {
    let res
    if (activeTab.value === 'password') {
      if (!form.password) {
        message.error('请输入密码')
        return
      }
      res = await passwordLogin({ email: form.email, password: form.password })
    } else {
      if (!form.code) {
        message.error('请输入验证码')
        return
      }
      res = await verifyLoginCode({ email: form.email, code: form.code })
    }
    handleLoginSuccess(res)
  } catch (e) {
    // 未注册（404）时引导去注册，其余错误已由 request 层 toast 提示
    if (e && e.code === 404) {
      goRegister()
    }
  } finally {
    loading.value = false
  }
}

function goRegister() {
  router.push({ path: '/register', query: { email: form.email } })
}

function logout() {
  Cookies.remove(LOGIN_USER_KEY)
  loginUser.value = null
  message.success('已退出登录')
}

onUnmounted(() => {
  if (countdownTimer) clearInterval(countdownTimer)
})
</script>

<style scoped>
.login-page {
  position: relative;
  min-height: var(--app-full-vh);
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 24px;
  box-sizing: border-box;
  overflow-y: auto;
}

.login-content {
  width: 100%;
  max-width: 420px;
  padding: 24px;
  box-sizing: border-box;
}

.login-title {
  text-align: center;
  font-size: 24px;
  color: #fff;
  margin: 16px 0 20px;
}

.tabs {
  display: flex;
  gap: 8px;
  margin-bottom: 20px;
}

.tab {
  flex: 1;
  padding: 10px 0;
  border: 1px solid rgba(255, 255, 255, 0.5);
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  color: rgba(255, 255, 255, 0.9);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.2s;
}

.tab.active {
  background: #fff;
  color: #667eea;
  border-color: transparent;
}

.form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.label {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.9);
}

.input {
  width: 100%;
  box-sizing: border-box;
  padding: 12px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 8px;
  font-size: 16px;
  color: #fff;
  background: #000;
  outline: none;
  transition: border-color 0.2s;
}

.input::placeholder {
  color: rgba(255, 255, 255, 0.5);
}

.input:focus {
  border-color: #fff;
}

.input:-webkit-autofill,
.input:-webkit-autofill:hover,
.input:-webkit-autofill:focus {
  -webkit-box-shadow: 0 0 0 1000px #000 inset;
  -webkit-text-fill-color: #fff;
  caret-color: #fff;
  transition: background-color 9999s ease-out;
}

.code-row {
  display: flex;
  gap: 8px;
  align-items: stretch;
  justify-content: center;
}

.code-row .code-cells {
  flex: 1;
}

.code-btn {
  height: 48px;
  width: 110px;
  padding: 0 8px;
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 8px;
  background: #667eea;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
}

.code-btn:disabled {
  background: #b9c0e8;
  cursor: not-allowed;
}

.primary-btn {
  width: 100%;
  padding: 12px;
  border: none;
  border-radius: 8px;
  background: #fff;
  color: #667eea;
  font-size: 16px;
  font-weight: bold;
  cursor: pointer;
  transition: opacity 0.2s;
}

.primary-btn:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.logged-in {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
}

.welcome {
  font-size: 18px;
  color: #fff;
}

.email {
  font-size: 14px;
  color: rgba(255, 255, 255, 0.75);
}

.register-hint {
  margin-top: 16px;
  text-align: center;
  font-size: 14px;
  color: rgba(255, 255, 255, 0.85);
}

.link {
  color: #fff;
  cursor: pointer;
  text-decoration: underline;
}

.link:hover {
  text-decoration: underline;
}
</style>
