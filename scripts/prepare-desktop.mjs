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
