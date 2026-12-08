// 视频播放页通用工具：本地视频类型探测、格式化等

// 文件大小格式化
export function formatSize(bytes) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  return (bytes / 1024 / 1024 / 1024).toFixed(1) + ' GB'
}

// 秒 -> 时长文本（本地文件列表展示用）
export function formatDuration(seconds) {
  if (!seconds || !isFinite(seconds)) return ''
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

// 秒 -> 播放器时间文本
export function formatTime(sec) {
  const t = Math.max(0, Math.floor(sec || 0))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  const pad = (n) => String(n).padStart(2, '0')
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

// 按扩展名推断视频 MIME：部分 iOS 浏览器（如夸克）拿到的 File.type 为空，导致 blob 视频无法识别播放
const VIDEO_MIME_MAP = {
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
  mkv: 'video/x-matroska',
  webm: 'video/webm',
  avi: 'video/x-msvideo',
  flv: 'video/x-flv',
  wmv: 'video/x-ms-wmv',
  ts: 'video/mp2t',
  mts: 'video/mp2t',
  m2ts: 'video/mp2t',
  '3gp': 'video/3gpp',
  '3g2': 'video/3gpp2',
  mpg: 'video/mpeg',
  mpeg: 'video/mpeg'
}
export function guessVideoMime(name) {
  const ext = String(name || '').split('.').pop().toLowerCase()
  return VIDEO_MIME_MAP[ext] || ''
}

// 探测本地视频时长与缩略图（结果写回传入的 video 对象；onDone 在探测结束/失败/超时后回调一次）
export function probeVideo(url, video, onDone) {
  const probe = document.createElement('video')
  probe.preload = 'metadata'
  probe.muted = true
  probe.playsInline = true

  let timer = null
  let done = false
  const release = () => {
    if (done) return
    done = true
    clearTimeout(timer)
    try {
      // 停掉并重置媒体元素，释放解码器与 blob 引用，避免手机内存被多个探测实例占满
      probe.pause()
      probe.removeAttribute('src')
      probe.load()
    } catch (e) {
      // ignore
    }
    if (typeof onDone === 'function') onDone()
  }
  // 兜底：元数据/seek 一直不触发时，超时强制释放，防止探测实例残留
  timer = setTimeout(release, 8000)

  probe.addEventListener('loadedmetadata', () => {
    if (probe.duration && isFinite(probe.duration)) video.duration = probe.duration
    probe.currentTime = Math.min(0.1, probe.duration || 0.1)
  })
  probe.addEventListener('seeked', () => {
    try {
      const vw = probe.videoWidth
      const vh = probe.videoHeight
      // 按视频原始宽高比生成缩略图，避免竖屏/横屏视频被强行拉伸成固定的 120×68
      let w = 120
      let h = 68
      if (vw && vh) {
        const scale = Math.min(120 / vw, 68 / vh)
        w = Math.max(1, Math.round(vw * scale))
        h = Math.max(1, Math.round(vh * scale))
      }
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      ctx.drawImage(probe, 0, 0, w, h)
      video.thumb = canvas.toDataURL('image/jpeg', 0.6)
    } catch (e) {
      video.thumb = ''
    }
    release()
  })
  probe.addEventListener('error', release)
  probe.src = url
}

// 检测本地视频是否为 HEVC/H.265 编码：读取文件头尾各 512KB，搜索 hev1/hvc1 标记。
// 夸克等 iOS 浏览器自带播放器对 HEVC 解码支持差，会出现「换解码器」后仍失败，而 Safari 用系统硬解可正常播放。
export function detectVideoCodec(blob) {
  return new Promise((resolve) => {
    const result = { hevc: false, h264: false }
    if (!blob || !blob.size) return resolve(result)
    const size = blob.size
    const PART = 512 * 1024
    const parts = [blob.slice(0, Math.min(PART, size))]
    if (size > PART * 2) parts.push(blob.slice(size - PART, size))
    else if (size > PART) parts.push(blob.slice(PART, size))

    const reader = new FileReader()
    reader.onload = () => {
      try {
        const bytes = new Uint8Array(reader.result)
        let s = ''
        const CHUNK = 8192
        for (let i = 0; i < bytes.length; i += CHUNK) {
          s += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK))
        }
        result.hevc = /hev1|hvc1/.test(s)
        result.h264 = /avc1|avc3/.test(s)
      } catch (e) {
        // ignore
      }
      resolve(result)
    }
    reader.onerror = () => resolve(result)
    reader.readAsArrayBuffer(new Blob(parts))
  })
}
