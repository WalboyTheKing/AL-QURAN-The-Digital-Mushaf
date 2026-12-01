import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Compass, Hash, Layers, Loader2, Play, Search, Sparkles, X } from 'lucide-react';
import { searchQuranVerses } from '../../services/quranApi';
import type { SearchVerseResult, Surah } from '../../types/quran';
import {
  formatQuranDisplayText,
  parseVerseKey,
  TOTAL_MUSHAF_PAGES,
} from '../../utils/quranPagination';

interface UniversalSearchProps {
  query: string;
  onQueryChange: (q: string) => void;
  surahs: Surah[];
  surahsById: Record<number, Surah>;
  onGoToPage: (page: number) => void;
  onGoToSurah: (surahId: number) => void;
  onGoToJuz: (juzNumber: number) => Promise<void>;
  onGoToHizb: (hizbNumber: number) => Promise<void>;
  onGoToVerse: (surahId: number, verseNumber: number) => Promise<void>;
  onPlayVerse: (surahId: number, verseNumber: number) => Promise<void>;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .trim();
}

export function UniversalSearch({
  query,
  onQueryChange,
  surahs,
  surahsById,
  onGoToPage,
  onGoToSurah,
  onGoToJuz,
  onGoToHizb,
  onGoToVerse,
  onPlayVerse,
}: UniversalSearchProps) {
  const [verseResults, setVerseResults] = useState<SearchVerseResult[]>([]);
  const [searchingApi, setSearchingApi] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const trimmed = query.trim();

  // Instant smart structural parsing (2:255, page 42, juz 30, hizb 12)
  const smartMatches = useMemo(() => {
    if (!trimmed) return null;

    // 1. Verse reference e.g. "2:255", "2 255", "2/255"
    const verseMatch = trimmed.match(/^(\d{1,3})\s*[:/\s]\s*(\d{1,3})$/);
    let verseRef: { surah: Surah; verseNum: number } | null = null;
    if (verseMatch) {
      const sId = Number(verseMatch[1]);
      const vNum = Number(verseMatch[2]);
      const surah = surahsById[sId];
      if (surah && vNum >= 1 && vNum <= surah.verses_count) {
        verseRef = { surah, verseNum: vNum };
      }
    }

    // 2. Page match ("page 42", "p.42", "p42", or plain integer 1..604)
    const pagePrefixMatch = trimmed.match(/^(?:page|p\.?)\s*(\d{1,3})$/i);
    const plainNumMatch = trimmed.match(/^(\d{1,3})$/);
    const pageNum = pagePrefixMatch
      ? Number(pagePrefixMatch[1])
      : plainNumMatch
        ? Number(plainNumMatch[1])
        : null;
    const validPage =
      pageNum !== null && pageNum >= 1 && pageNum <= TOTAL_MUSHAF_PAGES ? pageNum : null;

    // 3. Juz match ("juz 30", "j30")
    const juzMatch = trimmed.match(/^(?:juz|j)\s*(\d{1,2})$/i);
    const juzNum = juzMatch ? Number(juzMatch[1]) : null;
    const validJuz = juzNum !== null && juzNum >= 1 && juzNum <= 30 ? juzNum : null;

    // 4. Hizb match ("hizb 12", "h12")
    const hizbMatch = trimmed.match(/^(?:hizb|h)\s*(\d{1,2})$/i);
    const hizbNum = hizbMatch ? Number(hizbMatch[1]) : null;
    const validHizb = hizbNum !== null && hizbNum >= 1 && hizbNum <= 60 ? hizbNum : null;

    // 5. Surah matches
    const norm = normalizeSearch(trimmed);
    const matchingSurahs = surahs
      .filter((s) => {
        return (
          String(s.id) === norm ||
          normalizeSearch(s.name_simple).includes(norm) ||
          normalizeSearch(s.name_complex).includes(norm) ||
          normalizeSearch(s.translated_name.name).includes(norm) ||
          normalizeSearch(s.name_arabic).includes(norm)
        );
      })
      .slice(0, 6);

    return {
      verseRef,
      validPage,
      validJuz,
      validHizb,
      matchingSurahs,
    };
  }, [trimmed, surahs, surahsById]);

  // Debounced text search via Quran.com API v4 when user enters words
  useEffect(() => {
    if (
      !trimmed ||
      trimmed.length < 3 ||
      /^\d+([:/\s]\d+)?$/.test(trimmed) ||
      /^(?:page|p\.?|juz|j|hizb|h)\s*\d+$/i.test(trimmed)
    ) {
      setVerseResults([]);
      setSearchingApi(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearchingApi(true);
      void searchQuranVerses(trimmed, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setVerseResults(res);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setVerseResults([]);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSearchingApi(false);
          }
        });
    }, 340);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed]);

  const runAsync = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  const hasLocalResults = Boolean(
    smartMatches &&
      (smartMatches.verseRef ||
        smartMatches.validPage ||
        smartMatches.validJuz ||
        smartMatches.validHizb ||
        smartMatches.matchingSurahs.length > 0),
  );

  return (
    <div className="flex flex-col">
      {/* Universal Search Input */}
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--mushaf-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Sourate, 2:255, page 42, juz 30, ou mot…"
          aria-label="Recherche universelle dans le Mushaf"
          className="w-full pl-9 pr-8 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs sm:text-sm text-[var(--mushaf-ink)] placeholder:text-[var(--mushaf-ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)]"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="Effacer la recherche"
            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Universal Results Panel (shown only when user is typing) */}
      {trimmed && (
        <div className="mt-3 flex-1 min-h-0 max-h-[46dvh] sm:max-h-[65dvh] overflow-y-auto mushaf-scroll space-y-3 pr-0.5">
          {/* Direct Reference / Page / Juz / Hizb */}
          {smartMatches &&
            (smartMatches.verseRef ||
              smartMatches.validPage ||
              smartMatches.validJuz ||
              smartMatches.validHizb) && (
              <div className="space-y-1.5">
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--mushaf-ink-muted)]">
                  Accès direct
                </span>

                {smartMatches.verseRef && (
                  <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--mushaf-emerald)]/45 bg-[var(--mushaf-emerald-bg)]/55">
                    <div className="flex items-center gap-2 min-w-0">
                      <Sparkles className="w-4 h-4 text-[var(--mushaf-emerald)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--mushaf-ink)] truncate tabular-nums">
                          Verset {smartMatches.verseRef.surah.id}:
                          {smartMatches.verseRef.verseNum} ·{' '}
                          {smartMatches.verseRef.surah.name_simple}
                        </div>
                        <div className="text-[11px] text-[var(--mushaf-ink-muted)] truncate">
                          {smartMatches.verseRef.surah.translated_name.name}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          void runAsync('verse-go', () =>
                            onGoToVerse(
                              smartMatches.verseRef!.surah.id,
                              smartMatches.verseRef!.verseNum,
                            ),
                          )
                        }
                        className="px-2.5 py-1 rounded border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-[11px] font-medium text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
                      >
                        {busyAction === 'verse-go' ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          'Ouvrir'
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          void runAsync('verse-play', () =>
                            onPlayVerse(
                              smartMatches.verseRef!.surah.id,
                              smartMatches.verseRef!.verseNum,
                            ),
                          )
                        }
                        aria-label="Lire ce verset"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0d4a34] text-[#faf6ec] text-[11px] font-medium cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>Lire</span>
                      </button>
                    </div>
                  </div>
                )}

                {smartMatches.validPage && (
                  <button
                    type="button"
                    onClick={() => onGoToPage(smartMatches.validPage!)}
                    className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)]/70 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--mushaf-ink)] tabular-nums">
                      <Hash className="w-4 h-4 text-[var(--mushaf-gold)]" />
                      <span>Page {smartMatches.validPage} / {TOTAL_MUSHAF_PAGES}</span>
                    </div>
                    <span className="text-[11px] font-medium text-[var(--mushaf-gold)]">
                      Ouvrir
                    </span>
                  </button>
                )}

                {smartMatches.validJuz && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAsync('juz', () => onGoToJuz(smartMatches.validJuz!))
                    }
                    className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)]/70 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--mushaf-ink)] tabular-nums">
                      <Compass className="w-4 h-4 text-[var(--mushaf-gold)]" />
                      <span>Juz {smartMatches.validJuz}</span>
                    </div>
                    {busyAction === 'juz' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--mushaf-emerald)]" />
                    ) : (
                      <span className="text-[11px] font-medium text-[var(--mushaf-gold)]">
                        Ouvrir
                      </span>
                    )}
                  </button>
                )}

                {smartMatches.validHizb && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAsync('hizb', () => onGoToHizb(smartMatches.validHizb!))
                    }
                    className="w-full flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)]/70 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--mushaf-ink)] tabular-nums">
                      <Layers className="w-4 h-4 text-[var(--mushaf-gold)]" />
                      <span>Hizb {smartMatches.validHizb}</span>
                    </div>
                    {busyAction === 'hizb' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--mushaf-emerald)]" />
                    ) : (
                      <span className="text-[11px] font-medium text-[var(--mushaf-gold)]">
                        Ouvrir
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}

          {/* Matching Surahs */}
          {smartMatches && smartMatches.matchingSurahs.length > 0 && (
            <div className="space-y-1">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--mushaf-ink-muted)]">
                Sourates
              </span>
              <div className="divide-y divide-[var(--mushaf-border)] rounded-lg border border-[var(--mushaf-border)] overflow-hidden">
                {smartMatches.matchingSurahs.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onGoToSurah(s.id)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[var(--mushaf-paper-edge)]/70 cursor-pointer"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <BookOpen className="w-3.5 h-3.5 text-[var(--mushaf-gold)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--mushaf-ink)] truncate tabular-nums">
                          {s.id}. {s.name_simple}{' '}
                          <span className="text-[var(--mushaf-ink-muted)] font-normal">
                            · {s.translated_name.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                          Page {s.pages[0]} · {s.verses_count} versets
                        </div>
                      </div>
                    </div>
                    <span dir="rtl" className="font-quran text-base text-[var(--mushaf-ink)] shrink-0">
                      {s.name_arabic}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quran Text Search Results */}
          {(searchingApi || verseResults.length > 0) && (
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--mushaf-ink-muted)]">
                  Versets correspondants
                </span>
                {searchingApi && (
                  <Loader2 className="w-3 h-3 animate-spin text-[var(--mushaf-emerald)]" />
                )}
              </div>

              {verseResults.length > 0 && (
                <div className="divide-y divide-[var(--mushaf-border)] rounded-lg border border-[var(--mushaf-border)] overflow-hidden">
                  {verseResults.map((res) => {
                    const parsed = parseVerseKey(res.verseKey);
                    const s = surahsById[parsed.surahId];
                    const busyKey = `res-${res.verseKey}`;
                    return (
                      <button
                        key={res.verseKey}
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          void runAsync(busyKey, () =>
                            onGoToVerse(parsed.surahId, parsed.verseNumber),
                          )
                        }
                        className="w-full text-left px-3 py-2 hover:bg-[var(--mushaf-paper-edge)]/70 transition-colors cursor-pointer space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-semibold text-[var(--mushaf-emerald)] tabular-nums">
                            {s ? `${s.name_simple} · ` : ''}Verset {res.verseKey}
                          </span>
                          {busyAction === busyKey ? (
                            <Loader2 className="w-3 h-3 animate-spin text-[var(--mushaf-emerald)]" />
                          ) : (
                            <span className="text-[var(--mushaf-gold)] font-medium">
                              Aller
                            </span>
                          )}
                        </div>
                        {res.textUthmani && (
                          <p
                            dir="rtl"
                            className="font-quran text-sm text-[var(--mushaf-ink)] truncate"
                          >
                            {formatQuranDisplayText(undefined, res.textUthmani)}
                          </p>
                        )}
                        {res.translationText && (
                          <p className="text-[11px] text-[var(--mushaf-ink-muted)] line-clamp-2">
                            {res.translationText}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {!hasLocalResults && !searchingApi && verseResults.length === 0 && (
            <p className="py-6 text-center text-xs text-[var(--mushaf-ink-muted)]">
              Aucun résultat trouvé pour « {trimmed} ». Essayez une référence comme{' '}
              <strong className="text-[var(--mushaf-ink)]">2:255</strong>, un numéro de page (
              <strong className="text-[var(--mushaf-ink)]">1–604</strong>) ou un nom de sourate.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
