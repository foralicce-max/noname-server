import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { after, before, test } from "node:test";
import { runInNewContext } from "node:vm";
import WebSocket from "ws";

import { createAppServer } from "../src/server.js";

let app;
let baseUrl;
let wsBaseUrl;

function createWsClient(wsPath = "/ws") {
	const ws = new WebSocket(`${wsBaseUrl}${wsPath}`);
	const queue = [];
	const waiters = [];

	ws.on("message", data => {
		const raw = data.toString();
		if (waiters.length > 0) {
			const resolve = waiters.shift();
			resolve(raw);
		} else {
			queue.push(raw);
		}
	});

	const nextRaw = (timeoutMs = 3000) => {
		if (queue.length > 0) {
			return Promise.resolve(queue.shift());
		}
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				const idx = waiters.indexOf(onMsg);
				if (idx !== -1) waiters.splice(idx, 1);
				reject(new Error(`Timed out waiting for WS message after ${timeoutMs}ms`));
			}, timeoutMs);
			const onMsg = msg => {
				clearTimeout(timer);
				resolve(msg);
			};
			waiters.push(onMsg);
		});
	};

	const nextJson = async (predicate, timeoutMs = 3000) => {
		const deadline = Date.now() + timeoutMs;
		while (true) {
			const remaining = Math.max(50, deadline - Date.now());
			const raw = await nextRaw(remaining);
			if (raw === "heartbeat") {
				if (!predicate) return raw;
				continue;
			}
			const parsed = JSON.parse(raw);
			if (!predicate || predicate(parsed)) {
				return parsed;
			}
		}
	};

	const waitOpen = () =>
		new Promise((resolve, reject) => {
			ws.once("open", resolve);
			ws.once("error", reject);
		});

	const waitClose = () =>
		new Promise(resolve => {
			if (ws.readyState === WebSocket.CLOSED) return resolve();
			ws.once("close", resolve);
		});

	return { ws, nextRaw, nextJson, waitOpen, waitClose };
}

before(async () => {
	app = createAppServer({
		port: 0,
		host: "127.0.0.1",
		serverName: "测试无名杀服务器",
		heartbeatIntervalMs: 600,
		keyCheckTimeoutMs: 2000,
		bannedKeywords: ["违禁词"],
	});
	const addr = await app.start();
	baseUrl = `http://127.0.0.1:${addr.port}`;
	wsBaseUrl = `ws://127.0.0.1:${addr.port}`;
});

after(async () => {
	if (app) await app.stop();
});

test("healthz and api/status report ready client without leaking secrets", async () => {
	const healthRes = await fetch(`${baseUrl}/healthz`);
	assert.equal(healthRes.status, 200);
	const health = await healthRes.json();
	assert.equal(health.ok, true);
	assert.equal(health.clientReady, true);
	assert.equal(health.assetMode, "hybrid-cdn");

	const statusRes = await fetch(`${baseUrl}/api/status`);
	assert.equal(statusRes.status, 200);
	const status = await statusRes.json();
	assert.equal(status.serverName, "测试无名杀服务器");
	assert.equal(status.onlineCount, 0);
	assert.equal(status.roomCount, 0);
	assert.deepEqual(status.rooms, []);
	assert.deepEqual(status.events, []);
});

test("panel UI assets load cleanly with proper headers", async () => {
	const panelRes = await fetch(`${baseUrl}/panel`);
	assert.equal(panelRes.status, 200);
	assert.match(panelRes.headers.get("content-type") || "", /text\/html/);
	const html = await panelRes.text();
	assert.match(html, /进入网页版无名杀/);
	assert.match(html, /color-scheme/);

	const cssRes = await fetch(`${baseUrl}/_panel/styles.css`);
	assert.equal(cssRes.status, 200);
	assert.match(cssRes.headers.get("content-type") || "", /text\/css/);

	const jsRes = await fetch(`${baseUrl}/_panel/app.js`);
	assert.equal(jsRes.status, 200);
	assert.match(jsRes.headers.get("content-type") || "", /text\/javascript/);
});

