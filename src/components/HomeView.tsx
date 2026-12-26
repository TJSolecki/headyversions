import { useEffect, useMemo, useRef, useState } from 'react';
import type { IndexSort, OfficialReleasesData, ScrapeMeta, SongIndexEntry } from '../types';
import { officialMatch } from '../utils/official';
import { filterSongs, formatNumber, getFirstLetter } from '../utils/format';

interface HomeViewProps {
  songs: SongIndexEntry[];
  meta: ScrapeMeta | null;
  sort: IndexSort;
  onSelectSong: (song: SongIndexEntry) => void;
  official: OfficialReleasesData | null;
}

const LETTERS = ['#', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

export function HomeView({ songs, meta, sort, onSelectSong, official }: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [letter, setLetter] = useState<string>('ALL');
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'Escape' && document.activeElement === searchRef.current) {
        setQuery('');
        searchRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const availableLetters = useMemo(() => {
    const set = new Set<string>();
    for (const s of songs) set.add(getFirstLetter(s.title));
    return set;
  }, [songs]);

  const visibleSongs = useMemo(() => {
    let list = query.trim() ? filterSongs(songs, query) : [...songs];

    if (sort === 'alpha' && letter !== 'ALL' && !query.trim()) {
      list = list.filter((s) => getFirstLetter(s.title) === letter);
    }

    if (sort === 'topVotes') {
      list.sort((a, b) => b.topVotes - a.topVotes || b.totalVersions - a.totalVersions);
    } else if (sort === 'totalVersions') {
      list.sort((a, b) => b.totalVersions - a.totalVersions || b.topVotes - a.topVotes);
    } else {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    return list;
  }, [songs, query, sort, letter]);

  return (
    <section aria-label="Song rankings">
      <h1 className="sr-only">HeadyVersions — Highest-Rated Grateful Dead Songs</h1>

      <div className="hn-search-bar">
        <div className="hn-search-input-wrap">
          <input
            ref={searchRef}
            id="song-search"
            type="text"
            autoComplete="off"
            spellCheck={false}
            className="hn-search-input"
            placeholder="filter songs, venues, years [/]"
            aria-label="Filter songs by title, venue, or year"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && visibleSongs.length === 1) {
                onSelectSong(visibleSongs[0]);
              }
            }}
          />
          {query && (
            <button
              type="button"
              className="hn-clear-btn"
              onClick={() => {
                setQuery('');
                searchRef.current?.focus();
              }}
            >
              clear
            </button>
          )}
        </div>

        <span className="hn-meta-inline">
          {visibleSongs.length}
          {visibleSongs.length !== songs.length ? ` of ${songs.length}` : ''} songs
          {meta ? `, ${formatNumber(meta.capturedVersions)} ranked versions` : ''}
        </span>
      </div>

      {sort === 'alpha' && !query.trim() && (
        <div className="hn-alpha-row" role="navigation" aria-label="Jump by letter">
          <button
            type="button"
            className={`hn-alpha-btn${letter === 'ALL' ? ' is-active' : ''}`}
            onClick={() => setLetter('ALL')}
          >
            all
          </button>
          {LETTERS.map((ch) => (
            <button
              key={ch}
              type="button"
              disabled={!availableLetters.has(ch)}
              className={`hn-alpha-btn${letter === ch ? ' is-active' : ''}`}
              onClick={() => setLetter(ch)}
            >
              {ch}
            </button>
          ))}
        </div>
      )}

      {visibleSongs.length === 0 ? (
        <div className="hn-empty">
          No songs matching &ldquo;{query}&rdquo;.
          <button type="button" onClick={() => setQuery('')}>
            clear filter
          </button>
        </div>
      ) : (
        <ol className="hn-list">
          {visibleSongs.map((song, idx) => {
            const relistenUrl = song.topDate
              ? `https://relisten.net/grateful-dead/${song.topDate.replace(/-/g, '/')}`
              : null;
            const officialTop = officialMatch(official, song.id, song.topDate);

            return (
              <li key={song.id} className="hn-item">
                <div className="hn-rank">{idx + 1}.</div>
                <div className="hn-item-body">
                  <div className="hn-title-row">
                    <a
                      href={`#/song/${song.id}/${song.slug}`}
                      className="hn-title-link"
                      onClick={(e) => {
                        e.preventDefault();
                        onSelectSong(song);
                      }}
                    >
                      {song.title}
                    </a>
                    <span className="hn-domain">
                      ({formatNumber(song.totalVersions)} {song.totalVersions === 1 ? 'version' : 'versions'})
                    </span>
                  </div>

                  {song.topDate ? (
                    <div className="hn-subtext">
                      <span className="hn-mono">
                        <strong>{song.topVotes}</strong> {song.topVotes === 1 ? 'vote' : 'votes'}
                      </span>
                      <span className="hn-pipe">|</span>
                      <span>
                        #1: <span className="hn-mono">{song.topDate}</span>
                        {song.topVenue ? (
                          <>
                            {' '}
                            — <span className="hn-venue">{song.topVenue}</span>
                          </>
                        ) : null}
                      </span>
                      {relistenUrl && (
                        <>
                          <span className="hn-pipe">|</span>
                          <a href={relistenUrl} target="_blank" rel="noopener noreferrer">
                            relisten
                          </a>
                        </>
                      )}
                      {officialTop?.spotifyUrl && (
                        <>
                          <span className="hn-pipe">|</span>
                          <a href={officialTop.spotifyUrl} target="_blank" rel="noopener noreferrer">
                            spotify
                          </a>
                        </>
                      )}
                      {officialTop && officialTop.names.length > 0 && (
                        <>
                          <span className="hn-pipe">|</span>
                          <span className="hn-official">
                            official release: {officialTop.names.join('; ')}
                          </span>
                        </>
                      )}
                    </div>
                  ) : (
                    <div className="hn-subtext">
                      <span>no ranked versions yet</span>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
