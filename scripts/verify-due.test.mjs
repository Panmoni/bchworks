import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { freshness } from "../src/utils/freshness.mjs";
import {
	dueEntries,
	formatDue,
	GROUPS,
	main,
	readEntries,
} from "./verify-due.mjs";

const SCRIPT = fileURLToPath(new URL("verify-due.mjs", import.meta.url));
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const NOW = Date.parse("2027-01-01T12:00:00Z");
const daysAgo = (n) =>
	new Date(NOW - n * 86_400_000).toISOString().slice(0, 10);
const entry = (id, verified) => ({ group: "glossary", id, verified });

test("lists from 14 days before the badge turns yellow, and no sooner", () => {
	const due = dueEntries(
		[76, 77, 90, 91, 365, 366].map((n) => entry(`d${n}`, daysAgo(n))),
		NOW,
	);
	assert.deepEqual(
		due.map((e) => [e.id, e.level, e.daysLeft]),
		[
			["d366", "stale", -275],
			["d365", "aging", -274],
			["d91", "aging", 0],
			["d90", "fresh", 1],
			["d77", "fresh", 14],
		],
	);
	// The badge itself agrees on the turning day.
	assert.equal(freshness(daysAgo(90), 90, 365, NOW).level, "fresh");
	assert.equal(freshness(daysAgo(91), 90, 365, NOW).level, "aging");
});

test("oldest first; same-day entries keep their file order", () => {
	const due = dueEntries(
		[
			entry("b", daysAgo(95)),
			entry("a", daysAgo(95)),
			entry("old", daysAgo(120)),
		],
		NOW,
	);
	assert.deepEqual(
		due.map((e) => e.id),
		["old", "b", "a"],
	);
});

test("skips an entry with no date and rejects a bad one by name", () => {
	assert.deepEqual(dueEntries([entry("never", undefined)], NOW), []);
	assert.throws(() => dueEntries([entry("oops", "soon")], NOW), /oops.*soon/);
});

test("formatDue shows date, badge, group and id, then the totals", () => {
	const due = dueEntries(
		[
			entry("x", daysAgo(366)),
			entry("y", daysAgo(91)),
			entry("z", daysAgo(80)),
		],
		NOW,
	);
	assert.equal(
		formatDue(due),
		[
			"2025-12-31  pink    glossary   x",
			"2026-10-02  yellow  glossary   y",
			"2026-10-13  in 11d  glossary   z",
			"3 to recheck: 2 past 90 days, 1 due within 14 days.",
		].join("\n"),
	);
});

// A small repo: one glossary term, one guide and its translation, one dated page.
const fixture = (t) => {
	const root = mkdtempSync(path.join(tmpdir(), "verify-due-"));
	t.after(() => rmSync(root, { recursive: true }));
	const write = (rel, text) => {
		mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
		writeFileSync(path.join(root, rel), text);
	};
	write("src/data/glossary.json", '[{"id":"utxo","verified":"2026-09-26"}]');
	const md = '---\ntitle: "Kenya"\nverified: 2026-09-26\n---\n\nText\n';
	write("src/content/guides/kenya.md", md);
	write("src/content/guides/es/kenya.md", md);
	write(
		"src/components/pages/A.astro",
		'---\nconst verified = new Date("2026-09-26");\n---\n',
	);
	write("src/components/pages/B.astro", "---\n---\n");
	return root;
};

test("readEntries reads English entries of the asked group only", (t) => {
	const root = fixture(t);
	const ids = (group) => readEntries(root, [group]).map((e) => e.id);
	assert.deepEqual(ids("glossary"), ["utxo"]);
	assert.deepEqual(ids("guides"), ["src/content/guides/kenya.md"]);
	assert.deepEqual(ids("pages"), ["src/components/pages/A.astro"]);
	assert.equal(
		dueEntries(readEntries(root, ["guides"]), NOW)[0].date,
		"2026-09-26",
	);
});

test("every group has dated entries in the repo", () => {
	assert.deepEqual(GROUPS, [
		"opcodes",
		"glossary",
		"projects",
		"guides",
		"compare",
		"reference",
		"upgrades",
		"chips",
		"reports",
		"pages",
	]);
	const entries = readEntries(ROOT);
	for (const group of GROUPS) {
		const own = entries.filter((e) => e.group === group);
		assert.ok(
			own.some((e) => e.verified),
			group,
		);
		// Only the directory's date is optional.
		if (group !== "projects")
			assert.deepEqual(
				own.filter((e) => !e.verified),
				[],
			);
	}
});

test("--group limits the list to that group", (t) => {
	const root = fixture(t);
	const log = t.mock.method(console, "log", () => {});
	main(["--group", "guides"], { root, now: NOW });
	assert.equal(
		log.mock.calls[0].arguments[0],
		[
			"2026-09-26  yellow  guides     src/content/guides/kenya.md",
			"1 to recheck: 1 past 90 days, 0 due within 14 days.",
		].join("\n"),
	);
});

test("the command runs on the repo and refuses an unknown group", () => {
	const run = (...args) =>
		spawnSync(process.execPath, [SCRIPT, ...args], { encoding: "utf8" });
	const ok = run();
	assert.equal(ok.status, 0);
	assert.match(ok.stdout, /^\d+ to recheck: /m);
	const bad = run("--group", "nope");
	assert.equal(bad.status, 2);
	assert.match(bad.stderr, /unknown group "nope"[\s\S]*opcodes/);
});
