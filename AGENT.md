# AGENT.md — `noname-server` 开发交接与项目记忆

> **本地接手入口**　先读 [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md)。用户在本地开发，Cloud Run 由用户自行部署。交接覆盖源码、测试、GitHub 与文档，按任务需要发布客户端。
>
> 本文档供新对话的 AI 编程助手快速了解项目现状、关键约定、已知踩坑点、本次对话结论与完整更新历史，避免重复探索。
>
> **重要范围提醒**：同项目下可能还挂载了另一个仓库 `arugy`（聊天应用），除非用户明确要求，**不要修改 `arugy`**。本项目的唯一目录为 `foralicce-max/noname-server`。

---

## Agent 行为硬约束（最高优先级）

1. **禁止擅自升级流程或安全门槛**：除非用户明确要求，否则不要把现有的签名、构建、测试、CI/CD 或发布流程改成“更严格 / 必须手动配置”的模式。
2. **禁止过度设计与自我加戏**：只完成用户明确要求的改动；不要顺手重构无关配置、新增阻断性检查、拆分额外的包名/环境或擅自引入新流程。
3. **遇阻先问，不擅自改方案**：发现环境限制、缺失配置或潜在风险时，**先简明说明现状、影响和可选方案，等用户拍板后再改**；不要自作主张改掉流程然后留一堆交接文档。
4. **用户明确要求安卓不再用临时签名**。全量和精简包共用同一把长期密钥，禁止重新生成或回退到临时签名。密钥、密码缺失或证书不符时停止签名，先找回原密钥。其他构建与发布流程沿用现有方式。
5. **用户明确要求每次更新都写交接**。每次完成更新后、回复用户前，必须同步写入 `AGENT.md` 第 7 节和 `CHANGELOG.md`。包括仅本地的修改、小修、配置、文档、构建、发布和部署，不等提交或发版。记录改了什么、验证结果、发布状态和未完成事项。修订号或待办有变化时同步更新对应章节。

> 执行口径：严格按本文件约束执行，只做用户明确要求的事，沿用现有构建和发布流程，不要擅自加门槛或改签名/CI 策略；有风险或需要取舍的地方先问用户。

---

## 1. 项目概览

- **GitHub 仓库**：`https://github.com/foralicce-max/noname-server`（分支 `main`）
- **定位**：无名杀（`libnoname/noname` `v1.11.7`，GPL-3.0）网页版客户端 + 官方协议 WebSocket 联机大厅 + 默认**手杀（移动版）UI**（`zziyoo/decadeUI`，GPL-3.0）+ 原生客户端内置**千幻聆音 `4.16.1.10`**（换肤 UI 框架，不含商业皮肤包）+ 独立离线 **Android APK** + **Windows 电脑免安装便携版（Electron）** 一体化方案。
- **核心原则**：
  - Git 仓库保持轻量，**不提交** `node_modules/`、`public/noname/`、`dist/`、`android/build/`、`*.apk`、`*.keystore`、`.firebaserc`、`.env*`。
  - 每次新环境拉取后运行 `npm install && npm run setup:web` 即可还原运行环境（全量包用 `npm run setup:web:full`）。
  - 修改服务端逻辑后必须保持 `npm run check && npm test` 全部通过（当前 **18/18** 用例）。
  - **更新记录**按上方第 5 条执行。涉及安卓打包时同时核对第 5.3 节。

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
- **Cloud Run 当前最新修订**：`noname-server-00021-8tn`（基于 `f632fef`，含 `v1.11.7-shousha.11` 联机建房「启」原生按钮触屏/鼠标/键盘修复及超时提示；`npm run check && npm test` **18/18 通过**；线上 `/api/status` 返回 `clientReady: true`，`/favicon.ico` `204`，`/noname/room-seats.js` `200`，`startMenu.js` 已生效新补丁）
  - 历史压缩实测（含旧版千幻资源）：`service-worker.js` `4.30 MB → 1.07 MB`（-75.1%），`character/offline.js` `431 KB → 355 KB`（`br`），`千幻聆音/extension/content.js` `726.8 KB → 94.1 KB`（-87%），`/` 二次协商 `304` `0 B`。
- **注意**：`/healthz` 在 Cloud Run 线上可能被平台保留路径拦截返回 `404`，线上存活检查请用 `/api/status`。
- **Starter Tier 部署约束（务必遵守）**：
  - 仓库根目录**不要**放 `Dockerfile`（Docker/Caddy/Nginx 自部署文件统一放在 `deploy/`，并由 `.gcloudignore` 排除）。
  - 不要执行 `gcloud services enable` 或 `gcloud builds submit`。
  - `.gcloudignore` 中的 `dist/` **必须**写成根锚点 `/dist/`，否则会递归过滤 `public/noname/node_modules/.pnpm/*/node_modules/*/dist/`（如 `vue`、`dedent`、`pinyin-pro`、`codemirror`），导致网页版白屏 404。
  - 部署前确保已执行 `npm install` 与 `npm run setup:web`（默认网页不装千幻聆音）。`.gcloudignore` 会保留 `node_modules/` 与 `public/noname/`，排除 `android/`、`desktop/`、`/dist/`、`deploy/`、`test/`、`scripts/`、`README.md`、`CHANGELOG.md`、`AGENT.md`。
  - 部署命令：
    ```bash
    CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy noname-server \
      --project="zinc-vim-23zd3" --billing-project="zinc-vim-23zd3" \
      --source . --no-build --base-image=nodejs22 --run-upload \
      --region="us-west1" --allow-unauthenticated --max=1 \
      --no-cpu-boost --timeout=3600 \
      --labels=managed-by=antigravity --quiet
    ```
  - Token 认证模式下，`gcloud` 项目级命令需带 `--billing-project="zinc-vim-23zd3"`。

