import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveAlbumMbid } from "@/lib/repository/albums";
import { errorResponse } from "@/lib/api";

// Cold resolves chain throttled (~1.1s) MusicBrainz calls; raise the function
// timeout above the platform default so they aren't cut off on a cache miss.
export const maxDuration = 30;

const querySchema = z.object({
  artist: z.string().trim().min(1, "query 'artist' is required"),
  title: z.string().trim().min(1, "query 'title' is required"),
});

/**
 * Resolve a Deezer album (artist + title) to a MusicBrainz release-group MBID.
 * Replaces the old `/albums/go` redirect page: clients call this to turn a
 * search result into an MBID, then fetch `/api/albums/[mbid]`.
 * `GET /api/albums/resolve?artist=&title=`
 */
export async function GET(req: NextRequest) {
  const parsed = querySchema.safeParse(
    Object.fromEntries(req.nextUrl.searchParams),
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid query", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const { artist, title } = parsed.data;

  try {
    const mbid = await resolveAlbumMbid(artist, title);
    if (!mbid) {
      return NextResponse.json(
        { error: "No matching album found in MusicBrainz" },
        { status: 404 },
      );
    }
    return NextResponse.json({ mbid });
  } catch (err) {
    return errorResponse(err);
  }
}
