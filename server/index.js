import http from 'node:http';
import https from 'node:https';
import crypto from 'node:crypto';

// 独立中间件服务：承载 vite.config.js 中 5 个 dev server 中间件的生产环境实现。
// 线上 nginx（dist.conf）把 /aiApi /vproxy /local-video /quark /yt4k 反代到本服务。
// 全部逻辑从 vite.config.js 原样迁移，无第三方依赖，仅用 Node 内置模块与全局 fetch。

const HOST = '127.0.0.1';
const PORT = Number(process.env.MIDDLEWARE_PORT || 9528);

function sendJson(res, status, data) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(data));
}

// ===== AI 聊天代理 =====
// HTTPS 页面无法直连 http:// 的 AI 接口（浏览器混合内容拦截），
// 前端把请求发到同源 /aiApi，并带上 X-AI-Target 头指定真实目标，由这里转发，
// 从而支持用户在页面里自由填写任意 http/https 的 API 地址
function aiProxyHandler(req, res) {
    const rawTarget = req.headers['x-ai-target'];
    if (!rawTarget) {
        sendJson(res, 400, { error: '缺少 X-AI-Target 请求头' });
        return;
    }

    let target;
    try {
        target = new URL(String(rawTarget));
    } catch {
        sendJson(res, 400, { error: '无效的 AI 目标地址' });
        return;
    }

    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
        sendJson(res, 400, { error: 'AI 目标仅支持 http/https' });
        return;
    }

    let path = (req.url || '').replace(/^\/aiApi/, '') || '/';
    if (!path.startsWith('/')) path = '/' + path;
    const upstream = target.origin + path;
    const client = target.protocol === 'https:' ? https : http;

    const headers = { ...req.headers };
    delete headers['x-ai-target'];
    headers.host = target.host;
    // 过滤 HTTP/2 伪头（:method/:authority 等）与逐跳头，避免作为普通请求头转发时报错
    for (const key of Object.keys(headers)) {
        if (key.startsWith(':') || ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade'].includes(key)) {
            delete headers[key];
        }
    }

    const proxyReq = client.request(upstream, { method: req.method, headers }, (proxyRes) => {
        const responseHeaders = { ...proxyRes.headers };
        // 逐跳头交给 Node 自行处理，避免与 pipe 冲突
        delete responseHeaders['transfer-encoding'];
        delete responseHeaders['content-length'];
        delete responseHeaders['connection'];
        delete responseHeaders['keep-alive'];
        res.writeHead(proxyRes.statusCode || 200, responseHeaders);
        proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
        res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: err.message || 'AI 代理请求失败' }));
    });

    req.pipe(proxyReq);
}

// ===== 视频代理 =====
// 浏览器播放 m3u8/直播源/解析接口时，绕过跨域与混合内容限制。
// 前端用 /vproxy?u=<encodeURIComponent(目标地址)> 访问，由 Node 转发；
// 若目标是 m3u8 清单，则把分片/密钥/子流地址重写回 /vproxy，保证整条链路同源
const MAX_REDIRECTS = 5;

function videoProxyUrl(u, baseUrl) {
    let abs;
    try {
        abs = new URL(u, baseUrl).toString();
    } catch {
        return u;
    }
    return '/vproxy?u=' + encodeURIComponent(abs);
}

function rewriteM3u8(body, baseUrl) {
    return body.split(/\r?\n/).map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (trimmed.startsWith('#')) {
            if (/#EXT-X-KEY:/i.test(trimmed) || /#EXT-X-MEDIA:/i.test(trimmed) || /#EXT-X-MAP:/i.test(trimmed)) {
                return line.replace(/URI="([^"]+)"/gi, (m, uri) => 'URI="' + videoProxyUrl(uri, baseUrl) + '"');
            }
            return line;
        }
        return videoProxyUrl(trimmed, baseUrl);
    }).join('\n');
}

