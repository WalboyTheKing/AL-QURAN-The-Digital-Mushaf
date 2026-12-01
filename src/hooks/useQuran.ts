import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getCachedMushafPage,
  getChapters,
  getJuzs,
  getMushafPage,
  getPageForHizb,
  getPageForJuz,
  getPageForRub,
  getPageForVerse,
  prefetchMushafPages,
} from '../services/quranApi';
import type {
  BookmarkItem,
  JuzMapping,
  LastReadPosition,
  MushafPageData,
  ReadingSettings,
  Surah,
} from '../types/quran';
import { clampPage, getSpreadPages, parseVerseKey } from '../utils/quranPagination';

const BOOKMARKS_KEY = 'mushaf_bookmarks_v1';
const LAST_READ_KEY = 'mushaf_last_read_v1';
const RECENT_READS_KEY = 'mushaf_recent_reads_v1';
const SETTINGS_KEY = 'mushaf_settings_v1';

export const DEFAULT_READING_SETTINGS: ReadingSettings = {
  theme: 'day',
  brightness: 100,
  readingMode: 'arabic',
  showVerseNumbers: true,
  arabicFontSize: 24,
  lineHeightScale: 2.0,
  translationIds: [136],
};

function sanitizeSettings(raw: Partial<ReadingSettings> | null | undefined): ReadingSettings {
  const src = raw ?? {};
  const theme =
    src.theme === 'day' || src.theme === 'sepia' || src.theme === 'night'
      ? src.theme
      : DEFAULT_READING_SETTINGS.theme;
  const readingMode =
    src.readingMode === 'arabic' || src.readingMode === 'translation'
      ? src.readingMode
      : DEFAULT_READING_SETTINGS.readingMode;
  const brightnessNum = Number(src.brightness);
  const brightness = Number.isFinite(brightnessNum)
    ? Math.max(65, Math.min(110, Math.round(brightnessNum)))
    : DEFAULT_READING_SETTINGS.brightness;
  const fontSizeNum = Number(src.arabicFontSize);
  const arabicFontSize = Number.isFinite(fontSizeNum)
    ? Math.max(18, Math.min(38, Math.round(fontSizeNum)))
    : DEFAULT_READING_SETTINGS.arabicFontSize;
  const lineHeightNum = Number(src.lineHeightScale);
  const lineHeightScale = Number.isFinite(lineHeightNum)
    ? Math.max(1.6, Math.min(2.5, Math.round(lineHeightNum * 10) / 10))
    : DEFAULT_READING_SETTINGS.lineHeightScale;
  const showVerseNumbers =
    typeof src.showVerseNumbers === 'boolean'
      ? src.showVerseNumbers
      : DEFAULT_READING_SETTINGS.showVerseNumbers;
  const validTranslationIds = Array.isArray(src.translationIds)
    ? src.translationIds.filter((id): id is number => typeof id === 'number' && Number.isFinite(id))
    : [];
  const translationIds =
    validTranslationIds.length > 0
      ? Array.from(new Set(validTranslationIds))
      : DEFAULT_READING_SETTINGS.translationIds;

  return {
    theme,
    brightness,
    readingMode,
    showVerseNumbers,
    arabicFontSize,
    lineHeightScale,
    translationIds,
  };
}

function applyThemeClasses(theme: ReadingSettings['theme']): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.classList.remove('theme-sepia', 'theme-night', 'dark');
  if (theme === 'sepia') {
    root.classList.add('theme-sepia');
  } else if (theme === 'night') {
    root.classList.add('theme-night', 'dark');
  }
}

