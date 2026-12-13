import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import basicSsl from '@vitejs/plugin-basic-ssl';
import postcssPxToViewport from 'postcss-px-to-viewport'
import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';

// 后端地址统一读取 .env.development / .env.production 的 VITE_ADDRESS（单一数据源），
// 此处仅作兜底默认值；修改后端地址只需改对应 .env 文件
const FALLBACK_LOCAL = '192.168.31.39:731';

// 本地视频同源播放：夸克等部分 iOS 浏览器无法用 blob: URL 播放本地导入的视频（换解码器也无效，卡在数据加载层），
// 且这类浏览器可能禁用 Service Worker。这里让前端把视频 Blob POST 上传到 dev server，
// dev server 缓存后以同源 http 地址 /local-video?id=xxx 返回给 <video> 播放（支持 Range 拖动）。
// 注意：仅 dev server（npm run dev）生效，生产环境由远程服务器托管静态资源，不经过此中间件。
function localVideoPlugin() {
    const store = new Map(); // id -> { buf: Buffer, type: string }

    function sendJson(res, status, data) {
        res.statusCode = status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(data));
    }

    // 视频播放需要支持 Range：iOS 播放器先发 bytes=0-1 探测，拖动进度条时发 bytes=start-
    function sendRange(res, item, rangeHeader) {
        const buf = item.buf;
        const size = buf.length;
        res.setHeader('Content-Type', item.type || 'video/mp4');
        res.setHeader('Accept-Ranges', 'bytes');
        if (rangeHeader) {
            const m = rangeHeader.match(/bytes=(\d*)-(\d*)/);
            if (m) {
                let start;
                let end;
                if (!m[1] && m[2]) {
                    // 后缀范围：bytes=-N 表示最后 N 字节
                    const suffixLen = parseInt(m[2], 10);
                    start = Math.max(0, size - suffixLen);
                    end = size - 1;
                } else {
                    start = m[1] ? parseInt(m[1], 10) : 0;
                    end = m[2] ? parseInt(m[2], 10) : size - 1;
                }
                if (start > end || start >= size) {
                    res.statusCode = 416;
                    res.setHeader('Content-Range', `bytes */${size}`);
                    res.end();
                    return;
                }
                end = Math.min(end, size - 1);
                res.statusCode = 206;
                res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`);
                res.setHeader('Content-Length', String(end - start + 1));
                res.end(buf.subarray(start, end + 1));
                return;
            }
        }
        res.statusCode = 200;
        res.setHeader('Content-Length', String(size));
        res.end(buf);
    }

    return {
        name: 'local-video',
        configureServer(server) {
            server.middlewares.use('/local-video', (req, res) => {
                const parsed = new URL(req.url || '/', 'http://localhost');
                const id = parsed.searchParams.get('id');

                if (req.method === 'POST') {
                    // 幂等上传：已存在则直接返回，避免重复占用带宽
                    if (id && store.has(id)) {
                        sendJson(res, 200, { id, cached: true });
                        return;
                    }
                    const chunks = [];
                    req.on('data', (c) => chunks.push(c));
                    req.on('end', () => {
                        const buf = Buffer.concat(chunks);
                        if (!id || !buf.length) {
                            sendJson(res, 400, { error: 'bad request' });
                            return;
                        }
                        const type = req.headers['content-type'] || 'video/mp4';
                        store.set(id, { buf, type });
                        sendJson(res, 200, { id, size: buf.length });
                    });
                    return;
                }

                if (req.method === 'DELETE') {
                    store.delete(id);
                    sendJson(res, 200, { ok: true });
                    return;
                }

                if (req.method === 'HEAD') {
                    const item = store.get(id);
                    if (!item) {
                        res.statusCode = 404;
                        res.end();
                        return;
                    }
                    res.setHeader('Content-Type', item.type || 'video/mp4');
                    res.setHeader('Accept-Ranges', 'bytes');
                    res.setHeader('Content-Length', String(item.buf.length));
                    res.statusCode = 200;
                    res.end();
                    return;
                }

                if (req.method === 'GET') {
                    const item = store.get(id);
                    if (!item) {
                        sendJson(res, 404, { error: 'not found' });
                        return;
                    }
                    sendRange(res, item, req.headers.range);
                    return;
                }

                sendJson(res, 405, { error: 'method not allowed' });
            });
        }
    };
}

// https://vite.dev/config/
export default defineConfig(({ command, mode }) => {
    const env = loadEnv(mode, process.cwd());
    const BACKEND_ADDRESS = env.VITE_ADDRESS || FALLBACK_LOCAL;
    // 后端协议：默认 http（本地/内网后端）；线上后端仅监听 HTTPS 端口时，在 .env 里设 VITE_PROTOCOL=https
    // 若直接给 VITE_ADDRESS 加 https:// 前缀，会破坏 enum.ts 里 ADDRESS 的 `${protocol}//${ADDRESS}` 拼接，故协议单独配置
    const BACKEND_PROTOCOL = env.VITE_PROTOCOL || 'http';
    // 路径前缀处理：
    //   - 本地直连 Java 后端（http）：Java 路由是 /lz-api/...，需去掉前端统一加的 /lzApi 前缀
    //   - 线上（https）：nginx 已用 /lzApi 前缀做反向代理，不能再去掉，否则会命中 SPA 回退
    const LZAPI_REWRITE = BACKEND_PROTOCOL === 'http'
        ? (path) => path.replace(/^\/lzApi/, '')
        : null;

    return {
    // 本地启动时由 dev server 直接托管 public 目录；打包时不复制 public（静态资源托管在远程服务器，见 src/utils/asset.js）
    publicDir: command === 'serve' ? 'public' : false,
    configureWebpack: (config) => {
        if (process.env.NODE_ENV === 'production') {
            // 生产环境：移除 vconsole
            config.externals = {
                'vconsole': 'VConsole'
            };
        }
    },
    plugins: [vue(), basicSsl(), localVideoPlugin()], // 自签证书：本地 HTTPS 测试（麦克风/WebRTC 等需要安全上下文）
    server: {
        proxy: {
            '/lzApi': {
                // 代理仅在本地 dev server 生效，协议由 VITE_PROTOCOL 决定（http/https）
                target: `${BACKEND_PROTOCOL}://${BACKEND_ADDRESS}`,
                changeOrigin: true,
                ...(LZAPI_REWRITE ? { rewrite: LZAPI_REWRITE } : {})
            },
            '/chat': {
                // WebSocket 代理（仅 dev server 生效，线上由 nginx 反代 /chat）：
                // HTTPS 页面无法直连 ws:// 后端（混合内容拦截），
                // 前端连 wss://<dev 域名>/chat，由此转发到 Java 后端的 /chat 端点
                target: `${BACKEND_PROTOCOL === 'https' ? 'wss' : 'ws'}://${BACKEND_ADDRESS}`,
                ws: true,
                changeOrigin: true
            }
        },
        host: '0.0.0.0', // 允许外部访问
        port: 9527,      // 你可以自定义端口，默认是 3000
        open: true       // 可选：启动时自动打开浏览器
    },
    build: {
        // three.js / hls.js 均为路由级懒加载的重型库，单独拆成 vendor chunk 便于长期缓存：
        // 库版本不变时命中缓存，业务代码更新无需重新下载这些大文件
        chunkSizeWarningLimit: 700,
        rollupOptions: {
            output: {
                manualChunks(id) {
                    if (id.includes('node_modules/three')) return 'vendor-three';
                    if (id.includes('node_modules/hls.js')) return 'vendor-hls';
                }
            }
        }
    },
    css: {
    postcss: {
      plugins: [
        postcssPxToViewport({
          viewportWidth: 750, // 设计稿宽度
          unitToConvert: 'lpx', // 要转换的单位
          viewportUnit: 'vw', // 转换后的单位
          fontViewportUnit: 'vw', // 字体转换单位
          unitPrecision: 5, // 转换精度
          minPixelValue: 1, // 最小转换值
          mediaQuery: false, // 媒体查询中的单位是否转换
          selectorBlackList: [], // 忽略的选择器
          exclude: /node_modules/ // 排除目录
        })
      ]
    }
  }
    };
})