package com.noname.shousha;

import android.content.res.AssetManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LocalAssetServer {
    private static final String ASSET_ROOT = "www";
    private static final String DECADE_UI_NAME = "十周年UI";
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
        MIME_TYPES.put(".html", "text/html; charset=utf-8");
        MIME_TYPES.put(".htm", "text/html; charset=utf-8");
        MIME_TYPES.put(".js", "text/javascript; charset=utf-8");
        MIME_TYPES.put(".mjs", "text/javascript; charset=utf-8");
        MIME_TYPES.put(".cjs", "text/javascript; charset=utf-8");
        MIME_TYPES.put(".ts", "text/javascript; charset=utf-8");
        MIME_TYPES.put(".css", "text/css; charset=utf-8");
        MIME_TYPES.put(".json", "application/json; charset=utf-8");
        MIME_TYPES.put(".txt", "text/plain; charset=utf-8");
        MIME_TYPES.put(".md", "text/markdown; charset=utf-8");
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
            "\n/* noname-server fix: empty prompt overlays must not block room-creation / menu clicks */\n"
            + "#arena.decadeUI > .dialog.prompt,\n"
            + "#arena.decadeUI > .dialog.prompt > .content-container,\n"
            + "#arena.decadeUI > .dialog.prompt > .content-container > .content {\n"
            + "\tpointer-events: none;\n"
            + "}\n"
            + "#arena.decadeUI > .dialog.prompt .button,\n"
            + "#arena.decadeUI > .dialog.prompt button,\n"
            + "#arena.decadeUI > .dialog.prompt a,\n"
            + "#arena.decadeUI > .dialog.prompt input {\n"
            + "\tpointer-events: auto;\n"
            + "}\n"
            + ".menu-container.centermenu {\n"
            + "\tz-index: 12;\n"
            + "}\n"
            + "#noname-ambient-canvas {\n"
            + "\tposition: fixed !important;\n"
            + "\tinset: 0 !important;\n"
            + "\twidth: 100vw !important;\n"
            + "\theight: 100vh !important;\n"
            + "\tpointer-events: none !important;\n"
            + "\tz-index: 0 !important;\n"
            + "}\n";

    private final AssetManager assets;
    private ServerSocket serverSocket;
    private ExecutorService executor;
    private volatile boolean running;
    private int port;

    private String decadeUiVersion = "1.6.0";
    private JSONObject decadeDirs;
    private final Set<String> decadeFiles = new HashSet<>();
    private String cachedVueAssetPath;

    public LocalAssetServer(AssetManager assets) {
        this.assets = assets;
        loadDecadeManifest();
        this.cachedVueAssetPath = findVueAssetPath();
    }

    public int start() throws IOException {
        InetAddress loopback = InetAddress.getLoopbackAddress();
        try {
            serverSocket = new ServerSocket(28080, 50, loopback);
        } catch (IOException e) {
            serverSocket = new ServerSocket(0, 50, loopback);
        }
        port = serverSocket.getLocalPort();
        running = true;
        executor = Executors.newCachedThreadPool();
        executor.execute(this::acceptLoop);
        return port;
    }

    public void stop() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
        }
        if (executor != null) {
            executor.shutdownNow();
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

    private void acceptLoop() {
        while (running) {
            try {
                final Socket socket = serverSocket.accept();
                executor.execute(() -> handleClient(socket));
            } catch (IOException e) {
                if (!running) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket;
             BufferedInputStream in = new BufferedInputStream(s.getInputStream());
             OutputStream out = s.getOutputStream()) {

            BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.US_ASCII));
            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                // Consume request headers
            }

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                sendText(out, 400, "Bad Request", "text/plain; charset=utf-8", "Bad Request", "GET");
                return;
            }
            String method = parts[0].toUpperCase(Locale.ROOT);
            String target = parts[1];
            boolean headOnly = "HEAD".equals(method);

            String rawPath = target;
            String rawQuery = "";
            int qIdx = target.indexOf('?');
            if (qIdx >= 0) {
                rawPath = target.substring(0, qIdx);
                rawQuery = target.substring(qIdx + 1);
            }

            String decodedPath;
            try {
                decodedPath = URLDecoder.decode(rawPath, "UTF-8");
            } catch (Exception e) {
                sendText(out, 400, "Bad Request", "text/plain; charset=utf-8", "Invalid encoding", method);
                return;
            }

            if (decodedPath.indexOf('\0') >= 0 || decodedPath.indexOf('\\') >= 0) {
                sendText(out, 403, "Forbidden", "text/plain; charset=utf-8", "Forbidden", method);
                return;
            }

            if ("OPTIONS".equals(method)) {
                sendRaw(out, 204, "No Content", "text/plain", new byte[0], true,
                        "Access-Control-Allow-Methods: GET, HEAD, OPTIONS\r\n");
                return;
            }

            if (MUTATING_ROUTES.contains(decodedPath)) {
                sendJson(out, 403, "Forbidden", fsError(403, "EACCES: 只读客户端禁止写入文件"), method);
                return;
            }

            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                sendText(out, 405, "Method Not Allowed", "text/plain; charset=utf-8", "Method Not Allowed", method);
                return;
            }

            Map<String, String> query = parseQuery(rawQuery);

            if ("/_server/client-bridge.js".equals(decodedPath)) {
                sendText(out, 200, "OK", "text/javascript; charset=utf-8", CLIENT_BRIDGE_SOURCE, method);
                return;
            }

            if ("/jit-test.ts".equals(decodedPath) || decodedPath.endsWith("/jit-test.ts")) {
                sendText(out, 200, "OK", "text/javascript; charset=utf-8",
                        "export const text = \"ts文件导入成功\";\n", method);
                return;
            }

            if ("/vue".equals(decodedPath) || decodedPath.startsWith("/vue/")) {
                if (cachedVueAssetPath != null && serveAssetFile(out, cachedVueAssetPath, "text/javascript; charset=utf-8", headOnly, null)) {
                    return;
                }
                sendText(out, 404, "Not Found", "text/plain; charset=utf-8", "Vue bundle not found", method);
                return;
            }

            if ("/service-worker.js".equals(decodedPath)) {
                if (serveAssetFile(out, ASSET_ROOT + "/service-worker.js", "text/javascript; charset=utf-8",
                        headOnly, "Service-Worker-Allowed: /\r\n")) {
                    return;
                }
                sendText(out, 404, "Not Found", "text/plain; charset=utf-8", "Not Found", method);
                return;
            }

            if ("/game/config.json".equals(decodedPath)) {
                handleGameConfig(out, method);
                return;
            }

            if (("/extension/" + DECADE_UI_NAME + "/src/styles/layout.css").equals(decodedPath)) {
                try {
                    String rawCss = readAssetString(ASSET_ROOT + "/extension/" + DECADE_UI_NAME + "/src/styles/layout.css");
                    String patched = rawCss.replaceFirst(
                            "(?is)(html\\s*\\{[^}]*?)background\\s*:\\s*rgb\\(\\s*60\\s*,\\s*60\\s*,\\s*60\\s*\\)\\s*;",
                            "$1background-color: rgb(60, 60, 60);") + LAYOUT_CSS_FIX;
                    sendText(out, 200, "OK", "text/css; charset=utf-8", patched, method);
                    return;
                } catch (IOException ignored) {
                }
            }

            if ("/checkFile".equals(decodedPath) || "/checkDir".equals(decodedPath)
                    || "/getFileList".equals(decodedPath) || "/readFile".equals(decodedPath)
                    || "/readFileAsText".equals(decodedPath)) {
                handleFsRead(decodedPath, query, out, method);
                return;
            }

            if ("/".equals(decodedPath) || "/index.html".equals(decodedPath)) {
                String html = readAssetString(ASSET_ROOT + "/index.html");
                String patched = html.contains("/_server/client-bridge.js")
                        ? html
                        : html.replaceFirst("(?i)</head>", "  " + CLIENT_BRIDGE_TAG + "\n</head>");
                sendText(out, 200, "OK", "text/html; charset=utf-8", patched, method);
                return;
            }

            // Mode smart fallback: /mode/<name>/index.js -> /mode/<name>.js
            if (decodedPath.startsWith("/mode/") && decodedPath.endsWith("/index.js")) {
                String modeName = decodedPath.substring("/mode/".length(), decodedPath.length() - "/index.js".length());
                if (!modeName.contains("/") && !modeName.contains("..") && !modeName.startsWith(".")) {
                    if (serveAssetFile(out, ASSET_ROOT + "/mode/" + modeName + "/index.js",
                            "text/javascript; charset=utf-8", headOnly, null)) {
                        return;
                    }
                    if (serveAssetFile(out, ASSET_ROOT + "/mode/" + modeName + ".js",
                            "text/javascript; charset=utf-8", headOnly, null)) {
                        return;
                    }
                }
            }

            List<String> segments = parseSafeSegments(decodedPath, true);
            if (segments == null) {
                sendText(out, 403, "Forbidden", "text/plain; charset=utf-8", "Forbidden", method);
                return;
            }

            String assetPath = toAssetPath(segments);
            if (serveAssetFile(out, assetPath, guessMime(assetPath), headOnly, null)) {
                return;
            }

            // Fallback CDN redirect for missing heavy assets (image/, audio/, extension/)
            if (redirectToCdn(out, segments, headOnly)) {
                return;
            }

            sendText(out, 404, "Not Found", "text/plain; charset=utf-8", "Not Found", method);
        } catch (Exception e) {
            try {
                sendText(socket.getOutputStream(), 500, "Internal Server Error",
                        "text/plain; charset=utf-8", "Internal Server Error", "GET");
            } catch (IOException ignored) {
            }
        }
    }

    private void handleGameConfig(OutputStream out, String method) throws IOException {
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
            sendJson(out, 200, "OK", obj.toString(), method);
        } catch (Exception e) {
            sendText(out, 404, "Not Found", "text/plain; charset=utf-8", "config.json not found", method);
        }
    }

    private void handleFsRead(String path, Map<String, String> query, OutputStream out, String method) throws Exception {
        if ("/checkFile".equals(path) || "/checkDir".equals(path)) {
            String raw = "/checkFile".equals(path) ? query.get("fileName") : query.get("dir");
            List<String> segs = parseSafeSegments(raw == null ? "" : raw, true);
            if (segs == null) {
                sendJson(out, 400, "Bad Request", fsError(400, "EINVAL: 非法路径"), method);
                return;
            }
            String assetPath = toAssetPath(segs);
            if (assetFileExists(assetPath)) {
                sendJson(out, 200, "OK", fsSuccess("file"), method);
                return;
            }
            if (assetDirExists(assetPath)) {
                sendJson(out, 200, "OK", fsSuccess("directory"), method);
                return;
            }
            String vType = lookupVirtualDecadeType(segs);
            if (vType != null) {
                sendJson(out, 200, "OK", fsSuccess(vType), method);
                return;
            }
            if (segs.size() == 1 && "extension".equals(segs.get(0))) {
                sendJson(out, 200, "OK", fsSuccess("directory"), method);
                return;
            }
            sendJson(out, 200, "OK", fsSuccess(new JSONObject()), method);
            return;
        }

        if ("/getFileList".equals(path)) {
            String rawDir = query.get("dir");
            List<String> segs = parseSafeSegments(rawDir == null ? "" : rawDir, true);
            if (segs == null) {
                sendJson(out, 400, "Bad Request", fsError(400, "EINVAL: 非法路径"), method);
                return;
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
                sendJson(out, 404, "Not Found", fsError(404, "ENOENT: 目录不存在"), method);
                return;
            }

            JSONObject data = new JSONObject();
            data.put("folders", new JSONArray(folders));
            data.put("files", new JSONArray(files));
            sendJson(out, 200, "OK", fsSuccess(data), method);
            return;
        }

        if ("/readFileAsText".equals(path) || "/readFile".equals(path)) {
            String raw = query.get("fileName");
            List<String> segs = parseSafeSegments(raw == null ? "" : raw, true);
            if (segs == null || segs.isEmpty()) {
                sendJson(out, 400, "Bad Request", fsError(400, "EINVAL: 非法路径"), method);
                return;
            }
            String assetPath = toAssetPath(segs);
            try {
                if ("/readFileAsText".equals(path)) {
                    sendJson(out, 200, "OK", fsSuccess(readAssetString(assetPath)), method);
                } else {
                    byte[] bytes = readAssetBytes(assetPath);
                    JSONArray arr = new JSONArray();
                    for (byte b : bytes) arr.put(b & 0xFF);
                    sendJson(out, 200, "OK", fsSuccess(arr), method);
                }
            } catch (IOException e) {
                sendJson(out, 404, "Not Found", fsError(404, "ENOENT: 文件不存在"), method);
            }
        }
    }

    private boolean redirectToCdn(OutputStream out, List<String> segments, boolean headOnly) throws IOException {
        if (segments.isEmpty()) return false;
        String location;
        if (segments.size() > 2 && "extension".equals(segments.get(0)) && DECADE_UI_NAME.equals(segments.get(1))) {
            location = DECADE_CDN_BASE + "/" + encodePath(segments.subList(2, segments.size()));
        } else if (isOptionalAssetPath(segments)) {
            location = CORE_CDN_BASE + "/" + encodePath(segments);
        } else {
            return false;
        }
        sendRaw(out, 302, "Found", "text/plain", new byte[0], headOnly, "Location: " + location + "\r\n");
        return true;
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

    private boolean serveAssetFile(OutputStream out, String assetPath, String mime, boolean headOnly, String extraHeaders) {
        try (InputStream is = assets.open(assetPath)) {
            byte[] body;
            try (ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                byte[] buf = new byte[16384];
                int n;
                while ((n = is.read(buf)) != -1) {
                    bos.write(buf, 0, n);
                }
                body = bos.toByteArray();
            }
            sendRaw(out, 200, "OK", mime, body, headOnly, extraHeaders == null ? "" : extraHeaders);
            return true;
        } catch (FileNotFoundException e) {
            return false;
        } catch (IOException e) {
            return false;
        }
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

    private static Map<String, String> parseQuery(String rawQuery) {
        Map<String, String> map = new HashMap<>();
        if (rawQuery == null || rawQuery.isEmpty()) return map;
        for (String pair : rawQuery.split("&")) {
            int eq = pair.indexOf('=');
            try {
                if (eq >= 0) {
                    map.put(URLDecoder.decode(pair.substring(0, eq), "UTF-8"),
                            URLDecoder.decode(pair.substring(eq + 1), "UTF-8"));
                } else {
                    map.put(URLDecoder.decode(pair, "UTF-8"), "");
                }
            } catch (Exception ignored) {
            }
        }
        return map;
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

    private static void sendJson(OutputStream out, int status, String reason, String json, String method) throws IOException {
        sendText(out, status, reason, "application/json; charset=utf-8", json, method);
    }

    private static void sendText(OutputStream out, int status, String reason, String mime, String text, String method) throws IOException {
        byte[] body = text.getBytes(StandardCharsets.UTF_8);
        sendRaw(out, status, reason, mime, body, "HEAD".equals(method), "");
    }

    private static void sendRaw(OutputStream out, int status, String reason, String mime, byte[] body, boolean headOnly, String extraHeaders) throws IOException {
        String header = "HTTP/1.1 " + status + " " + reason + "\r\n"
                + "Content-Type: " + mime + "\r\n"
                + "Content-Length: " + body.length + "\r\n"
                + "Cache-Control: no-cache\r\n"
                + "X-Content-Type-Options: nosniff\r\n"
                + "Connection: close\r\n"
                + extraHeaders
                + "\r\n";
        out.write(header.getBytes(StandardCharsets.US_ASCII));
        if (!headOnly && body.length > 0) {
            out.write(body);
        }
        out.flush();
    }
}
