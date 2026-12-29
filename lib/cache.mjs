// Cache met één gelijktijdige aanvraag. Bij een fout blijft de laatste goede waarde staan
// en wordt de bron pas na retryMs opnieuw geprobeerd.
export function cached(load, ttlMs, { retryMs = 5_000, now = Date.now } = {}) {
  let value, at = 0, nextTry = 0, error = null, pending = null;
  return async function get({ maxAge = ttlMs } = {}) {
    const t = now();
    const has = value !== undefined;
    if (has && !error && t - at < maxAge) return { value, at, stale: false };
    if (t < nextTry) {
      if (has) return { value, at, stale: true };
      throw error;
    }
    pending ??= (async () => {
      try {
        value = await load();
        at = now();
        error = null;
      } catch (e) {
        error = e;
        nextTry = now() + retryMs;
      } finally {
        pending = null;
      }
    })();
    await pending;
    if (!error) return { value, at, stale: false };
    if (value !== undefined) return { value, at, stale: true };
    throw error;
  };
}
