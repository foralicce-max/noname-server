import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const panelDir = path.join(__dirname, "panel");
const webLayout = fs.readFileSync(path.join(__dirname, "web-layout.css"), "utf8");
const COMPRESSIBLE_EXTS = new Set([".html", ".htm", ".js", ".mjs", ".cjs", ".ts", ".css", ".json", ".svg", ".txt", ".md"]);
const MIN_COMPRESS_BYTES = 1024;
const MAX_COMPRESS_SOURCE_BYTES = 8 * 1024 * 1024;
const MAX_COMPRESS_CACHE_ENTRIES = 512;
const compressCache = new Map();
const BROTLI_OPTIONS = { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } };

const MIME_TYPES = {
	".html": "text/html; charset=utf-8",
	".htm": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".mjs": "text/javascript; charset=utf-8",
	".cjs": "text/javascript; charset=utf-8",
	".ts": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".map": "application/json; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
	".md": "text/markdown; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
	".jpeg": "image/jpeg",
	".gif": "image/gif",
	".webp": "image/webp",
	".ico": "image/x-icon",
	".bmp": "image/bmp",
	".mp3": "audio/mpeg",
	".ogg": "audio/ogg",
	".wav": "audio/wav",
	".m4a": "audio/mp4",
	".mp4": "video/mp4",
	".webm": "video/webm",
	".woff": "font/woff",
	".woff2": "font/woff2",
	".ttf": "font/ttf",
	".otf": "font/otf",
	".eot": "application/vnd.ms-fontobject",
	".wasm": "application/wasm",
};

const MUTATING_FS_ROUTES = new Set(["/writeFile", "/removeFile", "/createDir", "/removeDir"]);
const OPTIONAL_ASSET_DIRS = new Set(["extension", "image", "audio"]);
const DECADE_UI_EXT_NAME = "十周年UI";
const CLIENT_BRIDGE_TAG = '<script type="module" src="/_server/client-bridge.js"></script>';

const CLIENT_BRIDGE_SOURCE = `try {
	const mod = await import("noname");
	const lib = mod?.lib;
	if (lib && !lib.hallURL) {
		const proto = location.protocol === "https:" ? "wss:" : "ws:";
		lib.hallURL = proto + "//" + location.host + "/ws";
	}
} catch (err) {
	console.warn("[noname-server] 默认联机地址初始化跳过:", err);
}

try {
	const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
	const disabled = localStorage.getItem("noname_server_ambient_bg") === "off";
	if (!reduced && !disabled && !document.getElementById("noname-ambient-canvas")) {
		const mountAmbient = () => {
			if (!document.body || document.getElementById("noname-ambient-canvas")) return;
			const canvas = document.createElement("canvas");
			canvas.id = "noname-ambient-canvas";
			canvas.setAttribute("aria-hidden", "true");
			canvas.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:0;opacity:0.92;";
			document.body.prepend(canvas);
			const ctx = canvas.getContext("2d");
			if (!ctx) return;

			let width = 0;
			let height = 0;
			const resize = () => {
				const dpr = Math.min(window.devicePixelRatio || 1, 2);
				width = window.innerWidth;
				height = window.innerHeight;
				canvas.width = Math.max(1, Math.floor(width * dpr));
				canvas.height = Math.max(1, Math.floor(height * dpr));
				ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			};
			resize();
			window.addEventListener("resize", resize, { passive: true });

			const emberCount = Math.min(40, Math.max(20, Math.floor((width * height) / 36000)));
			const embers = Array.from({ length: emberCount }, () => ({
				x: Math.random() * width,
				y: Math.random() * height,
				r: 1.4 + Math.random() * 2.8,
				vx: (Math.random() - 0.5) * 0.35,
				vy: -0.35 - Math.random() * 0.65,
				a: 0.3 + Math.random() * 0.55,
				phase: Math.random() * Math.PI * 2,
			}));

			const petalCount = Math.min(18, Math.max(8, Math.floor((width * height) / 85000)));
			const petals = Array.from({ length: petalCount }, () => ({
				x: Math.random() * width,
				y: Math.random() * height,
				w: 5 + Math.random() * 6,
				h: 3 + Math.random() * 3.5,
				vx: 0.3 + Math.random() * 0.55,
				vy: 0.45 + Math.random() * 0.65,
				rot: Math.random() * Math.PI * 2,
				vrot: (Math.random() - 0.5) * 0.03,
				a: 0.28 + Math.random() * 0.38,
				phase: Math.random() * Math.PI * 2,
			}));

			const mists = [
				{ yRatio: 0.78, speed: 0.09, radius: 0.38, alpha: 0.12, offset: 0 },
				{ yRatio: 0.26, speed: -0.06, radius: 0.34, alpha: 0.09, offset: 2.1 },
			];

			let rafId = 0;
			const tick = now => {
				ctx.clearRect(0, 0, width, height);
				const t = now * 0.001;

				// Breathing warm center aura
				const auraPulse = 0.09 + 0.05 * Math.sin(t * 0.85);
				const auraRadius = Math.max(width, height) * (0.36 + 0.04 * Math.sin(t * 0.6));
				const aura = ctx.createRadialGradient(width * 0.5, height * 0.48, 0, width * 0.5, height * 0.48, auraRadius);
				aura.addColorStop(0, "rgba(255, 208, 120, " + auraPulse.toFixed(3) + ")");
				aura.addColorStop(0.55, "rgba(210, 140, 62, " + (auraPulse * 0.35).toFixed(3) + ")");
				aura.addColorStop(1, "rgba(0, 0, 0, 0)");
				ctx.fillStyle = aura;
				ctx.fillRect(0, 0, width, height);

				// Slow drifting mist clouds
				for (const m of mists) {
					const mx = width * (0.5 + 0.42 * Math.sin(t * m.speed + m.offset));
					const my = height * m.yRatio + Math.sin(t * 0.4 + m.offset) * 18;
					const mr = Math.max(width, height) * m.radius;
					const grad = ctx.createRadialGradient(mx, my, 0, mx, my, mr);
					grad.addColorStop(0, "rgba(245, 215, 165, " + m.alpha.toFixed(3) + ")");
					grad.addColorStop(1, "rgba(245, 215, 165, 0)");
					ctx.fillStyle = grad;
					ctx.beginPath();
					ctx.arc(mx, my, mr, 0, Math.PI * 2);
					ctx.fill();
				}

				// Rising golden embers
				for (const p of embers) {
					p.x += p.vx + Math.sin(t * 1.1 + p.phase) * 0.25;
					p.y += p.vy;
					if (p.y < -18) {
						p.y = height + 18;
						p.x = Math.random() * width;
					}
					if (p.x < -18) p.x = width + 18;
					if (p.x > width + 18) p.x = -18;
					const alpha = p.a * (0.6 + 0.4 * Math.sin(t * 2.1 + p.phase));
					const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3.4);
					grad.addColorStop(0, "rgba(255, 232, 168, " + alpha.toFixed(3) + ")");
					grad.addColorStop(0.35, "rgba(255, 192, 92, " + (alpha * 0.65).toFixed(3) + ")");
					grad.addColorStop(1, "rgba(255, 160, 50, 0)");
					ctx.fillStyle = grad;
					ctx.beginPath();
					ctx.arc(p.x, p.y, p.r * 3.4, 0, Math.PI * 2);
					ctx.fill();
				}

				// Gently tumbling warm petals
				for (const pt of petals) {
					pt.x += pt.vx + Math.sin(t * 0.9 + pt.phase) * 0.35;
					pt.y += pt.vy;
					pt.rot += pt.vrot;
					if (pt.y > height + 24 || pt.x > width + 24) {
						if (Math.random() < 0.6) {
							pt.x = Math.random() * width;
							pt.y = -20;
						} else {
							pt.x = -20;
							pt.y = Math.random() * height * 0.7;
						}
					}
					ctx.save();
					ctx.translate(pt.x, pt.y);
					ctx.rotate(pt.rot);
					ctx.fillStyle = "rgba(255, 210, 185, " + pt.a.toFixed(3) + ")";
					ctx.beginPath();
					ctx.ellipse(0, 0, pt.w, pt.h, 0, 0, Math.PI * 2);
					ctx.fill();
					ctx.restore();
				}

				rafId = requestAnimationFrame(tick);
			};

			document.addEventListener("visibilitychange", () => {
				if (document.hidden) {
					cancelAnimationFrame(rafId);
				} else {
					rafId = requestAnimationFrame(tick);
				}
			});
			rafId = requestAnimationFrame(tick);
		};
		// Keep full-screen drawing off the main thread's extension startup path.
		const { lib } = await import("noname");
		if (Array.isArray(lib.arenaReady)) {
			lib.arenaReady.push(() => setTimeout(mountAmbient, 0));
		} else {
			mountAmbient();
		}
	}
} catch (err) {
	console.warn("[noname-server] 动态氛围背景初始化跳过:", err);
}
`;

