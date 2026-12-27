# AGENT.md — `noname-server` 开发交接与项目记忆

> 本文档供新对话的 AI 编程助手快速了解项目现状、关键约定、已知踩坑点与完整更新历史，避免重复探索。
>
> **重要范围提醒**：同项目下可能还挂载了另一个仓库 `arugy`（聊天应用），除非用户明确要求，**不要修改 `arugy`**。本项目的唯一目录为 `foralicce-max/noname-server`。

---

## 1. 项目概览

- **GitHub 仓库**：`https://github.com/foralicce-max/noname-server`（分支 `main`）
- **定位**：无名杀（`libnoname/noname` `v1.11.7`，GPL-3.0）网页版客户端 + 官方协议 WebSocket 联机大厅 + 默认**手杀（移动版）UI**（`zziyoo/decadeUI`，GPL-3.0）+ 独立离线 **Android APK** 一体化方案。
- **核心原则**：
  - Git 仓库保持轻量，**不提交** `node_modules/`、`public/noname/`、`dist/`、`android/build/`、`*.apk`、`*.keystore`、`.firebaserc`、`.env*`。
  - 每次新环境拉取后运行 `npm install && npm run setup:web` 即可还原运行环境。
  - 修改服务端逻辑后必须保持 `npm run check && npm test` 全部通过。
  - **版本更新记录约定（必须遵守）**：每次发布新版本或合入重要功能/修复，都**必须同步更新**仓库根目录的 `CHANGELOG.md` 以及本文档（`AGENT.md`）的第 5.3 / 第 7 节。

---

## 2. 在线服务与 Google Cloud 部署信息

- **Google Cloud 项目**：`zinc-vim-23zd3`（**Starter Tier** 免费沙盒，未绑定结算账号，无扣费风险）
- **区域**：`us-west1`（项目 canonical preferred region）
- **Cloud Run 服务名**：`noname-server`（重部署必须复用同一服务名与区域）
- **在线地址**：
  - 网页版无名杀（默认手杀 UI）：`https://noname-server-xwbycsdhia-uw.a.run.app/`
  - 联机状态与指引面板：`https://noname-server-xwbycsdhia-uw.a.run.app/panel`
  - 推荐联机地址：`wss://noname-server-xwbycsdhia-uw.a.run.app/ws`
  - 兼容根路径联机地址：`wss://noname-server-xwbycsdhia-uw.a.run.app`
- **Cloud Run 当前已知最新修订**：`noname-server-00010-z7g`
- **Starter Tier 部署约束（务必遵守）**：
  - 仓库根目录**不要**放 `Dockerfile`（Docker/Caddy/Nginx 自部署文件统一放在 `deploy/`，并由 `.gcloudignore` 排除）。
  - 不要执行 `gcloud services enable` 或 `gcloud builds submit`。
  - `.gcloudignore` 中的 `dist/` **必须**写成根锚点 `/dist/`，否则会递归过滤 `public/noname/node_modules/.pnpm/*/node_modules/*/dist/`（如 `vue`、`dedent`、`pinyin-pro`、`codemirror`），导致网页版白屏 404。
  - 部署前确保已执行 `npm install`（或 `bun install`）与 `npm run setup:web`（已有游戏可单独运行 `npm run setup:qhly`）（`.gcloudignore` 会保留 `node_modules/` 与 `public/noname/`，排除 `android/`、`desktop/`、`/dist/`、`deploy/`、`test/`、`scripts/`、`README.md`、`CHANGELOG.md`、`AGENT.md`）。
  - 必须使用以下核心参数：
    ```bash
    CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy noname-server \
      --project="zinc-vim-23zd3" --billing-project="zinc-vim-23zd3" \
      --source . --no-build --base-image=nodejs22 --run-upload \
      --region="us-west1" --allow-unauthenticated --max=1 \
      --no-cpu-boost --timeout=3600 \
      --labels=managed-by=antigravity --quiet
    ```
  - Token 认证模式下，`gcloud` 项目级命令需带 `--billing-project="zinc-vim-23zd3"`（`gcloud alpha express`、`gcloud projects`、`gcloud resource-manager tags bindings list` 除外）。
  - 若未来用户想绑免费短域名，可选如 `noname-lobby.cloud.run`、`wumingsha-ol.cloud.run`（需先经用户确认选择后再创建 `domain-mappings`）。

