import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bookmark,
  Check,
  ChevronLeft,
  ChevronRight,
  Infinity as InfinityIcon,
  Minus,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  X,
} from 'lucide-react';
import type { RangeRepeatStrategy } from '../../types/audio';
import type { VerseHifzEntry, VerseMemorizationStatus } from '../../types/hifz';
import type {
  BookmarkItem,
  MushafPageData,
  QuranVerse,
  ReadingSettings,
  Surah,
} from '../../types/quran';
import { getSpreadPages, parseVerseKey, TOTAL_MUSHAF_PAGES } from '../../utils/quranPagination';
import { MushafPage } from './MushafPage';
import { usePageFlipController } from './PageFlipController';

interface MushafBookProps {
  currentPage: number;
  isSpreadMode: boolean;
  isFullscreen?: boolean;
  justOpened: boolean;
  pagesMap: Record<number, MushafPageData>;
  loadingPages: Record<number, boolean>;
  pageError: string | null;
  surahsById: Record<number, Surah>;
  settings: ReadingSettings;
  activeVerseKey: string | null;
  activeWordPosition: number | null;
  bookmarks: BookmarkItem[];
  hifzVersesMap?: Record<string, VerseHifzEntry>;
  defaultRepeatCount: number;
  requestedVerseKey?: string | null;
  onRequestedVerseHandled?: () => void;
  onGoToPage: (page: number) => void;
  onRetryLoadPage: (page: number) => void;
  onToggleBookmark: (pageNumber: number, verseKey?: string) => void;
  onSelectedVerseChange?: (verse: QuranVerse | null) => void;
  onRepeatVerse: (
    surahId: number,
    verseNumber: number,
    count: number | 'infinite',
  ) => void;
  onRepeatRange: (
    surahId: number,
    startVerse: number,
    endVerse: number,
    count: number | 'infinite',
    strategy?: RangeRepeatStrategy,
  ) => void;
  onSetVerseHifzStatus: (
    surahId: number,
    verseNumber: number,
    status: VerseMemorizationStatus | 'none',
  ) => void;
  onAddVerseToHifzGoal: (
    surahId: number,
    verseNumber: number,
  ) => 'created' | 'expanded' | 'already_in_goal';
  onSaveHifzGoalRange?: (
    surahId: number,
    startVerse: number,
    endVerse: number,
  ) => void;
}

const SINGLE_PAGE_ASPECT = 0.69; // Authentic Madinah Mushaf page ratio (width / height)
const SPREAD_ASPECT = SINGLE_PAGE_ASPECT * 2; // Two pages side-by-side

