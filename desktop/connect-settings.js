// The v1.11.7 contenteditable fields only handle clicks on their text. In
// particular, blurring even an unchanged avatar can close the entire menu.
export function connectSetting(node, config, lib, game, get) {
	const key = config._name;
	const avatar = key === "connect_avatar";
	const nickname = key === "connect_nickname";
	const current = () => avatar ? lib.config.connect_avatar || "caocao"
		: nickname ? get.connectNickname() : lib.config.mode_config.connect?.hall_ip || lib.hallURL;
	const label = document.createElement("span");
	function refresh() {
		const value = current();
		label.textContent = avatar ? lib.translate[value] || value : value;
	}
	refresh();
	node.classList.add("desktop-setting");
	node.tabIndex = 0;
	node.setAttribute("role", "button");
	node.setAttribute("aria-haspopup", "dialog");
	node.append(label);
	node.addEventListener("keydown", event => {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			node.click();
		}
	});
	node.addEventListener("click", event => {
		event.stopPropagation();
		const dialog = document.createElement("dialog");
		dialog.className = "desktop-editor";
		dialog.setAttribute("aria-label", config.name);
		dialog.innerHTML = '<strong></strong><input type="text" autocomplete="off"><footer><button>取消</button></footer>';
		dialog.querySelector("strong").textContent = config.name;
		const input = dialog.querySelector("input");
		input.setAttribute("aria-label", config.name);
		const footer = dialog.querySelector("footer");
		footer.firstChild.onclick = () => dialog.close();
		dialog.addEventListener("close", () => dialog.remove());
		dialog.addEventListener("click", e => e.stopPropagation());
		dialog.addEventListener("keydown", e => e.stopPropagation());
		function save(value) {
			if (nickname || avatar) game.saveConfig(key, value);
			game.saveConfig(key, value, "connect");
			refresh();
			dialog.close();
		}
		if (avatar) {
			input.placeholder = "搜索武将名或 ID，点击头像保存";
			const list = document.createElement("section");
			dialog.insertBefore(list, footer);
			const ids = Object.keys(lib.character).filter(id => lib.translate[id]);
			function search() {
				const query = input.value.trim().toLowerCase();
				const matches = ids.filter(id => [id, lib.translate[id], lib.translate[id + "_ab"]]
					.some(text => text?.toLowerCase().includes(query)));
				list.replaceChildren();
				list.scrollTop = 0;
				if (!matches.length) list.textContent = "未找到武将";
				let offset = 0;
				function more() {
					for (const id of matches.slice(offset, offset + 30)) {
						const button = document.createElement("button");
						button.title = id;
						button.setAttribute("aria-pressed", String(id === current()));
						const image = document.createElement("div");
						image.setBackground(id, "character");
						button.append(image, lib.translate[id]);
						button.onclick = () => save(id);
						list.append(button);
					}
					offset += 30;
					if (offset < matches.length) {
						const next = document.createElement("button");
						next.textContent = "加载更多";
						next.onclick = () => { next.remove(); more(); };
						list.append(next);
					}
				}
				more();
			}
			input.oninput = search;
			search();
		} else {
			input.value = current();
			if (nickname) input.maxLength = 12;
			const confirm = document.createElement("button");
			confirm.textContent = "保存";
			confirm.onclick = () => {
				const text = input.value.trim();
				if (nickname && (get.is.banWords(text) || /[<>]/.test(text))) {
					input.setCustomValidity("请更换昵称");
					input.reportValidity();
					return;
				}
				save(text || (nickname ? "无名玩家" : lib.hallURL));
			};
			input.oninput = () => input.setCustomValidity("");
			input.onkeydown = e => {
				if (e.key === "Enter" && !e.isComposing) {
					e.preventDefault();
					confirm.click();
				}
			};
			footer.append(confirm);
		}
		document.body.append(dialog);
		dialog.showModal();
		input.focus();
		input.select();
	});
}
