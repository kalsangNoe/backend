# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

Musicbox is "Letterboxd for music albums." This repository is a **headless JSON API** (Next.js
Route Handlers, no UI) — the React Native client lives in a **separate repository** and consumes
these endpoints. Search and metadata use **two different sources on purpose**:
**Deezer** powers search (it ranks by popularity, which MusicBrainz can't — see "Search" below),
while **MusicBrainz** is the source of truth for album/artist **metadata** and **Cover Art Archive (CAA)**
for cover images. The current backend (v1) covers album/artist **search + lookup** with a caching layer
and Auth.js; ratings, reviews, lists, and social are deferred to v2 (see the trailing comment in
`prisma/schema.prisma`).

## Commands

```bash
npm run dev          # Next.js dev server (http://localhost:3000)
npm run build        # production build
npm run lint         # ESLint
npx tsc --noEmit     # typecheck

npx prisma generate          # regenerate client into src/generated/prisma (after schema edits)
npx prisma migrate dev --name <name>   # create + apply a migration
npx prisma studio            # browse the DB
```

There is no test runner configured yet.

## Local database

No Docker is used. A dedicated local Postgres 17 cluster (separate from any system Postgres) lives at
`~/.local/share/musicbox-pg` and runs on **port 5433** with trust auth. `.env` `DATABASE_URL` points at it.
Start it with:

```bash
/Library/PostgreSQL/17/bin/pg_ctl -D ~/.local/share/musicbox-pg -o "-p 5433 -k /tmp" \
  -l ~/.local/share/musicbox-pg/server.log start
```

`DATABASE_URL` can be swapped for any Postgres (Neon/Supabase/Docker) without code changes.
Required env vars are validated at startup by `src/lib/env.ts` (Zod) — see `.env.example`.

## Architecture

**Prisma 7 specifics (differs from older Prisma):**
- The `datasource` block has **no `url`** — the connection string lives in `prisma.config.ts` (for the CLI)
  and is passed to `PrismaClient` at runtime via a **driver adapter** (`@prisma/adapter-pg`) in `src/lib/db.ts`.
- The generated client is committed-out at `src/generated/prisma` (gitignored); import from
  `@/generated/prisma/client`.

**Search (Deezer → resolve → MusicBrainz):** MusicBrainz search has no popularity signal and ties every
same-titled release at the same score, so a bare query like "bad" never surfaces Michael Jackson's album.
So search goes through Deezer instead (`src/lib/deezer/client.ts`, no auth, popularity-ranked). Deezer
hits carry no MBID, so a client resolves one through a **resolver endpoint** — `GET
/api/albums/resolve?artist=&title=` or `GET /api/artists/resolve?name=` — which calls
`resolveAlbumMbid`/`resolveArtistMbid` (a precise MB phrase lookup, albums picking the highest
release-count edition) and returns `{ mbid }` (or `404` when nothing matches). The client then fetches
`/api/albums/[mbid]` or `/api/artists/[mbid]`. The resolver functions return **null** (→ `404`) on any
error — that currently also masks transient MB failures.

**Lookup flow (cache-on-reference):** album/artist page → repository (`src/lib/repository/`) → on cache
miss, MusicBrainz client → mappers → persist to Postgres → DTO. `getAlbum`/`getArtist` serve from the DB
first and only hit MusicBrainz when the row is missing or older than the 30-day TTL; if MusicBrainz is
unavailable they fall back to stale cache.

**Key invariants:**
- An "album" is a MusicBrainz **release-group** (not a `release`/pressing). Albums and artists are keyed by
  **MBID** throughout (URLs, DB, future reviews/lists); Deezer IDs are never persisted — they exist only
  long enough to resolve to an MBID.
- `src/lib/musicbrainz/client.ts` (`mbFetch`) is the **only** path to MusicBrainz. It injects the
  **mandatory** User-Agent (built from `MUSICBRAINZ_CONTACT`) and runs all outbound calls through a
  **serial ≥1.1s throttle** to respect MB's ~1 req/sec limit. This limiter is per-process — a shared
  limiter (e.g. Redis) would be needed for horizontal scaling. Don't call MusicBrainz directly elsewhere.
- The full MB JSON payload is preserved verbatim in each row's `raw` column; typed fields are a curated
  subset mapped in `src/lib/musicbrainz/mappers.ts`.

**Auth:** Auth.js (NextAuth v5) in `src/auth.ts` with the Prisma adapter and database sessions; GitHub
OAuth provider (needs `AUTH_GITHUB_ID`/`AUTH_GITHUB_SECRET`). Route handler at `src/app/api/auth/[...nextauth]/`.

**API routes** (`src/app/api/`): `GET /api/search?q=&type=album|artist` (Deezer-backed),
`GET /api/albums/resolve?artist=&title=` and `GET /api/artists/resolve?name=` (Deezer→MB MBID
resolvers, returning `{ mbid }`), `/api/albums/[mbid]`, `/api/artists/[mbid]`, and the Auth.js handler
at `/api/auth/[...nextauth]`. Shared error mapping and the MBID (UUID) validator live in
`src/lib/api.ts`. The app has **no pages** — every route under `src/app` is a `route.ts` handler.
