package com.noname.shousha;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * In-process asset & API handler for Android WebView (via shouldInterceptRequest).
 * Eliminates local TCP ServerSocket so the app launches reliably 100% offline
 * without ERR_CONNECTION_REFUSED on HyperOS / VPN / proxy / IPv6 devices.
 */
public class LocalAssetServer {
    public static final String LOCAL_HOST = "noname.local";
    public static final String LOCAL_ORIGIN = "https://" + LOCAL_HOST;

    private static final String ASSET_ROOT = "www";
    private static final String DECADE_UI_NAME = "十周年UI";
    private static final String QHLY_NAME = "千幻聆音";
    private static final String NONAME_VERSION = "v1.11.7";
    private static final String DECADE_UI_REF = "31182847b16f820ab1cb738feeb0957459e5c99e";
    private static final String CORE_CDN_BASE =
            "https://cdn.jsdelivr.net/gh/libnoname/noname@" + NONAME_VERSION + "/apps/core";
    private static final String DECADE_CDN_BASE =
            "https://cdn.jsdelivr.net/gh/zziyoo/decadeUI@" + DECADE_UI_REF;
    private static final String DEFAULT_HALL_URL =
            "wss://noname-server-xwbycsdhia-uw.a.run.app/ws";

    private static final Set<String> OPTIONAL_ASSET_DIRS =
            new HashSet<>(Arrays.asList("extension", "image", "audio"));
    private static final Set<String> MUTATING_ROUTES =
            new HashSet<>(Arrays.asList("/writeFile", "/removeFile", "/createDir", "/removeDir"));
    private static final Map<String, String> MIME_TYPES = new HashMap<>();

    static {
        MIME_TYPES.put(".html", "text/html");
        MIME_TYPES.put(".htm", "text/html");
        MIME_TYPES.put(".js", "text/javascript");
        MIME_TYPES.put(".mjs", "text/javascript");
        MIME_TYPES.put(".cjs", "text/javascript");
        MIME_TYPES.put(".ts", "text/javascript");
        MIME_TYPES.put(".css", "text/css");
        MIME_TYPES.put(".json", "application/json");
        MIME_TYPES.put(".map", "application/json");
        MIME_TYPES.put(".txt", "text/plain");
        MIME_TYPES.put(".md", "text/markdown");
        MIME_TYPES.put(".svg", "image/svg+xml");
        MIME_TYPES.put(".png", "image/png");
        MIME_TYPES.put(".jpg", "image/jpeg");
        MIME_TYPES.put(".jpeg", "image/jpeg");
        MIME_TYPES.put(".gif", "image/gif");
        MIME_TYPES.put(".webp", "image/webp");
        MIME_TYPES.put(".ico", "image/x-icon");
        MIME_TYPES.put(".bmp", "image/bmp");
        MIME_TYPES.put(".mp3", "audio/mpeg");
        MIME_TYPES.put(".ogg", "audio/ogg");
        MIME_TYPES.put(".wav", "audio/wav");
        MIME_TYPES.put(".m4a", "audio/mp4");
        MIME_TYPES.put(".mp4", "video/mp4");
        MIME_TYPES.put(".webm", "video/webm");
        MIME_TYPES.put(".woff", "font/woff");
        MIME_TYPES.put(".woff2", "font/woff2");
        MIME_TYPES.put(".ttf", "font/ttf");
        MIME_TYPES.put(".otf", "font/otf");
        MIME_TYPES.put(".eot", "application/vnd.ms-fontobject");
        MIME_TYPES.put(".wasm", "application/wasm");
    }

    private static final String CLIENT_BRIDGE_TAG =
            "<script type=\"module\" src=\"/_server/client-bridge.js\"></script>";

