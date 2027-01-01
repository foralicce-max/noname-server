import { readFileSync } from "node:fs";

const seatStyles = readFileSync(new URL("./room-seats.css", import.meta.url), "utf8");

export function patchLoader(rawJs) {
	return rawJs
		.replaceAll("`${path}?v=${version}&t=${Date.now()}`", "`${path}?v=${version}`")
		.replace(
			/return new Promise\(\(resolve, reject\) => \{[\s\S]*?document\.head\.appendChild\(script\);\s*\}\);/,
			`return new Promise((resolve, reject) => {
		const loadAttempt = attempt => {
			const el = document.createElement("script");
			el.src = attempt === 0 ? \`\${path}?v=\${version}\` : \`\${path}?v=\${version}&retry=\${attempt}\`;
			el.onload = () => {
				el.remove();
				resolve(el);
			};
			el.onerror = () => {
				el.remove();
				if (attempt < 2) {
					setTimeout(() => loadAttempt(attempt + 1), 300 * (attempt + 1));
				} else {
					reject(new Error(\`Failed to load script: \${path}\`));
				}
			};
			document.head.appendChild(el);
		};
		loadAttempt(0);
	});`,
		);
}

export function patchGet(rawJs) {
	return rawJs.replace(
		'import { Promises } from "./promises.js";',
		"class Promises { zip() { return new Promise((resolve) => get.zip(resolve)); } }",
	);
}

// The engine's div.listen drops its click listener after a touch. Use one
// native activation path for taps, mouse and keyboard in the room menu.
function patchStartMenu(source) {
	return source.replace('let startButton = ui.create.div(".menubutton.round.highlight", "启", start, function() {',
		`function createStartButton(activate) {
    if (!connectMenu) return ui.create.div(".menubutton.round.highlight", "启", start, activate);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "menubutton round highlight";
    button.textContent = "启";
    button.addEventListener("click", function(event) {
      event.stopPropagation();
      if (cacheMenuContainer.classList.contains("hidden")) return;
      const creating = _status.creatingroom && !_status.waitingForPlayer;
      if (creating && (game.ws?.readyState !== WebSocket.OPEN || !game.onlineKey || game.observe)) {
        alert("无法创建房间，请重新连接联机大厅。");
        return;
      }
      activate.call(button);
      if (!creating || !cacheMenuContainer.classList.contains("hidden")) return;
      // The engine dismisses this layer on createroom or enterroomfailed.
      ui.create.connecting();
      const layer = ui.connecting;
      layer.firstChild.textContent = "正在创建房间…";
      setTimeout(() => {
        if (ui.connecting !== layer) return;
        ui.create.connecting(true);
        alert("大厅未响应建房请求，请重新连接后再试。");
      }, 10000);
    });
    start.appendChild(button);
    return button;
  }
  let startButton = createStartButton(function() {`);
}

