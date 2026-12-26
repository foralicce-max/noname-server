import { WebSocketServer } from "ws";

const ACCEPTED_WS_PATHS = new Set(["/", "/ws", "/ws/"]);

function extractClientIp(req, trustProxy) {
	if (trustProxy) {
		const forwarded = req.headers["x-forwarded-for"];
		if (typeof forwarded === "string" && forwarded.trim()) {
			return forwarded.split(",")[0].trim();
		}
		if (Array.isArray(forwarded) && forwarded.length > 0) {
			return String(forwarded[0]).split(",")[0].trim();
		}
	}
	return req.socket?.remoteAddress ?? "";
}

function getSafePathname(rawUrl) {
	try {
		return new URL(rawUrl || "/", "http://localhost").pathname;
	} catch {
		return "";
	}
}

export function createNonameLobby(options = {}) {
	const heartbeatIntervalMs = options.heartbeatIntervalMs ?? 25000;
	const keyCheckTimeoutMs = options.keyCheckTimeoutMs ?? 5000;
	const maxClients = options.maxClients ?? 500;
	const maxRooms = options.maxRooms ?? 100;
	const maxPayloadBytes = options.maxPayloadBytes ?? 4 * 1024 * 1024;
	const trustProxy = options.trustProxy !== false;

	const clients = new Map();
	const rooms = new Map();
	const events = [];

	const bannedKeys = new Set(options.bannedKeys ?? []);
	const bannedIps = new Set(options.bannedIps ?? []);
	const bannedKeywords = [...(options.bannedKeywords ?? [])].filter(Boolean);

	const wss = new WebSocketServer({
		noServer: true,
		maxPayload: maxPayloadBytes,
	});

	const clearClientTimers = client => {
		clearTimeout(client.keyCheck);
		clearInterval(client.heartbeat);
		client.keyCheck = undefined;
		client.heartbeat = undefined;
	};

	const util = {
		nickname(str) {
			return typeof str === "string" && str.length > 0 ? str.slice(0, 12) : "无名玩家";
		},

		isBanned(str) {
			if (typeof str !== "string") return false;
			return bannedKeywords.some(k => str.includes(k));
		},

		sendl(client, ...args) {
			if (!client || client.readyState !== 1) return;
			try {
				client.send(JSON.stringify(args));
			} catch {
				try {
					client.close();
				} catch {
					// ignore close errors on broken socket
				}
			}
		},

		newId() {
			return Math.floor(1e9 + Math.random() * 9e9).toString();
		},

		countRoomClients() {
			const clientCount = new Map();
			rooms.forEach((_, key) => clientCount.set(key, 0));
			clients.forEach(c => {
				if (c.room && !c.servermode) {
					const key = c.room.key;
					clientCount.set(key, (clientCount.get(key) || 0) + 1);
				}
			});
			return clientCount;
		},

		buildRoomList() {
			const roomList = [];
			const clientCount = util.countRoomClients();

			rooms.forEach((room, key) => {
				const count = clientCount.get(key) || 0;
				if (room.servermode) {
					roomList.push("server");
				} else if (room.owner && room.config) {
					if (count === 0) {
						util.sendl(room.owner, "reloadroom");
					}
					roomList.push([room.owner.nickname, room.owner.avatar, room.config, count, room.key]);
				}
			});

			return roomList;
		},

		buildClientList() {
			const out = [];
			clients.forEach(c => {
				out.push([c.nickname, c.avatar, !c.room, c.status, c.wsid, c.onlineKey]);
			});
			return out;
		},

		updateRooms() {
			const roomList = util.buildRoomList();
			const clientList = util.buildClientList();
			clients.forEach(c => {
				if (!c.room) util.sendl(c, "updaterooms", roomList, clientList);
			});
		},

		updateClients() {
			const list = util.buildClientList();
			clients.forEach(c => {
				if (!c.room) util.sendl(c, "updateclients", list);
			});
		},

		checkEvents() {
			const now = Date.now();
			for (let i = 0; i < events.length; i++) {
				if (events[i].utc <= now) {
					events.splice(i--, 1);
				}
			}
			return events;
		},

		updateEvents() {
			util.checkEvents();
			clients.forEach(c => {
				if (!c.room) util.sendl(c, "updateevents", events);
			});
		},
	};

	const handlers = {
		create(client, key, nickname, avatar, config) {
			if (client.onlineKey !== key) return;
			if (rooms.size >= maxRooms && !rooms.has(key)) {
				util.sendl(client, "denied", "full");
				return;
			}

			client.nickname = util.nickname(nickname);
			client.avatar = typeof avatar === "string" ? avatar : "caocao";

			const room = { key, owner: client, config };
			rooms.set(key, room);

			client.room = room;
			delete client.status;

			util.sendl(client, "createroom", key);
			util.updateRooms();
		},

		enter(client, key, nickname, avatar) {
			const room = rooms.get(key);
			if (!room) return util.sendl(client, "enterroomfailed");

			if (!room.owner) return util.sendl(client, "enterroomfailed");

			if (
				!room.config ||
				(room.config.gameStarted && (!room.config.observe || !room.config.observeReady))
			) {
				return util.sendl(client, "enterroomfailed");
			}

			client.nickname = util.nickname(nickname);
			client.avatar = typeof avatar === "string" ? avatar : "caocao";
			client.room = room;
			delete client.status;

			client.owner = room.owner;
			util.sendl(room.owner, "onconnection", client.wsid);
			util.updateRooms();
		},

		changeAvatar(client, nickname, avatar) {
			client.nickname = util.nickname(nickname);
			if (typeof avatar === "string") client.avatar = avatar;
			util.updateClients();
		},

		key(client, id) {
			if (!id || typeof id !== "object" || typeof id[0] !== "string" || !id[0]) {
				util.sendl(client, "denied", "key");
				return client.close();
			}
			if (bannedKeys.has(id[0])) {
				if (client.clientIp) bannedIps.add(client.clientIp);
				util.sendl(client, "denied", "banned");
				return client.close();
			}
			client.onlineKey = id[0];
			clearTimeout(client.keyCheck);
			client.keyCheck = undefined;
		},

		events(client, cfg, id, type) {
			if (typeof id !== "string" || bannedKeys.has(id) || client.onlineKey !== id) {
				if (client.clientIp) bannedIps.add(client.clientIp);
				util.sendl(client, "denied", "banned");
				client.close();
				return;
			}

			let changed = false;
			const now = Date.now();

			if (typeof cfg === "string") {
				for (const ev of events) {
					if (ev.id === cfg) {
						if (type === "join" && !ev.members.includes(id)) {
							ev.members.push(id);
							changed = true;
						}
						if (type === "leave") {
							const idx = ev.members.indexOf(id);
							if (idx !== -1) {
								ev.members.splice(idx, 1);
								if (ev.members.length === 0) {
									const index = events.indexOf(ev);
									if (index !== -1) events.splice(index, 1);
								}
								changed = true;
							}
						}
						break;
					}
				}
			} else if (
				cfg &&
				typeof cfg === "object" &&
				"utc" in cfg &&
				"day" in cfg &&
				"hour" in cfg &&
				"content" in cfg
			) {
				if (events.length >= 20) util.sendl(client, "eventsdenied", "total");
				else if (cfg.utc <= now) util.sendl(client, "eventsdenied", "time");
				else if (util.isBanned(cfg.content)) util.sendl(client, "eventsdenied", "ban");
				else {
					const item = {
						...cfg,
						nickname: util.nickname(cfg.nickname),
						avatar: typeof cfg.avatar === "string" && cfg.avatar ? cfg.avatar : "caocao",
						creator: id,
						id: util.newId(),
						members: [id],
					};
					events.unshift(item);
					changed = true;
				}
			}

			if (changed) util.updateEvents();
		},

		config(client, config) {
			const room = client.room;
			if (!room || room.owner !== client) return;

			if (room.servermode) {
				room.servermode = false;
			}
			room.config = config;
			util.updateRooms();
		},

		status(client, str) {
			if (typeof str === "string") client.status = str.slice(0, 64);
			else delete client.status;
			util.updateClients();
		},

		send(client, id, message) {
			const target = clients.get(id);
			if (target && target.owner === client && target.readyState === 1) {
				try {
					target.send(message);
				} catch {
					target.close();
				}
			}
		},

		close(client, id) {
			const target = clients.get(id);
			if (target && target.owner === client) {
				try {
					target.close();
				} catch {
					// ignore
				}
			}
		},
	};

	const handleConnection = (ws, req) => {
		const client = ws;
		const ip = extractClientIp(req, trustProxy);

		client.on("error", () => {
			// Prevent unhandled socket errors from terminating the process.
		});

		if (ip && bannedIps.has(ip)) {
			util.sendl(client, "denied", "banned");
			setTimeout(() => {
				try {
					ws.close();
				} catch {
					// ignore
				}
			}, 300);
			return;
		}

		if (clients.size >= maxClients) {
			util.sendl(client, "denied", "full");
			setTimeout(() => {
				try {
					ws.close();
				} catch {
					// ignore
				}
			}, 300);
			return;
		}

		client.wsid = util.newId();
		client.clientIp = ip;
		client.nickname = "无名玩家";
		client.avatar = "caocao";
		client.beat = false;
		clients.set(client.wsid, client);

		client.keyCheck = setTimeout(() => {
			util.sendl(client, "denied", "key");
			setTimeout(() => {
				try {
					client.close();
				} catch {
					// ignore
				}
			}, 300);
		}, keyCheckTimeoutMs);

		util.sendl(
			client,
			"roomlist",
			util.buildRoomList(),
			util.checkEvents(),
			util.buildClientList(),
			client.wsid,
		);

		client.heartbeat = setInterval(() => {
			if (client.beat) {
				clearClientTimers(client);
				try {
					client.close();
				} catch {
					// ignore
				}
				return;
			}
			client.beat = true;
			try {
				client.send("heartbeat");
			} catch {
				clearClientTimers(client);
				try {
					client.close();
				} catch {
					// ignore
				}
			}
		}, heartbeatIntervalMs);

		client.on("message", msg => {
			const raw = msg.toString();
			if (raw === "heartbeat") {
				client.beat = false;
				return;
			}

			if (client.owner) {
				util.sendl(client.owner, "onmessage", client.wsid, raw);
				return;
			}

			let arr;
			try {
				arr = JSON.parse(raw);
				if (!Array.isArray(arr)) throw new Error("not array");
			} catch {
				util.sendl(client, "denied", "banned");
				return;
			}

			if (arr.shift() !== "server") return;

			const type = arr.shift();
			const handler = handlers[type];
			if (typeof handler !== "function") return;

			handler(client, ...arr);
		});

		client.on("close", () => {
			clearClientTimers(client);

			let ownedRoomRemoved = false;
			rooms.forEach((room, key) => {
				if (room.owner === client) {
					ownedRoomRemoved = true;
					clients.forEach(c => {
						if (c.room === room && c !== client) {
							delete c.owner;
							util.sendl(c, "selfclose");
						}
					});
					rooms.delete(key);
				}
			});

			if (client.owner) {
				util.sendl(client.owner, "onclose", client.wsid);
			}

			clients.delete(client.wsid);

			if (client.room || ownedRoomRemoved) util.updateRooms();
			else util.updateClients();
		});
	};

	wss.on("connection", handleConnection);
	wss.on("error", () => {
		// Prevent unhandled server errors from terminating the process.
	});

	return {
		wss,

		handleUpgrade(req, socket, head) {
			const pathname = getSafePathname(req.url);
			if (!ACCEPTED_WS_PATHS.has(pathname)) {
				socket.write("HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n");
				socket.destroy();
				return;
			}
			wss.handleUpgrade(req, socket, head, ws => {
				wss.emit("connection", ws, req);
			});
		},

		getSnapshot() {
			util.checkEvents();
			const clientCount = util.countRoomClients();
			let lobbyCount = 0;
			clients.forEach(c => {
				if (!c.room) lobbyCount += 1;
			});

			const roomList = [];
			rooms.forEach((room, key) => {
				if (room.servermode) return;
				const cfg = room.config && typeof room.config === "object" ? room.config : {};
				const rawMax = Number(cfg.player_number ?? cfg.number ?? 0);
				roomList.push({
					host: room.owner?.nickname || "无名玩家",
					avatar: room.owner?.avatar || "caocao",
					mode: typeof cfg.mode === "string" && cfg.mode ? cfg.mode : "identity",
					playerCount: clientCount.get(key) || 0,
					maxPlayers: Number.isFinite(rawMax) && rawMax > 0 ? rawMax : null,
					gameStarted: Boolean(cfg.gameStarted),
					observe: Boolean(cfg.observe),
					observeReady: Boolean(cfg.observeReady),
					title: typeof cfg.title === "string" ? cfg.title.slice(0, 64) : "",
				});
			});

			const eventList = events.map(ev => ({
				id: ev.id,
				nickname: ev.nickname,
				avatar: ev.avatar,
				utc: ev.utc,
				content: typeof ev.content === "string" ? ev.content.slice(0, 200) : "",
				memberCount: Array.isArray(ev.members) ? ev.members.length : 0,
			}));

			return {
				onlineCount: clients.size,
				lobbyCount,
				roomCount: roomList.length,
				rooms: roomList,
				events: eventList,
			};
		},

		closeAll() {
			const curClients = [...clients.values()];
			for (const client of curClients) {
				clearClientTimers(client);
				try {
					client.terminate();
				} catch {
					// ignore
				}
			}
			clients.clear();
			rooms.clear();
			return new Promise(resolve => {
				wss.close(() => resolve());
			});
		},
	};
}
