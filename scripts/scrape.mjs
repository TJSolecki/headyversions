import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cheerio from 'cheerio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'public', 'data');
const SONGS_DIR = path.join(DATA_DIR, 'songs');

const BASE_URL = 'https://headyversion.com';
const USER_AGENT = 'HeadyVersionsMirror/1.0 (+https://github.com/TJSolecki/headyversions)';

// Polite crawl settings (configurable via env or CLI flags)
const DELAY_MS = Number(process.env.SCRAPE_DELAY_MS ?? 300);
const JITTER_MS = Number(process.env.SCRAPE_JITTER_MS ?? 120);
const MAX_SONGS = process.env.SCRAPE_MAX_SONGS ? Number(process.env.SCRAPE_MAX_SONGS) : Infinity;
const PAGES_PER_SONG = Number(process.env.SCRAPE_PAGES_PER_SONG ?? 1);
const FORCE = process.argv.includes('--force');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchHtml(url, attempt = 1) {
  const maxAttempts = 4;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (res.status === 429 || res.status >= 500) {
      if (attempt < maxAttempts) {
        const wait = 1500 * Math.pow(2, attempt - 1);
        console.warn(`  [retry ${attempt}] ${res.status} on ${url}, waiting ${wait}ms`);
        await sleep(wait);
        return fetchHtml(url, attempt + 1);
      }
      throw new Error(`HTTP ${res.status} for ${url}`);
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }

    return await res.text();
  } catch (err) {
    if (attempt < maxAttempts) {
      const wait = 1500 * Math.pow(2, attempt - 1);
      console.warn(`  [retry ${attempt}] ${err.message} on ${url}, waiting ${wait}ms`);
      await sleep(wait);
      return fetchHtml(url, attempt + 1);
    }
    throw err;
  }
}

function cleanText(text) {
  return (text || '').replace(/\s+/g, ' ').trim();
}

function parseSongIndex(html) {
  const $ = cheerio.load(html);
  const songs = [];
  const seen = new Set();

  $('table tr').each((_, tr) => {
    const link = $(tr).find('.big_link a[href^="/song/"]').first();
    if (!link.length) return;

    const href = link.attr('href') || '';
    const m = href.match(/^\/song\/(\d+)\/([^/]+)\/([^/]+)\/?$/);
    if (!m) return;

    const id = Number(m[1]);
    if (seen.has(id)) return;
    seen.add(id);

    const band = m[2];
    const slug = m[3];
    const title = cleanText(link.text());
    const countText = cleanText($(tr).find('td').eq(1).text());
    const countMatch = countText.match(/(\d+)/);
    const totalVersions = countMatch ? Number(countMatch[1]) : 0;

    songs.push({
      id,
      slug,
      band,
      title,
      totalVersions,
      sourceUrl: `${BASE_URL}${href}`,
    });
  });

  return songs;
}

function splitDateAndVenue(rawLabel) {
  const cleaned = cleanText(rawLabel);
  const dashIdx = cleaned.indexOf(' - ');
  if (dashIdx === -1) {
    return { dateLabel: cleaned, venue: '' };
  }
  return {
    dateLabel: cleaned.slice(0, dashIdx).trim(),
    venue: cleaned.slice(dashIdx + 3).trim().replace(/,+$/, '').trim(),
  };
}

