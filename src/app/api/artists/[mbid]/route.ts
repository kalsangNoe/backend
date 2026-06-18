import { NextRequest, NextResponse } from "next/server";
import { getArtist } from "@/lib/repository/artists";
import { errorResponse, mbidSchema } from "@/lib/api";

// A cache miss chains throttled (~1.1s) MusicBrainz calls; raise the function
// timeout above the platform default so the first lookup isn't cut off.
export const maxDuration = 30;

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ mbid: string }> },
) {
  const { mbid } = await params;
  const parsed = mbidSchema.safeParse(mbid);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid MBID" }, { status: 400 });
  }

  try {
    const artist = await getArtist(parsed.data);
    if (!artist) {
      return NextResponse.json({ error: "Artist not found" }, { status: 404 });
    }
    return NextResponse.json(artist);
  } catch (err) {
    return errorResponse(err);
  }
}