---

## 3. 目录结构与关键文件

```text
noname-server/
├── src/
│   ├── cli.js                 # 启动入口（读取 PORT，默认 8080；监听 localhost / K_SERVICE 下 0.0.0.0）
│   ├── config.js              # 环境变量加载（NONAME_VERSION / DEFAULT_UI_STYLE / DECADE_UI_REF / CDN 等）
│   ├── server.js              # HTTP + WebSocket 单端口复用与优雅关闭（含 closeIdleConnections）
│   ├── noname-ws.js           # 官方 libnoname/noname packages/server 联机大厅协议（25s 心跳，脱敏快照）
│   ├── http-handler.js        # 静态资源、只读 FS API、CDN 302 分流、client-bridge、config.json 与 layout.css 补丁
│   └── panel/                 # /panel 实时状态与连接指引页面（index.html / styles.css / app.js）
├── scripts/
│   ├── fetch-client.mjs       # 拉取 libnoname/noname Releases + core 模式下缓存 6 张默认背景图到本地
│   ├── fetch-decadeui.mjs     # 拉取 zziyoo/decadeUI（固定 SHA）+ 生成 .decadeui-manifest.json 清单
│   └── build-android.sh       # 使用 aapt2/javac/d8/zipalign/apksigner 离线构建并签名 APK
├── android/                   # 独立离线 Android WebView 壳工程（com.noname.shousha）
│   └── app/src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/noname/shousha/
│       │   ├── MainActivity.java      # 横屏全屏 WebView、shouldInterceptRequest 进程内加载、原生 JS 弹窗、加载错误弹窗兜底
│       │   └── LocalAssetServer.java  # 进程内 WebResourceResponse 资源与只读 FS API 处理器（无 TCP 端口，纯离线单机 + 联机）
│       └── res/                       # 字符串、全屏主题与生成的应用图标
├── desktop/                   # Windows 电脑版 Electron 免安装便携壳（复用 src/server.js，支持 defaultHallUrl）
│   ├── main.js
│   └── package.json
├── deploy/                    # 自部署套件（Dockerfile / docker-compose.yml / Caddyfile / nginx.conf / .env.example）
├── .github/workflows/
│   ├── build-android.yml      # GitHub Actions 自动构建并发布 Android APK 到 Releases
│   └── build-desktop.yml      # GitHub Actions 自动构建并发布 Windows x64 电脑版到同版本 Release
├── test/server.test.mjs       # Node 内置 node:test 端到端测试（6 个用例）
├── package.json
├── README.md
└── AGENT.md                   # 本文档
```

---

## 4. 上游依赖与固定版本

- **游戏本体**：`libnoname/noname` `v1.11.7`（`noname.core.zip` ≈ 39 MiB，核心图音走 `https://cdn.jsdelivr.net/gh/libnoname/noname@v1.11.7/apps/core`）
- **本地缓存背景图（core 模式，约 2.7 MB）**：`ol_bg.jpg`、`shengshi_bg.jpg`、`taoyuan_bg.jpg`、`xinsha_bg.jpg`、`zhanhuo_bg.jpg`、`zhulin_bg.jpg`
- **UI 扩展**：`zziyoo/decadeUI`（版本 `1.6.0`，`minNonameVersion: "1.11.7"`，固定 commit `31182847b16f820ab1cb738feeb0957459e5c99e`）
  - `core` 模式下本地保留脚本、样式、数据及 `assets/animation/`（Spine WebGL 同源避免跨域污染），总计约 `111M`（含背景图）。
  - 其余图音、卡牌皮肤与字体通过 `.decadeui-manifest.json` 索引，查询接口合并本地与清单，访问文件时 `302` 跳转 `https://cdn.jsdelivr.net/gh/zziyoo/decadeUI@31182847b16f820ab1cb738feeb0957459e5c99e`。
