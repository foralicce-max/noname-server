const MODE_LABELS = {
	identity: "身份场",
	guozhan: "国战",
	versus: "对决",
	doudizhu: "斗地主",
	single: "单挑",
	boss: "挑战",
	chess: "战棋",
	stone: "炉石",
	tafang: "塔防",
	brawl: "乱斗",
};

const ASSET_MODE_LABELS = {
	full: "完整离线资源",
	"hybrid-cdn": "精简核心 + 在线图音",
	"core-only": "仅核心资源",
	missing: "客户端待安装",
};

const UI_PRESET_LABELS = {
	shousha: "默认界面：手杀风格",
	decade: "默认界面：十周年风格",
	othersOff: "默认界面：一将成名",
	onlineUI: "默认界面：Online",
	babysha: "默认界面：欢乐三国杀",
	codename: "默认界面：名将杀",
	threedol: "默认界面：OL3D",
	classic: "默认界面：原版经典",
};

const wsProto = location.protocol === "https:" ? "wss:" : "ws:";
const primaryInput = document.getElementById("ws-url-primary");
const rootInput = document.getElementById("ws-url-root");
const announcer = document.getElementById("live-announcer");
const refreshBtn = document.getElementById("refresh-btn");

if (primaryInput) primaryInput.value = `${wsProto}//${location.host}/ws`;
if (rootInput) rootInput.value = `${wsProto}//${location.host}`;

function announce(message) {
	if (!announcer) return;
	announcer.textContent = "";
	setTimeout(() => {
		announcer.textContent = message;
	}, 20);
}

function formatUptime(sec) {
	const total = Math.max(0, Number(sec) || 0);
	const days = Math.floor(total / 86400);
	const hours = Math.floor((total % 86400) / 3600);
	const minutes = Math.floor((total % 3600) / 60);
	if (days > 0) return `已运行 ${days} 天 ${hours} 小时`;
	if (hours > 0) return `已运行 ${hours} 小时 ${minutes} 分钟`;
	if (minutes > 0) return `已运行 ${minutes} 分钟`;
	return `已运行 ${total} 秒`;
}

function formatEventTime(utc) {
	const d = new Date(Number(utc));
	if (Number.isNaN(d.getTime())) return "时间待定";
	return d.toLocaleString("zh-CN", {
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
	});
}

function setText(id, value) {
	const el = document.getElementById(id);
	if (el) el.textContent = value;
}

function renderRooms(rooms) {
	const tbody = document.getElementById("rooms-tbody");
	if (!tbody) return;
	tbody.replaceChildren();

	if (!Array.isArray(rooms) || rooms.length === 0) {
		const tr = document.createElement("tr");
		tr.className = "empty-row";
		const td = document.createElement("td");
		td.colSpan = 5;
		td.textContent = "当前暂无公开房间，点击上方「进入网页版无名杀」即可创建房间。";
		tr.appendChild(td);
		tbody.appendChild(tr);
		return;
	}

	for (const room of rooms) {
		const tr = document.createElement("tr");

		const hostCell = document.createElement("th");
		hostCell.scope = "row";
		hostCell.textContent = room.host || "无名玩家";
		tr.appendChild(hostCell);

		const titleCell = document.createElement("td");
		titleCell.textContent = room.title || "欢迎加入对局";
		tr.appendChild(titleCell);

		const modeCell = document.createElement("td");
		modeCell.textContent = MODE_LABELS[room.mode] || room.mode || "未知模式";
		tr.appendChild(modeCell);

		const countCell = document.createElement("td");
		countCell.textContent = room.maxPlayers
			? `${room.playerCount} / ${room.maxPlayers}`
			: `${room.playerCount} 人`;
		tr.appendChild(countCell);

		const stateCell = document.createElement("td");
		const badge = document.createElement("span");
		badge.className = room.gameStarted ? "room-badge started" : "room-badge";
		if (room.gameStarted) {
			badge.textContent = room.observe && room.observeReady ? "对局中（可旁观）" : "对局中";
		} else {
			badge.textContent = "等待加入";
		}
		stateCell.appendChild(badge);
		tr.appendChild(stateCell);

		tbody.appendChild(tr);
	}
}

