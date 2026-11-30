# Tempo Daily — project context

> **Keep this file current.** At the end of every task in this repo, update the relevant sections
> below (Status, Open items, Decisions, Session log) so the next session starts fully up to date.
> Prune stale info instead of letting it pile up. Keep the session log to short one-liners.

## What it is
A no-audio daily rhythm memory game. Each day: 3 songs (tier 1 → 3). The player taps each song's
tempo from memory; scored against the real BPM. Half-time and double-time answers are accepted.
Static Vite + TypeScript site (no framework, no backend), deployed on Vercel.

## Commands
```sh
npm run dev      # local dev (vite)
npm test         # vitest: tap stabilization, scoring, slates
npm run build    # tsc --noEmit && vite build -> dist/
node --env-file=.env scripts/build-catalog.mjs   # needs LAST_FM_API_KEY
node scripts/schedule-slates.mjs [--days 14]
```

## Layout
- `src/main.ts`: app UI and game flow (rounds, skip, share, post-round reveal, footer)
- `src/tempo.ts`: tap stabilization (idle-gap segments, warm-up discard, double-tap removal,
  ±30% slip filter) and scoring (0% error = 100, 15% error = 0; ½×/2× accepted)
- `src/daily.ts`: Daily #1 = 2026-11-29 in every timezone; **rollover at the player's LOCAL
  midnight**. Slate resolution order: `src/data/slates.json` (by `YYYY-MM-DD`) →
  `CURATED` (by day number) → seeded per-tier shuffle of `CATALOG`
- `src/catalog.ts`: hand-written fallback catalog (`Song`: id, title, artist, bpm, feel, meter, tier)
- `src/storage.ts`: localStorage progress, history, streaks
- `src/help.ts`: how-to-play guide + practice round; `src/click.ts`: click/tap feedback
- `src/data/slates.json`: published schedule, bundled into the build
- `scripts/build-catalog.mjs`: Last.fm candidates (chart + decade/genre tags) → clean → rank by
  listeners → tiers (≤300 = 1, ≤1500 = 2, ≤5000 = 3) → `data/catalog.json`. Caches to `.cache/`
- `scripts/schedule-slates.mjs`: adds missing dates only (never rewrites); no repeats until a
  tier's pool is used up (`data/history.json`); tier 2 favors <85 or >140 BPM; keeps 3 past days
- `index.html`: static GetSongBPM credit (a required, crawlable backlink; keep it in static HTML)
- `vercel.json`: `index.html` must-revalidate; `/assets/*` immutable
- `.claude/settings.json`: `UserPromptSubmit` hook that reminds Claude to update this file on every prompt

## Status (as of 2026-11-29)
- MVP committed and working on the fallback rotation.
- `scripts/`, `CLAUDE.md` and `.claude/settings.json` are committed.
- `data/` does not exist yet, so `catalog.json` and `history.json` haven't been generated.
  `.cache/lastfm-info.json` exists, so build-catalog has been run at least partly.
- `src/data/slates.json` is `{}`, so no published slates yet.

## Open items
- BPM sourcing: Last.fm has no BPM. A GetSongBPM lookup step (filling `bpm`/`bpmSource` in
  `data/catalog.json`) is still needed before `schedule-slates` can pick anything.
- Verify BPMs in `src/catalog.ts` before launch.
- README still says "rollover at 00:00 UTC"; it's local midnight now.
- Decide how scheduling runs on a recurring basis (cron/CI).

## Decisions / conventions
- Day boundaries follow the player's local calendar date, not UTC.
- Published slates are append-only. Never change a date that has already gone out.
- Secrets live in `.env` (gitignored). Never commit API keys.
- Commit only when asked. Commits end with the Claude co-author line.

## Session log
- 2026-11-29: Initial MVP, GetSongBPM credit, local-midnight rollover, slate schedule file,
  catalog/scheduler scripts. Added this CLAUDE.md and the update-reminder hook; committed all of it.
