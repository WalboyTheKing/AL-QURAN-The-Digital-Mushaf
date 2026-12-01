import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookMarked,
  BookOpen,
  Compass,
  Maximize2,
  Minimize2,
  Moon,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { HifzPanel } from './components/audio/HifzPanel';
import { QuranAudioPlayer } from './components/audio/QuranAudioPlayer';
import { VoiceManagerModal } from './components/audio/VoiceManagerModal';
import { MushafBook } from './components/mushaf/MushafBook';
import { MushafHome } from './components/mushaf/MushafHome';
import { NavigationDrawer } from './components/navigation/NavigationDrawer';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';
import { PWAInstallGuideModal } from './components/pwa/PWAInstallButton';
import { ReadingSettings } from './components/settings/ReadingSettings';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { useHifzProgress } from './hooks/useHifzProgress';
import { useOfflineAudio } from './hooks/useOfflineAudio';
import { useQuran } from './hooks/useQuran';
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
  } = useQuran();

  const [isBookOpen, setIsBookOpen] = useState(false);
  const [justOpened, setJustOpened] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hifzPanelOpen, setHifzPanelOpen] = useState(false);
  const [voiceManagerOpen, setVoiceManagerOpen] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [exitHintVisible, setExitHintVisible] = useState(false);
  const [quickPageInput, setQuickPageInput] = useState(String(currentPage));
  const [requestedVerseKey, setRequestedVerseKey] = useState<string | null>(null);
  const [pendingPlayVerse, setPendingPlayVerse] = useState<{
    surahId: number;
    verseNumber: number;
    verseKey: string;
  } | null>(null);

  const pageHistoryRef = useRef<number[]>([]);
  const prevBookPageRef = useRef<number>(currentPage);
  const isPoppingHistoryRef = useRef(false);
  const lastBackPressAtRef = useRef(0);
  const exitHintTimerRef = useRef<number | null>(null);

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

  const handleAudioVersePageRequest = useCallback(
    (targetPage: number) => {
      if (!isBookOpen) {
        setIsBookOpen(true);
      }
      if (!isPageVisibleInSpread(targetPage, currentPage, isSpreadMode)) {
        goToPage(targetPage);
      }
    },
    [isBookOpen, currentPage, isSpreadMode, goToPage],
  );

  const hifzProgress = useHifzProgress(surahs);
  const offlineAudio = useOfflineAudio();

  const audio = useAudioPlayer({
    onVersePageRequest: handleAudioVersePageRequest,
    onVerseRepetitionCompleted: hifzProgress.recordPracticeRepetition,
    onHifzSessionCompleted: hifzProgress.recordSessionCompleted,
  });

  const handleOpenBookAt = useCallback(
    (page: number) => {
      const clamped = clampPage(page);
      pageHistoryRef.current = [];
      prevBookPageRef.current = clamped;
      goToPage(clamped);
      setJustOpened(true);
      setIsBookOpen(true);
    },
    [goToPage],
  );

  const handleOpenSurah = useCallback(
    (surahId: number) => {
      pageHistoryRef.current = [];
      goToSurah(surahId);
      setJustOpened(true);
      setIsBookOpen(true);
    },
    [goToSurah],
  );

  const handleCloseToHome = useCallback(() => {
    pageHistoryRef.current = [];
    setIsBookOpen(false);
    setJustOpened(false);
  }, []);

  const prevIsBookOpenRef = useRef(isBookOpen);

  // Track previous Mushaf pages while reading so Android Back returns to prior page before Sourates home
  useEffect(() => {
    const wasOpen = prevIsBookOpenRef.current;
    prevIsBookOpenRef.current = isBookOpen;

    if (!isBookOpen) {
      pageHistoryRef.current = [];
      prevBookPageRef.current = currentPage;
      return;
    }
    if (!wasOpen) {
      pageHistoryRef.current = [];
      prevBookPageRef.current = currentPage;
      return;
    }
    if (isPoppingHistoryRef.current) {
      isPoppingHistoryRef.current = false;
      prevBookPageRef.current = currentPage;
      return;
    }
    const prev = prevBookPageRef.current;
    if (prev !== currentPage) {
      const nextStack = [...pageHistoryRef.current.filter((p) => p !== prev), prev];
      pageHistoryRef.current = nextStack.slice(-8);
      prevBookPageRef.current = currentPage;
    }
  }, [currentPage, isBookOpen]);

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
      if (installGuideOpen) {
        setInstallGuideOpen(false);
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

      if (isFullscreen || document.fullscreenElement) {
        setIsFullscreen(false);
        applyNativeImmersive(false);
        if (document.fullscreenElement) {
          void document.exitFullscreen?.().catch(() => {});
        }
        return true;
      }

      if (isBookOpen) {
        const previousPage = pageHistoryRef.current.pop();
        if (previousPage && previousPage !== currentPage) {
          isPoppingHistoryRef.current = true;
          goToPage(previousPage);
          return true;
        }
        handleCloseToHome();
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
    installGuideOpen,
    settingsOpen,
    hifzPanelOpen,
    navDrawerOpen,
    isFullscreen,
    isBookOpen,
    currentPage,
    applyNativeImmersive,
    goToPage,
    handleCloseToHome,
  ]);

  const handleNavigateToVerse = useCallback(
    async (surahId: number, verseNumber: number) => {
      setRequestedVerseKey(`${surahId}:${verseNumber}`);
      if (!isBookOpen) setIsBookOpen(true);
      await goToVerse(surahId, verseNumber);
    },
    [isBookOpen, goToVerse],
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
      if (!isBookOpen) setIsBookOpen(true);
    } else {
      setQuickPageInput(String(currentPage));
    }
  };

  const currentPageData = pagesMap[currentPage];
  const currentFirstVerse = currentPageData?.verses[0];
  const currentPageSurahId = currentFirstVerse
    ? parseVerseKey(currentFirstVerse.verse_key).surahId
    : 1;
  const currentPageFirstVerseNum = currentFirstVerse?.verse_number ?? 1;
  const currentSurah = surahsById[currentPageSurahId];

  const isNight = settings.theme === 'night';

  const activeReciterOfflineCount = audio.activeReciter
    ? offlineAudio.downloadedMap[audio.activeReciter.id]?.length ?? 0
    : 0;

  return (
    <div className="app-shell">
      {/* A. HEADER — Masqué en mode plein écran pour une lecture totalement libre */}
      {!isFullscreen && (
        <header className="app-header">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 h-12 flex items-center justify-between gap-4">
          {/* Gauche : Logo AL-QURAN + nom secondaire */}
          <button
            type="button"
            onClick={() => {
              if (isBookOpen) handleCloseToHome();
            }}
            className="flex items-baseline gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[var(--mushaf-ink)]">
              AL-QURAN
            </span>
            <span className="hidden sm:inline text-[11px] font-medium text-[var(--mushaf-ink-muted)] tracking-wide">
              The Digital Mushaf
            </span>
          </button>

          {/* Centre : Sourate ouverte · Page X / 604 · Juz Y */}
          {isBookOpen ? (
            <div className="hidden md:flex items-center gap-2.5 text-xs text-[var(--mushaf-ink-muted)] min-w-0">
              <span className="font-medium text-[var(--mushaf-ink)] truncate">
                {currentSurah
                  ? `${currentSurah.id}. ${currentSurah.name_simple}`
                  : 'Mushaf de Médine'}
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
            <div className="hidden md:flex items-center gap-2 text-xs text-[var(--mushaf-ink-muted)]">
              <span>Mushaf de Médine</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">604 Pages · 114 Sourates</span>
            </div>
          )}

          {/* Droite : Sourates · Mode nuit · Plein écran · Installer · Paramètres · Index */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            {isBookOpen && (
              <button
                type="button"
                onClick={handleCloseToHome}
                title="Revenir à la liste des sourates"
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-md text-xs font-medium text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Sourates</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => updateSettings({ theme: isNight ? 'day' : 'night' })}
              title={isNight ? 'Passer en mode jour' : 'Passer en mode nuit'}
              aria-label={isNight ? 'Passer en mode jour' : 'Passer en mode nuit'}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors cursor-pointer"
            >
              {isNight ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Quitter le plein écran' : 'Mode plein écran'}
              aria-label={isFullscreen ? 'Quitter le plein écran' : 'Mode plein écran'}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Paramètres de lecture et traductions"
              aria-label="Ouvrir les paramètres"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--mushaf-border)] text-xs font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Paramètres</span>
            </button>

            <button
              type="button"
              onClick={() => setNavDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
      )}

      {isFullscreen && (
        <button
          type="button"
          onClick={handleToggleFullscreen}
          title="Quitter le mode plein écran"
          aria-label="Quitter le mode plein écran"
          className="fixed top-2.5 right-2.5 z-40 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/90 backdrop-blur-sm text-xs font-medium text-[var(--mushaf-ink)] shadow-md hover:bg-[var(--mushaf-paper)] cursor-pointer"
        >
          <Minimize2 className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
          <span className="hidden sm:inline">Quitter plein écran</span>
        </button>
      )}

      {/* B. MUSHAF VIEWER — Zone centrale prioritaire, centrée et strictement bornée */}
      <main className="mushaf-viewport">
        {!isBookOpen ? (
          <MushafHome
            surahs={surahs}
            surahsLoading={surahsLoading}
            surahsById={surahsById}
            lastRead={lastRead}
            activeReciterName={audio.activeReciter?.name}
            activeReciterOfflineCount={activeReciterOfflineCount}
            onSelectSurah={handleOpenSurah}
            onOpenMushaf={handleOpenBookAt}
            onOpenVoiceManager={() => setVoiceManagerOpen(true)}
          />
        ) : (
          <MushafBook
            currentPage={currentPage}
            isSpreadMode={isSpreadMode}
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
      {isBookOpen && (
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
          if (!isBookOpen) setIsBookOpen(true);
          audio.startHifzSession(override, resumeV, resumeRep);
        }}
        onRepeatVerse={(surahId, verseNum, count) => {
          setPendingPlayVerse(null);
          if (!isBookOpen) setIsBookOpen(true);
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
          if (!isBookOpen) setIsBookOpen(true);
        }}
        onGoToSurah={(id) => {
          goToSurah(id);
          if (!isBookOpen) setIsBookOpen(true);
        }}
        onGoToJuz={async (j) => {
          await goToJuz(j);
          if (!isBookOpen) setIsBookOpen(true);
        }}
        onGoToHizb={async (h) => {
          await goToHizb(h);
          if (!isBookOpen) setIsBookOpen(true);
        }}
        onGoToRub={async (r) => {
          await goToRub(r);
          if (!isBookOpen) setIsBookOpen(true);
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
          if (!isBookOpen) setIsBookOpen(true);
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
        activeReciterName={audio.activeReciter?.name}
        activeReciterOfflineCount={activeReciterOfflineCount}
        onOpenVoiceManager={() => setVoiceManagerOpen(true)}
        onOpenInstallGuide={() => setInstallGuideOpen(true)}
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

      <PWAInstallGuideModal
        isOpen={installGuideOpen}
        onClose={() => setInstallGuideOpen(false)}
        onOpenOfflineSettings={() => setVoiceManagerOpen(true)}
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