- **注意**：上游 `zziyoo/decadeUI` 官方仓库**不包含** `assets/dynamic/` 商业动皮骨骼素材（如 `曹金玉-瓷语青花`、`赵襄-月痕芳影`），菜单里仅预留配置项。如用户自行提供 `.skel`/`.atlas`/`.png`，可接入 `assets/dynamic/<武将>/<皮肤>/`。

---

## 5. 关键补丁与已踩坑点（改动前必读）

### 5.1 网页端兼容性修复（`src/http-handler.js` & `LocalAssetServer.java` 需保持同步！）
1. **`GET /vue` 与 `/vue/*`**：构建版 `index.html` 含 `<script type="module" crossorigin src="vue">`，浏览器不对其应用 importmap，必须拦截并返回 `node_modules/.pnpm/vue@.../node_modules/vue/dist/vue.esm-browser.js`（回退 `game/vue.esm-browser.js`）。
2. **`GET /jit-test.ts`**：内置 ServiceWorker 仅在 `localhost`/`127.0.0.1`/`10.0.2.2` 拦截转译，公网 HTTPS 域名下必须拦截并返回合法 JS `export const text = "ts文件导入成功";`。
3. **`.pnpm` 路径**：静态服务必须放行 `node_modules/.pnpm/`，同时在 `new URL()` 标准化**之前**拦截 `..`、`\`、`\0` 与其他隐藏文件（返回 `403`）。
4. **只读文件系统接口**：实现 `/checkFile`、`/checkDir`、`/getFileList`、`/readFile`、`/readFileAsText`（并合并 `.decadeui-manifest.json` 虚拟索引）；`/writeFile`、`/removeFile`、`/createDir`、`/removeDir` 一律返回 HTTP `403`。
5. **`/game/config.json` 默认值注入**：
   - `layout: "nova"`（消除「十周年UI提醒您，请使用<新版>布局」弹窗）
   - `card_style: "default"`（消除 `/theme/style/card` MIME 报错）
   - `image_background: "ol_bg"`（当原本缺失或为 `"default"` 时）
   - `extension_auto_import: true`（确保老访客刷新也能自动导入启用 `十周年UI`）
   - `extensions` 包含 `"十周年UI"`
   - `extension_十周年UI_enable: true`
   - `extension_十周年UI_newDecadeStyle: "off"`（`off` = **手杀/移动版**；`on` = 十周年；共 7 套风格）
   - `extension_十周年UI_chupaizhishi: "shousha"`
   - `extension_十周年UI_aloneEquip: true`
   - `extension_十周年UI_welcomeVersion: <info.json version>`（跳过首次更新弹窗）
6. **`/extension/十周年UI/src/styles/layout.css` 补丁**（`Cache-Control: no-cache`）：
   - 将 `html { background: rgb(60, 60, 60); }` 改为 `background-color: rgb(60, 60, 60);`——否则简写属性会覆盖 `theme/simple/style.css` 的 `background-image: url("../../image/background/ol_bg.jpg")`，导致全屏纯深灰。
   - 对 `#arena.decadeUI > .dialog.prompt` 及其 `.content-container`/`.content` 设置 `pointer-events: none;`（内部真实 `.button`/`button`/`a`/`input` 保留 `pointer-events: auto;`），并将 `.menu-container.centermenu` 的 `z-index` 提至 `12`——修复联机大厅点击「创建房间」后空提示层拦截弹窗内所有按钮点击的 bug。
   - 锁定 `#noname-ambient-canvas` 为 `position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; pointer-events: none !important; z-index: 0 !important;`。
7. **`/_server/client-bridge.js`**：
   - 自动将 `lib.hallURL` 设为当前服务器 WebSocket 地址（Android 端设为 `wss://noname-server-xwbycsdhia-uw.a.run.app/ws`）。
   - 挂载轻量 `<canvas id="noname-ambient-canvas">` 动态氛围层（呼吸金光 + 流动云雾 + 上升星火 + 飘落暖色花瓣）；尊重 `prefers-reduced-motion: reduce`，切后台暂停，可通过 `localStorage.setItem("noname_server_ambient_bg", "off")` 关闭。

