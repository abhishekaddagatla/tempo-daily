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
- `src/main.ts`: app UI and game flow (rounds, skip, share, post-round reveal, footer).
  Tap screen: steadiness bar with 5 levels under it (`STEADY_LEVELS`: Erratic → Shaky → Fair →
  Steady → Locked). Plain names: the user rejected goofy ones. Each covers an equal fifth of the bar, and only the current
  one is lit (gold).
  Results screen: **Share** button (`navigator.share`, the native iOS/Android sheet; falls back
  to copying) plus an icon-only **Copy** button that shows a "Copied to clipboard" toast.
- `src/tempo.ts`: tap stabilization (idle-gap segments, warm-up discard, double-tap removal,
  ±30% slip filter) and scoring (0% error = 100, 15% error = 0; ½×/2× accepted)
- `src/daily.ts`: Daily #1 = 2026-11-29 in every timezone; **rollover at the player's LOCAL
  midnight**. Slate resolution order: `src/data/slates.json` (by `YYYY-MM-DD`) →
  `CURATED` (by day number) → seeded per-tier shuffle of `CATALOG`
- `src/catalog.ts`: hand-written fallback catalog (`Song`: id, title, artist, bpm, feel, meter, tier).
  88 / 50 / 55 songs in tiers 1 / 2 / 3. Only steady-tempo songs with well-documented BPMs.
- `src/storage.ts`: localStorage progress, history, streaks
- `src/help.ts`: how-to-play guide + practice round; `src/click.ts`: click/tap feedback
- `src/data/slates.json`: published schedule, bundled into the build
- `scripts/build-catalog.mjs`: Last.fm candidates (chart + decade/genre tags) → clean → rank by
  listeners → tiers (≤300 = 1, ≤1500 = 2, ≤5000 = 3) → `data/catalog.json`. Caches to `.cache/`
- `scripts/schedule-slates.mjs`: adds missing dates only (never rewrites); no repeats until a
  tier's pool is used up (`data/history.json`); tier 2 favors <85 or >140 BPM; keeps 3 past days
- `src/style.css`: the whole visual design. Tokens are on `:root` with a dark-mode override.
- `index.html`: static GetSongBPM credit (a required, crawlable backlink; keep it in static HTML)
- `vercel.json`: `index.html` must-revalidate; `/assets/*` immutable
- `.claude/settings.json`: `UserPromptSubmit` hook that reminds Claude to update this file on every prompt

## Status (as of 2026-11-29)
- MVP committed and working on the fallback rotation.
- `scripts/`, `CLAUDE.md` and `.claude/settings.json` are committed; `main` is pushed to origin
  (through `a0de20f`).
- ⚠️ **BLOCKED: GetSongBPM API key.** The signup form wouldn't submit (2026-11-29); the user
  plans to email GetSongBPM and come back to this later. Don't push on it until the user brings
  it up. Everything that depends on it (fetch-bpm script, real slates, scheduler cron) is on hold.
- `data/` does not exist yet, so `catalog.json` and `history.json` haven't been generated.
  `.cache/lastfm-info.json` exists, so build-catalog has been run at least partly.
- `src/data/slates.json` is `{}`, so no published slates yet.

## Open items
- **Next up while the key is blocked:** 1) confirm the Vercel production deploy works;
  2) fix README; 3) polish: OG/preview image, analytics, mobile tap feel.
- The catalog expansion, share rework, scoring and UI overhaul (2026-11-30) are committed but
  not pushed. The smallest tier (50) runs out around 2027-01-18.
  BPMs are from knowledge, not looked up. Spot-check by tapping along before launch.
- **Once the key arrives:** `scripts/fetch-bpm.mjs` → run the pipeline and spot-check tier 1 →
  GitHub Action to run the scheduler daily.
- BPM sourcing: Last.fm has no BPM and `build-catalog.mjs` writes no `bpm` field. A GetSongBPM
  lookup step (filling `bpm`/`bpmSource` in `data/catalog.json`) is still needed before
  `schedule-slates` can pick anything. `.env` has no GetSongBPM key yet (Last.fm vars only).
