// Haalt de officiële lijst van nporadio2.nl op en schrijft data/top2000-2026.json.
// Controleert streng en schrijft niets als er iets niet klopt: er wordt nooit data aangevuld.
import { writeFile } from 'node:fs/promises';

const BASE = 'https://www.nporadio2.nl/api/charts/';
const SLUG = 'npo-radio-2-top-2000-van-2026-12-25';
const SLUG_PREV = 'npo-radio-2-top-2000-van-2025-12-25';

async function chart(slug) {
  const r = await fetch(BASE + slug, { signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`${slug}: HTTP ${r.status}`);
  return r.json();
}
const assert = (ok, msg) => { if (!ok) throw new Error('Controle mislukt: ' + msg); };

const [now, prev] = await Promise.all([chart(SLUG), chart(SLUG_PREV)]);
const tracks = now.positions
  .map(({ position, track, broadcastTime }) => ({
    pos: position.current,
    prev: position.previous || null, // 0 = stond niet in de lijst van 2025
    title: track.title,
    artist: track.artist,
    cover: track.coverUrl || null,
    planned: broadcastTime || null,
  }))
  .sort((a, b) => a.pos - b.pos);

assert(tracks.length === 2000, `2000 nummers verwacht, ${tracks.length} gekregen`);
assert(tracks.every((t, i) => t.pos === i + 1), 'posities 1 t/m 2000 sluiten niet aan');
assert(tracks.every((t) => t.title && t.artist), 'titel of artiest ontbreekt');
const prevs = tracks.filter((t) => t.prev).map((t) => t.prev);
assert(new Set(prevs).size === prevs.length, 'dubbele posities 2025');

// Kruiscontrole: staat op die plek in de lijst van 2025 ook echt dezelfde artiest of titel?
const norm = (s) => s.normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
const old = new Map(prev.positions.map((p) => [p.position.current, p.track]));
const wrong = tracks.filter((t) => {
  const o = t.prev && old.get(t.prev);
  return t.prev && !(o && (norm(o.title) === norm(t.title) || norm(o.artist) === norm(t.artist)));
});
for (const t of wrong) console.warn(`Let op: #${t.pos} ${t.artist} - ${t.title}, 2025 #${t.prev} heet anders`);
assert(wrong.length <= 5, `${wrong.length} posities 2025 wijken af van de lijst van 2025`);

const out = new URL('../data/top2000-2026.json', import.meta.url);
await writeFile(out, JSON.stringify({
  source: BASE + SLUG,
  slug: SLUG,
  excel: now.downloadUrls?.excelUrl ?? null,
  fetchedAt: new Date().toISOString(),
  tracks,
}).replaceAll('{"pos"', '\n{"pos"') + '\n');
console.log(`${tracks.length} nummers geschreven, ${tracks.length - prevs.length} nieuw ten opzichte van 2025`);
