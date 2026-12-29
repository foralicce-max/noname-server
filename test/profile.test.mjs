import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { profilePort, rememberPort } from "../desktop/profile.js";

test("Desktop keeps its saved origin and upgrades the most recent old game database", t => {
	const profile = fs.mkdtempSync(path.join(os.tmpdir(), "noname-profile-"));
	t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
	assert.equal(profilePort(profile), 0);
	for (const [port, time] of [[44100, 20], [44101, 10], [99999, 30]]) {
		const dir = path.join(profile, "IndexedDB", `http_127.0.0.1_${port}.indexeddb.leveldb`);
		fs.mkdirSync(dir, { recursive: true });
		const log = path.join(dir, "000003.log");
		fs.writeFileSync(log, "data");
		fs.utimesSync(log, time, time);
	}
	assert.equal(profilePort(profile), 44100);
	rememberPort(profile, 44200);
	assert.equal(profilePort(profile), 44200);
});
