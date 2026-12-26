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

const DEFAULT_REF = "31182847b16f820ab1cb738feeb0957459e5c99e";
const LOCAL_KEEP_EXTS = new Set([".js", ".mjs", ".cjs", ".css", ".json", ".html", ".svg", ".txt", ".md"]);
const MANIFEST_SKIP_TOP_DIRS = new Set(["tests", "docs", "tools", ".github"]);
const FULL_COPY_SKIP_TOP_DIRS = new Set(["tests", "tools", ".github"]);

function parseArgs(argv) {
	let mode = process.env.CLIENT_MODE || "core";
	let ref = process.env.DECADE_UI_REF || DEFAULT_REF;
	const defaultClientDir = process.env.NONAME_CLIENT_DIR || path.join(projectRoot, "public", "noname");
	let outDir = path.join(defaultClientDir, "extension", "十周年UI");

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i];
		if (arg === "--mode" && argv[i + 1]) {
			mode = argv[++i];
		} else if (arg.startsWith("--mode=")) {
			mode = arg.slice("--mode=".length);
		} else if (arg === "--ref" && argv[i + 1]) {
			ref = argv[++i];
		} else if (arg.startsWith("--ref=")) {
			ref = arg.slice("--ref=".length);
		} else if (arg === "--out" && argv[i + 1]) {
			outDir = argv[++i];
		} else if (arg.startsWith("--out=")) {
			outDir = arg.slice("--out=".length);
		}
	}

	if (mode !== "core" && mode !== "full") {
		throw new Error(`Unsupported mode "${mode}". Use "core" or "full".`);
	}
	if (!/^[a-zA-Z0-9._-]+$/.test(ref)) {
		throw new Error(`Invalid ref "${ref}".`);
	}

	return { mode, ref, outDir: path.resolve(outDir) };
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
	let lastLogMb = -20;

	const nodeReadable = Readable.fromWeb(res.body);
	nodeReadable.on("data", chunk => {
		downloaded += chunk.length;
		const mb = downloaded / 1024 / 1024;
		if (total > 0) {
			const totalMb = total / 1024 / 1024;
			if (mb >= lastLogMb + 20 || downloaded === total) {
				lastLogMb = mb;
				console.log(`下载进度: ${mb.toFixed(1)} / ${totalMb.toFixed(1)} MiB`);
			}
		} else if (mb >= lastLogMb + 25) {
			lastLogMb = mb;
			console.log(`已下载: ${mb.toFixed(1)} MiB`);
		}
	});

	await pipeline(nodeReadable, fs.createWriteStream(destPath));
}

async function findExtractedRoot(extractDir) {
	if (fs.existsSync(path.join(extractDir, "extension.js"))) {
		return extractDir;
	}
	const entries = await fsp.readdir(extractDir, { withFileTypes: true });
	const dirs = entries.filter(e => e.isDirectory());
	if (dirs.length === 1) {
		const candidate = path.join(extractDir, dirs[0].name);
		if (fs.existsSync(path.join(candidate, "extension.js"))) {
			return candidate;
		}
	}
	throw new Error("Extracted decadeUI archive does not contain extension.js / info.json.");
}

function shouldKeepLocalCore(relPosix) {
	const top = relPosix.split("/", 1)[0];
	if (MANIFEST_SKIP_TOP_DIRS.has(top)) return false;
	if (relPosix === "LICENSE") return true;
	if (relPosix.startsWith("assets/animation/")) return true;
	const ext = path.extname(relPosix).toLowerCase();
	return LOCAL_KEEP_EXTS.has(ext);
}

function shouldKeepLocalFull(relPosix) {
	const top = relPosix.split("/", 1)[0];
	return !FULL_COPY_SKIP_TOP_DIRS.has(top);
}

