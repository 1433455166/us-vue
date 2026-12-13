import Cookies from 'js-cookie'

// 登录用户信息存储 key（与登录/注册页保持一致）
export const LOGIN_USER_KEY = 'loginUser'

// 后端权限字段 permission：0 管理员 / 1 测试 / 2 普通用户（数字越小权限越高）
export const PERMISSION = {
  ADMIN: 0,
  TEST: 1,
  USER: 2,
}

// 读取登录用户（未登录返回 null）
export function getLoginUser() {
  try {
    return JSON.parse(Cookies.get(LOGIN_USER_KEY) || 'null')
  } catch (e) {
    return null
  }
}

// 读取用户权限字段；未登录或字段非法返回 null
export function getUserPermission() {
  const user = getLoginUser()
  if (!user) return null
  const p = user.permission
  return p === PERMISSION.ADMIN || p === PERMISSION.TEST || p === PERMISSION.USER ? p : null
}

// 是否已登录
export function isLoggedIn() {
  return getUserPermission() !== null
}

// 是否为管理员
export function isAdmin() {
  return getUserPermission() === PERMISSION.ADMIN
}
