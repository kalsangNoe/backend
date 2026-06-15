import { prisma } from "@/lib/db";
import { mbFetch } from "@/lib/musicbrainz/client";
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

export type ArtistSearchHit = ArtistDTO;

export async function searchArtists(
  query: string,
  limit = 25,
): Promise<ArtistSearchHit[]> {
  const data = await mbFetch<MBArtistSearchResult>("artist", { query, limit });
  return (data.artists ?? []).map((a) => mapArtist(a));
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
