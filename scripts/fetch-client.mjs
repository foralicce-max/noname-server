#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

function parseArgs(argv) {
	let mode = process.env.CLIENT_MODE || "core";
	let version = process.env.NONAME_VERSION || "v1.11.7";
	let outDir = process.env.NONAME_CLIENT_DIR || path.join(projectRoot, "public", "noname");

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--mode" && argv[i + 1]) {
			mode = argv[++i];
		} else if (arg.startsWith("--mode=")) {
			mode = arg.slice("--mode=".length);
		} else if (arg === "--version" && argv[i + 1]) {
			version = argv[++i];
		} else if (arg.startsWith("--version=")) {
			version = arg.slice("--version=".length);
		} else if (arg === "--out" && argv[i + 1]) {
			outDir = argv[++i];
		} else if (arg.startsWith("--out=")) {
			outDir = arg.slice("--out=".length);
		}
	}

	if (mode !== "core" && mode !== "full") {
		throw new Error(`Unsupported mode "${mode}". Use "core" or "full".`);
	}
	if (!/^v?\d+\.\d+\.\d+(-[a-zA-Z0-9.-]+)?$/.test(version)) {
		throw new Error(`Invalid version "${version}". Expected e.g. v1.11.7`);
	}
	if (!version.startsWith("v")) {
		version = `v${version}`;
	}

	return { mode, version, outDir: path.resolve(outDir) };
}

function hasCommand(cmd) {
	try {
		execFileSync(cmd, ["--version"], { stdio: "ignore" });
		return true;
	} catch {
		try {
			execFileSync("which", [cmd], { stdio: "ignore" });
			return true;
		} catch {
			return false;
		}
	}
}

function extractZip(zipPath, targetDir) {
	if (hasCommand("unzip")) {
		execFileSync("unzip", ["-oq", zipPath, "-d", targetDir], { stdio: "inherit" });
		return;
	}

	const pythonCmd = hasCommand("python3") ? "python3" : hasCommand("python") ? "python" : null;
	if (!pythonCmd) {
		throw new Error("Neither `unzip` nor `python3` is installed to extract the archive.");
	}

	const script = `
import os, sys, zipfile
zip_path, dest = sys.argv[1], os.path.abspath(sys.argv[2])
with zipfile.ZipFile(zip_path) as zf:
    for info in zf.infolist():
        target = os.path.abspath(os.path.join(dest, info.filename))
        if target != dest and not target.startswith(dest + os.sep):
            raise RuntimeError(f"Unsafe zip entry: {info.filename}")
    zf.extractall(dest)
`;
	execFileSync(pythonCmd, ["-c", script, zipPath, targetDir], { stdio: "inherit" });
}

async function downloadFile(url, destPath) {
	const res = await fetch(url, {
		redirect: "follow",
		headers: { "User-Agent": "noname-server-fetcher/1.0" },
	});
	if (!res.ok || !res.body) {
		throw new Error(`Download failed: HTTP ${res.status} (${url})`);
	}

	const total = Number(res.headers.get("content-length") || 0);
	let downloaded = 0;
	let lastLogPct = -10;

	const nodeReadable = Readable.fromWeb(res.body);
	nodeReadable.on("data", chunk => {
		downloaded += chunk.length;
		if (total > 0) {
			const pct = Math.floor((downloaded / total) * 100);
			if (pct >= lastLogPct + 20 || pct === 100) {
				lastLogPct = pct;
				console.log(`下载进度: ${pct}% (${(downloaded / 1024 / 1024).toFixed(1)} / ${(total / 1024 / 1024).toFixed(1)} MiB)`);
			}
		}
	});

	await pipeline(nodeReadable, fs.createWriteStream(destPath));
}

async function main() {
	const { mode, version, outDir } = parseArgs(process.argv.slice(2));
	const assetName = `noname.${mode}.zip`;
	const url = `https://github.com/libnoname/noname/releases/download/${version}/${assetName}`;

	const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "noname-fetch-"));
	const zipPath = path.join(tmpDir, assetName);
	const parentDir = path.dirname(outDir);
	const stageDir = path.join(parentDir, `.noname-stage-${Date.now()}`);

	try {
		console.log(`正在下载官方无名杀客户端 (${version}, mode=${mode})...`);
		console.log(`地址: ${url}`);
		await downloadFile(url, zipPath);

		await fsp.mkdir(parentDir, { recursive: true });
		await fsp.mkdir(stageDir, { recursive: true });

		console.log("正在解压资源文件...");
		extractZip(zipPath, stageDir);

		const indexCheck = path.join(stageDir, "index.html");
		if (!fs.existsSync(indexCheck)) {
			throw new Error("Extracted archive does not contain index.html at root.");
		}

		if (mode === "core") {
			const defaultBgs = [
				"ol_bg.jpg",
				"shengshi_bg.jpg",
				"taoyuan_bg.jpg",
				"xinsha_bg.jpg",
				"zhanhuo_bg.jpg",
				"zhulin_bg.jpg",
			];
			const bgDir = path.join(stageDir, "image", "background");
			await fsp.mkdir(bgDir, { recursive: true });
			console.log(`正在缓存 ${defaultBgs.length} 张默认背景图到本地...`);
			for (const bg of defaultBgs) {
				const bgUrl = `https://cdn.jsdelivr.net/gh/libnoname/noname@${version}/apps/core/image/background/${bg}`;
				try {
					await downloadFile(bgUrl, path.join(bgDir, bg));
				} catch (err) {
					console.warn(`[fetch-client] 背景图跳过 (${bg}):`, err.message || err);
				}
			}
		}

		const meta = {
			version,
			mode,
			assetName,
			installedAt: new Date().toISOString(),
		};
		await fsp.writeFile(path.join(stageDir, ".noname-bundle.json"), `${JSON.stringify(meta, null, 2)}\n`, "utf-8");

		await fsp.rm(outDir, { recursive: true, force: true });
		await fsp.rename(stageDir, outDir);

		console.log(`安装完成: ${outDir}`);
		console.log(`版本: ${version}，模式: ${mode}`);
	} finally {
		await fsp.rm(tmpDir, { recursive: true, force: true });
		await fsp.rm(stageDir, { recursive: true, force: true });
	}
}

main().catch(err => {
	console.error("[fetch-client] 失败:", err.message || err);
	process.exit(1);
});
