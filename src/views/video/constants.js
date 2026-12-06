// 视频播放页相关常量配置

// 直播源：TVBox 频道列表（标准 m3u 或 猫影视「频道名,地址」格式）
export const LIVE_SOURCE_URL = 'https://13537.kstore.vip/%E6%9C%BA%E5%93%A5%E5%89%A7%E5%9C%88/lib/zby.txt'

// 在线解析接口枚举（来自 TVBox 配置的 parses 字段 + 补充的公开解析地址）
export const parseApis = [
  { name: '通用解析（test.json）', url: 'https://jx.xmflv.com/?url=' },
  { name: 'm3u8.tv 解析（补充）', url: 'https://jx.m3u8.tv/jiexi/?url=' },
  { name: '618g 解析（补充）', url: 'https://jx.618g.com/?url=' },
  { name: '爱豆解析（补充）', url: 'https://jx.aidouer.net/?url=' }
]

// 顶部标签
export const tabs = [
  { key: 'local', label: '本地' },
  { key: 'live', label: '直播' },
  { key: 'yt4k', label: '影探4K' },
  { key: 'parse', label: '解析' },
  { key: 'quark', label: '网盘' }
]