---

## 3. 目录结构与关键文件

```text
noname-server/
├── src/
│   ├── cli.js                 # 启动入口（读取 PORT，默认 8080；监听 localhost / K_SERVICE 下 0.0.0.0）
│   ├── config.js              # 环境变量加载（NONAME_VERSION / DEFAULT_UI_STYLE / DECADE_UI_REF / DEFAULT_HALL_URL / CDN 等）
│   ├── server.js              # HTTP + WebSocket 单端口复用与优雅关闭（含 closeIdleConnections）
│   ├── noname-ws.js           # 官方 libnoname/noname packages/server 联机大厅协议（25s 心跳，脱敏快照）
│   ├── http-handler.js        # 静态资源、压缩、只读 FS API、CDN 分流和运行时补丁
│   ├── client-patches.js      # 共享加载器重试、Promises 修复、联机选座和十周年 UI 操作补丁
│   ├── room-seats.js / .css   # 等候区选座、换座申请和开局座次映射
│   ├── web-layout.css         # 网页、桌面和安卓复用的界面修复
│   └── panel/                 # /panel 实时状态与连接指引页面（index.html / styles.css / app.js）
├── scripts/
│   ├── fetch-client.mjs       # 拉取 libnoname/noname Releases + core 模式下缓存 6 张默认背景图到本地
│   ├── fetch-decadeui.mjs     # 拉取 zziyoo/decadeUI（固定 SHA）+ 生成 .decadeui-manifest.json 清单
│   ├── fetch-qhly.mjs         # 拉取 dragonJadeRan/qianhuan_mine (4.16.1.10) 并适配浏览器只读接口与异步 useSkill
│   ├── prepare-desktop.mjs    # 桌面暂存目录的扩展配置、联机编辑器、菜单版本
│   ├── prepare-android.mjs    # APK 暂存目录的脚本与样式补丁
│   ├── extract-zip.mjs        # 通用解压辅助脚本
│   ├── build-android.sh       # 构建 APK，默认调用签名脚本，CI 用 --prepare-only 分离构建步骤
│   └── sign-android.sh        # 全量和精简共用长期签名，核对证书 SHA-256
├── android/                   # 独立离线 Android WebView 壳工程（com.noname.shousha）
│   └── app/src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/noname/shousha/
│       │   ├── MainActivity.java      # 横屏全屏 WebView、shouldInterceptRequest 进程内加载、原生 JS 弹窗、加载错误弹窗兜底
│       │   └── LocalAssetServer.java  # 进程内 WebResourceResponse + proxyCdnWithCache 离线缓存 + 千幻聆音支持
│       └── res/                       # 字符串、全屏主题与生成的应用图标
├── desktop/                   # Windows 电脑版 Electron 免安装便携壳（复用 src/server.js，支持 defaultHallUrl）
│   ├── main.js                # 内置 127.0.0.1 服务，复用用户配置目录记录的端口，F11 全屏，F5/Ctrl+R 刷新
│   ├── profile.js             # 本地服务端口复用与旧存档查找
│   ├── connect-settings.*     # Windows 联机设置编辑器
│   └── package.json
├── deploy/                    # 自部署套件（Dockerfile / docker-compose.yml / Caddyfile / nginx.conf / .env.example）
├── .github/workflows/
│   ├── build-android.yml      # GitHub Actions 构建并发布 Android APK（full/core）到 Releases
│   └── build-desktop.yml      # GitHub Actions 构建并发布 Windows x64 便携版到指定版本 Release
├── test/                      # server、profile 与 room-seats 共 18 个用例
├── package.json
├── CHANGELOG.md               # 版本更新记录（每次发版必须同步更新）
├── LOCAL_DEVELOPMENT.md       # 本地开发交接与调试步骤
├── README.md
└── AGENT.md                   # 本文档（交接指南）
```

---

## 4. 上游依赖、固定版本与皮肤包结论

- **游戏本体**：`libnoname/noname` `v1.11.7`（`noname.core.zip` ≈ 39 MiB；`noname.full.zip` ≈ 1.16 GiB）。
- **本地缓存背景图（core 模式，约 2.7 MB）**：`ol_bg.jpg`、`shengshi_bg.jpg`、`taoyuan_bg.jpg`、`xinsha_bg.jpg`、`zhanhuo_bg.jpg`、`zhulin_bg.jpg`。
- **UI 扩展**：`zziyoo/decadeUI`（版本 `1.6.0`，`minNonameVersion: "1.11.7"`，固定 commit `31182847b16f820ab1cb738feeb0957459e5c99e`）
  - 内置卡牌皮肤（如 `decade`、`bingkele` 等）可直接切换。
  - **不包含** `assets/dynamic/` 商业武将动皮骨骼素材（文件数为 0）。
- **换肤框架扩展**：`dragonJadeRan/qianhuan_mine`（**千幻聆音 `4.16.1.10`**，通过 `scripts/fetch-qhly.mjs` 安装与校验）
  - 目录总大小约 `105 MB`（`1,161` 个文件）：`theme/` 40M、`font/` 33M、`image/` 24M、`assets/` 7.3M。
  - **不包含任何武将皮肤包**（无 `skin/`、`sanguoskin/`、`lihui/`），所以打开换肤界面为空是正常的。
