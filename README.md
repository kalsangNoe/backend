# Musicbox API

Backend for Musicbox ("Letterboxd for music albums"). This repository is a **headless
JSON API** built on Next.js Route Handlers — there is no UI; the React Native client lives
in a separate repository and consumes these endpoints.

Search and metadata use two sources on purpose: **Deezer** powers search (popularity-ranked),
while **MusicBrainz** is the source of truth for album/artist metadata and **Cover Art Archive**
for cover images. See [CLAUDE.md](./CLAUDE.md) for the full architecture.

## Getting started

```bash
npm install
npm run dev          # API server at http://localhost:3000
```

Required env vars are validated at startup by `src/lib/env.ts` — copy `.env.example` to `.env`
and fill it in. A local Postgres cluster is expected (see [CLAUDE.md](./CLAUDE.md) → "Local database").

## Endpoints

| Method | Path | Description |
| ------ | ---- | ----------- |
| `GET` | `/api/search?q=&type=album\|artist&limit=` | Deezer-backed typeahead search |
| `GET` | `/api/albums/resolve?artist=&title=` | Resolve a Deezer album to a MusicBrainz MBID → `{ mbid }` |
| `GET` | `/api/artists/resolve?name=` | Resolve a Deezer artist to a MusicBrainz MBID → `{ mbid }` |
| `GET` | `/api/albums/[mbid]` | Album metadata (cache-on-reference) |
| `GET` | `/api/artists/[mbid]` | Artist metadata (cache-on-reference) |
| `GET`/`POST` | `/api/auth/[...nextauth]` | Auth.js (NextAuth v5) handlers |

Typical client flow: `search` → `resolve` (Deezer result → MBID) → `albums/[mbid]` or `artists/[mbid]`.

## Commands

```bash
npm run dev          # dev server
npm run build        # production build
npm run start        # serve the production build
npm run lint         # ESLint
npx tsc --noEmit     # typecheck
```

## Deployment (Vercel + Neon)

The API deploys to **Vercel** (native Next.js host, free Hobby tier, auto-scaling) backed by
**Neon** serverless Postgres (free tier, autosuspend). `npm run build` runs `prisma generate`
(the client is gitignored) and `prisma migrate deploy` (applies migrations on first deploy)
before `next build`.

1. **Import the repo into Vercel** — framework auto-detects as Next.js; no config needed.
2. **Add the Neon integration** (Vercel Marketplace). It provisions a database and injects the
   connection strings. Set `DATABASE_URL` to Neon's **pooled** endpoint (app runtime) and
   `DIRECT_URL` to the **unpooled** endpoint (used only by migrations — see `prisma.config.ts`).
   Put the Neon region in the same region as the Vercel functions.
3. **Set the remaining env vars** (Production + Preview) — these must exist at *build* time, since
   `src/lib/env.ts` validates on import:
   - `AUTH_SECRET` — `openssl rand -base64 33`
   - `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` — a **production** GitHub OAuth app with callback
     `https://<domain>/api/auth/callback/github`
   - `MUSICBRAINZ_CONTACT` — contact email/URL for the MusicBrainz User-Agent
   - `AUTH_URL` — set once you have a stable/custom domain
4. **Deploy.** The build log should show `prisma generate` → `prisma migrate deploy` → `next build`.

> **Scaling note:** the MusicBrainz client throttle (`src/lib/musicbrainz/client.ts`) is
> per-process, so on serverless it's per-lambda. This is fine while traffic is low and
> cache-served (search uses Deezer; MB is only hit on a cache miss / 30-day TTL). When uncached
> lookup volume grows, move the limiter to a shared store (e.g. Upstash Redis free tier).