function requestOnce(target, req, res, redirectCount) {
    if (redirectCount > MAX_REDIRECTS) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('重定向次数过多');
        return;
    }

    const client = target.protocol === 'https:' ? https : http;
    const headers = { ...req.headers };
    for (const key of Object.keys(headers)) {
        if (key.startsWith(':') || ['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'host', 'accept-encoding'].includes(key)) {
            delete headers[key];
        }
    }
    headers.host = target.host;
    headers.referer = target.origin + '/';

    const proxyReq = client.request(target, { method: req.method, headers }, (proxyRes) => {
        const status = proxyRes.statusCode || 200;
        const location = proxyRes.headers['location'];
        const contentType = String(proxyRes.headers['content-type'] || '');
        const isM3u8 = /mpegurl/i.test(contentType) || /\.m3u8($|\?)/i.test(target.pathname);

        // 代理内部跟随 302 重定向，避免浏览器直接跳到非同源 http 地址触发混合内容拦截
        if (status >= 300 && status < 400 && location) {
            proxyRes.resume();
            let next;
            try {
                next = new URL(location, target);
            } catch {
                res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('重定向地址无效');
                return;
            }
            if (next.protocol !== 'http:' && next.protocol !== 'https:') {
                res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
                res.end('重定向目标仅支持 http/https');
                return;
            }
            requestOnce(next, req, res, redirectCount + 1);
            return;
        }

        if (isM3u8) {
            const chunks = [];
            proxyRes.on('data', (c) => chunks.push(c));
            proxyRes.on('end', () => {
                const body = Buffer.concat(chunks).toString('utf-8');
                const outHeaders = { ...proxyRes.headers };
                delete outHeaders['transfer-encoding'];
                delete outHeaders['content-length'];
                delete outHeaders['content-encoding'];
                outHeaders['content-type'] = 'application/vnd.apple.mpegurl';
                res.writeHead(status, outHeaders);
                res.end(rewriteM3u8(body, target));
            });
        } else {
            const outHeaders = { ...proxyRes.headers };
            delete outHeaders['transfer-encoding'];
            delete outHeaders['connection'];
            delete outHeaders['keep-alive'];
            // 206 分段响应保留 Content-Length，保证浏览器拖动进度条 / seek 正常
            if (status !== 206) {
                delete outHeaders['content-length'];
            }
            res.writeHead(status, outHeaders);
            proxyRes.pipe(res);
        }
    });

    proxyReq.on('error', (err) => {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('代理请求失败：' + (err.message || err.code || ''));
    });

    proxyReq.end();
}

function videoProxyHandler(req, res) {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const rawTarget = parsed.searchParams.get('u');
    if (!rawTarget) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('缺少 u 参数');
        return;
    }

    let target;
    try {
        target = new URL(rawTarget);
    } catch {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('无效的目标地址');
        return;
    }

    if (target.protocol !== 'http:' && target.protocol !== 'https:') {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.end('仅支持 http/https');
        return;
    }

    requestOnce(target, req, res, 0);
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

// ===== 夸克网盘分享解析 =====
// 前端把「分享链接 / 提取码」发给 /quark，由 Node 侧换取 share_token、
// 列出目录、取下载直链，规避跨域与登录态问题（分享接口无需账号登录，仅需提取码）。
// action=list 返回目录 JSON；action=download 返回 { url } 直链，前端再用 /vproxy 转发播放
const QUARK_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const QUARK_BASE_HEADERS = {
    'User-Agent': QUARK_UA,
    'Referer': 'https://pan.quark.cn/',
    'Origin': 'https://pan.quark.cn',
    'Content-Type': 'application/json',
};
const QUARK_TOKEN_URL = 'https://drive-h.quark.cn/1/clouddrive/share/sharepage/token';
const QUARK_DETAIL_URL = 'https://drive-pc.quark.cn/1/clouddrive/share/sharepage/detail';
const QUARK_VIDEO_PREVIEW_URL = 'https://drive-pc.quark.cn/1/clouddrive/share/sharepage/video_preview';

// 换取 share_token：pwd_id 即分享链接 /s/ 后面的那串 ID
async function getShareToken(pwdId, passcode) {
    const res = await fetch(QUARK_TOKEN_URL, {
        method: 'POST',
        headers: QUARK_BASE_HEADERS,
        body: JSON.stringify({ pwd_id: pwdId, passcode: passcode || '', support_visit_limit_private_share: true }),
    });
    const json = await res.json();
    if (json.status !== 200 || json.code !== 0) {
        throw new Error(json.message || '换取 share_token 失败');
    }
    return json.data.stoken;
}

