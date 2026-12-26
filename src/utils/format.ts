import type { EraDef, EraKey, SongIndexEntry } from '../types';

export const ERAS: EraDef[] = [
  { key: 'all', label: 'All Eras', shortLabel: 'All', min: 1965, max: 1995 },
  { key: '65-70', label: "Primal ('65–'70)", shortLabel: "'65–'70", min: 1965, max: 1970 },
  { key: '71-74', label: "Early '70s ('71–'74)", shortLabel: "'71–'74", min: 1971, max: 1974 },
  { key: '75-78', label: "Mid/Late '70s ('75–'78)", shortLabel: "'75–'78", min: 1975, max: 1978 },
  { key: '79-90', label: "Brent Era ('79–'90)", shortLabel: "'79–'90", min: 1979, max: 1990 },
  { key: '91-95', label: "Final Years ('91–'95)", shortLabel: "'91–'95", min: 1991, max: 1995 },
];

export function matchesEra(year: number | null, era: EraKey): boolean {
  if (era === 'all') return true;
  if (!year) return false;
  const def = ERAS.find((e) => e.key === era);
  if (!def) return true;
  return year >= def.min && year <= def.max;
}

export function formatShortDate(isoDate: string | null, fallbackLabel?: string | null): string {
  if (!isoDate) return fallbackLabel || 'Unknown date';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return fallbackLabel || isoDate;
  const [y, m, d] = parts;
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthIdx = Number(m) - 1;
  if (monthIdx < 0 || monthIdx > 11) return fallbackLabel || isoDate;
  return `${monthNames[monthIdx]} ${Number(d)}, ${y}`;
}

export function formatSlashDate(isoDate: string | null): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return '';
  const [y, m, d] = parts;
  return `${Number(m)}/${Number(d)}/${y.slice(-2)}`;
}

export function formatSyncDate(isoString: string | null | undefined): string {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

const SONG_SHORTHAND: Record<string, string[]> = {
  pitb: ["playin'", 'playing'],
  too: ['the other one'],
  'china rider': ['china cat'],
  'scarlet fire': ['scarlet begonias'],
  nfa: ['not fade away'],
  gdtrfb: ['goin down the road'],
  tleo: ['they love each other'],
  biodyn: ['beat it on down'],
  beon: ['beat it on down'],
  fotm: ['fire on the mountain'],
  fotd: ['friend of the devil'],
  dancin: ['dancing'],
  ujb: ["uncle john's band"],
  minglewood: ['minglewood'],
  samson: ['samson and delilah'],
  tennessee: ['tennessee jed'],
  dew: ['morning dew'],
  ds: ['dark star'],
  wrs: ['weather report suite'],
  hcs: ['here comes sunshine'],
  help: ['help on the way'],
  slip: ['slipknot'],
  frank: ["franklin's tower"],
  'help slip frank': ['help on the way'],
  st: ['st. stephen', 'saint stephen'],
};

function normalize(str: string): string {
  return str
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterSongs(songs: SongIndexEntry[], rawQuery: string): SongIndexEntry[] {
  const q = normalize(rawQuery);
  if (!q) return songs;

  const aliases = SONG_SHORTHAND[q] || [];
  const tokens = q.split(' ').filter(Boolean);

  return songs.filter((song) => {
    const titleNorm = normalize(song.title);
    const venueNorm = normalize(song.topVenue || '');
    const slash = song.topDate ? formatSlashDate(song.topDate) : '';
    const dateNorm = normalize(`${song.topDate || ''} ${song.topDateLabel || ''} ${slash}`);
    const yearsStr = song.years.join(' ');
    const haystack = `${titleNorm} ${venueNorm} ${dateNorm} ${yearsStr}`;

    if (aliases.some((alias) => titleNorm.includes(normalize(alias)))) return true;
    return tokens.every((tok) => haystack.includes(tok));
  });
}

export function getFirstLetter(title: string): string {
  const trimmed = title.trim().replace(/^['"“”]+/, '');
  const ch = trimmed.charAt(0).toUpperCase();
  return /[A-Z]/.test(ch) ? ch : '#';
}
