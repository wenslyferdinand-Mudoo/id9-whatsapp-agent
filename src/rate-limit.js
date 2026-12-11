// Limiteur glissant en mémoire, borné pour éviter une croissance sans fin par numéros uniques.
const MAX_TRACKED_PHONES = 10_000;
const SWEEP_EVERY = 128;

export function createRateLimiter({ max, windowMinutes, now = Date.now, maxTracked = MAX_TRACKED_PHONES, sweepEvery = SWEEP_EVERY }) {
  const hits = new Map();
  let calls = 0;

  const prune = (since) => {
    for (const [phone, timestamps] of hits) {
      const active = timestamps.filter((timestamp) => timestamp > since);
      if (active.length) hits.set(phone, active);
      else hits.delete(phone);
    }
  };

  return (phone) => {
    const current = now();
    const since = current - windowMinutes * 60e3;
    calls += 1;
    if (calls % sweepEvery === 0 || hits.size >= maxTracked) prune(since);

    const previous = hits.get(phone);
    if (!previous && hits.size >= maxTracked) return "drop";

    const timestamps = (previous ?? []).filter((timestamp) => timestamp > since);
    timestamps.push(current);
    hits.set(phone, timestamps);
    return timestamps.length <= max ? "ok" : timestamps.length === max + 1 ? "warn" : "drop";
  };
}
