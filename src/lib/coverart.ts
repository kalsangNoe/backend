/**
 * Cover Art Archive (CAA) helpers.
 *
 * CAA serves cover art keyed by MusicBrainz release-group / release MBIDs. The
 * `front` endpoint 302-redirects to the actual image, and sized thumbnails are
 * available as `front-250`, `front-500`, `front-1200`. We store the constructed
 * URLs on the cached Album rather than proxying image bytes.
 */
const CAA_BASE = "https://coverartarchive.org";

export type CoverArtThumbSize = 250 | 500 | 1200;

export function coverArtFrontUrl(releaseGroupMbid: string): string {
  return `${CAA_BASE}/release-group/${releaseGroupMbid}/front`;
}

export function coverArtThumbUrl(
  releaseGroupMbid: string,
  size: CoverArtThumbSize = 500,
): string {
  return `${CAA_BASE}/release-group/${releaseGroupMbid}/front-${size}`;
}

/**
 * Whether a release-group has front cover art available. CAA returns 200/307
 * when art exists and 404 when it does not. Used to avoid storing dead URLs.
 */
export async function hasCoverArt(releaseGroupMbid: string): Promise<boolean> {
  try {
    const res = await fetch(coverArtFrontUrl(releaseGroupMbid), {
      method: "HEAD",
      redirect: "manual",
    });
    return res.status === 200 || res.status === 307 || res.status === 302;
  } catch {
    return false;
  }
}
