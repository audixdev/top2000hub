const SITE = 'https://www.nporadio2.nl';
const CHANNEL = 'npo-radio-2';

async function json(url, { headers, ...init } = {}) {
  const r = await fetch(url, {
    ...init,
    headers: { origin: SITE, referer: SITE + '/', ...headers },
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`${new URL(url).host}: HTTP ${r.status}`);
  return r.json();
}

export async function fetchInfo() {
  const { data } = await json(`${SITE}/api/miniplayer/info?channel=${CHANNEL}`);
  if (!Array.isArray(data?.radioTrackPlays?.data)) throw new Error('Onverwacht antwoord van miniplayer');
  return data;
}

// Zelfde stappen als npo-link.py: tokenUrl -> playerToken -> stream-link.
// Het hls-profiel levert een stream zonder DRM die direct in de browser speelt.
export async function fetchStream(info) {
  const channel = info.coreChannels?.data?.find((c) => c.slug === CHANNEL);
  const tokenUrl = channel?.liveVideo?.tokenUrl;
  if (!tokenUrl) throw new Error('Geen live video beschikbaar');
  const { playerToken } = await json(tokenUrl);
  const res = await json('https://prod.npoplayer.nl/stream-link', {
    method: 'POST',
    headers: { authorization: playerToken, 'content-type': 'application/json' },
    body: JSON.stringify({ profileName: 'hls', drmType: 'playready', referrerUrl: `${SITE}/live` }),
  });
  const url = res.stream?.streamURL;
  if (!url?.startsWith('https://')) throw new Error('Geen stream-URL ontvangen');
  return url;
}
