# Tempo Daily

A no-audio daily rhythm memory game: tap the tempo of three songs from memory.

```sh
npm install
npm run dev     # local dev
npm test        # tap-stabilization, scoring, slate tests
npm run build   # production build -> dist/
```

## How it works
- `src/catalog.ts` — song catalog (title, artist, bpm, feel, meter, tier). **Verify BPMs before launch.**
- `src/daily.ts` — Daily #1 = 2026-11-29 UTC, rollover at 00:00 UTC. Each tier is a seeded shuffle that
  cycles without repeats. Hand-curate a day by adding it to `CURATED`.
- `src/tempo.ts` — tap stabilization (idle-gap segments, warm-up discard, double-tap removal,
  ±30% slip filter) and scoring (½× / 2× accepted, 0% error = 100, 15% error = 0).
- `src/storage.ts` — localStorage progress, history, streaks.

## Deploy (Vercel)
Import the repo in Vercel; `vercel.json` sets the build and caching: `index.html` revalidates
on every request, hashed `/assets/*` are immutable. Pushes to `main` deploy to production;
other branches get preview URLs.