function sendJson(res, statusCode, payload, method = "GET") {
	const body = JSON.stringify(payload);
	res.writeHead(statusCode, {
		"Content-Type": "application/json; charset=utf-8",
		"Cache-Control": "no-store",
		"X-Content-Type-Options": "nosniff",
		"Content-Length": Buffer.byteLength(body),
	});
	res.end(method === "HEAD" ? undefined : body);
}

function sendText(res, statusCode, contentType, body, method = "GET", extraHeaders = {}) {
	const raw = Buffer.isBuffer(body) ? body : Buffer.from(body, "utf-8");
	const cacheControl = extraHeaders["Cache-Control"];
	const isNoStore = typeof cacheControl === "string" && /\bno-store\b/i.test(cacheControl);
	let etag;
	if (statusCode === 200 && !isNoStore && !extraHeaders.ETag) {
		const hash = crypto.createHash("sha1").update(raw).digest("base64url").slice(0, 16);
		etag = `W/"${raw.length}-${hash}"`;
		const ifNoneMatch = res.req?.headers?.["if-none-match"];
		if (typeof ifNoneMatch === "string" && ifNoneMatch === etag) {
			res.writeHead(304, {
				ETag: etag,
				"X-Content-Type-Options": "nosniff",
				...extraHeaders,
			});
			res.end();
			return;
		}
	}
	const enc =
		raw.length >= MIN_COMPRESS_BYTES &&
		raw.length <= MAX_COMPRESS_SOURCE_BYTES &&
		/(text\/|application\/json|image\/svg\+xml)/i.test(contentType)
			? pickEncoding(res.req)
			: null;
	let out = raw;
	if (enc === "br") {
		out = zlib.brotliCompressSync(raw, BROTLI_OPTIONS);
	} else if (enc === "gzip") {
		out = zlib.gzipSync(raw, { level: 6 });
	}
	const headers = {
		"Content-Type": contentType,
		"X-Content-Type-Options": "nosniff",
		"Content-Length": out.length,
		...(etag ? { ETag: etag } : {}),
		...extraHeaders,
	};
	if (enc) {
		headers["Content-Encoding"] = enc;
		headers.Vary = "Accept-Encoding";
	}
	res.writeHead(statusCode, headers);
	res.end(method === "HEAD" ? undefined : out);
}