### 5.2 联机规则提醒
- 服务端同时接受 `/ws`、`/ws/` 与 `/` 的 WebSocket 升级连接，默认 `25s` 心跳保活。
- 原版无名杀支持**空位自动 AI 机器人补位**（房主点击空位可禁用/启用座位），但默认**开局至少需要 2 名真人玩家**（房主 + 1 客机）才能点「开始游戏」。
- 安卓 / iOS / PC 原版客户端各自控制本地 UI，但可与本网页版 **100% 互通联机**。

### 5.3 Android 离线 APK 打包踩坑点

- 千幻聆音适配（`v1.11.7-shousha.7`）：Android `LocalAssetServer.java` 与 Windows Electron 内置服务均已兼容该只读适配（`setup:web` / `setup:web:full`），自动启用并解析 `qhly/` Spine 别名。
- **包名与版本**：`com.noname.shousha`，当前 `versionCode="11113"`、`versionName="1.11.7-shousha.7"`（`minSdk 24`，`targetSdk 35`，`sensorLandscape`，Actions 默认打包 `full` 全量离线资源 + `千幻聆音`）。
- **`aapt2` 会静默跳过以 `.` 开头的文件/目录**：`scripts/build-android.sh` 在拷贝到 `assets/www/` 时必须重命名：
  - `node_modules/.pnpm` → `node_modules/_pnpm`
  - `.decadeui-manifest.json` → `decadeui-manifest.json`
  - `.web-version` → `web-version`
  - `.noname-bundle.json` → `noname-bundle.json`
  `LocalAssetServer.java` 会把请求路径中的 `node_modules/.pnpm` 透明映射回 `node_modules/_pnpm`。
- **Android 启动「无法连接」与「贴图丢失」根治（`v1.11.7-shousha.3` / `.4`）**：
  - 早期通过本地 TCP `ServerSocket` 加载 `http://127.0.0.1:28080/` 在部分 HyperOS / IPv6 `::1` 回环 / VPN 代理设备上会出现 `ERR_CONNECTION_REFUSED`（无法连接）。
  - `v1.11.7-shousha.3` 改为 **进程内 `WebViewClient.shouldInterceptRequest()`**（虚拟源 `https://noname.local/`），彻底消除无法连接，但 WebView 不会自动跟随 `shouldInterceptRequest` 返回的 `302` 重定向，导致未打包进 APK 的 CDN 贴图（武将/卡牌/UI 皮肤/字体/音频）无法加载。
  - `v1.11.7-shousha.4` 将 `redirectToCdn` 升级为 **`proxyCdnWithCache`**：在 `LocalAssetServer` 内用 `HttpURLConnection` 代理拉取 jsDelivr CDN 资源并返回标准 `200 OK` `WebResourceResponse`（同源无跨域），同时以 SHA-256 为键原子缓存到 `getCacheDir()/cdn_cache/`，首次联网加载后即可永久离线使用。
  - `MainActivity.java` 同时保留了 `onReceivedError`（主框架）与启动异常弹窗（带「复制错误」按钮），便于真机反馈定位。
- **Android 14/15/16（小米/红米 HyperOS）启动闪退修复**：
  - 必须在 `setContentView()` **之后**（`root.post(...)` 中）再调用 `getWindow().getInsetsController()`，且用 `try/catch (Throwable)` 保护。
  - `LocalAssetServer` 的清单解析在**后台线程**执行，避免主线程阻塞。
- **Release 发布方式**：当前开发沙盒代理直传 `uploads.github.com` 会返回 `401`，项目单文件附件上限 `8 MiB`，因此 APK 统一通过 **GitHub Actions**（`.github/workflows/build-android.yml`）构建并上传到 GitHub Releases。注意每次 Actions 构建会生成新的临时签名密钥，用户安装新版前若签名不同需先卸载旧版。

---

## 6. 常用命令

