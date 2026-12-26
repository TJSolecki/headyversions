#!/usr/bin/env node
/**
 * Build public/data/official-releases.json: track-confirmed official-release
 * shoutouts + Spotify track links for each ranked version in the dataset.
 *
 * Method (see research notes): a curated allowlist of official live releases
 * gates everything; MusicBrainz provides release tracklists; a version is
 * only credited to a release when the song is on that release's tracklist AND
 * the track's show date is established (recording disambiguation, curated
 * show segments, single-show release, or a dated Spotify track title).
 * Multi-show releases without segments fall back to a conservative rule
 * (song must appear in the tracklist and the dataset must have that song on
 * exactly one of the release's show dates) and are flagged in the audit.
 *
 * Spotify album tracklists are read from scripts/.cache/spotify-albums.json
 * when present (collected via the Spotify catalog; Dave's Picks is not on
 * Spotify, so missing links there are expected). Curated multi-show segment
 * data is read from scripts/data/release-segments.json when present.
 *
 * Usage: node scripts/build-official-releases.mjs [--refresh]
 * Raw MusicBrainz responses are cached under scripts/.cache/ (gitignored).
 */
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(__dirname, '.cache');
const MB_CACHE = path.join(CACHE_DIR, 'musicbrainz');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const ARTIST_MBID = '6faa7ca7-0d99-4a5e-bfa6-1fd5037520c6';
const USER_AGENT = 'HeadyVersions/1.0 (+https://github.com/TJSolecki/headyversions)';
const REFRESH = process.argv.includes('--refresh');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- allowlist
// Series patterns (samplers excluded below).
const SERIES_PATTERNS = [
  /^Dick['’]s Picks, Volume \d+/i,
  /^Dave['’]s Picks, Volume \d+/i,
  /^Dave['’]s Picks,? (?:\d{4} )?Bonus Disc/i,
  /^Road Trips, Volume \d+, No\. \d+/i,
  /^Road Trips Full Show/i,
  /^Download Series, Volume \d+/i,
  /^Download Series:/i,
  /^Europe ['’]72, Vol\.? \d+/i,
  /^Spring 1990 \(/i,
];

// Named official live albums / box sets (exact MusicBrainz release-group
// titles, matched case-insensitively after punctuation normalization).
const EXPLICIT_TITLES = [
  'Live/Dead',
  'Vintage Dead',
  'Historic Dead',
  'Grateful Dead', // 1971 Skull & Roses (date-checked below)
  'Europe ’72',
  'Europe ’72: The Complete Recordings',
  'Europe ’72, Volume 2',
  'History of the Grateful Dead, Volume 1: Bear’s Choice',
  'Steal Your Face',
  'Dead Set',
  'Dylan & the Dead',
  'Without a Net',
  'One From the Vault',
  'Two From the Vault',
  'Three From the Vault',
  'Hundred Year Hall',
  'Dozin’ at the Knick',
  'Fillmore East 2‐11‐69',
  'Ladies and Gentlemen… The Grateful Dead',
  'Nightfall of Diamonds',
  'Steppin’ Out With the Grateful Dead: England ’72',
  'The Closing of Winterland: December 31, 1978',
  'Rockin’ the Rhein With the Grateful Dead',
  'Go to Nassau',
  'Truckin’ Up to Buffalo: July 4, 1989',
  'Fillmore West 1969',
  'Fillmore West 1969: The Complete Recordings',
  'Fillmore West 1969 February 27th',
  'Fillmore West 1969 February 28th',
  'Fillmore West 1969: March 1st',
  'Winterland 1973: The Complete Recordings',
  'Rocking the Cradle: Egypt 1978',
  'To Terrapin: Hartford ’77',
  'Winterland June 1977: The Complete Recordings',
  'Crimson, White & Indigo: Philadelphia, July 7, 1989',
  'Formerly the Warlocks',
  'View From the Vault',
  'View From the Vault II',
  'View From the Vault III',
  'View From the Vault IV',
  'Terrapin Station – Live (Landover, MD, 3/15/90)',
  'Spring 1990',
  'Spring 1990: So Glad You Made It',
  'Spring 1990 (The Other One)',
  'May 1977',
  'May 1977: Get Shown the Light',
  'Cornell 5/8/77',
  'Sunshine Daydream: Veneta, Oregon, August 27, 1972',
  'Family Dog at the Great Highway, San Francisco, CA, April 18, 1970',
  'Shrine Exposition Hall, Los Angeles, CA 11/10/1967',
  'Capitol Theatre, Passaic, NJ, 4/25/77',
  'July 1978: The Complete Recordings',
  'Red Rocks 7/8/78',
  'Robert F. Kennedy Stadium, Washington, D.C., July 12 & 13, 1989',
  'Pacific Northwest ’73–’74: Believe It If You Need It',
  'Pacific Northwest ’73–’74: The Complete Recordings',
  'Portland Memorial Coliseum – Portland, OR · 5/19/1974',
  'Playing in the Band: Seattle, Washington 5/21/74',
  'Warfield: San Francisco, California, October 9th, 1980 / October 10th, 1980',
  'The Warfield, San Francisco, CA Oct 4 & 6, 1980',
  'Giants Stadium 1987, 1989, 1991',
  'Saint of Circumstance: Giants Stadium · East Rutherford · NJ · 6/17/91',
  'June 1976',
  'Buffalo 5/9/77',
  'Wake Up to Find Out: Nassau Coliseum, 3/29/90',
  'Listen to the River: St. Louis ’71 ’72 ’73',
  'Fox Theatre, St. Louis, MO (12/10/71)',
  'Light Into Ashes: Fox Theatre, St. Louis, MO 10‐18‐72',
  'Lyceum ’72: The Complete Recordings',
  'In and Out of the Garden: Madison Square Garden ’81, ’82, ’83',
  'Madison Square Garden 3/9/81',
  'Here Comes Sunshine 1973',
  'June 10 1973 (RFK Stadium, Washington, D.C.)',
  'RFK Stadium, Washington D.C. 6/10/73',
  'Duke ’78',
  'Friend of the Devils: April 1978',
  'Enjoying the Ride',
  'Summer Magic 1985',
  'Boston Music Hall, Boston, MA: June 11 1976',
  'Fillmore Auditorium, San Francisco, CA (7/3/66)',
  'Merriweather 6/30/85',
  'Veterans Memorial Coliseum 5.5.77',
];

const EXCLUDE_PATTERNS = [
  /sampler/i,
  /30 days of dead/i,
  /soundtrack/i,
  /best of/i,
  /greatest hits/i,
  /complete road trips/i, // duplicate of the Road Trips volumes
  /30 trips around the sun/i, // MB entry is the 4-CD compilation, not the box
];

function normTitleKey(s) {
  return s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[‐‑–—-]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}
const EXPLICIT_SET = new Set(EXPLICIT_TITLES.map(normTitleKey));

function isAllowlisted(group) {
  const title = group.title;
  if (EXCLUDE_PATTERNS.some((re) => re.test(title))) return false;
  if (group['primary-type'] !== 'Album') return false;
  if (SERIES_PATTERNS.some((re) => re.test(title))) return true;
  if (EXPLICIT_SET.has(normTitleKey(title))) {
    // "Grateful Dead" is also the 1967 studio debut; only the 1971 live
    // album (Skull & Roses) counts.
    if (normTitleKey(title) === 'grateful dead') {
      return (group['secondary-types'] || []).includes('Live');
    }
    return true;
  }
  return false;
}

// Short display names for the UI.
function displayName(title) {
  let m;
  if ((m = title.match(/^Dick['’]s Picks, Volume (\d+)/i))) return `Dick's Picks Vol. ${m[1]}`;
  if ((m = title.match(/^Dave['’]s Picks, Volume (\d+)/i))) return `Dave's Picks Vol. ${m[1]}`;
  if ((m = title.match(/^Dave['’]s Picks,? (\d{4}) Bonus Disc/i)))
    return `Dave's Picks ${m[1]} Bonus Disc`;
  if ((m = title.match(/^Dave['’]s Picks, Bonus Disc (\d{4})/i)))
    return `Dave's Picks ${m[1]} Bonus Disc`;
  if ((m = title.match(/^Road Trips, Volume (\d+), No\. (\d+): (.+)$/i)))
    return `Road Trips Vol. ${m[1]} No. ${m[2]}: ${m[3]}`;
  if ((m = title.match(/^Download Series, Volume (\d+)/i))) return `Download Series Vol. ${m[1]}`;
  if ((m = title.match(/^Europe ['’]72, Vol\.? 0*(\d+)/i))) return `Europe '72 Vol. ${m[1]}`;
  if (normTitleKey(title) === 'grateful dead') return 'Grateful Dead (Skull & Roses)';
  return title.replace(/[’‘]/g, "'");
}

// Lower tier wins when several releases contain the same version.
function tierOf(title) {
  if (/^(Dick|Dave)['’]s Picks/i.test(title)) return 1;
  if (/^Road Trips|^Download Series/i.test(title)) return 2;
  if (/complete recordings|get shown the light|may 1977$|spring 1990$|pacific northwest|listen to the river|in and out of the garden|enjoying the ride|friend of the devils|here comes sunshine|june 1976|july 1978|giants stadium|summer magic/i.test(title))
    return 3;
  return 4;
}

// ------------------------------------------------------------- normalization
const ALIASES = new Map(
  Object.entries({
    "playin in the band": 'playing in the band',
    'playing in the band': 'playing in the band',
    'st stephen': 'saint stephen',
    'saint stephen': 'saint stephen',
    'new minglewood blues': 'minglewood blues',
    'minglewood blues': 'minglewood blues',
    'lazy lightnin': 'lazy lightning',
    'lazy lightning': 'lazy lightning',
    'dancin in the streets': 'dancing in the streets',
    'dancing in the street': 'dancing in the streets',
    'dancin in the street': 'dancing in the streets',
    'mississippi half step uptown toodeloo': 'mississippi halfstep',
    'mississippi half step': 'mississippi halfstep',
    'china cat sunflower': 'china cat sunflower',
    'i know you rider': 'i know you rider',
    'drums': 'drums',
    'space': 'space',
    'the other one': 'the other one',
    'cryptical envelopment': 'cryptical envelopment',
    'terrapin station': 'terrapin station',
    'estimated prophet': 'estimated prophet',
    'eyes of the world': 'eyes of the world',
    'sugaree': 'sugaree',
    'deal': 'deal',
    'cassidy': 'cassidy',
    'jack straw': 'jack straw',
    'bertha': 'bertha',
    'loser': 'loser',
    'bird song': 'bird song',
    'the music never stopped': 'the music never stopped',
    'music never stopped': 'the music never stopped',
    'samson and delilah': 'samson and delilah',
    'samson delilah': 'samson and delilah',
    'not fade away': 'not fade away',
    'goin down the road feeling bad': 'goin down the road feelin bad',
    'going down the road feeling bad': 'goin down the road feelin bad',
    'we bid you goodnight': 'we bid you goodnight',
    'and we bid you goodnight': 'we bid you goodnight',
    'saint of circumstance': 'saint of circumstance',
    'lost sailor': 'lost sailor',
    'supplication': 'supplication',
    'scarlet begonias': 'scarlet begonias',
    'fire on the mountain': 'fire on the mountain',
    'help on the way': 'help on the way',
    'slipknot': 'slipknot',
    'franklins tower': 'franklins tower',
    'franklin s tower': 'franklins tower',
    'uncle johns band': 'uncle johns band',
    'uncle john s band': 'uncle johns band',
    'truckin': 'truckin',
    'casey jones': 'casey jones',
    'sugar magnolia': 'sugar magnolia',
    'sunshine daydream': 'sunshine daydream',
    'dark star': 'dark star',
    'stella blue': 'stella blue',
    'morning dew': 'morning dew',
    'wharf rat': 'wharf rat',
    'china doll': 'china doll',
    'brokedown palace': 'brokedown palace',
    'ripple': 'ripple',
    'attics of my life': 'attics of my life',
    'box of rain': 'box of rain',
    'friend of the devil': 'friend of the devil',
    'candyman': 'candyman',
    'cumberland blues': 'cumberland blues',
    'mama tried': 'mama tried',
    'mexicali blues': 'mexicali blues',
    'el paso': 'el paso',
    'big river': 'big river',
    'me and my uncle': 'me and my uncle',
    'dire wolf': 'dire wolf',
    'easy wind': 'easy wind',
    'hard to handle': 'hard to handle',
    'good lovin': 'good lovin',
    'good loving': 'good lovin',
    'turn on your lovelight': 'turn on your love light',
    'turn on your love light': 'turn on your love light',
    'lovelight': 'turn on your love light',
    'alligator': 'alligator',
    'caution do not stop on tracks': 'caution',
    'caution': 'caution',
    'viola lee blues': 'viola lee blues',
    'the eleven': 'the eleven',
    'eleven': 'the eleven',
    'new potato caboose': 'new potato caboose',
    'born cross eyed': 'born cross eyed',
    'thats it for the other one': 'other one',
    'shakedown street': 'shakedown street',
    'althea': 'althea',
    'feel like a stranger': 'feel like a stranger',
    'west la fadeaway': 'west la fadeaway',
    'throwing stones': 'throwing stones',
    'touch of grey': 'touch of grey',
    'hell in a bucket': 'hell in a bucket',
    'dear mr fantasy': 'dear mr fantasy',
    'hey jude': 'hey jude',
    'i will take you home': 'i will take you home',
    'standing on the moon': 'standing on the moon',
    'foolish heart': 'foolish heart',
    'built to last': 'built to last',
    'just a little light': 'just a little light',
    'victim or the crime': 'victim or the crime',
    'blow away': 'blow away',
    'picasso moon': 'picasso moon',
    'days between': 'days between',
    'so many roads': 'so many roads',
    'liberty': 'liberty',
    'corrina': 'corrina',
    'wave to the wind': 'wave to the wind',
    'childhoods end': 'childhoods end',
    'easy answers': 'easy answers',
    'lazy river road': 'lazy river road',
    'samba in the rain': 'samba in the rain',
    'uncle johns band reprise': 'uncle johns band',
    'goin down the road feelin bad': 'goin down the road feelin bad',
    'mississippi halfstep uptown toodeloo': 'mississippi halfstep',
    'mississippi half step uptown toodleloo': 'mississippi halfstep',
    'mississippi half step uptown toodleoo': 'mississippi halfstep',
    'pretty peggy o': 'peggy o',
    'peggy o': 'peggy o',
    'aiko aiko': 'iko iko',
    'iko iko': 'iko iko',
    'walkin blues': 'walking blues',
    'im a king bee': 'king bee',
    'weather report suite prelude pt 1 pt 2': 'weather report suite',
    'weather report suite prelude pt i pt ii': 'weather report suite',
    'stranger': 'feel like a stranger',
    'mr charlie': 'mister charlie',
    'hey bo diddley': 'bo diddley',
    'it hurts me too': 'hurts me too',
    'in the midnight hour': 'midnight hour',
    'rhythm devils': 'drums',
    'dancing in the streets': 'dancing in the streets',
  }),
);

export function normalizeSong(title) {
  let s = title
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\s*>\s*$/, '')
    .replace(/\s*->\s*/g, ' -> ')
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z0-9' ]/g, ' ')
    .replace(/'/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^the /, '').replace(/\band\b/g, ' ').replace(/\s+/g, ' ').trim();
  return ALIASES.get(s) || s;
}

// Strip live suffixes from Spotify/MB track titles: "Song - Live at X, Date"
function stripLiveSuffix(title) {
  return title
    .replace(/\s*[-–—]\s*live\b.*$/i, '')
    .replace(/\s*\(live[^)]*\)\s*$/i, '')
    .replace(/\s*>\s*$/, '')
    .trim();
}

const MONTHS = {
  january: '01', february: '02', march: '03', april: '04', may: '05', june: '06',
  july: '07', august: '08', september: '09', october: '10', november: '11', december: '12',
  jan: '01', feb: '02', mar: '03', apr: '04', jun: '06', jul: '07', aug: '08',
  sep: '09', sept: '09', oct: '10', nov: '11', dec: '12',
};

function dateFromText(text) {
  if (!text) return null;
  let m = text.match(/(\d{4})[-‐](\d{2})[-‐](\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = text.match(
    /(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2}),?\s+(\d{4})/i,
  );
  if (m) return `${m[3]}-${MONTHS[m[1].toLowerCase()]}-${m[2].padStart(2, '0')}`;
  m = text.match(/\b(\d{1,2})\/(\d{1,2})\/(\d{2,4})\b/);
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += y >= 60 ? 1900 : 2000;
    return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  }
  return null;
}

// All m/d/yy-style dates mentioned in a release title (show dates).
function showDatesFromTitle(title) {
  const dates = [];
  const re = /\b(\d{1,2})\/(\d{1,2})(?:\s*(?:&|-|–|—|,)\s*(\d{1,2}))?\/(\d{2,4})\b/g;
  let m;
  while ((m = re.exec(title))) {
    let y = Number(m[4]);
    if (y < 100) y += y >= 60 ? 1900 : 2000;
    dates.push(`${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`);
    if (m[3]) dates.push(`${y}-${m[1].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
  }
  const iso = title.match(/(\d{4})[-‐](\d{2})[-‐](\d{2})/g);
  if (iso) for (const d of iso) dates.push(d.replace(/[‐]/g, '-'));
  const long = dateFromText(title);
  if (long && !dates.includes(long)) dates.push(long);
  return [...new Set(dates)];
}

// ---------------------------------------------------------------- fetching
async function fetchJsonCached(url, cacheName) {
  const cachePath = path.join(MB_CACHE, cacheName);
  if (!REFRESH && existsSync(cachePath)) {
    return JSON.parse(await readFile(cachePath, 'utf8'));
  }
  let lastErr;
  for (let attempt = 0; attempt < 10; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(60000),
      });
      if (res.status === 503 || res.status === 429 || res.status >= 500) {
        throw new Error(`HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      const data = await res.json();
      await mkdir(MB_CACHE, { recursive: true });
      await writeFile(cachePath, JSON.stringify(data));
      await sleep(1200); // MusicBrainz rate limit ~1 req/s
      return data;
    } catch (err) {
      lastErr = err;
      const wait = Math.min(60000, 4000 * Math.pow(1.7, attempt));
      console.warn(`  [retry ${attempt + 1}] ${err.message} — waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
    }
  }
  throw lastErr;
}

async function loadReleaseGroups() {
  const cachePath = path.join(CACHE_DIR, 'release-groups.json');
  if (!REFRESH && existsSync(cachePath)) return JSON.parse(await readFile(cachePath, 'utf8'));
  if (!REFRESH && existsSync('/tmp/mb-release-groups.json')) {
    const groups = JSON.parse(await readFile('/tmp/mb-release-groups.json', 'utf8'));
    await mkdir(CACHE_DIR, { recursive: true });
    await writeFile(cachePath, JSON.stringify(groups));
    return groups;
  }
  const groups = [];
  let offset = 0;
  for (;;) {
    const url = `https://musicbrainz.org/ws/2/release-group/?artist=${ARTIST_MBID}&limit=100&offset=${offset}&fmt=json`;
    const data = await fetchJsonCached(url, `release-groups-${offset}.json`);
    groups.push(...data['release-groups']);
    offset += 100;
    console.log(`  release groups: ${groups.length}/${data['release-group-count']}`);
    if (offset >= data['release-group-count']) break;
  }
  await mkdir(CACHE_DIR, { recursive: true });
  await writeFile(cachePath, JSON.stringify(groups));
  return groups;
}

async function loadReleaseTracks(group) {
  const url =
    `https://musicbrainz.org/ws/2/release/?release-group=${group.id}` +
    `&inc=recordings+isrcs+url-rels&limit=100&fmt=json`;
  const data = await fetchJsonCached(url, `rg-${group.id}.json`);
  const releases = (data.releases || []).filter((r) => !r.status || r.status === 'Official');
  const pool = releases.length ? releases : data.releases || [];
  if (!pool.length) return { tracks: [], release: null };
  const trackCount = (r) => (r.media || []).reduce((n, m) => n + (m['track-count'] || 0), 0);
  pool.sort((a, b) => trackCount(b) - trackCount(a) || String(a.date).localeCompare(String(b.date)));
  const release = pool[0];
  const tracks = [];
  for (const medium of release.media || []) {
    for (const t of medium.tracks || []) {
      tracks.push({
        title: stripLiveSuffix(t.title),
        recordingTitle: stripLiveSuffix(t.recording?.title || t.title),
        disambiguation: t.recording?.disambiguation || '',
        isrcs: t.recording?.isrcs || [],
      });
    }
  }
  return { tracks, release };
}

// ---------------------------------------------------------------- main
async function main() {
  await mkdir(CACHE_DIR, { recursive: true });

  // Dataset versions
  const songFiles = (await readdir(path.join(DATA_DIR, 'songs'))).filter((f) => f.endsWith('.json'));
  const songs = [];
  for (const f of songFiles) {
    songs.push(JSON.parse(await readFile(path.join(DATA_DIR, 'songs', f), 'utf8')));
  }
  const versions = [];
  for (const song of songs) {
    for (const v of song.versions) {
      if (v.date) versions.push({ songId: song.id, songTitle: song.title, date: v.date, votes: v.votes });
    }
  }
  console.log(`Dataset: ${songs.length} songs, ${versions.length} dated versions`);

  // Optional curated segments + Spotify albums
  let segments = {};
  const segPath = path.join(__dirname, 'data', 'release-segments.json');
  if (existsSync(segPath)) segments = JSON.parse(await readFile(segPath, 'utf8'));
  let spotifyAlbums = {};
  const spotPath = path.join(CACHE_DIR, 'spotify-albums.json');
  if (existsSync(spotPath)) spotifyAlbums = JSON.parse(await readFile(spotPath, 'utf8'));
  console.log(
    `Segments: ${Object.keys(segments).length} releases; Spotify albums: ${Object.keys(spotifyAlbums).length}`,
  );

  const groups = await loadReleaseGroups();
  const allowlisted = groups.filter(isAllowlisted);
  console.log(`Release groups: ${groups.length}, allowlisted: ${allowlisted.length}`);

  // Spotify track index: date|normTitle -> {id, albumTitle}; also
  // albumKey|normTitle for undated tracks on single-show albums.
  const SPOTIFY_KEY_NAMES = {
    'formerly-the-warlocks': 'Formerly the Warlocks',
    'sunshine-daydream': 'Sunshine Daydream: Veneta, Oregon, August 27, 1972',
    'bears-choice': "History of the Grateful Dead, Volume 1: Bear's Choice",
    'grateful-dead-skull-and-roses-1971': 'Grateful Dead (Skull & Roses)',
    'europe-72': "Europe '72",
    'europe-72-volume-2': "Europe '72, Volume 2",
    'pacific-northwest-73-74': "Pacific Northwest '73–'74: Believe It If You Need It",
    'red-rocks-7-8-78': 'Red Rocks 7/8/78',
    'rfk-stadium-6-10-73': 'RFK Stadium, Washington D.C. 6/10/73',
    'road-trips-complete': 'Road Trips',
  };
  function cleanSpotifyAlbumName(key, albumTitle) {
    if (SPOTIFY_KEY_NAMES[key]) return SPOTIFY_KEY_NAMES[key];
    let m;
    if ((m = albumTitle.match(/^Dick['’]s Picks Vol\. (\d+)/i))) return `Dick's Picks Vol. ${m[1]}`;
    if ((m = albumTitle.match(/^Download Series Vol\. (\d+)/i)))
      return `Download Series Vol. ${m[1]}`;
    return albumTitle
      .replace(/\s*\(Live\)\s*$/i, '')
      .replace(/\s*\[Live\]\s*$/i, '')
      .replace(/\s*\(50th Anniversary[^)]*\)\s*$/i, '')
      .trim();
  }
  function datesFromTrackTitle(title) {
    const dates = [];
    const range = title.match(
      /(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\s*[-/&]\s*(\d{1,2}),?\s+(\d{4})/i,
    );
    if (range) {
      const mon = MONTHS[range[1].toLowerCase()];
      dates.push(`${range[4]}-${mon}-${range[2].padStart(2, '0')}`);
      dates.push(`${range[4]}-${mon}-${range[3].padStart(2, '0')}`);
      return dates;
    }
    const d = dateFromText(title);
    return d ? [d] : [];
  }
  const spotifyByDateTitle = new Map(); // exact-date evidence
  const spotifyRangeByDateTitle = new Map(); // date-range titles: link only
  const spotifyByReleaseTitle = new Map(); // releaseName|norm -> id (link only)
  for (const [key, album] of Object.entries(spotifyAlbums)) {
    if (key.startsWith('_') || !album?.tracks) continue;
    const albumName = cleanSpotifyAlbumName(key, album.albumTitle);
    for (const t of album.tracks) {
      const norm = normalizeSong(stripLiveSuffix(t.title));
      const dates = datesFromTrackTitle(t.title);
      if (dates.length === 1) {
        const k = `${dates[0]}|${norm}`;
        if (!spotifyByDateTitle.has(k)) {
          spotifyByDateTitle.set(k, { id: t.id, albumTitle: album.albumTitle, name: albumName, key });
        }
      } else if (dates.length > 1) {
        for (const d of dates) {
          const k = `${d}|${norm}`;
          if (!spotifyRangeByDateTitle.has(k)) spotifyRangeByDateTitle.set(k, { id: t.id });
        }
      }
      const rk = `${albumName}|${norm}`;
      if (!spotifyByReleaseTitle.has(rk)) spotifyByReleaseTitle.set(rk, t.id);
    }
  }
  console.log(`Spotify dated tracks indexed: ${spotifyByDateTitle.size}`);

  // Build release track evidence: normTitle -> [{date, release, via}]
  const evidence = new Map(); // `${date}|${norm}` -> Map(releaseName -> {tier, via})
  const audit = {
    releasesProcessed: 0,
    releasesNoTracks: [],
    tracksTotal: 0,
    tracksDated: 0,
    tracksSingleShow: 0,
    tracksSegmented: 0,
    tracksAmbiguous: 0,
    ambiguousExamples: [],
  };
  const releaseNames = new Map(); // display name -> tier

  const addEvidence = (date, norm, name, tier, via) => {
    const k = `${date}|${norm}`;
    if (!evidence.has(k)) evidence.set(k, new Map());
    const m = evidence.get(k);
    if (!m.has(name)) m.set(name, { tier, via });
    releaseNames.set(name, Math.min(releaseNames.get(name) ?? 99, tier));
  };

  for (const group of allowlisted) {
    const name = displayName(group.title);
    const tier = tierOf(group.title);
    let tracks;
    try {
      ({ tracks } = await loadReleaseTracks(group));
    } catch (err) {
      console.warn(`  FAILED ${group.title}: ${err.message}`);
      audit.releasesNoTracks.push(group.title);
      continue;
    }
    audit.releasesProcessed++;
    if (!tracks.length) {
      audit.releasesNoTracks.push(group.title);
      continue;
    }
    audit.tracksTotal += tracks.length;

    const seg =
      segments[group.title] || segments[name] || segments[normTitleKey(group.title)] || null;
    const segDates = [];
    if (seg?.segments) {
      for (const s of seg.segments) for (let i = 0; i < s.tracks; i++) segDates.push(s.date);
    }
    const titleDates = showDatesFromTitle(group.title);
    const showDates = seg?.segments ? [...new Set(seg.segments.map((s) => s.date))] : titleDates;

    tracks.forEach((track, idx) => {
      const norms = [
        ...new Set(
          [track.title, track.recordingTitle].flatMap((t) =>
            t.split(/\s*(?:->|>|\/)\s*/).map((part) => normalizeSong(part)),
          ),
        ),
      ].filter(Boolean);
      let date = dateFromText(track.disambiguation) || dateFromText(track.title);
      // MusicBrainz occasionally has the right month/day but wrong year in a
      // recording disambiguation (e.g. Crimson, White & Indigo). If the
      // month/day matches a known show date, trust the show date.
      if (date && showDates.length && !showDates.includes(date)) {
        const sameMonthDay = showDates.find((d) => d.slice(5) === date.slice(5));
        if (sameMonthDay) date = sameMonthDay;
      }
      let via = date ? 'track-date' : null;
      if (!date && segDates.length === tracks.length) {
        date = segDates[idx];
        via = 'segment';
        audit.tracksSegmented++;
      } else if (!date && showDates.length === 1) {
        date = showDates[0];
        via = 'single-show';
        audit.tracksSingleShow++;
      }
      if (date) {
        if (via === 'track-date') audit.tracksDated++;
        for (const n of norms) addEvidence(date, n, name, tier, via);
      } else if (showDates.length > 1) {
        // Ambiguous multi-show track: store under each date with a flag;
        // the version matcher applies the conservative rule.
        audit.tracksAmbiguous++;
        if (audit.ambiguousExamples.length < 25) {
          audit.ambiguousExamples.push(`${name}: ${track.title} (${showDates.join(', ')})`);
        }
        for (const d of showDates) {
          for (const n of norms) addEvidence(d, n, name, tier, 'ambiguous');
        }
      }
    });
    if (audit.releasesProcessed % 25 === 0) {
      console.log(`  processed ${audit.releasesProcessed}/${allowlisted.length} releases`);
    }
  }

  // Dataset song-date presence, for the ambiguous rule.
  const songDatesPresent = new Map(); // normTitle -> Set(dates)
  for (const v of versions) {
    for (const part of v.songTitle.split(/->| > /)) {
      const n = normalizeSong(part);
      if (!songDatesPresent.has(n)) songDatesPresent.set(n, new Set());
      songDatesPresent.get(n).add(v.date);
    }
  }
  // Release show dates by display name (for ambiguous rule).
  const releaseShowDates = new Map();
  for (const group of allowlisted) {
    const name = displayName(group.title);
    const seg = segments[group.title] || segments[name];
    const dates = seg?.segments
      ? [...new Set(seg.segments.map((s) => s.date))]
      : showDatesFromTitle(group.title);
    if (dates.length) releaseShowDates.set(name, dates);
  }

  function matchesForComponent(date, norm) {
    const m = evidence.get(`${date}|${norm}`);
    if (!m) return [];
    const out = [];
    for (const [name, info] of m) {
      if (info.via !== 'ambiguous') {
        out.push({ name, tier: info.tier, via: info.via });
      } else {
        // Conservative: only credit when the dataset has this song on
        // exactly one of the release's show dates.
        const dates = releaseShowDates.get(name) || [];
        const present = dates.filter((d) => songDatesPresent.get(norm)?.has(d));
        if (present.length === 1 && present[0] === date) {
          out.push({ name, tier: info.tier, via: 'ambiguous-single' });
        }
      }
    }
    return out;
  }

  // Match versions
  const releaseIndex = new Map();
  const releasesList = [];
  const idxOf = (name) => {
    if (!releaseIndex.has(name)) {
      releaseIndex.set(name, releasesList.length);
      releasesList.push(name);
    }
    return releaseIndex.get(name);
  };

  const out = {};
  let matched = 0;
  let withSpotify = 0;
  const matchedExamples = [];
  const segueAudit = [];
  for (const v of versions) {
    const parts = v.songTitle.split(/->| > /).map((p) => normalizeSong(p));
    let matches;
    if (parts.length === 1) {
      matches = matchesForComponent(v.date, parts[0]);
    } else {
      const perPart = parts.map((p) => matchesForComponent(v.date, p));
      const common = perPart[0].filter((m) => perPart.every((list) => list.some((x) => x.name === m.name)));
      matches = common;
      segueAudit.push({
        song: v.songTitle,
        date: v.date,
        votes: v.votes,
        matched: common.map((m) => m.name),
        perPart: perPart.map((list) => list.map((m) => m.name)),
      });
    }
    // Spotify dated-track evidence can confirm a version on its own
    // (e.g. Reckoning, which MusicBrainz lacks, or multi-date Dick's Picks
    // where the track title carries the exact date).
    const spotEvidence = parts.map((part) => spotifyByDateTitle.get(`${v.date}|${part}`));
    if (!matches.length && spotEvidence.every(Boolean)) {
      const names = [...new Set(spotEvidence.map((e) => e.name))];
      if (names.length === 1) matches = [{ name: names[0], tier: 2, via: 'spotify' }];
    }
    // Resolve generic Spotify "Road Trips" to the specific volume when the
    // MusicBrainz tracklist for that volume contains the song (ambiguous
    // multi-show evidence is enough here because Spotify confirms the date).
    if (matches.length === 1 && matches[0].name === 'Road Trips') {
      const amb = evidence.get(`${v.date}|${parts[0]}`);
      const vol = amb && [...amb.keys()].find((n) => /^Road Trips Vol\./.test(n));
      if (vol) matches = [{ name: vol, tier: 2, via: 'spotify+mb' }];
    }
    if (!matches.length) continue;
    // Suppress component releases when their parent box set also matches.
    const COMPONENT = [
      /^Europe '72 Vol\. \d+$/,
      /^Spring 1990 \(\d/,
      /^Fillmore West 1969:? (February|March)/,
      /^(Portland Memorial Coliseum|Playing in the Band: Seattle)/,
      /^Buffalo 5\/9\/77$/,
      /^Veterans Memorial Coliseum 5\.5\.77$/,
      /^(June 10 1973|RFK Stadium, Washington D\.C\. 6\/10\/73)$/,
      /^Madison Square Garden 3\/9\/81$/,
      /^(Fox Theatre, St\. Louis|Light Into Ashes)/,
    ];
    if (matches.length > 1) {
      const nonComponent = matches.filter((m) => !COMPONENT.some((re) => re.test(m.name)));
      if (nonComponent.length) matches = nonComponent;
    }
    matches.sort((a, b) => a.tier - b.tier || a.name.length - b.name.length);
    // Dedupe near-duplicate names, keep top 2.
    const top = [];
    const nameKey = (n) =>
      n.toLowerCase().replace(/[^a-z0-9]/g, '').replace('volume', 'vol');
    for (const m of matches) {
      const dup = top.some((t) => {
        const a = nameKey(t.name);
        const b = nameKey(m.name);
        return a === b || (Math.min(a.length, b.length) >= 8 && (a.startsWith(b) || b.startsWith(a)));
      });
      if (!dup) top.push(m);
      if (top.length === 2) break;
    }
    let spot = spotifyByDateTitle.get(`${v.date}|${parts[0]}`);
    if (!spot) {
      const range = spotifyRangeByDateTitle.get(`${v.date}|${parts[0]}`);
      if (range) spot = range;
    }
    if (!spot) {
      for (const m of top) {
        const id = spotifyByReleaseTitle.get(`${m.name}|${parts[0]}`);
        if (id) {
          spot = { id };
          break;
        }
      }
    }
    const entry = top.map((m) => idxOf(m.name));
    if (spot) entry.push(spot.id);
    out[`${v.songId}|${v.date}`] = entry;
    matched++;
    if (spot) withSpotify++;
    if (matchedExamples.length < 15) {
      matchedExamples.push(
        `${v.songTitle} ${v.date} (${v.votes} votes) -> ${top.map((m) => m.name).join('; ')}${spot ? ' [spotify]' : ''}`,
      );
    }
  }

  const payload = { v: 1, releases: releasesList, tracks: out };
  const json = JSON.stringify(payload);
  await writeFile(path.join(DATA_DIR, 'official-releases.json'), json);

  console.log('\n=== AUDIT ===');
  console.log(`Allowlisted releases: ${allowlisted.length}, processed: ${audit.releasesProcessed}`);
  console.log(`Releases with no tracks fetched: ${audit.releasesNoTracks.length}`);
  for (const t of audit.releasesNoTracks) console.log(`  no-tracks: ${t}`);
  console.log(
    `Tracks: ${audit.tracksTotal} total, ${audit.tracksDated} track-dated, ` +
      `${audit.tracksSingleShow} single-show, ${audit.tracksSegmented} segmented, ` +
      `${audit.tracksAmbiguous} ambiguous multi-show`,
  );
  console.log(`Versions matched: ${matched}/${versions.length}, with Spotify link: ${withSpotify}`);
  console.log(`Output: public/data/official-releases.json (${(json.length / 1024).toFixed(1)} KiB, ${releasesList.length} releases named)`);
  console.log('Examples:');
  for (const e of matchedExamples) console.log(`  ${e}`);
  console.log('Segue-pair audit:');
  for (const s of segueAudit.sort((a, b) => b.votes - a.votes).slice(0, 30)) {
    console.log(`  ${s.song} ${s.date} (${s.votes}) -> ${s.matched.join('; ') || 'NO MATCH'} [parts: ${s.perPart.map((p) => p.join('/') || '-').join(' | ')}]`);
  }
  if (audit.ambiguousExamples.length) {
    console.log('Ambiguous multi-show track examples:');
    for (const e of audit.ambiguousExamples.slice(0, 10)) console.log(`  ${e}`);
  }
  // Top versions by votes, for hand audit
  const topVersions = [...versions].sort((a, b) => b.votes - a.votes).slice(0, 50);
  console.log('Top 50 versions by votes:');
  for (const v of topVersions) {
    const e = out[`${v.songId}|${v.date}`];
    const names = e ? e.filter((x) => typeof x === 'number').map((i) => releasesList[i]).join('; ') : '—';
    const spot = e && typeof e[e.length - 1] === 'string' ? ' [spotify]' : '';
    console.log(`  ${v.votes} ${v.songTitle} ${v.date} -> ${names}${spot}`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