function parseSongPage(html, songMeta, pageNum = 1) {
  const $ = cheerio.load(html);
  const versions = [];

  $('.s2s_submission').each((_, el) => {
    const node = $(el);
    const scoreEl = node.find('.score').first();
    const scoreText = cleanText(scoreEl.text());
    const votes = Number(scoreText.replace(/[^\d-]/g, '')) || 0;

    const showLink = node.find('.show_date a[href^="/show/"]').first();
    const showHref = showLink.attr('href') || '';
    const showMatch = showHref.match(/^\/show\/(\d+)\/[^/]+\/(\d{4}-\d{2}-\d{2})\/?$/);
    const showId = showMatch ? Number(showMatch[1]) : null;
    const date = showMatch ? showMatch[2] : null;
    const year = date ? Number(date.slice(0, 4)) : null;

    const { dateLabel, venue } = splitDateAndVenue(showLink.text());
    const description = cleanText(node.find('.show_description').first().text());

    const subLink = node.find('.show_links a.view_comments_link, .show_links a[href^="/submission/"]').first();
    const submissionHref = subLink.attr('href') || '';
    const submissionIdMatch = submissionHref.match(/^\/submission\/(\d+)\//);
    const submissionId = submissionIdMatch ? Number(submissionIdMatch[1]) : null;

    const commentCountText = cleanText(subLink.find('span').first().text());
    const commentCount = commentCountText ? Number(commentCountText.replace(/[^\d]/g, '')) || 0 : 0;

    const archiveLinkEl = node.find('.show_links a[href$="/archive/"]').first();
    const archiveHref = archiveLinkEl.attr('href') || (showId ? `/show/${showId}/archive/` : '');
    const headyArchiveUrl = archiveHref ? `${BASE_URL}${archiveHref}` : null;

    // Build independent fallback URLs so links keep working even if headyversion.com is down
    const relistenUrl = date ? `https://relisten.net/grateful-dead/${date.replace(/-/g, '/')}` : null;
    const archiveSearchUrl = date
      ? `https://archive.org/search?query=date%3A${encodeURIComponent(date)}+AND+collection%3AGratefulDead`
      : null;

    versions.push({
      submissionId,
      showId,
      votes,
      date,
      year,
      dateLabel,
      venue,
      description,
      commentCount,
      showUrl: showHref ? `${BASE_URL}${showHref}` : null,
      submissionUrl: submissionHref ? `${BASE_URL}${submissionHref}` : null,
      headyArchiveUrl,
      relistenUrl,
      archiveSearchUrl,
      page: pageNum,
    });
  });

  const hasNextPage = $(`a[href*="page=${pageNum + 1}"]`).length > 0;
  return { versions, hasNextPage };
}

async function fetchSong(song) {
  const allVersions = [];
  let hasMore = false;

  if (song.totalVersions === 0) {
    return {
      ...song,
      versions: [],
      hasMorePages: false,
      scrapedAt: new Date().toISOString(),
    };
  }

  for (let page = 1; page <= PAGES_PER_SONG; page++) {
    const url = page === 1 ? song.sourceUrl : `${song.sourceUrl}?page=${page}`;
    const html = await fetchHtml(url);
    const { versions, hasNextPage } = parseSongPage(html, song, page);
    allVersions.push(...versions);
    hasMore = hasNextPage;
    if (!hasNextPage) break;
    await sleep(DELAY_MS + Math.floor(Math.random() * JITTER_MS));
  }

  // Deduplicate by submissionId or showId+date and assign explicit ranks
  const seen = new Set();
  const deduped = [];
  for (const v of allVersions) {
    const key = v.submissionId ?? `${v.showId}-${v.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(v);
  }

  deduped.sort((a, b) => b.votes - a.votes || (a.date || '').localeCompare(b.date || ''));
  const ranked = deduped.map((v, idx) => ({ rank: idx + 1, ...v }));

  return {
    ...song,
    versions: ranked,
    hasMorePages: hasMore || song.totalVersions > ranked.length,
    scrapedAt: new Date().toISOString(),
  };
}

function buildIndexEntry(songData) {
  const top = songData.versions[0] || null;
  const years = [...new Set(songData.versions.map((v) => v.year).filter(Boolean))].sort((a, b) => a - b);
  const topVotesSum = songData.versions.reduce((sum, v) => sum + v.votes, 0);

  return {
    id: songData.id,
    slug: songData.slug,
    band: songData.band,
    title: songData.title,
    totalVersions: songData.totalVersions,
    capturedVersions: songData.versions.length,
    topVotes: top ? top.votes : 0,
    topDate: top ? top.date : null,
    topDateLabel: top ? top.dateLabel : null,
    topVenue: top ? top.venue : null,
    topVotesSum,
    years,
    hasMorePages: songData.hasMorePages,
    sourceUrl: songData.sourceUrl,
  };
}

async function main() {
  await mkdir(SONGS_DIR, { recursive: true });

  console.log(`Fetching song index from ${BASE_URL}/search/all/?order=count ...`);
  const indexHtml = await fetchHtml(`${BASE_URL}/search/all/?order=count`);
  let songs = parseSongIndex(indexHtml);
  console.log(`Discovered ${songs.length} unique songs.`);

  if (Number.isFinite(MAX_SONGS)) {
    songs = songs.slice(0, MAX_SONGS);
    console.log(`Limiting run to first ${songs.length} songs (SCRAPE_MAX_SONGS).`);
  }

  const indexEntries = [];
  const errors = [];
  let fetched = 0;
  let cached = 0;
  let totalCapturedVersions = 0;

  for (let i = 0; i < songs.length; i++) {
    const song = songs[i];
    const outPath = path.join(SONGS_DIR, `${song.id}.json`);
    let songData = null;

    if (!FORCE && existsSync(outPath)) {
      try {
        songData = JSON.parse(await readFile(outPath, 'utf-8'));
        cached++;
      } catch {
        songData = null;
      }
    }

    if (!songData) {
      try {
        songData = await fetchSong(song);
        await writeFile(outPath, JSON.stringify(songData));
        fetched++;
        if (fetched % 25 === 0 || i === songs.length - 1 || fetched <= 3) {
          console.log(
            `[${i + 1}/${songs.length}] ${song.title} -> ${songData.versions.length} versions (top: ${
              songData.versions[0]?.votes ?? 0
            } votes)`
          );
        }
        if (i < songs.length - 1 && song.totalVersions > 0) {
          await sleep(DELAY_MS + Math.floor(Math.random() * JITTER_MS));
        }
      } catch (err) {
        console.error(`[ERROR] ${song.id} ${song.title}: ${err.message}`);
        errors.push({ id: song.id, title: song.title, url: song.sourceUrl, error: err.message });
        continue;
      }
    }

    totalCapturedVersions += songData.versions.length;
    indexEntries.push(buildIndexEntry(songData));
  }

  // Sort index by highest top-version votes desc by default
  indexEntries.sort((a, b) => b.topVotes - a.topVotes || b.totalVersions - a.totalVersions);

  await writeFile(path.join(DATA_DIR, 'songs-index.json'), JSON.stringify(indexEntries));
  const meta = {
    source: BASE_URL,
    scrapedAt: new Date().toISOString(),
    songCount: indexEntries.length,
    capturedVersions: totalCapturedVersions,
    pagesPerSong: PAGES_PER_SONG,
    fetched,
    cached,
    errorCount: errors.length,
    errors,
  };
  await writeFile(path.join(DATA_DIR, 'meta.json'), JSON.stringify(meta, null, 2));

  console.log('\nDone!');
  console.log(JSON.stringify({ ...meta, errors: errors.slice(0, 5) }, null, 2));
}

main().catch((err) => {
  console.error('Fatal scrape error:', err);
  process.exit(1);
});
