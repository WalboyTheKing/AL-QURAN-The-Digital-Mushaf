import { useEffect, useState } from 'react';
import {
  Bookmark,
  Clock,
  Play,
  Repeat,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  HifzConfig,
  HifzSessionState,
  SavedHifzProgress,
} from '../../types/audio';
import type {
  BookmarkItem,
  JuzMapping,
  LastReadPosition,
  Surah,
} from '../../types/quran';
import { parseVerseKey } from '../../utils/quranPagination';
import { JuzNavigator } from './JuzNavigator';
import { PageNavigator } from './PageNavigator';
import { SurahSelector } from './SurahSelector';
import { UniversalSearch } from './UniversalSearch';
import { VerseNavigator } from './VerseNavigator';

export type NavTab = 'surahs' | 'pages' | 'juz' | 'verse' | 'bookmarks';

interface NavigationDrawerProps {
  isOpen: boolean;
  initialTab?: NavTab;
  onClose: () => void;
  surahs: Surah[];
  surahsById: Record<number, Surah>;
  juzs: JuzMapping[];
  currentPage: number;
  bookmarks: BookmarkItem[];
  lastRead: LastReadPosition | null;
  recentReads: LastReadPosition[];
  hifzConfig: HifzConfig;
  hifzSession: HifzSessionState;
  savedHifz: SavedHifzProgress | null;
  hifzStatsSummary?: {
    mastered: number;
    toReview: number;
  };
  onGoToPage: (page: number) => void;
  onGoToSurah: (surahId: number) => void;
  onGoToJuz: (juzNumber: number) => Promise<void>;
  onGoToHizb: (hizbNumber: number) => Promise<void>;
  onGoToRub: (rubNumber: number) => Promise<void>;
  onGoToVerse: (surahId: number, verseNumber: number) => Promise<void>;
  onPlayVerse: (surahId: number, verseNumber: number) => Promise<void> | void;
  onRemoveBookmark: (id: string) => void;
  onResumeHifz: (
    overrideConfig?: Partial<HifzConfig>,
    resumeVerseNumber?: number,
    resumeRepetition?: number,
  ) => void;
  onOpenHifzPanel: () => void;
}

