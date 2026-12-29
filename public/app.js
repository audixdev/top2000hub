import { buildIndex, search } from './search.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter((k) => k != null && k !== false));
  return n;
};
const getJson = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};
const clock = (ms) => new Date(ms).toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
const dayClock = (ms) => new Date(ms).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', weekday: 'short', hour: '2-digit', minute: '2-digit' });

/* Aftellen, op de tijd van de server zodat een verkeerde klok niet uitmaakt */
const NEW_YEAR = Date.parse('2027-01-01T00:00:00+01:00');
let clockOffset = 0;
const serverNow = () => Date.now() + clockOffset;
const units = Object.fromEntries([...document.querySelectorAll('[data-u]')].map((n) => [n.dataset.u, n]));
let countTimer;
function tick() {
  const left = NEW_YEAR - serverNow();
  if (left <= 0) {
    $('count-h').textContent = '2027';
    $('count').replaceChildren(el('p', { className: 'happy', textContent: 'Gelukkig nieuwjaar!' }));
    return;
  }
  const s = Math.ceil(left / 1000);
  const parts = { d: Math.floor(s / 86400), h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 };
  for (const [k, v] of Object.entries(parts)) units[k].textContent = String(v).padStart(2, '0');
  countTimer = setTimeout(tick, left % 1000 || 1000);
}
tick();

/* Livestream */
const video = $('video');
const START_VOLUME = 0.1;
video.volume = START_VOLUME;
let hls, retries = 0, retryTimer, mediaFixes = 0;
function videoMessage(text, canRetry = false) {
  $('video-msg').hidden = !text;
  $('video-msg').firstElementChild.textContent = text ?? '';
  $('retry').hidden = !canRetry;
}
function streamFailed() {
  clearTimeout(retryTimer);
  hls?.destroy();
  hls = null;
  if (retries++ < 4) {
    videoMessage('De livestream hapert. We maken opnieuw verbinding.');
    retryTimer = setTimeout(() => startStream(true), 2000 * 2 ** retries);
  } else {
    videoMessage('De livestream laadt niet. Probeer het opnieuw of gebruik de knop “Kijk op NPO”.', true);
  }
}
async function startStream(fresh = false) {
  try {
    const { url } = await getJson('/api/stream' + (fresh ? '?fresh=1' : ''));
    if (window.Hls?.isSupported()) {
      hls?.destroy();
      hls = new Hls({ capLevelToPlayerSize: true, backBufferLength: 60, liveDurationInfinity: true });
      hls.on(Hls.Events.ERROR, (_, e) => {
        if (!e.fatal) return;
        if (e.type === Hls.ErrorTypes.MEDIA_ERROR && mediaFixes++ < 2) return hls.recoverMediaError();
        streamFailed();
      });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url;
    } else {
      return videoMessage('Deze browser kan de livestream niet afspelen. Gebruik de knop “Kijk op NPO”.');
    }
    video.play().catch(() => {}); // geblokkeerd autoplay: de bediening van de speler blijft over
  } catch {
    streamFailed();
  }
}
video.addEventListener('playing', () => { retries = 0; mediaFixes = 0; videoMessage(null); $('unmute').hidden = !video.muted; });
video.addEventListener('volumechange', () => { if (!video.muted) $('unmute').hidden = true; });
video.addEventListener('error', () => { if (!hls && video.src) streamFailed(); });
$('unmute').addEventListener('click', () => { video.muted = false; if (!video.volume) video.volume = START_VOLUME; video.play(); });
// Het normale livepunt ligt zo'n 15 s achter de uitzending. Na pauzeren loop je verder achter.
function livePoint() {
  if (hls) return hls.liveSyncPosition;
  const s = video.seekable;
  return s.length ? s.end(s.length - 1) - 15 : null;
}
function checkLive() {
  const live = livePoint();
  $('golive').hidden = live == null || live - video.currentTime < 15;
}
for (const e of ['timeupdate', 'play', 'pause', 'seeked']) video.addEventListener(e, checkLive);
$('golive').addEventListener('click', () => {
  const live = livePoint();
  if (live != null) video.currentTime = live;
  video.play();
});
$('retry').addEventListener('click', () => { retries = 0; mediaFixes = 0; videoMessage('Verbinden met de livestream.'); startStream(true); });
// module en hls.js zijn allebei defer; hls.js staat eerder in de pagina en is dus al geladen
startStream();

/* Onderdelen */
function change(t) {
  if (!t.prev) return 'nieuw in de lijst';
  const d = t.prev - t.pos;
  return d === 0 ? 'zelfde plek' : `${Math.abs(d)} ${d > 0 ? 'omhoog' : 'omlaag'}`;
}
// "▲ 2, was 8", met het teken voorgelezen als woord
function moved(t) {
  if (!t.prev) return el('span', { className: 'up', textContent: 'Nieuw' });
  const d = t.prev - t.pos;
  if (d === 0) return el('span', { textContent: `Zelfde plek` });
  return el('span', { className: d > 0 ? 'up' : '' },
    el('span', { ariaHidden: 'true', textContent: d > 0 ? '▲ ' : '▼ ' }),
    el('span', { className: 'sr', textContent: d > 0 ? 'omhoog ' : 'omlaag ' }),
    `${Math.abs(d)}, was ${t.prev}`);
}
const artistButton = (name) => el('button', {
  type: 'button', className: 'artist-btn', textContent: name, title: `Alle noteringen van ${name}`,
  onclick: () => {
    $('q').value = name;
    render();
    $('zoeken').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    $('q').focus({ preventScroll: true });
  },
});
let nowPos = null;
function strip(t, second) {
  return el('li', { className: 'strip' + (t.pos === nowPos ? ' is-now' : '') },
    el('span', { className: 'num', textContent: t.pos }),
    el('div', { className: 'song' }, el('strong', { textContent: t.title }), artistButton(t.artist)),
    el('div', { className: 'side' },
      t.pos === nowPos ? el('span', { className: 'live', textContent: '● LIVE' }) : null,
      moved(t),
      t.pos !== nowPos && second && el('span', { textContent: second })));
}

