import { prisma } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { mbFetch } from "@/lib/musicbrainz/client";
import { escapeLucenePhrase } from "@/lib/musicbrainz/query";
import { mapReleaseGroup, type MappedAlbum } from "@/lib/musicbrainz/mappers";
import type {
  MBReleaseGroup,
  MBReleaseGroupSearchResult,
} from "@/lib/musicbrainz/types";
import { coverArtFrontUrl, coverArtThumbUrl } from "@/lib/coverart";

/** Refetch a cached album from MusicBrainz if older than this. */
const CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days

export interface AlbumDTO {
  mbid: string;
  title: string;
  primaryType: string | null;
  secondaryTypes: string[];
  firstReleaseDate: string | null;
  artistCreditName: string | null;
  coverArtUrl: string | null;
  coverArtThumbUrl: string | null;
  artists: { mbid: string; name: string }[];
}

/**
 * Resolve a Deezer search result (artist + album title) to a MusicBrainz
 * release-group MBID. Search ranking is Deezer's job; this just maps the chosen
 * album onto MB so the rest of the app stays keyed by MBID.
 *
 * We match the exact artist + title as Lucene phrases (stripping parenthetical
 * suffixes like "(Remastered)" that Deezer adds), then pick the release-group
 * with the most releases — the canonical edition rather than a single/reissue.
 * Returns null if nothing matches.
 */
export async function resolveAlbumMbid(
  artistName: string,
  title: string,
): Promise<string | null> {
  // Drop trailing qualifiers Deezer appends, e.g. "Bad (Remastered)" → "Bad".
  const cleanTitle = title.replace(/\s*[([].*?[)\]]\s*/g, " ").trim() || title;
  const query =
    `artist:"${escapeLucenePhrase(artistName)}" ` +
    `AND releasegroup:"${escapeLucenePhrase(cleanTitle)}"`;

  try {
    const data = await mbFetch<MBReleaseGroupSearchResult>("release-group", {
      query,
      limit: 25,
    });
    const best = (data["release-groups"] ?? [])
      .slice()
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || (b.score ?? 0) - (a.score ?? 0))[0];
    return best?.id ?? null;
  } catch {
    return null;
  }
}

/**
 * Get a single album by MBID using cache-on-reference: serve from Postgres when
 * present and fresh, otherwise fetch from MusicBrainz, persist, and return.
 */
export async function getAlbum(mbid: string): Promise<AlbumDTO | null> {
  const cached = await prisma.album.findUnique({
    where: { mbid },
    include: { artists: { include: { artist: true }, orderBy: { position: "asc" } } },
  });

  if (cached && Date.now() - cached.cachedAt.getTime() < CACHE_TTL_MS) {
    return toDTO(cached);
  }

  const rg = await mbFetch<MBReleaseGroup>(`release-group/${mbid}`, {
    inc: "artists+releases+genres+tags",
  }).catch((err) => {
    // Fall back to stale cache if MB is unavailable but we have something.
    if (cached) return null;
    throw err;
  });

  if (!rg) return cached ? toDTO(cached) : null;

  const saved = await persistAlbum(mapReleaseGroup(rg), rg);
  return saved;
}

/** Upsert an album, its artists, and the join rows in a single transaction. */
async function persistAlbum(
  mapped: MappedAlbum,
  raw: MBReleaseGroup,
): Promise<AlbumDTO> {
  const coverArtUrl = coverArtFrontUrl(mapped.mbid);
  const coverArtThumb = coverArtThumbUrl(mapped.mbid, 500);

  const result = await prisma.$transaction(async (tx) => {
    const album = await tx.album.upsert({
      where: { mbid: mapped.mbid },
      create: {
        mbid: mapped.mbid,
        title: mapped.title,
        primaryType: mapped.primaryType,
        secondaryTypes: mapped.secondaryTypes,
        firstReleaseDate: mapped.firstReleaseDate,
        artistCreditName: mapped.artistCreditName,
        coverArtUrl,
        coverArtThumbUrl: coverArtThumb,
        raw: raw as object,
      },
      update: {
        title: mapped.title,
        primaryType: mapped.primaryType,
        secondaryTypes: mapped.secondaryTypes,
        firstReleaseDate: mapped.firstReleaseDate,
        artistCreditName: mapped.artistCreditName,
        coverArtUrl,
        coverArtThumbUrl: coverArtThumb,
        raw: raw as object,
      },
    });

    // Reset and rebuild the artist join so credit order stays accurate.
    await tx.albumArtist.deleteMany({ where: { albumId: album.id } });

    for (let i = 0; i < mapped.artists.length; i++) {
      const { artist, joinPhrase } = mapped.artists[i];
      const savedArtist = await tx.artist.upsert({
        where: { mbid: artist.mbid },
        create: {
          mbid: artist.mbid,
          name: artist.name,
          sortName: artist.sortName,
          type: artist.type,
          country: artist.country,
          disambiguation: artist.disambiguation,
          raw: artist as object,
        },
        update: {
          name: artist.name,
          sortName: artist.sortName,
          type: artist.type,
          country: artist.country,
          disambiguation: artist.disambiguation,
        },
      });
      await tx.albumArtist.create({
        data: {
          albumId: album.id,
          artistId: savedArtist.id,
          position: i,
          joinPhrase,
        },
      });
    }

    return tx.album.findUniqueOrThrow({
      where: { id: album.id },
      include: {
        artists: { include: { artist: true }, orderBy: { position: "asc" } },
      },
    });
  });

  return toDTO(result);
}

type AlbumWithArtists = Prisma.AlbumGetPayload<{
  include: { artists: { include: { artist: true } } };
}>;

function toDTO(album: AlbumWithArtists): AlbumDTO {
  return {
    mbid: album.mbid,
    title: album.title,
    primaryType: album.primaryType,
    secondaryTypes: album.secondaryTypes,
    firstReleaseDate: album.firstReleaseDate,
    artistCreditName: album.artistCreditName,
    coverArtUrl: album.coverArtUrl,
    coverArtThumbUrl: album.coverArtThumbUrl,
    artists: album.artists.map((a) => ({
      mbid: a.artist.mbid,
      name: a.artist.name,
    })),
  };
}
