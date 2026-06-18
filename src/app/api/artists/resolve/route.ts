import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveArtistMbid } from "@/lib/repository/artists";
import { errorResponse } from "@/lib/api";

// Cold resolves chain throttled (~1.1s) MusicBrainz calls; raise the function
// timeout above the platform default so they aren't cut off on a cache miss.
export const maxDuration = 30;

const querySchema = z.object({
  name: z.string().trim().min(1, "query 'name' is required"),
});

/**
 * Resolve a Deezer artist (by name) to a MusicBrainz artist MBID. Replaces the
 * old `/artists/go` redirect page: clients call this to turn a search result
 * into an MBID, then fetch `/api/artists/[mbid]`.
 * `GET /api/artists/resolve?name=`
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

  const { name } = parsed.data;

  try {
    const mbid = await resolveArtistMbid(name);
    if (!mbid) {
      return NextResponse.json(
        { error: "No matching artist found in MusicBrainz" },
        { status: 404 },
      );
    }
    return NextResponse.json({ mbid });
  } catch (err) {
    return errorResponse(err);
  }
}
