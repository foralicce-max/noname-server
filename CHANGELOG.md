# 更新日志（CHANGELOG）

> **每次更新都要同步写入本文件和 [AGENT.md](AGENT.md)**，包括本地小修和文档更新。尚未发布的变更标明“未发布”。
> Windows 和安卓安装包见 [GitHub Releases](https://github.com/foralicce-max/noname-server/releases)。

---

## [v1.11.7-shousha.11](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.11) 联机建房修复（2027-01-01）

- 修复触屏选择模式后改用鼠标点红色「启」无反应的问题。联机菜单改用原生按钮，支持轻触、鼠标和键盘。未连接或建房超过 10 秒没有响应时会提示。
- 本地检查和 18 项测试通过。两个浏览器客户端分别验证对决 2v2 和 3v3，均能从建房进入选将。用 Windows 发布包中的应用文件在 Linux Electron 复测了 3v3 建房。Windows 和安卓真机回归待完成。
- 网页端已于 2027-01-02 UTC 从 `f632fef` 部署至 Cloud Run `noname-server-00021-8tn`（100% 流量）。复核 `/api/status` 返回 `clientReady: true`，`/favicon.ico` 返回 `204`，`/noname/room-seats.js` 返回 `200`，`startMenu.js` 已生效新补丁。
- Windows 便携版、安卓精简版和全量版均从 `2ae5d66` 构建并发布为 GitHub Latest，已逐一核对 SHA-256、版本、资源模式和修复代码。两个 APK 的证书指纹均与长期证书一致。
- 安卓 versionCode 11116，首次使用长期签名。**从 shousha.10 及更早版本迁移前请先导出并确认存档可用，再卸载旧包。**

## 安卓固定签名（2026-12-31，未发布新安装包）

- 后续安卓全量版和精简版共用一把长期密钥，构建时不再生成临时密钥。签名材料缺失或证书指纹不符会停止发布。
- 已配置 GitHub Actions Secrets，新增只构建验签、不覆盖附件的选项。已同步本地开发指南和交接规则。17 项测试与本地签名流程模拟通过。GitHub Actions [全量](https://github.com/foralicce-max/noname-server/actions/runs/52919944148) 和 [精简](https://github.com/foralicce-max/noname-server/actions/runs/52919938602) 实际构建验签成功，证书指纹一致，均跳过发布。
- 已发布的 shousha.10 保持原签名。首次换到固定签名版前请先导出存档，确认备份可用后再卸载旧版。

## [v1.11.7-shousha.10 正式版](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.10)（2026-12-31）

安卓全量版、安卓精简版和 Windows x64 便携版均从提交 [14fe672](https://github.com/foralicce-max/noname-server/commit/14fe672) 构建，已发布为 GitHub Latest。安卓 versionCode 为 11115，沿用临时签名。**升级前请先导出存档**，签名不一致时需卸载旧版。

- 构建前检查和 17 项测试通过。从发布页下载三个安装包，逐一核对 SHA-256、版本、资源模式和联机补丁。Windows 与安卓真机混合联机仍待验证。
- 网页端已于 2026-12-31 UTC 从 `14fe672` 部署至 Cloud Run `noname-server-00020-qn7`。复核 `/api/status` 返回 `clientReady: true`，`/favicon.ico` 返回 `204`，`/noname/room-seats.js` 返回 `200`。已同步下载入口、本地开发指南和交接记录。

### 十周年 UI 联机出牌

- 修复房主或客机有铁索连环却没有重铸按钮的问题。出牌阶段先点「重铸」，再选牌并确认。普通选目标连环仍按原规则结算。
- 手杀风格的重铸、确定、取消和结束出牌改用文字，避免图片没加载时按钮空白。修正联机重铸操作提示。
- 修复客机响应无懈可击时连续弹错的问题。反无懈时会显示原锦囊即将失效。
- 本地浏览器双端验证通过，网页、Windows 和安卓均已发布修复。

### 交接要求

- 在本地开发指南和工作规则中明确，每次更新完成后、回复用户前都要写交接。已核对联机选座记录，本次仅修改文档。

### 联机选座

- 联机等待房间可以点空位入座，满房时可申请换座，对方同意后交换。房主可依次点两名玩家的座位按钮直接调位，也能恢复随机开局。
- 2v2 选座后，1、4 号位为 A 队，2、3 号位为 B 队，1 号位先手。3v3 按奇偶位标记队伍。空位保留 AI 补位，没人选座时沿用原来的随机规则。
- 网页与 Windows 共用选座模块，安卓在打包时注入。

## 本地开发交接（文档更新）

- 新增 [本地开发指南](LOCAL_DEVELOPMENT.md)，核对三端的版本、资源安装、桌面设置保存、安卓签名及联机回归步骤。
- 更正网页默认扩展及原生端打包说明。未更新客户端安装包、签名或 Cloud Run 服务。

## [Windows v1.11.7-shousha.9](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.9) — 2026-12-29

- 修复「开始 → 联机」只有点击右侧文字才可编辑的问题。现在点击整行就能编辑昵称或大厅地址，支持保存与取消。
- 头像可按武将名或 ID 搜索，点击武将保存，切换字段不会误关菜单。升级后保留旧设置。
- Windows x64 便携包已发布，回下载校验通过。安卓继续使用 v1.11.7-shousha.8。

## Windows 与安卓 v1.11.7-shousha.8（Android versionCode 11114）

- 2026-12-29 已发布 [Windows 便携版、安卓全量版和安卓精简版](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.8)，三项 GitHub Actions 构建均成功。
- Windows 固定本地游戏地址，重启保留设置。首次升级尝试读取最近使用的旧存档，多次启动聚焦已有窗口。
- 两端同步顶栏、向导、开始菜单、长联机地址、选将座位和幻法正立绘回退修复，保留千幻聆音与安卓离线缓存。
- 安卓沿用临时签名。升级前请先导出存档，签名不同时需卸载旧版。

## 网页版（已部署 `noname-server-00019-82x` — 2026-12-29）

- 修复十周年 UI 顶栏角标重叠和新手向导按钮隐藏。将“启”移到模式列表下方，让联机大厅长地址换行，调整身份选将框以直接显示座位。
- 精简版常规武将立绘直接请求 CDN，减少一次重定向。v1.11.7 缺少幻法正立绘时使用普通法正原画。处理网页初始化与站点图标的两个 404（`/favicon.ico` 返回 `204`）。
- 本次仅修改网页服务（提交 `675a1a6`，部署 Cloud Run `noname-server-00019-82x`，`npm run check && npm test` **9/9 通过**，`/api/status` 返回 `clientReady: true`）。此前网页端已移除千幻聆音，离线包历史见下文。

## Android 离线版（`com.noname.shousha`）

### `v1.11.7-shousha.7`（`versionCode 11113`）— 2026-12-27
- **三包统一更新至最新版本**（安卓全量离线版 `noname-shousha-v1.11.7.apk`、安卓精简小包版 `noname-shousha-v1.11.7-core.apk`、Windows 电脑免安装便携版 `noname-shousha-v1.11.7-win-x64.zip`）：
  - 全量/精简构建工作流（[build-android.yml](.github/workflows/build-android.yml)、[build-desktop.yml](.github/workflows/build-desktop.yml)）统一改用 `setup:web` / `setup:web:full`，三包均内置 **`十周年UI`** 与 **`千幻聆音 4.16.1.10`**（不含商业皮肤包素材）。
  - 安卓端补齐 `千幻聆音` 支持：[scripts/build-android.sh](scripts/build-android.sh) 重命名 `.web-version` → `web-version` 避免被 `aapt2` 忽略；[LocalAssetServer.java](android/app/src/main/java/com/noname/shousha/LocalAssetServer.java) 自动启用 `千幻聆音`、解析 `qhly/` Spine 别名并屏蔽其向游戏 CDN 请求。
  - Windows 电脑版与网页端同步包含 `gzip` 压缩、`ETag`/`304` 协商缓存与联机房间点击修复。

### `v1.11.7-shousha.6`（`versionCode 11112`）— 2026-12-27
- **修复网页版与安卓版十周年 UI 联机房间点不进去的 bug**：
  - 根因：此前 `fc94747` 为防止空提示框遮挡「创建房间」弹窗，对 `#arena.decadeUI > .dialog.prompt` 全局设置了 `pointer-events: none;`，仅放行 `.button`/`button`/`a`/`input`。而联机房间列表 `ui.roombase`（`.dialog.prompt.fullwidth.fullheight.fixed.scroll1.scroll2.noupdate`）在初始化时同样被 `decadeUI` 加上了 `.prompt` 类，且房间条目为 `<div class="popup text pointerdiv">`，导致继承 `pointer-events: none` 后所有房间无法点击进入。
  - 修复：仅对 `#arena.decadeUI > .dialog.prompt:not(.fullheight)` 禁用点击穿透；显式恢复 `.dialog.fullwidth.fullheight.fixed.noupdate` 及其内部 `.pointerdiv` 房间条目的 `pointer-events: auto;`；将 `.menu-container.centermenu` 的 `z-index` 提至 `14`，确保高于对局框（`12`）与控制栏（`13`）。
  - 网页版（[src/http-handler.js](src/http-handler.js)）与安卓版（[LocalAssetServer.java](android/app/src/main/java/com/noname/shousha/LocalAssetServer.java)）已同步修复，并更新 [test/server.test.mjs](test/server.test.mjs) 断言。
  - 同一 Release 同时提供全量离线版（`noname-shousha-v1.11.7.apk`）、精简小包版（`noname-shousha-v1.11.7-core.apk`）与 Windows 电脑版（`noname-shousha-v1.11.7-win-x64.zip`）。
  - 新增 `desktop/`（Electron 免安装便携版，内置本地 `createAppServer` 复用全部网页端补丁与 `defaultHallUrl` 联机地址，支持 `F11` 全屏、`F5`/`Ctrl+R` 刷新）及 [.github/workflows/build-desktop.yml](.github/workflows/build-desktop.yml) 自动构建上传工作流。
  - 网页版 Cloud Run 已更新至修订 `noname-server-00007-b9x`。

### `v1.11.7-shousha.5`（`versionCode 11111`）— 2026-12-27
- **全量离线资源打包（`full` 模式）**：GitHub Actions 默认改为执行 `npm run setup:client:full`，将官方 `libnoname/noname` `v1.11.7` 全量武将立绘、卡牌贴图、背景图、语音音效与 `zziyoo/decadeUI` 全量皮肤、字体、骨骼动画完整打包进 APK，**首次断网安装打开即拥有完整贴图与音效，无需等待 CDN 下载**。
- **构建脚本大包优化**：[scripts/build-android.sh](scripts/build-android.sh) 支持 `ANDROID_MOVE_ASSETS=1`，在 `zipalign` 后自动清理 `unsigned.apk` 与临时 `assets/` 目录，大幅降低 CI 峰值磁盘占用。
- **Workflow 灵活模式**：[.github/workflows/build-android.yml](.github/workflows/build-android.yml) 新增 `workflow_dispatch` 参数 `mode`（默认 `full`，可选 `core` 精简版）。
- **版本记录规范**：新增本 `CHANGELOG.md`，并在 `AGENT.md` 中写入长期约定。

### `v1.11.7-shousha.4`（`versionCode 11110`）— 2026-12-27（`ba62a07`）
- **修复 `shouldInterceptRequest` 下贴图全部丢失**：Android WebView 不会自动跟随 `shouldInterceptRequest` 返回的 `302` 重定向。将 `redirectToCdn` 升级为 `proxyCdnWithCache`，在 [LocalAssetServer.java](android/app/src/main/java/com/noname/shousha/LocalAssetServer.java) 内通过 `HttpURLConnection` 代理拉取 jsDelivr CDN 资源并返回同源 `200 OK` `WebResourceResponse`。
- **新增持久化离线磁盘缓存**：以 SHA-256 为键原子缓存至应用 `getCacheDir()/cdn_cache/`（单文件上限 `12 MB`），首次联网加载过的贴图/字体/音频之后断网可直接读取。

### `v1.11.7-shousha.3`（`versionCode 11109`）— 2026-12-27（`b5e706a`）
- **根治打开 App 显示「无法连接 / 无法打开网页」**：彻底移除脆弱的本地 TCP `ServerSocket`（`http://127.0.0.1:28080/`），改为通过 `WebViewClient.shouldInterceptRequest()` 在进程内直接流式返回虚拟源 `https://noname.local/` 的资源与只读 FS API。
- **增强错误诊断**：[MainActivity.java](android/app/src/main/java/com/noname/shousha/MainActivity.java) 新增主框架 `onReceivedError` 弹窗（带「复制错误」按钮），便于真机反馈定位。
- 同步补齐 Android 端 `client-bridge.js` 动态背景的云雾漂移层。

### `v1.11.7-shousha.2`（`versionCode 11108`）— 2026-12-27（`3f307fc`）
- 修复 Android 14/15/16（小米/红米 HyperOS）启动闪退：调整 `WindowInsetsController` 调用时机到 `setContentView()` 之后并增加异常保护。
- 将 `LocalAssetServer` 初始化移至后台线程，增加带「复制错误」按钮的启动异常兜底弹窗。

### `v1.11.7-shousha`（`versionCode 11107`）— 2026-12-27（`cdc4013` / `70cb97c`）
- 首个独立离线版 Android APK，内置 `libnoname/noname` `v1.11.7` 核心包、`zziyoo/decadeUI` 手杀 UI 及联机地址桥接。
- 新增 GitHub Actions 自动构建并发布 Release 工作流。

---

## 网页版与联机服务端（`noname-server`）

- **`fix(web)`**（2026-12-27，修订 `noname-server-00018-r2h`）— **修复 `ce7060a` 引发的 `Export 'Promises' is not defined in module` 白屏启动崩溃**：
  - 根因：`ce7060a` 移除了 `noname/get/index.js` 中的 `import { Promises } from "./promises.js";` 并将 `promises = new Promises();` 替换为对象字面量，但未处理文件末尾的 `export { Get, Is, Promises, get, setGet };`，导致浏览器直接抛出 `SyntaxError` 白屏并连续弹窗。
  - 修复：在 `src/http-handler.js` 改为直接内联 `class Promises { zip() { return new Promise((resolve) => get.zip(resolve)); } }`，既断开循环导入，又保留 `new Promises()` 与 `export { Promises }`。
  - 验证：[test/server.test.mjs](test/server.test.mjs) **7/7 通过**，ESM 语法校验通过；浏览器实测线上 `https://noname-server-xwbycsdhia-uw.a.run.app/` 无 JS 报错，可正常进入联机大厅与 8 人身份模式。
- **`fix(web)`**（2026-12-27，修订 `noname-server-00017-hx8`）— **修复上游循环依赖导致的 `Cannot access 'Promises' before initialization` 报错**（该版本后续存在导出缺失回归，已由 `00018-r2h` 修复）：
  - 根因：`libnoname/noname` `v1.11.7` 中 `noname/get/index.js` 与 `noname/get/promises.js` 相互导入，浏览器模块评估顺序竞态时会触发 TDZ `ReferenceError`。
  - 修复：在 `src/http-handler.js` 拦截 `/noname/get/index.js`，移除对 `./promises.js` 的循环导入并直接内联 `promises = { zip() { return new Promise((resolve) => get.zip(resolve)); } };`。
  - [test/server.test.mjs](test/server.test.mjs) 已新增对应断言（**7/7 通过**）。
- **`fix(http)`**（2026-12-27，修订 `noname-server-00016-tlx`）— **阻止已删除/未知扩展 `302` 跳转游戏核心 CDN**：
  - 排查 Cloud Run 日志发现：客户端本地缓存仍引用已移除的 `千幻聆音` 时，`/extension/千幻聆音/info.json` 被 `redirectToCdn` 误重定向至 `cdn.jsdelivr.net`（增加等待超时）。
  - 修复：在 `src/http-handler.js` 中对非 `十周年UI` 的缺失 `extension/*` 直接返回 `404`（无重定向），并补充 [test/server.test.mjs](test/server.test.mjs) 断言（**7/7 通过**）。
- **`chore(web)`**（2026-12-27，修订 `noname-server-00015-976`）— **移除网页端 `千幻聆音`（减重 105 MB / 1,161 个文件）**：
  - 删除 `public/noname/extension/千幻聆音/`，从 `src/http-handler.js` 移除 `千幻聆音` 自动启用、`qhly/` 路径别名与 CDN 屏蔽逻辑，并将 `package.json` 的 `setup:web` / `setup:web:full` 改为默认不安装 `千幻聆音`（未改动 Android 工程）。
  - 线上验证：`/getFileList?dir=extension` 与 `/game/config.json` 仅保留 `["十周年UI"]`，部署耗时明显缩短。
  - [test/server.test.mjs](test/server.test.mjs) 移除对应 `QHLY` 用例（**7/7 通过**）。
- **`fix(web)`**（2026-12-27，修订 `noname-server-00014-sml`）— **修复 `decadeUI` `loader.js` 禁用缓存与偶发 `spine.js` 加载失败报错**：
  - 根因：`extension/十周年UI/src/core/loader.js` 动态加载每个脚本/样式都拼接 `&t=${Date.now()}`，导致每次刷新都强制绕过浏览器缓存重下 `spine.js`（`387 KB`）/ `laya.core.min.js` 等文件，且 `script.onerror` 无重试，跨境网络偶发抖动即弹出 `Failed to load script: extension/十周年UI/src/libs/spine.js`。
  - 修复：在 `src/http-handler.js` 中拦截并修补 `loader.js`，移除 `&t=${Date.now()}`（保留 `?v=${version}` 命中浏览器缓存），并在 `createScriptElement` 中增加最多 **2 次自动重试**（退避 `300ms` / `600ms`）。
  - [test/server.test.mjs](test/server.test.mjs) 已新增对应断言（**9/9 通过**）。
- **`perf(http)`**（2026-12-27，修订 `noname-server-00013-twt`）— **网页版进一步提速：Brotli 压缩 + `8 MiB` 压缩上限 + `512` 项缓存 + 动态 `ETag`/`304` + 7 天 `immutable`**：
  - `src/http-handler.js`：压缩上限从 `4 MiB` 提至 `8 MiB`（修复 `service-worker.js` `4.3 MB` 此前裸传未压缩的问题）；新增 **Brotli（`br`，质量 5）优先 + `gzip` 兜底**，压缩缓存由 `128` 项扩至 `512` 项（按 `${filePath}\0${enc}` 独立缓存）。
  - 为 `sendText()` 动态路由（`/`、`layout.css`、`client-bridge.js`、`config.json`）补齐内容弱 `ETag` 与 `304 Not Modified`；字体与 `node_modules/.pnpm/` 设为 `public, max-age=604800, immutable`（7 天免校验），媒体资源延至 7 天。
  - 线上实测（对比 `00010-z7g`）：`service-worker.js` `4.30 MB → 1.07 MB`（**-75.1%，省 3.23 MB**），`character/offline.js` `431 KB → 355 KB`（-17.8%），`character/xianding.js` `445 KB → 376 KB`（-15.6%），`千幻聆音/extension/content.js` `117 KB → 94 KB`（-19.3%），`layout.css` `5.2 KB → 4.8 KB`（-7.0%），`/` `4.5 KB → 4.1 KB`（二次协商 `304` `0 B`）。
  - [test/server.test.mjs](test/server.test.mjs) 新增第 9 个用例（**9/9 通过**）。
- **`perf(http)`**（2026-12-27，修订 `noname-server-00010-z7g`）— **新增 `gzip` 压缩与 `ETag`/`304` 协商缓存**：
  - `src/http-handler.js` 对文本静态资源（JS/CSS/HTML/JSON/SVG 等 ≥ 1 KB）自动启用 `gzip` 压缩（带 128 项内存缓存），支持弱 `ETag` / `If-None-Match` → `304 Not Modified`，并将 JS/CSS/字体缓存有效期由 `1h` 提升至 `24h`。
  - 线上实测：`index.html` 从 `30.6 KB` 降至 `4.5 KB`（-85%），`千幻聆音/extension/content.js` 从 `726.8 KB` 降至 `116.6 KB`（-84%），二次协商 `304` 为 `0 B` / `89 ms`。
- **`58de30f`**（2026-12-27）— **修复网页版 Cloud Run 部署白屏（`.pnpm/*/dist/` 404）**：
  - 根因：`cdc4013` 在 [.gcloudignore](.gcloudignore) 中加入了未锚定根目录的 `dist/`，导致修订 `noname-server-00007-b9x` 部署时 `gcloud` 递归忽略了 `public/noname/node_modules/.pnpm/*/node_modules/*/dist/`（`vue`、`dedent`、`pinyin-pro`、`codemirror`），造成网页端加载 404 且 `/vue` 回退至占位 stub，停留在空白粒子画布。
  - 修复：将 `.gcloudignore` 中的 `dist/` 改为 `/dist/` 仅排除仓库根目录，重新拉取客户端并部署 Cloud Run 修订 `noname-server-00008-pfj`。
  - 验证：`vue.esm-browser.js`、`/vue`、`dedent.js`、`pinyin-pro/dist/index.js` 及 `/api/status` 均恢复 `HTTP 200`，浏览器实测游戏界面与新手向导正常渲染。
- **`a40a4f5`** — 新增 `AGENT.md` 开发交接与项目记忆文档。
- **`45c8590`** — 升级 `/_server/client-bridge.js` 动态氛围背景（呼吸金光、流动云雾、上升流金星火、飘落暖色花瓣），并在 `layout.css` 补丁中锁定 `#noname-ambient-canvas` 定位。
- **`fc94747`** — 修复联机大厅点击「创建房间」后 `#arena.decadeUI > .dialog.prompt` 透明空容器遮挡按钮点击的问题，提升 `.menu-container.centermenu` `z-index: 12`。
- **`4f2c427`** — `scripts/fetch-client.mjs` 增加缓存 6 张官方默认背景图到本地（约 `2.7 MB`），并初次加入轻量动态微粒画布。
- **`b33dac5`** — 拦截 `decadeUI` `layout.css` 将 `background: rgb(60, 60, 60);` 改写为 `background-color:`，保留背景图显示；`/game/config.json` 补全 `image_background: "ol_bg"`。
- **`fde8028`** — 集成 `zziyoo/decadeUI`（手杀风格）作为网页版默认 UI，支持清单索引合并与 CDN 分流，`/game/config.json` 自动注入 `layout: "nova"`、`card_style: "default"`。
- **`bb747d0`** — 初始版本：官方协议 WebSocket 联机大厅（`src/noname-ws.js`）、网页端只读兼容层（`src/http-handler.js`）、`/panel` 状态面板、Docker/Caddy/Nginx 自部署套件、端到端测试及 Cloud Run 首次上线。