export function MushafBook({
  currentPage,
  isSpreadMode,
  isFullscreen = false,
  justOpened,
  pagesMap,
  loadingPages,
  pageError,
  surahsById,
  settings,
  activeVerseKey,
  activeWordPosition,
  bookmarks,
  hifzVersesMap,
  defaultRepeatCount,
  requestedVerseKey,
  onRequestedVerseHandled,
  onGoToPage,
  onRetryLoadPage,
  onToggleBookmark,
  onSelectedVerseChange,
  onRepeatVerse,
  onRepeatRange,
  onSetVerseHifzStatus,
  onAddVerseToHifzGoal,
  onSaveHifzGoalRange,
}: MushafBookProps) {
  const [selectedVerse, setSelectedVerse] = useState<QuranVerse | null>(null);
  const [selectedRange, setSelectedRange] = useState<{
    surahId: number;
    startVerse: number;
    endVerse: number;
  } | null>(null);
  const [isPickingRangeEnd, setIsPickingRangeEnd] = useState(false);
  const [rangeStrategy, setRangeStrategy] = useState<RangeRepeatStrategy>('sequence');
  const [goalFeedback, setGoalFeedback] = useState<string | null>(null);
  const goalFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (goalFeedbackTimerRef.current !== null) {
        window.clearTimeout(goalFeedbackTimerRef.current);
      }
    };
  }, []);

  const toggleSelectVerse = (verse: QuranVerse | null) => {
    setGoalFeedback(null);
    if (goalFeedbackTimerRef.current !== null) {
      window.clearTimeout(goalFeedbackTimerRef.current);
      goalFeedbackTimerRef.current = null;
    }

    if (verse === null) {
      setSelectedVerse(null);
      setSelectedRange(null);
      setIsPickingRangeEnd(false);
      onSelectedVerseChange?.(null);
      return;
    }

    const tapped = parseVerseKey(verse.verse_key);

    // If user clicked "+ Versets" / "Choisir fin", tapping another verse in the same surah sets the range
    if (isPickingRangeEnd && selectedVerse) {
      const anchor = parseVerseKey(selectedVerse.verse_key);
      if (anchor.surahId === tapped.surahId) {
        const startVerse = Math.min(anchor.verseNumber, tapped.verseNumber);
        const endVerse = Math.max(anchor.verseNumber, tapped.verseNumber);
        setSelectedRange({
          surahId: anchor.surahId,
          startVerse,
          endVerse,
        });
        setIsPickingRangeEnd(false);
        return;
      }
    }

    setIsPickingRangeEnd(false);
    setSelectedVerse((prev) => {
      const isSameSingle =
        prev?.verse_key === verse.verse_key &&
        (!selectedRange || selectedRange.startVerse === selectedRange.endVerse);
      const next = isSameSingle ? null : verse;
      setSelectedRange(
        next
          ? {
              surahId: tapped.surahId,
              startVerse: tapped.verseNumber,
              endVerse: tapped.verseNumber,
            }
          : null,
      );
      onSelectedVerseChange?.(next);
      return next;
    });
  };

  // Auto-select and scroll to a verse requested via Index / Universal Search / Repères
  useEffect(() => {
    if (!requestedVerseKey) return;

    const candidatePages: MushafPageData[] = [];
    if (pagesMap[currentPage]) {
      candidatePages.push(pagesMap[currentPage]);
    }
    const spread = getSpreadPages(currentPage);
    if (spread.leftPage !== currentPage && pagesMap[spread.leftPage]) {
      candidatePages.push(pagesMap[spread.leftPage]);
    }
    if (spread.rightPage !== currentPage && pagesMap[spread.rightPage]) {
      candidatePages.push(pagesMap[spread.rightPage]);
    }
    for (const pageData of Object.values(pagesMap)) {
      if (!candidatePages.includes(pageData)) {
        candidatePages.push(pageData);
      }
    }

    for (const pageData of candidatePages) {
      const found = pageData.verses.find((v) => v.verse_key === requestedVerseKey);
      if (found) {
        const parsed = parseVerseKey(found.verse_key);
        setIsPickingRangeEnd(false);
        setSelectedVerse(found);
        setSelectedRange({
          surahId: parsed.surahId,
          startVerse: parsed.verseNumber,
          endVerse: parsed.verseNumber,
        });
        onSelectedVerseChange?.(found);
        onRequestedVerseHandled?.();
        return;
      }
    }
  }, [
    requestedVerseKey,
    pagesMap,
    currentPage,
    onSelectedVerseChange,
    onRequestedVerseHandled,
  ]);
  const [quickRepeatUnlimited, setQuickRepeatUnlimited] = useState(
    defaultRepeatCount === 0,
  );
  const [quickRepeatInput, setQuickRepeatInput] = useState(
    defaultRepeatCount > 0 ? String(defaultRepeatCount) : '5',
  );
  const measureRef = useRef<HTMLDivElement | null>(null);
  const [bookDimensions, setBookDimensions] = useState<{
    width: number;
    height: number;
    canFitSpread: boolean;
  }>({
    width: 900,
    height: 640,
    canFitSpread: isSpreadMode,
  });

  useEffect(() => {
    if (defaultRepeatCount === 0) {
      setQuickRepeatUnlimited(true);
    } else {
      setQuickRepeatUnlimited(false);
      setQuickRepeatInput(String(defaultRepeatCount));
    }
  }, [defaultRepeatCount]);

  // Measure available central viewport and size the Mushaf to fill reading space cleanly without dead voids
  useEffect(() => {
    const el = measureRef.current;
    if (!el) return;

    const computeSize = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(260, rect.width);
      const availH = Math.max(280, rect.height);

      const useSpread = isSpreadMode && availW >= 880;
      const sideButtonsReserve = availW >= 768 ? (isFullscreen ? 84 : 96) : 0;
      const maxW = Math.max(240, availW - sideButtonsReserve);
      const maxH = Math.max(260, availH - (isFullscreen ? 8 : 14));

      let width: number;
      let height: number;

      if (useSpread) {
        const maxSpreadAspect = isFullscreen ? 1.84 : 1.62;
        height = maxH;
        width = Math.min(maxW, Math.round(height * maxSpreadAspect));
        if (width < maxH * 1.15 && maxW < maxH * 1.15) {
          width = maxW;
          height = Math.min(maxH, Math.round(width / SPREAD_ASPECT));
        }
      } else if (availW < 640) {
        // Mobile portrait: fill full width and full height without awkward empty margins
        width = maxW;
        height = maxH;
      } else {
        // Narrow tablet single page: generous height & balanced width
        height = maxH;
        width = Math.min(maxW, Math.round(height * (isFullscreen ? 0.92 : 0.84)));
      }

      setBookDimensions({
        width: Math.floor(width),
        height: Math.floor(height),
        canFitSpread: useSpread,
      });
    };

    computeSize();
    const observer = new ResizeObserver(computeSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isSpreadMode, isFullscreen]);

  const effectiveSpreadMode = bookDimensions.canFitSpread;

  const {
    containerRef,
    flipState,
    canGoNext,
    canGoPrev,
    triggerFlip,
    handleCornerPointerDown,
    handleCornerClick,
    handleTouchStart,
    handleTouchEnd,
  } = usePageFlipController({
    currentPage,
    isSpreadMode: effectiveSpreadMode,
    onCommitPage: onGoToPage,
  });

  // Keyboard navigation in authentic RTL Mushaf order
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        triggerFlip('next');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        triggerFlip('prev');
      } else if (e.key === 'Home') {
        e.preventDefault();
        onGoToPage(1);
      } else if (e.key === 'End') {
        e.preventDefault();
        onGoToPage(TOTAL_MUSHAF_PAGES);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerFlip, onGoToPage]);

  const spread = getSpreadPages(currentPage);
  const isFlipping = Boolean(flipState);

  const renderDesktopSpread = () => {
    let baseLeftPage = spread.leftPage;
    let baseRightPage = spread.rightPage;

    let leafFrontPage: number | null = null;
    let leafBackPage: number | null = null;
    let leafOrigin: 'left' | 'right' = 'right';
    let leafAngleDeg = 0;
    let leafLiftZ = 0;
    let shadowStrength = 0;
    let progress = 0;

    if (flipState) {
      const fromSpread = getSpreadPages(flipState.fromPage);
      const toSpread = getSpreadPages(flipState.toPage);
      progress = flipState.progress;
      shadowStrength = Math.sin(progress * Math.PI);
      leafLiftZ = shadowStrength * 16;

      if (flipState.direction === 'next') {
        baseRightPage = fromSpread.rightPage;
        baseLeftPage = toSpread.leftPage;
        leafOrigin = 'right';
        leafFrontPage = fromSpread.leftPage;
        leafBackPage = toSpread.rightPage;
        leafAngleDeg = progress * 180;
      } else {
        baseLeftPage = fromSpread.leftPage;
        baseRightPage = toSpread.rightPage;
        leafOrigin = 'left';
        leafFrontPage = fromSpread.rightPage;
        leafBackPage = toSpread.leftPage;
        leafAngleDeg = -progress * 180;
      }
    }

    const renderPageProps = (
      pNum: number,
      side: 'left' | 'right',
      allowInteractive = true,
    ) => ({
      pageNumber: pNum,
      side,
      pageData: pagesMap[pNum],
      isLoading: loadingPages[pNum],
      error: pageError,
      surahsById,
      settings,
      isFullscreen,
      activeVerseKey,
      activeWordPosition,
      selectedVerseKey: selectedVerse?.verse_key ?? null,
      selectedRange,
      bookmarks,
      hifzVersesMap,
      isFlipping,
      canTurnNext: allowInteractive && side === 'left' && canGoNext,
      canTurnPrev: allowInteractive && side === 'right' && canGoPrev,
      onSelectVerse: (v: QuranVerse) => toggleSelectVerse(v),
      onToggleBookmark: (p: number) => onToggleBookmark(p),
      onRetryLoad: onRetryLoadPage,
      onCornerPointerDown: handleCornerPointerDown,
      onCornerClick: handleCornerClick,
    });

    const crestPos = Math.round(progress * 100);

    return (
      <motion.div
        initial={justOpened ? { opacity: 0.92 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        style={{
          width: `${bookDimensions.width}px`,
          height: `${bookDimensions.height}px`,
        }}
        className={`mushaf-book rounded-2xl p-[6px] bg-gradient-to-b from-[#0f3c2b] via-[#0a2b1f] to-[#082218] shadow-[0_24px_55px_-16px_rgba(10,24,18,0.45)] border border-[#c5a059]/40 ${
          isFlipping ? 'select-none' : ''
        }`}
      >
        {/* Left Stacked Page Thickness Edge */}
        <div
          className="w-1.5 my-1.5 rounded-l-md bg-[var(--mushaf-paper-edge)] border-y border-l border-[var(--mushaf-border)] shrink-0"
          aria-hidden="true"
        />

        {/* 3D Book Stage */}
        <div className="book-stage relative flex-1 grid grid-cols-2 h-full min-h-0">
          {/* LEFT HALF (Even page: 2, 4, 6...) */}
          <div className="relative h-full min-h-0">
            <MushafPage {...renderPageProps(baseLeftPage, 'left', !isFlipping)} />
            {flipState && flipState.direction === 'next' && (
              <div
                className="pointer-events-none absolute inset-0 z-20 rounded-l-xl"
                style={{
                  background: `linear-gradient(to left, rgba(0,0,0,${(1 - progress) * 0.3}) 0%, rgba(0,0,0,${(1 - progress) * 0.1}) 58%, transparent 100%)`,
                }}
              />
            )}
            {flipState && flipState.direction === 'prev' && progress > 0.5 && (
              <div
                className="pointer-events-none absolute inset-0 z-20 rounded-l-xl"
                style={{
                  background: `linear-gradient(to left, rgba(0,0,0,${(1 - progress) * 0.26}) 0%, transparent 65%)`,
                }}
              />
            )}
          </div>

          {/* RIGHT HALF (Odd page: 1, 3, 5...) */}
          <div className="relative h-full min-h-0">
            <MushafPage {...renderPageProps(baseRightPage, 'right', !isFlipping)} />
            {flipState && flipState.direction === 'prev' && (
              <div
                className="pointer-events-none absolute inset-0 z-20 rounded-r-xl"
                style={{
                  background: `linear-gradient(to right, rgba(0,0,0,${(1 - progress) * 0.3}) 0%, rgba(0,0,0,${(1 - progress) * 0.1}) 58%, transparent 100%)`,
                }}
              />
            )}
            {flipState && flipState.direction === 'next' && progress > 0.5 && (
              <div
                className="pointer-events-none absolute inset-0 z-20 rounded-r-xl"
                style={{
                  background: `linear-gradient(to right, rgba(0,0,0,${(1 - progress) * 0.26}) 0%, transparent 65%)`,
                }}
              />
            )}
          </div>

          {/* Center Spine Seam */}
          <div className="mushaf-spine" aria-hidden="true" />

          {/* 3D Turning Leaf with Realistic Curvature Sheen & Edge Depth */}
          {flipState && leafFrontPage !== null && leafBackPage !== null && (
            <div
              className="book-leaf pointer-events-none absolute top-0 bottom-0 w-1/2 z-30"
              style={{
                left: leafOrigin === 'right' ? '0%' : '50%',
                transformOrigin: leafOrigin === 'right' ? 'right center' : 'left center',
                transform: `translateZ(${leafLiftZ}px) rotateY(${leafAngleDeg}deg)`,
              }}
            >
              {/* Front Face of Turning Leaf */}
              <div
                className="book-face absolute inset-0 overflow-hidden rounded-xl"
                style={{
                  boxShadow: `${leafOrigin === 'right' ? '-' : ''}12px 0 26px rgba(0,0,0,${shadowStrength * 0.3})`,
                }}
              >
                <MushafPage
                  {...renderPageProps(
                    leafFrontPage,
                    leafOrigin === 'right' ? 'left' : 'right',
                    false,
                  )}
                />
                {/* Multi-stop Paper Bow & Specular Highlight */}
                <div
                  className="absolute inset-0 z-20 pointer-events-none"
                  style={{
                    opacity: shadowStrength * 0.85,
                    background:
                      leafOrigin === 'right'
                        ? `linear-gradient(to right, rgba(0,0,0,0.16) 0%, rgba(255,255,255,0.24) ${Math.max(15, 70 - crestPos * 0.4)}%, rgba(0,0,0,0.22) 96%, rgba(0,0,0,0.34) 100%)`
                        : `linear-gradient(to left, rgba(0,0,0,0.16) 0%, rgba(255,255,255,0.24) ${Math.max(15, 70 - crestPos * 0.4)}%, rgba(0,0,0,0.22) 96%, rgba(0,0,0,0.34) 100%)`,
                  }}
                />
              </div>

              {/* Back Face of Turning Leaf */}
              <div
                className="book-face book-face-back absolute inset-0 overflow-hidden rounded-xl"
                style={{
                  boxShadow: `${leafOrigin === 'right' ? '' : '-'}12px 0 26px rgba(0,0,0,${shadowStrength * 0.3})`,
                }}
              >
                <MushafPage
                  {...renderPageProps(
                    leafBackPage,
                    leafOrigin === 'right' ? 'right' : 'left',
                    false,
                  )}
                />
                <div
                  className="absolute inset-0 z-20 pointer-events-none"
                  style={{
                    opacity: shadowStrength * 0.8,
                    background:
                      leafOrigin === 'right'
                        ? 'linear-gradient(to right, rgba(0,0,0,0.26) 0%, rgba(255,255,255,0.2) 38%, rgba(0,0,0,0.08) 100%)'
                        : 'linear-gradient(to left, rgba(0,0,0,0.26) 0%, rgba(255,255,255,0.2) 38%, rgba(0,0,0,0.08) 100%)',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Stacked Page Thickness Edge */}
        <div
          className="w-1.5 my-1.5 rounded-r-md bg-[var(--mushaf-paper-edge)] border-y border-r border-[var(--mushaf-border)] shrink-0"
          aria-hidden="true"
        />
      </motion.div>
    );
  };

  const renderMobileSinglePage = () => {
    const activePage = currentPage;
    const p = flipState?.progress ?? 0;
    const isNext = flipState?.direction === 'next';
    const shadowStrength = Math.sin(p * Math.PI);

    // Contained 3D peel & slide so the page turns gracefully inside the bezel without flying off-screen
    const peelShiftPct = flipState ? (isNext ? p * 104 : -p * 104) : 0;
    const peelAngleDeg = flipState ? (isNext ? shadowStrength * 26 : -shadowStrength * 26) : 0;

    return (
      <motion.div
        initial={justOpened ? { opacity: 0.92 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className={`book-stage relative flex items-center justify-center ${
          isFlipping ? 'select-none' : ''
        }`}
        style={{
          width: `${bookDimensions.width}px`,
          height: `${bookDimensions.height}px`,
        }}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div className="relative w-full h-full rounded-2xl p-1 bg-gradient-to-b from-[#0f3c2b] to-[#082218] shadow-2xl border border-[#c5a059]/40 overflow-hidden">
          <div className="relative w-full h-full rounded-xl overflow-hidden">
            {/* Underlying target page revealed smoothly */}
            {isFlipping && flipState && (
              <div className="absolute inset-0">
                <MushafPage
                  pageNumber={flipState.toPage}
                  side="single"
                  pageData={pagesMap[flipState.toPage]}
                  isLoading={loadingPages[flipState.toPage]}
                  error={pageError}
                  surahsById={surahsById}
                  settings={settings}
                  isFullscreen={isFullscreen}
                  activeVerseKey={activeVerseKey}
                  activeWordPosition={activeWordPosition}
                  selectedVerseKey={selectedVerse?.verse_key ?? null}
                  selectedRange={selectedRange}
                  bookmarks={bookmarks}
                  hifzVersesMap={hifzVersesMap}
                  isFlipping
                  onSelectVerse={() => {}}
                  onToggleBookmark={onToggleBookmark}
                />
                <div
                  className="pointer-events-none absolute inset-0 z-20 rounded-xl bg-black"
                  style={{ opacity: (1 - p) * 0.28 }}
                />
              </div>
            )}

            {/* Active Page Leaf peeling cleanly across the frame */}
            <div
              className="book-leaf relative w-full h-full"
              style={{
                transformOrigin: isNext ? 'right center' : 'left center',
                transform: isFlipping
                  ? `translateX(${peelShiftPct}%) rotateY(${peelAngleDeg}deg)`
                  : 'none',
                boxShadow: isFlipping
                  ? `${isNext ? '-' : ''}14px 0 30px rgba(0,0,0,${0.28 * (1 - p * 0.35)})`
                  : undefined,
              }}
            >
              <MushafPage
                pageNumber={activePage}
                side="single"
                pageData={pagesMap[activePage]}
                isLoading={loadingPages[activePage]}
                error={pageError}
                surahsById={surahsById}
                settings={settings}
                isFullscreen={isFullscreen}
                activeVerseKey={activeVerseKey}
                activeWordPosition={activeWordPosition}
                selectedVerseKey={selectedVerse?.verse_key ?? null}
                selectedRange={selectedRange}
                bookmarks={bookmarks}
                hifzVersesMap={hifzVersesMap}
                isFlipping={isFlipping}
                canTurnNext={!isFlipping && canGoNext}
                canTurnPrev={!isFlipping && canGoPrev}
                onSelectVerse={(v) => toggleSelectVerse(v)}
                onToggleBookmark={(pNum) => onToggleBookmark(pNum)}
                onRetryLoad={onRetryLoadPage}
                onCornerPointerDown={handleCornerPointerDown}
                onCornerClick={handleCornerClick}
              />
              {isFlipping && (
                <div
                  className="pointer-events-none absolute inset-0 z-20 rounded-xl"
                  style={{
                    opacity: shadowStrength * 0.75,
                    background: isNext
                      ? 'linear-gradient(to right, rgba(0,0,0,0.08), rgba(255,255,255,0.22) 58%, rgba(0,0,0,0.24) 100%)'
                      : 'linear-gradient(to left, rgba(0,0,0,0.08), rgba(255,255,255,0.22) 58%, rgba(0,0,0,0.24) 100%)',
                  }}
                />
              )}
            </div>
          </div>
        </div>
      </motion.div>
    );
  };

  const selectedParsed = selectedVerse ? parseVerseKey(selectedVerse.verse_key) : null;
  const isSelectedBookmarked = selectedVerse
    ? bookmarks.some((b) => b.id === `verse:${selectedVerse.verse_key}`)
    : false;

  return (
    <div
      ref={(el) => {
        measureRef.current = el;
        containerRef.current = el;
      }}
      className="relative flex items-center justify-center w-full h-full min-h-0 overflow-visible"
    >
      <div className="flex items-center justify-center gap-3 md:gap-4 max-w-full max-h-full">
        {/* RTL Next Page Button on the LEFT */}
        <button
          type="button"
          onClick={() => triggerFlip('next')}
          disabled={!canGoNext || isFlipping}
          title="Page suivante (←)"
          aria-label="Page suivante"
          className="hidden md:inline-flex items-center justify-center w-10 h-10 rounded-full border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] disabled:opacity-30 disabled:cursor-not-allowed shadow-sm transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)]"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        {effectiveSpreadMode ? renderDesktopSpread() : renderMobileSinglePage()}

        {/* RTL Previous Page Button on the RIGHT */}
        <button
          type="button"
          onClick={() => triggerFlip('prev')}
          disabled={!canGoPrev || isFlipping}
          title="Page précédente (→)"
          aria-label="Page précédente"
          className="hidden md:inline-flex items-center justify-center w-10 h-10 rounded-full border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] disabled:opacity-30 disabled:cursor-not-allowed shadow-sm transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)]"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Mobile Edge Turn Tabs (mid-edge so they never cover page footer or corner curls) */}
      <button
        type="button"
        onClick={() => triggerFlip('next')}
        disabled={!canGoNext || isFlipping}
        aria-label="Page suivante"
        className="md:hidden absolute left-0.5 top-1/2 -translate-y-1/2 z-35 inline-flex items-center justify-center w-7 h-12 rounded-r-lg border border-l-0 border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/85 backdrop-blur-sm text-[var(--mushaf-ink)] shadow-sm disabled:opacity-0 disabled:pointer-events-none cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>
      <button
        type="button"
        onClick={() => triggerFlip('prev')}
        disabled={!canGoPrev || isFlipping}
        aria-label="Page précédente"
        className="md:hidden absolute right-0.5 top-1/2 -translate-y-1/2 z-35 inline-flex items-center justify-center w-7 h-12 rounded-l-lg border border-r-0 border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/85 backdrop-blur-sm text-[var(--mushaf-ink)] shadow-sm disabled:opacity-0 disabled:pointer-events-none cursor-pointer"
      >
        <ChevronRight className="w-4 h-4" />
      </button>

      {/* Selected Verse / Multi-Verse Quick Action Bar */}
      {selectedVerse && selectedParsed && (() => {
        const surahMeta = surahsById[selectedParsed.surahId];
        const maxSurahVerse = surahMeta?.verses_count ?? 286;
        const activeStart =
          selectedRange && selectedRange.surahId === selectedParsed.surahId
            ? selectedRange.startVerse
            : selectedParsed.verseNumber;
        const activeEnd =
          selectedRange && selectedRange.surahId === selectedParsed.surahId
            ? selectedRange.endVerse
            : selectedParsed.verseNumber;
        const selectedCount = Math.max(1, activeEnd - activeStart + 1);
        const isMultiVerse = selectedCount > 1;

        const selectedHifz = hifzVersesMap?.[selectedVerse.verse_key];
        const isMastered = selectedHifz?.status === 'mastered';
        const isToReview = selectedHifz?.status === 'to_review';
        const parsedCount = Math.max(
          1,
          Math.min(999, Math.floor(Number(quickRepeatInput) || 5)),
        );

        const handleEnableMultiVerse = () => {
          if (maxSurahVerse <= 1) return;
          if (!isMultiVerse) {
            const nextStart =
              activeEnd < maxSurahVerse ? activeStart : Math.max(1, activeStart - 1);
            const nextEnd =
              activeEnd < maxSurahVerse ? activeEnd + 1 : activeEnd;
            setSelectedRange({
              surahId: selectedParsed.surahId,
              startVerse: nextStart,
              endVerse: nextEnd,
            });
            setIsPickingRangeEnd(true);
          } else {
            setIsPickingRangeEnd((prev) => !prev);
          }
        };

        const handleStepRange = (delta: -1 | 1) => {
          setIsPickingRangeEnd(false);
          if (delta === 1) {
            if (activeEnd < maxSurahVerse) {
              setSelectedRange({
                surahId: selectedParsed.surahId,
                startVerse: activeStart,
                endVerse: activeEnd + 1,
              });
            } else if (activeStart > 1) {
              setSelectedRange({
                surahId: selectedParsed.surahId,
                startVerse: activeStart - 1,
                endVerse: activeEnd,
              });
            }
          } else if (activeEnd > activeStart) {
            setSelectedRange({
              surahId: selectedParsed.surahId,
              startVerse: activeStart,
              endVerse: activeEnd - 1,
            });
          }
        };

        return (
          <div className="absolute bottom-12 md:bottom-3 left-1/2 -translate-x-1/2 z-40 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/96 backdrop-blur-md shadow-lg text-xs max-w-[96%]">
            {/* Verse or Multi-Verse Selection Label + Quick Stepper */}
            <div className="inline-flex items-center gap-1.5 shrink-0">
              <span className="font-semibold text-[var(--mushaf-ink)] tabular-nums whitespace-nowrap">
                {surahMeta?.name_simple ?? `S.${selectedParsed.surahId}`} ·{' '}
                {isMultiVerse
                  ? `${selectedParsed.surahId}:${activeStart}–${activeEnd} (${selectedCount} v.)`
                  : selectedVerse.verse_key}
              </span>

              {maxSurahVerse > 1 && !isMultiVerse && (
                <button
                  type="button"
                  onClick={handleEnableMultiVerse}
                  title="Sélectionner 2, 3 ou plusieurs versets à répéter ensemble"
                  className="inline-flex items-center gap-0.5 px-2 h-6 rounded-md border border-[var(--mushaf-emerald)]/45 bg-[var(--mushaf-emerald-bg)]/60 text-[var(--mushaf-emerald)] font-medium hover:bg-[var(--mushaf-emerald-bg)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3 h-3" />
                  <span>Plusieurs</span>
                </button>
              )}

              {isMultiVerse && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStepRange(-1)}
                    aria-label="Retirer un verset de la sélection"
                    title="Un verset de moins"
                    className="inline-flex items-center justify-center w-6 h-6 rounded border border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepRange(1)}
                    disabled={activeStart === 1 && activeEnd >= maxSurahVerse}
                    aria-label="Ajouter un verset à la sélection"
                    title="Un verset de plus"
                    className="inline-flex items-center justify-center w-6 h-6 rounded border border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleEnableMultiVerse}
                    title="Toucher directement un verset sur la page pour fixer la fin"
                    className={`px-1.5 h-6 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isPickingRangeEnd
                        ? 'border-[var(--mushaf-gold)] bg-[var(--mushaf-gold-soft)]/40 text-[var(--mushaf-ink)]'
                        : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
                    }`}
                  >
                    {isPickingRangeEnd ? 'Touchez la fin…' : 'Fin'}
                  </button>
                </div>
              )}
            </div>

            {isPickingRangeEnd && (
              <span className="text-[11px] font-medium text-[var(--mushaf-gold)] whitespace-nowrap">
                Touchez un verset ou +/-
              </span>
            )}

            <span aria-hidden="true" className="text-[var(--mushaf-ink-muted)] hidden sm:inline">
              ·
            </span>

            {/* Repeat Input + Infinity + Loop Strategy (when multi-verse) + Play Repeat */}
            <div className="inline-flex items-center gap-1 shrink-0">
              {isMultiVerse && (
                <button
                  type="button"
                  onClick={() =>
                    setRangeStrategy((prev) =>
                      prev === 'sequence' ? 'individual' : 'sequence',
                    )
                  }
                  title={
                    rangeStrategy === 'sequence'
                      ? 'En boucle : lit les versets sélectionnés à la suite puis recommence'
                      : '1 par 1 : répète chaque verset avant de passer au suivant'
                  }
                  className="px-2 h-6 rounded border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/60 text-[11px] font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer whitespace-nowrap"
                >
                  {rangeStrategy === 'sequence' ? 'En boucle' : '1 par 1'}
                </button>
              )}

              <label htmlFor="quick-verse-repeat-input" className="sr-only">
                Nombre de répétitions
              </label>
              <input
                id="quick-verse-repeat-input"
                type="number"
                min={1}
                max={999}
                value={quickRepeatUnlimited ? '' : quickRepeatInput}
                placeholder="∞"
                onChange={(e) => {
                  setQuickRepeatUnlimited(false);
                  setQuickRepeatInput(e.target.value);
                }}
                aria-label="Nombre de répétitions"
                className="w-11 h-6 px-1 rounded border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-center text-xs font-medium text-[var(--mushaf-ink)] tabular-nums"
              />
              <button
                type="button"
                onClick={() => setQuickRepeatUnlimited((prev) => !prev)}
                title="Répéter indéfiniment"
                aria-pressed={quickRepeatUnlimited}
                aria-label="Répéter indéfiniment"
                className={`inline-flex items-center justify-center w-6 h-6 rounded border transition-colors cursor-pointer ${
                  quickRepeatUnlimited
                    ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                    : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
                }`}
              >
                <InfinityIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPickingRangeEnd(false);
                  const countArg = quickRepeatUnlimited ? 'infinite' : parsedCount;
                  if (isMultiVerse) {
                    onRepeatRange(
                      selectedParsed.surahId,
                      activeStart,
                      activeEnd,
                      countArg,
                      rangeStrategy,
                    );
                  } else {
                    onRepeatVerse(
                      selectedParsed.surahId,
                      selectedParsed.verseNumber,
                      countArg,
                    );
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 h-6 rounded bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] font-medium cursor-pointer whitespace-nowrap"
              >
                {isMultiVerse ? (
                  <Repeat className="w-3.5 h-3.5" />
                ) : (
                  <Repeat1 className="w-3.5 h-3.5" />
                )}
                <span>
                  {quickRepeatUnlimited ? '∞' : `${parsedCount}×`}
                </span>
              </button>
            </div>

            <span aria-hidden="true" className="text-[var(--mushaf-ink-muted)] hidden sm:inline">
              ·
            </span>

            {/* Hifz Mastery, Review & Add-to-Goal Controls */}
            <div className="inline-flex items-center gap-1 shrink-0">
              {!isMultiVerse && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      onSetVerseHifzStatus(
                        selectedParsed.surahId,
                        selectedParsed.verseNumber,
                        isMastered ? 'in_progress' : 'mastered',
                      )
                    }
                    title={isMastered ? 'Retirer le statut Maîtrisé' : 'Marquer ce verset comme maîtrisé'}
                    className={`inline-flex items-center gap-1 px-2 h-6 rounded border font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isMastered
                        ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                        : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)]'
                    }`}
                  >
                    <Check className="w-3 h-3" />
                    <span>{isMastered ? 'Maîtrisé' : 'Maîtriser'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onSetVerseHifzStatus(
                        selectedParsed.surahId,
                        selectedParsed.verseNumber,
                        isToReview ? 'in_progress' : 'to_review',
                      )
                    }
                    title={isToReview ? 'Retirer de la révision' : 'Marquer ce verset à réviser'}
                    className={`inline-flex items-center gap-1 px-2 h-6 rounded border font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isToReview
                        ? 'border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
                    }`}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span className="hidden sm:inline">À réviser</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  if (isMultiVerse && onSaveHifzGoalRange) {
                    onSaveHifzGoalRange(
                      selectedParsed.surahId,
                      activeStart,
                      activeEnd,
                    );
                    setGoalFeedback('Plage ajoutée ✓');
                  } else {
                    const res = onAddVerseToHifzGoal(
                      selectedParsed.surahId,
                      selectedParsed.verseNumber,
                    );
                    setGoalFeedback(
                      res === 'already_in_goal'
                        ? 'Déjà dans l’objectif'
                        : 'Ajouté Hifz ✓',
                    );
                  }
                  if (goalFeedbackTimerRef.current !== null) {
                    window.clearTimeout(goalFeedbackTimerRef.current);
                  }
                  goalFeedbackTimerRef.current = window.setTimeout(() => {
                    setGoalFeedback(null);
                    goalFeedbackTimerRef.current = null;
                  }, 1800);
                }}
                title={
                  isMultiVerse
                    ? 'Enregistrer cette plage dans les objectifs Hifz'
                    : 'Ajouter ce verset à un objectif Hifz'
                }
                className="inline-flex items-center gap-1 px-2 h-6 rounded border border-[var(--mushaf-gold)]/50 text-[var(--mushaf-gold)] hover:bg-[var(--mushaf-paper-edge)] font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3 h-3" />
                <span>{goalFeedback ?? 'Objectif'}</span>
              </button>
            </div>

            {!isMultiVerse && (
              <button
                type="button"
                onClick={() =>
                  onToggleBookmark(selectedVerse.page_number, selectedVerse.verse_key)
                }
                title={isSelectedBookmarked ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                className="inline-flex items-center gap-1 font-medium text-[var(--mushaf-gold)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                <Bookmark
                  className="w-3.5 h-3.5"
                  fill={isSelectedBookmarked ? 'currentColor' : 'none'}
                />
                <span className="hidden sm:inline">
                  {isSelectedBookmarked ? 'Retirer' : 'Favori'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => toggleSelectVerse(null)}
              aria-label="Fermer la sélection"
              className="ml-0.5 text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}
    </div>
  );
}
