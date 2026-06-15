import { NextResponse } from "next/server";
import { z } from "zod";
import { MusicBrainzError } from "@/lib/musicbrainz/client";

/** MusicBrainz IDs are UUIDs. */
export const mbidSchema = z.string().uuid("invalid MBID");

/** Map thrown errors to a sensible JSON HTTP response. */
export function errorResponse(err: unknown): NextResponse {
  if (err instanceof MusicBrainzError) {
    return NextResponse.json(
      { error: err.message },
      { status: err.status === 503 ? 503 : 502 },
    );
  }
  console.error("API error", err);
  return NextResponse.json({ error: "Internal error" }, { status: 500 });
}