- Verify BPMs in `src/catalog.ts` before launch.
- README still says "rollover at 00:00 UTC"; it's local midnight now.
- Decide how scheduling runs on a recurring basis (cron/CI).

- Test the native share sheet on a real iPhone (can't be checked in desktop dev).

## Decisions / conventions
- Share text format (user's choice): `TEMPO DAILY #N 🥁`, then one line per song (`🟩/🟨/🟥 NN%`,
  green ≥90 and yellow ≥60; skipped = `⬜ —`), then `Total: NN%`, then the site link. No tier
  names or deltas.
- Daily score = tier-weighted average (`TIER_WEIGHT` = 1 / 1.5 / 2 in `src/main.ts`), skips = 0.
  The results screen's big number, the share text total and the Avg % stat all use it. The
  rules page in `src/help.ts` explains the weights, so keep it in sync.
- **Visual style (user's choice, 2026-11-30): bold but minimal, Helvetica Neue** (falls back to
  Helvetica/Arial off Apple devices; not self-hosted). Palette only: gold `#faa916`, white
  `#fbfffe`, gray `#6d676e`, black `#1b1b1e`, crimson `#96031a`. (It replaced a lilac/teal/indigo
  palette the user tried and dropped, and before that an orange accent the user disliked.)
  Light mode = white bg/black ink, gray secondary text, crimson logo. Dark mode swaps bg and ink,
  lightens the gray, and makes the logo gold because crimson is unreadable on black.
  Gold = your taps, the steadiness bar and the Share button (black text). Score bands mirror the
  share emoji: good (≥90) = ink, mid = gold, low = crimson.
  Square corners, 2px ink borders, thick 4px header rule, uppercase tracked labels, big tight
  numerals. On desktop (≥700px wide and ≥600px tall) the whole game is centered vertically;
  phones stay top-aligned. Never use gold as text on white (too little contrast); use fills, bars and squares.
- Day boundaries follow the player's local calendar date, not UTC.
- Changing `CATALOG` reshuffles the fallback rotation for every future day. Before editing it,
  freeze any days players may already have seen (through today + 1) in `CURATED` in `src/daily.ts`.
  Days 1–3 are frozen there now.
- Published slates are append-only. Never change a date that has already gone out.
- Secrets live in `.env` (gitignored). Never commit API keys.
- BPM source = GetSongBPM (we already credit it). Last.fm has no tempo field. Spotify
  audio-features is closed to new apps. AcousticBrainz is frozen and its algorithmic BPMs are
  often off by ½×/2×.
- Commit only when asked. Commits end with the Claude co-author line.

## Session log
- 2026-11-29: Initial MVP, GetSongBPM credit, local-midnight rollover, slate schedule file,
  catalog/scheduler scripts. Added this CLAUDE.md and the update-reminder hook; committed all of it.
  Reviewed what's next; BPM enrichment is the main blocker.
  Confirmed Last.fm has no BPM; GetSongBPM chosen as the source.
- 2026-11-30: GetSongBPM signup failed; flagged as blocked (user will email them). Moved on to
  work that doesn't need the key. Expanded the catalog from 48 to 193 songs, froze days 1–3 in
  `CURATED`, and added catalog tests (uniqueness, BPM range 60–200, ≥50 per tier).
  Reworked sharing: native Share button + icon Copy button; simplified share text; added a `Total` line and made skips count as 0 in the daily score
  Then switched to tier weighting (1×/1.5×/2×) and updated the how-to-play rules. Did the UI
  overhaul (new palette, Helvetica Neue, bold/minimal), with score-colored chips and row
  squares, a new favicon and theme-color, and a header date without the year. Checked with
  headless-Chrome screenshots at 390px in light and dark. Then the user swapped to the
  gold/white/gray/black/crimson palette, with a gold Share button. Centered the game on
  desktop and replaced the "Steadiness: Wobbly" label with 5 lit-up levels (goofy names swapped for
  plain ones at the user's request). Committed all of it (not pushed).
