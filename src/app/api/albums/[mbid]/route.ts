import { NextRequest, NextResponse } from "next/server";
import { getAlbum } from "@/lib/repository/albums";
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
    const album = await getAlbum(parsed.data);
    if (!album) {
      return NextResponse.json({ error: "Album not found" }, { status: 404 });
    }
    return NextResponse.json(album);
  } catch (err) {
    return errorResponse(err);
  }
}
