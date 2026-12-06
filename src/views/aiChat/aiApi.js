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

export async function streamChat({ baseUrl, apiKey, model, messages, signal, onDelta, proxyTarget }) {
  const response = await fetch(`${baseUrl}v1/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(apiKey, proxyTarget),
    body: JSON.stringify({ model, messages, stream: true }),
    signal
  })

  if (!response.ok) {
    const detail = await readErrorDetail(response)
    throw new Error(detail ? `HTTP ${response.status}: ${detail}` : `HTTP ${response.status}`)
  }

  const reader = response.body?.getReader()
  if (!reader) throw new Error('当前环境不支持流式响应')

  const decoder = new TextDecoder('utf-8')
  let buffer = ''
  let full = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const dataStr = line.slice(6)
      if (dataStr === '[DONE]') break
      try {
        const data = JSON.parse(dataStr)
        if (data.error) throw new Error(data.error.message || 'API 请求失败')
        const delta = data.choices?.[0]?.delta?.content
        if (delta !== undefined) {
          full += delta
          onDelta?.(full)
        }
      } catch (e) {
        if (e.name === 'AbortError') throw e
        if (e instanceof SyntaxError) continue
        throw e
      }
    }
  }

  return full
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
