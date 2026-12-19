import { ref, onMounted, onBeforeUnmount } from 'vue'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { wgs84ToGcj02 } from './coord'
import { planRoute, searchPOI, reverseGeocode, toLatLng, routeToLatLngs } from './amap'
import message from '../../../utils/message'

// 默认中心点：北京天安门（WGS84 坐标）
const DEFAULT_CENTER = [39.9087, 116.3975]

const routeModes = [
  { value: 'driving', label: '🚗 驾车' },
  { value: 'walking', label: '🚶 步行' },
  { value: 'riding', label: '🚲 骑行' },
]

// 解析 "经度,纬度" 形式的坐标输入，返回 { lng, lat } 或 null
function parseCoordinate(input) {
  const m = input.match(/^(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)$/)
  if (!m) return null

  const a = parseFloat(m[1])
  const b = parseFloat(m[2])

  // 经度范围 [-180, 180]，纬度范围 [-90, 90]，据此判断顺序
  let lng, lat
  if (Math.abs(a) > 90) {
    lng = a
    lat = b
  } else if (Math.abs(b) > 90) {
    lng = b
    lat = a
  } else {
    lng = a
    lat = b
  }

  if (lng < -180 || lng > 180 || lat < -90 || lat > 90) return null
  return { lng, lat }
}