- **版权与皮肤包排查记录（重要，避免新对话重复踩坑）**：
  - 游卡三国杀官方武将静态/动态皮肤包与语音包属于商业版权素材，助手不负责搜搬或内置分发。
  - 用户曾上传 `千幻聆音4.13.3[密码qianhuan].zip`（`97.2 MB`，`1,140` 个文件）到 Google Drive（文件 ID `1okv4rhvxeON1SjGc7MM8t8h2_by2XxAA`）。**已下载检查并确认**：该压缩包只是**旧版千幻聆音扩展本体（`4.13.3`）**，不含任何武将皮肤目录（仅有一份索引文件 `data/sanguoskininfo.js`），**无需部署**（项目已用更新的 `4.16.1.10`）。临时检查文件 `/tmp/qhly-check/` 已删除。
  - 真正的自备皮肤包接入路径：
    - 静态皮肤/语音：`public/noname/extension/千幻聆音/skin/`（或 `sanguoskin/`、`lihui/`）
    - 动态皮肤（Spine `.skel`/`.atlas`/`.png`）：`public/noname/extension/十周年UI/assets/dynamic/<武将>/<皮肤>/` 并配置 `src/skins/dynamicSkin.js`
  - 开源配套参考：`https://github.com/Ysclmml/skinSwitch`（皮肤切换）、`https://github.com/dragonJadeRan/qianhuan_mine`（千幻聆音）、`https://github.com/zziyoo/decadeUI/blob/main/docs/dynamic-skin-api.md`（动皮接口文档）。

---

## 5. 关键补丁与已踩坑点（改动前必读）

### 5.1 网页端兼容性修复（`src/http-handler.js` & `LocalAssetServer.java` 需保持同步！）
1. **`GET /vue` 与 `/vue/*`**：拦截并返回 `node_modules/.pnpm/vue@.../node_modules/vue/dist/vue.esm-browser.js`（回退 `game/vue.esm-browser.js`）。
2. **`GET /jit-test.ts`**：公网 HTTPS 域名下返回合法 JS `export const text = "ts文件导入成功";`。
3. **`.pnpm` 路径与动画别名**　网页允许读取 `node_modules/.pnpm/` 下的依赖，限制目录穿越和其他隐藏文件。桌面打包时复制千幻动画至十周年 UI 的 `assets/animation/qhly/`，安卓由 LocalAssetServer 映射。
4. **只读文件系统接口**：实现 `/checkFile`、`/checkDir`、`/getFileList`、`/readFile`、`/readFileAsText`（合并 `.decadeui-manifest.json` 虚拟索引）；写入类路由返回 `403`。
5. **`/game/config.json` 默认值注入**：
   - `layout: "nova"`、`card_style: "default"`、`image_background: "ol_bg"`、`extension_auto_import: true`
   - `十周年UI` 默认启用（`newDecadeStyle: "off"` = 手杀/移动版，`chupaizhishi: "shousha"`，`aloneEquip: true`，`welcomeVersion` 跳过首次弹窗）
   - 桌面打包时由 `prepare-desktop.mjs` 写入千幻配置，安卓检测到安装标记后注入。默认网页不再自动添加千幻。
6. **`/extension/十周年UI/src/styles/layout.css` 补丁**（`Cache-Control: no-cache`）：
   - `html { background: rgb(60, 60, 60); }` → `background-color: rgb(60, 60, 60);`（保留背景图）。
   - **联机房间点击修复（`183558c`）**：此前全局对 `#arena.decadeUI > .dialog.prompt` 设 `pointer-events: none` 误伤了联机房间列表 `ui.roombase`（实际类名含 `.prompt.fullwidth.fullheight.fixed.scroll1.scroll2.noupdate`，房间项为 `.pointerdiv`）。现已改为仅对 `:not(.fullheight)` 禁用点击穿透，显式放行 `.dialog.fullwidth.fullheight.fixed.noupdate` 及其 `.pointerdiv` 的 `pointer-events: auto`，并将 `.menu-container.centermenu` 的 `z-index` 提至 `14`。
   - 锁定 `#noname-ambient-canvas` 为 `position: fixed !important; inset: 0 !important; pointer-events: none !important; z-index: 0 !important;`。
7. **`/_server/client-bridge.js`**：
   - 自动将 `lib.hallURL` 设为当前服务器 WebSocket 地址（或 `config.defaultHallUrl`——Windows 桌面版/Android 均指向 `wss://noname-server-xwbycsdhia-uw.a.run.app/ws`）。
   - 动态氛围层在 `lib.arenaReady` 后挂载（`setTimeout(..., 0)`），可通过 `localStorage.setItem("noname_server_ambient_bg", "off")` 关闭。
8. **`gzip` 压缩与 `ETag`/`304`（`602367e`）**：
   - `src/http-handler.js` 支持 Brotli、gzip 和 ETag 协商。常规 JS/CSS 默认缓存 24 小时，字体及 .pnpm 内的脚本样式可缓存 7 天，单独拦截的资源另有策略。