test("waiting room, player mapping and both 2v2 routes load the seat patches", async () => {
	const read = async route => {
		const response = await fetch(baseUrl + route);
		assert.equal(response.status, 200);
		assert.equal(response.headers.get("cache-control"), "no-cache");
		return response.text();
	};
	const html = await read("/");
	const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
	assert.ok(html.includes(".room-seat-hint"));
	for (const route of ["/noname/ui/create/index.js", "/noname/game/index.js"]) {
		assert.ok(html.includes(`src=".${imports[route]}"`));
	}
	assert.match(await read("/noname/room-seats.js"), /export function mountSeats/);
	assert.ok((await read(imports["/noname/ui/create/index.js"])).includes("mountSeats(game, lib, ui, _status);"));
	const engine = await read(imports["/noname/game/index.js"]);
	assert.ok(engine.includes('game.broadcast("updateWaiting", map, game.connectPlayers.picker?.sync());'));
	assert.ok(engine.includes("const seating = seatMap("));
	assert.ok(engine.includes("seating ? game.players[seating.positions[i]] : list.randomRemove()"));
	const versus = await read(imports["/mode/versus.js"]);
	assert.equal(versus, await read("/mode/versus/index.js"));
	const two = versus.slice(versus.indexOf("chooseCharacterOL2: () =>"), versus.indexOf("chooseCharacterOL1: () =>"));
	assert.ok(two.includes("game.players[_status.roomFirstSeat ?? 0]"));
	assert.ok(two.includes("fixed ? !bool : Math.random() < 0.5"));
	assert.ok(two.includes("fixed ? ref : game.players.randomGet()"));
});