export function useMap() {
  const mapRef = ref(null)
  let map = null
  let marker = null // 我的位置标记
  let placeMarker = null // 选中地点标记
  let routeLine = null // 路线连线
  let routePopup = null // 路线信息气泡（距离/耗时）
  let myLocation = null // 我的位置（GCJ02 [lat, lng]）

  const keyword = ref('')
  const results = ref([])
  const selectedPlace = ref(null) // 选中的地点（POI）
  const distanceText = ref('') // 直线距离文案
  const routeMode = ref('') // 当前路线模式：'' | 'driving' | 'walking' | 'riding'

  // ---------- 图标 / 格式化 ----------
  function createMarkerIcon() {
    return L.divIcon({
      className: 'map-marker',
      html: '<div class="marker-pin">📍</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 30],
      popupAnchor: [0, -30],
    })
  }

  function createPlaceIcon() {
    return L.divIcon({
      className: 'place-marker',
      html: '<div class="place-pin">📌</div>',
      iconSize: [30, 30],
      iconAnchor: [15, 30],
      popupAnchor: [0, -30],
    })
  }

  function formatDistance(meters) {
    if (meters < 1000) return `${Math.round(meters)} 米`
    return `${(meters / 1000).toFixed(2)} 公里`
  }

  function formatRouteInfo(distance, time) {
    const dist = distance < 1000 ? `${Math.round(distance)} 米` : `${(distance / 1000).toFixed(2)} 公里`
    const minutes = Math.round(time / 60)
    const timeStr = minutes < 60 ? `${minutes} 分钟` : `${Math.floor(minutes / 60)} 小时 ${minutes % 60} 分钟`
    return `距离：${dist}<br/>预计耗时：${timeStr}`
  }

  // 更新当前位置：移动地图与「我的位置」标记（lat/lng 为 GCJ02）
  function setMyLocation(lat, lng, { zoom = 15, showPopup = false } = {}) {
    myLocation = [lat, lng]
    map.setView(myLocation, zoom)
    marker.setLatLng(myLocation)
    if (showPopup) marker.bindPopup('我的位置').openPopup()
    // 已选中地点时，重新计算直线距离
    if (selectedPlace.value) updateDistance()
  }

  // ---------- 地图初始化 ----------
  onMounted(() => {
    // 高德瓦片使用 GCJ02，默认中心点需先纠偏
    const center = wgs84ToGcj02(DEFAULT_CENTER[1], DEFAULT_CENTER[0])
    myLocation = [center[1], center[0]]

    map = L.map(mapRef.value, {
      center: myLocation,
      zoom: 13,
      zoomControl: false, // 去掉缩放加减按钮
      attributionControl: false, // 去掉右下角版权控件
    })

    L.tileLayer(
      'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=7&x={x}&y={y}&z={z}',
      { subdomains: ['1', '2', '3', '4'], maxZoom: 18 }
    ).addTo(map)

    marker = L.marker(myLocation, { icon: createMarkerIcon() }).addTo(map).bindPopup('我的位置')

    // 默认定位到当前位置（无权限或失败时保持默认中心点）
    autoLocate()
  })

  // ---------- 定位 ----------
  function locate() {
    if (!navigator.geolocation) {
      message.info('当前环境不支持定位')
      return
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const gcj = wgs84ToGcj02(coords.longitude, coords.latitude)
        setMyLocation(gcj[1], gcj[0], { showPopup: true })
      },
      () => message.error('定位失败，请检查定位权限'),
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  // 进入页面时静默定位，失败不提示
  function autoLocate() {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const gcj = wgs84ToGcj02(coords.longitude, coords.latitude)
        setMyLocation(gcj[1], gcj[0], { zoom: 15 })
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  // 清空上一次的选中地点、标记与路线（不改变我的位置）
  function clearSelection() {
    selectedPlace.value = null
    if (placeMarker) {
      placeMarker.remove()
      placeMarker = null
    }
    clearRoute()
    distanceText.value = ''
    results.value = []
  }

  // 返回搜索：清空选中状态并重新展示搜索框
  function backToSearch() {
    clearSelection()
    keyword.value = ''
  }

  // ---------- 地名搜索 ----------
  async function searchPlace() {
    const kw = keyword.value.trim()
    if (!kw) return

    // 坐标定位：输入 "经度,纬度" 直接定位
    const coord = parseCoordinate(kw)
    if (coord) {
      locateByCoordinate(coord.lng, coord.lat)
      return
    }

    // 开始新的地名搜索：先清掉上一次的选中地点与路线
    clearSelection()

    try {
      results.value = await searchPOI(kw)
      if (!results.value.length) message.info('未找到相关地点')
    } catch (err) {
      console.error('[map] 搜索失败:', err)
      message.error(err.message || '搜索失败')
    }
  }

  function applySelectedPlace(poi) {
    selectedPlace.value = poi
    const [lat, lng] = toLatLng(poi.location)

    // 移动到该地点并放置标记
    map.setView([lat, lng], 15)
    if (placeMarker) placeMarker.remove()
    placeMarker = L.marker([lat, lng], { icon: createPlaceIcon() }).addTo(map)

    clearRoute()
    updateDistance()
    results.value = []
  }

  function selectResult(r) {
    applySelectedPlace(r)
    keyword.value = r.name
  }

  async function locateByCoordinate(lng, lat) {
    // 坐标定位：立即移动到该坐标并作为目的地展示，随后逆地理编码补充地名/地址
    const coordinateText = `${lng}, ${lat}`
    applySelectedPlace({
      id: `coord-${lng}-${lat}`,
      name: coordinateText,
      address: '',
      coordinateText,
      location: { lng, lat },
    })
    keyword.value = coordinateText

    try {
      const info = await reverseGeocode(lng, lat)
      if (info.name) {
        selectedPlace.value = { ...selectedPlace.value, name: info.name, address: info.address || '' }
        keyword.value = info.name
      }
    } catch (err) {
      console.error('[map] 逆地理编码失败:', err)
    }
  }

  function updateDistance() {
    if (!selectedPlace.value || !myLocation) {
      distanceText.value = ''
      return
    }
    const [lat, lng] = toLatLng(selectedPlace.value.location)
    const meters = L.latLng(myLocation[0], myLocation[1]).distanceTo(L.latLng(lat, lng))
    distanceText.value = formatDistance(meters)
  }

  // ---------- 路线规划 ----------
  // 仅清除地图上的路线与距离/耗时气泡，保留路线模式选择状态
  function clearRouteDrawing() {
    if (routeLine) {
      map.removeLayer(routeLine)
      routeLine = null
    }
    if (routePopup) {
      map.removeLayer(routePopup)
      routePopup = null
    }
  }

  function clearRoute() {
    clearRouteDrawing()
    routeMode.value = ''
  }

  function startRoute() {
    if (!selectedPlace.value) return
    if (routeMode.value) {
      clearRoute()
      return
    }
    routeMode.value = 'driving'
    planAndDrawRoute('driving')
  }

  function setRouteMode(mode) {
    routeMode.value = mode
    planAndDrawRoute(mode)
  }

  // 手动关闭消息提示（用于在接口返回后立即隐藏「路线规划中」）
  function dismissToast(toast) {
    if (toast && toast.parentNode) {
      toast.parentNode.removeChild(toast)
    }
  }

  async function planAndDrawRoute(mode) {
    if (!selectedPlace.value || !myLocation) return

    const [destLat, destLng] = toLatLng(selectedPlace.value.location)
    const origin = [myLocation[1], myLocation[0]] // 高德使用 [lng, lat]
    const destination = [destLng, destLat]

    const loadingToast = message.info('路线规划中...')
    try {
      const route = await planRoute(mode, origin, destination)
      dismissToast(loadingToast)
      drawRoute(route)
    } catch (err) {
      console.error('[map] 路线规划失败:', err)
      dismissToast(loadingToast)
      // 接口报错：仅清除地图上的路线与距离/耗时信息，保留路线模式选择与选中地点
      clearRouteDrawing()
      message.error(err.message || '路线规划失败')
    }
  }

  function drawRoute(route) {
    const latlngs = routeToLatLngs(route)
    if (!latlngs.length) {
      message.error('路线数据为空')
      clearRouteDrawing()
      return
    }

    if (routeLine) map.removeLayer(routeLine)
    routeLine = L.polyline(latlngs, { color: '#2e86de', weight: 5, opacity: 0.9 }).addTo(map)
    map.fitBounds(L.latLngBounds(latlngs), { padding: [40, 40] })

    if (routePopup) map.removeLayer(routePopup)
    const mid = latlngs[Math.floor(latlngs.length / 2)]
    routePopup = L.popup().setLatLng(mid).setContent(formatRouteInfo(route.distance, route.time)).openOn(map)
  }

  onBeforeUnmount(() => {
    if (map) {
      map.remove()
      map = null
    }
  })

  return {
    mapRef,
    keyword,
    results,
    selectedPlace,
    distanceText,
    routeMode,
    routeModes,
    locate,
    searchPlace,
    selectResult,
    startRoute,
    setRouteMode,
    backToSearch,
  }
}