# 无名杀 · 本地开发交接

> **用户明确要求：每次更新都要写交接。** 开工前先读本文件和 [AGENT.md](AGENT.md)。每次更新完成后、回复用户前，同步写入 [AGENT.md 第 7 节](AGENT.md#7-更新历史按时间倒序) 和 [CHANGELOG.md](CHANGELOG.md)。仅本地修改、小修和文档更新也要记录，不等发版。

从 [main 分支](https://github.com/foralicce-max/noname-server/tree/main) 开始日常开发。想复现某个已发布版本时，按下表找对应提交。**Windows 和安卓三包共用一个正式版标签，公网服务单独部署。**

| 目标 | 已知基线 | 开发时注意 |
| --- | --- | --- |
| 网页和联机服务 | Cloud Run 修订 `noname-server-00020-qn7`，提交 [14fe672](https://github.com/foralicce-max/noname-server/commit/14fe672) | 公网部署由仓库主人自行完成。推送 GitHub 不会同步更新该服务 |
| Windows x64 | [v1.11.7-shousha.10](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.10)，`14fe672` | 精简资源便携版，含联机选座、十周年 UI 修复和「开始 → 联机」编辑器 |
| 安卓全量、精简 | [v1.11.7-shousha.10](https://github.com/foralicce-max/noname-server/releases/tag/v1.11.7-shousha.10)，`14fe672`，versionCode 11115 | 含联机选座和十周年 UI 修复。两个 APK 同一包名，升级前先导出存档。桌面专用编辑器未移植到安卓 |

## 1. 第一次在电脑上启动

准备 Git、Node.js 22 或更高版本、npm，以及 `unzip` 或 Python 3（命令名 `python` 或 `python3`）。Windows 建议放在较短的路径下，例如 `C:\dev`。首次安装需要访问 npm、GitHub Releases 和 codeload.github.com。

在目标父目录打开终端，逐行执行。也可[下载 main 源码 ZIP](https://github.com/foralicce-max/noname-server/archive/refs/heads/main.zip)。ZIP 不含 Git 历史，需后续提交或拉取更新时建议使用 git clone。已解压或已有仓库就从含 `package.json` 的根目录执行 `npm install`。

```sh
git clone --branch main https://github.com/foralicce-max/noname-server.git
cd noname-server
npm install --package-lock=false
npm run setup:web
npm run check
npm test
npm start
```

- 打开 [本地游戏](http://127.0.0.1:8080/)、[大厅面板](http://127.0.0.1:8080/panel) 和 [状态接口](http://127.0.0.1:8080/api/status)。精简版应看到 `clientReady: true`、`version: "v1.11.7"`、`assetMode: "hybrid-cdn"`、`uiPreset: "shousha"`。
- 两人联调可用普通窗口和隐私窗口，分别连接 `ws://127.0.0.1:8080/ws`。手机连接电脑时，在可信局域网将 `HOST` 设为 `0.0.0.0`，手机端填电脑局域网 IP。手机里的 `127.0.0.1` 指手机自己。
- 按 Ctrl+C 停止，以后通常只需 `npm start`。服务没有自动重载，改完服务端代码要重启。端口冲突时可在 PowerShell 先执行 `$env:PORT = "8081"`。换端口或在 localhost 和 127.0.0.1 间切换，会看到另一套浏览器设置。

## 2. 源码、游戏本体与素材

Git 仓库保存服务端、界面补丁、原生客户端外壳和构建脚本。游戏运行文件在首次安装时下载到 `public/noname/`，该目录由 Git 忽略。要改游戏本体的原始源码，可另取 [libnoname/noname v1.11.7](https://github.com/libnoname/noname/tree/v1.11.7)，与本项目分目录维护。

**先备份自定义素材。** `setup:web` 和 `setup:web:full` 会替换整个客户端目录，`setup:ui` 会替换十周年 UI 目录。放在这些目录里的手改代码可能丢失。需要随版本保留的修改写入下表中的源码或构建脚本。

| 操作 | 作用 |
| --- | --- |
| `npm run setup:web` | 默认精简包和十周年 UI，部分图音按需从 CDN 加载 |
| `npm run setup:web:full` | 下载本体和十周年 UI 全量资源，适合离线测试 |
| `npm run setup:ui` 或 `npm run setup:ui:full` | 只重装十周年 UI。若本体已下载而扩展下载中断，可单独重试 |
| `npm run setup:qhly` | 在已有客户端中安装千幻聆音 4.16.1.10。Windows 与安卓工作流会单独执行 |

普通网页默认不装千幻聆音。网页测试包含“已移除扩展返回 404”的断言，建议把桌面和安卓资源放到独立副本。千幻聆音提供换肤功能，未附带官方整套皮肤、语音和动态骨骼素材。当前幻法正缺专属图时回退到普通法正原画。

## 3. 修改入口

| 要改的功能 | 从这里开始 |
| --- | --- |
| 监听地址、端口、CDN、联机大厅默认值 | [src/config.js](src/config.js)、[src/cli.js](src/cli.js)、[src/server.js](src/server.js) |
| 大厅协议、创建和加入房间、心跳 | [src/noname-ws.js](src/noname-ws.js)、[test/server.test.mjs](test/server.test.mjs) |
| 网页资源、立绘回退、只读接口、页面注入 | [src/http-handler.js](src/http-handler.js)、[src/panel/](src/panel/) |
| 顶栏、向导、选将、菜单样式和加载修复 | [src/web-layout.css](src/web-layout.css)、[src/client-patches.js](src/client-patches.js) |
| Windows 启动、设置保存 | [desktop/main.js](desktop/main.js)、[desktop/profile.js](desktop/profile.js)、[test/profile.test.mjs](test/profile.test.mjs) |
| Windows 昵称、头像和大厅地址 | [desktop/connect-settings.js](desktop/connect-settings.js)、[样式](desktop/connect-settings.css)、[scripts/prepare-desktop.mjs](scripts/prepare-desktop.mjs) |
| 安卓 WebView、资源拦截、缓存 | [MainActivity.java](android/app/src/main/java/com/noname/shousha/MainActivity.java)、[LocalAssetServer.java](android/app/src/main/java/com/noname/shousha/LocalAssetServer.java)、[scripts/prepare-android.mjs](scripts/prepare-android.mjs) |

## 4. Windows 本地调试

`npm start` 只启动网页服务。桌面入口依赖打包时复制的 `src/`、`node_modules/` 和 `public/noname/`。以下 PowerShell 示例在临时目录复制出一套桌面应用，用独立测试存档启动。先完成第 1 节，在仓库根目录使用新终端。运行前退出其他正在调试的同名客户端。

```powershell
$stage = Join-Path $env:TEMP ("noname-" + [guid]::NewGuid().ToString("N"))
$profile = Join-Path $env:TEMP "noname-desktop-dev-profile"
New-Item -ItemType Directory -Path "$stage\public" -Force | Out-Null
Copy-Item desktop\main.js,desktop\profile.js,desktop\package.json -Destination $stage
Copy-Item src,node_modules -Destination $stage -Recurse -Force
Copy-Item public\noname -Destination "$stage\public" -Recurse -Force
$oldClientDir = $env:NONAME_CLIENT_DIR
$env:NONAME_CLIENT_DIR = "$stage\public\noname"
try {
    npm run setup:qhly
    if ($LASTEXITCODE -ne 0) { throw "千幻聆音安装失败" }
    node scripts/prepare-desktop.mjs "$env:NONAME_CLIENT_DIR"
    if ($LASTEXITCODE -ne 0) { throw "桌面资源准备失败" }
} finally {
    $env:NONAME_CLIENT_DIR = $oldClientDir
}
$env:DEFAULT_HALL_URL = "ws://127.0.0.1:8080/ws"
npx --yes electron@33.2.1 "--user-data-dir=$profile" "$stage"
```

- 本地大厅依赖第 1 节运行中的服务。正式桌面包默认连接公网大厅。已保存的地址可能优先，检查「开始 → 联机」和连接页的实际地址。
- 仅复测重启时，在同一终端再次执行最后一行。临时应用目录为 `$stage`，测试存档为 `$profile`，可在调试结束后单独清理临时应用目录。修改菜单源码后从干净副本重新准备，脚本检测到已注入的菜单会提前退出。同版本调试如遇旧脚本，打开开发者工具禁用网络缓存后刷新。
- 稳定端口保存在 Electron 的 `sessionData/game-port`。首次升级会尝试复用最近写入的旧 IndexedDB 地址。端口冲突先关闭占用程序，保留原用户数据。不要随意删除 `game-port` 或 IndexedDB。
- 回归时点「开始 → 联机」每一行的标题、空白和右侧文字，分别测试昵称保存、头像按名字或 ID 搜索、地址取消及保存。重启核对三项，再测大厅按钮开关、建房和第二个客户端加入。

## 5. 安卓与发布

**从 shousha.10 之后的版本起，安卓全量和精简包必须使用同一把长期密钥。** 不重跑旧标签的安卓工作流，不生成临时替代密钥。首次从旧签名迁移前先导出存档，确认备份可用后再卸载旧版。

- GitHub Actions 在签名步骤读取 `ANDROID_KEYSTORE_BASE64` 和 `ANDROID_KEYSTORE_PASSWORD` 两个仓库 Secret。PKCS#12 密钥别名为 `noname`，库密码和密钥密码相同。证书有效至 2076-12-31，公开指纹见 [签名脚本](scripts/sign-android.sh)。
- 本机密钥保存在 `%USERPROFILE%\.android\noname-shousha\release.keystore`，同目录 `password.dpapi` 由当前 Windows 用户加密。换机前在原账户下备份密钥库，并将解密后的密码另存到安全的密码管理器。单独复制 DPAPI 文件不能保证在新机器上恢复密码。任何密钥、密码和备份都不要提交到 Git。
- 手动运行安卓工作流时勾选「只构建并校验 APK 签名」即可验证，不会更改 Release。正式发版前先更新版本号、versionCode 和发布标签，再从包含固定签名脚本的新标签构建。

安卓建议使用 Linux 或 WSL 的独立源码副本，准备 Bash、Python 3、JDK 21、Android SDK Platform 35 和 Build Tools 35.0.0，设置 `ANDROID_SDK_ROOT`。在该副本安装 npm 依赖后执行以下命令。全量版将第一行换成 `npm run setup:web:full`。

```sh
npm run setup:web
npm run setup:qhly
(
  export ANDROID_KEYSTORE_PATH="/path/to/release.keystore"
  read -rsp "签名密码 " ANDROID_KEYSTORE_PASSWORD
  export ANDROID_KEYSTORE_PASSWORD
  npm run build:android
)
```

- 输出到 `dist/noname-shousha-v1.11.7.apk`。本地脚本对两种模式使用同一个文件名，保留两包时先另存第一份。CI 的 `ANDROID_MOVE_ASSETS=1` 会移动客户端目录，本地默认复制即可。
- 包名 `com.noname.shousha`。把示例中的路径换成长期密钥的实际路径，未设置时默认读取 `android/release.keystore`。缺失时停止构建，不会自动生成密钥。
- [Windows 工作流](.github/workflows/build-desktop.yml) 手动触发。[安卓工作流](.github/workflows/build-android.yml) 支持手动运行，推送 `v*` 标签也可能触发。两者会向 GitHub Release 上传文件并覆盖同名附件。**只做本地调试时不用触发发布。** 下次发版先核对标签、版本号、目标平台和 APK 的 versionCode。

## 6. 已知风险与交接边界

- 网页白屏先检查 `/api/status`、控制台首个错误和网络中的 404。保留 `.gcloudignore` 根目录规则 `/dist/`，避免过滤上游依赖内的 dist。升级本体时复查 `Promises` 导入与导出、十周年 UI 加载器、桌面菜单插入位置及 import map。
- 联机房间列表依赖 `.dialog.fullwidth.fullheight` 与 `.pointerdiv` 接收点击。修改遮罩层时同时验证空提示层、房间列表和建房菜单。
- 已有自动测试覆盖 HTTP、WebSocket 和桌面端口选择。桌面联机设置在 Linux Electron 上做过交互测试，Windows 和安卓真机仍待验证。公网状态以实际部署为准。
- 后续保留现有签名、CI 和发布方式。正常交接做到代码、测试、GitHub 和记录更新，Cloud Run 由仓库主人部署。历史修订、部署注意事项及待办见 [AGENT.md](AGENT.md)，发布历史见 [CHANGELOG.md](CHANGELOG.md)。