// The legacy startBefore hook launches async content without awaiting it.
// With connect enabled the engine awaits it before draining lib.arenaReady.
// This lets lbtn install the native confirm/recast handlers before skill
// removes the duplicate _recasting entry from the Shousha skill bar.
export const clientPatches = new Map([
	["/noname/ui/create/menu/pages/startMenu.js", patchStartMenu],
	["/extension/十周年UI/extension.js", source => source.replace("editable: false,", `editable: false,
		connect: true,
		arenaReady() {
			if (_status.connectMode && lib.config.extension_十周年UI_newDecadeStyle === "off") {
				document.documentElement.classList.add("online-shousha");
			}
		},`)],
	// Use real labels in online rooms. The core bundle doesn't include the
	// button artwork, and checkEnd changes the cancel label after every tap.
	["/extension/十周年UI/ui/lbtn/skins/shousha.js", source => source
		.replace('ui.create.control("<span></span>", "cancel")',
			'ui.create.control(_status.connectMode ? "确定" : "<span></span>", "cancel")')
		.replace("confirm.node.cancel.innerHTML =", 'confirm.node.cancel.innerHTML = _status.connectMode ? "取消" :')
		.replace(/item\.style\.backgroundImage = [^\n]+game_btn_bg2\.png[\s\S]*?item\.style\.setProperty\("margin", "0 -12px", "important"\);/,
			'if (!_status.connectMode) { $& }')
		.replace(/item\.innerHTML = (`<img [^\n]+\/CZ\.png[^\n]+`);/,
			'item.innerHTML = _status.connectMode ? "重铸" : $1;')],
	["/extension/十周年UI/src/core/hooks.js", source => source
		.replace("ui.confirm.lastChild.innerHTML = innerHTML;", `if (_status.connectMode && UIconfig === "off") {
			innerHTML = _status.event.skill || ui.selected.cards.length || ui.selected.targets.length ? "取消" : "结束出牌";
		}
		ui.confirm.lastChild.innerHTML = innerHTML;`)],
	["/extension/十周年UI/src/ui/cardPrompt.js", source => source
		// Remote chooseToUse carries info_map itself. Only the host also has
		// the parent _wuxie event. Preserve _source for counter-counterspells.
		.replace("const parentMap = parentEvent?._info_map;", `const parentMap = event.info_map ?? parentEvent?._info_map;
	if (!(parentMap?._source ?? parentMap)?.card) {
		return [{ text: sanitizePrompt(event.prompt) || "是否使用【无懈可击】？" }];
	}`)
		// The extension's zero-target recast shortcut is single-player only.
		.replace("showCardTip(tip, get.name(selectedCards[0]));", `if (_status.connectMode && event.skill === "_recasting") {
			tip.appendText("确认重铸所选牌，弃置后摸一张牌");
		} else if (_status.connectMode && !event.skill && get.name(selectedCards[0]) === "tiesuo") {
			tip.appendText("选择1至2名角色连环。若要重铸，先点「重铸」再选牌");
		} else {
			showCardTip(tip, get.name(selectedCards[0]));
		}`)],
	// Keep v1.11.7's player creation, ID assignment and broadcast.
	["/noname/ui/create/index.js", source => `import { mountSeats } from "/noname/room-seats.js";\n` +
		source.replace("ui.connectShareButton = shareButton;", "$&\n    mountSeats(game, lib, ui, _status);")],
	["/noname/game/index.js", source => `import { seatMap } from "/noname/room-seats.js";\n` +
		source.replace('game.broadcast("updateWaiting", map);',
			'game.broadcast("updateWaiting", map, game.connectPlayers.picker?.sync());')
			.replace(/(  randomMapOL\(type\) \{[\s\S]*?game\.prepareArena\(\);)([\s\S]*?)const current = list\.randomRemove\(\);/,
				`$1
    const seating = seatMap(_status.roomSeatIds, lib.node.clients, game.players.length);
    delete _status.roomSeatIds;
    _status.roomFirstSeat = seating?.first;$2const current = seating ? game.players[seating.positions[i]] : list.randomRemove();`)],
	["/mode/versus.js", source => {
		const start = source.indexOf("chooseCharacterOL2: () =>");
		if (start < 0) return source;
		return source.slice(0, start) + source.slice(start)
			.replace("const ref = game.players[0];", `const fixed = Number.isInteger(_status.roomFirstSeat);
          const ref = game.players[_status.roomFirstSeat ?? 0];`)
			.replace("const bool2 = Math.random() < 0.5;", "const bool2 = fixed ? !bool : Math.random() < 0.5;")
			.replace("let firstChoose = game.players.randomGet();", "let firstChoose = fixed ? ref : game.players.randomGet();");
	}],
]);

// Version the import map and direct entry scripts together. Older desktop
// builds cached unpatched engine modules for a day.
export function patchClientEntry(html) {
	for (const route of clientPatches.keys()) {
		const url = route + (route.startsWith("/extension/") ? "?v=online1" : "?v=seats1");
		html = html.replace('"imports": {', `"imports": {\n    "${route}": "${url}",`)
			.replace(`src=".${route}"`, `src=".${url}"`);
	}
	return html.replace("</head>", () => `<style>${seatStyles}</style>\n</head>`);
}