/* Nu op de radio */
let lastKey = '';
function renderNow(d) {
  const c = d.current;
  const key = JSON.stringify([c, d.playing, d.next, d.stale]);
  if (key === lastKey) return;
  lastKey = key;
  nowPos = d.playing ? c?.pos ?? null : null;
  $('now-h').textContent = !c || d.playing ? 'Nu op de radio' : 'Zojuist op de radio';
  if (!c) {
    $('now').replaceChildren(el('p', { className: 'note', textContent: 'NPO geeft nu geen nummer door.' }));
  } else {
    const img = el('img', { className: 'cover', alt: '', src: c.cover || '/favicon.svg' });
    img.onerror = () => { img.onerror = null; img.src = '/favicon.svg'; };
    const rank = (label, value, sub) => el('div', {}, el('dt', { textContent: label }),
      el('dd', {}, value, sub && el('small', { textContent: sub })));
    $('now').replaceChildren(el('article', { className: 'now-card' + (d.playing ? ' is-live' : '') }, img,
      el('div', { className: 'now-text' }, d.playing && el('p', { className: 'live', textContent: '● LIVE' }), el('h3', { textContent: c.title }), el('p', { className: 'artist' }, artistButton(c.artist))),
      c.pos
        ? el('dl', { className: 'ranks' },
          rank('Positie 2026', String(c.pos), change(c)),
          rank('Positie 2025', c.prev ? String(c.prev) : '–', c.prev ? null : 'stond er niet in'))
        : el('dl', { className: 'ranks' }, rank('Positie 2026', '–', 'niet in de lijst'))));
  }
  const by = d.show?.presenters.length ? ` Presentatie: ${d.show.presenters.join(' en ')}.` : '';
  $('now-meta').textContent = (c ? `Gestart om ${clock(c.from)}.` : '') + by
    + (d.stale ? ' NPO reageert even niet, dit is de laatst bekende stand.' : '');
  $('next').replaceChildren(...d.next.map((t) => strip(t, t.planned && `gepland ${clock(Date.parse(t.planned))}`)));
  $('next-note').textContent = d.next.length ? '' : d.finished ? 'De nummer 1 is gedraaid. De lijst is compleet.' : 'De volgorde is nu niet bekend.';
  if (index) render();
}
let pollTimer;
async function poll() {
  clearTimeout(pollTimer);
  try {
    const d = await getJson('/api/now');
    clockOffset = d.serverTime - Date.now();
    renderNow(d);
  } catch {
    lastKey = '';
    $('now-meta').textContent = 'De speelgegevens zijn nu niet op te halen. We proberen het vanzelf opnieuw.';
  }
  pollTimer = setTimeout(poll, 15_000);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return clearTimeout(pollTimer);
  poll();
  clearTimeout(countTimer);
  tick();
});
poll();

/* Zoeken */
let index = null, limit = 60;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
function render() {
  if (!index) return;
  const q = $('q').value.trim();
  const row = (t) => strip(t, t.planned && dayClock(Date.parse(t.planned)));
  const group = (title, sub, tracks) => el('section', { className: 'group' },
    title && el('h3', {}, title + ' ', el('span', { textContent: sub })), el('ol', { className: 'strips' }, ...tracks.map(row)));
  const out = [];
  let left = limit, total;
  if (!q) {
    total = index.tracks.length;
    out.push(group(null, null, index.tracks.slice(0, left)));
    $('summary').textContent = 'De hele lijst vanaf nummer 1. Tijden zijn de planning van NPO.';
  } else {
    const r = search(index, q);
    const entries = r.artists.reduce((n, a) => n + a.tracks.length, 0);
    total = entries + r.tracks.length;
    for (const a of r.artists) {
      if (left <= 0) break;
      out.push(group(a.name, plural(a.tracks.length, 'notering', 'noteringen'), a.tracks)); // altijd compleet per artiest
      left -= a.tracks.length;
    }
    if (left > 0 && r.tracks.length) {
      out.push(group(r.artists.length ? 'Andere nummers' : 'Nummers', String(r.tracks.length), r.tracks.slice(0, left)));
    }
    $('summary').textContent = total
      ? `${plural(total, 'notering', 'noteringen')} gevonden voor “${q}”.`
      : `Niets gevonden voor “${q}”. Probeer een deel van de naam of titel.`;
  }
  $('results').replaceChildren(...out);
  $('more').hidden = limit >= total;
}
$('q').addEventListener('input', () => { limit = 60; render(); });
$('more').addEventListener('click', () => { limit += 120; render(); });
getJson('/api/chart')
  .then((c) => { index = buildIndex(c.tracks); render(); })
  .catch(() => { $('summary').textContent = 'De lijst laadt niet. Herlaad de pagina om te zoeken.'; });