    private static final String CLIENT_BRIDGE_SOURCE =
            "try {\n"
            + "  const mod = await import('noname');\n"
            + "  const lib = mod?.lib;\n"
            + "  if (lib && !lib.hallURL) {\n"
            + "    lib.hallURL = '" + DEFAULT_HALL_URL + "';\n"
            + "  }\n"
            + "} catch (err) {\n"
            + "  console.warn('[noname-android] 默认联机地址初始化跳过:', err);\n"
            + "}\n"
            + "try {\n"
            + "  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;\n"
            + "  const disabled = localStorage.getItem('noname_server_ambient_bg') === 'off';\n"
            + "  if (!reduced && !disabled && !document.getElementById('noname-ambient-canvas')) {\n"
            + "    const mountAmbient = () => {\n"
            + "      if (!document.body || document.getElementById('noname-ambient-canvas')) return;\n"
            + "      const canvas = document.createElement('canvas');\n"
            + "      canvas.id = 'noname-ambient-canvas';\n"
            + "      canvas.setAttribute('aria-hidden', 'true');\n"
            + "      canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:0;opacity:0.92;';\n"
            + "      document.body.prepend(canvas);\n"
            + "      const ctx = canvas.getContext('2d');\n"
            + "      if (!ctx) return;\n"
            + "      let width = 0, height = 0;\n"
            + "      const resize = () => {\n"
            + "        const dpr = Math.min(window.devicePixelRatio || 1, 2);\n"
            + "        width = window.innerWidth; height = window.innerHeight;\n"
            + "        canvas.width = Math.max(1, Math.floor(width * dpr));\n"
            + "        canvas.height = Math.max(1, Math.floor(height * dpr));\n"
            + "        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);\n"
            + "      };\n"
            + "      resize();\n"
            + "      window.addEventListener('resize', resize, { passive: true });\n"
            + "      const embers = Array.from({ length: 28 }, () => ({ x: Math.random()*width, y: Math.random()*height, r: 1.4+Math.random()*2.6, vx: (Math.random()-0.5)*0.35, vy: -0.35-Math.random()*0.6, a: 0.3+Math.random()*0.55, phase: Math.random()*6.28 }));\n"
            + "      const petals = Array.from({ length: 12 }, () => ({ x: Math.random()*width, y: Math.random()*height, w: 5+Math.random()*5, h: 3+Math.random()*3, vx: 0.3+Math.random()*0.5, vy: 0.4+Math.random()*0.6, rot: Math.random()*6.28, vrot: (Math.random()-0.5)*0.03, a: 0.28+Math.random()*0.36, phase: Math.random()*6.28 }));\n"
            + "      const mists = [\n"
            + "        { yRatio: 0.78, speed: 0.09, radius: 0.38, alpha: 0.12, offset: 0 },\n"
            + "        { yRatio: 0.26, speed: -0.06, radius: 0.34, alpha: 0.09, offset: 2.1 },\n"
            + "      ];\n"
            + "      let rafId = 0;\n"
            + "      const tick = now => {\n"
            + "        ctx.clearRect(0, 0, width, height);\n"
            + "        const t = now * 0.001;\n"
            + "        const auraPulse = 0.09 + 0.05 * Math.sin(t * 0.85);\n"
            + "        const auraR = Math.max(width, height) * (0.36 + 0.04 * Math.sin(t * 0.6));\n"
            + "        const aura = ctx.createRadialGradient(width*0.5, height*0.48, 0, width*0.5, height*0.48, auraR);\n"
            + "        aura.addColorStop(0, 'rgba(255,208,120,' + auraPulse.toFixed(3) + ')');\n"
            + "        aura.addColorStop(0.55, 'rgba(210,140,62,' + (auraPulse*0.35).toFixed(3) + ')');\n"
            + "        aura.addColorStop(1, 'rgba(0,0,0,0)');\n"
            + "        ctx.fillStyle = aura; ctx.fillRect(0, 0, width, height);\n"
            + "        for (const m of mists) {\n"
            + "          const mx = width * (0.5 + 0.42 * Math.sin(t * m.speed + m.offset));\n"
            + "          const my = height * m.yRatio + Math.sin(t * 0.4 + m.offset) * 18;\n"
            + "          const mr = Math.max(width, height) * m.radius;\n"
            + "          const grad = ctx.createRadialGradient(mx, my, 0, mx, my, mr);\n"
            + "          grad.addColorStop(0, 'rgba(245,215,165,' + m.alpha.toFixed(3) + ')');\n"
            + "          grad.addColorStop(1, 'rgba(245,215,165,0)');\n"
            + "          ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.283); ctx.fill();\n"
            + "        }\n"
            + "        for (const p of embers) {\n"
            + "          p.x += p.vx + Math.sin(t*1.1+p.phase)*0.25; p.y += p.vy;\n"
            + "          if (p.y < -18) { p.y = height+18; p.x = Math.random()*width; }\n"
            + "          if (p.x < -18) p.x = width+18;\n"
            + "          if (p.x > width+18) p.x = -18;\n"
            + "          const a = p.a * (0.6 + 0.4 * Math.sin(t*2.1+p.phase));\n"
            + "          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r*3.4);\n"
            + "          g.addColorStop(0, 'rgba(255,232,168,'+a.toFixed(3)+')');\n"
            + "          g.addColorStop(0.35, 'rgba(255,192,92,'+(a*0.65).toFixed(3)+')');\n"
            + "          g.addColorStop(1, 'rgba(255,160,50,0)');\n"
            + "          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, p.r*3.4, 0, 6.283); ctx.fill();\n"
            + "        }\n"
            + "        for (const pt of petals) {\n"
            + "          pt.x += pt.vx + Math.sin(t*0.9+pt.phase)*0.35; pt.y += pt.vy; pt.rot += pt.vrot;\n"
            + "          if (pt.y > height+24 || pt.x > width+24) { pt.x = Math.random()*width; pt.y = -20; }\n"
            + "          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);\n"
            + "          ctx.fillStyle = 'rgba(255,210,185,'+pt.a.toFixed(3)+')';\n"
            + "          ctx.beginPath(); ctx.ellipse(0, 0, pt.w, pt.h, 0, 0, 6.283); ctx.fill(); ctx.restore();\n"
            + "        }\n"
            + "        rafId = requestAnimationFrame(tick);\n"
            + "      };\n"
            + "      document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(rafId); else rafId = requestAnimationFrame(tick); });\n"
            + "      rafId = requestAnimationFrame(tick);\n"
            + "    };\n"
            + "    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountAmbient, { once: true }); else mountAmbient();\n"
            + "  }\n"
            + "} catch (err) {}\n";

