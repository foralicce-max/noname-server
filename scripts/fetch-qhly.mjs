#!/usr/bin/env node
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import * as fs from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { extractZip } from "./extract-zip.mjs";

const ref = "e38e0e63fd6fa301dccdd073f307c7771c3a5a3c";
const sha256 = "d384e916693af7661a9c4c1790429ee2e5885efc7695b8ffd901666b956fb2c5";
const client = path.resolve(process.env.NONAME_CLIENT_DIR || fileURLToPath(new URL("../public/noname/", import.meta.url)));
const parent = path.join(client, "extension");
const target = path.join(parent, "千幻聆音");
const marker = ".web-version";
const version = ref + "-web1";

async function adapt(root) {
	const contentPath = path.join(root, "extension/content.js");
	let content = await fs.readFile(contentPath, "utf8");
	const start = content.indexOf("    game.qhly_checkFileExist =");
	const end = content.indexOf("    game.qhly_setOriginSkin =", start);
	const override = "lib.element.content.useSkill = new Function(qhly_changeUseSkill(lib.element.content.useSkill.toString()));";
	if (start < 0 || end < 0 || !content.includes(override)) throw new Error("千幻聆音接口不匹配");
	// The original file probe requires Cordova. Use the server's read-only file and directory check.
	content = content.slice(0, start) + `    game.qhly_checkFileExist = function (path, callback) {
      fetch('/checkFile?fileName=' + encodeURIComponent(path)).then(res => res.json())
        .then(({data}) => callback(data === 'file' || data === 'directory'), () => callback(false));
    };
` + content.slice(end);
	// v1.11.7 useSkill is async. The legacy string rewrite would compile await inside a sync function.
	await fs.writeFile(contentPath, content.replace(override, "// Web: keep the engine's native async useSkill."));
	const entry = path.join(root, "extension.js");
	const source = await fs.readFile(entry, "utf8");
	await fs.writeFile(entry, source.replaceAll("../../../千幻聆音/assets/", "qhly/"));
	for (const file of ["skinShare.js", "skinEdit.js"]) {
		await fs.writeFile(path.join(root, file), "// Optional local overrides.\n", { flag: "wx" });
	}
	await fs.writeFile(path.join(root, marker), version);
}

async function install() {
	await fs.access(path.join(client, "index.html"));
	await fs.mkdir(parent, { recursive: true });
	if ((await fs.readdir(parent)).includes("千幻聆音")) {
		const installed = await fs.readFile(path.join(target, marker), "utf8").catch(() => "");
		if (installed !== version) throw new Error("已有其他版本的千幻聆音，请先备份并移出该目录，避免覆盖自定义资源。");
		for (const file of ["info.json", "extension.js", "extension/content.js"]) await fs.access(path.join(target, file));
		console.log("千幻聆音已安装，保留现有资源。");
		return;
	}

	const temp = await fs.mkdtemp(path.join(parent, ".qhly-"));
	try {
		const zip = process.env.QHLY_ZIP || path.join(temp, "qhly.zip");
		if (!process.env.QHLY_ZIP) {
			const response = await fetch("https://codeload.github.com/dragonJadeRan/qianhuan_mine/zip/" + ref);
			if (!response.ok) throw new Error("下载失败 HTTP " + response.status);
			await pipeline(response.body, createWriteStream(zip));
		}
		const hash = createHash("sha256");
		for await (const chunk of createReadStream(zip)) hash.update(chunk);
		if (hash.digest("hex") !== sha256) throw new Error("千幻聆音 ZIP 校验失败");
		extractZip(zip, temp);
		const root = path.join(temp, "qianhuan_mine-" + ref);
		const info = JSON.parse(await fs.readFile(path.join(root, "info.json"), "utf8"));
		if (info.name !== "千幻聆音") throw new Error("扩展名称不匹配");
		await adapt(root);
		await fs.rename(root, target);
		console.log("已安装千幻聆音", info.version, target);
	} finally {
		await fs.rm(temp, { recursive: true, force: true });
	}
}

install().catch(error => {
	console.error("[fetch-qhly]", error);
	process.exitCode = 1;
});
