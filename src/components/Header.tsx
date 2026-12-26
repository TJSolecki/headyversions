import { useEffect, useMemo, useRef, useState } from 'react';
import type { IndexSort, SongIndexEntry } from '../types';
import { filterSongs } from '../utils/format';

interface HeaderProps {
  songs: SongIndexEntry[];
  isHome: boolean;
  activeSort: IndexSort;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSelectSort: (sort: IndexSort) => void;
  onNavigateHome: () => void;
  onNavigateSong: (song: SongIndexEntry) => void;
  onRandomSong: () => void;
}

export function Header({
  songs,
  isHome,
  activeSort,
  theme,
  onToggleTheme,
  onSelectSort,
  onNavigateHome,
  onNavigateSong,
  onRandomSong,
}: HeaderProps) {
  const [jumpQuery, setJumpQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    if (!jumpQuery.trim()) return [];
    return filterSongs(songs, jumpQuery).slice(0, 10);
  }, [songs, jumpQuery]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        !isHome &&
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'SELECT'
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isHome]);

  const pickSong = (song: SongIndexEntry) => {
    setJumpQuery('');
    setIsOpen(false);
    inputRef.current?.blur();
    onNavigateSong(song);
  };

  return (
    <header className="hn-header">
      <div className="hn-header-left">
        <a
          href="#/"
          className="hn-brand"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
          }}
        >
          <span className="hn-logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor" focusable="false">
              <path d="M18.7 2.2L14.3 3.9L16.0 4.4L9.7 6.3L13.8 7.1L5.8 10.0L10.8 10.0L3.4 14.0L8.0 14.0L3.4 17.2L6.7 17.2L3.1 22.1L7.5 20.1L8.9 20.9L10.2 19.1L12.1 18.4L9.9 17.9L17.1 15.2L12.1 14.7L19.3 11.8L13.5 11.5L20.1 8.3L15.4 8.1L20.9 5.4L17.1 5.4Z" />
            </svg>
          </span>
          <span>HeadyVersions</span>
        </a>

        <nav className="hn-nav" aria-label="Primary">
          <button
            type="button"
            className={`hn-nav-btn${isHome && activeSort === 'topVotes' ? ' is-active' : ''}`}
            onClick={() => {
              onSelectSort('topVotes');
              onNavigateHome();
            }}
          >
            top
          </button>
          <span className="hn-sep" aria-hidden="true">
            |
          </span>
          <button
            type="button"
            className={`hn-nav-btn${isHome && activeSort === 'totalVersions' ? ' is-active' : ''}`}
            onClick={() => {
              onSelectSort('totalVersions');
              onNavigateHome();
            }}
          >
            most versions
          </button>
          <span className="hn-sep" aria-hidden="true">
            |
          </span>
          <button
            type="button"
            className={`hn-nav-btn${isHome && activeSort === 'alpha' ? ' is-active' : ''}`}
            onClick={() => {
              onSelectSort('alpha');
              onNavigateHome();
            }}
          >
            a–z
          </button>
          <span className="hn-sep" aria-hidden="true">
            |
          </span>
          <button type="button" className="hn-nav-btn" onClick={onRandomSong}>
            random
          </button>
        </nav>
      </div>

      <div className="hn-header-right">
        {!isHome && (
          <div className="hn-jump-wrap" ref={wrapRef}>
            <input
              ref={inputRef}
              id="header-song-jump"
              type="text"
              autoComplete="off"
              spellCheck={false}
              className="hn-jump-input"
              placeholder="jump to song (/)"
              aria-label="Jump to song"
              value={jumpQuery}
              onFocus={() => setIsOpen(true)}
              onChange={(e) => {
                setJumpQuery(e.target.value);
                setCursor(0);
                setIsOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setCursor((c) => Math.min(c + 1, Math.max(matches.length - 1, 0)));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setCursor((c) => Math.max(c - 1, 0));
                } else if (e.key === 'Enter' && matches[cursor]) {
                  e.preventDefault();
                  pickSong(matches[cursor]);
                } else if (e.key === 'Escape') {
                  setIsOpen(false);
                  inputRef.current?.blur();
                }
              }}
            />
            {isOpen && matches.length > 0 && (
              <div className="hn-jump-menu" role="listbox">
                {matches.map((song, idx) => (
                  <button
                    key={song.id}
                    type="button"
                    role="option"
                    aria-selected={idx === cursor}
                    className={`hn-jump-option${idx === cursor ? ' is-active' : ''}`}
                    onMouseEnter={() => setCursor(idx)}
                    onClick={() => pickSong(song)}
                  >
                    <span className="hn-jump-option-title">{song.title}</span>
                    <span className="hn-jump-option-meta">{song.topVotes}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          className="hn-theme-btn"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
        >
          {theme === 'light' ? 'dark' : 'light'}
        </button>
      </div>
    </header>
  );
}
