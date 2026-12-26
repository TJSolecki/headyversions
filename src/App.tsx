import { useCallback, useEffect, useMemo, useState } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { SongView } from './components/SongView';
import type { IndexSort, OfficialReleasesData, ScrapeMeta, SongDetail, SongIndexEntry } from './types';

function parseSongIdFromHash(hash: string): number | null {
  const m = hash.match(/^#\/song\/(\d+)/);
  return m ? Number(m[1]) : null;
}

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem('hv-theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage failures
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

interface SongFetchState {
  id: number | null;
  data: SongDetail | null;
  error: string | null;
}

export function App() {
  const [songs, setSongs] = useState<SongIndexEntry[]>([]);
  const [meta, setMeta] = useState<ScrapeMeta | null>(null);
  const [official, setOfficial] = useState<OfficialReleasesData | null>(null);
  const [indexLoading, setIndexLoading] = useState(true);
  const [indexError, setIndexError] = useState<string | null>(null);

  const [activeSongId, setActiveSongId] = useState<number | null>(() =>
    parseSongIdFromHash(window.location.hash)
  );
  const [sort, setSort] = useState<IndexSort>('topVotes');
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);

  const [songCache, setSongCache] = useState<Record<number, SongDetail>>({});
  const [songFetch, setSongFetch] = useState<SongFetchState>({ id: null, data: null, error: null });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('hv-theme', theme);
    } catch {
      // ignore storage failures
    }
  }, [theme]);

  useEffect(() => {
    const onHashChange = () => {
      setActiveSongId(parseSongIdFromHash(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      fetch('./data/songs-index.json').then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<SongIndexEntry[]>;
      }),
      fetch('./data/meta.json')
        .then((r) => (r.ok ? (r.json() as Promise<ScrapeMeta>) : null))
        .catch(() => null),
      fetch('./data/official-releases.json')
        .then((r) => (r.ok ? (r.json() as Promise<OfficialReleasesData>) : null))
        .catch(() => null),
    ])
      .then(([indexData, metaData, officialData]) => {
        if (cancelled) return;
        setSongs(indexData);
        setMeta(metaData);
        setOfficial(officialData);
        setIndexLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setIndexError(err instanceof Error ? err.message : String(err));
        setIndexLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const activeSongSummary = useMemo(
    () => (activeSongId !== null ? songs.find((s) => s.id === activeSongId) ?? null : null),
    [songs, activeSongId]
  );

  const cachedSong = activeSongId !== null ? songCache[activeSongId] ?? null : null;
  const currentDetail =
    cachedSong ?? (activeSongId !== null && songFetch.id === activeSongId ? songFetch.data : null);
  const currentError =
    activeSongId !== null && !cachedSong && songFetch.id === activeSongId ? songFetch.error : null;
  const currentLoading = activeSongId !== null && !cachedSong && !currentDetail && !currentError;

  useEffect(() => {
    if (activeSongId === null || cachedSong) return;

    let cancelled = false;
    fetch(`./data/songs/${activeSongId}.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<SongDetail>;
      })
      .then((data) => {
        if (cancelled) return;
        setSongCache((prev) => ({ ...prev, [activeSongId]: data }));
        setSongFetch({ id: activeSongId, data, error: null });
      })
      .catch((err) => {
        if (cancelled) return;
        setSongFetch({
          id: activeSongId,
          data: null,
          error: err instanceof Error ? err.message : String(err),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [activeSongId, cachedSong]);

  useEffect(() => {
    if (activeSongId === null) {
      document.title = 'HeadyVersions — Top-Rated Grateful Dead Versions';
    } else if (currentDetail?.title) {
      document.title = `${currentDetail.title} — HeadyVersions`;
    } else if (activeSongSummary?.title) {
      document.title = `${activeSongSummary.title} — HeadyVersions`;
    }
  }, [activeSongId, currentDetail, activeSongSummary]);

  const navigateHome = useCallback(() => {
    if (window.location.hash !== '#/' && window.location.hash !== '') {
      window.location.hash = '#/';
    } else {
      setActiveSongId(null);
      window.scrollTo({ top: 0 });
    }
  }, []);

  const navigateSong = useCallback((song: SongIndexEntry) => {
    window.location.hash = `#/song/${song.id}/${song.slug}`;
  }, []);

  const openRandomSong = useCallback(() => {
    const candidates = songs.filter((s) => s.capturedVersions > 0);
    if (!candidates.length) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    navigateSong(pick);
  }, [songs, navigateSong]);

  return (
    <div className="hn-shell">
      <Header
        songs={songs}
        isHome={activeSongId === null}
        activeSort={sort}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
        onSelectSort={setSort}
        onNavigateHome={navigateHome}
        onNavigateSong={navigateSong}
        onRandomSong={openRandomSong}
      />

      <main className="hn-main">
        {activeSongId !== null ? (
          <SongView
            key={activeSongId}
            songSummary={activeSongSummary}
            songDetail={currentDetail}
            loading={currentLoading}
            error={currentError}
            onBack={navigateHome}
            official={official}
          />
        ) : indexLoading ? (
          <div className="hn-empty">Loading song index…</div>
        ) : indexError ? (
          <div className="hn-empty">Failed to load song index ({indexError}).</div>
        ) : (
          <HomeView songs={songs} meta={meta} sort={sort} onSelectSong={navigateSong} official={official} />
        )}
      </main>

      <Footer />
    </div>
  );
}

export default App;
