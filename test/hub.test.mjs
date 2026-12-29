import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cached } from '../lib/cache.mjs';
import { amsterdamToMs, deriveNow } from '../lib/now.mjs';
import { buildIndex, search } from '../public/search.js';

const chart = JSON.parse(await readFile(new URL('../data/top2000-2026.json', import.meta.url)));
const at = amsterdamToMs('2026-12-29 12:38:00');
const play = (pos, from, until, slug = chart.slug) => ({
  song: 'S', artist: 'A', from, until, radioTracks: null,
  cmsChartEditionPositions: pos && { position: String(pos), cmsChartEditions: { slug } },
});
const info = (...plays) => ({ radioTrackPlays: { data: plays } });
const cur = ['2026-12-29 12:36:14', '2026-12-29 12:39:42'];

test('tijden zijn Nederlandse tijd, winter en zomer', () => {
  assert.equal(amsterdamToMs('2027-01-01 00:00:00'), Date.parse('2027-01-01T00:00:00+01:00'));
  assert.equal(amsterdamToMs('2026-07-01 12:00:00'), Date.parse('2026-07-01T12:00:00+02:00'));
});
test('nu spelend met positie 2026 en 2025 en de volgende vijf', () => {
  const r = deriveNow(info(play(653, ...cur)), chart, at);
  assert.equal(r.current.title, 'Hier Kom Ik Weg');
  assert.deepEqual([r.current.pos, r.current.prev, r.playing], [653, 619, true]);
  assert.deepEqual(r.next.map((t) => t.pos), [652, 651, 650, 649, 648]);
});
test('nummer buiten de lijst krijgt geen positie, wachtrij loopt door', () => {
  const r = deriveNow(info(play(null, ...cur), play(654, '2026-12-29 12:31:52', '2026-12-29 12:36:00')), chart, at);
  assert.deepEqual([r.current.title, r.current.pos, r.next[0].pos], ['S', null, 653]);
  assert.equal(deriveNow(info(play(5, ...cur, 'andere-lijst')), chart, at).current.pos, null);
});
test('einde van de lijst en stilte', () => {
  assert.deepEqual(deriveNow(info(play(3, ...cur)), chart, at).next.map((t) => t.pos), [2, 1]);
  const r = deriveNow(info(play(1, ...cur)), chart, at + 3_600_000);
  assert.deepEqual([r.next.length, r.finished, r.playing], [0, true, false]);
  assert.equal(deriveNow(info(), chart, at).current, null);
});
test('cache: één aanvraag tegelijk, oude waarde bij fout', async () => {
  let t = 0, n = 0, fail = false;
  const get = cached(async () => { n++; if (fail) throw new Error('x'); return n; }, 100, { retryMs: 50, now: () => t });
  await Promise.all([get(), get()]);
  assert.equal(n, 1);
  t = 200; fail = true;
  assert.deepEqual(await get(), { value: 1, at: 0, stale: true });
  t = 220; await get(); assert.equal(n, 2);
  t = 300; fail = false;
  assert.equal((await get()).stale, false);
});
test('zoeken: alle noteringen per artiest, zonder accenten', () => {
  const ix = buildIndex(chart.tracks);
  const queen = search(ix, 'queen').artists[0];
  assert.equal(queen.name, 'Queen');
  assert.equal(queen.tracks.length, chart.tracks.filter((t) => t.artist === 'Queen').length);
  assert.ok(search(ix, 'becaud').artists.some((a) => a.name === 'Gilbert Bécaud'));
  assert.ok(search(ix, 'hotel california').tracks.some((t) => t.pos === chart.tracks.find((x) => x.title === 'Hotel California').pos));
  assert.ok(search(ix, 'eagles hotel').tracks.length === 1);
  assert.deepEqual(search(ix, 'zzzz'), { artists: [], tracks: [] });
});
