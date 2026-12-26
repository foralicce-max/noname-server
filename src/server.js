import http from "node:http";

import { loadConfig } from "./config.js";
import { createHttpHandler } from "./http-handler.js";
import { createNonameLobby } from "./noname-ws.js";

export function createAppServer(overrides = {}) {
	const config = loadConfig(overrides);
	const startedAt = new Date().toISOString();

	const lobby = createNonameLobby({
		heartbeatIntervalMs: config.heartbeatIntervalMs,
		keyCheckTimeoutMs: config.keyCheckTimeoutMs,
		maxClients: config.maxClients,
		maxRooms: config.maxRooms,
		maxPayloadBytes: config.maxPayloadBytes,
		trustProxy: config.trustProxy,
		bannedKeywords: config.bannedKeywords,
		bannedIps: config.bannedIps,
		bannedKeys: config.bannedKeys,
	});

	const httpHandler = createHttpHandler({ config, lobby, startedAt });
	const server = http.createServer((req, res) => {
		Promise.resolve(httpHandler(req, res)).catch(err => {
			console.error("[noname-server] HTTP error:", err);
			if (!res.headersSent) {
				res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
			}
			res.end(JSON.stringify({ error: "Internal Server Error" }));
		});
	});

	server.on("upgrade", (req, socket, head) => {
		lobby.handleUpgrade(req, socket, head);
	});

	return {
		config,
		server,
		lobby,

		start() {
			return new Promise((resolve, reject) => {
				const onError = err => {
					server.off("listening", onListening);
					reject(err);
				};
				const onListening = () => {
					server.off("error", onError);
					resolve(server.address());
				};
				server.once("error", onError);
				server.once("listening", onListening);
				server.listen(config.port, config.host);
			});
		},

		async stop() {
			await lobby.closeAll();
			server.closeIdleConnections?.();
			await new Promise((resolve, reject) => {
				server.close(err => (err ? reject(err) : resolve()));
				server.closeAllConnections?.();
			});
		},

		getAddress() {
			return server.address();
		},
	};
}
