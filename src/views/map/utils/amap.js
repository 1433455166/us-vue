const AMAP_PLUGINS = ['AMap.Driving', 'AMap.Walking', 'AMap.Riding', 'AMap.PlaceSearch', 'AMap.Geocoder']

let amapReadyPromise = null

// 加载高德插件；若 10 秒内未完成则视为加载失败，避免静默挂起
function loadPlugins(AMap) {
  return new Promise((resolve, reject) => {
    let settled = false
    const done = () => {
      if (!settled) {
        settled = true
        resolve(AMap)
      }
    }

    try {
      AMap.plugin(AMAP_PLUGINS, done)
    } catch (err) {
      reject(err)
    }

    setTimeout(() => {
      if (!settled) {
        settled = true
        reject(new Error('高德插件加载超时，请检查网络或密钥配置'))
      }
    }, 10000)
  })
}

// 动态加载高德 JS API 及所需插件
export function loadAMap() {
  if (amapReadyPromise) return amapReadyPromise

  amapReadyPromise = new Promise((resolve, reject) => {
    if (window.AMap) {
      loadPlugins(window.AMap).then(resolve).catch(reject)
      return
    }

    const key = import.meta.env.VITE_AMAP_KEY
    const securityJsCode = import.meta.env.VITE_AMAP_SECURITY_CODE
    if (securityJsCode) {
      window._AMapSecurityConfig = { securityJsCode }
    }

    const script = document.createElement('script')
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${key}`
    script.onload = () => loadPlugins(window.AMap).then(resolve).catch(reject)
    script.onerror = () => reject(new Error('高德地图 JS API 加载失败'))
    document.head.appendChild(script)
  })

  return amapReadyPromise
}

// 把高德 LngLat 统一转成 Leaflet 的 [lat, lng]
export function toLatLng(lnglat) {
  const lng = typeof lnglat.getLng === 'function' ? lnglat.getLng() : lnglat.lng ?? lnglat[0]
  const lat = typeof lnglat.getLat === 'function' ? lnglat.getLat() : lnglat.lat ?? lnglat[1]
  return [lat, lng]
}

// 统一不同出行方式的字段：驾车/步行用 time，骑行用 duration
function normalizeRoute(route) {
  return {
    distance: route.distance,
    time: route.time ?? route.duration,
    steps: route.steps || [],
  }
}

// 路线规划：origin / destination 为 [lng, lat]，返回首个路线结果
export function planRoute(mode, origin, destination) {
  return loadAMap().then((AMap) => {
    return new Promise((resolve, reject) => {
      const callback = (status, result) => {
        if (status === 'complete' && result.routes && result.routes.length) {
          resolve(normalizeRoute(result.routes[0]))
        } else {
          reject(new Error('未找到合适路线，请换两个地点试试'))
        }
      }

      if (mode === 'driving') {
        new AMap.Driving({}).search(origin, destination, callback)
      } else if (mode === 'walking') {
        new AMap.Walking({}).search(origin, destination, callback)
      } else if (mode === 'riding') {
        new AMap.Riding({}).search(origin, destination, callback)
      } else {
        reject(new Error('未知的路线模式'))
      }
    })
  })
}

// 把高德路线 steps 解析成 [lat, lng] 数组
export function routeToLatLngs(route) {
  const latlngs = []
  ;(route.steps || []).forEach((step) => {
    // 驾车/步行：path 为 LngLat 数组
    if (Array.isArray(step.path)) {
      step.path.forEach((p) => {
        const [lat, lng] = toLatLng(p)
        if (lng != null && lat != null) latlngs.push([lat, lng])
      })
    } else if (typeof step.polyline === 'string' && step.polyline) {
      // 骑行：polyline 为 "lng,lat;lng,lat" 字符串
      step.polyline.split(';').forEach((seg) => {
        const [lng, lat] = seg.split(',').map(Number)
        if (Number.isFinite(lng) && Number.isFinite(lat)) latlngs.push([lat, lng])
      })
    }
  })
  return latlngs
}

// 地名搜索：返回 POI 列表
export function searchPOI(keyword) {
  return loadAMap().then((AMap) => {
    return new Promise((resolve) => {
      const placeSearch = new AMap.PlaceSearch({ pageSize: 10, pageIndex: 1 })
      placeSearch.search(keyword, (status, result) => {
        if (status === 'complete' && result.poiList && result.poiList.pois) {
          resolve(result.poiList.pois)
        } else {
          resolve([])
        }
      })
    })
  })
}

// 逆地理编码：把 [lng, lat] 解析成地名与地址
export function reverseGeocode(lng, lat) {
  return loadAMap().then((AMap) => {
    return new Promise((resolve) => {
      const run = () => {
        const geocoder = new AMap.Geocoder({})
        geocoder.getAddress([lng, lat], (status, result) => {
          if (status === 'complete' && result.regeocode) {
            const re = result.regeocode
            const nearestPoi = re.pois && re.pois.length ? re.pois[0] : null
            resolve({
              name: nearestPoi ? nearestPoi.name : re.formattedAddress,
              address: re.formattedAddress || '',
            })
          } else {
            resolve({ name: '', address: '' })
          }
        })
      }

      // 插件列表已包含 Geocoder，这里兜底确保可用
      if (AMap.Geocoder) {
        run()
      } else {
        AMap.plugin('AMap.Geocoder', run)
      }
    })
  })
}