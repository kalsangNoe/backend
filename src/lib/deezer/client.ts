/**
 * Deezer search client. Deezer's public API needs no auth and ranks results by
 * popularity, which MusicBrainz cannot do — so we use it to power the search
 * box. MusicBrainz remains the source of truth for album *metadata*: a chosen
 * Deezer result is resolved to a MusicBrainz release-group (see
 * `resolveAlbumMbid` in the albums repository) before we show its detail page.
 *
 * Docs: https://developers.deezer.com/api/search
 */

const DEEZER_BASE = "https://api.deezer.com";

interface DeezerAlbumRaw {
  id: number;
  title: string;
  cover_medium?: string;
  record_type?: string;
  nb_tracks?: number;
  artist?: { id: number; name: string };
}

/** A popularity-ranked album hit. `deezerId`/title/artist are enough to later
 * resolve the album to its MusicBrainz MBID. */
export interface DeezerAlbumHit {
  deezerId: number;
  title: string;
  artistName: string;
  coverUrl: string;
  recordType: string | null;
}

interface DeezerArtistRaw {
  id: number;
  name: string;
  picture_medium?: string;
  nb_fan?: number;
}

/** A popularity-ranked artist hit. `deezerId`/name are enough to later resolve
 * the artist to its MusicBrainz MBID. */
export interface DeezerArtistHit {
  deezerId: number;
  name: string;
  pictureUrl: string;
  nbFan: number | null;
}

/** Shared GET + error handling for Deezer's search endpoints. */
async function deezerSearch<T>(
  resource: "album" | "artist",
  query: string,
  limit: number,
): Promise<T[]> {
  const url = new URL(`${DEEZER_BASE}/search/${resource}`);
  url.searchParams.set("q", query);
  url.searchParams.set("limit", String(limit));

  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) {
    throw new Error(`Deezer search failed (${res.status})`);
  }

  const body = (await res.json()) as { data?: T[]; error?: { message: string } };
  if (body.error) {
    throw new Error(`Deezer error: ${body.error.message}`);
  }
  return body.data ?? [];
}

export async function deezerSearchAlbums(
  query: string,
  limit = 25,
): Promise<DeezerAlbumHit[]> {
  const data = await deezerSearch<DeezerAlbumRaw>("album", query, limit);
  return data.map((a) => ({
    deezerId: a.id,
    title: a.title,
    artistName: a.artist?.name ?? "",
    coverUrl: a.cover_medium ?? "",
    recordType: a.record_type ?? null,
  }));
}

export async function deezerSearchArtists(
  query: string,
  limit = 25,
): Promise<DeezerArtistHit[]> {
  const data = await deezerSearch<DeezerArtistRaw>("artist", query, limit);
  return data.map((a) => ({
    deezerId: a.id,
    name: a.name,
    pictureUrl: a.picture_medium ?? "",
    nbFan: a.nb_fan ?? null,
  }));
}
