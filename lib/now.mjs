// De bron geeft lokale Nederlandse tijd zonder zone ("2026-12-29 12:36:14").
export function amsterdamToMs(s) {
  const asUtc = Date.parse(s.replace(' ', 'T') + 'Z');
  const zone = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' })
    .formatToParts(asUtc).find((p) => p.type === 'timeZoneName').value;
  const [, sign, h, m] = zone.match(/([+-])(\d\d):(\d\d)/) ?? [null, '+', '00', '00'];
  return asUtc - (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m)) * 60_000;
}

const GRACE_MS = 45_000; // de bron loopt zelf tot zo'n 30 s achter

export function deriveNow(info, chart, nowMs) {
  const plays = info.radioTrackPlays.data
    .map((p) => {
      const cp = p.cmsChartEditionPositions;
      const pos = cp?.cmsChartEditions?.slug === chart.slug ? Number(cp.position) : null;
      const listed = pos ? chart.tracks[pos - 1] : null;
      return {
        title: listed?.title ?? p.song,
        artist: listed?.artist ?? p.artist,
        cover: p.radioTracks?.coverUrl || listed?.cover || null,
        pos: listed?.pos ?? null,
        prev: listed?.prev ?? null,
        from: amsterdamToMs(p.from),
        until: amsterdamToMs(p.until),
      };
    })
    .filter((p) => p.from <= nowMs + GRACE_MS)
    .sort((a, b) => b.from - a.from);

  const current = plays[0] ?? null;
  // Draait er iets buiten de lijst, dan telt de laatst gedraaide notering.
  const last = plays.find((p) => p.pos);
  const next = last ? chart.tracks.slice(Math.max(0, last.pos - 6), last.pos - 1).reverse() : [];
  const show = info.radioBroadcasts?.data?.[0];
  return {
    current,
    playing: Boolean(current && nowMs < current.until + GRACE_MS),
    next,
    finished: last?.pos === 1,
    show: show ? { name: show.name, presenters: (show.radioPresenters ?? []).map((p) => p.name) } : null,
  };
}
