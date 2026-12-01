import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookMarked,
  Compass,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import { HifzPanel } from './components/audio/HifzPanel';
import { QuranAudioPlayer } from './components/audio/QuranAudioPlayer';
import { VoiceManagerModal } from './components/audio/VoiceManagerModal';
import { MushafBook } from './components/mushaf/MushafBook';
import { MushafHome } from './components/mushaf/MushafHome';
import { NavigationDrawer, type NavTab } from './components/navigation/NavigationDrawer';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { ReadingSettings } from './components/settings/ReadingSettings';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useHifzProgress } from './hooks/useHifzProgress';
import { useOfflineAudio } from './hooks/useOfflineAudio';
import { useQuran } from './hooks/useQuran';
import { DEFAULT_MISHARY_RECITER } from './services/audioService';
import type { QuranVerse } from './types/quran';
import {
  clampPage,
  isPageVisibleInSpread,
  parseVerseKey,
  TOTAL_MUSHAF_PAGES,
} from './utils/quranPagination';

export default function App() {
  const {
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
  } = useQuran();

  const [isBookOpen, setIsBookOpen] = useState(false);
  const [justOpened, setJustOpened] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [navDrawerTab, setNavDrawerTab] = useState<NavTab>('surahs');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hifzPanelOpen, setHifzPanelOpen] = useState(false);
  const [voiceManagerOpen, setVoiceManagerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showAudioInFullscreen, setShowAudioInFullscreen] = useState(() => {
    try {
      const saved = localStorage.getItem('mushaf_fullscreen_audio_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [exitHintVisible, setExitHintVisible] = useState(false);
  const [quickPageInput, setQuickPageInput] = useState(String(currentPage));
  const [requestedVerseKey, setRequestedVerseKey] = useState<string | null>(null);
  const [pendingPlayVerse, setPendingPlayVerse] = useState<{
    surahId: number;
    verseNumber: number;
    verseKey: string;
  } | null>(null);

  const closingViaUiRef = useRef(false);
  const lastBackPressAtRef = useRef(0);
  const exitHintTimerRef = useRef<number | null>(null);
  const notifySurahDownloadedRef = useRef<
    ((reciterId: string, surahId: number) => void) | null
  >(null);

  useEffect(() => {
    setQuickPageInput(String(currentPage));
  }, [currentPage]);

  const applyNativeImmersive = useCallback((enabled: boolean) => {
    const win = window as unknown as {
      AndroidBridge?: { setImmersiveMode?: (enable: boolean) => void };
    };
    win.AndroidBridge?.setImmersiveMode?.(enabled);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreen(false);
        applyNativeImmersive(false);
      } else {
        setIsFullscreen(true);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [applyNativeImmersive]);

  const exitFullscreenCleanly = useCallback(() => {
    setIsFullscreen(false);
    applyNativeImmersive(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
  }, [applyNativeImmersive]);

  const handleToggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev;
      applyNativeImmersive(next);
      if (next) {
        if (!document.fullscreenElement) {
          void document.documentElement.requestFullscreen?.().catch(() => {});
        }
      } else if (document.fullscreenElement) {
        void document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, [applyNativeImmersive]);

  const pushMushafHistoryState = useCallback(() => {
    try {
      if (window.history.state?.view !== 'mushaf') {
        window.history.pushState({ view: 'mushaf' }, '');
      }
    } catch {
      // Ignore history restrictions in sandboxed frames
    }
  }, []);

  const handleOpenBookAt = useCallback(
    (page: number, verseKey?: string) => {
      const clamped = clampPage(page);
      setPendingPlayVerse(null);
      setRequestedVerseKey(verseKey ?? null);
      goToPage(clamped);
      setJustOpened(true);
      setIsBookOpen(true);
      pushMushafHistoryState();
    },
    [goToPage, pushMushafHistoryState],
  );

  const handleOpenSurah = useCallback(
    (surahId: number) => {
      setPendingPlayVerse(null);
      setRequestedVerseKey(null);
      goToSurah(surahId);
      setJustOpened(true);
      setIsBookOpen(true);
      pushMushafHistoryState();
    },
    [goToSurah, pushMushafHistoryState],
  );

  const handleCloseToHome = useCallback(
    (fromPopstate = false) => {
      exitFullscreenCleanly();
      setIsBookOpen(false);
      setJustOpened(false);

      if (!fromPopstate) {
        try {
          if (window.history.state?.view === 'mushaf') {
            closingViaUiRef.current = true;
            window.history.back();
          }
        } catch {
          // Ignore history restrictions
        }
      }
    },
    [exitFullscreenCleanly],
  );

  const handleAudioVersePageRequest = useCallback(
    (targetPage: number, verseKey?: string) => {
      if (verseKey) {
        recordRecentRead(targetPage, verseKey, parseVerseKey(verseKey).surahId);
      }
      if (!isPageVisibleInSpread(targetPage, currentPage, isSpreadMode)) {
        goToPage(targetPage);
      }
    },
    [currentPage, isSpreadMode, goToPage, recordRecentRead],
  );

  const hifzProgress = useHifzProgress(surahs);
  const offlineAudio = useOfflineAudio({
    onSurahDownloaded: (reciterId, surahId) => {
      notifySurahDownloadedRef.current?.(reciterId, surahId);
    },
  });

  const audio = useAudioPlayer({
    surahsById,
    onVersePageRequest: handleAudioVersePageRequest,
    onVerseRepetitionCompleted: hifzProgress.recordPracticeRepetition,
    onHifzSessionCompleted: hifzProgress.recordSessionCompleted,
  });

  notifySurahDownloadedRef.current = audio.notifySurahDownloaded;

  const handleDownloadSurahWithActiveReciter = useCallback(
    (surahId: number) => {
      const targetReciter = audio.activeReciter ?? DEFAULT_MISHARY_RECITER;
      void offlineAudio.downloadSurah(targetReciter, surahId);
    },
    [audio.activeReciter, offlineAudio],
  );

  // Ensure browser/mobile Back button returns from a Mushaf page directly to the Surah Index
  useEffect(() => {
    const onPopState = () => {
      if (closingViaUiRef.current) {
        closingViaUiRef.current = false;
        return;
      }
      if (voiceManagerOpen) {
        setVoiceManagerOpen(false);
        return;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return;
      }
      if (hifzPanelOpen) {
        setHifzPanelOpen(false);
        return;
      }
      if (navDrawerOpen) {
        setNavDrawerOpen(false);
        return;
      }
      if (isBookOpen) {
        handleCloseToHome(true);
      }
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [
    voiceManagerOpen,
    settingsOpen,
    hifzPanelOpen,
    navDrawerOpen,
    isBookOpen,
    handleCloseToHome,
  ]);

  // Global Android hardware/gesture Back handler invoked by MainActivity
  useEffect(() => {
    const win = window as unknown as {
      __handleAppBackButton?: () => boolean;
    };

    win.__handleAppBackButton = () => {
      if (voiceManagerOpen) {
        setVoiceManagerOpen(false);
        return true;
      }
      if (settingsOpen) {
        setSettingsOpen(false);
        return true;
      }
      if (hifzPanelOpen) {
        setHifzPanelOpen(false);
        return true;
      }
      if (navDrawerOpen) {
        setNavDrawerOpen(false);
        return true;
      }

      const backEvent = new CustomEvent('alquran:back', { cancelable: true });
      window.dispatchEvent(backEvent);
      if (backEvent.defaultPrevented) {
        return true;
      }

      if (isBookOpen) {
        handleCloseToHome();
        return true;
      }

      if (isFullscreen || document.fullscreenElement) {
        exitFullscreenCleanly();
        return true;
      }

      const now = Date.now();
      if (now - lastBackPressAtRef.current < 2000) {
        return false;
      }

      lastBackPressAtRef.current = now;
      setExitHintVisible(true);
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current);
      }
      exitHintTimerRef.current = window.setTimeout(() => {
        setExitHintVisible(false);
      }, 2000);
      return true;
    };

    return () => {
      delete win.__handleAppBackButton;
      if (exitHintTimerRef.current !== null) {
        window.clearTimeout(exitHintTimerRef.current);
      }
    };
  }, [
    voiceManagerOpen,
    settingsOpen,
    hifzPanelOpen,
    navDrawerOpen,
    isFullscreen,
    isBookOpen,
    exitFullscreenCleanly,
    handleCloseToHome,
  ]);

  const handleNavigateToVerse = useCallback(
    async (surahId: number, verseNumber: number) => {
      setRequestedVerseKey(`${surahId}:${verseNumber}`);
      if (!isBookOpen) {
        setIsBookOpen(true);
        pushMushafHistoryState();
      }
      await goToVerse(surahId, verseNumber);
    },
    [isBookOpen, goToVerse, pushMushafHistoryState],
  );

  const handleSelectedVerseChange = useCallback(
    (verse: QuranVerse | null) => {
      if (!verse) {
        setPendingPlayVerse(null);
        return;
      }
      const parsed = parseVerseKey(verse.verse_key);
      recordRecentRead(verse.page_number, verse.verse_key, parsed.surahId);

      // Preserve exact paused position if clicking the already-paused active verse
      if (
        audio.hasActiveTrack &&
        !audio.isPlaying &&
        audio.sync.activeVerseKey === verse.verse_key
      ) {
        setPendingPlayVerse(null);
        return;
      }

      setPendingPlayVerse({
        surahId: parsed.surahId,
        verseNumber: parsed.verseNumber,
        verseKey: verse.verse_key,
      });
    },
    [audio.hasActiveTrack, audio.isPlaying, audio.sync.activeVerseKey, recordRecentRead],
  );

  const handleRequestedVerseHandled = useCallback(() => {
    setRequestedVerseKey(null);
  }, []);

  const handleQuickPageSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(quickPageInput);
    if (Number.isFinite(num) && num >= 1 && num <= TOTAL_MUSHAF_PAGES) {
      goToPage(clampPage(num));
      if (!isBookOpen) {
        setIsBookOpen(true);
        pushMushafHistoryState();
      }
    } else {
      setQuickPageInput(String(currentPage));
    }
  };

  const openNavDrawerAt = useCallback((tab: NavTab) => {
    setNavDrawerTab(tab);
    setNavDrawerOpen(true);
  }, []);

  const currentPageData = pagesMap[currentPage];
  const currentFirstVerse = currentPageData?.verses[0];
  const currentPageSurahId = currentFirstVerse
    ? parseVerseKey(currentFirstVerse.verse_key).surahId
    : 1;
  const currentPageFirstVerseNum = currentFirstVerse?.verse_number ?? 1;
  const currentSurah = surahsById[currentPageSurahId];

  const isNight = settings.theme === 'night';

  const activeReciterDownloadedSurahs = audio.activeReciter
    ? offlineAudio.downloadedMap[audio.activeReciter.id] ?? []
    : [];
  const activeReciterOfflineCount = activeReciterDownloadedSurahs.length;

  return (
    <div className="app-shell">
      {/* A. HEADER — Standard 3-zone bar or ultra-slim fullscreen strip */}
      {!isFullscreen ? (
        <header className="app-header">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-12 flex items-center justify-between gap-4">
            {/* Zone 1: Back (when reading) + Single-line Wordmark */}
            <div className="flex items-center gap-2.5 min-w-0 shrink-0">
              {isBookOpen && (
                <button
                  type="button"
                  onClick={() => handleCloseToHome()}
                  title="Retour à la liste des sourates"
                  aria-label="Retour à la liste des sourates"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--mushaf-border)] text-xs font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Sourates</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isBookOpen) handleCloseToHome();
                }}
                className={`font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--mushaf-ink)] whitespace-nowrap shrink-0 ${
                  isBookOpen ? 'hidden sm:inline cursor-pointer' : 'cursor-default'
                }`}
              >
                AL-QURAN
              </button>
            </div>

            {/* Zone 2: Clean Contextual Nav (Home) or Live Page Position (Reading) */}
            {isBookOpen ? (
              <div className="hidden md:flex items-center gap-2.5 text-xs text-[var(--mushaf-ink-muted)] min-w-0">
                <span className="font-medium text-[var(--mushaf-ink)] truncate">
                  {currentSurah
                    ? `${currentSurah.id}. ${currentSurah.name_simple}`
                    : 'Mushaf'}
                </span>
                <span aria-hidden="true">·</span>
                <form
                  onSubmit={handleQuickPageSubmit}
                  className="inline-flex items-center gap-1"
                >
                  <label htmlFor="topbar-page-input" className="sr-only">
                    Numéro de page
                  </label>
                  <span>Page</span>
                  <input
                    id="topbar-page-input"
                    type="number"
                    min={1}
                    max={TOTAL_MUSHAF_PAGES}
                    value={quickPageInput}
                    onChange={(e) => setQuickPageInput(e.target.value)}
                    onBlur={handleQuickPageSubmit}
                    className="w-12 px-1 py-0.5 rounded border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-center text-xs font-medium text-[var(--mushaf-ink)] tabular-nums"
                  />
                  <span className="tabular-nums">/ {TOTAL_MUSHAF_PAGES}</span>
                </form>
                {currentPageData && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums whitespace-nowrap">
                      Juz {currentPageData.juzNumber}
                    </span>
                  </>
                )}
              </div>
            ) : (
              <nav
                aria-label="Accès rapides"
                className="hidden md:flex items-center gap-6 text-xs font-medium text-[var(--mushaf-ink-muted)]"
              >
                <button
                  type="button"
                  onClick={() => openNavDrawerAt('juz')}
                  className="hover:text-[var(--mushaf-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Juz & Hizb
                </button>
                <button
                  type="button"
                  onClick={() => openNavDrawerAt('pages')}
                  className="hover:text-[var(--mushaf-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Pages
                </button>
                <button
                  type="button"
                  onClick={() => openNavDrawerAt('verse')}
                  className="hover:text-[var(--mushaf-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Verset
                </button>
                <button
                  type="button"
                  onClick={() => openNavDrawerAt('bookmarks')}
                  className="hover:text-[var(--mushaf-ink)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Repères{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
                </button>
              </nav>
            )}

            {/* Zone 3: Essential Tools */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => updateSettings({ theme: isNight ? 'day' : 'night' })}
                title={isNight ? 'Passer en mode jour' : 'Passer en mode nuit'}
                aria-label={isNight ? 'Passer en mode jour' : 'Passer en mode nuit'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors cursor-pointer"
              >
                {isNight ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {isBookOpen && (
                <button
                  type="button"
                  onClick={handleToggleFullscreen}
                  title="Mode plein écran"
                  aria-label="Mode plein écran"
                  className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                title="Paramètres de lecture"
                aria-label="Ouvrir les paramètres"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] text-xs font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Paramètres</span>
              </button>

              <button
                type="button"
                onClick={() => openNavDrawerAt(isBookOpen ? 'surahs' : 'juz')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {bookmarks.length > 0 ? (
                  <BookMarked className="w-3.5 h-3.5" />
                ) : (
                  <Compass className="w-3.5 h-3.5" />
                )}
                <span>Index</span>
              </button>
            </div>
          </div>
        </header>
      ) : (
        <div className="shrink-0 z-35 h-9 px-3 sm:px-5 border-b border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/95 backdrop-blur-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleCloseToHome()}
              title="Retour à la liste des sourates"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Sourates</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-[var(--mushaf-ink-muted)] truncate tabular-nums">
            <span className="font-medium text-[var(--mushaf-ink)] truncate">
              {currentSurah ? `${currentSurah.id}. ${currentSurah.name_simple}` : 'Mushaf'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="whitespace-nowrap">
              p. {currentPage}/{TOTAL_MUSHAF_PAGES}
            </span>
            {currentPageData && (
              <span className="hidden sm:inline whitespace-nowrap">
                · Juz {currentPageData.juzNumber}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => updateSettings({ theme: isNight ? 'day' : 'night' })}
              aria-label={isNight ? 'Mode jour' : 'Mode nuit'}
              className="inline-flex items-center justify-center w-7 h-7 rounded text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
            >
              {isNight ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>

            <button
              type="button"
              onClick={() =>
                setShowAudioInFullscreen((prev) => {
                  const next = !prev;
                  try {
                    localStorage.setItem('mushaf_fullscreen_audio_v1', String(next));
                  } catch {
                    // Ignore storage errors
                  }
                  return next;
                })
              }
              title={showAudioInFullscreen ? 'Masquer le lecteur audio' : 'Afficher le lecteur audio'}
              aria-label={showAudioInFullscreen ? 'Masquer le lecteur audio' : 'Afficher le lecteur audio'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                showAudioInFullscreen
                  ? 'bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Audio</span>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title="Quitter le mode plein écran"
              aria-label="Quitter le mode plein écran"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] whitespace-nowrap cursor-pointer"
            >
              <Minimize2 className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
              <span className="hidden sm:inline">Quitter</span>
            </button>
          </div>
        </div>
      )}

      {/* B. MUSHAF VIEWER — Zone centrale prioritaire, centrée et strictement bornée */}
      <main className={`mushaf-viewport ${isFullscreen ? 'is-fullscreen' : ''}`}>
        {!isBookOpen ? (
          <MushafHome
            surahs={surahs}
            surahsLoading={surahsLoading}
            surahsById={surahsById}
            lastRead={lastRead}
            activeReciter={audio.activeReciter}
            downloadedSurahIds={activeReciterDownloadedSurahs}
            downloadingSingleKey={offlineAudio.downloadingSingleKey}
            downloadingState={offlineAudio.downloadingState}
            offlineStatusMessage={offlineAudio.statusMessage}
            offlineStatusIsError={offlineAudio.statusIsError}
            onSelectSurah={handleOpenSurah}
            onOpenMushaf={handleOpenBookAt}
            onDownloadSurah={handleDownloadSurahWithActiveReciter}
            onCancelDownload={offlineAudio.cancelDownload}
            onClearOfflineStatus={offlineAudio.clearStatus}
          />
        ) : (
          <MushafBook
            currentPage={currentPage}
            isSpreadMode={isSpreadMode}
            isFullscreen={isFullscreen}
            justOpened={justOpened}
            pagesMap={pagesMap}
            loadingPages={loadingPages}
            pageError={pageError}
            surahsById={surahsById}
            settings={settings}
            activeVerseKey={audio.sync.activeVerseKey}
            activeWordPosition={audio.sync.activeWordPosition}
            bookmarks={bookmarks}
            hifzVersesMap={hifzProgress.versesMap}
            defaultRepeatCount={audio.hifzConfig.repeatCount}
            requestedVerseKey={requestedVerseKey}
            onRequestedVerseHandled={handleRequestedVerseHandled}
            onGoToPage={goToPage}
            onRetryLoadPage={(p) => {
              void ensurePageLoaded(p);
            }}
            onToggleBookmark={togglePageBookmark}
            onSelectedVerseChange={handleSelectedVerseChange}
            onRepeatVerse={(surahId, verseNum, count) => {
              setPendingPlayVerse(null);
              audio.repeatSpecificVerse(surahId, verseNum, count);
            }}
            onRepeatRange={(surahId, startVerse, endVerse, count, strategy) => {
              setPendingPlayVerse(null);
              audio.repeatVerseRange(surahId, startVerse, endVerse, count, strategy);
            }}
            onSetVerseHifzStatus={hifzProgress.setVerseStatus}
            onAddVerseToHifzGoal={hifzProgress.addVerseToGoal}
            onSaveHifzGoalRange={(surahId, startVerse, endVerse) => {
              hifzProgress.saveGoalTarget(surahId, startVerse, endVerse);
            }}
          />
        )}
      </main>

      {/* D. AUDIO PLAYER — Lecteur audio fixe en bas dans sa propre zone */}
      {isBookOpen && (!isFullscreen || showAudioInFullscreen) && (
        <motion.div
          initial={justOpened ? { opacity: 0, y: 10 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: 'easeOut' }}
          className="shrink-0 z-30"
        >
          <QuranAudioPlayer
            surahs={surahs}
            reciters={audio.reciters}
            recitersLoading={audio.recitersLoading}
            activeReciter={audio.activeReciter}
            activeSurahId={audio.activeSurahId}
            currentPageSurahId={currentPageSurahId}
            currentPageFirstVerseNumber={currentPageFirstVerseNum}
            isPlaying={audio.isPlaying}
            isBuffering={audio.isBuffering}
            audioError={audio.audioError}
            currentTime={audio.currentTime}
            duration={audio.duration}
            volume={audio.volume}
            isMuted={audio.isMuted}
            playbackRate={audio.playbackRate}
            repeatMode={audio.repeatMode}
            continuousPlay={audio.continuousPlay}
            hifzConfig={audio.hifzConfig}
            hifzSession={audio.hifzSession}
            sync={audio.sync}
            pendingPlayVerseKey={!audio.isPlaying ? pendingPlayVerse?.verseKey ?? null : null}
            downloadedSurahIds={activeReciterDownloadedSurahs}
            downloadingSingleKey={offlineAudio.downloadingSingleKey}
            downloadingState={offlineAudio.downloadingState}
            offlineStatusMessage={offlineAudio.statusMessage}
            offlineStatusIsError={offlineAudio.statusIsError}
            onDownloadSurah={handleDownloadSurahWithActiveReciter}
            onCancelDownload={offlineAudio.cancelDownload}
            onClearOfflineStatus={offlineAudio.clearStatus}
            onClearAudioError={audio.clearAudioError}
            onNavigateToSurah={(sId) => {
              setPendingPlayVerse(null);
              setRequestedVerseKey(null);
              goToSurah(sId);
            }}
            onPlaySurah={(sId, vNum) => {
              setPendingPlayVerse(null);
              audio.playFromVerse(sId, vNum ?? 1);
            }}
            onTogglePlayPause={() => {
              if (audio.isPlaying) {
                setPendingPlayVerse(null);
                audio.togglePlayPause(currentPageSurahId, currentPageFirstVerseNum);
                return;
              }
              if (pendingPlayVerse) {
                const target = pendingPlayVerse;
                setPendingPlayVerse(null);
                audio.playFromVerse(target.surahId, target.verseNumber);
                return;
              }
              audio.togglePlayPause(currentPageSurahId, currentPageFirstVerseNum);
            }}
            onStop={audio.stop}
            onRestartCurrentVerse={audio.restartCurrentVerse}
            onPrevVerse={audio.prevVerse}
            onNextVerse={audio.nextVerse}
            onSelectReciter={audio.selectReciter}
            onSeek={audio.seekToTime}
            onChangeVolume={audio.setVolume}
            onToggleMute={audio.toggleMute}
            onChangePlaybackRate={audio.setPlaybackRate}
            onApplyRepeatMode={audio.applyRepeatMode}
            onUpdateHifzConfig={audio.updateHifzConfig}
            onSetVerseRepeatGoal={audio.setVerseRepeatGoal}
            onRepeatSpecificVerse={audio.repeatSpecificVerse}
            onStartHifz={() => audio.startHifzSession()}
            onOpenHifzPanel={() => setHifzPanelOpen(true)}
            onOpenVoiceManager={() => setVoiceManagerOpen(true)}
            onToggleContinuousPlay={() => audio.setContinuousPlay((prev) => !prev)}
            hifzVersesMap={hifzProgress.versesMap}
            onSetVerseHifzStatus={hifzProgress.setVerseStatus}
          />
        </motion.div>
      )}

      {/* Compact Background Audio Bar on Home / Surah Index */}
      {!isBookOpen && audio.hasActiveTrack && (
        <div className="shrink-0 z-30 border-t border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/95 backdrop-blur-sm px-3 sm:px-6 py-2">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => handleOpenBookAt(currentPage, audio.sync.activeVerseKey ?? undefined)}
              className="flex-1 min-w-0 text-left cursor-pointer group"
              title="Ouvrir la page de lecture en cours"
            >
              <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--mushaf-ink)] truncate group-hover:text-[var(--mushaf-emerald)] transition-colors">
                <Volume2 className="w-3.5 h-3.5 text-[var(--mushaf-emerald)] shrink-0" />
                <span className="truncate">
                  {surahsById[audio.activeSurahId]
                    ? `${surahsById[audio.activeSurahId].id}. ${surahsById[audio.activeSurahId].name_simple}`
                    : `Sourate ${audio.activeSurahId}`}
                </span>
                {audio.sync.activeVerseKey && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-[var(--mushaf-emerald)] tabular-nums shrink-0">
                      {audio.sync.activeVerseKey}
                    </span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-[var(--mushaf-ink-muted)] truncate pl-5">
                {audio.activeReciter?.name ?? 'Mishary Rashid Al-Afasy'} · Lecture en arrière-plan
              </p>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={audio.prevVerse}
                aria-label="Verset précédent"
                title="Verset précédent"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => audio.togglePlayPause(audio.activeSurahId, 1)}
                aria-label={audio.isPlaying ? 'Pause' : 'Lire'}
                title={audio.isPlaying ? 'Pause' : 'Lire'}
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] cursor-pointer"
              >
                {audio.isPlaying ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4 ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={audio.nextVerse}
                aria-label="Verset suivant"
                title="Verset suivant"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={audio.stop}
                aria-label="Arrêter la récitation"
                title="Arrêter la récitation"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mode Hifz Panel */}
      <HifzPanel
        isOpen={hifzPanelOpen}
        onClose={() => setHifzPanelOpen(false)}
        surahs={surahs}
        reciters={audio.reciters}
        hifzConfig={audio.hifzConfig}
        hifzSession={audio.hifzSession}
        savedHifz={audio.savedHifz}
        versesMap={hifzProgress.versesMap}
        targets={hifzProgress.targets}
        activeTargetId={hifzProgress.activeTargetId}
        dailyGoal={hifzProgress.dailyGoal}
        stats={hifzProgress.stats}
        effectiveStreak={hifzProgress.effectiveStreak}
        todayLog={hifzProgress.todayLog}
        globalSummary={hifzProgress.globalSummary}
        surahSummaries={hifzProgress.surahSummaries}
        reviewVerses={hifzProgress.reviewVerses}
        getTargetProgress={hifzProgress.getTargetProgress}
        onUpdateConfig={audio.updateHifzConfig}
        onSelectReciter={audio.selectReciter}
        onStartSession={(override, resumeV, resumeRep) => {
          setPendingPlayVerse(null);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
          audio.startHifzSession(override, resumeV, resumeRep);
        }}
        onRepeatVerse={(surahId, verseNum, count) => {
          setPendingPlayVerse(null);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
          audio.repeatSpecificVerse(surahId, verseNum, count);
        }}
        onPauseSession={audio.pauseSession}
        onResumeSession={audio.resumeSession}
        onStopSession={audio.stop}
        onRestartCurrentVerse={audio.restartCurrentVerse}
        onPrevVerse={audio.prevVerse}
        onNextVerse={audio.nextVerse}
        onSetVerseStatus={hifzProgress.setVerseStatus}
        onUpdateDailyGoal={hifzProgress.updateDailyGoal}
        onSaveGoalTarget={hifzProgress.saveGoalTarget}
        onRemoveGoalTarget={hifzProgress.removeGoalTarget}
        onSelectTarget={hifzProgress.setActiveTarget}
        onOpenVerseInMushaf={handleNavigateToVerse}
        onOpenVoiceManager={() => setVoiceManagerOpen(true)}
      />

      {/* Drawers (Index complet & Paramètres de lecture) */}
      <NavigationDrawer
        isOpen={navDrawerOpen}
        initialTab={navDrawerTab}
        onClose={() => setNavDrawerOpen(false)}
        surahs={surahs}
        surahsById={surahsById}
        juzs={juzs}
        currentPage={currentPage}
        bookmarks={bookmarks}
        lastRead={lastRead}
        recentReads={recentReads}
        hifzConfig={audio.hifzConfig}
        hifzSession={audio.hifzSession}
        savedHifz={audio.savedHifz}
        hifzStatsSummary={{
          mastered: hifzProgress.globalSummary.mastered,
          toReview: hifzProgress.globalSummary.toReview,
        }}
        onGoToPage={(p) => {
          goToPage(p);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
        }}
        onGoToSurah={(id) => {
          goToSurah(id);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
        }}
        onGoToJuz={async (j) => {
          await goToJuz(j);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
        }}
        onGoToHizb={async (h) => {
          await goToHizb(h);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
        }}
        onGoToRub={async (r) => {
          await goToRub(r);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
        }}
        onGoToVerse={handleNavigateToVerse}
        onPlayVerse={async (s, v) => {
          setPendingPlayVerse(null);
          await handleNavigateToVerse(s, v);
          audio.playFromVerse(s, v);
        }}
        onRemoveBookmark={removeBookmark}
        onResumeHifz={(cfg, resumeV, resumeRep) => {
          setPendingPlayVerse(null);
          if (!isBookOpen) {
            setIsBookOpen(true);
            pushMushafHistoryState();
          }
          audio.startHifzSession(cfg, resumeV, resumeRep);
        }}
        onOpenHifzPanel={() => setHifzPanelOpen(true)}
      />

      <ReadingSettings
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onUpdateSettings={updateSettings}
        onResetSettings={resetSettings}
        activeReciterName={audio.activeReciter?.name}
        activeReciterOfflineCount={activeReciterOfflineCount}
        onOpenVoiceManager={() => setVoiceManagerOpen(true)}
      />

      <VoiceManagerModal
        isOpen={voiceManagerOpen}
        onClose={() => setVoiceManagerOpen(false)}
        surahs={surahs}
        reciters={audio.reciters}
        activeReciter={audio.activeReciter}
        downloadedMap={offlineAudio.downloadedMap}
        downloadingState={offlineAudio.downloadingState}
        downloadingSingleKey={offlineAudio.downloadingSingleKey}
        statusMessage={offlineAudio.statusMessage}
        onSelectReciter={audio.selectReciter}
        onAddCustomReciter={audio.addCustomReciter}
        onRemoveCustomReciter={audio.removeCustomReciter}
        onDownloadSurah={offlineAudio.downloadSurah}
        onDownloadFullVoice={offlineAudio.downloadFullVoice}
        onCancelDownload={offlineAudio.cancelDownload}
        onDeleteVoiceOffline={offlineAudio.deleteVoiceOffline}
      />

      <OfflineIndicator />

      {exitHintVisible && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-[#171412]/90 px-4 py-2 text-xs font-medium text-[#faf6ec] shadow-lg whitespace-nowrap"
        >
          Appuyez encore une fois pour quitter
        </div>
      )}
    </div>
  );
}
