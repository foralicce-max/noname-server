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
	appServer = createAppServer({
		host: "127.0.0.1",
		port: 0,
		clientDir: path.join(__dirname, "public", "noname"),
		defaultHallUrl: DEFAULT_HALL_URL,
		serverName: "无名杀 · 手杀版（电脑版）",
	});

	const addr = await appServer.start();
	const localUrl = `http://127.0.0.1:${addr.port}/`;
	createWindow(localUrl);
}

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

app.on("window-all-closed", () => {
	globalShortcut.unregisterAll();
	if (appServer) {
		appServer.stop().finally(() => app.quit());
		appServer = null;
	} else {
		app.quit();
	}
});

app.on("before-quit", () => {
	if (appServer) {
		appServer.stop().catch(() => {});
		appServer = null;
	}
});
