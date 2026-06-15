import Link from "next/link";
import { searchAlbums } from "@/lib/repository/albums";
import { searchArtists } from "@/lib/repository/artists";

type SearchType = "album" | "artist";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const { q, type: rawType } = await searchParams;
  const type: SearchType = rawType === "artist" ? "artist" : "album";
  const query = q?.trim() ?? "";

  const albums = query && type === "album" ? await searchAlbums(query, 24) : [];
  const artists = query && type === "artist" ? await searchArtists(query, 24) : [];

  return (
    <div className="flex flex-col gap-8">
      <form action="/" className="flex flex-col gap-3 sm:flex-row">
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search albums or artists…"
          autoFocus
          className="flex-1 rounded-md border border-zinc-300 bg-white px-4 py-2 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
        />
        <select
          name="type"
          defaultValue={type}
          className="rounded-md border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        >
          <option value="album">Albums</option>
          <option value="artist">Artists</option>
        </select>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-5 py-2 font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
        >
          Search
        </button>
      </form>

      {!query && (
        <p className="text-zinc-500">
          Search MusicBrainz for an album or artist to get started.
        </p>
      )}

      {query && type === "album" && (
        <ResultsGrid empty={albums.length === 0}>
          {albums.map((a) => (
            <Link
              key={a.mbid}
              href={`/albums/${a.mbid}`}
              className="group flex flex-col gap-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={a.coverArtThumbUrl}
                alt=""
                loading="lazy"
                className="aspect-square w-full rounded-md bg-zinc-200 object-cover dark:bg-zinc-800"
              />
              <div>
                <p className="line-clamp-1 font-medium group-hover:underline">
                  {a.title}
                </p>
                <p className="line-clamp-1 text-sm text-zinc-500">
                  {a.artistCreditName}
                  {a.firstReleaseDate ? ` · ${a.firstReleaseDate.slice(0, 4)}` : ""}
                </p>
              </div>
            </Link>
          ))}
        </ResultsGrid>
      )}

      {query && type === "artist" && (
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {artists.length === 0 && <Empty />}
          {artists.map((a) => (
            <li key={a.mbid}>
              <Link
                href={`/artists/${a.mbid}`}
                className="flex flex-col py-3 hover:underline"
              >
                <span className="font-medium">{a.name}</span>
                <span className="text-sm text-zinc-500">
                  {[a.type, a.disambiguation, a.country]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ResultsGrid({
  children,
  empty,
}: {
  children: React.ReactNode;
  empty: boolean;
}) {
  if (empty) return <Empty />;
  return (
    <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4">
      {children}
    </div>
  );
}

function Empty() {
  return <p className="text-zinc-500">No results found.</p>;
}