### 5.2 联机规则提醒
- 联机「启」与房间「设」由 `src/client-patches.js` 的 `patchStartMenu` 生成原生按钮，直接走浏览器 click。上游 div.listen 在确认触屏后会丢弃 click。保留原建房协议与菜单关闭逻辑，收到 createroom 或 enterroomfailed 时由引擎清掉等待层。
- 服务端同时接受 `/ws`、`/ws/` 与 `/` 的 WebSocket 升级连接，默认 `25s` 心跳保活。
- 默认开局至少需要 **2 名真人玩家**（房主 + 1 客机），空位可由 AI 补位。
- 等候区点座位按钮固定座次。2v2 的 1、4 号同队，2、3 号同队，1 号先手。3v3 按奇偶位分队。其他模式只固定相对座次，身份和先手沿用各自规则。没人选座或房主恢复随机时走原版流程。
- 房主客户端用 `updateWaiting` 的附加参数同步座次，客机通过 `chooseRoomSeat` 发送目标和版本号。保持 `connectPlayers[0]` 为房主，显示位置与连接顺序分离。升级上游需复核 `connectPlayers`、`randomMapOL` 和 `chooseCharacterOL2` 三处注入。
- 十周年 UI 联机启动必须等异步 content 加载完再创建 arena。扩展入口增加 `connect: true`，避免 lbtn 注册到已经删除的 `lib.arenaReady`。保留原生 `_recasting` 流程，联机不能按单机的零目标重铸处理。无懈提示优先取当前事件的 `info_map`，客机上可能没有父事件 `_info_map`。

### 5.3 Android 离线 APK 打包踩坑点
- 本地打包建议使用独立副本，完整准备与签名注意事项见 [本地开发交接](LOCAL_DEVELOPMENT.md)。联机选座及十周年 UI 修复由 prepare-android.mjs 在暂存目录写入共享模块、样式和引擎补丁，已随 shousha.10 两个 APK 发布。
- shousha.10 统一 Windows 和安卓两种资源包的标签。推送标签触发全量 APK，精简 APK 和 Windows 工作流从同一标签手动触发。
- 安卓在打包暂存目录运行 prepare-android.mjs，复用网页 CSS 和脚本补丁，保留 WebView 磁盘缓存。离线包工作流单独安装千幻聆音，本地模拟打包先在客户端目录执行 npm run setup:qhly。
- **包名与版本**：`com.noname.shousha`，当前 `versionCode="11116"`、`versionName="1.11.7-shousha.11"`（`minSdk 24`，`targetSdk 35`，`sensorLandscape`）。
- **`aapt2` 会静默跳过以 `.` 开头的文件/目录**：`scripts/build-android.sh` 会自动重命名：
  - `node_modules/.pnpm` → `node_modules/_pnpm`
  - `.decadeui-manifest.json` → `decadeui-manifest.json`
  - `.web-version` → `web-version`（`千幻聆音`）
  - `.noname-bundle.json` → `noname-bundle.json`
- **进程内加载（`v1.11.7-shousha.3`）**：彻底移除 TCP `ServerSocket`，改用 `WebViewClient.shouldInterceptRequest()` 拦截虚拟源 `https://noname.local/`，根治部分设备/HyperOS/VPN 下启动显示「无法连接」。
- **贴图代理与离线缓存（`v1.11.7-shousha.4`）**：`shouldInterceptRequest` 不自动跟随 `302` 重定向，因此 `LocalAssetServer.java` 使用 `proxyCdnWithCache`（`HttpURLConnection` 返回 `200 OK` + SHA-256 原子缓存至 `getCacheDir()/cdn_cache/`）。同时屏蔽 `千幻聆音` 资源向游戏 CDN 请求。
- **全量离线与精简双包（`v1.11.7-shousha.5` / `.6` / `.7`）**：同一 Release 内同时产出 `noname-shousha-v1.11.7.apk`（`full` 全量离线）与 `noname-shousha-v1.11.7-core.apk`（`core` 精简）。
- **Android 14/15/16 HyperOS 闪退修复**：`setContentView()` 之后再调 `getInsetsController()`；清单解析放后台线程；主框架 `onReceivedError` 与启动异常均有带「复制错误」按钮的弹窗兜底。
- **固定签名**：shousha.10 之后由 GitHub Actions Secrets `ANDROID_KEYSTORE_BASE64` 和 `ANDROID_KEYSTORE_PASSWORD` 提供同一份 PKCS#12 密钥，别名 `noname`。公开证书 SHA-256 为 `7797a7978ddb6bfd9c093ebc187e77a8d24d023040cf7a5c7c94a3bf1fd55cc1`。详见 [本地开发交接第 5 节](LOCAL_DEVELOPMENT.md#5-安卓与发布)。shousha.10 及之前版本采用临时签名，首次迁移前先导出存档。

---

## 6. 常用命令

```bash
# 普通网页安装（核心包 + 6 张背景图 + 十周年UI）
npm install
npm run setup:web

# 可选。全量安装会替换原客户端目录。千幻聆音只在需要扩展的独立副本执行
npm run setup:web:full
npm run setup:qhly

# 本地启动 / 语法检查 / 集成测试（18 个用例）
npm start
npm run check
npm test

# 先按 LOCAL_DEVELOPMENT.md 第 5 节设置固定密钥路径和密码
npm run build:android

# 仅验签，不上传。勿重跑旧标签的安卓工作流，旧脚本会生成临时密钥
gh workflow run build-android.yml --repo foralicce-max/noname-server --ref main -f mode=full -f verify_only=true
gh workflow run build-android.yml --repo foralicce-max/noname-server --ref main -f mode=core -f verify_only=true
# 以下 Windows 命令仅供追溯，运行会覆盖同名 Release 附件
gh workflow run build-desktop.yml --repo foralicce-max/noname-server --ref v1.11.7-shousha.11 -f mode=core -f tag=v1.11.7-shousha.11
```

