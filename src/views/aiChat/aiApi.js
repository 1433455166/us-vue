export function normalizeBaseUrl(url) {
  return url.trim().replace(/\/+$/, '') + '/'
}

// HTTPS 页面无法直连 http:// 接口（浏览器混合内容拦截），此时改走同源 /aiApi 代理，
// 由 vite dev server 读取 X-AI-Target 头转发到真实地址；其余情况直接请求
export function resolveRequestBaseUrl(rawBaseUrl) {
  const base = normalizeBaseUrl(rawBaseUrl)
  const isHttp = base.startsWith('http://')
  if (window.location.protocol === 'https:' && isHttp) {
    return { baseUrl: '/aiApi/', proxyTarget: base }
  }
  return { baseUrl: base, proxyTarget: null }
}

function buildHeaders(apiKey, proxyTarget) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`
  }
  if (proxyTarget) headers['X-AI-Target'] = proxyTarget
  return headers
}

async function readErrorDetail(response) {
  let detail = ''
  try {
    const data = await response.json()
    detail = data?.error?.message || data?.message || data?.error || ''
  } catch (e) {
    detail = ''
  }
  return detail
}

export async function fetchModels({ baseUrl, apiKey }) {
  const { baseUrl: resolvedBaseUrl, proxyTarget } = resolveRequestBaseUrl(baseUrl)
  const response = await fetch(`${resolvedBaseUrl}v1/models`, {
    method: 'GET',
    headers: buildHeaders(apiKey, proxyTarget)
  })
  if (!response.ok) {
    const detail = await readErrorDetail(response)
    throw new Error(detail || `HTTP ${response.status}`)
  }
  const data = await response.json()
  return (data.data || []).map((m) => ({ id: m.id, name: m.name || m.id }))
}

export function streamChat({ baseUrl, apiKey, model, messages, signal, onDelta, proxyTarget }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${baseUrl}v1/chat/completions`, true)
    const headers = buildHeaders(apiKey, proxyTarget)
    Object.keys(headers).forEach((key) => xhr.setRequestHeader(key, headers[key]))
    xhr.setRequestHeader('Accept', 'text/event-stream')

    let full = ''
    let buffer = ''
    let lastIndex = 0
    let settled = false

    const fail = (err) => {
      if (settled) return
      settled = true
      xhr.abort()
      reject(err)
    }

    const processLine = (rawLine) => {
      const line = rawLine.replace(/\r$/, '')
      const match = line.match(/^data:\s*(.*)$/)
      let dataStr = match ? match[1].trim() : ''
      if (!dataStr && line.trim().startsWith('{')) dataStr = line.trim()
      if (!dataStr || dataStr === '[DONE]') return
      let data
      try {
        data = JSON.parse(dataStr)
      } catch (e) {
        return
      }
      if (data.error) throw new Error(data.error.message || 'API 请求失败')
      const delta = data.choices?.[0]?.delta?.content
      if (typeof delta === 'string' && delta) {
        full += delta
        onDelta?.(full)
      }
    }

    const feed = (chunk) => {
      if (!chunk) return
      buffer += chunk
      let idx
      while ((idx = buffer.indexOf('\n')) >= 0) {
        const rawLine = buffer.slice(0, idx)
        buffer = buffer.slice(idx + 1)
        try {
          processLine(rawLine)
        } catch (e) {
          fail(e)
          return
        }
      }
    }

    xhr.onprogress = () => {
      if (settled) return
      const text = xhr.responseText || ''
      const chunk = text.slice(lastIndex)
      lastIndex = text.length
      feed(chunk)
    }

    xhr.onload = () => {
      if (settled) return
      if (xhr.status < 200 || xhr.status >= 300) {
        settled = true
        let detail = ''
        try {
          const data = JSON.parse(xhr.responseText || '')
          detail = data?.error?.message || data?.message || data?.error || ''
        } catch (e) {}
        reject(new Error(detail || `HTTP ${xhr.status}`))
        return
      }
      const text = xhr.responseText || ''
      const chunk = text.slice(lastIndex)
      lastIndex = text.length
      feed(chunk)
      if (settled) return
      if (buffer.trim()) {
        try {
          processLine(buffer)
        } catch (e) {
          fail(e)
          return
        }
      }
      buffer = ''
      settled = true
      resolve(full)
    }

    xhr.onerror = () => fail(new Error('网络请求失败'))

    xhr.onabort = () => {
      if (settled) return
      settled = true
      const err = new Error('已停止')
      err.name = 'AbortError'
      reject(err)
    }

    if (signal) {
      if (signal.aborted) {
        xhr.abort()
        return
      }
      signal.addEventListener('abort', () => xhr.abort(), { once: true })
    }

    xhr.send(JSON.stringify({ model, messages, stream: true }))
  })
}

export async function generateImage({ baseUrl, apiKey, model, prompt, signal, proxyTarget }) {
  const response = await fetch(`${baseUrl}v1/images/generations`, {
    method: 'POST',
    headers: buildHeaders(apiKey, proxyTarget),
    body: JSON.stringify({ model, prompt, n: 1, response_format: 'b64_json' }),
    signal
  })

  if (!response.ok) {
    const detail = await readErrorDetail(response)
    throw new Error(detail ? `HTTP ${response.status}: ${detail}` : `HTTP ${response.status}`)
  }

  const data = await response.json()
  const item = data?.data?.[0]
  if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`
  if (item?.url) return item.url
  throw new Error('生图接口未返回图片')
}
