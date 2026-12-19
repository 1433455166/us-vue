import { createRouter, createWebHashHistory } from "vue-router";
import { isMobileDevice } from "../utils/device";
import { isLoggedIn, isAdmin } from "../common/auth";
import { isChristmasActivityActive } from "../common/const";

// love 页面模块（按需加载，供 /love 简写路由使用）
const loveModules = import.meta.glob("../views/love/*.vue");
// christmas 页面模块（按需加载）
const christmasModules = import.meta.glob("../views/christmas/*.vue");
const Waiting = () => import("../views/love/waiting.vue");

const routes = [
    {
        path: "/",
        redirect: (to) => {
            const activity = to.query.activity;
            // activity 默认值为 christmas；默认圣诞页仅在下周六之前展示，之后回到首页
            if (activity === undefined && !isChristmasActivityActive()) return "/index";
            if (activity === undefined || activity === "christmas") return "/christmas/aurora";
            // activity=null 或清空时回到首页
            return "/index";
        },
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
        redirect: () => `/love/${1 + Math.floor(Math.random() * 9)}`,
    },
    // love/1 - love/9 真实页面（简写）
    ...Array.from({ length: 9 }, (_, i) => ({
        path: `/love/${i + 1}`,
        component: loveModules[`../views/love/${i + 1}.vue`],
    })),
    // love/10 待开发（等待页）
    {
        path: "/love/10",
        component: Waiting,
    },
    // 待开发：520、920、1314（数组简化）
    ...([520, 920, 1314]).map((n) => ({
        path: `/love/${n}`,
        component: Waiting,
    })),
    // christmas 圣诞主题页面
    {
        path: "/christmas",
        redirect: () => {
            const pages = ["/christmas/tree", "/christmas/aurora", "/christmas/rotating", "/christmas/particle"];
            return pages[Math.floor(Math.random() * pages.length)];
        },
    },
    {
        path: "/christmas/tree",
        name: "ChristmasTree",
        component: christmasModules["../views/christmas/ChristmasTree.vue"],
    },
    {
        path: "/christmas/aurora",
        name: "AuroraTree",
        component: () => import("../views/christmas/AuroraNoel/index.vue"),
    },
    {
        path: "/christmas/rotating",
        name: "RotatingChristmasTree",
        component: christmasModules["../views/christmas/RotatingTree.vue"],
    },
    {
        path: "/christmas/particle",
        name: "ParticleChristmasTree",
        component: christmasModules["../views/christmas/ParticleTree.vue"],
    },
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
        path: '/map',
        name: 'map',
        component: () => import("../views/map/index.vue"),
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
        path: '/canvas/fireworks',
        name: 'fireworks',
        component: () => import("../views/canvas/fireworks.vue"),
    },
    {
        path: '/canvas/fireworksReal',
        name: 'fireworksReal',
        component: () => import("../views/canvas/fireworksReal.vue"),
    },
    {
        path: '/login',
        name: 'login',
        component: () => import("../views/login/index.vue"),
    },
    {
        path: '/register',
        name: 'register',
        component: () => import("../views/register/index.vue"),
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
  if (!mobile && to.path !== "/pc" && !to.path.startsWith("/love") && !to.path.startsWith("/christmas") && !to.path.startsWith("/canvas/fireworksReal") && !to.path.startsWith("/login") && !to.path.startsWith("/register")) {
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

// 登录鉴权：未登录访问受保护页面跳转登录页；管理员专属页面额外校验
const AUTH_REQUIRED_PREFIXES = ["/novel", "/bookList", "/music", "/musicList", "/gameList", "/love", "/video"];
const ADMIN_REQUIRED_PREFIXES = ["/video"];

router.beforeEach((to) => {
  const needAuth = AUTH_REQUIRED_PREFIXES.some((p) => to.path === p || to.path.startsWith(p + "/"));
  if (!needAuth) return true;

  if (!isLoggedIn()) {
    return { path: "/login", query: { redirect: to.fullPath } };
  }
  if (ADMIN_REQUIRED_PREFIXES.some((p) => to.path === p || to.path.startsWith(p + "/")) && !isAdmin()) {
    return "/index";
  }
  return true;
});

export default router;