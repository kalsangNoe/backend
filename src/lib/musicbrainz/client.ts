import { env } from "@/lib/env";

const MB_BASE = "https://musicbrainz.org/ws/2";
const USER_AGENT = `Musicbox/0.1.0 ( ${env.MUSICBRAINZ_CONTACT} )`;

// MusicBrainz asks for <= 1 request/second. We space requests slightly more
// than 1s apart to stay safely under the limit.
const MIN_INTERVAL_MS = 1100;
const MAX_RETRIES = 3;

/**
 * Serial throttle: every outbound MB request is chained onto a single promise
 * so they run one at a time, each waiting until >= MIN_INTERVAL_MS has elapsed
 * since the previous one started.
 *
 * NOTE: this limiter is per-process. For horizontally-scaled deploys a shared
 * limiter (e.g. Redis) would be required.
 */
let lastStart = 0;
let queue: Promise<unknown> = Promise.resolve();

function schedule<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastStart + MIN_INTERVAL_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastStart = Date.now();
    return fn();
  });
  // Keep the chain alive even if a request rejects.
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export class MusicBrainzError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "MusicBrainzError";
  }
}

/**
 * Fetch a MusicBrainz ws/2 endpoint as JSON.
 *
 * @param path  e.g. "release-group" or `release-group/${mbid}`
 * @param params query params (fmt=json is added automatically)
 */
export async function mbFetch<T>(
  path: string,
  params: Record<string, string | number | undefined> = {},
): Promise<T> {
  const url = new URL(`${MB_BASE}/${path}`);
  url.searchParams.set("fmt", "json");
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, String(value));
  }

  return schedule(async () => {
    let lastErr: unknown;
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      const res = await fetch(url, {
        headers: {
          "User-Agent": USER_AGENT,
          Accept: "application/json",
        },
      });

      if (res.ok) {
        return (await res.json()) as T;
      }

      // 503 = rate limited / temporarily unavailable → back off and retry.
      if (res.status === 503 && attempt < MAX_RETRIES) {
        await new Promise((r) => setTimeout(r, MIN_INTERVAL_MS * (attempt + 1)));
        lastErr = new MusicBrainzError("MusicBrainz rate limited (503)", 503);
        continue;
      }

      const body = await res.text().catch(() => "");
      throw new MusicBrainzError(
        `MusicBrainz request failed (${res.status}): ${body.slice(0, 200)}`,
        res.status,
      );
    }
    throw lastErr instanceof Error
      ? lastErr
      : new MusicBrainzError("MusicBrainz request failed", 500);
  });
}