test("Noname web client compatibility shims work properly", async () => {
	// Root index.html injects client-bridge.js
	const rootRes = await fetch(`${baseUrl}/`);
	assert.equal(rootRes.status, 200);
	const rootHtml = await rootRes.text();
	assert.match(rootHtml, /\/_server\/client-bridge\.js/);

	const bridgeRes = await fetch(`${baseUrl}/_server/client-bridge.js`);
	assert.equal(bridgeRes.status, 200);
	assert.match(bridgeRes.headers.get("content-type") || "", /text\/javascript/);
	assert.match(await bridgeRes.text(), /lib\.hallURL/);

	// Virtual JS response for /jit-test.ts
	const jitRes = await fetch(`${baseUrl}/jit-test.ts`);
	assert.equal(jitRes.status, 200);
	assert.match(jitRes.headers.get("content-type") || "", /text\/javascript/);
	const jitBody = await jitRes.text();
	assert.equal(jitBody.includes(": string"), false);
	assert.match(jitBody, /export const text =/);

	// Bundled /vue route
	const vueRes = await fetch(`${baseUrl}/vue`);
	assert.equal(vueRes.status, 200);
	assert.match(vueRes.headers.get("content-type") || "", /text\/javascript/);
	const vueHead = (await vueRes.text()).slice(0, 500);
	assert.ok(vueHead.length > 100);

	// service-worker.js header
	const swRes = await fetch(`${baseUrl}/service-worker.js`);
	assert.equal(swRes.status, 200);
	assert.equal(swRes.headers.get("service-worker-allowed"), "/");
	assert.match(swRes.headers.get("content-type") || "", /text\/javascript/);

	// node_modules/.pnpm/ file is accessible
	const pnpmRoot = path.join(app.config.clientDir, "node_modules", ".pnpm");
	const firstEntry = fs.readdirSync(pnpmRoot).find(name => name.startsWith("vue@"));
	assert.ok(firstEntry, "expected vue@ entry inside node_modules/.pnpm");
	const pnpmFileRes = await fetch(
		`${baseUrl}/node_modules/.pnpm/${encodeURIComponent(firstEntry)}/node_modules/vue/dist/vue.esm-browser.js`,
	);
	assert.equal(pnpmFileRes.status, 200);

	// mode/:name/index.js fallback to mode/:name.js
	const modeRes = await fetch(`${baseUrl}/mode/identity/index.js`);
	assert.equal(modeRes.status, 200);
	assert.match(modeRes.headers.get("content-type") || "", /text\/javascript/);

	// Upstream circular import TDZ fix for /noname/get/index.js
	const getIndexRes = await fetch(`${baseUrl}/noname/get/index.js`);
	assert.equal(getIndexRes.status, 200);
	const getIndexJs = await getIndexRes.text();
	assert.doesNotMatch(getIndexJs, /import\s*\{\s*Promises\s*\}\s*from\s*["']\.\/promises\.js["']/);
	assert.match(getIndexJs, /class Promises\s*\{\s*zip\(\)/);
	assert.match(getIndexJs, /promises\s*=\s*new Promises\(\);/);
	assert.match(getIndexJs, /export\s*\{[\s\S]*\bPromises\b[\s\S]*\};/);
});

test("read-only FS endpoints, write rejection, path traversal guard, and CDN redirect", async () => {
	const checkJs = await (await fetch(`${baseUrl}/checkFile?fileName=noname.js`)).json();
	assert.equal(checkJs.success, true);
	assert.equal(checkJs.data, "file");

	const checkMissing = await (await fetch(`${baseUrl}/checkFile?fileName=noname.config.txt`)).json();
	assert.equal(checkMissing.success, true);
	assert.deepEqual(checkMissing.data, {});

	const checkExt = await (await fetch(`${baseUrl}/checkDir?dir=extension`)).json();
	assert.equal(checkExt.success, true);
	assert.equal(checkExt.data, "directory");

	const extList = await (await fetch(`${baseUrl}/getFileList?dir=extension`)).json();
	assert.equal(extList.success, true);
	const folders = ["十周年UI"];
	if (fs.existsSync(path.join(app.config.clientDir, "extension/千幻聆音"))) folders.push("千幻聆音");
	assert.deepEqual(extList.data, { folders: folders.sort((a, b) => a.localeCompare(b)), files: [] });

	const readText = await (await fetch(`${baseUrl}/readFileAsText?fileName=game/build-info.json`)).json();
	assert.equal(readText.success, true);
	assert.equal(typeof readText.data, "string");

	const readBytes = await (await fetch(`${baseUrl}/readFile?fileName=game/build-info.json`)).json();
	assert.equal(readBytes.success, true);
	assert.ok(Array.isArray(readBytes.data) && readBytes.data.length > 0);

	// Write routes rejected with 403
	for (const route of ["/writeFile", "/removeFile", "/createDir", "/removeDir"]) {
		const r = await fetch(`${baseUrl}${route}`, { method: route === "/writeFile" ? "POST" : "GET" });
		assert.equal(r.status, 403, `${route} should be forbidden`);
		const body = await r.json();
		assert.equal(body.success, false);
		assert.equal(body.code, 403);
	}

	// Path traversal and hidden files blocked
	const traversalRes = await fetch(`${baseUrl}/checkFile?fileName=../package.json`);
	assert.equal(traversalRes.status, 400);

	const hiddenStatic = await fetch(`${baseUrl}/.noname-bundle.json`);
	assert.equal(hiddenStatic.status, 403);

	const rawTraversalStatus = await new Promise((resolve, reject) => {
		const url = new URL(baseUrl);
		const req = http.request(
			{ hostname: url.hostname, port: url.port, path: "/%2e%2e/package.json", method: "GET" },
			res => {
				res.resume();
				resolve(res.statusCode);
			},
		);
		req.on("error", reject);
		req.end();
	});
	assert.equal(rawTraversalStatus, 403);

	// Default background is served locally (no CDN delay)
	const bgRes = await fetch(`${baseUrl}/image/background/ol_bg.jpg`, { redirect: "manual" });
	assert.equal(bgRes.status, 200);
	assert.match(bgRes.headers.get("content-type") || "", /image\/jpeg/);

	// Heavy asset redirects to jsDelivr CDN
	const cdnRes = await fetch(`${baseUrl}/image/character/caocao.jpg`, { redirect: "manual" });
	assert.equal(cdnRes.status, 302);
	assert.equal(
		cdnRes.headers.get("location"),
		"https://cdn.jsdelivr.net/gh/libnoname/noname@v1.11.7/apps/core/image/character/caocao.jpg",
	);

	// Removed/unknown extensions return 404 immediately instead of 302 to core CDN
	const removedExtRes = await fetch(`${baseUrl}/extension/${encodeURIComponent("千幻聆音")}/info.json`, {
		redirect: "manual",
	});
	assert.equal(removedExtRes.status, 404);
	assert.equal(removedExtRes.headers.get("location"), null);
});

test("online start accepts a click after touch, sends once and handles a missing lobby reply", async () => {
	const route = "/noname/ui/create/menu/pages/startMenu.js";
	const html = await (await fetch(baseUrl)).text();
	const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
	assert.ok(imports[route].startsWith(route + "?v="));
	assert.ok(html.includes(`src=".${imports[route]}"`));
	const source = await (await fetch(baseUrl + imports[route])).text();
	// Execute the served button setup and original create handler, stopping
	// before the unrelated code that builds every mode's options.
	const setup = source.slice(source.indexOf("const startMenu ="), source.indexOf("  var clickMode ="));
	const messages = [], alerts = [], timeouts = [];
	const classList = () => Object.assign(new Set(), { contains: Set.prototype.has });
	const menu = { classList: classList() };
	const modePage = {
		appendChild(node) { node.parentNode = this; },
		querySelector() { return { mode: "versus" }; },
	};
	const game = { onlineKey: "host", send: (...args) => messages.push(args) };
	const lib = { config: { touchscreen: true, connect_avatar: "caocao" }, configOL: {} };
	const ui = { create: { connecting(done) { ui.connecting = done ? null : { firstChild: {} }; } } };
	const button = runInNewContext(setup + "return startButton; }; startMenu(true);", {
		game, ui, lib, WebSocket, menuContainer: menu, menuxpages: [modePage],
		_status: { creatingroom: true, touchconfirmed: true },
		document: { createElement(tag) {
			assert.equal(tag, "button");
			return Object.assign(new EventTarget(), { classList: classList() });
		} },
		get: { connectNickname: () => "房主" },
		clickContainer() { this.classList.add("hidden"); },
		alert: text => alerts.push(text),
		setTimeout: fn => timeouts.push(fn),
	});
	const click = () => button.dispatchEvent(new Event("click"));
	click();
	assert.match(alerts.shift(), /重新连接/);
	assert.equal(menu.classList.size, 0);
	game.ws = { readyState: WebSocket.OPEN };
	click();
	click();
	assert.equal(lib.configOL.mode, "versus");
	assert.deepEqual(messages, [["server", "create", "host", "房主", "caocao"]]);
	assert.match(ui.connecting.firstChild.textContent, /创建房间/);
	timeouts.shift()();
	assert.equal(ui.connecting, null);
	assert.match(alerts.shift(), /未响应/);
	menu.classList.clear();
	click();
	ui.create.connecting(true);
	ui.create.connecting();
	timeouts.shift()();
	assert.ok(ui.connecting);
	assert.deepEqual(alerts, []);
});

test("online decadeUI loads action controls before arenaReady and keeps card actions readable without CDN", async () => {
	const html = await (await fetch(baseUrl)).text();
	const { imports } = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]);
	const readModule = async file => {
		const route = "/extension/十周年UI/" + file;
		assert.ok(imports[route]?.startsWith(route + "?v="), file);
		const response = await fetch(baseUrl + imports[route]);
		assert.equal(response.status, 200);
		assert.equal(response.headers.get("cache-control"), "no-cache");
		return response.text();
	};
	const entry = await readModule("extension.js");
	assert.match(entry, /connect: true,[\s\S]*arenaReady\(\)[\s\S]*online-shousha/);
	const controls = await readModule("ui/lbtn/skins/shousha.js");
	assert.ok(controls.includes('ui.skills2.skills.filter(skill => skill === "_recasting")'));
	assert.ok(controls.includes("ui.click.skill(this.link)"));
	for (const label of ["重铸", "确定", "取消"]) {
		assert.ok(controls.includes(`_status.connectMode ? "${label}" :`));
	}
	const hooks = await readModule("src/core/hooks.js");
	assert.ok(hooks.includes('ui.selected.targets.length ? "取消" : "结束出牌"'));
	const prompt = await readModule("src/ui/cardPrompt.js");
	assert.ok(prompt.includes('_status.connectMode && event.skill === "_recasting"'));
	assert.ok(prompt.includes("先点「重铸」再选牌"));
});

test("Wuxie prompts work for remote, local, countered and incomplete events", async () => {
	// Run the served prompt formatter with just its translation dependencies.
	const response = await fetch(baseUrl + "/extension/十周年UI/src/ui/cardPrompt.js");
	const source = (await response.text()).replace(
		'import { lib, game, ui, get, _status } from "noname";',
		"const game = {}, get = { translation: String, slimNameHorizontal: String };",
	);
	const module = await import("data:text/javascript;base64," +
		Buffer.from(source + "\nexport { buildWuxieTipText };").toString("base64"));
	const text = event => module.buildWuxieTipText(event).map(part => part.text).join("");
	const map = { player: "甲", target: "乙", card: { name: "铁索连环" }, state: 1 };
	const remote = text({ info_map: map });
	assert.match(remote, /甲对乙使用的铁索连环即将生效/);
	assert.equal(text({ getParent: () => ({ _info_map: map }) }), remote);
	assert.match(text({ info_map: { state: -1, _source: map } }), /铁索连环即将失效/);
	assert.match(text({ info_map: { target: "乙", isJudge: true, card: { name: "乐不思蜀" } } }), /乙的乐不思蜀/);
	assert.equal(text({ prompt: "<b>等待响应</b>" }), "等待响应");
	assert.match(text({}), /无懈可击/);
});

test("Shousha UI (decadeUI) defaults, virtual manifest, local Spine, and CDN routing work", async () => {
	const extEnc = encodeURIComponent("十周年UI");

	// Status reports shousha preset
	const status = await (await fetch(`${baseUrl}/api/status`)).json();
	assert.equal(status.uiPreset, "shousha");
	const health = await (await fetch(`${baseUrl}/healthz`)).json();
	assert.equal(health.uiPreset, "shousha");

	// game/config.json injects auto-import & Shousha defaults
	const cfgRes = await fetch(`${baseUrl}/game/config.json`);
	assert.equal(cfgRes.status, 200);
	const cfg = await cfgRes.json();
	assert.equal(cfg.layout, "nova");
	assert.equal(cfg.card_style, "default");
	assert.equal(cfg.image_background, "ol_bg");
	assert.equal(cfg.extension_auto_import, true);
	assert.ok(Array.isArray(cfg.extensions) && cfg.extensions.includes("十周年UI"));
	assert.equal(cfg.extension_十周年UI_enable, true);
	assert.equal(cfg.extension_十周年UI_newDecadeStyle, "off");
	assert.equal(cfg.extension_十周年UI_chupaizhishi, "shousha");
	assert.equal(cfg.extension_十周年UI_aloneEquip, true);
	assert.ok(typeof cfg.extension_十周年UI_welcomeVersion === "string" && cfg.extension_十周年UI_welcomeVersion.length > 0);

	// decadeUI layout.css must use background-color instead of shorthand `background:` on html
	const layoutCssRes = await fetch(`${baseUrl}/extension/${extEnc}/src/styles/layout.css`);
	assert.equal(layoutCssRes.status, 200);
	const layoutCss = await layoutCssRes.text();
	assert.match(layoutCss, /html\s*\{[^}]*background-color:\s*rgb\(60,\s*60,\s*60\);/i);
	assert.doesNotMatch(layoutCss, /html\s*\{[^}]*(?<!-)background:\s*rgb\(60,\s*60,\s*60\);/i);
	assert.match(layoutCss, /#arena\.decadeUI\s*>\s*\.dialog\.prompt:not\(\.fullheight\)[\s\S]*pointer-events:\s*none;/i);
	assert.match(layoutCss, /#arena\.decadeUI\s*>\s*\.dialog\.fullwidth\.fullheight\.fixed\.noupdate[\s\S]*pointer-events:\s*auto;/i);
	assert.match(layoutCss, /\.dialog\.prompt\s+\.pointerdiv[\s\S]*pointer-events:\s*auto;/i);
	assert.match(layoutCss, /\.menu-container\.centermenu\s*\{[^}]*z-index:\s*14;/i);
	assert.match(layoutCss, /\.only_dialog > #dui-controls\s*\{[^}]*opacity: 1 !important/);
	assert.match(layoutCss, /\.menubutton\.round\s*\{[^}]*bottom: 7px/);
	assert.match(layoutCss, /\.choose-character > \.dialog:has\(\.add-setting\)/);

	// decadeUI loader.js patch drops Date.now() cache-busting and adds retry
	const loaderRes = await fetch(`${baseUrl}/extension/${extEnc}/src/core/loader.js`);
	assert.equal(loaderRes.status, 200);
	const loaderJs = await loaderRes.text();
	assert.doesNotMatch(loaderJs, /Date\.now\(\)/);
	assert.match(loaderJs, /loadAttempt/);
	assert.match(loaderJs, /attempt < 2/);

	// Extension entry & info.json served locally
	const entryRes = await fetch(`${baseUrl}/extension/${extEnc}/extension.js`);
	assert.equal(entryRes.status, 200);
	assert.match(entryRes.headers.get("content-type") || "", /text\/javascript/);
	const infoRes = await fetch(`${baseUrl}/extension/${extEnc}/info.json`);
	assert.equal(infoRes.status, 200);
	const info = await infoRes.json();
	assert.equal(info.name, "十周年UI");

	// Virtual manifest returns card skins dir listing
	const cardSkins = await (
		await fetch(`${baseUrl}/getFileList?dir=${encodeURIComponent("extension/十周年UI/image/card-skins/decade")}`)
	).json();
	assert.equal(cardSkins.success, true);
	assert.ok(
		Array.isArray(cardSkins.data?.files) && cardSkins.data.files.some(f => f.endsWith(".png")),
		"expected decade card skin .png files from virtual manifest",
	);

	// Virtual manifest checkFile for CDN-hosted font
	const fontCheck = await (
		await fetch(`${baseUrl}/checkFile?fileName=${encodeURIComponent("extension/十周年UI/ui/assets/fonts/ZY.ttf")}`)
	).json();
	assert.equal(fontCheck.success, true);
	assert.equal(fontCheck.data, "file");

	// Missing font redirects to zziyoo/decadeUI jsDelivr CDN (not libnoname/noname)
	const fontRes = await fetch(`${baseUrl}/extension/${extEnc}/ui/assets/fonts/ZY.ttf`, { redirect: "manual" });
	assert.equal(fontRes.status, 302);
	assert.equal(
		fontRes.headers.get("location"),
		"https://cdn.jsdelivr.net/gh/zziyoo/decadeUI@31182847b16f820ab1cb738feeb0957459e5c99e/ui/assets/fonts/ZY.ttf",
	);

	// Spine animation asset served locally (no CORS redirect)
	const spineRes = await fetch(`${baseUrl}/extension/${extEnc}/assets/animation/aar_chupaizhishi.png`, {
		redirect: "manual",
	});
	assert.equal(spineRes.status, 200);
	assert.match(spineRes.headers.get("content-type") || "", /image\/png/);

	// Hidden manifest blocked from direct static access
	const manifestRes = await fetch(`${baseUrl}/extension/${extEnc}/.decadeui-manifest.json`);
	assert.equal(manifestRes.status, 403);
});

test("WebSocket lobby rejects unknown paths and handles full multiplayer lifecycle", async () => {
	// Reject invalid WS upgrade path
	await new Promise(resolve => {
		const bad = new WebSocket(`${wsBaseUrl}/unknown`);
		bad.on("unexpected-response", (_req, res) => {
			assert.equal(res.statusCode, 404);
			resolve();
		});
		bad.on("error", () => resolve());
	});

	// Host connects on /ws, Guest connects on /
	const host = createWsClient("/ws");
	const guest = createWsClient("/");
	await Promise.all([host.waitOpen(), guest.waitOpen()]);

	const hostInit = await host.nextJson(m => m[0] === "roomlist");
	const guestInit = await guest.nextJson(m => m[0] === "roomlist");
	const guestWsid = guestInit[4];
	assert.equal(typeof hostInit[4], "string");
	assert.equal(typeof guestWsid, "string");

	// Send keys
	host.ws.send(JSON.stringify(["server", "key", ["host-key-1", "1.11.7"]]));
	guest.ws.send(JSON.stringify(["server", "key", ["guest-key-2", "1.11.7"]]));

	// Host creates room and sets config
	host.ws.send(JSON.stringify(["server", "create", "host-key-1", "曹操房主", "caocao", {}, "identity"]));
	const created = await host.nextJson(m => m[0] === "createroom");
	assert.equal(created[1], "host-key-1");

	const roomCfg = {
		mode: "identity",
		player_number: 8,
		gameStarted: false,
		observe: true,
		observeReady: false,
		title: "好友局",
	};
	host.ws.send(JSON.stringify(["server", "config", roomCfg]));

	const guestRooms = await guest.nextJson(m => m[0] === "updaterooms" && m[1].length === 1);
	assert.equal(guestRooms[1][0][0], "曹操房主");
	assert.equal(guestRooms[1][0][4], "host-key-1");

	// Events: banned keyword rejected, valid event created, guest joins and leaves
	const futureUtc = Date.now() + 3600_000;
	guest.ws.send(
		JSON.stringify([
			"server",
			"events",
			{ utc: futureUtc, day: 1, hour: 20, content: "包含违禁词", nickname: "刘备", avatar: "liubei" },
			"guest-key-2",
		]),
	);
	const deniedEv = await guest.nextJson(m => m[0] === "eventsdenied");
	assert.equal(deniedEv[1], "ban");

	guest.ws.send(
		JSON.stringify([
			"server",
			"events",
			{ utc: futureUtc, day: 1, hour: 20, content: "今晚八点国战", nickname: "刘备", avatar: "liubei" },
			"guest-key-2",
		]),
	);
	const evUpdate = await guest.nextJson(m => m[0] === "updateevents" && m[1].length === 1);
	const evId = evUpdate[1][0].id;
	assert.equal(evUpdate[1][0].content, "今晚八点国战");

	// Check /api/status reflects online room and event without leaking keys
	const liveStatus = await (await fetch(`${baseUrl}/api/status`)).json();
	assert.equal(liveStatus.onlineCount, 2);
	assert.equal(liveStatus.roomCount, 1);
	assert.equal(liveStatus.rooms[0].host, "曹操房主");
	assert.equal(liveStatus.rooms[0].mode, "identity");
	assert.equal(liveStatus.events.length, 1);
	assert.equal(JSON.stringify(liveStatus).includes("host-key-1"), false);
	assert.equal(JSON.stringify(liveStatus).includes("guest-key-2"), false);

	// Guest leaves event -> auto pruned
	guest.ws.send(JSON.stringify(["server", "events", evId, "guest-key-2", "leave"]));
	const evPruned = await guest.nextJson(m => m[0] === "updateevents" && m[1].length === 0);
	assert.equal(evPruned[1].length, 0);

	// Guest enters host room
	guest.ws.send(JSON.stringify(["server", "enter", "host-key-1", "刘备客机", "liubei"]));
	const connNotice = await host.nextJson(m => m[0] === "onconnection");
	assert.equal(connNotice[1], guestWsid);

	// Bidirectional relay: guest -> host (onmessage), host -> guest (send)
	guest.ws.send(JSON.stringify(["hello-from-guest"]));
	const relayedToHost = await host.nextJson(m => m[0] === "onmessage");
	assert.equal(relayedToHost[1], guestWsid);
	assert.equal(relayedToHost[2], JSON.stringify(["hello-from-guest"]));

	host.ws.send(JSON.stringify(["server", "send", guestWsid, JSON.stringify(["welcome-from-host"])]));
	const relayedToGuest = await guest.nextJson(m => m[0] === "welcome-from-host");
	assert.deepEqual(relayedToGuest, ["welcome-from-host"]);

	// Heartbeat echo keeps connections alive
	const hbMsg = await host.nextRaw(2000);
	assert.equal(hbMsg, "heartbeat");
	host.ws.send("heartbeat");
	const hbGuest = await guest.nextRaw(2000);
	assert.equal(hbGuest, "heartbeat");
	guest.ws.send("heartbeat");

	// Host disconnects -> guest receives selfclose, room cleaned up
	host.ws.close();
	await host.waitClose();

	const selfclose = await guest.nextJson(m => m[0] === "selfclose");
	assert.deepEqual(selfclose, ["selfclose"]);

	guest.ws.close();
	await guest.waitClose();

	// Allow close listeners to finish
	await new Promise(r => setTimeout(r, 80));
	const finalStatus = await (await fetch(`${baseUrl}/api/status`)).json();
	assert.equal(finalStatus.onlineCount, 0);
	assert.equal(finalStatus.roomCount, 0);
});

test("HTTP performance: Brotli compression on service-worker.js, ETag/304 on sendText routes, immutable .pnpm cache", async () => {
	// service-worker.js (> 4 MiB) is now compressed with Brotli
	const swRes = await fetch(`${baseUrl}/service-worker.js`, { headers: { "Accept-Encoding": "br, gzip" } });
	assert.equal(swRes.status, 200);
	assert.equal(swRes.headers.get("content-encoding"), "br");
	const swEtag = swRes.headers.get("etag");
	assert.ok(swEtag, "expected ETag on service-worker.js");
	const sw304 = await fetch(`${baseUrl}/service-worker.js`, { headers: { "If-None-Match": swEtag } });
	assert.equal(sw304.status, 304);

	// Dynamic sendText route (/) supports Brotli and ETag/304
	const rootRes = await fetch(`${baseUrl}/`, { headers: { "Accept-Encoding": "br, gzip" } });
	assert.equal(rootRes.status, 200);
	assert.equal(rootRes.headers.get("content-encoding"), "br");
	const rootEtag = rootRes.headers.get("etag");
	assert.ok(rootEtag, "expected ETag on /");
	const root304 = await fetch(`${baseUrl}/`, { headers: { "If-None-Match": rootEtag } });
	assert.equal(root304.status, 304);

	// Versioned .pnpm asset gets 7-day immutable caching
	const pnpmRoot = path.join(app.config.clientDir, "node_modules", ".pnpm");
	const firstEntry = fs.readdirSync(pnpmRoot).find(name => name.startsWith("vue@"));
	const pnpmRes = await fetch(
		`${baseUrl}/node_modules/.pnpm/${encodeURIComponent(firstEntry)}/node_modules/vue/dist/vue.esm-browser.js`,
	);
	assert.equal(pnpmRes.status, 200);
	assert.equal(pnpmRes.headers.get("cache-control"), "public, max-age=604800, immutable");
});

test("Web client resolves the browser initializer and skips missing favicon probes", async () => {
	const preload = await fetch(`${baseUrl}/preload.js`);
	assert.equal(preload.status, 200);
	assert.match(await preload.text(), /export \{ default \} from "\/noname\/init\/browser.js"/);
	assert.equal((await fetch(`${baseUrl}/noname/init/browser.js`)).status, 200);
	assert.equal((await fetch(`${baseUrl}/favicon.ico`)).status, 204);
});

test("Core portraits skip the redirect and use the available Fazheng illustration", async () => {
	const response = await fetch(`${baseUrl}/image/character/huan_fazheng.jpg`, { redirect: "manual" });
	assert.equal(response.status, 302);
	const cdn = app.config.assetCdnBase;
	assert.equal(response.headers.get("location"), `${cdn}/image/character/fazheng.jpg`);

	const source = await (await fetch(`${baseUrl}/noname/init/polyfill.js`)).text();
	const method = source.match(/HTMLDivElement\.prototype\.setBackgroundImage = (function\(img\) \{[\s\S]*?\n\});/);
	assert.ok(method);
	const lib = { assetURL: "" };
	const setImage = new Function("lib", "return " + method[1])(lib);
	const element = { style: {} };
	const images = ["image/character/huan_fazheng.jpg", "image/character/caocao.jpg"];
	images.unique = () => images;
	setImage.call(element, images);
	assert.equal(element.style.backgroundImage, `url("${cdn}/image/character/fazheng.jpg"),url("${cdn}/image/character/caocao.jpg")`);
	setImage.call(element, "image/card/sha.jpg");
	assert.equal(element.style.backgroundImage, 'url("image/card/sha.jpg")');
	lib.assetURL = "/custom/";
	setImage.call(element, images[1]);
	assert.equal(element.style.backgroundImage, 'url("/custom/image/character/caocao.jpg")');
});
