import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';

// 独立中间件服务：承载 vite.config.js 中本地视频中间件的生产环境实现。
// 线上 nginx（dist.conf）把 /local-video 反代到本服务。
// 全部逻辑从 vite.config.js 原样迁移，无第三方依赖，仅用 Node 内置模块与全局 fetch。

const HOST = '127.0.0.1';
const PORT = Number(process.env.MIDDLEWARE_PORT || 9528);

function sendJson(res, status, data) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
}

// ===== 本地视频同源播放 =====
// 夸克等部分 iOS 浏览器无法用 blob: URL 播放本地导入的视频（换解码器也无效，卡在数据加载层），
// 且这类浏览器可能禁用 Service Worker。这里让前端把视频 Blob POST 上传到服务，
// 服务缓存后以同源 http 地址 /local-video?id=xxx 返回给 <video> 播放（支持 Range 拖动）。
const localVideoStore = new Map(); // id -> { buf: Buffer, type: string }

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

function localVideoHandler(req, res) {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const id = parsed.searchParams.get('id');

    if (req.method === 'POST') {
        // 幂等上传：已存在则直接返回，避免重复占用带宽
        if (id && localVideoStore.has(id)) {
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
            localVideoStore.set(id, { buf, type });
            sendJson(res, 200, { id, size: buf.length });
        });
        return;
    }

    if (req.method === 'DELETE') {
        localVideoStore.delete(id);
        sendJson(res, 200, { ok: true });
        return;
    }

    if (req.method === 'HEAD') {
        const item = localVideoStore.get(id);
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
        const item = localVideoStore.get(id);
        if (!item) {
            sendJson(res, 404, { error: 'not found' });
            return;
        }
        sendRange(res, item, req.headers.range);
        return;
    }

    sendJson(res, 405, { error: 'method not allowed' });
}

// ===== 路由分发 =====
const routes = [
    { prefix: '/local-video', handler: localVideoHandler },
];

const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const pathname = url.pathname;
    const route = routes.find((r) => pathname === r.prefix || pathname.startsWith(r.prefix + '/'));
    if (!route) {
        sendJson(res, 404, { error: 'not found' });
        return;
    }
    route.handler(req, res);
});

server.listen(PORT, HOST, () => {
    console.log(`Middleware service listening on http://${HOST}:${PORT}`);
});