function persistSettingsToStorage(next: ReadingSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useQuran() {
  const [surahs, setSurahs] = useState<Surah[]>([]);
  const [juzs, setJuzs] = useState<JuzMapping[]>([]);
  const [surahsLoading, setSurahsLoading] = useState(true);

  const [lastRead, setLastRead] = useState<LastReadPosition | null>(() =>
    readStorage<LastReadPosition | null>(LAST_READ_KEY, null),
  );
  const [recentReads, setRecentReads] = useState<LastReadPosition[]>(() => {
    const stored = readStorage<LastReadPosition[]>(RECENT_READS_KEY, []);
    if (stored.length > 0) return stored;
    const single = readStorage<LastReadPosition | null>(LAST_READ_KEY, null);
    return single ? [single] : [];
  });

  const [currentPage, setCurrentPage] = useState<number>(() =>
    clampPage(readStorage<LastReadPosition | null>(LAST_READ_KEY, null)?.pageNumber ?? 1),
  );

  const [isSpreadMode, setIsSpreadMode] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
  );

  const [pagesMap, setPagesMap] = useState<Record<number, MushafPageData>>({});
  const [loadingPages, setLoadingPages] = useState<Record<number, boolean>>({});
  const [pageError, setPageError] = useState<string | null>(null);

  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() =>
    readStorage<BookmarkItem[]>(BOOKMARKS_KEY, []),
  );

  const [settings, setSettings] = useState<ReadingSettings>(() =>
    sanitizeSettings(readStorage<Partial<ReadingSettings>>(SETTINGS_KEY, {})),
  );

  const surahsRef = useRef<Surah[]>([]);
  surahsRef.current = surahs;
  const lastReadRef = useRef<LastReadPosition | null>(lastRead);
  lastReadRef.current = lastRead;

  // Responsive desktop/wide-tablet 2-page spread vs mobile/narrow-tablet 1-page view
  useEffect(() => {
    const handleResize = () => {
      setIsSpreadMode(window.innerWidth >= 900);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Sync theme classes & persistence to <html> and localStorage
  useEffect(() => {
    applyThemeClasses(settings.theme);
    persistSettingsToStorage(settings);
  }, [settings]);

  // Persist bookmarks
  useEffect(() => {
    try {
      localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarks));
    } catch {
      // Ignore storage errors
    }
  }, [bookmarks]);

  // Load 114 surahs and 30 juzs
  useEffect(() => {
    let active = true;
    Promise.all([getChapters(), getJuzs()])
      .then(([chaptersData, juzsData]) => {
        if (!active) return;
        setSurahs(chaptersData);
        setJuzs(juzsData);
      })
      .catch(() => {
        // Error handled on page load UI if offline
      })
      .finally(() => {
        if (active) setSurahsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const ensurePageLoaded = useCallback(async (page: number) => {
    const clamped = clampPage(page);
    const cached = getCachedMushafPage(clamped);
    if (cached) {
      setPagesMap((prev) => (prev[clamped] ? prev : { ...prev, [clamped]: cached }));
      return cached;
    }

    setLoadingPages((prev) => ({ ...prev, [clamped]: true }));
    setPageError(null);
    try {
      const data = await getMushafPage(clamped);
      setPagesMap((prev) => ({ ...prev, [clamped]: data }));
      return data;
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Erreur de chargement de la page du Mushaf.';
      setPageError(message);
      return null;
    } finally {
      setLoadingPages((prev) => ({ ...prev, [clamped]: false }));
    }
  }, []);

  // Preload opening pages (1 & 2) immediately so opening the Mushaf never flashes a loader
  useEffect(() => {
    prefetchMushafPages([1, 2]);
  }, []);

  // Load current visible page(s) and prefetch neighbors
  useEffect(() => {
    const pagesToLoad = isSpreadMode
      ? (() => {
          const { rightPage, leftPage } = getSpreadPages(currentPage);
          return rightPage === leftPage ? [rightPage] : [rightPage, leftPage];
        })()
      : [currentPage];

    for (const p of pagesToLoad) {
      void ensurePageLoaded(p);
    }

    const base = pagesToLoad[0];
    prefetchMushafPages([
      base - 3,
      base - 2,
      base - 1,
      base + 1,
      base + 2,
      base + 3,
      base + 4,
      base + 5,
    ]);
  }, [currentPage, isSpreadMode, ensurePageLoaded]);

  const recordRecentRead = useCallback(
    (pageNumber: number, verseKey?: string, explicitSurahId?: number) => {
      const clamped = clampPage(pageNumber);
      const surahId =
        explicitSurahId ??
        (verseKey
          ? parseVerseKey(verseKey).surahId
          : pagesMap[clamped]?.verses[0]
            ? parseVerseKey(pagesMap[clamped].verses[0].verse_key).surahId
            : 1);

      const entry: LastReadPosition = {
        pageNumber: clamped,
        surahId,
        verseKey,
        updatedAt: Date.now(),
      };

      lastReadRef.current = entry;
      setLastRead(entry);
      try {
        localStorage.setItem(LAST_READ_KEY, JSON.stringify(entry));
      } catch {
        // Ignore storage errors
      }

      setRecentReads((prev) => {
        const filtered = prev.filter((item) => {
          if (verseKey) {
            return item.verseKey !== verseKey;
          }
          return item.pageNumber !== clamped || Boolean(item.verseKey);
        });
        const next = [entry, ...filtered].slice(0, 6);
        try {
          localStorage.setItem(RECENT_READS_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    [pagesMap],
  );

  // Persist last read position when navigating to a page that doesn't already have an exact verse recorded
  useEffect(() => {
    const pageData = pagesMap[currentPage];
    const firstVerse = pageData?.verses[0];
    if (!firstVerse) return;

    const existing = lastReadRef.current;
    if (!existing && currentPage === 1) {
      return;
    }

    if (
      existing &&
      existing.verseKey &&
      (existing.pageNumber === currentPage ||
        (isSpreadMode &&
          (() => {
            const spread = getSpreadPages(currentPage);
            return (
              existing.pageNumber === spread.leftPage ||
              existing.pageNumber === spread.rightPage
            );
          })()))
    ) {
      return;
    }

    const surahId = parseVerseKey(firstVerse.verse_key).surahId;
    const nextLastRead: LastReadPosition = {
      pageNumber: currentPage,
      surahId,
      verseKey: firstVerse.verse_key,
      updatedAt: Date.now(),
    };
    lastReadRef.current = nextLastRead;
    setLastRead(nextLastRead);
    try {
      localStorage.setItem(LAST_READ_KEY, JSON.stringify(nextLastRead));
    } catch {
      // Ignore storage errors
    }
    setRecentReads((prev) => {
      // Keep explicit verse reads at the top if on the same page
      const existingOnPage = prev.find((r) => r.pageNumber === currentPage);
      if (existingOnPage) return prev;
      const next = [nextLastRead, ...prev].slice(0, 6);
      try {
        localStorage.setItem(RECENT_READS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, [currentPage, isSpreadMode, pagesMap]);

  const goToPage = useCallback((page: number) => {
    const clamped = clampPage(page);
    setCurrentPage(clamped);
  }, []);

  const nextSpreadOrPage = useCallback(() => {
    setCurrentPage((prev) => {
      if (isSpreadMode) {
        const { leftPage } = getSpreadPages(prev);
        return clampPage(leftPage + 1);
      }
      return clampPage(prev + 1);
    });
  }, [isSpreadMode]);

  const prevSpreadOrPage = useCallback(() => {
    setCurrentPage((prev) => {
      if (isSpreadMode) {
        const { rightPage } = getSpreadPages(prev);
        return clampPage(rightPage - 2);
      }
      return clampPage(prev - 1);
    });
  }, [isSpreadMode]);

  const goToSurah = useCallback(
    (surahId: number) => {
      const found = surahsRef.current.find((s) => s.id === surahId);
      if (found) {
        const startPage = found.pages[0];
        goToPage(startPage);
        recordRecentRead(startPage, `${surahId}:1`, surahId);
      }
    },
    [goToPage, recordRecentRead],
  );

  const goToJuz = useCallback(
    async (juzNumber: number) => {
      const page = await getPageForJuz(juzNumber);
      goToPage(page);
    },
    [goToPage],
  );

  const goToHizb = useCallback(
    async (hizbNumber: number) => {
      const page = await getPageForHizb(hizbNumber);
      goToPage(page);
    },
    [goToPage],
  );

  const goToRub = useCallback(
    async (rubNumber: number) => {
      const page = await getPageForRub(rubNumber);
      goToPage(page);
    },
    [goToPage],
  );

  const goToVerse = useCallback(
    async (surahId: number, verseNumber: number): Promise<number> => {
      const verseKey = `${surahId}:${verseNumber}`;
      const page = await getPageForVerse(verseKey);
      goToPage(page);
      recordRecentRead(page, verseKey, surahId);
      return page;
    },
    [goToPage, recordRecentRead],
  );

  const togglePageBookmark = useCallback(
    (pageNumber: number, verseKey?: string) => {
      const pageData = pagesMap[pageNumber];
      const surahId = verseKey
        ? parseVerseKey(verseKey).surahId
        : (pageData?.surahIds[0] ?? 1);
      const surah = surahsRef.current.find((s) => s.id === surahId);
      const id = verseKey ? `verse:${verseKey}` : `page:${pageNumber}`;

      setBookmarks((prev) => {
        const exists = prev.some((b) => b.id === id);
        if (exists) {
          return prev.filter((b) => b.id !== id);
        }
        const item: BookmarkItem = {
          id,
          pageNumber,
          surahId,
          surahName: surah?.name_simple ?? `Sourate ${surahId}`,
          surahArabic: surah?.name_arabic ?? '',
          verseKey,
          createdAt: Date.now(),
        };
        return [item, ...prev];
      });
    },
    [pagesMap],
  );

  const removeBookmark = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const updateSettings = useCallback((patch: Partial<ReadingSettings>) => {
    setSettings((prev) => {
      const next = sanitizeSettings({ ...prev, ...patch });
      applyThemeClasses(next.theme);
      persistSettingsToStorage(next);
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    const next = { ...DEFAULT_READING_SETTINGS };
    applyThemeClasses(next.theme);
    persistSettingsToStorage(next);
    setSettings(next);
  }, []);

  const surahsById = useMemo(() => {
    const map: Record<number, Surah> = {};
    for (const s of surahs) map[s.id] = s;
    return map;
  }, [surahs]);

  return {
    surahs,
    surahsById,
    juzs,
    surahsLoading,
    currentPage,
    isSpreadMode,
    pagesMap,
    loadingPages,
    pageError,
    bookmarks,
    lastRead,
    recentReads,
    settings,
    goToPage,
    nextSpreadOrPage,
    prevSpreadOrPage,
    goToSurah,
    goToJuz,
    goToHizb,
    goToRub,
    goToVerse,
    ensurePageLoaded,
    recordRecentRead,
    togglePageBookmark,
    removeBookmark,
    updateSettings,
    resetSettings,
  };
}
