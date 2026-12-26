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
              {/* 13-point bolt path from the fan vector at acdell.com (personal, non-commercial use) */}
              <path transform="translate(-10.43 -9.04) scale(0.07039)" d="M 398 153 L 346 175 L 370 180 L 296 212 L 346 221 C 346 221 330 227 300 243 C 270 259 256 271 256 271 L 311 269 C 311 269 299 276 273 295 C 247 313 223 331 223 331 C 223 331 247 330 259 329 C 270 328 279 327 279 327 C 279 327 263 339 251 349 C 239 359 222 375 222 375 L 263 374 L 225 445 C 225 445 243 440 259 435 C 275 431 290 427 290 427 L 272 417 L 328 395 C 328 395 321 392 311 391 C 310 390 307 390 307 390 L 297 389 L 317 380 C 317 380 336 371 342 368 C 357 361 383 347 383 347 L 321 344 L 341 335 C 341 335 354 327 361 323 C 378 313 405 293 405 293 L 339 294 L 415 244 C 415 244 402 242 383 241 C 365 239 359 238 359 238 C 359 238 375 227 388 214 C 402 201 410 191 410 191 L 378 198 Z" />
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
