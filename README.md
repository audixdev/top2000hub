# Top 2000 hub (onofficieel)

Livestream, nu op de radio, de volgende vijf, zoeken in de lijst van 2026 en aftellen naar 2027.
Alleen Node 20+ nodig, geen `npm install`.

    npm start                 # http://127.0.0.1:2000
    HOST=0.0.0.0 npm start    # ook bereikbaar voor je telefoon op hetzelfde netwerk
    npm test
    npm run data              # lijst opnieuw ophalen en controleren

## Bronnen

- **Lijst**: `nporadio2.nl/api/charts/npo-radio-2-top-2000-van-2026-12-25`, de bron van nporadio2.nl/top2000,
  inclusief positie 2025. De officiële Excel bevat geen positie 2025.
- **Nu op de radio**: `nporadio2.nl/api/miniplayer/info`, 10 s gecachet op de server.
  Valt de bron weg, dan blijft de laatst bekende stand staan, met een melding.
- **Livestream**: dezelfde stappen als `npo-link.py`, met het HLS-profiel (zonder DRM). De URL is 10 min gecachet;
  de video zelf gaat rechtstreeks van NPO naar de browser.
- **De volgende vijf** volgen uit de aftelvolgorde vanaf het laatst gedraaide nummer uit de lijst.

`nporadio2.nl/live` mag in een iframe en speelt daar af, maar toont dan de hele site met cookiemelding.
Daarom gebruikt de hub een eigen videospeler.

hls.js 1.7.5 (Apache-2.0) staat in `public/vendor`. Lettertypen: Barlow Condensed en Source Sans 3 (OFL).

Vormgeving: designsystem "Top 2000 Hub", thema Café (https://claude.ai/artifact/WErbeayRXNg2kYfN4SkF7Y).
