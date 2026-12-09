# AGENTS.md — WikiGuessr

## Project overview

WikiGuessr is a daily French word-guessing game (Pédantix-like): players reveal a masked French Wikipedia article by guessing words. Guesses reveal exact matches, inflections and corrected typos; misses get a semantic temperature and paint semantically close hidden words. Features: image hints, signed-in progress sync, leaderboards, profile stats, article history, real-time co-op.

## Tech stack

| Layer | Technology |
|---|---|
| Runtime / package manager | Bun 1.4 (workspaces) |
| Web | TanStack Start (SSR, Vite 8 + Nitro `bun` preset), React 19, TanStack Query, Tailwind CSS 4 |
| API | Elysia 1.4 on Bun, native WebSocket pub/sub for co-op |
| Auth | Better Auth (Prisma adapter, Discord), mounted in the API at `/api/auth/*` |
| Database | PostgreSQL 18 via Prisma 7 + `@prisma/adapter-pg` |
| Semantics | fastText French vectors (int8, 200k words) loaded in the API process |
| Lint / format | Biome 2 (double quotes, semicolons, 4 spaces) |
| Tests | `bun test` |

## Repository structure

```text
apps/
├── api/                      # @wikiguessr/api — Elysia
│   ├── src/
│   │   ├── index.ts          # boot: env, initEngine, scheduler, listen, graceful shutdown
│   │   ├── app.ts            # Elysia app, /api prefix, exports `App`
│   │   ├── env.ts            # zod-validated env
│   │   ├── auth/             # Better Auth instance + `auth`/`optionalAuth` macros
│   │   ├── http/             # error envelope, origin guard, logger, token-bucket rate limit
│   │   ├── routes/           # thin HTTP layer: validation + service calls
│   │   ├── services/         # use cases with Prisma access (game, coop, leaderboard, historic, profile, wiki fetch, hint images, Web Push reminder, scheduler)
│   │   ├── realtime/         # co-op WebSocket route + publish hub
│   │   └── game/             # guess engine: article tokenizing, stemmer, typo distance, embeddings, stopwords
│   ├── scripts/              # build-embeddings.ts (vectors file), tune-engine.ts (dev tool)
│   ├── test/                 # bun tests (in-process `app.handle`, dev DB)
│   └── Dockerfile            # targets: runtime, migrate
└── web/                      # @wikiguessr/web — TanStack Start
    ├── src/
    │   ├── routes/           # file routes (/, /coop, /coop/$code, /historic, /leaderboard, /profile, /mentions-legales, robots.txt, sitemap.xml)
    │   ├── components/       # game, coop, historic, leaderboard, profile, layout, ui
    │   ├── hooks/            # useDailyGame, useCoopLobby, useCoopSocket
    │   ├── lib/              # api client (isomorphic fetch), queries, auth client, game cache, theme, seo
    │   └── styles/app.css    # Tailwind theme tokens, light/dark
    └── Dockerfile
packages/
├── db/                       # @wikiguessr/db — prisma/schema.prisma, migrations, src/client.ts (getPrisma)
└── shared/                   # @wikiguessr/shared — DTOs and pure helpers shared by web and API
docker/                       # compose.dev.yml (Postgres :5434), prod compose + Caddyfile examples
scripts/dev-up.ts             # local setup
```

## Conventions

- TypeScript strict, no `any`. Import shared code as `@wikiguessr/shared/<file>`, API internals as `#api/<path>`, web internals as `@/<path>`.
- The HTTP contract lives in `packages/shared` (DTO types). Change both sides together.
- API errors are `{ error: string }` with a meaningful status; user-facing text is French.
- API layering: `routes/` validate and shape responses, `services/` hold use cases and Prisma access, `game/` is pure engine logic (no DB). Services only use the engine through `game/engine.ts` (`initEngine`, `buildGameIndex`, `evaluateGuess`, `verifyWin`, `allPositions`).
- Web: data through `lib/api` + TanStack Query; SSR forwards the visitor's cookies to `API_INTERNAL_URL`. Game state is a `GameCache` (localStorage per day, synced with `/api/game/state` when signed in).
- Styling: Tailwind only, theme tokens from `styles/app.css` (`bg-page`, `bg-surface`, `text-text`, `text-muted`, success/warning/danger…), `cn()` for conditional classes.
- Never edit `packages/db/src/generated`. Use `getPrisma()`; never instantiate Prisma ad hoc.
- Co-op realtime is in-process (Bun `server.publish`): the API runs as a single instance.

## Guess engine (`apps/api/src/game/engine.ts`)

Order: exact (case/accent/ligature folded) → inflection (French Snowball stem limited to plural/feminine/conjugation endings, confirmed by vector cosine) → typo (Damerau-Levenshtein, only for non-dictionary or rare words) → otherwise miss with `temperature` and `nearby` groups (cosine ≥ 0.45, max 12, stopwords excluded) or `known: false` when the word is in neither the article nor the vocabulary. Thresholds are documented in the file; check changes with `bun apps/api/scripts/tune-engine.ts`. Without the vectors file the engine degrades to exact/inflection matching and accepts every word.

## Commands

```bash
bun run dev:up        # env files, Postgres, migrations
bun run embeddings    # build apps/api/data/fr-embeddings.bin (~200 MB download)
bun run dev           # API :3001 + web :3000 (web proxies /api, WS included)
bun run lint
bun run typecheck
bun run test
bun run build
```

New migration: `cd packages/db && bun run migrate:dev --name <name>`.

## Environment

API: `DATABASE_URL`, `APP_URL`, `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `DISCORD_CLIENT_ID`/`DISCORD_CLIENT_SECRET` (required in production), `GAME_TIMEZONE` (default `Europe/Paris`), `EMBEDDINGS_PATH`, `PORT`, and for the daily Web Push reminder `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` (optional, both or neither; generate with `bunx web-push generate-vapid-keys`), `VAPID_SUBJECT`, `REMINDER_TIME` (`HH:MM` in `GAME_TIMEZONE`, default `09:00`). Web: `API_INTERNAL_URL`, `SITE_URL`, `PORT`. See the `.env.example` files.

## Deployment

CI (`.github/workflows/ci.yml`) runs lint, typecheck, tests against Postgres with a Prisma drift check, and builds the images on PRs. `docker.yml` publishes `ghcr.io/wiibleyde/wikiguessr-{api,api-migrate,web}` (`latest` + commit SHA) after a green CI on `main`. Production: one origin behind Caddy, `/api/*` → api:3001, the rest → web:3000 (`docker/compose.prod.example.yml`, `docker/Caddyfile.example`).
