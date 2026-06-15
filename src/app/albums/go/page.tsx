import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveAlbumMbid } from "@/lib/repository/albums";

/**
 * Bridge from a Deezer search result to the MusicBrainz-backed album page.
 * Deezer ranks search; MusicBrainz owns metadata — so on selection we resolve
 * the album to its MBID here (one cached MB lookup) and redirect to
 * `/albums/[mbid]`. Reached via `/albums/go?artist=…&title=…`.
 */
export default async function ResolveAlbumPage({
  searchParams,
}: {
  searchParams: Promise<{ artist?: string; title?: string }>;
}) {
  const { artist, title } = await searchParams;
  if (!artist || !title) redirect("/");

  const mbid = await resolveAlbumMbid(artist, title);
  if (mbid) redirect(`/albums/${mbid}`);

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-zinc-500">
        Couldn&apos;t find “{title}” by {artist} in MusicBrainz.
      </p>
      <Link href="/" className="text-sm underline">
        ← Back to search
      </Link>
    </div>
  );
}
