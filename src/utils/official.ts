import type { OfficialReleaseMatch, OfficialReleasesData } from '../types';

export function officialMatch(
  data: OfficialReleasesData | null,
  songId: number,
  date: string | null,
): OfficialReleaseMatch | null {
  if (!data || !date) return null;
  const entry = data.tracks[`${songId}|${date}`];
  if (!entry) return null;
  const names = entry
    .filter((x): x is number => typeof x === 'number')
    .map((i) => data.releases[i])
    .filter(Boolean);
  const spotifyId = entry.find((x): x is string => typeof x === 'string');
  if (!names.length && !spotifyId) return null;
  return {
    names,
    spotifyUrl: spotifyId ? `https://open.spotify.com/track/${spotifyId}` : null,
  };
}