async function buildManifestAndCopy(srcRoot, stageDir, mode) {
	const dirs = {};
	const files = [];
	let copiedCount = 0;

	async function walk(absDir, relPosix) {
		const entries = await fsp.readdir(absDir, { withFileTypes: true });
		const folderNames = [];
		const fileNames = [];

		for (const entry of entries) {
			const name = entry.name;
			if (name.startsWith(".") || name.startsWith("_")) continue;
			const childAbs = path.join(absDir, name);
			const childRel = relPosix ? `${relPosix}/${name}` : name;
			const top = childRel.split("/", 1)[0];

			if (entry.isDirectory()) {
				if (relPosix === "" && FULL_COPY_SKIP_TOP_DIRS.has(top)) continue;
				if (!MANIFEST_SKIP_TOP_DIRS.has(top)) {
					folderNames.push(name);
				}
				await walk(childAbs, childRel);
			} else if (entry.isFile()) {
				if (!MANIFEST_SKIP_TOP_DIRS.has(top)) {
					fileNames.push(name);
					files.push(childRel);
				}

				const copyIt =
					mode === "full" ? shouldKeepLocalFull(childRel) : shouldKeepLocalCore(childRel);
				if (copyIt) {
					const destAbs = path.join(stageDir, ...childRel.split("/"));
					await fsp.mkdir(path.dirname(destAbs), { recursive: true });
					await fsp.copyFile(childAbs, destAbs);
					copiedCount += 1;
				}
			}
		}

		const currentTop = relPosix ? relPosix.split("/", 1)[0] : "";
		if (relPosix === "" || !MANIFEST_SKIP_TOP_DIRS.has(currentTop)) {
			folderNames.sort((a, b) => a.localeCompare(b));
			fileNames.sort((a, b) => a.localeCompare(b));
			dirs[relPosix] = { folders: folderNames, files: fileNames };
		}
	}

	await walk(srcRoot, "");
	files.sort((a, b) => a.localeCompare(b));
	return { dirs, files, copiedCount };
}

async function main() {
	const { mode, ref, outDir } = parseArgs(process.argv.slice(2));
	const url = `https://codeload.github.com/zziyoo/decadeUI/zip/${ref}`;

	const tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), "decadeui-fetch-"));
	const zipPath = path.join(tmpDir, "decadeUI.zip");
	const extractDir = path.join(tmpDir, "extracted");
	const parentDir = path.dirname(outDir);
	const stageDir = path.join(parentDir, `.decadeui-stage-${Date.now()}`);

	try {
		console.log(`正在下载手杀/十周年 UI 扩展 (zziyoo/decadeUI, ref=${ref.slice(0, 12)}, mode=${mode})...`);
		console.log(`地址: ${url}`);
		await downloadFile(url, zipPath);

		await fsp.mkdir(extractDir, { recursive: true });
		console.log("正在解压扩展包...");
		extractZip(zipPath, extractDir);

		const srcRoot = await findExtractedRoot(extractDir);
		const infoPath = path.join(srcRoot, "info.json");
		if (!fs.existsSync(infoPath)) {
			throw new Error("Extracted decadeUI archive does not contain info.json.");
		}
		const info = JSON.parse(await fsp.readFile(infoPath, "utf-8"));
		const version = typeof info.version === "string" && info.version ? info.version : "1.6.0";

		await fsp.mkdir(parentDir, { recursive: true });
		await fsp.mkdir(stageDir, { recursive: true });

		console.log("正在筛选文件并生成资源清单...");
		const { dirs, files, copiedCount } = await buildManifestAndCopy(srcRoot, stageDir, mode);

		const manifest = {
			ref,
			mode,
			version,
			installedAt: new Date().toISOString(),
			dirs,
			files,
		};
		await fsp.writeFile(
			path.join(stageDir, ".decadeui-manifest.json"),
			JSON.stringify(manifest),
			"utf-8",
		);

		await fsp.rm(outDir, { recursive: true, force: true });
		await fsp.rename(stageDir, outDir);

		console.log(`安装完成: ${outDir}`);
		console.log(`版本: ${version}，模式: ${mode}，本地保留文件: ${copiedCount} / 清单总计: ${files.length}`);
	} finally {
		await fsp.rm(tmpDir, { recursive: true, force: true });
		await fsp.rm(stageDir, { recursive: true, force: true });
	}
}

main().catch(err => {
	console.error("[fetch-decadeui] 失败:", err.message || err);
	process.exit(1);
});
