import { useMemo, useState } from 'react';
import type { EraKey, SongDetail, SongIndexEntry, VersionSort } from '../types';
import { ERAS, formatNumber, formatSyncDate, matchesEra } from '../utils/format';

interface SongViewProps {
  songSummary: SongIndexEntry | null;
  songDetail: SongDetail | null;
  loading: boolean;
  error: string | null;
  onBack: () => void;
}

export function SongView({ songSummary, songDetail, loading, error, onBack }: SongViewProps) {
  const [era, setEra] = useState<EraKey>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [sort, setSort] = useState<VersionSort>('votes');

  const title = songDetail?.title ?? songSummary?.title ?? 'Loading…';
  const totalVersions = songDetail?.totalVersions ?? songSummary?.totalVersions ?? 0;
  const sourceUrl = songDetail?.sourceUrl ?? songSummary?.sourceUrl ?? 'https://headyversion.com/';

  const availableEras = useMemo(() => {
    if (!songDetail) return ERAS.slice(0, 1);
    const years = songDetail.versions.map((v) => v.year).filter((y): y is number => Boolean(y));
    return ERAS.filter((e) => e.key === 'all' || years.some((y) => y >= e.min && y <= e.max));
  }, [songDetail]);

  const availableYears = useMemo(() => {
    if (!songDetail) return [];
    return [...new Set(songDetail.versions.map((v) => v.year).filter((y): y is number => Boolean(y)))].sort(
      (a, b) => a - b
    );
  }, [songDetail]);

  const filteredVersions = useMemo(() => {
    if (!songDetail) return [];
    let list = songDetail.versions.filter((v) => {
      if (!matchesEra(v.year, era)) return false;
      if (yearFilter !== 'all' && String(v.year) !== yearFilter) return false;
      return true;
    });

    list = [...list];
    if (sort === 'votes') {
      list.sort((a, b) => b.votes - a.votes || (a.date || '').localeCompare(b.date || ''));
    } else if (sort === 'oldest') {
      list.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    } else {
      list.sort((a, b) => (b.date || '0000').localeCompare(a.date || '0000'));
    }
    return list;
  }, [songDetail, era, yearFilter, sort]);

  const maxVotes = useMemo(() => {
    if (!songDetail?.versions.length) return 1;
    return Math.max(...songDetail.versions.map((v) => v.votes), 1);
  }, [songDetail]);

  return (
    <section aria-label={`${title} ranked versions`}>
      <div className="hn-song-head">
        <div className="hn-song-title-row">
          <h1 className="hn-song-title">{title}</h1>
          <span className="hn-domain">
            ({formatNumber(totalVersions)} total {totalVersions === 1 ? 'version' : 'versions'})
          </span>
        </div>

        <div className="hn-song-sub">
          <a
            href="#/"
            onClick={(e) => {
              e.preventDefault();
              onBack();
            }}
          >
            ← all songs
          </a>
          {songDetail && (
            <>
              <span className="hn-pipe">|</span>
              <span>
                showing top {songDetail.versions.length} of {formatNumber(totalVersions)}
              </span>
              {songDetail.scrapedAt && (
                <>
                  <span className="hn-pipe">|</span>
                  <span>synced {formatSyncDate(songDetail.scrapedAt)}</span>
                </>
              )}
            </>
          )}
          <span className="hn-pipe">|</span>
          <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
            headyversion.com ↗
          </a>
        </div>
      </div>

      {loading && <div className="hn-empty">Loading ranked versions…</div>}

      {error && !loading && (
        <div className="hn-empty">
          Could not load song data ({error}).
          <button type="button" onClick={onBack}>
            back to songs
          </button>
        </div>
      )}

      {!loading && !error && songDetail && (
        <>
          {songDetail.versions.length > 0 && (
            <div className="hn-filter-row">
              <div className="hn-filter-group">
                <span>era:</span>
                {availableEras.map((e) => (
                  <button
                    key={e.key}
                    type="button"
                    className={`hn-text-btn${era === e.key && yearFilter === 'all' ? ' is-active' : ''}`}
                    onClick={() => {
                      setEra(e.key);
                      setYearFilter('all');
                    }}
                  >
                    {e.shortLabel}
                  </button>
                ))}
              </div>

              <div className="hn-filter-group">
                {availableYears.length > 1 && (
                  <select
                    aria-label="Filter by year"
                    className="hn-select"
                    value={yearFilter}
                    onChange={(e) => {
                      setYearFilter(e.target.value);
                      if (e.target.value !== 'all') setEra('all');
                    }}
                  >
                    <option value="all">all years</option>
                    {availableYears.map((y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ))}
                  </select>
                )}

                <span className="hn-pipe">|</span>
                <span>sort:</span>
                <button
                  type="button"
                  className={`hn-text-btn${sort === 'votes' ? ' is-active' : ''}`}
                  onClick={() => setSort('votes')}
                >
                  votes
                </button>
                <button
                  type="button"
                  className={`hn-text-btn${sort === 'oldest' ? ' is-active' : ''}`}
                  onClick={() => setSort('oldest')}
                >
                  oldest
                </button>
                <button
                  type="button"
                  className={`hn-text-btn${sort === 'newest' ? ' is-active' : ''}`}
                  onClick={() => setSort('newest')}
                >
                  newest
                </button>
              </div>
            </div>
          )}

          {filteredVersions.length === 0 ? (
            <div className="hn-empty">
              {songDetail.versions.length === 0
                ? 'No ranked versions recorded on headyversion.com for this song yet.'
                : 'No versions match the selected era/year filter.'}
              {(era !== 'all' || yearFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setEra('all');
                    setYearFilter('all');
                  }}
                >
                  reset filters
                </button>
              )}
            </div>
          ) : (
            <ol className="hn-list">
              {filteredVersions.map((v) => {
                const pct = Math.max(4, Math.round((v.votes / maxVotes) * 100));
                const listenPrimary = v.relistenUrl || v.headyArchiveUrl || v.archiveSearchUrl;

                return (
                  <li key={`${v.submissionId ?? v.rank}-${v.date ?? ''}`} className="hn-version-row">
                    <div className="hn-version-rank">{v.rank}.</div>

                    <div className="hn-version-score" title={`${v.votes} votes`}>
                      <span className="hn-score-val">{v.votes}</span>
                      <div className="hn-score-bar" aria-hidden="true">
                        <div className="hn-score-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="hn-version-body">
                      <div className="hn-version-head">
                        {listenPrimary ? (
                          <a
                            href={listenPrimary}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hn-version-date"
                          >
                            {v.date || v.dateLabel || 'Unknown date'}
                          </a>
                        ) : (
                          <span className="hn-version-date">{v.date || v.dateLabel || 'Unknown date'}</span>
                        )}
                        {v.venue && <span className="hn-version-venue">{v.venue}</span>}
                      </div>

                      {v.description && <p className="hn-version-note">{v.description}</p>}

                      <div className="hn-subtext">
                        <span className="hn-mono">{v.votes === 1 ? '1 vote' : `${v.votes} votes`}</span>
                        {v.relistenUrl && (
                          <>
                            <span className="hn-pipe">|</span>
                            <a href={v.relistenUrl} target="_blank" rel="noopener noreferrer">
                              relisten
                            </a>
                          </>
                        )}
                        {v.headyArchiveUrl && (
                          <>
                            <span className="hn-pipe">|</span>
                            <a href={v.headyArchiveUrl} target="_blank" rel="noopener noreferrer">
                              archive
                            </a>
                          </>
                        )}
                        {v.archiveSearchUrl && (
                          <>
                            <span className="hn-pipe">|</span>
                            <a href={v.archiveSearchUrl} target="_blank" rel="noopener noreferrer">
                              ia search
                            </a>
                          </>
                        )}
                        {v.submissionUrl && (
                          <>
                            <span className="hn-pipe">|</span>
                            <a href={v.submissionUrl} target="_blank" rel="noopener noreferrer">
                              {v.commentCount === 1 ? '1 comment' : `${v.commentCount} comments`}
                            </a>
                          </>
                        )}
                        {v.showUrl && (
                          <>
                            <span className="hn-pipe">|</span>
                            <a href={v.showUrl} target="_blank" rel="noopener noreferrer">
                              show
                            </a>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {songDetail.hasMorePages && (
            <div className="hn-more-row">
              Showing top {songDetail.versions.length} highest-rated versions cached in this mirror.{' '}
              <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                View all {formatNumber(totalVersions)} versions on headyversion.com ↗
              </a>
            </div>
          )}
        </>
      )}
    </section>
  );
}
