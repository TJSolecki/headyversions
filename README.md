# HeadyVersions

A fast, minimal, Hacker News-inspired read-only mirror of [headyversion.com](https://headyversion.com/) focused on finding the highest-rated live Grateful Dead version of each song.

## Live Site

Published via GitHub Pages at: `https://tjsolecki.github.io/headyversions/`

## Features

- **Instant search** across song titles, top venues, years, and common abbreviations (`pitb`, `too`, `china rider`, `scarlet fire`, `nfa`, `dew`, `ds`, `ujb`, etc.) — press `/` to focus.
- **Data-focused dense layout**: sortable by top votes (`top`), total submissions (`most versions`), or alphabetically (`a–z`) with an A–Z jump strip.
- **Song leaderboard pages**: top 15 highest-rated versions per song with relative vote bars, era/year filters, chronological sorting, community blurbs, and direct listening links (**Relisten**, **Archive.org** redirect, **Internet Archive** date search, and original **HeadyVersion** comment pages).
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

All ranking data and version notes originate from Steve Klebanoff's community site [headyversion.com](https://headyversion.com/). Listening links connect to [Relisten](https://relisten.net/grateful-dead) and the [Internet Archive Live Music Archive](https://archive.org/details/GratefulDead).
