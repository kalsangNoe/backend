import Link from "next/link";
import { notFound } from "next/navigation";
import { getAlbum } from "@/lib/repository/albums";

export default async function AlbumPage({
  params,
}: {
  params: Promise<{ mbid: string }>;
}) {
  const { mbid } = await params;
  const album = await getAlbum(mbid);
  if (!album) notFound();

  const year = album.firstReleaseDate?.slice(0, 4);
  const types = [album.primaryType, ...album.secondaryTypes].filter(Boolean);

  return (
    <article className="flex flex-col gap-6 sm:flex-row sm:gap-8">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={album.coverArtUrl ?? album.coverArtThumbUrl ?? ""}
        alt=""
        className="aspect-square w-full max-w-xs rounded-lg bg-zinc-200 object-cover dark:bg-zinc-800"
      />
      <div className="flex flex-col gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">{album.title}</h1>
        <p className="text-lg text-zinc-600 dark:text-zinc-400">
          {album.artists.length > 0 ? (
            album.artists.map((a, i) => (
              <span key={a.mbid}>
                {i > 0 && ", "}
                <Link href={`/artists/${a.mbid}`} className="hover:underline">
                  {a.name}
                </Link>
              </span>
            ))
          ) : (
            album.artistCreditName
          )}
        </p>
        <dl className="flex flex-col gap-1 text-sm text-zinc-500">
          {year && (
            <div className="flex gap-2">
              <dt className="font-medium text-zinc-700 dark:text-zinc-300">Released</dt>
              <dd>{year}</dd>
            </div>
          )}
          {types.length > 0 && (
            <div className="flex gap-2">
              <dt className="font-medium text-zinc-700 dark:text-zinc-300">Type</dt>
              <dd>{types.join(" · ")}</dd>
            </div>
          )}
        </dl>
      </div>
    </article>
  );
}