function renderEvents(events) {
	const list = document.getElementById("events-list");
	if (!list) return;
	list.replaceChildren();

	if (!Array.isArray(events) || events.length === 0) {
		const li = document.createElement("li");
		li.className = "event-empty";
		li.textContent = "暂无约局公告，可在联机大厅中发起约局。";
		list.appendChild(li);
		return;
	}

	for (const ev of events) {
		const li = document.createElement("li");
		li.className = "event-item";

		const meta = document.createElement("div");
		meta.className = "event-meta";

		const who = document.createElement("span");
		who.textContent = `${ev.nickname || "无名玩家"} · ${ev.memberCount || 1} 人报名`;
		meta.appendChild(who);

		const when = document.createElement("span");
		when.textContent = formatEventTime(ev.utc);
		meta.appendChild(when);

		const content = document.createElement("p");
		content.className = "event-content";
		content.textContent = ev.content || "";

		li.appendChild(meta);
		li.appendChild(content);
		list.appendChild(li);
	}
}

async function fetchStatus() {
	try {
		const res = await fetch("/api/status", { cache: "no-store" });
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const data = await res.json();

		setText("server-name", data.serverName || "无名杀联机服务器");
		setText("server-version", `无名杀版本 ${data.version || "—"}`);

		const servicePill = document.getElementById("service-pill");
		if (servicePill) {
			servicePill.textContent = data.clientReady ? "服务运行中" : "仅联机就绪（待装网页端）";
			servicePill.classList.toggle("pill-warn", !data.clientReady);
		}

		setText("ui-pill", UI_PRESET_LABELS[data.uiPreset] || "默认界面：原版经典");
		setText("asset-pill", ASSET_MODE_LABELS[data.assetMode] || "资源状态未知");
		setText("uptime-pill", formatUptime(data.uptimeSec));

		setText("stat-online", String(data.onlineCount ?? 0));
		setText("stat-lobby", String(data.lobbyCount ?? 0));
		setText("stat-rooms", String(data.roomCount ?? 0));
		setText("stat-events", String(Array.isArray(data.events) ? data.events.length : 0));

		renderRooms(data.rooms);
		renderEvents(data.events);

		const now = new Date().toLocaleTimeString("zh-CN", { hour12: false });
		setText("last-updated", `最近更新：${now}（每 5 秒自动同步）`);
	} catch {
		const servicePill = document.getElementById("service-pill");
		if (servicePill) {
			servicePill.textContent = "暂时无法获取状态";
			servicePill.classList.add("pill-warn");
		}
		setText("last-updated", "同步失败，稍后自动重试");
	}
}

async function handleCopy(btn) {
	const targetId = btn.getAttribute("data-copy-target");
	const input = targetId ? document.getElementById(targetId) : null;
	if (!input) return;

	const originalText = btn.textContent;
	try {
		if (navigator.clipboard && window.isSecureContext) {
			await navigator.clipboard.writeText(input.value);
		} else {
			input.focus();
			input.select();
			document.execCommand("copy");
		}
		btn.textContent = "已复制";
		announce(`已复制联机地址：${input.value}`);
	} catch {
		input.focus();
		input.select();
		btn.textContent = "请手动复制";
		announce("已选中联机地址，请使用快捷键复制");
	}
	setTimeout(() => {
		btn.textContent = originalText;
	}, 1800);
}

for (const btn of document.querySelectorAll("[data-copy-target]")) {
	btn.addEventListener("click", () => handleCopy(btn));
}

if (refreshBtn) {
	refreshBtn.addEventListener("click", async () => {
		refreshBtn.disabled = true;
		await fetchStatus();
		refreshBtn.disabled = false;
		announce("已刷新大厅状态");
	});
}

fetchStatus();
setInterval(fetchStatus, 5000);
