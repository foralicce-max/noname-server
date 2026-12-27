# 无名杀网页版 + 联机服务器一体化部署（noname-server）

一个开箱即用的 **无名杀（Noname）网页版客户端 + 官方协议联机大厅** 一体化服务，使用单端口同时托管：

- `/`：官方网页版无名杀（自动注入本服 `wss://` / `ws://` 默认联机地址）
- `/panel`：实时大厅状态与多端连接指引面板（支持浅色/深色模式、一键复制联机地址、活跃房间与约局列表）
- `/ws` 与 `/`：兼容 `libnoname/noname` 官方 `packages/server` 协议的 WebSocket 联机大厅
- `/healthz` 与 `/api/status`：健康检查与脱敏状态接口（不泄露玩家 IP 与密钥）

> **说明**：本项目不包含上游游戏本体文件，构建或初始化时会从 [libnoname/noname](https://github.com/libnoname/noname) Releases 下载官方包。上游无名杀遵循 **GPL-3.0** 协议。

## 核心特性

- **默认手杀（移动版）界面**：集成开源 [`zziyoo/decadeUI`](https://github.com/zziyoo/decadeUI)（GPL-3.0），开箱默认启用**手杀（`off` / `shousha`）风格**与手杀出牌指示线；核心代码与骨骼动画本地托管，大量图音/卡牌皮肤/字体资源通过 `jsDelivr` 按需加载（全量模式全部本地托管）。老访客刷新页面会自动导入并启用，玩家也可在游戏内「选项 → 扩展 → 十周年UI → 切换样式」切换 7 套风格（桌面端支持 `Alt+1~7`）。
- **精简核心 + 在线图音混合模式（默认）**：仅下载约 39 MiB 的 `noname.core.zip` 核心包与精简 UI 扩展包，缺失的武将图片、音频和 UI 美术资源自动 `302` 重定向至 jsDelivr CDN，部署快、体积小；也可切换为 `full` 完整离线包模式。
- **网页端兼容性修复**：
  - 自动拦截 `/vue` 并返回内置 Vue ESM 浏览器包，避免裸模块脚本加载失败。
  - 自动拦截 `/jit-test.ts` 并返回合法 JS，解决非 `localhost` HTTPS 域名下 ServiceWorker 跳过转译导致的语法错误。
  - 允许读取 `node_modules/.pnpm/` 资源，同时拦截路径穿越及其他隐藏文件。
  - 提供只读文件系统接口（`/checkFile`、`/checkDir`、`/getFileList`、`/readFile`、`/readFileAsText`），并通过清单索引精确返回扩展资源列表，拒绝一切写入操作（HTTP `403`）。
  - 自动回退解析 `/mode/<name>/index.js` → `/mode/<name>.js`。
- **单端口 HTTP + WebSocket 复用**：同时接受 `/ws`、`/ws/` 和 `/` 升级连接，默认 `25s` 心跳保活，适配云托管与反向代理。

## 快速本地运行

要求 **Node.js >= 22.0.0**（安装依赖可使用 `npm` 或 `bun`）。

```bash
# 1. 安装依赖（仅依赖 ws）
npm install

# 2. 首次安装网页版（核心 + 手杀 UI + 千幻聆音）
npm run setup:web
# 单独更新/安装手杀 UI 扩展：
# npm run setup:ui        （精简核心 + 在线图音）
# npm run setup:ui:full   （完整扩展资源本地化）
# 若需要全量离线包：
# npm run setup:web:full

# 3. 启动服务
npm start
```

启动后访问：
- 网页版无名杀：`http://localhost:8080/`
- 状态与连接指引：`http://localhost:8080/panel`
- 联机地址：`ws://localhost:8080/ws`

## 网页版千幻聆音

已安装客户端的服务器只需运行 `npm run setup:qhly`，不必重新下载游戏。Docker 镜像构建时会安装扩展。使用预装包直接运行 `npm start` 即可。全新安装用 `setup:web` 或 `setup:web:full`，两者都会重建客户端目录，操作前请备份自定义资源。原有 `setup:client` 和 `setup:client:full` 保持不含千幻，供原生端工作流使用。

- 新访客默认启用，局内点击武将头像上的换肤按钮。已有浏览器配置优先，必要时在「选项 → 扩展 → 千幻聆音」开启扩展及「头像显示换肤按钮」后重启。首次启用时扩展会备份原生皮肤设置并接管换肤。
- 使用 [dragonJadeRan/qianhuan_mine 4.16.1.10](https://github.com/dragonJadeRan/qianhuan_mine/tree/e38e0e63fd6fa301dccdd073f307c7771c3a5a3c)（GPL-3.0），下载约 99 MiB，按 SHA-256 校验。也可通过 `QHLY_ZIP` 指定相同的本地压缩包。安装器保留上游 LICENSE，保留引擎原生异步 useSkill，用网页只读接口查找资源，并适配十周年 UI 特效路径。
- 上游不含整套武将皮肤和配音。将有授权的皮肤放在 `public/noname/extension/千幻聆音/sanguoskin/<武将ID>/<皮肤名>.jpg`，配音放在 `sanguoaudio/<武将ID>/<皮肤名>/`。缺少素材时显示原画。网页端不支持写入服务器文件，个人选择保存在浏览器。
- Cloud Run 上传时保留整个 `public/noname/extension/千幻聆音/`（含 `.web-version`）以及游戏依赖下的各级 `dist/`。通过 `/game/config.json` 和 `/extension/千幻聆音/info.json` 可核对启用状态和版本。

## Docker / Docker Compose 自部署

所有容器与反向代理配置均位于 [`deploy/`](./deploy/) 目录：

```bash
# 基础 HTTP 启动（默认精简核心 + 手杀 UI + CDN 图音）
docker compose -f deploy/docker-compose.yml up -d --build

# 切回原版经典 UI
DEFAULT_UI_STYLE=classic docker compose -f deploy/docker-compose.yml up -d --build

# 完整离线资源模式（镜像构建时会下载全量包）
CLIENT_MODE=full docker compose -f deploy/docker-compose.yml up -d --build
```

### 一键启用 HTTPS + WSS（Caddy 自动证书）

将域名解析到服务器公网 IP，并放行 `80` / `443` 端口后执行：

```bash
DOMAIN=sgs.example.com docker compose -f deploy/docker-compose.yml --profile https up -d --build
```

完成后：
- 网页版：`https://sgs.example.com/`
- 状态面板：`https://sgs.example.com/panel`
- 多端联机地址：`wss://sgs.example.com/ws`

如需使用自有 **Nginx**，可参考 [`deploy/nginx.conf`](./deploy/nginx.conf)。

## 多端联机方法

- **网页端**：直接打开 `/` → 选择「联机」模式，地址框已自动填入本服 `wss://.../ws` 地址，点击「连接」。
- **Android / iOS / Windows / macOS 客户端**：打开「联机」模式（或在「选项 → 联机 → 联机大厅」中），粘贴 `/panel` 页面复制的联机地址并保留 `wss://` 前缀即可与网页端同厅联机。客户端各自的本地 UI 风格互相独立，不影响联机兼容性。

## 环境变量

完整示例见 [`deploy/.env.example`](./deploy/.env.example)。常用变量：

| 变量名 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8080` | 监听端口 |
| `HOST` | 本地 `127.0.0.1` / 云端 `0.0.0.0` | 监听网卡地址 |
| `SERVER_NAME` | `无名杀联机服务器` | 状态面板展示名称 |
| `NONAME_VERSION` | `v1.11.7` | 目标无名杀版本标签 |
| `NONAME_CLIENT_DIR` | `./public/noname` | 网页客户端静态文件目录 |
| `DEFAULT_UI_STYLE` | `off` | 默认界面风格（`off`=手杀，`on`=十周年，`othersOff`=一将成名，`onlineUI`=online，`babysha`=欢乐三国杀，`codename`=名将杀，`threedol`=ol3d，`classic`=原版经典） |
| `DECADE_UI_REF` | 固定提交 SHA | `zziyoo/decadeUI` 扩展版本引用 |
| `DECADE_UI_CDN_BASE` | jsDelivr 官方源 | `十周年UI` 图音/字体回退 CDN 前缀；设 `off` 禁用 |
| `ASSET_CDN_BASE` | jsDelivr 官方源 | 无名杀本体图音/扩展回退 CDN 前缀；设 `off` 禁用 |
| `HEARTBEAT_INTERVAL_MS` | `25000` | WebSocket 心跳间隔（毫秒） |
| `KEY_CHECK_TIMEOUT_MS` | `5000` | 客户端 `key` 握手超时（毫秒） |
| `MAX_CLIENTS` | `500` | 最大同时在线连接数 |
| `MAX_ROOMS` | `100` | 最大同时活跃房间数 |
| `MAX_PAYLOAD_BYTES` | `4194304` | 单条 WS 消息最大字节数 |
| `TRUST_PROXY` | `true` | 是否信任 `X-Forwarded-For` |
| `BANNED_KEYWORDS` | 空 | 约局敏感词（英文逗号分隔） |
| `BANNED_IPS` | 空 | 封禁 IP（英文逗号分隔） |
| `BANNED_KEYS` | 空 | 封禁 `onlineKey`（英文逗号分隔） |

## 检查与测试

```bash
npm run check
npm test
```