```bash
# 安装依赖与拉取资源（核心包 + 6 张默认背景图 + 手杀 UI 精简核心）
npm install
npm run setup:client

# 仅更新 UI 扩展 / 全量离线包
npm run setup:ui
npm run setup:client:full

# 本地启动 / 语法检查 / 集成测试
npm start
npm run check
npm test

# 本地构建并签名 Android APK（输出到 dist/noname-shousha-v1.11.7.apk）
npm run build:android

# 触发 GitHub Actions 发布新 APK
gh workflow run build-android.yml --repo foralicce-max/noname-server --ref main
```

---

## 7. 更新历史（按时间倒序）

- 网页版（待部署）接入千幻聆音 4.16.1.10，安装器位于 `scripts/fetch-qhly.mjs`。保留 Cloud Run 根锚点 `/dist/`。

### GitHub Releases（Android 离线版 + Windows 电脑版，完整记录见 [CHANGELOG.md](CHANGELOG.md)）
- **`v1.11.7-shousha.7`**（Latest，`2026-12-27`）：三包统一更新（安卓全量离线版、安卓精简小包版、Windows 便携版），全部内置 `十周年UI` 与 `千幻聆音 4.16.1.10`，同步包含联机房间点击修复与 `gzip`/`ETag` 优化；Android `LocalAssetServer.java` 补齐 `千幻聆音` 自动启用与 `qhly/` Spine 别名映射。
- **`v1.11.7-shousha.6`**（`2026-12-27`）：修复网页版与安卓版 `十周年UI` 联机房间列表点不进去的 bug（`#arena.decadeUI > .dialog.prompt` 仅针对 `:not(.fullheight)` 生效，显式放行 `.dialog.fullwidth.fullheight.fixed.noupdate` 及其内部 `.pointerdiv` 房间条目点击，并将 `.menu-container.centermenu` `z-index` 提至 `14`）。
- **`v1.11.7-shousha.5`**（`2026-12-27`）：改为默认 `full` 全量离线资源模式，完整内置无名杀 `v1.11.7` 全部武将立绘、卡牌贴图、背景图、语音音效与手杀 UI 皮肤/字体/骨骼动画；首次断网打开即带完整贴图与音效；新增 `CHANGELOG.md` 统一记录版本更新。
- **`v1.11.7-shousha.4`**（`2026-12-27`）：修复 `shouldInterceptRequest` 不跟随 `302` 重定向导致贴图全部丢失的问题，改为 `proxyCdnWithCache` 代理拉取并原子缓存至本地磁盘（首次联网加载后永久离线可用）。
- **`v1.11.7-shousha.3`**（`2026-12-27`）：彻底移除 TCP `ServerSocket`，改用进程内 `WebViewClient.shouldInterceptRequest()`（虚拟源 `https://noname.local/`），根治启动显示「无法连接」。
- **`v1.11.7-shousha.2`**（`2026-12-27`）：修复 Android 14/15/16（红米 Note 17 Pro / HyperOS）启动闪退，将 `LocalAssetServer` 移至后台线程，增加带「复制错误」按钮的启动异常兜底弹窗。
- **`v1.11.7-shousha`**（`2026-12-27`）：首个独立离线版 APK（约 56 MB，1,648 个资源文件，v2/v3 签名）。

### Git 提交历史
- `58de30f` — `fix(deploy): anchor /dist/ in .gcloudignore so .pnpm dist assets are uploaded to Cloud Run`
  - 将 `.gcloudignore` 中的 `dist/` 改为根锚点 `/dist/`，避免递归过滤 `public/noname/node_modules/.pnpm/*/node_modules/*/dist/`（`vue`、`dedent`、`pinyin-pro`、`codemirror`）；重新部署 Cloud Run 修订 `noname-server-00008-pfj`，修复网页版白屏 404。
- `ba62a07` — `fix(android): proxy and cache CDN assets as 200 OK instead of 302 in shouldInterceptRequest`
  - 将 `redirectToCdn` 升级为 `proxyCdnWithCache`（`HttpURLConnection` + SHA-256 本地缓存目录），解决贴图缺失。
