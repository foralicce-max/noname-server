import { appendFile, copyFile, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { patchLoader, patchGet, patchClientEntry, clientPatches } from "../src/client-patches.js";

// Patch only the APK staging copy. Keep WebView's own CDN disk cache.
const root = path.resolve(process.argv[2]);
const ui = path.join(root, "extension/十周年UI/src");
const css = await readFile(new URL("../src/web-layout.css", import.meta.url), "utf8");
await appendFile(path.join(ui, "styles/layout.css"), "\n" + css);
await copyFile(new URL("../src/room-seats.js", import.meta.url), path.join(root, "noname/room-seats.js"));
for (const [file, patch] of [
	[path.join(root, "index.html"), patchClientEntry],
	...Array.from(clientPatches, ([route, patch]) => [path.join(root, route), patch]),
	[path.join(ui, "core/loader.js"), patchLoader],
	[path.join(root, "noname/get/index.js"), patchGet],
]) {
	await writeFile(file, patch(await readFile(file, "utf8")));
}
await writeFile(path.join(root, "preload.js"), 'export { default } from "/noname/init/browser.js";\n', { flag: "wx" });
