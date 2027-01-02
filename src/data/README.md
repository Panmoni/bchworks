# Site data

All reference data lives in git as Astro content collections
(`src/content.config.ts`). There is no database.

| File / folder | Collection | Written by |
|---|---|---|
| `projects.json` | `projects` — directory, wallet matrix, every resource list on /buy /spend /earn /build… | people, via PR |
| `health.json` | `health` — alive / stale / dead per project | `scripts/health-check.mjs`, daily |
| `metrics.json` | (imported) — chain stats for Real Numbers and vitals | `scripts/metrics.mjs`, daily |
| `utxo-stats.json` | (imported) — UTXO-set analytics on /what-is-a-utxo: supply by age, coin-days destroyed, awakenings | `scripts/utxo-stats.mjs`, daily, from our BCHN node |
| `gsc-indexed.json` | (not read by the site) — sitemap URLs Google reports as indexed | `scripts/gsc-check.mjs`, weekly |
| `opcodes.json` | `opcodes` | people |
| `glossary.json` | `glossary` | people |
| `src/content/upgrades/` | `upgrades` | people |
| `src/content/chips/` | `chips` | people |
| `src/content/compare/`, `guides/`, `reference/` | long-form pages | people |
| `src/content/reports/` | `reports` — State of BCH | `pnpm report:draft`, then people |
| `src/content/pages/` | `pages` — the prose of `src/pages/*.astro` | people |
| `i18n/<locale>/*.json` | (imported) — translated fields of `glossary`, `opcodes`, `projects`, keyed by id | translators; the daily refresh never touches it. See `docs/i18n.md` |

## Freshness

Every human-written entry has `verified: YYYY-MM-DD`: the day someone last
checked it against its `sources`. The `Freshness` badge shows it: green
through day 90, yellow through day 365, pink after. Re-verify an entry by checking it
and bumping the date. Machine data shows its snapshot time instead.

`pnpm verify:due` lists the entries whose badge is yellow or pink, or turns
yellow within 14 days, oldest first. Limit it to one group with `--group`, e.g.
`pnpm verify:due --group opcodes`; `--help` lists the groups. Translations are
left out: they follow their English entry.

## Community groups

`/community` lists the `community:group` projects whose `status` is `active`,
under their `country` (an ISO 3166-1 code; leave it out for an online group).
Before you bump `verified` on one, find a dated event or post from the last 90
days, because the page promises that. If there is none, set `status` to
`verify`: the group leaves the page but stays in the directory. If the group is
gone, set `deprecated`. Open the link yourself: meetup.com answers 200 for a
deleted group, so the daily health check calls it alive.

## Daily refresh

`.github/workflows/refresh-data.yml` runs the scripts at 06:17 UTC and
commits `health.json`, `metrics.json` and `utxo-stats.json`. The push triggers
the Cloudflare rebuild, so the static pages carry the new data. Run them locally
with `pnpm data:metrics`, `pnpm data:health` and `pnpm data:utxo`.

`utxo-stats.json` needs a Bitcoin Cash Node (29+) with `-coinstatsindex` and
no pruning, reached through the `BCH_RPC_URL` secret
(`http://user:pass@host:8332`). In CI the node is carson's, its loopback RPC
published through a Cloudflare Tunnel behind Cloudflare Access: the
`BCH_RPC_ACCESS_ID` / `BCH_RPC_ACCESS_SECRET` secrets carry the Access service
token, and the CI user has its own `rpcauth` entry.
`scripts/ops/carson-rpc-tunnel.sh` sets all of it up (`--check` first). The
service token lasts a year: rotate it and the CI password before then with
`--rotate --restart-bchn`. The file carries its own cursor, so each run
reads only new blocks. The first backfill from genesis reads every block: run
`BCH_RPC_URL=http://user:pass@127.0.0.1:8332 pnpm data:utxo` on the node host
and commit the result. If its coin count ever differs from the node's
`coinstatsindex` total, the job fails and publishes nothing.

The daily job skips the UTXO step until the repo variable `UTXO_STATS_ENABLED`
is `true`. Set it once the backfill is committed:
`gh variable set UTXO_STATS_ENABLED --body true`. Delete the variable to turn
the step off again.

## Why collections, not Postgres

- **The data is small and slow-moving.** ~400 projects, ~200 opcodes; people
  edit it a few times a week. Git is the right store for that.
- **PRs are the moderation queue.** Anyone can propose a project; review and
  history come free. A database needs an admin UI and auth to match that.
- **The site stays static.** No server, no connection string, no outage mode.
  Zod validates every entry at build, so bad data fails the build, not the page.
- **The only fast-changing data is machine-made** (health, metrics). A nightly
  job writing JSON covers it. Truly live data (mempool, DSProofs, ABLA) belongs
  to the planned `api.bchworks.com` service (strategy Pillar A), not this repo.

Revisit if user submissions without GitHub, per-visitor data, or sub-daily
refresh become requirements.

## Weekly Search Console check

`.github/workflows/gsc-weekly.yml` runs Mondays at 07:41 UTC. It saves the
`scripts/gsc-report.mjs` output as the `gsc-report` artifact, then runs
`scripts/gsc-check.mjs`, which fails the run (GitHub emails the failure) when:

- a URL in `gsc-indexed.json` is no longer indexed (URL Inspection API over the
  sitemap plus last run's list), or
- the last 7 days' impressions fall more than 50% below the prior 4-week weekly
  average, once that average is at least 100.

The list is committed either way, so one drop alerts once. The impressions
alert compares against a rolling average, so a lasting drop alerts for up to
4 weeks, then the average catches down to it. Alerts and failures go out as
GitHub's failed-run email, to whoever last edited the workflow's schedule,
if their Actions notifications include email. Annotations titled
`GSC alert` are real alerts; any other red is the run itself failing. Auth is the
`GSC_SERVICE_ACCOUNT_JSON` repo secret. A manual run takes `impr_floor` and
`impr_drop` inputs to force the impressions alert. Locally:
`GSC_KEY_FILE=<key path> node scripts/gsc-check.mjs`. A local run rewrites
`gsc-indexed.json`; don't commit that, or CI loses the alert.
