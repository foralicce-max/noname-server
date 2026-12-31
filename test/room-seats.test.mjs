import assert from "node:assert/strict";
import test from "node:test";
import { SeatPlan, seatMap } from "../src/room-seats.js";

test("empty seats, closed slots and stale competing requests", () => {
	const plan = new SeatPlan();
	plan.update(["1", "a", "b", null, false]);
	const revision = plan.revision;
	for (const bad of [-1, "3", 4, 5, 1.5]) plan.request("a", bad, revision);
	plan.request("spectator", 3, revision);
	assert.equal(plan.fixed, false);
	plan.request("a", 3, revision);
	plan.request("b", 3, revision);
	assert.equal(plan.fixed, true);
	assert.deepEqual(plan.active, [0, 3, 2, 1]);
	assert.deepEqual(plan.requests, {});
	// A late join fills the vacancy, not the seat already chosen by a.
	plan.update(["1", "a", "b", "c", false]);
	assert.deepEqual(plan.active.map(i => plan.ids[i]), ["1", "c", "b", "a"]);
	plan.reset();
	assert.equal(plan.fixed, false);
	assert.deepEqual(plan.active, [0, 1, 2, 3]);
});

test("full rooms require consent for guest swaps and forget requests on departure", () => {
	const plan = new SeatPlan();
	plan.update(["1", "a", "b", "c"]);
	plan.request("a", 3, plan.revision);
	assert.equal(plan.requests[1], 3);
	assert.equal(plan.fixed, false);
	plan.request("a", 3, plan.revision);
	assert.deepEqual(plan.requests, {});
	plan.request("a", 3, plan.revision);
	plan.request("c", 1, plan.revision);
	assert.deepEqual(plan.order, [0, 3, 2, 1]);
	plan.request("a", 0, plan.revision);
	assert.equal(plan.requests[1], 0);
	plan.update(["1", null, "b", "c"]);
	assert.deepEqual(plan.requests, {});
	assert.deepEqual(plan.order, [0, 3, 2, 1]);
	plan.move(0, 2);
	assert.deepEqual(plan.order, [2, 3, 0, 1]);
});

test("2v2 keeps all 24 seat orders when rotating the board around the host", () => {
	const clients = ["a", "b", "c"].map(id => ({ id }));
	const ids = ["1", "a", "b", "c"];
	for (const host of ids.keys()) {
		for (const a of ids.keys()) {
			for (const b of ids.keys()) {
				if (new Set([host, a, b]).size !== 3) continue;
				const order = Array(4).fill("c");
				order[host] = "1";
				order[a] = "a";
				order[b] = "b";
				const { first, positions } = seatMap(order, clients, 4);
				const arena = ["1"];
				positions.forEach((pos, i) => arena[pos] = clients[i].id);
				assert.deepEqual(arena.slice(first).concat(arena.slice(0, first)), order);
			}
		}
	}
});

test("AI gaps stay open and unselected or inconsistent rooms use the original shuffle", () => {
	assert.deepEqual(seatMap(["1", null, null, "a"], [{ id: "a" }], 4), { first: 0, positions: [3] });
	assert.deepEqual(seatMap([null, "a", "1", null], [{ id: "a" }], 4), { first: 2, positions: [3] });
	assert.equal(seatMap(null, [{ id: "a" }], 4), undefined);
	assert.equal(seatMap(["1", "a"], [{ id: "b" }], 2), undefined);
	assert.equal(seatMap(["1", "a"], [{ id: "a" }], 3), undefined);
});