// 拉取分享目录，返回含 share_fid_token 的原始文件列表
async function fetchShareDetail(pwdId, stoken) {
    const params = new URLSearchParams({
        pwd_id: pwdId,
        stoken,
        pdir_fid: '0',
        _page: '1',
        _size: '50',
        _sort: 'file_type:asc,updated_at:desc',
    });
    const res = await fetch(QUARK_DETAIL_URL + '?' + params.toString(), { headers: QUARK_BASE_HEADERS });
    const json = await res.json();
    if (json.status !== 200 || json.code !== 0) {
        throw new Error(json.message || '列出文件失败');
    }
    return json.data?.list || [];
}

async function quarkHandler(req, res) {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const action = parsed.searchParams.get('action');
    // 前端传 share_id（即分享链接 /s/ 后的 ID），这里对应接口的 pwd_id
    const pwdId = parsed.searchParams.get('share_id');
    const passcode = parsed.searchParams.get('passcode') || '';

    if (!pwdId) {
        sendJson(res, 400, { error: '缺少 share_id 参数' });
        return;
    }

    try {
        if (action === 'list') {
            const stoken = await getShareToken(pwdId, passcode);
            const list = await fetchShareDetail(pwdId, stoken);
            sendJson(res, 200, {
                list: list.map((f) => ({
                    fid: f.fid,
                    name: f.file_name,
                    size: f.size,
                    type: f.file_type,
                })),
            });
            return;
        }

        if (action === 'download') {
            const fid = parsed.searchParams.get('fid');
            if (!fid) {
                sendJson(res, 400, { error: '缺少 fid 参数' });
                return;
            }
            const stoken = await getShareToken(pwdId, passcode);
            const list = await fetchShareDetail(pwdId, stoken);
            const file = list.find((f) => f.fid === fid);
            if (!file) {
                sendJson(res, 502, { error: '未找到该文件' });
                return;
            }
            const vpParams = new URLSearchParams({
                pwd_id: pwdId,
                stoken,
                fid: file.fid,
                fid_token: file.share_fid_token,
                is_share_preview: 'true',
            });
            const vpRes = await fetch(QUARK_VIDEO_PREVIEW_URL + '?' + vpParams.toString(), { headers: QUARK_BASE_HEADERS });
            const vpJson = await vpRes.json();
            if (vpJson.status !== 200 || vpJson.code !== 0) {
                sendJson(res, 502, { error: vpJson.message || '获取播放直链失败' });
                return;
            }
            const url = vpJson.data?.play_info?.url;
            if (!url) {
                sendJson(res, 502, { error: '接口未返回播放直链' });
                return;
            }
            sendJson(res, 200, {
                url,
                name: file.file_name,
                // 分享页对未登录用户只返回 2 分钟转码试看流：duration 为可播放时长，
                // full_duration 为完整视频时长，preview 标记用于前端提示
                duration: vpJson.data?.play_info?.duration,
                full_duration: vpJson.data?.duration,
                preview: true,
            });
            return;
        }

        sendJson(res, 400, { error: '未知 action，仅支持 list / download' });
    } catch (e) {
        sendJson(res, 502, { error: e.message || '夸克解析失败' });
    }
}

// ===== 影探4K 资源库代理 =====
// 把「影探4K.py」TVBox 爬虫移植到 Node，前端通过 /yt4k 访问。
// CMS 接口（cms.lyyytv.cn）提供分类/搜索/详情，播放地址用 lvdou+ 前缀 AES 加密；
// 解析接口（4kzj.lyyytv.cn）把网页地址换 m3u8、把 4K 直链换云盘直链，响应用 baidu.con/ 前缀 AES 加密。
// 全部请求由 Node 转发 + 解密，规避跨域、混合内容与加密逻辑在前端的重复实现。
const YT4K_CMS_HOST = 'http://cms.lyyytv.cn';
const YT4K_CMS_KEY = 'wP5bvxoc3yv7FoBQENFZuAF0EUYr4LTy';
const YT4K_PARSE_API = 'http://4kzj.lyyytv.cn/api/index?appid=10001&videoUrl=';
const YT4K_PARSE_FALLBACK_WEB = [9, 8, 7, 5];
const YT4K_PARSE_FALLBACK_4K = [10, 9, 8, 7, 6, 5];
const YT4K_PARSE_ROUNDS = 3;
const YT4K_PARSE_BACKOFF = 350;

