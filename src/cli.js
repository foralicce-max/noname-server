#!/usr/bin/env node

import { createAppServer } from "./server.js";

const app = createAppServer();

let stopping = false;
async function shutdown(signal) {
	if (stopping) return;
	stopping = true;
	console.log(`[noname-server] 收到 ${signal}，正在关闭服务...`);
	try {
		await app.stop();
	} catch (err) {
		console.error("[noname-server] 关闭时出现错误:", err);
	}
	process.exit(0);
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

app
	.start()
	.then(addr => {
		const port = typeof addr === "object" && addr ? addr.port : app.config.port;
		console.log(`无名杀联机服务器已启动: http://localhost:${port}`);
		console.log(`联机状态与连接指引面板: http://localhost:${port}/panel`);
		console.log(`WebSocket 联机地址: ws://localhost:${port}/ws`);
	})
	.catch(err => {
		console.error("[noname-server] 启动失败:", err);
		process.exit(1);
	});
