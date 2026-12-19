<template>
  <div class="map-page">
    <div ref="mapRef" class="map-container"></div>

    <!-- 底部搜索模块 -->
    <div class="bottom-panel">
      <!-- 顶部工具行：返回按钮 + 路线选择 + 定位按钮 -->
      <div class="panel-toolbar">
        <button v-if="selectedPlace" class="back-btn" aria-label="返回" @click="backToSearch">←</button>

        <div v-if="routeMode" class="route-tabs">
          <button
            v-for="m in routeModes"
            :key="m.value"
            class="route-tab"
            :class="{ active: routeMode === m.value }"
            @click="setRouteMode(m.value)"
          >{{ m.label }}</button>
        </div>

        <button class="locate-btn" aria-label="我的位置" @click="locate">📍</button>
      </div>

      <!-- 地点信息卡片 -->
      <div v-if="selectedPlace" class="place-card">
        <div class="place-info">
          <div class="name">{{ selectedPlace.name }}</div>
          <div v-if="selectedPlace.coordinateText" class="coordinate">坐标：{{ selectedPlace.coordinateText }}</div>
          <div v-if="selectedPlace.address" class="address">{{ selectedPlace.address }}</div>
          <div class="distance">直线距离：{{ distanceText }}</div>
        </div>
        <button
          class="route-btn"
          :class="{ active: !!routeMode }"
          @click="startRoute"
        >🚗 路线</button>
      </div>

      <!-- 搜索结果列表 -->
      <div v-else-if="results.length" class="search-results">
        <div
          v-for="r in results"
          :key="r.id"
          class="search-result-item"
          @click="selectResult(r)"
        >
          <div class="name">{{ r.name }}</div>
          <div class="address">{{ r.address }}</div>
        </div>
      </div>

      <!-- 搜索框 -->
      <div v-if="!selectedPlace" class="search-box">
        <input
          v-model="keyword"
          type="text"
          aria-label="搜索地名"
          placeholder="搜索地名或坐标（经度,纬度）"
          @keyup.enter="searchPlace"
        />
        <button @click="searchPlace">搜索</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useMap } from './utils/useMap'

const {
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
} = useMap()
</script>

<style scoped>
.map-page {
  position: relative;
  width: 100%;
  height: var(--app-full-vh);
  overflow: hidden;
}

.map-container {
  width: 100%;
  height: 100%;
}

/* 底部搜索模块 */
.bottom-panel {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: calc(16px + env(safe-area-inset-bottom));
  z-index: 1001;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

/* 顶部工具行：返回按钮 + 路线选择 + 定位按钮 */
.panel-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 定位按钮：靠右展示 */
.locate-btn {
  flex-shrink: 0;
  margin-left: auto;
  padding: 0;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 50%;
  background: #fff;
  font-size: 20px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.locate-btn:active {
  transform: scale(0.95);
}

/* 路线模式选择栏 */
.route-tabs {
  flex: 1;
  justify-content: center;
  display: flex;
  gap: 6px;
  padding: 6px;
  border-radius: 24px;
  background: rgba(255, 255, 255, 0.95);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
}

.route-tab {
  border: none;
  padding: 6px 14px;
  border-radius: 18px;
  background: transparent;
  color: #333;
  font-size: 13px;
  cursor: pointer;
  transition: background-color 0.2s, color 0.2s;
}

.route-tab.active {
  background: #2e86de;
  color: #fff;
}

/* 地点信息卡片 */
.place-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
}

/* 返回按钮：靠左展示，参考定位按钮样式 */
.back-btn {
  flex-shrink: 0;
  padding: 0;
  width: 40px;
  height: 40px;
  border: none;
  border-radius: 50%;
  color: #333;
  background: #fff;
  font-size: 20px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.back-btn:active {
  transform: scale(0.95);
}

.place-info {
  flex: 1;
  min-width: 0;
}

.place-info .name {
  font-size: 16px;
  font-weight: 600;
  color: #333;
}

.place-info .address {
  font-size: 12px;
  color: #999;
  margin-top: 2px;
}

.place-info .coordinate {
  font-size: 12px;
  color: #2e86de;
  margin-top: 2px;
}

.place-info .distance {
  font-size: 13px;
  color: #e74c3c;
  margin-top: 6px;
}

.route-btn {
  flex-shrink: 0;
  border: none;
  padding: 10px 16px;
  border-radius: 20px;
  background: #2e86de;
  color: #fff;
  font-size: 14px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.route-btn.active {
  background: #e74c3c;
}

/* 搜索结果面板 */
.search-results {
  max-height: 40vh;
  overflow-y: auto;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
}

.search-result-item {
  padding: 10px 14px;
  cursor: pointer;
  border-bottom: 1px solid #f0f0f0;
}

.search-result-item:last-child {
  border-bottom: none;
}

.search-result-item:active {
  background: #f5f5f5;
}

.search-result-item .name {
  font-size: 14px;
  color: #333;
}

.search-result-item .address {
  font-size: 12px;
  color: #999;
  margin-top: 2px;
}

/* 搜索框 */
.search-box {
  display: flex;
  background: #000;
  border-radius: 24px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.search-box input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  padding: 12px 14px;
  font-size: 14px;
  color: #fff;
  background: #000;
}

.search-box input::placeholder {
  color: #8a8a8a;
}

.search-box button {
  border: none;
  background: #2e86de;
  color: #fff;
  padding: 0 16px;
  font-size: 14px;
  cursor: pointer;
}

/* 我的位置标记 */
.map-page :deep(.map-marker) {
  background: none;
  border: none;
}

.map-page :deep(.marker-pin) {
  font-size: 28px;
  line-height: 1;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.4));
}

/* 选中地点标记 */
.map-page :deep(.place-marker) {
  background: none;
  border: none;
}

.map-page :deep(.place-pin) {
  font-size: 28px;
  line-height: 1;
  filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.4));
}
</style>