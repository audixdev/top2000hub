export const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/['’`.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function buildIndex(tracks) {
  const artists = new Map();
  for (const t of tracks) {
    t.fTitle = fold(t.title);
    t.fArtist = fold(t.artist);
    t.fAll = t.fArtist + ' ' + t.fTitle;
    if (!artists.has(t.fArtist)) artists.set(t.fArtist, { name: t.artist, key: t.fArtist, tracks: [] });
    artists.get(t.fArtist).tracks.push(t);
  }
  return { tracks, artists: [...artists.values()] };
}

// Artiesten die matchen (met al hun noteringen) en daarnaast losse nummers op titel.
export function search(index, query) {
  const q = fold(query);
  if (!q) return { artists: [], tracks: [] };
  const words = q.split(' ');
  const rank = (a) => (a.key === q ? 0 : a.key.startsWith(q + ' ') ? 1 : (' ' + a.key + ' ').includes(` ${q} `) ? 2 : 3);
  const artists = index.artists
    .filter((a) => words.every((w) => a.key.includes(w)))
    .sort((a, b) => rank(a) - rank(b) || b.tracks.length - a.tracks.length || a.tracks[0].pos - b.tracks[0].pos);
  const shown = new Set(artists.map((a) => a.key));
  const tracks = index.tracks.filter((t) => !shown.has(t.fArtist) && words.every((w) => t.fAll.includes(w)));
  return { artists, tracks };
}
