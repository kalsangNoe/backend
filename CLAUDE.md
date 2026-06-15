# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

Musicbox is "Letterboxd for music albums." Search and metadata use **two different sources on purpose**:
**Deezer** powers the search box (it ranks by popularity, which MusicBrainz can't — see "Search" below),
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
hits carry no MBID, so selecting one routes through a **resolver page** — `/albums/go?artist=&title=` or
`/artists/go?name=` — which calls `resolveAlbumMbid`/`resolveArtistMbid` (a precise MB phrase lookup,
albums picking the highest release-count edition), then `redirect()`s to the MBID page. The resolver
pages have a `loading.tsx`, so the redirect happens after a streamed shell. Resolvers return **null** (a
"couldn't find" page) on any error — that currently also masks transient MB failures.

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
`/api/albums/[mbid]`, `/api/artists/[mbid]`. Shared error mapping and the MBID (UUID) validator live in
`src/lib/api.ts`. Deezer→MB resolver **pages** live at `src/app/albums/go` and `src/app/artists/go`.