function fsSuccess(res, data, method = "GET") {
	sendJson(res, 200, { success: true, code: 200, data }, method);
}

function fsFailure(res, statusCode, errorMsg, method = "GET") {
	sendJson(res, statusCode, { success: false, code: statusCode, errorMsg }, method);
}

function parseSafeSegments(rawPath, { allowPnpm = true } = {}) {
	if (typeof rawPath !== "string" || rawPath.includes("\0") || rawPath.includes("\\")) {
		return null;
	}
	const trimmed = rawPath.replace(/^\/+/, "");
	if (!trimmed) return [];
	const parts = trimmed.split("/");
	const clean = [];
	for (let i = 0; i < parts.length; i++) {
		const seg = parts[i];
		if (!seg || seg === ".") continue;
		if (seg === "..") return null;
		if (seg.startsWith(".")) {
			const isAllowedPnpm = allowPnpm && seg === ".pnpm" && clean[clean.length - 1] === "node_modules";
			if (!isAllowedPnpm) return null;
		}
		clean.push(seg);
	}
	return clean;
}

function resolveInside(rootDir, segments) {
	const resolvedRoot = path.resolve(rootDir);
	const target = path.resolve(resolvedRoot, ...segments);
	const prefix = resolvedRoot.endsWith(path.sep) ? resolvedRoot : resolvedRoot + path.sep;
	if (target !== resolvedRoot && !target.startsWith(prefix)) {
		return null;
	}
	return target;
}

function isOptionalAssetPath(segments) {
	return segments.length > 0 && OPTIONAL_ASSET_DIRS.has(segments[0]);
}

function pickEncoding(req) {
	const enc = req?.headers?.["accept-encoding"];
	if (typeof enc !== "string") return null;
	if (/\bbr\b/i.test(enc)) return "br";
	if (/\bgzip\b/i.test(enc)) return "gzip";
	return null;
}

