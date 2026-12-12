<script setup>
import Icon from './Icon.vue'
import FileButton from './FileButton.vue'

const props = defineProps({
  settings: { type: Object, required: true },
  mode: { type: String, required: true },
  sound: { type: Object, required: true },
})
const emit = defineEmits(['update:settings', 'update:mode'])

const set = (key, value) => emit('update:settings', { ...props.settings, [key]: value })
</script>

<template>
  <section class="panel-section">
    <h3>圣诞音乐</h3>
    <div class="track">
      <button
        type="button"
        class="track-play"
        data-sound-toggle
        :aria-label="sound.state.playing ? '暂停音乐' : '播放音乐'"
        @click="sound.toggle"
      >
        <Icon :name="sound.state.playing ? 'pause' : 'play'" :size="17" />
      </button>
      <div class="track-meta">
        <span>当前曲目</span>
        <strong :title="sound.state.title">{{ sound.state.title }}</strong>
      </div>
    </div>
    <p v-if="sound.state.failed" class="notice" role="status">曲目无法播放，请试试其他音频文件。</p>
    <FileButton accept="audio/*" @files="files => sound.upload(files[0])">
      <Icon name="upload" :size="15" /> 上传本地音乐
    </FileButton>
  </section>
  <section class="panel-section">
    <h3>展示模式</h3>
    <div class="segmented" aria-label="展示模式">
      <button @click="emit('update:mode', 'tree')" :aria-pressed="mode === 'tree'">
        <Icon name="tree-pine" :size="15" /> 圣诞树
      </button>
      <button @click="emit('update:mode', 'float')" :aria-pressed="mode === 'float'">
        <Icon name="sparkles" :size="15" /> 星光漂浮
      </button>
    </div>
  </section>
  <section class="panel-section">
    <h3>星光粒子</h3>
    <div class="range-control">
      <span><label for="range-particles">粒子数量</label><output>{{ settings.particles.toLocaleString('zh-CN') }}</output></span>
      <input
        id="range-particles"
        type="range"
        min="1000"
        max="10000"
        step="500"
        :value="settings.particles"
        @input="set('particles', Number($event.target.value))"
      />
    </div>
    <div class="colors">
      <label class="color-control">
        <span>主色</span>
        <input type="color" aria-label="主色" :value="settings.primary" @input="set('primary', $event.target.value)" />
      </label>
      <label class="color-control">
        <span>点缀色</span>
        <input type="color" aria-label="点缀色" :value="settings.accent" @input="set('accent', $event.target.value)" />
      </label>
    </div>
  </section>
  <section class="panel-section">
    <h3>礼物盒与彩球</h3>
    <div class="range-control">
      <span><label for="range-boxes">礼物盒数量</label><output>{{ settings.boxes }}</output></span>
      <input
        id="range-boxes"
        type="range"
        min="0"
        max="600"
        step="1"
        :value="settings.boxes"
        @input="set('boxes', Number($event.target.value))"
      />
    </div>
    <div class="range-control">
      <span><label for="range-bells">彩球数量</label><output>{{ settings.bells }}</output></span>
      <input
        id="range-bells"
        type="range"
        min="0"
        max="600"
        step="1"
        :value="settings.bells"
        @input="set('bells', Number($event.target.value))"
      />
    </div>
    <div class="colors">
      <label class="color-control">
        <span>礼盒主色</span>
        <input type="color" aria-label="礼盒主色" :value="settings.box1" @input="set('box1', $event.target.value)" />
      </label>
      <label class="color-control">
        <span>礼盒点缀</span>
        <input type="color" aria-label="礼盒点缀" :value="settings.box2" @input="set('box2', $event.target.value)" />
      </label>
      <label class="color-control">
        <span>彩球主色</span>
        <input type="color" aria-label="彩球主色" :value="settings.bellColor" @input="set('bellColor', $event.target.value)" />
      </label>
    </div>
  </section>
</template>