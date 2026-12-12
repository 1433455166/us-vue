import { reactive, ref } from 'vue'

const defaultTrack = '/mp3/christmas-by-ikson.mp3'

export { defaultTrack }

export function useSound(level) {
  const element = ref(null)
  const state = reactive({
    playing: false,
    blocked: false,
    title: 'Christmas by Ikson',
    failed: false,
  })
  let graph = null
  let requested = true
  let revision = 0
  let localUrl = null

  function connect() {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return
    if (!graph) {
      const context = new AudioContext()
      const source = context.createMediaElementSource(element.value)
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      analyser.smoothingTimeConstant = .79
      source.connect(analyser)
      analyser.connect(context.destination)
      graph = { context, analyser, values: new Uint8Array(analyser.frequencyBinCount) }
    }
    const context = graph.context
    if (context.state === 'suspended') context.resume().catch(() => {})
  }
  async function play(interaction = false) {
    const audio = element.value
    if (!audio) return
    const id = ++revision
    requested = true
    if (interaction) { try { connect() } catch {} }
    try {
      await audio.play()
      if (id !== revision) return
      state.blocked = false
      state.failed = false
    } catch (error) {
      if (id !== revision) return
      state.blocked = error.name === 'NotAllowedError'
      state.failed = error.name === 'NotSupportedError'
    }
  }
  function pause() {
    revision++
    requested = false
    element.value?.pause()
    state.blocked = false
  }
  function unlock() {
    if (!requested || !element.value) return
    if (element.value.paused) play(true)
    else { try { connect() } catch {} }
  }
  function upload(file) {
    if (!file) return
    if (localUrl) URL.revokeObjectURL(localUrl)
    localUrl = URL.createObjectURL(file)
    element.value.src = localUrl
    state.title = file.name
    state.failed = false
    play(true)
  }

  function start(autoPlay = true) {
    const audio = element.value
    requested = autoPlay
    const onPlay = () => { state.playing = true }
    const onStop = () => { state.playing = false }
    const onError = () => {
      state.playing = false
      state.failed = true
    }
    audio.addEventListener('playing', onPlay)
    audio.addEventListener('pause', onStop)
    audio.addEventListener('error', onError)
    audio.volume = .58
    if (autoPlay) play()
    let frame
    function analyse() {
      const chain = graph
      if (chain && !audio.paused) {
        chain.analyser.getByteFrequencyData(chain.values)
        let sum = 0
        for (let i = 1; i < chain.values.length; i++) sum += chain.values[i]
        level.current = Math.min(1, sum / ((chain.values.length - 1) * 72))
      } else level.current = 0
      frame = requestAnimationFrame(analyse)
    }
    frame = requestAnimationFrame(analyse)
    return () => {
      revision++
      audio.pause()
      audio.removeEventListener('playing', onPlay)
      audio.removeEventListener('pause', onStop)
      audio.removeEventListener('error', onError)
      cancelAnimationFrame(frame)
      graph?.context.close().catch(() => {})
      if (localUrl) URL.revokeObjectURL(localUrl)
    }
  }

  function toggle() {
    state.playing ? pause() : play(true)
  }

  return { element, state, upload, unlock, start, toggle }
}