    private static final String LAYOUT_CSS_FIX =
            "\n/* noname-server fix: empty prompt overlays must not block room-creation / menu clicks,\n"
            + " * while online lobby room-list dialogs (.fullheight.fullwidth.fixed.noupdate) and .pointerdiv rows stay clickable */\n"
            + "#arena.decadeUI > .dialog.prompt:not(.fullheight),\n"
            + "#arena.decadeUI > .dialog.prompt:not(.fullheight) > .content-container,\n"
            + "#arena.decadeUI > .dialog.prompt:not(.fullheight) > .content-container > .content {\n"
            + "\tpointer-events: none;\n"
            + "}\n"
            + "#arena.decadeUI > .dialog.prompt .button,\n"
            + "#arena.decadeUI > .dialog.prompt .pointerdiv,\n"
            + "#arena.decadeUI > .dialog.prompt button,\n"
            + "#arena.decadeUI > .dialog.prompt a,\n"
            + "#arena.decadeUI > .dialog.prompt input {\n"
            + "\tpointer-events: auto;\n"
            + "}\n"
            + "#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate,\n"
            + "#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate > .content-container,\n"
            + "#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate > .content-container > .content,\n"
            + "#arena.decadeUI > .dialog.fullwidth.fullheight.fixed.noupdate .pointerdiv {\n"
            + "\tpointer-events: auto;\n"
            + "}\n"
            + ".menu-container.centermenu {\n"
            + "\tz-index: 14;\n"
            + "}\n"
            + "#noname-ambient-canvas {\n"
            + "\tposition: fixed !important;\n"
            + "\tinset: 0 !important;\n"
            + "\twidth: 100vw !important;\n"
            + "\theight: 100vh !important;\n"
            + "\tpointer-events: none !important;\n"
            + "\tz-index: 0 !important;\n"
            + "}\n";

    private static final int MAX_CACHE_FILE_BYTES = 12 * 1024 * 1024;
    private static final int CDN_CONNECT_TIMEOUT_MS = 6000;
    private static final int CDN_READ_TIMEOUT_MS = 12000;

    private final AssetManager assets;
    private final File cdnCacheDir;
    private String decadeUiVersion = "1.6.0";
    private JSONObject decadeDirs;
    private final Set<String> decadeFiles = new HashSet<>();
    private final String cachedVueAssetPath;

    public LocalAssetServer(AssetManager assets, File cacheRoot) {
        this.assets = assets;
        File dir = null;
        if (cacheRoot != null) {
            dir = new File(cacheRoot, "cdn_cache");
            if (!dir.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dir.mkdirs();
            }
        }
        this.cdnCacheDir = dir;
        loadDecadeManifest();
        this.cachedVueAssetPath = findVueAssetPath();
    }

    public WebResourceResponse intercept(WebResourceRequest request) {
        if (request == null || request.getUrl() == null) return null;
        Uri uri = request.getUrl();
        String host = uri.getHost();
        if (!LOCAL_HOST.equalsIgnoreCase(host)) {
            return null;
        }
        String method = request.getMethod() == null ? "GET" : request.getMethod().toUpperCase(Locale.ROOT);
        return handleRequest(method, uri);
    }

