/**
 * Run an idempotent maintenance task (seeding, migrations) at most once per
 * `ttlMs` per key in this server process, instead of on every request.
 * Concurrent callers share the same run; a failed run is retried next time.
 */
const g = globalThis as unknown as { __runOnce?: Map<string, { at: number; p: Promise<void> }> };
const runs = (g.__runOnce ??= new Map());

export function runOnce(key: string, task: () => Promise<void>, ttlMs = 10 * 60_000): Promise<void> {
  const prev = runs.get(key);
  if (prev && Date.now() - prev.at < ttlMs) return prev.p;
  const p = task().catch((err) => {
    runs.delete(key);
    throw err;
  });
  runs.set(key, { at: Date.now(), p });
  return p;
}
