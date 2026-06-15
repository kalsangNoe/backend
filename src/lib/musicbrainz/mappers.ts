import type { MBArtist, MBArtistCreditPart, MBReleaseGroup } from "./types";

/** Build the "Artist A feat. Artist B" display string from an artist-credit. */
export function artistCreditToString(
  credit: MBArtistCreditPart[] | undefined,
): string | null {
  if (!credit || credit.length === 0) return null;
  return credit
    .map((part) => `${part.name}${part.joinphrase ?? ""}`)
    .join("")
    .trim();
}

export interface MappedArtist {
  mbid: string;
  name: string;
  sortName: string | null;
  type: string | null;
  country: string | null;
  disambiguation: string | null;
}

export function mapArtist(artist: MBArtist): MappedArtist {
  return {
    mbid: artist.id,
    name: artist.name,
    sortName: artist["sort-name"] ?? null,
    type: artist.type ?? null,
    country: artist.country ?? null,
    disambiguation: artist.disambiguation || null,
  };
}

export interface MappedAlbum {
  mbid: string;
  title: string;
  primaryType: string | null;
  secondaryTypes: string[];
  firstReleaseDate: string | null;
  artistCreditName: string | null;
  /** Mapped artists referenced by the release-group's artist-credit, in order. */
  artists: { artist: MappedArtist; joinPhrase: string | null }[];
}

export function mapReleaseGroup(rg: MBReleaseGroup): MappedAlbum {
  const credit = rg["artist-credit"] ?? [];
  return {
    mbid: rg.id,
    title: rg.title,
    primaryType: rg["primary-type"] ?? null,
    secondaryTypes: rg["secondary-types"] ?? [],
    firstReleaseDate: rg["first-release-date"] || null,
    artistCreditName: artistCreditToString(credit),
    artists: credit.map((part) => ({
      artist: mapArtist(part.artist),
      joinPhrase: part.joinphrase || null,
    })),
  };
}
