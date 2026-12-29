// Desktop releases retain the offline extension without changing web defaults.
import { cp, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(process.argv[2]);
const file = path.join(root, "game/config.json");
const config = JSON.parse(await readFile(file, "utf8"));
config.extensions = [...new Set([...(config.extensions || []), "十周年UI", "千幻聆音"])];
config.extension_千幻聆音_enable = true;
config.qhly_skinButton ??= true;
config.extension_千幻聆音_qhly_skinButton ??= config.qhly_skinButton;
await cp(path.join(root, "extension/千幻聆音/assets"),
	path.join(root, "extension/十周年UI/assets/animation/qhly"), { recursive: true });
await writeFile(file, JSON.stringify(config));

// Only the staged Windows menu needs the desktop editor.
const menu = path.join(root, "noname/ui/create/menu/index.js");
const original = await readFile(menu, "utf8");
if (original.includes('import { connectSetting }')) process.exit(0);
const marker = "  } else if (config.input) {";
const extension = `  } else if (config.mode === "connect" && config.input &&
      ["connect_nickname", "connect_avatar", "hall_ip"].includes(config._name)) {
    connectSetting(node, config, lib, game, get);
`;
if (!original.includes(marker)) throw new Error("未找到联机设置输入项");
const { version } = JSON.parse(await readFile(new URL("../desktop/package.json", import.meta.url), "utf8"));
await cp(new URL("../desktop/connect-settings.js", import.meta.url), path.join(path.dirname(menu), "connect-settings.js"));
await writeFile(menu, `import { connectSetting } from "./connect-settings.js?v=${version}";\n` + original.replace(marker, extension + marker));

// The previous portable build cached scripts for 24 hours. Version both the
// entry and its imports together so the menu is still a single module.
const index = path.join(root, "index.html");
const html = await readFile(index, "utf8");
const route = "/noname/ui/create/menu/index.js";
const css = await readFile(new URL("../desktop/connect-settings.css", import.meta.url), "utf8");
await writeFile(index, html
	.replace('"imports": {', `"imports": {\n    "${route}": "${route}?v=${version}",`)
	.replace(`src=".${route}"`, `src=".${route}?v=${version}"`)
	.replace("</head>", `<style>${css}</style>\n</head>`));
