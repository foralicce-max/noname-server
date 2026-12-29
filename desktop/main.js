import { profilePort, rememberPort } from "./profile.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BrowserWindow, dialog, globalShortcut, Menu } from "electron";
import { createAppServer } from "./src/server.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_HALL_URL = process.env.DEFAULT_HALL_URL || "wss://noname-server-xwbycsdhia-uw.a.run.app/ws";

let mainWindow = null;
let appServer = null;

function createWindow(url) {
	mainWindow = new BrowserWindow({
		width: 1280,
		height: 760,
		minWidth: 960,
		minHeight: 600,
		title: "无名杀 · 手杀版",
		backgroundColor: "#2a2420",
		autoHideMenuBar: true,
		webPreferences: {
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: true,
			backgroundThrottling: false,
		},
	});

	Menu.setApplicationMenu(null);
	mainWindow.loadURL(url);

	mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));

	mainWindow.webContents.on("before-input-event", (_event, input) => {
		if (input.type === "keyDown" && input.key === "F11") {
			mainWindow.setFullScreen(!mainWindow.isFullScreen());
		} else if (input.type === "keyDown" && (input.key === "F5" || (input.control && input.key.toLowerCase() === "r"))) {
			mainWindow.webContents.reload();
		}
	});

	mainWindow.on("closed", () => {
		mainWindow = null;
	});
}

async function bootstrap() {
	const profile = app.getPath("sessionData");
	const port = profilePort(profile);
	appServer = createAppServer({
		host: "127.0.0.1",
		port,
		clientDir: path.join(__dirname, "public", "noname"),
		defaultHallUrl: DEFAULT_HALL_URL,
		serverName: "无名杀 · 手杀版（电脑版）",
	});

	const addr = await appServer.start().catch(error => {
		if (error.code === "EADDRINUSE") {
			throw new Error(`游戏端口 ${port} 已被占用。请关闭占用该端口的程序后重试，原设置仍然保留。`);
		}
		throw error;
	});
	rememberPort(profile, addr.port);
	const localUrl = `http://127.0.0.1:${addr.port}/`;
	createWindow(localUrl);
}

if (!app.requestSingleInstanceLock()) {
	app.quit();
} else {
	app.on("second-instance", () => {
		if (mainWindow?.isMinimized()) mainWindow.restore();
		mainWindow?.focus();
	});
	app.whenReady().then(async () => {
		try {
			await bootstrap();
		} catch (err) {
			dialog.showErrorBox("无名杀启动失败", String(err?.stack || err));
			app.quit();
		}

		app.on("activate", () => {
			if (BrowserWindow.getAllWindows().length === 0) {
				bootstrap().catch(err => {
					dialog.showErrorBox("无名杀启动失败", String(err?.stack || err));
				});
			}
		});
	});
}

app.on("window-all-closed", () => {
	globalShortcut.unregisterAll();
	if (appServer?.server.listening) {
		appServer.stop().finally(() => app.quit());
		appServer = null;
	} else {
		app.quit();
	}
});

app.on("before-quit", () => {
	if (appServer?.server.listening) {
		appServer.stop().catch(() => {});
		appServer = null;
	}
});
