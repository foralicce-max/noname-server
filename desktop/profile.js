import fs from "node:fs";
import path from "node:path";

// v7 and earlier chose a new loopback port for each launch. Keep the most
// recently used Chromium IndexedDB origin in place instead of copying live DBs.
export function profilePort(profile) {
	const file = path.join(profile, "game-port");
	if (fs.existsSync(file)) {
		const port = Number(fs.readFileSync(file, "utf8"));
		if (Number.isInteger(port) && port >= 1024 && port <= 65535) return port;
	}
	const db = path.join(profile, "IndexedDB");
	if (!fs.existsSync(db)) return 0;
	let latest = 0;
	let port = 0;
	for (const name of fs.readdirSync(db)) {
		const match = /^http_127\.0\.0\.1_(\d+)\.indexeddb\.leveldb$/.exec(name);
		if (!match || +match[1] < 1024 || +match[1] > 65535) continue;
		const dir = path.join(db, name);
		for (const entry of fs.readdirSync(dir)) {
			if (!/^\d+\.(log|ldb)$/.test(entry)) continue;
			const stat = fs.statSync(path.join(dir, entry), { throwIfNoEntry: false });
			if (stat?.size && stat.mtimeMs > latest) {
				latest = stat.mtimeMs;
				port = Number(match[1]);
			}
		}
	}
	return port;
}

export function rememberPort(profile, port) {
	fs.writeFileSync(path.join(profile, "game-port"), String(port));
}
