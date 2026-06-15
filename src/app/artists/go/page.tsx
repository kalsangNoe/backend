import Link from "next/link";
import { redirect } from "next/navigation";
import { resolveArtistMbid } from "@/lib/repository/artists";

/**
 * Bridge from a Deezer artist search result to the MusicBrainz-backed artist
 * page. Deezer ranks search; MusicBrainz owns metadata — so on selection we
 * resolve the artist to its MBID here and redirect to `/artists/[mbid]`.
 * Reached via `/artists/go?name=…`.
 */
export default async function ResolveArtistPage({
  searchParams,
}: {
  searchParams: Promise<{ name?: string }>;
}) {
  const { name } = await searchParams;
  if (!name) redirect("/");

  const mbid = await resolveArtistMbid(name);
  if (mbid) redirect(`/artists/${mbid}`);

  return (
    <div className="flex flex-col items-start gap-3">
      <p className="text-zinc-500">Couldn&apos;t find “{name}” in MusicBrainz.</p>
      <Link href="/" className="text-sm underline">
        ← Back to search
      </Link>
    </div>
  );
}
