// 后端地址已统一到 src/common/enum.ts 的 ADDRESS

// 顶部预留空间默认高度（px）：URL 不带 topSpace 参数（或 topSpace=44）时生效
export const DEFAULT_TOP_SPACE = 44

// 判断 topSpace 是否为「关闭」状态（topSpace=0/false/no/off）；
// 关闭状态需随路由跳转保留，否则刷新会回到默认 44px 导致样式异常
export function isTopSpaceOff(value) {
  return /^(0|false|no|off)$/i.test(String(value ?? '').trim())
}
