import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const projectRoot = path.resolve(__dirname, "..");

function parseList(raw) {
	if (!raw) return [];
	return String(raw)
		.split(",")
		.map(s => s.trim())
		.filter(Boolean);
}

function parsePositiveInt(raw, fallback) {
	if (raw === undefined || raw === "") return fallback;
	const n = Number(raw);
	if (!Number.isInteger(n) || n <= 0) {
		throw new Error(`Invalid positive integer configuration value: ${raw}`);
	}
	return n;
}

function parsePort(raw, fallback = 8080) {
	if (raw === undefined || raw === "") return fallback;
	const n = Number(raw);
	if (!Number.isInteger(n) || n < 0 || n > 65535) {
		throw new Error(`Invalid port: ${raw}`);
	}
	return n;
}

export function loadConfig(overrides = {}) {
	const nonameVersion = overrides.nonameVersion ?? process.env.NONAME_VERSION ?? "v1.11.7";
	const rawCdn =
		overrides.assetCdnBase !== undefined
			? overrides.assetCdnBase
			: process.env.ASSET_CDN_BASE !== undefined
				? process.env.ASSET_CDN_BASE
				: `https://cdn.jsdelivr.net/gh/libnoname/noname@${nonameVersion}/apps/core`;
	const normalizedCdn =
		!rawCdn || String(rawCdn).toLowerCase() === "off"
			? ""
			: String(rawCdn).replace(/\/+$/, "");

	const decadeUiRef = overrides.decadeUiRef ?? process.env.DECADE_UI_REF ?? "31182847b16f820ab1cb738feeb0957459e5c99e";
	const rawDecadeCdn =
		overrides.decadeUiCdnBase !== undefined
			? overrides.decadeUiCdnBase
			: process.env.DECADE_UI_CDN_BASE !== undefined
				? process.env.DECADE_UI_CDN_BASE
				: `https://cdn.jsdelivr.net/gh/zziyoo/decadeUI@${decadeUiRef}`;
	const normalizedDecadeCdn =
		!rawDecadeCdn || String(rawDecadeCdn).toLowerCase() === "off"
			? ""
			: String(rawDecadeCdn).replace(/\/+$/, "");
	const defaultUiStyle = overrides.defaultUiStyle ?? process.env.DEFAULT_UI_STYLE ?? "off";

	return {
		port: overrides.port !== undefined ? parsePort(overrides.port) : parsePort(process.env.PORT, 8080),
		host: overrides.host ?? process.env.HOST ?? (process.env.K_SERVICE ? "0.0.0.0" : "127.0.0.1"),
		serverName: overrides.serverName ?? process.env.SERVER_NAME ?? "无名杀联机服务器",
		nonameVersion,
		clientDir: path.resolve(
			overrides.clientDir ?? process.env.NONAME_CLIENT_DIR ?? path.join(projectRoot, "public", "noname"),
		),
		assetCdnBase: normalizedCdn,
		decadeUiRef,
		decadeUiCdnBase: normalizedDecadeCdn,
		defaultUiStyle,
		defaultHallUrl: overrides.defaultHallUrl ?? process.env.DEFAULT_HALL_URL ?? "",
		heartbeatIntervalMs:
			overrides.heartbeatIntervalMs ?? parsePositiveInt(process.env.HEARTBEAT_INTERVAL_MS, 25000),
		keyCheckTimeoutMs:
			overrides.keyCheckTimeoutMs ?? parsePositiveInt(process.env.KEY_CHECK_TIMEOUT_MS, 5000),
		maxClients: overrides.maxClients ?? parsePositiveInt(process.env.MAX_CLIENTS, 500),
		maxRooms: overrides.maxRooms ?? parsePositiveInt(process.env.MAX_ROOMS, 100),
		maxPayloadBytes:
			overrides.maxPayloadBytes ?? parsePositiveInt(process.env.MAX_PAYLOAD_BYTES, 4 * 1024 * 1024),
		trustProxy: overrides.trustProxy ?? process.env.TRUST_PROXY !== "false",
		bannedKeywords: overrides.bannedKeywords ?? parseList(process.env.BANNED_KEYWORDS),
		bannedIps: new Set(overrides.bannedIps ?? parseList(process.env.BANNED_IPS)),
		bannedKeys: new Set(overrides.bannedKeys ?? parseList(process.env.BANNED_KEYS)),
	};
}