    private WebResourceResponse handleRequest(String method, Uri uri) {
        try {
            String decodedPath = uri.getPath();
            if (decodedPath == null || decodedPath.isEmpty()) decodedPath = "/";

            if (decodedPath.indexOf('\0') >= 0 || decodedPath.indexOf('\\') >= 0) {
                return textResponse(403, "Forbidden", "text/plain", "Forbidden");
            }

            if ("OPTIONS".equals(method)) {
                Map<String, String> headers = baseHeaders();
                headers.put("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
                headers.put("Access-Control-Allow-Headers", "Content-Type");
                return new WebResourceResponse("text/plain", "UTF-8", 204, "No Content",
                        headers, new ByteArrayInputStream(new byte[0]));
            }

            if (MUTATING_ROUTES.contains(decodedPath)) {
                return jsonResponse(403, "Forbidden", fsError(403, "EACCES: 只读客户端禁止写入文件"));
            }

            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                return textResponse(405, "Method Not Allowed", "text/plain", "Method Not Allowed");
            }

            if ("/_server/client-bridge.js".equals(decodedPath)) {
                return textResponse(200, "OK", "text/javascript", CLIENT_BRIDGE_SOURCE);
            }

            if ("/jit-test.ts".equals(decodedPath) || decodedPath.endsWith("/jit-test.ts")) {
                return textResponse(200, "OK", "text/javascript",
                        "export const text = \"ts文件导入成功\";\n");
            }

            if ("/vue".equals(decodedPath) || decodedPath.startsWith("/vue/")) {
                if (cachedVueAssetPath != null) {
                    WebResourceResponse resp = assetResponse(cachedVueAssetPath, "text/javascript", null);
                    if (resp != null) return resp;
                }
                return textResponse(404, "Not Found", "text/plain", "Vue bundle not found");
            }

            if ("/service-worker.js".equals(decodedPath)) {
                Map<String, String> extra = new HashMap<>();
                extra.put("Service-Worker-Allowed", "/");
                WebResourceResponse resp = assetResponse(ASSET_ROOT + "/service-worker.js", "text/javascript", extra);
                if (resp != null) return resp;
                return textResponse(404, "Not Found", "text/plain", "Not Found");
            }

            if ("/game/config.json".equals(decodedPath)) {
                return handleGameConfig();
            }

            if (("/extension/" + DECADE_UI_NAME + "/src/styles/layout.css").equals(decodedPath)) {
                try {
                    String rawCss = readAssetString(ASSET_ROOT + "/extension/" + DECADE_UI_NAME + "/src/styles/layout.css");
                    String patched = rawCss.replaceFirst(
                            "(?is)(html\\s*\\{[^}]*?)background\\s*:\\s*rgb\\(\\s*60\\s*,\\s*60\\s*,\\s*60\\s*\\)\\s*;",
                            "$1background-color: rgb(60, 60, 60);") + LAYOUT_CSS_FIX;
                    return textResponse(200, "OK", "text/css", patched);
                } catch (IOException ignored) {
                    // fall through to static/CDN handling
                }
            }

            if ("/checkFile".equals(decodedPath) || "/checkDir".equals(decodedPath)
                    || "/getFileList".equals(decodedPath) || "/readFile".equals(decodedPath)
                    || "/readFileAsText".equals(decodedPath)) {
                return handleFsRead(decodedPath, uri);
            }

            if ("/".equals(decodedPath) || "/index.html".equals(decodedPath)) {
                String html = readAssetString(ASSET_ROOT + "/index.html");
                String patched = html.contains("/_server/client-bridge.js")
                        ? html
                        : html.replaceFirst("(?i)</head>", "  " + CLIENT_BRIDGE_TAG + "\n</head>");
                return textResponse(200, "OK", "text/html", patched);
            }

            // Mode smart fallback: /mode/<name>/index.js -> /mode/<name>.js
            if (decodedPath.startsWith("/mode/") && decodedPath.endsWith("/index.js")) {
                String modeName = decodedPath.substring("/mode/".length(), decodedPath.length() - "/index.js".length());
                if (!modeName.contains("/") && !modeName.contains("..") && !modeName.startsWith(".")) {
                    WebResourceResponse dirResp = assetResponse(ASSET_ROOT + "/mode/" + modeName + "/index.js", "text/javascript", null);
                    if (dirResp != null) return dirResp;
                    WebResourceResponse fileResp = assetResponse(ASSET_ROOT + "/mode/" + modeName + ".js", "text/javascript", null);
                    if (fileResp != null) return fileResp;
                }
            }

            List<String> segments = parseSafeSegments(decodedPath, true);
            if (segments == null) {
                return textResponse(403, "Forbidden", "text/plain", "Forbidden");
            }

            String assetPath = toAssetPath(segments);
            WebResourceResponse localResp = assetResponse(assetPath, guessMime(assetPath), null);
            if (localResp != null) return localResp;

            // v1.11.7 lacks this portrait. Share the ordinary portrait's offline cache.
            if ("/image/character/huan_fazheng.jpg".equals(decodedPath)) {
                segments = Arrays.asList("image", "character", "fazheng.jpg");
                assetPath = toAssetPath(segments);
                localResp = assetResponse(assetPath, guessMime(assetPath), null);
                if (localResp != null) return localResp;
            }

            // Optional heavy assets: serve from offline disk cache or proxy from jsDelivr CDN as 200 OK
            // (Android WebView shouldInterceptRequest does not reliably follow 302 redirects for subresources)
            WebResourceResponse cdnResp = proxyCdnWithCache(segments, assetPath, method);
            if (cdnResp != null) return cdnResp;

            return textResponse(404, "Not Found", "text/plain", "Not Found");
        } catch (Exception e) {
            return textResponse(500, "Internal Server Error", "text/plain",
                    "Internal Server Error: " + e.getMessage());
        }
    }

