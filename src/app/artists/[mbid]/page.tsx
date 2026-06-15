import { notFound } from "next/navigation";
import { getArtist } from "@/lib/repository/artists";

export default async function ArtistPage({
  params,
}: {
  params: Promise<{ mbid: string }>;
}) {
  const { mbid } = await params;
  const artist = await getArtist(mbid);
  if (!artist) notFound();

  const meta = [artist.type, artist.country].filter(Boolean).join(" · ");

  return (
    <article className="flex flex-col gap-3">
      <h1 className="text-3xl font-semibold tracking-tight">{artist.name}</h1>
      {artist.disambiguation && (
        <p className="text-zinc-500">{artist.disambiguation}</p>
      )}
      {meta && <p className="text-sm text-zinc-500">{meta}</p>}
    </article>
  );
}