// 解析/回源头：对齐 JS 的 PH，避免 gzip 花屏
const YT4K_API_HEADERS = { 'User-Agent': 'okhttp/4.12.0', 'Accept-Encoding': 'identity' };

const YT4K_DEC_PREFIX = 'https://baidu.con/';
const YT4K_MEDIA_RE = /\.(?:mp4|m3u8?|flv|avi|mkv|ts|mov|wmv|webm|m4v|mpd)$/i;
const YT4K_STREAM_RE = /\.(?:m3u8?|mpd)$/i;
const YT4K_4K_HOST_RE = /(?:^|\.)(?:ym4kjx|hd4kjx|sd4kjx|mm4kjx|mv4kjx|vk4kjx)\.lyyyt(?:v|w)\.cn$/i;

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

// AES-128-CBC 解密（自动去除 PKCS7 填充）
function aesCbcDecrypt(key, iv, data) {
    const decipher = crypto.createDecipheriv('aes-128-cbc', key, iv);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf-8');
}

// lvdou+ 前缀解密：CMS_KEY 前 16 位 key / 后 16 位 iv
function decryptLvdou(value) {
    const original = String(value || '').trim();
    if (!original.startsWith('lvdou+') || !YT4K_CMS_KEY) return original;
    try {
        const encrypted = Buffer.from(original.slice(6).replace(/\s+/g, ''), 'base64');
        if (!encrypted.length) return original;
        const key = Buffer.from(YT4K_CMS_KEY.slice(0, 16), 'utf-8');
        const iv = YT4K_CMS_KEY.length >= 32 ? Buffer.from(YT4K_CMS_KEY.slice(16, 32), 'utf-8') : key;
        const plain = aesCbcDecrypt(key, iv, encrypted);
        return plain.startsWith('http') ? plain : original;
    } catch {
        return original;
    }
}

function findUrl(obj) {
    if (obj && typeof obj === 'object') {
        for (const key of ['url', 'playUrl', 'link']) {
            const v = obj[key];
            if (v) return String(v).trim();
        }
        return findUrl(obj.data);
    }
    return '';
}

// 解析响应：JSON 包裹 → 取 url；baidu.con/ 前缀 → AES 解密出真实地址
function resolveParse(body) {
    let candidate = String(body || '').trim();
    if (!candidate) return '';
    if (candidate.startsWith('{')) {
        try {
            const found = findUrl(JSON.parse(candidate));
            if (found) candidate = found;
        } catch {
            /* ignore */
        }
    }
    if (candidate.startsWith(YT4K_DEC_PREFIX)) {
        const rest = candidate.slice(YT4K_DEC_PREFIX.length);
        if (rest.length <= 16) return '';
        const key = Buffer.from(rest.slice(0, 16), 'utf-8');
        try {
            const encrypted = Buffer.from(rest.slice(16), 'base64');
            const plain = aesCbcDecrypt(key, key, encrypted);
            return plain.startsWith('http') ? plain : '';
        } catch {
            return '';
        }
    }
    return candidate;
}

function isHttpUrl(value) {
    try {
        const p = new URL(String(value || ''));
        return p.protocol === 'http:' || p.protocol === 'https:';
    } catch {
        return false;
    }
}

function pathOf(url) {
    try {
        return new URL(url).pathname;
    } catch {
        return '';
    }
}

function isMediaUrl(url) {
    return isHttpUrl(url) && YT4K_MEDIA_RE.test(pathOf(url));
}

function isStreamUrl(url) {
    return isHttpUrl(url) && YT4K_STREAM_RE.test(pathOf(url));
}

