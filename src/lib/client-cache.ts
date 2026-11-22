/**
 * Tiny in-memory "stale-while-revalidate" cache for dashboard GET requests.
 *
 * Pages unmount on every client navigation, so without this each visit starts
 * empty and shows a spinner while it refetches. With it, a page renders the
 * last response instantly and quietly refreshes in the background.
 *
 * Memory only: a full reload, sign-out or tenant switch (both do a hard
 * navigation) starts clean, so no tenant data is kept around.
 */

const store = new Map<string, unknown>();
const inflight = new Map<string, Promise<Response>>();

/** Last good JSON body for `url`, if this tab has fetched it before. */
export function peekJSON<T>(url: string): T | undefined {
  return store.get(url) as T | undefined;
}

/** True when `url` (or every url given) already has a cached body. */
export function isCached(...urls: string[]): boolean {
  return urls.every((u) => store.has(u));
}

/**
 * GET `url` fresh (no HTTP cache) and remember the JSON body when it succeeds.
 * Concurrent calls for the same url share one request. Returns a Response the
 * caller can `.json()` as usual.
 */
export function cachedFetch(url: string): Promise<Response> {
  const pending = inflight.get(url);
  if (pending) return pending.then((r) => r.clone());

  const p = (async () => {
    const res = await fetch(url, { cache: "no-store" });
    if (res.ok) {
      try {
        store.set(url, await res.clone().json());
      } catch {
        /* not JSON: nothing to cache */
      }
    }
    return res;
  })().finally(() => inflight.delete(url));

  inflight.set(url, p);
  return p.then((r) => r.clone());
}

/** Drop cached bodies whose url starts with `prefix` (all of them when omitted). */
export function invalidateCache(prefix = "") {
  for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.delete(k);
}

/** API data each dashboard page loads first, so hovering its link can warm the cache. */
const PAGE_DATA: Record<string, string[]> = {
  "/dashboard": ["/api/applications?limit=6", "/api/programs", "/api/certificates?type=all", "/api/templates"],
  "/dashboard/certificates": ["/api/certificates?type=all", "/api/setups", "/api/batches"],
  "/dashboard/setups": ["/api/setups", "/api/templates"],
  "/dashboard/designs": ["/api/templates"],
  "/dashboard/templates": ["/api/templates", "/api/assets"],
  "/dashboard/assets": ["/api/assets"],
  "/dashboard/programs": ["/api/programs"],
  "/dashboard/team": ["/api/users"],
  "/dashboard/settings": ["/api/settings"],
};

/** Start loading a page's data before it opens (on hover/focus of its link). Only fetches what isn't cached yet. */
export function warmPage(href: string) {
  for (const url of PAGE_DATA[href] ?? []) {
    if (!store.has(url) && !inflight.has(url)) cachedFetch(url).catch(() => undefined);
  }
}
