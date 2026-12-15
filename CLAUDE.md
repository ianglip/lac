# lac

A private web app for speedrunning Traditional Chinese as used in Taiwan. The owner knows early-A1 Mandarin from Duolingo in **simplified** characters and lives in Taiwan; friends can have their own accounts (username + password).

## Ground rules

- Traditional characters, Taiwan readings and Taiwan word choices. Simplified forms appear only as "the form you already know".
- No LLM or other paid API is called by the app, at runtime or at build time. Drills are built by deterministic code from the seed data; lessons are authored files in the repo.
- No paid text-to-speech and no speech recognition. Audio is the device's zh-TW voice (`web/src/voice.ts`); `speak()` in `web/src/audio.ts` plays a stored clip when one exists and otherwise the device voice.
- Every reading is available as zhuyin and pinyin; `<Reading>` (`web/src/reading.tsx`) follows the user's setting. Never hardcode one of them in UI.
- An etymology story is either attested or labelled a mnemonic. Ancient forms shown are real attested images, never drawn or invented.
- Item ids never change (review history points at them): ids come from `data/seed/ids.lock.json` via `scripts/ids.ts`, which is append-only.

## Layout

- `src/worker/` — Cloudflare Worker (Hono), D1 (`DB`), R2 (`AUDIO`). `auth.ts` signs users in (session cookie; the owner's `ACCESS_TOKEN` and old PIN act as user 1). `index.ts` holds the shared routes and mounts one sub-app per mode from `modes/<mode>.ts` at `/api/<mode>`. Helpers: `lib.ts` (item rows, tokens, seeded shuffle/sample, `drillPack`, `selectIn`, settings), `attempts.ts` (`recordAttempts`: attempt log, error bank, FSRS, XP, milestones), `progress.ts`, `glyph.ts`.
- `web/src/` — React 19 + Tailwind 4 SPA. `App.tsx` is the shell, `nav.ts` the navigation contract, `Home.tsx` the dashboard. Each mode's screen lives in `modes/<mode>/`. `session/Player.tsx` plays a pack; exercise renderers are in `components/exercises/` (one file per type, registered in `index.tsx`).
- `shared/` — code used by both sides: `schemas.ts` (zod: `Exercise`, `Pack`, `ItemData`), `srs.ts` (FSRS), `pinyin.ts`, `zhuyin.ts`, `milestones.ts`.
- `data/seed/` — committed seed JSON. `scripts/fetch-raw.sh` downloads the open datasets into `data/raw` (gitignored), `scripts/enrich.ts` turns them into seed JSON, `scripts/seed-sql.ts` writes `data/seed/seed.sql`. Readings and meanings are corrected in `data/seed/fixes.json` (written by `enrich.ts`: Taiwan readings from TBCL, meanings from the CEDICT entry for that reading), which `seed-sql.ts` and `authoring.ts` apply; `data/curated/glosses.json` (hand-written, each entry with the reading it was written for) has the last word. Fix a bad reading or meaning there, never in the generated JSON.
- `scripts/authoring.ts` — for hand-written content: write Chinese as space-separated words, get tokens with readings, zhuyin, glosses and item ids from the seed lexicon (`sentence(lex, "我 去 台北 。", "…")`). Authored Chinese never carries hand-typed readings.
- `migrations/` — D1 migrations. `tests/` — vitest.

## How a mode works

1. The worker route reads `items` (kinds: `word`, `char`, `component`, `radical`, `zhuyin`, `pattern`; extra fields in the `data` JSON, typed by `ItemData`) and builds a **drill pack**: `drillPack(title, exercises)`. Drill packs are built on demand and never stored.
2. Each exercise lists the `itemIds` it practises. The screen calls `nav.play(pack, { onClose })`; the Player posts every answer to `/api/attempts`, which updates FSRS mastery, the error bank, XP, streak and milestones.
3. Timed modes that run their own loop post the whole run once and call `recordAttempts` with a grade per answer.
4. `pick` is the generic multiple-choice exercise (text, a large glyph or an ancient-form glyph as stem and options). Prefer it over inventing a new exercise type.

Items in FSRS Review state count as known (`knownCounts` in `progress.ts`); the splits on Home come from `shared/milestones.ts`.

Progress is per user. Content tables (`items`, `packs`, `lessons`, `glyphs`) are shared; `mastery`, `attempts`, `error_bank`, `daily`, `milestones`, `runs`, `settings` and `lesson_done` carry `user_id`. Routes pass `ue(c)` (a `UEnv` with `uid`) to anything that touches them, and every such SQL string names `user_id` (`tests/user-scope.test.ts` fails otherwise).

## Commands

- `npm run verify` — typecheck, tests, build. Run before calling work done.
- `npm run db:reset:local` — recreate the local database: migrations, `seed.sql`, apply.
- `bash scripts/dev-mode.sh <mode>` — API (wrangler) and web (vite, hot reload) on the mode's own ports with its own copy of the local database; `main` uses the shared one. On a dev server the dev-only token or PIN in `dev.vars.example` signs in as user 1; create test accounts with the sign-up form.
- `npm run data:fetch && npm run data:enrich && npm run data:seed` — rebuild the seed data from the datasets.
- Production (`npm run deploy`, `db:migrate:remote`, `db:seed:remote`) only when the owner says so, after a D1 export.

## Data sources and licences

TOCFL word list and CC-CEDICT (CC BY-SA 4.0) · TBCL word list, frequency table and grammar points, NAER Taiwan (CC BY) · Dong Chinese dictionary (CC BY-SA 4.0) for etymology and component roles · Academia Sinica 小學堂 ancient-form images (CC0) · Unihan and CJKRadicals (Unicode) · Wikipedia Kangxi radicals table (CC BY-SA 4.0) · OpenCC (Apache-2.0) · 简化字总表 (public domain) · hanzi-writer-data stroke data (Arphic PL). Credits must stay visible in the app.
