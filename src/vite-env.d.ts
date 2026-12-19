/// <reference types="vite/client" />

interface ImportMetaEnv {
    /** 后端接口/WebSocket 地址，本地 192.168.31.39:731，线上 www.greedywolfpersonal.top:52772 */
    readonly VITE_ADDRESS: string;
    /** 后端协议（仅 dev server 代理使用）：http | https，默认 http */
    readonly VITE_PROTOCOL: string;
    /** 高德地图 JS API Key（Web端 JS API 类型） */
    readonly VITE_AMAP_KEY: string;
    /** 高德安全密钥（可选） */
    readonly VITE_AMAP_SECURITY_CODE: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}

interface Window {
    AMap?: any;
    _AMapSecurityConfig?: { securityJsCode: string };
}