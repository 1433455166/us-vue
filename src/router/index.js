import { createRouter, createWebHashHistory } from "vue-router";
import { isMobileDevice } from "../utils/device";

// love 页面模块（按需加载，供 /love 简写路由使用）
const loveModules = import.meta.glob("../views/love/*.vue");
const Waiting = () => import("../views/love/waiting.vue");

const routes = [
    {
        path: "/",
        redirect: "/index",
    },
    {
        path: "/pc",
        name: "pc",
        component: () => import("../views/pc.vue"),
    },
    {
        path: "/index",
        component: () => import("../views/index.vue"),
    },
    {
        path: "/love",
        redirect: () => `/love/${1 + Math.floor(Math.random() * 6)}`,
    },
    // love/1 - love/6 真实页面（简写）
    ...Array.from({ length: 6 }, (_, i) => ({
        path: `/love/${i + 1}`,
        component: loveModules[`../views/love/${i + 1}.vue`],
    })),
    // 待开发：7-10、520、920、1314（数组简化）
    ...([7, 8, 9, 10, 520, 920, 1314]).map((n) => ({
        path: `/love/${n}`,
        component: Waiting,
    })),
    {
        path: '/chat',
        name: 'Chat',
        component: () => import("../views/Chat.vue"),
    },
    {
        path: '/video',
        name: 'video',
        component: () => import("../views/video/index.vue"),
    },
    {
        path: "/novel",
        component: () => import("../views/novel/novel.vue"),
    },
    {
        path: '/bookList',
        name: 'bookList',
        component: () => import("../views/novel/noveList.vue"),
    },
    {
        path: '/reader/:id',
        name: 'Reader',
        component: () => import("../views/novel/reader.vue"),
    },
    {
        path: '/book/:id',
        name: 'Book',
        component: () => import("../views/novel/reader.vue"),
    },
    {
        path: '/music',
        name: 'music',
        component: () => import("../views/music/music.vue"),
    },
    {
        path: '/musicList',
        name: 'musicList',
        component: () => import("../views/music/musicList.vue"),
    },
    {
        path: '/lyrics',
        name: 'lyrics',
        component: () => import("../views/lyrics.vue"),
    },
    {
        path: '/test',
        name: 'test',
        component: () => import("../views/test.vue"),
    },
    {
        path: '/declaration',
        name: 'declaration',
        component: () => import("../views/declaration.vue"),
    },
    {
        path: '/game/multiplicationTable',
        name: 'multiplicationTable',
        component: () => import("../views/game/multiplicationTable.vue"),
    },
    {
        path: '/game/gomoku',
        name: 'gomoku',
        component: () => import("../views/game/gomoku/index.vue"),
    },
    {
        path: '/gameList',
        name: 'gameList',
        component: () => import("../views/game/gameList.vue"),
    },
    {
        path: "/canvas",
        redirect: () => (Math.random() < 0.5 ? "/canvas/meteor" : "/canvas/petal"),
    },
    {
        path: '/canvas/meteor',
        name: 'meteor',
        component: () => import("../views/canvas/meteor.vue"),
    },
    {
        path: '/canvas/petal',
        name: 'petal',
        component: () => import("../views/canvas/petal.vue"),
    },
    {
        path: '/:pathMatch(.*)*',
        name: 'NotFound',
        component: () => import("../views/404.vue"),
    }
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
});

// 设备检测：PC 浏览器统一重定向到 PC 页面；
// 手机浏览器与 DevTools 移动设备模式（发送移动端 UA）可正常访问原页面，
// 已进入的页面（含 /pc）刷新时保持当前路由，不再强制跳转
router.beforeEach((to) => {
  const mobile = isMobileDevice();
  if (!mobile && to.path !== "/pc" && !to.path.startsWith("/love")) {
    return "/pc";
  }
});

// 路由跳转时保留 topSpace 参数（无论默认 44 还是 0），
// 避免跳转后参数丢失导致刷新时顶部空间样式异常
router.beforeEach((to, from) => {
  const topSpace = from.query.topSpace;
  if (topSpace !== undefined && to.query.topSpace === undefined) {
    return { ...to, query: { ...to.query, topSpace } };
  }
});

export default router;