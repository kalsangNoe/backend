# Musicbox API Guide

Base URL: `http://localhost:3000` (dev) — swap for the production URL when deployed.

All responses are JSON. All errors return `{ "error": string }` with an appropriate HTTP status.

---

## Concepts

- **Search** is powered by Deezer (popularity-ranked). Results carry Deezer IDs only.
- **MBIDs** (MusicBrainz IDs, UUID format) are the stable keys used everywhere else — in URLs, lookups, and eventually reviews/lists.
- **Resolve** converts a Deezer search result (artist + title strings) into an MBID.
- **Lookup** fetches full metadata from MusicBrainz (cached in Postgres, refreshed every 30 days).

Typical flow for a search-and-open:
1. `GET /api/search` → display results to user
2. User taps a result → `GET /api/albums/resolve` or `GET /api/artists/resolve` → get MBID
3. `GET /api/albums/[mbid]` or `GET /api/artists/[mbid]` → show detail screen

---

## Endpoints

### `GET /api/search`

Search albums or artists via Deezer (popularity-ranked).

**Query params**

| Param  | Required | Values            |
|--------|----------|-------------------|
| `q`    | yes      | search string     |
| `type` | yes      | `album` or `artist` |

**Album response**

```json
{
  "type": "album",
  "query": "bad",
  "results": [
    {
      "deezerId": 5814031,
      "title": "Bad (Remastered)",
      "artistName": "Michael Jackson",
      "coverUrl": "https://cdn-images.dzcdn.net/images/cover/…/250x250-000000-80-0-0.jpg",
      "recordType": "album"
    }
  ]
}
```

`recordType` values: `"album"`, `"ep"`, `"single"`.

**Artist response**

```json
{
  "type": "artist",
  "query": "kendrick lamar",
  "results": [
    {
      "deezerId": 525046,
      "name": "Kendrick Lamar",
      "pictureUrl": "https://cdn-images.dzcdn.net/images/artist/…/250x250-000000-80-0-0.jpg",
      "nbFan": 6114903
    }
  ]
}
```

`nbFan` is Deezer's fan count — useful for ranking/deduplicating results on the client (pick the entry with the highest `nbFan` for the canonical artist).

---

### `GET /api/albums/resolve`

Resolves an album to a MusicBrainz MBID. Call this after the user picks an album from search results.

**Query params**

| Param    | Required | Description          |
|----------|----------|----------------------|
| `artist` | yes      | artist name string   |
| `title`  | yes      | album title string   |

Use the `artistName` and `title` fields from the search result directly.

**Response**

```json
{ "mbid": "499c19c8-0dab-4824-884b-6191d145e95b" }
```

Returns `404` if no MusicBrainz match is found. Also returns `404` on transient MusicBrainz failures (treat as "not found" for now).

---

### `GET /api/artists/resolve`

Resolves an artist to a MusicBrainz MBID.

**Query params**

| Param  | Required | Description        |
|--------|----------|--------------------|
| `name` | yes      | artist name string |

Use the `name` field from the search result directly.

**Response**

```json
{ "mbid": "381086ea-f511-4aba-bdf9-71c753dc5077" }
```

Returns `404` if no match found.

---

### `GET /api/albums/[mbid]`

Fetch full album metadata by MBID. An "album" is a MusicBrainz release-group (not a specific pressing).

**Example:** `GET /api/albums/499c19c8-0dab-4824-884b-6191d145e95b`

**Response**

```json
{
  "mbid": "499c19c8-0dab-4824-884b-6191d145e95b",
  "title": "good kid, m.A.A.d city",
  "primaryType": "Album",
  "secondaryTypes": [],
  "firstReleaseDate": "2012-10-21",
  "artistCreditName": "Kendrick Lamar",
  "coverArtUrl": "https://coverartarchive.org/release-group/499c19c8-0dab-4824-884b-6191d145e95b/front",
  "coverArtThumbUrl": "https://coverartarchive.org/release-group/499c19c8-0dab-4824-884b-6191d145e95b/front-500",
  "artists": [
    { "mbid": "381086ea-f511-4aba-bdf9-71c753dc5077", "name": "Kendrick Lamar" }
  ]
}
```

| Field             | Notes                                                        |
|-------------------|--------------------------------------------------------------|
| `primaryType`     | `"Album"`, `"Single"`, `"EP"`, `"Broadcast"`, `"Other"`     |
| `secondaryTypes`  | e.g. `["Compilation"]`, `["Live"]` — often empty            |
| `firstReleaseDate`| ISO 8601 date string, may be year-only (`"2012"`)            |
| `artistCreditName`| Display string as credited (may differ from canonical name)  |
| `coverArtUrl`     | Full-size image from Cover Art Archive                       |
| `coverArtThumbUrl`| 500px thumbnail — prefer this in lists                       |
| `artists`         | Array of contributing artists with their MBIDs               |

Returns `404` if not found on MusicBrainz. Returns `400` if `mbid` is not a valid UUID.

---

### `GET /api/artists/[mbid]`

Fetch artist metadata by MBID.

**Example:** `GET /api/artists/381086ea-f511-4aba-bdf9-71c753dc5077`

**Response**

```json
{
  "mbid": "381086ea-f511-4aba-bdf9-71c753dc5077",
  "name": "Kendrick Lamar",
  "sortName": "Lamar, Kendrick",
  "type": "Person",
  "country": "US",
  "disambiguation": null
}
```

| Field            | Notes                                                          |
|------------------|----------------------------------------------------------------|
| `type`           | `"Person"`, `"Group"`, `"Orchestra"`, `"Choir"`, `"Character"`, `"Other"`, or `null` |
| `country`        | ISO 3166-1 alpha-2 country code, or `null`                     |
| `disambiguation` | Short note to distinguish from similarly-named artists, or `null` |

Returns `404` if not found. Returns `400` if `mbid` is not a valid UUID.

---

## Error shape

All errors follow this shape:

```json
{ "error": "human-readable message" }
```

Common status codes:

| Status | Meaning                                      |
|--------|----------------------------------------------|
| 400    | Bad request (e.g. invalid MBID, missing param) |
| 404    | Not found (or MusicBrainz had no match)      |
| 500    | Unexpected server error                      |

---

## Notes for the mobile client

- **Never persist Deezer IDs.** They exist only to carry through the resolve step. MBIDs are the stable identity for albums and artists everywhere in the app.
- **`coverArtThumbUrl` vs `coverArtUrl`**: use the thumb in lists/cards, the full URL only on a detail screen.
- **Resolve can return 404** even for real albums if MusicBrainz lacks the entry or has a transient failure. Handle gracefully — show the search result without a detail link, or retry.
- **Caching**: the backend caches MusicBrainz responses in Postgres for 30 days. Subsequent fetches of the same MBID are fast; the first fetch for a new MBID may take ~1–2 seconds due to the MusicBrainz rate limit (1 req/sec).
