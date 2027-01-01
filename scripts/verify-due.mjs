// Lists the hand-checked entries that need a recheck: the Freshness badge has
// left green, or will within DUE_SOON_DAYS. Oldest first. Read-only.
// Usage: pnpm verify:due [--group <group>]
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { load } from "js-yaml";
import { FRESH_DAYS, freshness } from "../src/utils/freshness.mjs";

export const DUE_SOON_DAYS = 14;

const REPO = fileURLToPath(new URL("..", import.meta.url));

// A group is a collection in src/content.config.ts with a `verified` date.
const DATA_GROUPS = ["opcodes", "glossary", "projects"];
const CONTENT_GROUPS = [
	"guides",
	"compare",
	"reference",
	"upgrades",
	"chips",
	"reports",
];
// Page components that carry their own date: `const verified = new Date("…")`.
const PAGES_DIR = "src/components/pages";
const PAGE_DATE = /^const verified = new Date\("([^"]+)"\)/m;

export const GROUPS = [...DATA_GROUPS, ...CONTENT_GROUPS, "pages"];

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---/;

/**
 * Every original entry of the groups, dated or not. Translations sit in
 * locale subfolders and copy their original's date, so they are not read.
 * @param {string} root the repo root
 * @param {string[]} [groups]
 * @returns {{ group: string, id: string, verified: unknown }[]}
 */
export function readEntries(root, groups = GROUPS) {
	const read = (rel) => readFileSync(path.join(root, rel), "utf8");
	const files = (dir, ext) =>
		readdirSync(path.join(root, dir))
			.filter((f) => f.endsWith(ext))
			.map((f) => `${dir}/${f}`);

	return groups.flatMap((group) => {
		if (DATA_GROUPS.includes(group)) {
			return JSON.parse(read(`src/data/${group}.json`)).map((e) => ({
				group,
				id: e.id,
				verified: e.verified,
			}));
		}
		if (group === "pages") {
			return files(PAGES_DIR, ".astro").flatMap((id) => {
				const verified = read(id).match(PAGE_DATE)?.[1];
				return verified ? [{ group, id, verified }] : [];
			});
		}
		return files(`src/content/${group}`, ".md").map((id) => ({
			group,
			id,
			verified: load(read(id).match(FRONTMATTER)?.[1] ?? "")?.verified,
		}));
	});
}

/**
 * The entries to recheck, oldest first. An entry with no date was never
 * hand-checked (the directory's optional dates), so it is not listed.
 * @param {{ group: string, id: string, verified: unknown }[]} entries
 * @param {number} [now] epoch ms; pass a fixed value in tests.
 */
export function dueEntries(entries, now = Date.now()) {
	return entries
		.flatMap((e) => {
			if (!e.verified) return [];
			const time = new Date(e.verified).getTime();
			if (Number.isNaN(time))
				throw new Error(`${e.id}: bad verified date "${e.verified}"`);
			const date = new Date(time).toISOString().slice(0, 10);
			const { level, days } = freshness(time, undefined, undefined, now);
			// The badge is green through day FRESH_DAYS and yellow the day after.
			const daysLeft = FRESH_DAYS + 1 - days;
			if (daysLeft > DUE_SOON_DAYS) return [];
			return [{ group: e.group, id: e.id, date, level, days, daysLeft }];
		})
		.sort((a, b) => b.days - a.days);
}

const BADGE = { aging: "yellow", stale: "pink" };

/** @param {ReturnType<typeof dueEntries>} due */
export function formatDue(due) {
	const status = (e) => BADGE[e.level] ?? `in ${e.daysLeft}d`;
	const lines = due.map((e) =>
		[e.date, status(e).padEnd(6), e.group.padEnd(9), e.id].join("  "),
	);
	const late = due.filter((e) => e.level !== "fresh").length;
	return [
		...lines,
		`${due.length} to recheck: ${late} past ${FRESH_DAYS} days, ${due.length - late} due within ${DUE_SOON_DAYS} days.`,
	].join("\n");
}

const USAGE = `Usage: pnpm verify:due [--group <group>]\nGroups: ${GROUPS.join(", ")}`;

/**
 * @param {string[]} argv
 * @param {{ root?: string, now?: number }} [opts] tests pass a fixture and a fixed time.
 */
export function main(argv, { root = REPO, now = Date.now() } = {}) {
	let values;
	try {
		({ values } = parseArgs({
			args: argv,
			options: { group: { type: "string" }, help: { type: "boolean" } },
		}));
		if (values.group !== undefined && !GROUPS.includes(values.group))
			throw new Error(`unknown group "${values.group}"`);
	} catch (err) {
		console.error(`${err.message}\n${USAGE}`);
		process.exit(2);
	}
	if (values.help) {
		console.log(USAGE);
		return;
	}
	const groups = values.group ? [values.group] : GROUPS;
	console.log(formatDue(dueEntries(readEntries(root, groups), now)));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
	main(process.argv.slice(2));
}
