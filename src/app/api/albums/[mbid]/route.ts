import { NextRequest, NextResponse } from "next/server";
import { getAlbum } from "@/lib/repository/albums";
import { errorResponse, mbidSchema } from "@/lib/api";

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
