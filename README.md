# lac

Personal Duolingo-style app for Traditional Chinese as used in Taiwan — adaptive
course + on-demand "topic of the day" lessons, FSRS spaced repetition, speech in/out,
pinyin with a zhuyin toggle. Single user, no gamification. Full design:
`~/.claude/plans/majestic-imagining-liskov.md` (plan of record).

## Stack

Cloudflare Worker (Hono, D1, R2) serving a Vite + React + Tailwind SPA.
AI: Anthropic (generation/grading/tutor, `claude-opus-5` default), OpenAI (STT,
TTS candidate), DashScope (TTS candidate), Azure Speech slot reserved for
zh-TW voices + tone scoring.

## Setup on a new machine

```bash
npm ci
npm run secrets:pull       # needs the shared age key at ~/.config/sops/age/keys.txt
npm run db:migrate:local
```

## Develop

```bash
npm run dev        # wrangler dev — API + built assets on :8787
npm run dev:web    # vite HMR on :5173, /api proxied to :8787 (run alongside dev)
npm run verify     # typecheck + tests + build
```

## Deploy

```bash
npm run deploy     # needs CLOUDFLARE_API_TOKEN in the environment
npm run db:migrate:remote
```

Runtime secrets live in Cloudflare (`wrangler secret put NAME`); local dev reads
`.dev.vars`, which is materialized from the encrypted `secrets/dev.vars.env`
(SOPS + age — edit locally then `npm run secrets:push`, or `secrets:pull` after pull).

## Access

The SPA shell is public but empty; every `/api/*` route requires
`Authorization: Bearer <ACCESS_TOKEN>`. The token is in `.dev.vars`
(`grep '^ACCESS_TOKEN' .dev.vars`) — paste it into the login screen once per device.