export function NavigationDrawer({
  isOpen,
  initialTab = 'surahs',
  onClose,
  surahs,
  surahsById,
  juzs,
  currentPage,
  bookmarks,
  lastRead,
  recentReads,
  hifzConfig,
  hifzSession,
  savedHifz,
  hifzStatsSummary,
  onGoToPage,
  onGoToSurah,
  onGoToJuz,
  onGoToHizb,
  onGoToRub,
  onGoToVerse,
  onPlayVerse,
  onRemoveBookmark,
  onResumeHifz,
  onOpenHifzPanel,
}: NavigationDrawerProps) {
  const [tab, setTab] = useState<NavTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
    }
  }, [isOpen, initialTab]);

  if (!isOpen) return null;

  const closeAndResetSearch = () => {
    setSearchQuery('');
    onClose();
  };

  const navigateAndClose = (fn: () => void) => {
    fn();
    closeAndResetSearch();
  };

  const isSearchActive = searchQuery.trim().length > 0;

  // Determine the active or saved Hifz memorization objective
  const hasLiveHifz = hifzSession.status !== 'idle';
  const hifzGoalSource = hasLiveHifz
    ? {
        surahId: hifzSession.surahId,
        startVerse: hifzSession.startVerse,
        endVerse: hifzSession.endVerse,
        currentVerseNumber: hifzSession.currentVerseNumber,
        currentRepetition: hifzSession.currentRepetition,
        repeatCount: hifzSession.repeatCount,
        config: hifzConfig,
        isLive: true,
      }
    : savedHifz
      ? {
          surahId: savedHifz.config.surahId,
          startVerse: savedHifz.config.startVerse,
          endVerse: savedHifz.config.endVerse,
          currentVerseNumber: savedHifz.currentVerseNumber,
          currentRepetition: savedHifz.currentRepetition,
          repeatCount: savedHifz.config.repeatCount,
          config: savedHifz.config,
          isLive: false,
        }
      : null;

  const effectiveRecentReads =
    recentReads.length > 0 ? recentReads : lastRead ? [lastRead] : [];

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch justify-end">
      {/* Backdrop lighter on mobile so the Mushaf remains clearly visible above the bottom sheet */}
      <div
        className="fixed inset-0 bg-black/25 sm:bg-black/45 sm:backdrop-blur-[1px]"
        onClick={closeAndResetSearch}
        aria-hidden="true"
      />

      <aside
        aria-label="Index et navigation du Mushaf"
        className="relative z-10 flex flex-col w-full h-[64dvh] rounded-t-2xl border-t sm:h-full sm:max-w-md sm:rounded-none sm:border-t-0 sm:border-l bg-[var(--mushaf-paper)] border-[var(--mushaf-border)] shadow-2xl p-4 sm:p-5"
      >
        {/* Mobile sheet handle */}
        <div
          className="sm:hidden w-10 h-1 rounded-full bg-[var(--mushaf-border)] mx-auto mb-2 shrink-0"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--mushaf-border)] shrink-0">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[var(--mushaf-ink)] leading-none">
              Index du Mushaf
            </h2>
            <p className="text-[11px] text-[var(--mushaf-ink-muted)] mt-1">
              Recherche universelle, sourates, pages, Juz, versets et repères
            </p>
          </div>
          <button
            type="button"
            onClick={closeAndResetSearch}
            aria-label="Fermer l’index"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. Universal Search */}
        <div className="pt-3 shrink-0">
          <UniversalSearch
            query={searchQuery}
            onQueryChange={setSearchQuery}
            surahs={surahs}
            surahsById={surahsById}
            onGoToPage={(p) => navigateAndClose(() => onGoToPage(p))}
            onGoToSurah={(id) => navigateAndClose(() => onGoToSurah(id))}
            onGoToJuz={async (j) => {
              await onGoToJuz(j);
              closeAndResetSearch();
            }}
            onGoToHizb={async (h) => {
              await onGoToHizb(h);
              closeAndResetSearch();
            }}
            onGoToVerse={async (s, v) => {
              await onGoToVerse(s, v);
              closeAndResetSearch();
            }}
            onPlayVerse={async (s, v) => {
              await onPlayVerse(s, v);
              closeAndResetSearch();
            }}
          />
        </div>

        {/* Navigation Tabs & Active Tab Body (hidden while Universal Search has query) */}
        {!isSearchActive && (
          <>
            <div className="grid grid-cols-5 gap-1 p-1 my-3 rounded-lg bg-[var(--mushaf-paper-edge)] shrink-0">
              {(
                [
                  ['surahs', 'Sourates'],
                  ['pages', 'Pages'],
                  ['juz', 'Juz / Hizb'],
                  ['verse', 'Verset'],
                  ['bookmarks', 'Repères'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`py-1.5 px-1 rounded-md text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                    tab === key
                      ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                      : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 min-h-0 flex flex-col">
              {tab === 'surahs' && (
                <SurahSelector
                  surahs={surahs}
                  currentPage={currentPage}
                  onSelectSurah={(id) => navigateAndClose(() => onGoToSurah(id))}
                />
              )}

              {tab === 'pages' && (
                <PageNavigator
                  currentPage={currentPage}
                  onGoToPage={(p) => navigateAndClose(() => onGoToPage(p))}
                />
              )}

              {tab === 'juz' && (
                <JuzNavigator
                  juzs={juzs}
                  surahsById={surahsById}
                  onGoToJuz={async (j) => {
                    await onGoToJuz(j);
                    closeAndResetSearch();
                  }}
                  onGoToHizb={async (h) => {
                    await onGoToHizb(h);
                    closeAndResetSearch();
                  }}
                  onGoToRub={async (r) => {
                    await onGoToRub(r);
                    closeAndResetSearch();
                  }}
                />
              )}

              {tab === 'verse' && (
                <VerseNavigator
                  surahs={surahs}
                  onGoToVerse={async (s, v) => {
                    await onGoToVerse(s, v);
                    closeAndResetSearch();
                  }}
                  onPlayVerse={async (s, v) => {
                    await onPlayVerse(s, v);
                    closeAndResetSearch();
                  }}
                />
              )}

              {tab === 'bookmarks' && (
                <div className="flex-1 overflow-y-auto mushaf-scroll space-y-4 pr-0.5">
                  {/* Section 1: Objectifs de mémorisation (Hifz) */}
                  <section className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--mushaf-emerald)] flex items-center gap-1.5">
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Objectif de mémorisation (Hifz)</span>
                      </h3>
                      {hifzStatsSummary && (
                        <span className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                          {hifzStatsSummary.mastered} maîtrisé{hifzStatsSummary.mastered > 1 ? 's' : ''}
                          {hifzStatsSummary.toReview > 0
                            ? ` · ${hifzStatsSummary.toReview} à réviser`
                            : ''}
                        </span>
                      )}
                    </div>

                    {hifzGoalSource ? (
                      <div className="p-3 rounded-lg border border-[var(--mushaf-emerald)]/40 bg-[var(--mushaf-emerald-bg)]/55 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[var(--mushaf-ink)] truncate">
                              {surahsById[hifzGoalSource.surahId]?.name_simple ??
                                `Sourate ${hifzGoalSource.surahId}`}
                              {' · '}
                              <span className="tabular-nums">
                                {hifzGoalSource.startVerse === hifzGoalSource.endVerse
                                  ? `Verset ${hifzGoalSource.surahId}:${hifzGoalSource.startVerse}`
                                  : `Versets ${hifzGoalSource.startVerse}–${hifzGoalSource.endVerse}`}
                              </span>
                            </div>
                            <div className="text-xs text-[var(--mushaf-ink-muted)] mt-0.5 tabular-nums">
                              Actuel : {hifzGoalSource.surahId}:{hifzGoalSource.currentVerseNumber} ·{' '}
                              Répétition {hifzGoalSource.currentRepetition} /{' '}
                              {hifzGoalSource.repeatCount === 0
                                ? '∞'
                                : hifzGoalSource.repeatCount}
                            </div>
                          </div>
                          {hifzGoalSource.isLive && (
                            <span className="px-2 py-0.5 rounded bg-[#0d4a34] text-[#faf6ec] text-[10px] font-medium shrink-0">
                              En cours
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigateAndClose(() =>
                                onResumeHifz(
                                  hifzGoalSource.config,
                                  hifzGoalSource.currentVerseNumber,
                                  hifzGoalSource.currentRepetition,
                                ),
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Reprendre l’objectif</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateAndClose(onOpenHifzPanel)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)] text-xs font-medium text-[var(--mushaf-ink)] cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3.5 h-3.5" />
                            <span>Configurer Hifz</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg border border-dashed border-[var(--mushaf-border)] flex items-center justify-between gap-2">
                        <span className="text-xs text-[var(--mushaf-ink-muted)]">
                          Aucun objectif de mémorisation actif.
                        </span>
                        <button
                          type="button"
                          onClick={() => navigateAndClose(onOpenHifzPanel)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)] text-xs font-medium text-[var(--mushaf-ink)] shrink-0 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Configurer Hifz</span>
                        </button>
                      </div>
                    )}
                  </section>

                  {/* Section 2: Derniers versets & pages lus */}
                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--mushaf-ink-muted)] flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Derniers versets & pages lus</span>
                    </h3>

                    {effectiveRecentReads.length === 0 ? (
                      <p className="text-xs text-[var(--mushaf-ink-muted)] py-2">
                        Aucune lecture récente enregistrée.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--mushaf-border)] rounded-lg border border-[var(--mushaf-border)] overflow-hidden">
                        {effectiveRecentReads.map((item, idx) => {
                          const surahName =
                            surahsById[item.surahId]?.name_simple ?? `Sourate ${item.surahId}`;
                          const parsed = item.verseKey ? parseVerseKey(item.verseKey) : null;
                          return (
                            <button
                              key={`${item.pageNumber}-${item.verseKey ?? 'page'}-${idx}`}
                              type="button"
                              onClick={() => {
                                if (parsed) {
                                  void onGoToVerse(parsed.surahId, parsed.verseNumber).then(() =>
                                    closeAndResetSearch(),
                                  );
                                } else {
                                  navigateAndClose(() => onGoToPage(item.pageNumber));
                                }
                              }}
                              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--mushaf-paper-edge)]/60 cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-[var(--mushaf-ink)] truncate tabular-nums">
                                  {surahName}
                                  {item.verseKey ? ` · Verset ${item.verseKey}` : ''}
                                </div>
                                <div className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                                  Page {item.pageNumber}
                                </div>
                              </div>
                              <span className="text-[11px] font-medium text-[var(--mushaf-emerald)] shrink-0">
                                Reprendre
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Section 3: Favoris */}
                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--mushaf-gold)] flex items-center gap-1.5">
                      <Bookmark className="w-3.5 h-3.5" />
                      <span>Favoris ({bookmarks.length})</span>
                    </h3>

                    {bookmarks.length === 0 ? (
                      <p className="text-xs text-[var(--mushaf-ink-muted)] py-4 text-center">
                        Aucun favori enregistré. Utilisez « Marquer » au bas d’une page ou cliquez sur un verset.
                      </p>
                    ) : (
                      <div className="divide-y divide-[var(--mushaf-border)] rounded-lg border border-[var(--mushaf-border)] overflow-hidden">
                        {bookmarks.map((bm) => {
                          const parsedVerse = bm.verseKey
                            ? parseVerseKey(bm.verseKey)
                            : null;
                          return (
                            <div
                              key={bm.id}
                              className="flex items-center justify-between gap-2 px-3 py-2"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (parsedVerse) {
                                    void onGoToVerse(
                                      parsedVerse.surahId,
                                      parsedVerse.verseNumber,
                                    ).then(() => closeAndResetSearch());
                                  } else {
                                    navigateAndClose(() => onGoToPage(bm.pageNumber));
                                  }
                                }}
                                className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer hover:opacity-80"
                              >
                                <Bookmark
                                  className="w-4 h-4 text-[var(--mushaf-gold)] shrink-0"
                                  fill="currentColor"
                                />
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span className="text-xs font-medium text-[var(--mushaf-ink)] truncate tabular-nums">
                                      {bm.surahName}
                                      {bm.verseKey ? ` · ${bm.verseKey}` : ''}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded bg-[var(--mushaf-paper-edge)] text-[10px] font-medium text-[var(--mushaf-ink-muted)] shrink-0">
                                      {bm.verseKey ? 'Verset' : 'Page'}
                                    </span>
                                  </div>
                                  <div className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                                    Page {bm.pageNumber}
                                  </div>
                                </div>
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveBookmark(bm.id)}
                                aria-label="Supprimer le favori"
                                className="p-1.5 rounded text-[var(--mushaf-ink-muted)] hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}

