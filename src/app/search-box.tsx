"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type SearchType = "album" | "artist";

interface AlbumHit {
  deezerId: number;
  title: string;
  artistName: string;
  coverUrl: string;
}

interface ArtistHit {
  deezerId: number;
  name: string;
  pictureUrl: string;
  nbFan: number | null;
}

type Hit = AlbumHit | ArtistHit;

const DEBOUNCE_MS = 300;
const MIN_CHARS = 2;
const SUGGEST_LIMIT = 8;

export function SearchBox({
  initialQuery,
  initialType,
}: {
  initialQuery: string;
  initialType: SearchType;
}) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [type, setType] = useState<SearchType>(initialType);
  const [hits, setHits] = useState<Hit[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const rootRef = useRef<HTMLDivElement>(null);

  // Debounced, abortable suggestion fetch. Only the latest keystroke survives:
  // changing query/type clears the pending timer and aborts the in-flight call,
  // so stale responses can never overwrite newer ones.
  useEffect(() => {
    const q = query.trim();
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      if (q.length < MIN_CHARS) {
        setHits([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(q)}&type=${type}&limit=${SUGGEST_LIMIT}`,
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error(`search failed (${res.status})`);
        const data = (await res.json()) as { results: Hit[] };
        setHits(data.results ?? []);
        setActive(-1);
        setOpen(true);
      } catch (err) {
        if ((err as Error).name !== "AbortError") setHits([]);
      } finally {
        setLoading(false);
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, type]);

  // Close the dropdown on outside click.
  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  function goToHit(hit: Hit) {
    setOpen(false);
    if (type === "album") {
      // Albums come from Deezer (no MBID yet); the resolver page maps the
      // chosen artist+title onto a MusicBrainz release-group.
      const a = hit as AlbumHit;
      router.push(
        `/albums/go?artist=${encodeURIComponent(a.artistName)}&title=${encodeURIComponent(a.title)}`,
      );
    } else {
      // Artists also come from Deezer; resolve the chosen name to a
      // MusicBrainz artist.
      router.push(`/artists/go?name=${encodeURIComponent((hit as ArtistHit).name)}`);
    }
  }

  function submitFullSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setOpen(false);
    router.push(`/?q=${encodeURIComponent(q)}&type=${type}`);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open || hits.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % hits.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + hits.length) % hits.length);
    } else if (e.key === "Enter" && active >= 0) {
      e.preventDefault();
      goToHit(hits[active]);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  const showDropdown = open && query.trim().length >= MIN_CHARS;

  return (
    <form
      onSubmit={submitFullSearch}
      className="flex flex-col gap-3 sm:flex-row"
      role="search"
    >
      <div ref={rootRef} className="relative flex-1">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => hits.length > 0 && setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder="Search albums or artists…"
          autoFocus
          autoComplete="off"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls="search-suggestions"
          aria-activedescendant={active >= 0 ? `suggestion-${active}` : undefined}
          className="w-full rounded-md border border-zinc-300 bg-white px-4 py-2 outline-none focus:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900"
        />

        {showDropdown && (
          <ul
            id="search-suggestions"
            role="listbox"
            className="absolute z-10 mt-1 max-h-96 w-full overflow-auto rounded-md border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
          >
            {loading && hits.length === 0 && (
              <li className="px-3 py-2 text-sm text-zinc-500">Searching…</li>
            )}
            {!loading && hits.length === 0 && (
              <li className="px-3 py-2 text-sm text-zinc-500">No matches.</li>
            )}
            {hits.map((hit, i) => (
              <li
                key={hit.deezerId}
                id={`suggestion-${i}`}
                role="option"
                aria-selected={i === active}
              >
                <button
                  type="button"
                  // Use mousedown so selection fires before the input blur.
                  onMouseDown={(e) => {
                    e.preventDefault();
                    goToHit(hit);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left ${
                    i === active ? "bg-zinc-100 dark:bg-zinc-800" : ""
                  }`}
                >
                  {type === "album" ? (
                    <AlbumRow hit={hit as AlbumHit} />
                  ) : (
                    <ArtistRow hit={hit as ArtistHit} />
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <select
        value={type}
        onChange={(e) => setType(e.target.value as SearchType)}
        className="rounded-md border border-zinc-300 bg-white px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
        aria-label="Search type"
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
  );
}

function AlbumRow({ hit }: { hit: AlbumHit }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={hit.coverUrl}
        alt=""
        loading="lazy"
        className="h-10 w-10 shrink-0 rounded bg-zinc-200 object-cover dark:bg-zinc-800"
      />
      <span className="min-w-0">
        <span className="block truncate font-medium">{hit.title}</span>
        <span className="block truncate text-sm text-zinc-500">{hit.artistName}</span>
      </span>
    </>
  );
}

function ArtistRow({ hit }: { hit: ArtistHit }) {
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={hit.pictureUrl}
        alt=""
        loading="lazy"
        className="h-10 w-10 shrink-0 rounded-full bg-zinc-200 object-cover dark:bg-zinc-800"
      />
      <span className="min-w-0">
        <span className="block truncate font-medium">{hit.name}</span>
        {hit.nbFan != null && (
          <span className="block truncate text-sm text-zinc-500">
            {hit.nbFan.toLocaleString()} fans
          </span>
        )}
      </span>
    </>
  );
}
