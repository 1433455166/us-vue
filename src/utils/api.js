import request from "./request";
// 获取小说三体 第一部 数据
export const getTrisomy = () => request.get("/lz-api/threeBody.one");

// 获取小说三体 数据
export const getThreeBodyData = (params) => request.post("/lz-api/threeBody", params);

// 获取小说 数据
export const getNovelData = (params) => request.post("/lz-api/getNovelData", params);
export const getNovelList = (params) => request.post("/lz-api/getNovelList", params);
export const getNovelChapterContent = (params) => request.post("/lz-api/getNovelChapterContent", params);
export const getNovelVolume = (params) => request.post("/lz-api/getNovelVolume", params);

// 剑来：分卷目录（novel.table，数据库接口）
export const getNovelTable = (params) => request.post("/lz-api/novel.table", params);
// 剑来：章节正文（novel.chapterInfo，数据库接口）
export const getNovelChapterInfo = (params) => request.post("/lz-api/novel.chapterInfo", params);

// 获取 每日弹窗 数据
export const getPopDaily = () => request.get("/lz-api/pop.daily");
export const getPopDailyV2 = () => request.get("/lz-api/pop.daily.v2");

// 用户登录 / 注册（邮箱验证码登录 + 密码登录）
export const sendLoginCode = (params) => request.post("/lz-api/auth.sendCode", params);
export const verifyLoginCode = (params) => request.post("/lz-api/auth.verifyCode", params);
export const registerUser = (params) => request.post("/lz-api/auth.register", params);
export const passwordLogin = (params) => request.post("/lz-api/auth.passwordLogin", params);

// java 接口测试
// export const javaTest = () => request.get("/api/db-test/connection");
// export const javaTest = () => request.get("/api/db-test/users-count");
export const javaTest = () => request.get("/api/users");