- `b5e706a` — `fix(android): serve offline assets in-process via shouldInterceptRequest to fix connection refused`
  - 移除 `ServerSocket`，改用进程内拦截加载虚拟源 `https://noname.local/`，新增主框架 `onReceivedError` 弹窗。
- `a40a4f5` — `docs: add AGENT.md handoff and update history`
- `3f307fc` — `fix(android): prevent launch crash on Android 14/15/16 HyperOS and add visible crash dialog`
  - 修复 `MainActivity.java` 窗口初始化顺序与主线程绑定端口问题，`LocalAssetServer.java` 改用 `getLoopbackAddress()`，`versionCode` 升至 `11108` / `v1.11.7-shousha.2`，同步更新 Actions Release tag。
- `70cb97c` — `ci: add GitHub Actions workflow to build and release Android APK`
  - 新增 `.github/workflows/build-android.yml`，自动构建签名 APK 并发布至 GitHub Releases。
- `cdc4013` — `feat: add standalone offline Android APK build with Shousha UI`
  - 新增 `android/` 工程（`MainActivity.java`、`LocalAssetServer.java`、Manifest、图标、主题）与 `scripts/build-android.sh`，`package.json` 增加 `build:android`，更新 `.gitignore` / `.gcloudignore`。
- `45c8590` — `feat: upgrade ambient dynamic wallpaper with aura, mist, embers, and petals`
  - 升级 `/_server/client-bridge.js` 动态氛围背景（呼吸金光、流动云雾、上升流金星火、飘落暖色花瓣），并在 `layout.css` 补丁中锁定 `#noname-ambient-canvas` 定位。
- `fc94747` — `fix: prevent empty decadeUI prompt overlay from blocking online room-creation clicks`
  - 修复联机建房弹窗被 `#arena.decadeUI > .dialog.prompt` 透明空容器遮挡无法点击的问题，提升 `.menu-container.centermenu` `z-index: 12`；补充测试并经浏览器实机验证可正常建房。
- `4f2c427` — `feat: cache default backgrounds locally and add ambient animated particle canvas`
  - `scripts/fetch-client.mjs` 增加缓存 6 张官方背景图（2.7 MB）到本地，并在 `client-bridge.js` 初次加入轻量微粒画布。
- `b33dac5` — `fix: preserve background-image under decadeUI layout.css`
  - 拦截 `layout.css` 将 `background: rgb(60, 60, 60);` 改写为 `background-color:`，并在 `/game/config.json` 补全 `image_background: "ol_bg"`。
- `fde8028` — `feat: integrate Shousha UI (zziyoo/decadeUI) as default web client theme`
  - 新增 `scripts/fetch-decadeui.mjs` 与清单索引合并路由，`/game/config.json` 注入手杀默认配置（含 `layout: "nova"`、`card_style: "default"`），状态面板显示 `默认界面：手杀风格`，同步更新 Docker 配置与 README。
- `bb747d0` — `feat: initial noname-server web client and multiplayer lobby`
  - 初始化仓库：`src/noname-ws.js` 官方联机协议服务、`src/http-handler.js` 网页端兼容层、`/panel` 状态面板、`scripts/fetch-client.mjs`、`deploy/` 自部署套件、`test/server.test.mjs`；首次上线 Cloud Run。

---

## 8. 后续可继续优化的方向（待用户确认）

- 若用户反馈红米 Note 17 Pro 在 `v1.11.7-shousha.2` 上仍有异常，根据弹窗复制的错误栈修复。
- 可按需为网页版/安卓版单独放大**开局选将框**（`#arena.choose-character > .dialog`），不影响对局座位与手牌大小。
- 可按需修改联机端允许 **1 名真人房主直接开局带 AI 机器人**（绕过原版「至少两名玩家」检查）。
- 可按需为 Cloud Run 绑定免费 `<subdomain>.cloud.run` 短域名。
- 可将 Android 签名密钥改为 GitHub Actions Secret 持久化，避免每次重装需卸载旧版。
- 若用户自备动皮骨骼文件（`.skel`/`.atlas`/`.png`），可接入 `十周年UI` 的 `assets/dynamic/` 动态背景菜单。
