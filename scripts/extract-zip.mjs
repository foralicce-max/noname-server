import { execFileSync } from "node:child_process";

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

export function extractZip(zipPath, targetDir) {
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
