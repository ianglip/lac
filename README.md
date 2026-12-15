# lac

A private trainer for speedrunning Traditional Chinese as used in Taiwan, for a
learner who already knows early-A1 Mandarin in simplified characters. Fundamentals first:

- **Zhuyin** — the 37 symbols taught from pinyin, read and typed on the Taiwan 大千 layout; a timed
  sprint unlocks zhuyin as the main reading.
- **Radicals** — the 214 Kangxi radicals by how often they occur, their side forms and where they sit.
- **Build** — meaning + sound components into characters, characters into words. **Bridge** — the
  systematic simplified → traditional conversions.
- **Origins** — characters beside their oracle-bone, bronze, seal and clerical forms (real attested images).
- **Blitz** — timed vocabulary rounds; answer speed sets the spaced-repetition grade; splits board.
- **Grammar gaps** — the TBCL grammar points, a diagnostic, then lessons for what is missing.
- **Lessons** — authored lessons, built offline from the seed lexicon.
- **Review** — everything that is due, of every kind, with FSRS spaced repetition.

No LLM or paid API at runtime or build time, no paid text-to-speech, no speech recognition. Audio is
the device's zh-TW voice. Repo guide for contributors (and agents): [`CLAUDE.md`](CLAUDE.md).

## Stack

Cloudflare Worker (Hono) with D1 and R2, serving a Vite + React 19 + Tailwind 4 SPA.

## Setup on a new machine

```bash
npm ci
npm run secrets:pull       # needs the shared age key at ~/.config/sops/age/keys.txt
npm run db:reset:local     # migrations, seed, authored lessons
```

## Develop

```bash
npm run dev                # wrangler dev — API + built assets on :8787
npm run dev:web            # vite on :5173, /api proxied to :8787 (run alongside dev)
bash scripts/dev-mode.sh <mode>   # one mode on its own ports and its own copy of the database
npm run verify             # typecheck + tests + build
```

On a dev server, the dev-only token or PIN from `dev.vars.example` signs in as the owner (user 1); friends sign up with a username and password.
`bash scripts/phone.sh open [mode]` opens the dev server on an Android phone over USB.

## Data

```bash
npm run data:fetch         # download the open datasets into data/raw (gitignored)
npm run data:enrich        # → data/seed/*.json, including fixes.json (corrected readings and meanings)
npm run data:seed          # compile data/grammar, then write data/seed/seed.sql
npm run data:lessons       # compile data/lessons → data/seed/lessons.sql
```

Item ids are stable across rebuilds (`data/seed/ids.lock.json`, append-only): review history points at them.
Hand-curated meanings for the commonest characters live in `data/curated/glosses.json`.

## Deploy

Back up first (`npx wrangler d1 export lac --remote --output <file>`), then:

```bash
npm run db:migrate:remote
npm run db:seed:remote
npm run db:lessons:remote
npm run deploy             # needs CLOUDFLARE_API_TOKEN in the environment
```

Runtime secrets live in Cloudflare (`wrangler secret put NAME`); local dev reads `.dev.vars`, materialized
from the encrypted `secrets/dev.vars.env` (SOPS + age — edit locally then `npm run secrets:push`, or
`secrets:pull` after a pull).

## Access

The SPA shell is public but empty; every `/api/*` route except sign-in needs a session cookie (username +
password, `/api/auth/*`) or, for the owner and the authoring scripts, `Authorization: Bearer <ACCESS_TOKEN>`.
Progress is kept per user; everything from before accounts belongs to user 1.

## Credits

TOCFL word list · CC-CEDICT (CC BY-SA 4.0) · TBCL word list, frequency table and grammar points, NAER
Taiwan (CC BY 4.0) · Dong Chinese dictionary (CC BY-SA 4.0) · Academia Sinica 小學堂 ancient-form images
(CC0) · Unihan and CJKRadicals (Unicode) · Wikipedia Kangxi radicals table (CC BY-SA 4.0) · OpenCC
(Apache-2.0) · 简化字总表 (public domain) · cjkvi-ids · hanzi-writer-data (Arphic PL). Also on the app's
Credits screen.