function is4kSource(url) {
    if (!isHttpUrl(url)) return false;
    let host = '';
    try {
        host = (new URL(url).hostname || '').toLowerCase();
    } catch {
        /* ignore */
    }
    if (host && YT4K_4K_HOST_RE.test(host)) return true;
    // 主机名变了也能认：非 HLS 的直链媒体文件一律当 4K 片源
    return isMediaUrl(url) && !isStreamUrl(url);
}

// 调用解析接口换真实地址；失败按级联 pid 顺序降级重试
async function parseUrl(raw, parseIds) {
    if (!raw) return '';
    // 影探 CMS 把 /d/file/ 后哈希从 32 位加到 33 位，解析口只认 32 位，需裁回
    const norm = raw.replace(/(lyyyt(?:v|w)\.cn\/d\/file\/)[0-9a-fA-F]*([0-9a-fA-F]{32})(?=\/|$|\?)/, '$1$2');
    for (const pid of parseIds) {
        const target = YT4K_PARSE_API + encodeURIComponent(norm) + '&parsesId=' + pid;
        for (let round = 0; round < YT4K_PARSE_ROUNDS; round++) {
            if (round > 0) await sleep(round * YT4K_PARSE_BACKOFF);
            try {
                const res = await fetch(target, { headers: YT4K_API_HEADERS, signal: AbortSignal.timeout(30000) });
                if (res.status === 200) {
                    const body = await res.text();
                    if (body) {
                        const resolved = resolveParse(body);
                        if (resolved.startsWith('http')) return resolved;
                    }
                }
            } catch {
                /* 继续下一轮 */
            }
        }
    }
    return '';
}

function cmsQuery(path, params) {
    const qs = new URLSearchParams(params || {}).toString();
    return `${YT4K_CMS_HOST}/api.php/app/${path}?${qs}`;
}

async function cmsGet(path, params) {
    const res = await fetch(cmsQuery(path, params), { headers: YT4K_API_HEADERS, signal: AbortSignal.timeout(15000) });
    const json = await res.json().catch(() => ({}));
    if (json.code !== undefined) {
        const ok = Number(json.code) === 1 || Number(json.code) === 200;
        if (!ok) throw new Error('影探4K：CMS 请求失败');
    }
    return json;
}

// 解析 vod_play_url 单线路（# 分集、$ 分名称与地址）
function parseLineEpisodes(blob) {
    const episodes = [];
    for (const entry of String(blob || '').split('#')) {
        const sep = entry.indexOf('$');
        if (sep <= 0) continue;
        const name = entry.slice(0, sep).trim();
        const url = decryptLvdou(entry.slice(sep + 1).trim());
        if (!name || !url) continue;
        episodes.push({ name, url });
    }
    return episodes;
}

// 详情 → 干净结构：基础信息 + 线路（每条线路含剧集列表，地址已解密但未解析）
function buildDetail(data) {
    const vod = { ...data };
    delete vod.vod_url_with_player;
    delete vod.vod_play_url;
    delete vod.vod_play_from;

    const sources = [];
    const players = data.vod_url_with_player;
    if (Array.isArray(players) && players.length) {
        players.forEach((p, index) => {
            const episodes = parseLineEpisodes(p && p.url);
            if (episodes.length) {
                sources.push({ name: (p && (p.name || p.code)) || `线路${index + 1}`, episodes });
            }
        });
    }
    if (!sources.length) {
        const froms = String(data.vod_play_from || '').split('$$$');
        const blobs = String(data.vod_play_url || '').split('$$$');
        froms.forEach((name, index) => {
            const episodes = parseLineEpisodes(blobs[index]);
            if (episodes.length) {
                sources.push({ name: name.trim() || `线路${index + 1}`, episodes });
            }
        });
    }
    return { vod, sources };
}