    private WebResourceResponse handleGameConfig() {
        try {
            String raw = readAssetString(ASSET_ROOT + "/game/config.json");
            JSONObject obj = new JSONObject(raw);
            JSONArray exts = obj.optJSONArray("extensions");
            if (exts == null) exts = new JSONArray();
            boolean hasDecade = false;
            for (int i = 0; i < exts.length(); i++) {
                if (DECADE_UI_NAME.equals(exts.optString(i))) {
                    hasDecade = true;
                    break;
                }
            }
            if (!hasDecade) exts.put(DECADE_UI_NAME);
            obj.put("extensions", exts);
            obj.put("layout", "nova");
            if (obj.optString("card_style", "").isEmpty() || obj.isNull("card_style")) {
                obj.put("card_style", "default");
            }
            String bg = obj.optString("image_background", "");
            if (bg.isEmpty() || "default".equals(bg)) {
                obj.put("image_background", "ol_bg");
            }
            obj.put("extension_auto_import", true);
            obj.put("extension_十周年UI_enable", true);
            obj.put("extension_十周年UI_newDecadeStyle", "off");
            obj.put("extension_十周年UI_chupaizhishi", "shousha");
            obj.put("extension_十周年UI_aloneEquip", true);
            obj.put("extension_十周年UI_welcomeVersion", decadeUiVersion);
            String qhlyBase = ASSET_ROOT + "/extension/" + QHLY_NAME + "/";
            if (assetFileExists(qhlyBase + "extension.js")
                    && assetFileExists(qhlyBase + "info.json")
                    && assetFileExists(qhlyBase + "web-version")) {
                boolean hasQhly = false;
                for (int i = 0; i < exts.length(); i++) {
                    if (QHLY_NAME.equals(exts.optString(i))) {
                        hasQhly = true;
                        break;
                    }
                }
                if (!hasQhly) exts.put(QHLY_NAME);
                obj.put("extensions", exts);
                obj.put("extension_千幻聆音_enable", true);
                if (!obj.has("qhly_skinButton")) obj.put("qhly_skinButton", true);
                if (!obj.has("extension_千幻聆音_qhly_skinButton")) {
                    obj.put("extension_千幻聆音_qhly_skinButton", obj.optBoolean("qhly_skinButton", true));
                }
            }
            return jsonResponse(200, "OK", obj.toString());
        } catch (Exception e) {
            return textResponse(404, "Not Found", "text/plain", "config.json not found");
        }
    }

