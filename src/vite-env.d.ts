/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** 后端接口/WebSocket 地址，本地 192.168.31.39:731，线上 www.greedywolfpersonal.top:52772 */
    readonly VITE_ADDRESS: string;
    /** 后端协议（仅 dev server 代理使用）：http | https，默认 http */
    readonly VITE_PROTOCOL: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}