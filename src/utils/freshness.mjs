// When checked content goes stale. Shared by the Freshness badge (through
// src/utils/reference.ts) and `pnpm verify:due` (scripts/verify-due.mjs), so
// the list and the badges turn on the same day.

const DAY = 86_400_000;

// Human-checked content: fresh through day 90, aging through day 365, then stale.
export const FRESH_DAYS = 90;
export const AGING_DAYS = 365;

/**
 * Machine-refreshed data passes tighter windows (e.g. 2 and 7 days).
 * @param {Date | string | number | null | undefined} date
 * @param {number} [freshDays]
 * @param {number} [agingDays]
 * @param {number} [now] epoch ms; pass a fixed value in tests.
 * @returns {{ level: "fresh" | "aging" | "stale", days: number } | null}
 */
export const freshness = (
	date,
	freshDays = FRESH_DAYS,
	agingDays = AGING_DAYS,
	now = Date.now(),
) => {
	if (!date) return null;
	const days = Math.floor((now - new Date(date).getTime()) / DAY);
	const level =
		days <= freshDays ? "fresh" : days <= agingDays ? "aging" : "stale";
	return { level, days };
};