    private WebResourceResponse handleFsRead(String path, Uri uri) throws Exception {
        if ("/checkFile".equals(path) || "/checkDir".equals(path)) {
            String raw = "/checkFile".equals(path) ? uri.getQueryParameter("fileName") : uri.getQueryParameter("dir");
            List<String> segs = parseSafeSegments(raw == null ? "" : raw, true);
            if (segs == null) {
                return jsonResponse(400, "Bad Request", fsError(400, "EINVAL: 非法路径"));
            }
            String assetPath = toAssetPath(segs);
            if (assetFileExists(assetPath)) {
                return jsonResponse(200, "OK", fsSuccess("file"));
            }
            if (assetDirExists(assetPath)) {
                return jsonResponse(200, "OK", fsSuccess("directory"));
            }
            String vType = lookupVirtualDecadeType(segs);
            if (vType != null) {
                return jsonResponse(200, "OK", fsSuccess(vType));
            }
            if (segs.size() == 1 && "extension".equals(segs.get(0))) {
                return jsonResponse(200, "OK", fsSuccess("directory"));
            }
            return jsonResponse(200, "OK", fsSuccess(new JSONObject()));
        }

        if ("/getFileList".equals(path)) {
            String rawDir = uri.getQueryParameter("dir");
            List<String> segs = parseSafeSegments(rawDir == null ? "" : rawDir, true);
            if (segs == null) {
                return jsonResponse(400, "Bad Request", fsError(400, "EINVAL: 非法路径"));
            }
            String assetPath = toAssetPath(segs);
            TreeSet<String> folders = new TreeSet<>();
            TreeSet<String> files = new TreeSet<>();
            boolean found = false;

            try {
                String[] entries = assets.list(assetPath);
                if (entries != null && entries.length > 0) {
                    found = true;
                    for (String name : entries) {
                        if (name.startsWith(".") || name.startsWith("_")) continue;
                        String child = assetPath.isEmpty() ? name : assetPath + "/" + name;
                        if (assetDirExists(child)) folders.add(name);
                        else files.add(name);
                    }
                }
            } catch (IOException ignored) {
            }

            JSONObject vDir = lookupVirtualDecadeDir(segs);
            if (vDir != null) {
                found = true;
                JSONArray vf = vDir.optJSONArray("folders");
                JSONArray vfl = vDir.optJSONArray("files");
                if (vf != null) for (int i = 0; i < vf.length(); i++) folders.add(vf.optString(i));
                if (vfl != null) for (int i = 0; i < vfl.length(); i++) files.add(vfl.optString(i));
            }

            if (!found && isOptionalAssetPath(segs)) {
                found = true;
            }

            if (!found) {
                return jsonResponse(404, "Not Found", fsError(404, "ENOENT: 目录不存在"));
            }

            JSONObject data = new JSONObject();
            data.put("folders", new JSONArray(folders));
            data.put("files", new JSONArray(files));
            return jsonResponse(200, "OK", fsSuccess(data));
        }

        if ("/readFileAsText".equals(path) || "/readFile".equals(path)) {
            String raw = uri.getQueryParameter("fileName");
            List<String> segs = parseSafeSegments(raw == null ? "" : raw, true);
            if (segs == null || segs.isEmpty()) {
                return jsonResponse(400, "Bad Request", fsError(400, "EINVAL: 非法路径"));
            }
            String assetPath = toAssetPath(segs);
            try {
                if ("/readFileAsText".equals(path)) {
                    return jsonResponse(200, "OK", fsSuccess(readAssetString(assetPath)));
                } else {
                    byte[] bytes = readAssetBytes(assetPath);
                    JSONArray arr = new JSONArray();
                    for (byte b : bytes) arr.put(b & 0xFF);
                    return jsonResponse(200, "OK", fsSuccess(arr));
                }
            } catch (IOException e) {
                return jsonResponse(404, "Not Found", fsError(404, "ENOENT: 文件不存在"));
            }
        }

        return textResponse(404, "Not Found", "text/plain", "Not Found");
    }

    private WebResourceResponse proxyCdnWithCache(List<String> segments, String assetPath, String method) {
        if (segments.isEmpty()) return null;
        if (segments.size() >= 2 && "extension".equals(segments.get(0)) && QHLY_NAME.equals(segments.get(1))) {
            return null;
        }
        String cdnUrl;
        if (segments.size() > 2 && "extension".equals(segments.get(0)) && DECADE_UI_NAME.equals(segments.get(1))) {
            cdnUrl = DECADE_CDN_BASE + "/" + encodePath(segments.subList(2, segments.size()));
        } else if (isOptionalAssetPath(segments)) {
            cdnUrl = CORE_CDN_BASE + "/" + encodePath(segments);
        } else {
            return null;
        }

        String mime = guessMime(assetPath);
        String encoding = isTextMime(mime) ? "UTF-8" : null;
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "public, max-age=86400");
        headers.put("X-Content-Type-Options", "nosniff");
        headers.put("Access-Control-Allow-Origin", "*");

        // 1. Serve immediately from persistent offline disk cache if present
        File cacheFile = cacheFileFor(cdnUrl);
        if (cacheFile != null && cacheFile.isFile() && cacheFile.length() > 0) {
            try {
                if ("HEAD".equals(method)) {
                    return new WebResourceResponse(mime, encoding, 200, "OK", headers,
                            new ByteArrayInputStream(new byte[0]));
                }
                return new WebResourceResponse(mime, encoding, 200, "OK", headers,
                        new FileInputStream(cacheFile));
            } catch (IOException ignored) {
                // fall through to network fetch
            }
        }

