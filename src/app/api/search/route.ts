import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { searchAlbums } from "@/lib/repository/albums";
import { searchArtists } from "@/lib/repository/artists";
import { errorResponse } from "@/lib/api";

const querySchema = z.object({
  q: z.string().trim().min(1, "query 'q' is required"),
  type: z.enum(["album", "artist"]).default("album"),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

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

  const { q, type, limit } = parsed.data;

  try {
    const results =
      type === "album"
        ? await searchAlbums(q, limit)
        : await searchArtists(q, limit);
    return NextResponse.json({ type, query: q, results });
  } catch (err) {
    return errorResponse(err);
  }
}
