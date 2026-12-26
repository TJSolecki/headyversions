# HeadyVersions

A fast, minimal, Hacker News-inspired read-only mirror of [headyversion.com](https://headyversion.com/) focused on finding the highest-rated live Grateful Dead version of each song.

## Live Site

Published via GitHub Pages at: `https://tjsolecki.github.io/headyversions/`

## Features

- **Instant search** across song titles, top venues, years, and common abbreviations (`pitb`, `too`, `china rider`, `scarlet fire`, `nfa`, `dew`, `ds`, `ujb`, etc.) — press `/` to focus.
- **Data-focused dense layout**: sortable by top votes (`top`), total submissions (`most versions`), or alphabetically (`a–z`) with an A–Z jump strip.
- **Song leaderboard pages**: top 15 highest-rated versions per song with relative vote bars, era/year filters, chronological sorting, community blurbs, and direct listening links (**Relisten**, **Spotify** where the version is on an official release there, and original **HeadyVersion** comment pages).
- **Official-release shoutouts**: versions included on an official live release (Dick's Picks, Dave's Picks, Road Trips, box sets, and other official live albums) are labeled with the release name, track-confirmed against release tracklists.
- **Zero backend**: static JSON snapshots served directly from GitHub Pages with hash routing (`#/song/<id>/<slug>`) and light/dark mode toggle.

## Data Scraping

The polite scraper in `scripts/scrape.mjs` respects `robots.txt` (never touching `/s2s/comments/`), identifies itself via `User-Agent`, throttles requests with random jitter, and supports resuming from cached per-song JSON files.

```bash
# Resume or fill missing songs (default: top 1 page / 15 versions per song)
npm run scrape

# Force a fresh re-scrape of all songs
node scripts/scrape.mjs --force

# Optionally scrape more pages per song
SCRAPE_PAGES_PER_SONG=2 node scripts/scrape.mjs --force
```

Official-release data is built separately:

```bash
npm run official-releases
```

`scripts/build-official-releases.mjs` matches each ranked version against a curated allowlist of official live releases using MusicBrainz tracklists (cached under `scripts/.cache/`), curated multi-show segment data in `scripts/data/release-segments.json`, and Spotify album tracklists cached in `scripts/.cache/spotify-albums.json`. It writes `public/data/official-releases.json` and prints an audit summary. Dave's Picks is not on Spotify, so those versions show the release name without a Spotify link.

Scraped files are stored under `public/data/`:
- `public/data/songs-index.json` — compact index of all songs + their #1 version preview
- `public/data/songs/<id>.json` — top-ranked versions per song (loaded on demand)
- `public/data/meta.json` — last sync timestamp and stats

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

## Attribution

All ranking data and version notes originate from Steve Klebanoff's community site [headyversion.com](https://headyversion.com/). Listening links connect to [Relisten](https://relisten.net/grateful-dead) and [Spotify](https://open.spotify.com/). Official-release track data comes from [MusicBrainz](https://musicbrainz.org/).