// 播放地址分流：m3u8/mpd 直链原样出；4K 片源走 pid 换链；网页地址走解析出 m3u8
async function resolvePlay(raw) {
    const original = decryptLvdou(raw);
    if (!original) return '';

    if (isStreamUrl(original)) return original;
    if (is4kSource(original)) {
        const resolved = await parseUrl(original, YT4K_PARSE_FALLBACK_4K);
        return resolved || original;
    }
    if (isMediaUrl(original)) return original;
    return await parseUrl(original, YT4K_PARSE_FALLBACK_WEB);
}

async function yt4kHandler(req, res) {
    const parsed = new URL(req.url || '/', 'http://localhost');
    const action = parsed.searchParams.get('action');

    try {
        if (action === 'nav') {
            const data = await cmsGet('nav', { token: '' });
            const classes = (data.list || []).map((item) => ({
                id: item.type_id,
                name: item.type_name,
            })).filter((item) => item.id != null && item.name);
            sendJson(res, 200, { classes });
            return;
        }

        if (action === 'category') {
            const tid = parsed.searchParams.get('tid') || '';
            const pg = Math.max(1, parseInt(parsed.searchParams.get('pg') || '1', 10) || 1);
            if (!tid) {
                sendJson(res, 200, { list: [], page: pg, pagecount: 1, total: 0 });
                return;
            }
            const data = await cmsGet('video', { tid, pg: String(pg), limit: '18' });
            sendJson(res, 200, {
                list: (data.list || []).map((item) => ({
                    vod_id: item.vod_id,
                    name: item.vod_name,
                    pic: item.vod_pic,
                    remarks: item.vod_remarks,
                    score: item.vod_score,
                })),
                page: data.page || pg,
                pagecount: data.pagecount || 1,
                total: data.total || 0,
            });
            return;
        }

        if (action === 'search') {
            const text = (parsed.searchParams.get('text') || '').trim();
            const pg = Math.max(1, parseInt(parsed.searchParams.get('pg') || '1', 10) || 1);
            if (!text) {
                sendJson(res, 200, { list: [], total: 0 });
                return;
            }
            const data = await cmsGet('search', { text, pg: String(pg) });
            sendJson(res, 200, {
                list: (data.list || []).map((item) => ({
                    vod_id: item.vod_id,
                    name: item.vod_name,
                    pic: item.vod_pic,
                    remarks: item.vod_remarks,
                    score: item.vod_score,
                })),
                total: data.total || 0,
            });
            return;
        }

        if (action === 'detail') {
            const id = parsed.searchParams.get('id') || '';
            if (!id) {
                sendJson(res, 400, { error: '缺少 id 参数' });
                return;
            }
            const data = await cmsGet('video_detail', { id });
            const detail = data.data;
            if (!detail || typeof detail !== 'object') {
                sendJson(res, 502, { error: '未获取到详情' });
                return;
            }
            const { vod, sources } = buildDetail(detail);
            sendJson(res, 200, {
                vod: {
                    vod_id: vod.vod_id,
                    name: vod.vod_name,
                    pic: vod.vod_pic,
                    remarks: vod.vod_remarks,
                    score: vod.vod_score,
                    area: vod.vod_area,
                    year: vod.vod_year,
                    actor: vod.vod_actor,
                    director: vod.vod_director,
                    content: vod.vod_content,
                },
                sources,
            });
            return;
        }

        if (action === 'play') {
            const url = parsed.searchParams.get('url') || '';
            if (!url) {
                sendJson(res, 400, { error: '缺少 url 参数' });
                return;
            }
            const finalUrl = await resolvePlay(url);
            if (!finalUrl) {
                sendJson(res, 502, { error: '解析失败，可能源已失效' });
                return;
            }
            sendJson(res, 200, { url: finalUrl });
            return;
        }

        sendJson(res, 400, { error: '未知 action，支持 nav / category / search / detail / play' });
    } catch (e) {
        sendJson(res, 502, { error: e.message || '影探4K 请求失败' });
    }
}

// ===== 路由分发 =====
const routes = [
    { prefix: '/aiApi', handler: aiProxyHandler },
    { prefix: '/vproxy', handler: videoProxyHandler },
    { prefix: '/local-video', handler: localVideoHandler },
    { prefix: '/quark', handler: quarkHandler },
    { prefix: '/yt4k', handler: yt4kHandler },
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
