export interface SongIndexEntry {
  id: number;
  slug: string;
  band: string;
  title: string;
  totalVersions: number;
  capturedVersions: number;
  topVotes: number;
  topDate: string | null;
  topDateLabel: string | null;
  topVenue: string | null;
  topVotesSum: number;
  years: number[];
  hasMorePages: boolean;
  sourceUrl: string;
}

export interface SongVersion {
  rank: number;
  submissionId: number | null;
  showId: number | null;
  votes: number;
  date: string | null;
  year: number | null;
  dateLabel: string;
  venue: string;
  description: string;
  commentCount: number;
  showUrl: string | null;
  submissionUrl: string | null;
  headyArchiveUrl: string | null;
  relistenUrl: string | null;
  archiveSearchUrl: string | null;
  page: number;
}

export interface SongDetail {
  id: number;
  slug: string;
  band: string;
  title: string;
  totalVersions: number;
  sourceUrl: string;
  versions: SongVersion[];
  hasMorePages: boolean;
  scrapedAt: string;
}

export interface ScrapeMeta {
  source: string;
  scrapedAt: string;
  songCount: number;
  capturedVersions: number;
  pagesPerSong: number;
  errorCount: number;
}

export type IndexSort = 'topVotes' | 'totalVersions' | 'alpha';
export type VersionSort = 'votes' | 'oldest' | 'newest';

export type EraKey = 'all' | '65-70' | '71-74' | '75-78' | '79-90' | '91-95';

export interface EraDef {
  key: EraKey;
  label: string;
  shortLabel: string;
  min: number;
  max: number;
}

export interface OfficialReleasesData {
  v: number;
  releases: string[];
  // key: `${songId}|${showDate}` -> [releaseIndex, releaseIndex?, spotifyTrackId?]
  tracks: Record<string, Array<number | string>>;
}

export interface OfficialReleaseMatch {
  names: string[];
  spotifyUrl: string | null;
}