function getCacheHeader(ext, relPath) {
	if (ext === ".html" || relPath === "service-worker.js") return "no-cache";
	if ([".woff", ".woff2", ".ttf", ".otf", ".eot"].includes(ext)) {
		return "public, max-age=604800, immutable";
	}
	if (relPath.startsWith("node_modules/.pnpm/") && [".js", ".mjs", ".cjs", ".css"].includes(ext)) {
		return "public, max-age=604800, immutable";
	}
	if ([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico", ".mp3", ".ogg", ".wav", ".m4a", ".mp4", ".webm", ".skel", ".atlas"].includes(ext)) {
		return "public, max-age=604800";
	}
	if ([".js", ".mjs", ".css"].includes(ext)) {
		return "public, max-age=86400";
	}
	return "public, max-age=300";
}

function injectClientBridge(html) {
	if (html.includes("/_server/client-bridge.js")) return html;
	if (/<\/head>/i.test(html)) {
		return html.replace(/<\/head>/i, `  ${CLIENT_BRIDGE_TAG}\n</head>`);
	}
	return `${CLIENT_BRIDGE_TAG}\n${html}`;
}

function renderMissingClientPage(version) {
	return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="color-scheme" content="light dark" />
  <title>无名杀网页端尚未安装 | 无名杀联机服务器</title>
  <link rel="stylesheet" href="/_panel/styles.css" />
</head>
<body>
  <main class="missing-shell">
    <h1>网页端资源尚未就绪</h1>
    <p>联机服务已正常运行，但尚未检测到无名杀客户端文件（目标版本：<code>${version}</code>）。</p>
    <p>请在服务器目录执行 <code>npm run setup:client</code>（或全量离线包 <code>npm run setup:client:full</code>）后刷新本页。</p>
    <p><a class="btn btn-primary" href="/panel">前往联机状态与连接指引</a></p>
  </main>
</body>
</html>`;
}

async function resolveVueBundle(clientDir) {
	const pnpmDir = path.join(clientDir, "node_modules", ".pnpm");
	try {
		const entries = await fsp.readdir(pnpmDir);
		const vueEntry = entries.find(name => name.startsWith("vue@"));
		if (vueEntry) {
			const candidate = path.join(pnpmDir, vueEntry, "node_modules", "vue", "dist", "vue.esm-browser.js");
			const stat = await fsp.stat(candidate);
			if (stat.isFile()) return candidate;
		}
	} catch {
		// fall back to game/vue.esm-browser.js
	}

	const fallback = path.join(clientDir, "game", "vue.esm-browser.js");
	try {
		const stat = await fsp.stat(fallback);
		if (stat.isFile()) return fallback;
	} catch {
		// not found
	}
	return null;
}

async function serveFile(res, filePath, method, { contentType, cacheControl = "no-cache", extraHeaders = {} } = {}) {
	let stat;
	try {
		stat = await fsp.stat(filePath);
		if (!stat.isFile()) return false;
	} catch {
		return false;
	}

	const ext = path.extname(filePath).toLowerCase();
	const etag = `W/"${stat.size}-${Math.floor(stat.mtimeMs)}"`;
	const ifNoneMatch = res.req?.headers?.["if-none-match"];
	if (typeof ifNoneMatch === "string" && ifNoneMatch === etag) {
		res.writeHead(304, {
			ETag: etag,
			"Cache-Control": cacheControl,
			"X-Content-Type-Options": "nosniff",
			...extraHeaders,
		});
		res.end();
		return true;
	}

	const enc =
		COMPRESSIBLE_EXTS.has(ext) &&
		stat.size >= MIN_COMPRESS_BYTES &&
		stat.size <= MAX_COMPRESS_SOURCE_BYTES
			? pickEncoding(res.req)
			: null;

	if (enc) {
		const cacheKey = `${filePath}\0${enc}`;
		let entry = compressCache.get(cacheKey);
		if (!entry || entry.size !== stat.size || entry.mtimeMs !== stat.mtimeMs) {
			const raw = await fsp.readFile(filePath);
			const buf = await new Promise((resolve, reject) => {
				if (enc === "br") {
					zlib.brotliCompress(raw, BROTLI_OPTIONS, (err, out) => (err ? reject(err) : resolve(out)));
				} else {
					zlib.gzip(raw, { level: 6 }, (err, out) => (err ? reject(err) : resolve(out)));
				}
			});
			entry = { size: stat.size, mtimeMs: stat.mtimeMs, buf };
			if (compressCache.size >= MAX_COMPRESS_CACHE_ENTRIES) {
				const oldestKey = compressCache.keys().next().value;
				if (oldestKey !== undefined) compressCache.delete(oldestKey);
			}
			compressCache.set(cacheKey, entry);
		}
		res.writeHead(200, {
			"Content-Type": contentType || MIME_TYPES[ext] || "application/octet-stream",
			"Content-Length": entry.buf.length,
			"Content-Encoding": enc,
			Vary: "Accept-Encoding",
			ETag: etag,
			"Cache-Control": cacheControl,
			"X-Content-Type-Options": "nosniff",
			...extraHeaders,
		});
		res.end(method === "HEAD" ? undefined : entry.buf);
		return true;
	}

	const headers = {
		"Content-Type": contentType || MIME_TYPES[ext] || "application/octet-stream",
		"Content-Length": stat.size,
		ETag: etag,
		"Cache-Control": cacheControl,
		"X-Content-Type-Options": "nosniff",
		...extraHeaders,
	};
	res.writeHead(200, headers);
	if (method === "HEAD") {
		res.end();
		return true;
	}

	await new Promise(resolve => {
		const stream = fs.createReadStream(filePath);
		stream.on("error", () => {
			if (!res.headersSent) {
				res.writeHead(500);
			}
			res.end();
			resolve();
		});
		stream.on("end", resolve);
		stream.pipe(res);
	});
	return true;
}

export function createHttpHandler({ config, lobby, startedAt = new Date().toISOString() }) {
	const startedAtMs = Date.parse(startedAt) || Date.now();
	let cachedVuePath;
	let vueCheckedForDir = "";

	let cachedDecadeUi;
	let decadeCheckedForDir = "";

	function getDecadeUiInfo() {
		const extDir = path.join(config.clientDir, "extension", DECADE_UI_EXT_NAME);
		const manifestPath = path.join(extDir, ".decadeui-manifest.json");
		const entryPath = path.join(extDir, "extension.js");
		let manifestMtime = 0;
		try {
			manifestMtime = fs.statSync(manifestPath).mtimeMs;
		} catch {
			manifestMtime = 0;
		}
		if (
			decadeCheckedForDir === config.clientDir &&
			cachedDecadeUi &&
			cachedDecadeUi.manifestMtime === manifestMtime
		) {
			return cachedDecadeUi;
		}

		const installed = fs.existsSync(entryPath);
		let version = "1.6.0";
		let manifest = null;
		let fileSet = new Set();

		if (manifestMtime > 0) {
			try {
				const parsed = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));
				if (parsed && typeof parsed === "object") {
					manifest = parsed;
					if (typeof parsed.version === "string" && parsed.version) version = parsed.version;
					if (Array.isArray(parsed.files)) {
						fileSet = new Set(parsed.files);
					}
				}
			} catch {
				manifest = null;
			}
		} else if (installed) {
			try {
				const infoRaw = fs.readFileSync(path.join(extDir, "info.json"), "utf-8");
				const info = JSON.parse(infoRaw);
				if (typeof info.version === "string" && info.version) version = info.version;
			} catch {
				// keep fallback version
			}
		}

		cachedDecadeUi = { installed, version, manifest, fileSet, manifestMtime };
		decadeCheckedForDir = config.clientDir;
		return cachedDecadeUi;
	}

	function lookupVirtualDecadeEntry(segments) {
		if (segments.length < 2 || segments[0] !== "extension" || segments[1] !== DECADE_UI_EXT_NAME) {
			return null;
		}
		const info = getDecadeUiInfo();
		if (!info.manifest) return null;
		const subPath = segments.slice(2).join("/");
		const dirs = info.manifest.dirs;
		if (dirs && typeof dirs === "object" && Object.hasOwn(dirs, subPath)) {
			return { type: "directory", listing: dirs[subPath] };
		}
		if (subPath && info.fileSet.has(subPath)) {
			return { type: "file" };
		}
		return null;
	}

	function getBundleStatus() {
		const indexPath = path.join(config.clientDir, "index.html");
		const clientReady = fs.existsSync(indexPath);
		let version = config.nonameVersion;
		let assetMode = "missing";

		if (clientReady) {
			try {
				const metaRaw = fs.readFileSync(path.join(config.clientDir, ".noname-bundle.json"), "utf-8");
				const meta = JSON.parse(metaRaw);
				if (typeof meta.version === "string" && meta.version) version = meta.version;
				if (meta.mode === "full") assetMode = "full";
				else assetMode = config.assetCdnBase ? "hybrid-cdn" : "core-only";
			} catch {
				assetMode = config.assetCdnBase ? "hybrid-cdn" : "core-only";
			}
		}

		const decadeInfo = getDecadeUiInfo();
		let uiPreset = "classic";
		if (config.defaultUiStyle !== "classic" && decadeInfo.installed) {
			if (config.defaultUiStyle === "off") uiPreset = "shousha";
			else if (config.defaultUiStyle === "on") uiPreset = "decade";
			else uiPreset = config.defaultUiStyle;
		}

		return { clientReady, version, assetMode, uiPreset };
	}

	async function getVuePath() {
		if (vueCheckedForDir === config.clientDir && cachedVuePath !== undefined) {
			return cachedVuePath;
		}
		cachedVuePath = await resolveVueBundle(config.clientDir);
		vueCheckedForDir = config.clientDir;
		return cachedVuePath;
	}

	function redirectToCdn(res, segments, method) {
		if (segments.length >= 2 && segments[0] === "extension" && segments[1] === DECADE_UI_EXT_NAME) {
			if (!config.decadeUiCdnBase || segments.length === 2) {
				return false;
			}
			const encoded = segments.slice(2).map(s => encodeURIComponent(s)).join("/");
			const location = `${config.decadeUiCdnBase}/${encoded}`;
			res.writeHead(302, {
				Location: location,
				"Cache-Control": "public, max-age=86400",
				"X-Content-Type-Options": "nosniff",
			});
			res.end(method === "HEAD" ? undefined : "");
			return true;
		}

		if (segments[0] === "extension") {
			return false;
		}
		if (!config.assetCdnBase || segments.length === 0 || !isOptionalAssetPath(segments)) {
			return false;
		}
		const encoded = segments.map(s => encodeURIComponent(s)).join("/");
		const location = `${config.assetCdnBase}/${encoded}`;
		res.writeHead(302, {
			Location: location,
			"Cache-Control": "public, max-age=86400",
			"X-Content-Type-Options": "nosniff",
		});
		res.end(method === "HEAD" ? undefined : "");
		return true;
	}

	async function handleFsRead(reqUrl, pathname, res, method) {
		if (pathname === "/checkFile" || pathname === "/checkDir") {
			const rawName = pathname === "/checkFile" ? reqUrl.searchParams.get("fileName") : reqUrl.searchParams.get("dir");
			const segments = parseSafeSegments(rawName ?? "");
			if (segments === null) return fsFailure(res, 400, "EINVAL: 非法路径", method);
			const full = resolveInside(config.clientDir, segments);
			if (!full) return fsFailure(res, 400, "EINVAL: 路径越界", method);

			try {
				const stat = await fsp.stat(full);
				return fsSuccess(res, stat.isFile() ? "file" : "directory", method);
			} catch {
				const virtualEntry = lookupVirtualDecadeEntry(segments);
				if (virtualEntry) {
					return fsSuccess(res, virtualEntry.type, method);
				}
				if (segments.length === 1 && segments[0] === "extension") {
					return fsSuccess(res, "directory", method);
				}
				return fsSuccess(res, {}, method);
			}
		}

		if (pathname === "/getFileList") {
			const rawDir = reqUrl.searchParams.get("dir") ?? "";
			const segments = parseSafeSegments(rawDir);
			if (segments === null) return fsFailure(res, 400, "EINVAL: 非法路径", method);
			const full = resolveInside(config.clientDir, segments);
			if (!full) return fsFailure(res, 400, "EINVAL: 路径越界", method);

			const virtualEntry = lookupVirtualDecadeEntry(segments);
			try {
				const stat = await fsp.stat(full);
				if (!stat.isDirectory()) return fsFailure(res, 400, "ENOTDIR: 路径不是文件夹", method);
				const entries = await fsp.readdir(full, { withFileTypes: true });
				const folderSet = new Set();
				const fileSet = new Set();
				for (const entry of entries) {
					if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
					if (entry.isDirectory()) folderSet.add(entry.name);
					else fileSet.add(entry.name);
				}
				if (virtualEntry?.type === "directory" && virtualEntry.listing) {
					for (const name of virtualEntry.listing.folders || []) folderSet.add(name);
					for (const name of virtualEntry.listing.files || []) fileSet.add(name);
				}
				const folders = [...folderSet].sort((a, b) => a.localeCompare(b));
				const files = [...fileSet].sort((a, b) => a.localeCompare(b));
				return fsSuccess(res, { folders, files }, method);
			} catch (err) {
				if (err && err.code === "ENOENT") {
					if (virtualEntry?.type === "directory" && virtualEntry.listing) {
						return fsSuccess(
							res,
							{
								folders: [...(virtualEntry.listing.folders || [])],
								files: [...(virtualEntry.listing.files || [])],
							},
							method,
						);
					}
					if (isOptionalAssetPath(segments)) {
						return fsSuccess(res, { folders: [], files: [] }, method);
					}
				}
				return fsFailure(res, 404, `ENOENT: 目录不存在 (${rawDir})`, method);
			}
		}

		if (pathname === "/readFile" || pathname === "/readFileAsText") {
			const rawName = reqUrl.searchParams.get("fileName") ?? "";
			const segments = parseSafeSegments(rawName);
			if (segments === null || segments.length === 0) {
				return fsFailure(res, 400, "EINVAL: 非法文件路径", method);
			}
			const full = resolveInside(config.clientDir, segments);
			if (!full) return fsFailure(res, 400, "EINVAL: 路径越界", method);

			try {
				if (pathname === "/readFileAsText") {
					const text = await fsp.readFile(full, "utf-8");
					return fsSuccess(res, text, method);
				}
				const buf = await fsp.readFile(full);
				return fsSuccess(res, [...new Uint8Array(buf)], method);
			} catch {
				return fsFailure(res, 404, `ENOENT: 文件不存在 (${rawName})`, method);
			}
		}

		return false;
	}

	return async function httpHandler(req, res) {
		const method = req.method || "GET";
		const rawPathOnly = (req.url || "/").split(/[?#]/, 1)[0];
		let rawDecodedPath;
		try {
			rawDecodedPath = decodeURIComponent(rawPathOnly);
		} catch {
			return sendJson(res, 400, { error: "Invalid URL encoding" }, method);
		}
		if (
			rawDecodedPath.includes("\0") ||
			rawDecodedPath.includes("\\") ||
			rawDecodedPath.split("/").includes("..")
		) {
			return sendText(res, 403, "text/plain; charset=utf-8", "Forbidden", method);
		}

		let reqUrl;
		try {
			reqUrl = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
		} catch {
			return sendJson(res, 400, { error: "Bad Request" }, method);
		}

		let pathname;
		try {
			pathname = decodeURIComponent(reqUrl.pathname);
		} catch {
			return sendJson(res, 400, { error: "Invalid URL encoding" }, method);
		}

		if (pathname.includes("\0")) {
			return sendJson(res, 400, { error: "Invalid path" }, method);
		}

		if (MUTATING_FS_ROUTES.has(pathname)) {
			return fsFailure(res, 403, "EACCES: 只读服务器禁止写入文件", method);
		}

		if (method === "OPTIONS") {
			res.writeHead(204, {
				"Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
				"Access-Control-Allow-Headers": "Content-Type",
			});
			res.end();
			return;
		}

		if (method !== "GET" && method !== "HEAD") {
			return sendJson(res, 405, { error: "Method Not Allowed" }, method);
		}

		// Health and live lobby status endpoints
		if (pathname === "/healthz") {
			const { clientReady, version, assetMode, uiPreset } = getBundleStatus();
			return sendJson(
				res,
				200,
				{
					ok: true,
					version,
					clientReady,
					assetMode,
					uiPreset,
					uptimeSec: Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)),
				},
				method,
			);
		}

		if (pathname === "/api/status") {
			const { clientReady, version, assetMode, uiPreset } = getBundleStatus();
			return sendJson(
				res,
				200,
				{
					serverName: config.serverName,
					version,
					clientReady,
					assetMode,
					uiPreset,
					uptimeSec: Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)),
					startedAt,
					...lobby.getSnapshot(),
				},
				method,
			);
		}

		// Status panel UI
		if (pathname === "/panel" || pathname === "/panel/") {
			const served = await serveFile(res, path.join(panelDir, "index.html"), method, {
				contentType: "text/html; charset=utf-8",
				cacheControl: "no-cache",
			});
			if (served) return;
		}
		if (pathname === "/_panel/styles.css") {
			const served = await serveFile(res, path.join(panelDir, "styles.css"), method, {
				contentType: "text/css; charset=utf-8",
				cacheControl: "no-cache",
			});
			if (served) return;
		}
		if (pathname === "/_panel/app.js") {
			const served = await serveFile(res, path.join(panelDir, "app.js"), method, {
				contentType: "text/javascript; charset=utf-8",
				cacheControl: "no-cache",
			});
			if (served) return;
		}

		// Client bridge setting lib.hallURL to this server's WS endpoint (or configured remote hall for desktop builds)
		if (pathname === "/_server/client-bridge.js") {
			const bridgeBody = config.defaultHallUrl
				? CLIENT_BRIDGE_SOURCE.replace(
						'lib.hallURL = proto + "//" + location.host + "/ws";',
						`lib.hallURL = ${JSON.stringify(config.defaultHallUrl)};`,
					)
				: CLIENT_BRIDGE_SOURCE;
			return sendText(res, 200, "text/javascript; charset=utf-8", bridgeBody, method, {
				"Cache-Control": "no-cache",
			});
		}

		// Virtual JS response for Noname JIT probe (required on non-localhost HTTPS origins)
		if (pathname === "/jit-test.ts" || pathname.endsWith("/jit-test.ts")) {
			return sendText(
				res,
				200,
				"text/javascript; charset=utf-8",
				'export const text = "ts文件导入成功";\n',
				method,
				{ "Cache-Control": "no-cache" },
			);
		}

		// Serve bundled Vue ESM browser script when index.html requests bare /vue
		if (pathname === "/vue" || pathname.startsWith("/vue/")) {
			const vuePath = await getVuePath();
			if (vuePath) {
				const served = await serveFile(res, vuePath, method, {
					contentType: "text/javascript; charset=utf-8",
					cacheControl: "public, max-age=86400",
				});
				if (served) return;
			}
			return sendText(res, 404, "text/plain; charset=utf-8", "Vue bundle not found", method);
		}

		// Service worker with root scope header
		if (pathname === "/service-worker.js") {
			const served = await serveFile(res, path.join(config.clientDir, "service-worker.js"), method, {
				contentType: "text/javascript; charset=utf-8",
				cacheControl: "no-cache",
				extraHeaders: { "Service-Worker-Allowed": "/" },
			});
			if (served) return;
			return sendText(res, 404, "text/plain; charset=utf-8", "service-worker.js not found", method);
		}

		// Default game/config.json with auto-imported Shousha UI defaults
		if (pathname === "/game/config.json") {
			const cfgPath = path.join(config.clientDir, "game", "config.json");
			try {
				const raw = await fsp.readFile(cfgPath, "utf-8");
				const decadeInfo = getDecadeUiInfo();
				const useDecade = config.defaultUiStyle !== "classic" && decadeInfo.installed;
				if (!useDecade) {
					return sendText(res, 200, "application/json; charset=utf-8", raw, method, { "Cache-Control": "no-cache" });
				}
				const parsed = JSON.parse(raw);
				const extensions = Array.isArray(parsed.extensions) ? [...parsed.extensions] : [];
				if (!extensions.includes(DECADE_UI_EXT_NAME)) {
					extensions.push(DECADE_UI_EXT_NAME);
				}
				Object.assign(parsed, {
					layout: "nova",
					card_style: parsed.card_style || "default",
					image_background:
						parsed.image_background && parsed.image_background !== "default"
							? parsed.image_background
							: "ol_bg",
					extension_十周年UI_enable: true,
					extension_十周年UI_newDecadeStyle: config.defaultUiStyle,
					extension_十周年UI_chupaizhishi: "shousha",
					extension_十周年UI_aloneEquip: true,
					extension_十周年UI_welcomeVersion: decadeInfo.version || "1.6.0",
				});
				parsed.extension_auto_import = true;
				parsed.extensions = extensions;
				return sendText(res, 200, "application/json; charset=utf-8", JSON.stringify(parsed), method, {
					"Cache-Control": "no-cache",
				});
			} catch {
				return sendText(res, 404, "text/plain; charset=utf-8", "config.json not found", method);
			}
		}

		// Fix decadeUI layout.css resetting html background-image with `background:` shorthand
		// and prevent empty .dialog.prompt overlays from blocking clicks on online room-creation menus.
		if (pathname === `/extension/${DECADE_UI_EXT_NAME}/src/styles/layout.css`) {
			const layoutCssPath = path.join(config.clientDir, "extension", DECADE_UI_EXT_NAME, "src", "styles", "layout.css");
			try {
				const rawCss = await fsp.readFile(layoutCssPath, "utf-8");
				const patchedCss =
					rawCss.replace(
						/(html\s*\{[^}]*?)background\s*:\s*rgb\(\s*60\s*,\s*60\s*,\s*60\s*\)\s*;/i,
						"$1background-color: rgb(60, 60, 60);",
					) +
					`
/* noname-server fix: empty prompt overlays must not block room-creation / menu clicks,
 * while online lobby room-list dialogs (.fullheight.fullwidth.fixed.noupdate) and .pointerdiv rows stay clickable */
#arena.decadeUI > .dialog.prompt:not(.fullheight),
#arena.decadeUI > .dialog.prompt:not(.fullheight) > .content-container,
#arena.decadeUI > .dialog.prompt:not(.fullheight) > .content-container > .content {
	pointer-events: none;
}
#arena.decadeUI > .dialog.prompt .button,
#arena.decadeUI > .dialog.prompt .pointerdiv,
#arena.decadeUI > .dialog.prompt button,
#arena.decadeUI > .dialog.prompt a,
#arena.decadeUI > .dialog.prompt input {
	pointer-events: auto;
}
#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate,
#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate > .content-container,
#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate > .content-container > .content,
#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate .pointerdiv {
	pointer-events: auto;
}
.menu-container.centermenu {
	z-index: 14;
}
${webLayout}
#noname-ambient-canvas {
	position: fixed !important;
	inset: 0 !important;
	width: 100vw !important;
	height: 100vh !important;
	pointer-events: none !important;
	z-index: 0 !important;
}
`;
				return sendText(res, 200, "text/css; charset=utf-8", patchedCss, method, {
					"Cache-Control": "no-cache",
				});
			} catch {
				// fall through to static/CDN handling
			}
		}

		// Patch decadeUI loader.js: remove Date.now() cache-busting so spine.js/laya stay cached,
		// and retry transient script errors up to 2 times before failing.
		if (pathname === `/extension/${DECADE_UI_EXT_NAME}/src/core/loader.js`) {
			const loaderJsPath = path.join(config.clientDir, "extension", DECADE_UI_EXT_NAME, "src", "core", "loader.js");
			try {
				const rawJs = await fsp.readFile(loaderJsPath, "utf-8");
				const patchedJs = rawJs
					.replaceAll("`${path}?v=${version}&t=${Date.now()}`", "`${path}?v=${version}`")
					.replace(
						/return new Promise\(\(resolve, reject\) => \{[\s\S]*?document\.head\.appendChild\(script\);\s*\}\);/,
						`return new Promise((resolve, reject) => {
		const loadAttempt = attempt => {
			const el = document.createElement("script");
			el.src = attempt === 0 ? \`\${path}?v=\${version}\` : \`\${path}?v=\${version}&retry=\${attempt}\`;
			el.onload = () => {
				el.remove();
				resolve(el);
			};
			el.onerror = () => {
				el.remove();
				if (attempt < 2) {
					setTimeout(() => loadAttempt(attempt + 1), 300 * (attempt + 1));
				} else {
					reject(new Error(\`Failed to load script: \${path}\`));
				}
			};
			document.head.appendChild(el);
		};
		loadAttempt(0);
	});`,
					);
				return sendText(res, 200, "text/javascript; charset=utf-8", patchedJs, method, {
					"Cache-Control": "no-cache",
				});
			} catch {
				// fall through to static/CDN handling
			}
		}

		// Core bundles have no character directory. Skip the redirect for these
		// portraits, but leave full bundles, local art and custom asset URLs alone.
		if (pathname === "/noname/init/polyfill.js" && config.assetCdnBase &&
			!fs.existsSync(path.join(config.clientDir, "image", "character"))) {
			const source = await fsp.readFile(path.join(config.clientDir, "noname/init/polyfill.js"), "utf8").catch(() => null);
			const marker = "HTMLDivElement.prototype.setBackgroundImage = function(img) {";
			if (source?.includes(marker)) {
				const base = JSON.stringify(config.assetCdnBase + "/");
				const fallback = config.nonameVersion === "v1.11.7" ? "image/character/fazheng.jpg" : "";
				const patched = source
					.replace(marker, () => marker + `
  const imageUrl = (file) => {
    if (lib.assetURL || !/^image\\/character\\/[a-zA-Z0-9_-]+\\.jpg$/.test(file)) return lib.assetURL + file;
    const fallback = ${JSON.stringify(fallback)};
    return ${base} + (fallback && file === "image/character/huan_fazheng.jpg" ? fallback : file);
  };`)
					.replace('`url("${lib.assetURL}${v}")`', '`url("${imageUrl(v)}")`')
					.replace('`url("${lib.assetURL}${img}")`', '`url("${imageUrl(img)}")`');
				return sendText(res, 200, "text/javascript; charset=utf-8", patched, method, {
					"Cache-Control": "no-cache",
				});
			}
		}

		// Fix upstream circular import TDZ crash: noname/get/index.js <-> noname/get/promises.js
		if (pathname === "/noname/get/index.js") {
			const getIndexPath = path.join(config.clientDir, "noname", "get", "index.js");
			try {
				const rawJs = await fsp.readFile(getIndexPath, "utf-8");
				const patchedJs = rawJs.replace(
					'import { Promises } from "./promises.js";',
					"class Promises { zip() { return new Promise((resolve) => get.zip(resolve)); } }",
				);
				return sendText(res, 200, "text/javascript; charset=utf-8", patchedJs, method, {
					"Cache-Control": "no-cache",
				});
			} catch {
				// fall through to static serving
			}
		}

		// Read-only Noname filesystem compatibility endpoints
		if (
			pathname === "/checkFile" ||
			pathname === "/checkDir" ||
			pathname === "/getFileList" ||
			pathname === "/readFile" ||
			pathname === "/readFileAsText"
		) {
			await handleFsRead(reqUrl, pathname, res, method);
			return;
		}

		// Web client entry with automatic hallURL bridge injection
		if (pathname === "/" || pathname === "/index.html") {
			const indexPath = path.join(config.clientDir, "index.html");
			try {
				const rawHtml = await fsp.readFile(indexPath, "utf-8");
				const patched = injectClientBridge(rawHtml);
				return sendText(res, 200, "text/html; charset=utf-8", patched, method, {
					"Cache-Control": "no-cache",
				});
			} catch {
				return sendText(
					res,
					503,
					"text/html; charset=utf-8",
					renderMissingClientPage(config.nonameVersion),
					method,
					{ "Cache-Control": "no-store" },
				);
			}
		}

		// Mode smart resolution: /mode/<name>/index.js -> fallback /mode/<name>.js
		const modeMatch = pathname.match(/^\/mode\/([^/]+)\/index\.js$/);
		if (modeMatch) {
			const modeName = modeMatch[1];
			if (!modeName.includes("..") && !modeName.startsWith(".")) {
				const dirCandidate = resolveInside(config.clientDir, ["mode", modeName, "index.js"]);
				if (dirCandidate && (await serveFile(res, dirCandidate, method, { contentType: "text/javascript; charset=utf-8", cacheControl: "public, max-age=3600" }))) {
					return;
				}
				const fileCandidate = resolveInside(config.clientDir, ["mode", `${modeName}.js`]);
				if (fileCandidate && (await serveFile(res, fileCandidate, method, { contentType: "text/javascript; charset=utf-8", cacheControl: "public, max-age=3600" }))) {
					return;
				}
			}
			return sendText(res, 404, "text/plain; charset=utf-8", "Mode Not Found", method);
		}

		// Safe static file serving from public/noname/ (allows node_modules/.pnpm/)
		const segments = parseSafeSegments(pathname, { allowPnpm: true });
		if (segments === null) {
			return sendText(res, 403, "text/plain; charset=utf-8", "Forbidden", method);
		}

		const fullPath = resolveInside(config.clientDir, segments);
		if (!fullPath) {
			return sendText(res, 403, "text/plain; charset=utf-8", "Forbidden", method);
		}

		const relPath = segments.join("/");
		const ext = path.extname(fullPath).toLowerCase();
		const served = await serveFile(res, fullPath, method, {
			cacheControl: getCacheHeader(ext, relPath),
		});
		if (served) return;

		if (relPath === "favicon.ico") {
			res.writeHead(204);
			return res.end();
		}
		if (relPath === "preload.js" && config.nonameVersion === "v1.11.7") {
			// Let entry.js select its own native initializer when a bridge exists.
			return sendText(res, 200, "text/javascript; charset=utf-8", `
if (typeof window.require === "function" || window.cordova || window.NonameAndroidBridge || window.noname_shijianInterfaces) {
	throw new Error("Use native initializer");
}
export { default } from "/noname/init/browser.js";
`, method, { "Cache-Control": "no-cache" });
		}
		if (relPath === "image/character/huan_fazheng.jpg" && config.nonameVersion === "v1.11.7") {
			// This release lacks the alternate portrait. Prefer local art when installed.
			segments[2] = "fazheng.jpg";
			if (await serveFile(res, path.join(config.clientDir, ...segments), method, {
				cacheControl: getCacheHeader(ext, relPath),
			})) return;
		}

		// Hybrid CDN redirect for missing heavy assets (image/, audio/, extension/)
		if (redirectToCdn(res, segments, method)) {
			return;
		}

		return sendText(res, 404, "text/plain; charset=utf-8", "Not Found", method);
	};
}
