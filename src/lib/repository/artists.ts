import { prisma } from "@/lib/db";
import { mbFetch } from "@/lib/musicbrainz/client";
import { escapeLucenePhrase } from "@/lib/musicbrainz/query";
import { mapArtist } from "@/lib/musicbrainz/mappers";
import type {
  MBArtistDetail,
  MBArtistSearchResult,
} from "@/lib/musicbrainz/types";

const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export interface ArtistDTO {
  mbid: string;
  name: string;
  sortName: string | null;
  type: string | null;
  country: string | null;
  disambiguation: string | null;
}

/**
 * Resolve a Deezer artist (by name) to a MusicBrainz artist MBID. Like albums,
 * Deezer ranks the search; this maps the chosen artist onto MB so the rest of
 * the app stays keyed by MBID. Matches the exact name as a Lucene phrase and
 * takes MB's top (highest-scoring) hit. Returns null if nothing matches.
 */
export async function resolveArtistMbid(name: string): Promise<string | null> {
  try {
    const data = await mbFetch<MBArtistSearchResult>("artist", {
      query: `artist:"${escapeLucenePhrase(name)}"`,
      limit: 25,
    });
    const best = (data.artists ?? [])
      .slice()
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
    return best?.id ?? null;
  } catch {
    return null;
  }
}

/** Get an artist by MBID using cache-on-reference. */
export async function getArtist(mbid: string): Promise<ArtistDTO | null> {
  const cached = await prisma.artist.findUnique({ where: { mbid } });
  if (cached && Date.now() - cached.cachedAt.getTime() < CACHE_TTL_MS) {
    return toDTO(cached);
  }

  const raw = await mbFetch<MBArtistDetail>(`artist/${mbid}`, {
    inc: "release-groups",
  }).catch((err) => {
    if (cached) return null;
    throw err;
  });

  if (!raw) return cached ? toDTO(cached) : null;

  const mapped = mapArtist(raw);
  const saved = await prisma.artist.upsert({
    where: { mbid: mapped.mbid },
    create: { ...mapped, raw: raw as object },
    update: { ...mapped, raw: raw as object },
  });
  return toDTO(saved);
}

function toDTO(artist: {
  mbid: string;
  name: string;
  sortName: string | null;
  type: string | null;
  country: string | null;
  disambiguation: string | null;
}): ArtistDTO {
  return {
    mbid: artist.mbid,
    name: artist.name,
    sortName: artist.sortName,
    type: artist.type,
    country: artist.country,
    disambiguation: artist.disambiguation,
  };
}