---

## 7. 更新历史（按时间倒序）

### [v1.11.7-shousha.11](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.11) 联机建房「启」修复（2027-01-01）
- 基线 514f7c3。旧版用触摸选对决 2v2 后改用鼠标两次点中「启」，建房请求为零。纯鼠标、纯触屏未复现同样的失败。改为浏览器原生按钮，支持触摸、鼠标和键盘，关闭菜单后忽略重复点击。未连接或 10 秒无应答时提示，不自动重发。
- check 和 18 项测试通过。Chromium 同一操作改后仅发一次 create。带千幻聆音的桌面资源副本测 2v2，触屏模拟测 3v3，双客户端均完成建房、加入、固定座次和进入选将。模拟断线和超时，再试、键盘与房间「设」正常。安卓暂存的 startMenu.js 与网页响应一致。Windows 和安卓真机待测。
- 修复提交 `a970581`，发布默认标签和更新说明提交 `2ae5d66`，均已推送 main。GitHub Latest 三包均从 `2ae5d66` 构建，回下载核对了 SHA-256、版本、资源模式和补丁。两个 APK 的证书 SHA-256 与第 5.3 节一致。安卓 versionCode 11116，旧签名用户须先导出存档。
- 用 Windows 附件的应用目录在 Linux Electron 33.2.1 和本地大厅复测 3v3，点「启」只发一次 create 并进入六座等候区。测试环境外部 CDN 证书不受信任，未验证联网贴图。
- 网页端已基于 `f632fef` 部署至 Cloud Run `noname-server-00021-8tn`（2027-01-02 UTC，100% 流量）；`npm run check && npm test` **18/18 通过**，线上 `/api/status` 返回 `clientReady: true`、`/favicon.ico` `204`、`/noname/room-seats.js` `200`，`startMenu.js` 已生效新补丁。公网浏览器真机回归待按需复测。

