/**
 * Minimal TypeScript shapes for the MusicBrainz web service (ws/2) JSON
 * responses we consume. These cover only the fields Musicbox reads — MB
 * payloads contain much more, preserved verbatim in the `raw` DB column.
 */

export interface MBArtistCreditPart {
  name: string; // credited name (may differ from artist.name)
  joinphrase?: string;
  artist: MBArtist;
}

export interface MBArtist {
  id: string; // MBID
  name: string;
  "sort-name"?: string;
  type?: string | null;
  country?: string | null;
  disambiguation?: string;
}

export interface MBReleaseGroup {
  id: string; // MBID
  title: string;
  "primary-type"?: string | null;
  "secondary-types"?: string[];
  "first-release-date"?: string;
  "artist-credit"?: MBArtistCreditPart[];
  disambiguation?: string;
}

export interface MBReleaseGroupSearchResult {
  created: string;
  count: number;
  offset: number;
  "release-groups": (MBReleaseGroup & { score?: number })[];
}

export interface MBArtistSearchResult {
  created: string;
  count: number;
  offset: number;
  artists: (MBArtist & { score?: number })[];
}

/** Artist lookup with `inc=release-groups`. */
export interface MBArtistDetail extends MBArtist {
  "release-groups"?: MBReleaseGroup[];
}