        // 2. Fetch from jsDelivr CDN and cache locally for future offline play
        HttpURLConnection conn = null;
        try {
            URL url = new URL(cdnUrl);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("HEAD".equals(method) ? "HEAD" : "GET");
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(CDN_CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(CDN_READ_TIMEOUT_MS);
            conn.setRequestProperty("User-Agent", "noname-shousha-android/1.11.7");

            int code = conn.getResponseCode();
            if (code >= 200 && code < 300) {
                if ("HEAD".equals(method)) {
                    return new WebResourceResponse(mime, encoding, 200, "OK", headers,
                            new ByteArrayInputStream(new byte[0]));
                }
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                boolean exceedCacheLimit = false;
                try (InputStream is = conn.getInputStream()) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                        if (bos.size() > MAX_CACHE_FILE_BYTES) {
                            exceedCacheLimit = true;
                            break;
                        }
                    }
                }
                if (exceedCacheLimit) {
                    return textResponse(404, "Not Found", "text/plain", "Asset too large");
                }
                byte[] bytes = bos.toByteArray();
                if (cacheFile != null && bytes.length > 0) {
                    writeCacheAtomically(cacheFile, bytes);
                }
                return new WebResourceResponse(mime, encoding, 200, "OK", headers,
                        new ByteArrayInputStream(bytes));
            }
        } catch (IOException ignored) {
            // Offline or CDN timeout: fall through to 404 without stalling UI
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }

        return textResponse(404, "Not Found", "text/plain", "Not Found");
    }

    private File cacheFileFor(String key) {
        if (cdnCacheDir == null) return null;
        String hash = sha256Hex(key);
        if (hash == null) return null;
        return new File(cdnCacheDir, hash);
    }

    private static void writeCacheAtomically(File target, byte[] bytes) {
        File tmp = new File(target.getParentFile(), target.getName() + ".tmp");
        try (FileOutputStream fos = new FileOutputStream(tmp)) {
            fos.write(bytes);
            fos.flush();
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            return;
        }
        if (!tmp.renameTo(target)) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
        }
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format(Locale.ROOT, "%02x", b & 0xFF));
            }
            return sb.toString();
        } catch (Exception e) {
            return null;
        }
    }

    private void loadDecadeManifest() {
        String path = ASSET_ROOT + "/extension/" + DECADE_UI_NAME + "/decadeui-manifest.json";
        try {
            String raw = readAssetString(path);
            JSONObject obj = new JSONObject(raw);
            String v = obj.optString("version", "");
            if (!v.isEmpty()) decadeUiVersion = v;
            decadeDirs = obj.optJSONObject("dirs");
            JSONArray files = obj.optJSONArray("files");
            if (files != null) {
                for (int i = 0; i < files.length(); i++) {
                    decadeFiles.add(files.optString(i));
                }
            }
        } catch (Exception ignored) {
            decadeDirs = null;
        }
    }

    private String findVueAssetPath() {
        String pnpmBase = ASSET_ROOT + "/node_modules/_pnpm";
        try {
            String[] entries = assets.list(pnpmBase);
            if (entries != null) {
                for (String name : entries) {
                    if (name.startsWith("vue@")) {
                        String candidate = pnpmBase + "/" + name + "/node_modules/vue/dist/vue.esm-browser.js";
                        if (assetFileExists(candidate)) return candidate;
                    }
                }
            }
        } catch (IOException ignored) {
        }
        String fallback = ASSET_ROOT + "/game/vue.esm-browser.js";
        return assetFileExists(fallback) ? fallback : null;
    }

    private WebResourceResponse assetResponse(String assetPath, String mime, Map<String, String> extraHeaders) {
        try {
            InputStream is = assets.open(assetPath);
            Map<String, String> headers = baseHeaders();
            if (extraHeaders != null) headers.putAll(extraHeaders);
            String encoding = isTextMime(mime) ? "UTF-8" : null;
            return new WebResourceResponse(mime, encoding, 200, "OK", headers, is);
        } catch (IOException e) {
            return null;
        }
    }

    private static WebResourceResponse jsonResponse(int status, String reason, String json) {
        return textResponse(status, reason, "application/json", json);
    }

    private static WebResourceResponse textResponse(int status, String reason, String mime, String text) {
        byte[] body = text.getBytes(StandardCharsets.UTF_8);
        return new WebResourceResponse(mime, "UTF-8", status, reason, baseHeaders(),
                new ByteArrayInputStream(body));
    }

    private static Map<String, String> baseHeaders() {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache");
        h.put("X-Content-Type-Options", "nosniff");
        h.put("Access-Control-Allow-Origin", "*");
        return h;
    }

    private static boolean isTextMime(String mime) {
        return mime.startsWith("text/")
                || "application/json".equals(mime)
                || "image/svg+xml".equals(mime);
    }

    private static String encodePath(List<String> segs) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < segs.size(); i++) {
            if (i > 0) sb.append('/');
            try {
                sb.append(URLEncoder.encode(segs.get(i), "UTF-8").replace("+", "%20"));
            } catch (Exception e) {
                sb.append(segs.get(i));
            }
        }
        return sb.toString();
    }

    private String lookupVirtualDecadeType(List<String> segs) {
        if (segs.size() < 2 || !"extension".equals(segs.get(0)) || !DECADE_UI_NAME.equals(segs.get(1))) {
            return null;
        }
        String sub = joinSub(segs, 2);
        if (decadeDirs != null && decadeDirs.has(sub)) return "directory";
        if (!sub.isEmpty() && decadeFiles.contains(sub)) return "file";
        return null;
    }

    private JSONObject lookupVirtualDecadeDir(List<String> segs) {
        if (segs.size() < 2 || !"extension".equals(segs.get(0)) || !DECADE_UI_NAME.equals(segs.get(1))) {
            return null;
        }
        if (decadeDirs == null) return null;
        String sub = joinSub(segs, 2);
        return decadeDirs.optJSONObject(sub);
    }

    private static String joinSub(List<String> segs, int from) {
        StringBuilder sb = new StringBuilder();
        for (int i = from; i < segs.size(); i++) {
            if (i > from) sb.append('/');
            sb.append(segs.get(i));
        }
        return sb.toString();
    }

    private static boolean isOptionalAssetPath(List<String> segs) {
        return !segs.isEmpty() && OPTIONAL_ASSET_DIRS.contains(segs.get(0));
    }

    private static List<String> parseSafeSegments(String rawPath, boolean allowPnpm) {
        if (rawPath == null || rawPath.indexOf('\0') >= 0 || rawPath.indexOf('\\') >= 0) return null;
        String trimmed = rawPath;
        while (trimmed.startsWith("/")) trimmed = trimmed.substring(1);
        if (trimmed.isEmpty()) return Collections.emptyList();
        String[] parts = trimmed.split("/");
        List<String> out = new ArrayList<>();
        for (String seg : parts) {
            if (seg.isEmpty() || ".".equals(seg)) continue;
            if ("..".equals(seg)) return null;
            if (seg.startsWith(".")) {
                boolean isPnpm = allowPnpm && ".pnpm".equals(seg)
                        && !out.isEmpty() && "node_modules".equals(out.get(out.size() - 1));
                if (!isPnpm) return null;
            }
            out.add(seg);
        }
        // decadeUI prefixes Spine names with its own animation directory.
        // Resolve the adapter's alias only after normal path validation.
        if (out.size() == 6
                && "extension".equals(out.get(0))
                && DECADE_UI_NAME.equals(out.get(1))
                && "assets".equals(out.get(2))
                && "animation".equals(out.get(3))
                && "qhly".equals(out.get(4))) {
            return Arrays.asList("extension", QHLY_NAME, "assets", out.get(5));
        }
        return out;
    }

    private static String toAssetPath(List<String> segments) {
        if (segments.isEmpty()) return ASSET_ROOT;
        StringBuilder sb = new StringBuilder(ASSET_ROOT);
        for (int i = 0; i < segments.size(); i++) {
            String seg = segments.get(i);
            if (".pnpm".equals(seg) && i > 0 && "node_modules".equals(segments.get(i - 1))) {
                seg = "_pnpm";
            }
            sb.append('/').append(seg);
        }
        return sb.toString();
    }

    private boolean assetFileExists(String assetPath) {
        try (InputStream is = assets.open(assetPath)) {
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    private boolean assetDirExists(String assetPath) {
        try {
            String[] list = assets.list(assetPath);
            return list != null && list.length > 0;
        } catch (IOException e) {
            return false;
        }
    }

    private byte[] readAssetBytes(String assetPath) throws IOException {
        try (InputStream is = assets.open(assetPath);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = is.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        }
    }

    private String readAssetString(String assetPath) throws IOException {
        return new String(readAssetBytes(assetPath), StandardCharsets.UTF_8);
    }

    private static String guessMime(String path) {
        int dot = path.lastIndexOf('.');
        if (dot >= 0) {
            String ext = path.substring(dot).toLowerCase(Locale.ROOT);
            String m = MIME_TYPES.get(ext);
            if (m != null) return m;
        }
        return "application/octet-stream";
    }

    private static String fsSuccess(Object data) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("success", true);
            obj.put("code", 200);
            obj.put("data", data);
            return obj.toString();
        } catch (Exception e) {
            return "{\"success\":true,\"code\":200}";
        }
    }

    private static String fsError(int code, String msg) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("success", false);
            obj.put("code", code);
            obj.put("errorMsg", msg);
            return obj.toString();
        } catch (Exception e) {
            return "{\"success\":false,\"code\":" + code + "}";
        }
    }
}