### 安卓固定签名（2026-12-31，未发布新安装包）
- 按用户要求取消自动生成临时密钥。两种 APK 共用长期签名，密钥已保存在仓库外并配置到 GitHub Actions Secrets。签名步骤校验证书指纹，只允许验签成功的 APK 进入 dist。手动运行可选 `verify_only=true`，跳过发布。
- 本地检查及 17 项测试通过，已模拟缺密钥、错密码、错证书、验签失败和成功。提交 `e3ae1c0` 的 [全量验签](https://github.com/foralicce-max/noname-server/actions/runs/52919944148) 与 [精简验签](https://github.com/foralicce-max/noname-server/actions/runs/52919938602) 均成功，两次日志中的证书 SHA-256 与第 5 节固定指纹完全一致。两次均跳过发布，未改 shousha.10 或 Cloud Run。
- 已核对 shousha.10 全量和精简 APK 内的旧证书，二者互不相同，且均与新证书不同。下一版发布时明确提醒先导出存档，再卸载旧版安装。固定签名版本间的真机覆盖升级待后续版本验证。

### [v1.11.7-shousha.10 三包正式版](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.10)（2026-12-31）
- 先推送源码 `14fe672` 至 main，再从该提交打标签。联机选座、2v2 组队、十周年 UI 重铸与无懈响应修复已发布。构建前 check 和 17 项测试通过。
- GitHub Actions 的 [安卓全量](https://github.com/foralicce-max/noname-server/actions/runs/52872251757)、[安卓精简](https://github.com/foralicce-max/noname-server/actions/runs/52872253198) 和 [Windows x64 便携版](https://github.com/foralicce-max/noname-server/actions/runs/52872257067) 均成功。三个附件齐全，GitHub 已确认 Latest、非草稿、非预发布。发布页含选座方法、升级说明和 SHA-256。
- 从发布页下载三包至本地 `dist/shousha.10/`，SHA-256 均与 GitHub 一致。已检查两份 APK 的版本、资源模式、签名块和选座、重铸、无懈补丁。已核对 Windows 版本和可执行文件路径，包内共享脚本和样式与源码一致。三包内千幻聆音均为 4.16.1.10。原生跨端联机仍待真机测试。
- 同步 README、本地开发交接和更新日志。shousha.10 是最后一个使用临时签名的版本，升级前先导出存档。
- 网页端已基于 `14fe672` 部署至 Cloud Run `noname-server-00020-qn7`（2026-12-31 UTC，部署记录显示 100% 流量）。本次复核 `/api/status` 返回 `clientReady: true`，`/favicon.ico` 返回 `204`，`/noname/room-seats.js` 返回 `200` 且含 `chooseRoomSeat`。

### 十周年 UI 联机重铸与无懈提示修复（本地，基于 264f9b5 和选座改动）
- 复现客机手持铁索连环、引擎已提供 `_recasting` 却只显示结束回合的情况。通过引擎联机扩展加载流程恢复 lbtn，手杀风格联机按钮改用本地文字，修正铁索与重铸提示。另修复无懈响应时客机读取缺失的父事件 state 连续弹错。
- Windows 下 check 及 17 项测试通过。Chrome 两个独立会话使用固定测试手牌、阻断外部素材请求，验证 2v2 房主与触屏客机在手杀、十周年风格下重铸与取消。另验证正常连环、杀闪、无懈与反无懈、弃牌和回合交接。安卓暂存资源注入及语法检查通过。
- 本地预览已更新，修复已随 shousha.10 发布，网页端已上线 `noname-server-00020-qn7`。

### 明确每次更新的交接要求（本地文档）
- 按用户要求统一了本地接手入口、工作规则和更新日志的记录范围。已核对上次联机选座在两份记录中都有条目。本次仅更新文档，未发版或部署。

### 联机选座与 2v2 组队（本地，基于 264f9b5）
- 等候区增加入座、换座申请、房主调位和恢复随机。网页与 Windows 通过 HTTP 加载同一套补丁，安卓在打包时注入。选座功能已随 shousha.10 发布，网页端已上线 `noname-server-00020-qn7`。
- Windows 本地使用 Node 24 和 pnpm 执行 check、test，15/15 通过。Chrome 多窗口实测两真人加 AI、满房互换、房主换到三号位、触屏申请、恢复随机后重新固定，进入选将时座号与友敌关系一致。另测身份局关闭一席后七人入场。安卓暂存文件注入和语法检查通过。

### 本地开发交接（基于 main 的 b2fea86）
- 新增 [本地开发交接](LOCAL_DEVELOPMENT.md)，整理网页、Windows 和安卓的源码边界、调试、资源与发布步骤，修正 README 及交接文档中旧版网页默认安装千幻、桌面端口和测试数量说明。
- 用 Git 跟踪文件的独立副本在 Linux 和 Node 24.22.3 上安装 ws 8.23.4，执行 setup:web、check 和 test，10/10 通过。本地首页、面板、健康检查、配置接口及 /api/status 均正常。未改应用代码、发布包或线上修订。

### v1.11.7-shousha.9 Windows 联机菜单
- 旧版只允许点右侧文字编辑，头像失焦时还会关闭设置并弹出多个匹配项。Windows 打包时通过 prepare-desktop.mjs 接入 desktop/connect-settings.js 和 CSS，为「开始 → 联机」的昵称、头像、大厅地址提供整行按钮和独立编辑框。头像按名称或 ID 筛选。菜单入口和 import map 指向相同带版本的模块，避免复用旧 HTTP 缓存。
- Linux Electron 33.2.1 验证了保存、取消、昵称/头像/大厅地址重启保留，以及身份局内的大厅按钮开关。未改动 Cloud Run 或安卓。

### v1.11.7-shousha.8 客户端更新
- Electron 每次用随机端口导致 localStorage 和 IndexedDB 隔离。现将端口保存在 sessionData/game-port，首次升级优先选取最近写入的本地游戏 IndexedDB。单实例运行，端口冲突保留设置并提示重试。Linux Electron 33.2.1 实测三次启动，升级与重启后均保留昵称及向导状态。
- 安卓和 Windows 同步向导、顶栏、菜单、选将、幻法正原画回退和加载脚本修复。Windows 使用 prepare-desktop.mjs 在打包时写入扩展配置与动画资源。网页不自动启用千幻聆音。

### 网页版界面与立绘修复（已部署 `noname-server-00019-82x` — 2026-12-29）
- `src/web-layout.css` 随十周年 UI 的 layout.css 返回。原版 only_dialog 只豁免 #control，十周年 UI 使用 #dui-controls，需单独恢复可见性。保留原有联机房间点击规则。
- 精简版无本地立绘目录时由服务端调整 polyfill.js 的图片 URL，常规武将 JPG 直接请求已配置的 CDN。v1.11.7 缺少幻法正专属图，使用普通法正原画。网页补齐 browser 初始化模块入口，缺省 favicon 返回 204。
- 本地 Chromium 验证了桌面点击、触屏模拟、8 人身份选将和长大厅地址。角标与法正图片用 CDN 实际文件在本地回放。已部署 Cloud Run `noname-server-00019-82x`（`npm run check && npm test` **9/9 通过**，`/api/status` 返回 `clientReady: true`，`/favicon.ico` 返回 `204`）。

### GitHub Releases（完整记录见 [CHANGELOG.md](CHANGELOG.md)）
- **[v1.11.7-shousha.11](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.11)**（三包正式版，2027-01-01，提交 `2ae5d66`）。安卓全量 `53153132495`、精简 `53153133147`、Windows x64 `53153137139` 全部成功。首次正式发布长期签名 APK。
- **[v1.11.7-shousha.10](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.10)**（三包正式版，2026-12-31，提交 `14fe672`）。Windows x64 便携版、安卓全量和精简版共用此标签，安卓 versionCode 11115。
- **[v1.11.7-shousha.9](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.9)**（Windows，2026-12-29，提交 `4249bd2`）。首次任务 `52513150129` 卡在资源下载，重试进入打包后取消重复任务。任务 `52514065567` 成功发布，已回下载核对 SHA-256、菜单模块、入口版本、样式和编辑器。10 项自动化测试通过。Cloud Run 仍为 `noname-server-00019-82x`。
- **[`v1.11.7-shousha.8`](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.8)**（三包，2026-12-29，提交 `2b41481`）
  - 安卓全量版 `52426244348`、安卓精简版 `52426248932`、Windows x64 `52426253440` 均成功，三个文件均已上传。回下载 Windows 和精简 APK 核对 SHA-256 与修复文件。未在 Windows 或安卓真机运行。
  - 10 项测试通过。另在 Linux Electron 重启后进入身份模式，昵称保留，千幻聆音正常加载。此发布未改动线上 Cloud Run。
- **`v1.11.7-shousha.7`**（`2026-12-27`，**三包全部构建成功**）：
  - `noname-shousha-v1.11.7.apk`（安卓全量离线版，run `52098069457` `success`）
  - `noname-shousha-v1.11.7-core.apk`（安卓精简小包版，run `52098071572` `success`）
  - `noname-shousha-v1.11.7-win-x64.zip`（Windows 电脑免安装便携版，run `52098073893` `success`）
  - 统一内置 `十周年UI` 与 `千幻聆音 4.16.1.10`，含联机房间点击修复、进程内加载与 `gzip`/`ETag` 优化。
- **`v1.11.7-shousha.6`**（`2026-12-27`）：修复网页版/安卓版十周年 UI 联机房间点不进去；新增 Windows 电脑版工作流与安卓精简包共存。
- **`v1.11.7-shousha.5`**（`2026-12-27`）：切换为默认 `full` 全量离线打包；新增 `CHANGELOG.md`。
- **`v1.11.7-shousha.4`**（`2026-12-27`）：`proxyCdnWithCache` 修复 `shouldInterceptRequest` 下贴图全部丢失。
- **`v1.11.7-shousha.3`**（`2026-12-27`）：移除 TCP `ServerSocket`，改用进程内 `shouldInterceptRequest` 根治「无法连接」。
- **`v1.11.7-shousha.2`**（`2026-12-27`）：修复 HyperOS 启动闪退并增加崩溃错误弹窗。
- **`v1.11.7-shousha`**（`2026-12-27`）：首个独立离线版 APK。

### Git 提交历史
- `f632fef` — `docs: record verified shousha.11 clients and pending web rollout`（部署 Cloud Run `noname-server-00021-8tn`）
- `2ae5d66` — `release: set the client release tag and migration notes for shousha.11`
- `a970581` — `fix: keep the online room start button responsive across touch and mouse`
- `514f7c3` — `docs: record matching Android release fingerprints and migration steps`
- `e3ae1c0` — `build(android): use one persistent release certificate for both APKs`（安卓固定签名，两种资源包均已验签）
- `92aaf4c` — `docs: record shousha.10 stable release and asset verification`
- `20297b7` — `docs: record Cloud Run deployment noname-server-00020-qn7 (14fe672)`
- `14fe672` — `feat: enable online seat selection and repair decadeUI actions for shousha.10`（部署 Cloud Run `noname-server-00020-qn7`）
- `264f9b5` — `docs: add local development handoff and align platform setup notes`
- `b2fea86` — `docs: record shousha.9 Windows release and desktop checks`
- `4249bd2` — `fix(desktop): make online settings rows clickable with explicit editors in shousha.9`
- `a1ae585` — `docs: record shousha.8 desktop and Android release verification`
- `2b41481` — `fix(clients): persist Electron game origin and sync UI and asset fixes in shousha.8`
- `5e0b050` — `docs: require recording every update in handoff docs and log 00019-82x deployment`
- `675a1a6` — `fix(web): restore tutorial controls, separate menu actions and streamline portrait loading`（部署 Cloud Run `noname-server-00019-82x`）
- `1222c25` — `docs: add highest-priority Agent hard constraints to AGENT.md`
- `7712a44` — `docs: record Promises SyntaxError fix (5c45f6a) and 00018-r2h browser test findings in AGENT.md`
- `5c45f6a` — `fix(web): inline class Promises in /noname/get/index.js to fix SyntaxError crash`（部署 Cloud Run `noname-server-00018-r2h`）
- `ce7060a` — `fix(web): break circular import TDZ crash between get/index.js and get/promises.js`（部署 Cloud Run `noname-server-00017-hx8`，后因导出缺失回归由 `5c45f6a` 修复）
- `0f285b3` — `fix(http): return 404 for missing non-core extensions instead of redirecting to CDN`（部署 Cloud Run `noname-server-00016-tlx`）
- `2e1889f` — `chore(web): remove 千幻聆音 extension (105 MB lighter) and update web defaults`（部署 Cloud Run `noname-server-00015-976`）
- `727cddd` — `fix(web): cache decadeUI loader.js scripts and retry transient load failures`（部署 Cloud Run `noname-server-00014-sml`）
- `e396f4e` — `perf(http): add Brotli compression, 8 MiB limit for service-worker.js, 512-entry cache, dynamic ETag/304, and immutable font/.pnpm caching`（部署 Cloud Run `noname-server-00013-twt`）
- `973fa09` — `Revert "feat(web): enlarge opening character selection dialog and polish decadeUI interaction"`（部署 Cloud Run `noname-server-00012-m4r`）
- `ed66f1c` — `feat(web): enlarge opening character selection dialog and polish decadeUI interaction`（已回退，原 `noname-server-00011-2fb`）
- `09de68a` — `docs: update AGENT.md handoff guide with full session state and v1.11.7-shousha.7`
- `a01d4e6` — `chore(release): prepare v1.11.7-shousha.7 with 千幻聆音 for all 3 packages`
- `602367e` — `perf(http): add cached gzip compression and ETag/304 support for faster web loading`（部署 Cloud Run `noname-server-00010-z7g`）
- `0fd1e14` — `docs: update Cloud Run revision to noname-server-00009-xqm after deploying 千幻聆音`
- `145cd05` — `feat(web): integrate 千幻聆音 4.16.1.10 with browser and decadeUI support`
- `fbc26f8` — `docs: record .gcloudignore /dist/ web white-screen fix in CHANGELOG and AGENT.md`
- `58de30f` — `fix(deploy): anchor /dist/ in .gcloudignore so .pnpm dist assets are uploaded to Cloud Run`（部署 Cloud Run `noname-server-00008-pfj`）
- `f658fe5` — `feat(desktop): add portable Windows x64 Electron client workflow for v1.11.7-shousha.6`
- `392613f` — `ci(android): keep core lite APK alongside full offline APK in v1.11.7-shousha.6`
- `183558c` — `fix: allow clicking online lobby rooms in decadeUI on web and Android (v1.11.7-shousha.6)`（部署 Cloud Run `noname-server-00007-b9x`）
- `a3cc0d2` — `feat(android): build full offline APK by default (v1.11.7-shousha.5) and add CHANGELOG.md`
- `ba62a07` — `fix(android): proxy and cache CDN assets as 200 OK instead of 302 in shouldInterceptRequest`
- `b5e706a` — `fix(android): serve offline assets in-process via shouldInterceptRequest to fix connection refused`
- `a40a4f5` — `docs: add AGENT.md handoff and update history`
- `3f307fc` — `fix(android): prevent launch crash on Android 14/15/16 HyperOS and add visible crash dialog`
- `70cb97c` — `ci: add GitHub Actions workflow to build and release Android APK`
- `cdc4013` — `feat: add standalone offline Android APK build with Shousha UI`
- `45c8590` — `feat: upgrade ambient dynamic wallpaper with aura, mist, embers, and petals`
- `fc94747` — `fix: prevent empty decadeUI prompt overlay from blocking online room-creation clicks`
- `4f2c427` — `feat: cache default backgrounds locally and add ambient animated particle canvas`
- `b33dac5` — `fix: preserve background-image under decadeUI layout.css`
- `fde8028` — `feat: integrate Shousha UI (zziyoo/decadeUI) as default web client theme`
- `bb747d0` — `feat: initial noname-server web client and multiplayer lobby`

---

## 8. 后续待办 / 可选优化方向

### 历史排查结论（2026-12-27，修订 `noname-server-00018-r2h` 浏览器实测）
- **已修复并上线**：此前 `ce7060a`（`00017-hx8`）移除了 `import { Promises }` 但遗漏 `export { Get, Is, Promises, get, setGet }`，导致线上 `noname/get/index.js:7475:3` 抛出 `Uncaught SyntaxError: Export 'Promises' is not defined in module` 白屏并连续弹窗。`5c45f6a`（`00018-r2h`）改为内联 `class Promises { zip() { return new Promise((resolve) => get.zip(resolve)); } }` 后，`npm run check && npm test` **7/7 通过**，ESM 语法校验通过。
- **线上复测通过**：`https://noname-server-xwbycsdhia-uw.a.run.app/` 无 JS 报错/无异常弹窗；主界面（`ol_bg.jpg` + 十周年UI/手杀风格）、`选项`/`武将`/`扩展` 菜单、WebSocket 联机大厅（`在线 (2)`）以及 8 人 `身份` 模式选将界面（龙框、`界孙休` 等）均正常渲染。
- **上述修订的网页问题已部署至 Cloud Run `noname-server-00019-82x`（`/api/status` 正常、`/favicon.ico` 返回 `204`），待公网浏览器复测**。顶栏为角标留位，新手向导可继续或跳过，开始按钮与设置分栏，联机大厅地址可换行。默认 8 人身份选将可直接点座位，超出可用高度时仍保留滚动。

### 其他待办
- 用户自行部署新版网页后，复测公网对决 2v2、3v3 建房和加入。在 Windows、安卓真机复核「启」与「设」。
- shousha.11 已附临时签名迁移提醒。保留长期密钥，待下个固定签名版本验证从 shousha.11 真机覆盖安装和存档保留。
- lbtn 的 initArenaReady 修复已随 shousha.10 发布。待 Windows 便携版和安卓真机混合联机复测选座、重铸、无懈与断线重连。各模式、武将和扩展组合尚未穷尽验证。
- 接手本地开发后优先用上述指南在目标电脑验证。Windows PowerShell 示例待本机实测，原生客户端的真机回归仍保留。
- Windows shousha.9 待真机复核。测试环境 Electron 无法直接验证 CDN 证书，头像缩略图使用从 CDN 下载的赵云原画本地回放，搜索、选择和保存无需图片加载成功。
- v1.11.7-shousha.8 已发三包。待 Windows 和安卓真机验证，旧版桌面存档按最近写入的数据库选择，不能保证找回所有历史设置。
- 幻法正专属图仍需等待上游补齐。升级客户端时复核图片路径和 polyfill.js 适配。公网图片加载速度受 CDN 网络影响，尚未实测上线效果。
- **Android 外部目录导入**：可按需为 APK 增加外部目录覆写 + 一键导入皮肤/扩展 ZIP 功能。
- **其他可选**：联机端允许 1 名真人房主直接带 AI 开局、Cloud Run 绑定免费 `.cloud.run` 短域名。
