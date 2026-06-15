/**
 * Helpers for building MusicBrainz (Lucene/Solr) search queries.
 *
 * Search itself goes through Deezer (see `src/lib/deezer/client.ts`); the only
 * MB queries left are the precise `field:"value"` lookups the Deezer→MB
 * resolvers use, so all that's needed here is phrase escaping.
 */

/** Escape a string for use inside a Lucene phrase ("...") — only `\` and `"`
 * are special there. Used to build precise `field:"value"` lookups. */
export function escapeLucenePhrase(value: string): string {
  return value.replace(/(["\\])/g, "\\$1");
}
