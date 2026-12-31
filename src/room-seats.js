// The engine always keeps the host at connectPlayers[0] (chat, kick, etc.).
// Move the cards visually, never move their sockets or change the roster.
export class SeatPlan {
	order = [];
	ids = [];
	fixed = false;
	requests = {};
	revision = 0;

	update(ids) {
		if (ids.length === this.ids.length && ids.every((id, i) => id === this.ids[i])) return;
		if (this.order.length !== ids.length) this.order = ids.map((_, i) => i);
		this.ids = ids;
		this.changed();
	}

	changed() {
		this.requests = {};
		this.revision++;
	}

	get active() {
		return this.order.filter(i => this.ids[i] !== false);
	}

	move(from, to) {
		const a = this.order.indexOf(from);
		const b = this.order.indexOf(to);
		if (a < 0 || b < 0 || !this.ids[from] || this.ids[to] === false || (from === to && this.fixed)) return;
		[this.order[a], this.order[b]] = [to, from];
		this.fixed = true;
		this.changed();
	}

	request(id, to, revision) {
		const from = this.ids.indexOf(id);
		if (!id || from < 1 || revision !== this.revision || !Number.isInteger(to) ||
			!this.active.includes(to)) return;
		if (from !== to && this.ids[to] && this.requests[to] !== from) {
			// Occupied seats require consent. A second tap withdraws the request.
			if (this.requests[from] === to) delete this.requests[from];
			else this.requests[from] = to;
			this.revision++;
		} else {
			this.move(from, to);
		}
	}

	reset() {
		this.order = this.ids.map((_, i) => i);
		this.fixed = false;
		this.changed();
	}
}

// Rotate around game.me, which is always arena position zero. Empty positions
// are left untouched so the original engine supplies their AI and player IDs.
export function seatMap(ids, clients, count) {
	if (!ids || ids.length !== count) return;
	const host = ids.indexOf("1");
	if (host < 0) return;
	const first = (count - host) % count;
	const positions = [];
	for (const client of clients) {
		const seat = ids.indexOf(client.id);
		if (!client.id || seat < 0 || seat === host) return;
		const position = (seat + first) % count;
		if (positions.includes(position)) return;
		positions.push(position);
	}
	return { first, positions };
}

function team(config, number) {
	if (config.mode !== "versus") return "";
	if (config.versus_mode === "2v2") return number === 1 || number === 4 ? "A" : "B";
	if (config.versus_mode === "3v3") return number % 2 ? "A" : "B";
	return "";
}

function button(parent, className, click) {
	const node = document.createElement("button");
	node.className = className;
	node.type = "button";
	// Don't pass gestures through to the stock kick/disable-seat handlers.
	for (const type of ["mousedown", "touchstart", "touchend", "click"]) {
		node.addEventListener(type, event => {
			event.stopPropagation();
			if (type === "click") click();
		});
	}
	parent.appendChild(node);
	return node;
}

// Route through the current roster so gameStart can release all waiting DOM
// nodes when it deletes game.connectPlayers. Legacy hosts omit the extra arg.
function bindGuestUpdates(game, lib) {
	const client = lib.message.client;
	const update = client.updateWaiting;
	client.updateWaiting = function(map, state) {
		update(map);
		if (state) game.connectPlayers?.picker?.receive(map, state);
	};
	const start = client.gameStart;
	client.gameStart = function(...args) {
		client.updateWaiting = update;
		client.gameStart = start;
		return start.apply(this, args);
	};
}

export function mountSeats(game, lib, ui, status) {
	const slots = game.connectPlayers;
	const plan = new SeatPlan();
	let selected = null;
	const host = !game.online;
	delete status.roomSeatIds;

	function choose(index) {
		if (!status.waitingForPlayer || slots !== game.connectPlayers) return;
		if (!host) {
			game.send("chooseRoomSeat", index, plan.revision);
			return;
		}
		if (selected !== null) {
			if (selected !== index) plan.move(selected, index);
			selected = null;
		} else if (index && plan.ids[index] && plan.requests[index] !== 0) {
			selected = index;
			render();
			return;
		} else {
			plan.move(0, index);
		}
		game.updateWaiting();
	}

	const hint = button(ui.connectStartBar, "room-seat-hint", () => {
		if (!host || !status.waitingForPlayer) return;
		if (selected !== null) selected = null;
		else if (plan.fixed) plan.reset();
		else plan.move(0, 0);
		game.updateWaiting();
	});
	const buttons = slots.map((slot, i) => button(slot, "room-seat", () => choose(i)));

	function render() {
		hint.parentElement.classList.add("room-seat-bar");
		const me = host ? 0 : plan.ids.indexOf(game.onlineID);
		const active = plan.active;
		hint.disabled = !host;
		hint.textContent = selected !== null ? "点目标座位交换 · 点此取消" :
			plan.requests[me] != null ? "已申请换座 · 等待对方同意" :
			plan.fixed ? (host ? "已固定 · 恢复随机" : "已固定 · 点其他玩家申请换座") :
			(host ? "随机开局 · 点此固定座位" : "随机开局 · 点座位固定");
		plan.order.forEach((index, position) => {
			slots[index].dataset.position = position;
			slots[index].dataset.seatRow = position < Math.round(slots.length / 2) ? "top" : "bottom";
			const node = buttons[index];
			const number = active.indexOf(index) + 1;
			node.hidden = !number;
			if (!number) return;
			const side = team(lib.configOL, number);
			node.dataset.team = side;
			node.classList.toggle("picked", selected === index);
			const action = selected === index ? "取消" : selected !== null ? "换到此处" :
				index === me ? "我" : !plan.ids[index] ? "入座" :
				plan.requests[index] === me ? "同意换座" : plan.requests[me] === index ? "撤回" : "换座";
			node.textContent = number + "号" + (side ? " " + side + "队" : "") + " · " + action;
		});
	}

	if (host) {
		slots.picker = {
			sync() {
				const ids = slots.map(slot => slot.classList.contains("unselectable2") ? false : slot.playerid || null);
				if (selected !== null && plan.ids[selected] !== ids[selected]) selected = null;
				plan.update(ids);
				status.roomSeatIds = plan.fixed ? plan.active.map(i => ids[i]) : null;
				render();
				return { order: plan.order, fixed: plan.fixed, revision: plan.revision, requests: plan.requests };
			},
			request(client, index, revision) {
				if (!client.inited || client.closed || !status.waitingForPlayer) return;
				const before = plan.revision;
				plan.request(client.id, index, revision);
				if (before !== plan.revision) {
					selected = null;
					game.updateWaiting();
				}
			},
		};
		lib.message.server.chooseRoomSeat = function(index, revision) {
			game.connectPlayers?.picker?.request(this, index, revision);
		};
		// The host ID is assigned immediately after connectPlayers() returns.
		queueMicrotask(() => {
			if (game.connectPlayers === slots) slots.picker.sync();
		});
	} else {
		// Older hosts send only the roster. Keep their waiting room unchanged.
		hint.hidden = true;
		buttons.forEach(node => node.hidden = true);
		slots.picker = {
			receive(map, state) {
				if (!Array.isArray(state.order) || state.order.length !== slots.length ||
					!slots.every((_, i) => state.order.includes(i))) return;
				plan.ids = map.map(row => row === "disabled" ? false : row?.[2] ?? null);
				plan.order = state.order;
				plan.fixed = state.fixed;
				plan.requests = state.requests ?? {};
				plan.revision = state.revision;
				hint.hidden = false;
				render();
			},
		};
		bindGuestUpdates(game, lib);
	}
}
