import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  Search,
  Square,
  WifiOff,
} from 'lucide-react';
import type { LastReadPosition, Surah } from '../../types/quran';
import { TOTAL_MUSHAF_PAGES } from '../../utils/quranPagination';
import type { SurahDownloadState } from '../../hooks/useOfflineMushaf';

interface MushafHomeProps {
  surahs: Surah[];
  surahsLoading: boolean;
  surahsById: Record<number, Surah>;
  lastRead: LastReadPosition | null;
  cachedPagesCount: number;
  isAllOffline: boolean;
  isDownloadingAll: boolean;
  downloadingSurahs: Record<number, SurahDownloadState>;
  offlineStatusMessage: string | null;
  isSurahOffline: (surah: Surah) => boolean;
  onSelectSurah: (surahId: number) => void;
  onOpenMushaf: (page: number) => void;
  onDownloadAll: () => void;
  onCancelDownloadAll: () => void;
  onDownloadSurah: (surah: Surah) => void;
}

const COVER_THUMB_URL =
  '/src/assets/images/mushaf_emerald_cover_1794837932534.jpg';

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .trim();
}

export function MushafHome({
  surahs,
  surahsLoading,
  surahsById,
  lastRead,
  cachedPagesCount,
  isAllOffline,
  isDownloadingAll,
  downloadingSurahs,
  offlineStatusMessage,
  isSurahOffline,
  onSelectSurah,
  onOpenMushaf,
  onDownloadAll,
  onCancelDownloadAll,
  onDownloadSurah,
}: MushafHomeProps) {
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'offline'>('all');

  const offlineSurahsCount = useMemo(() => {
    let count = 0;
    for (const s of surahs) {
      if (isSurahOffline(s)) count += 1;
    }
    return count;
  }, [surahs, isSurahOffline]);

  const filteredSurahs = useMemo(() => {
    const q = normalizeSearch(query);
    return surahs.filter((s) => {
      if (filterMode === 'offline' && !isSurahOffline(s)) return false;
      if (!q) return true;
      return (
        String(s.id) === q ||
        normalizeSearch(s.name_simple).includes(q) ||
        normalizeSearch(s.name_complex).includes(q) ||
        normalizeSearch(s.translated_name.name).includes(q) ||
        normalizeSearch(s.name_arabic).includes(q)
      );
    });
  }, [surahs, query, filterMode, isSurahOffline]);

  const lastSurah = lastRead ? surahsById[lastRead.surahId] : undefined;
  const progressPercent = Math.min(
    100,
    Math.round((cachedPagesCount / TOTAL_MUSHAF_PAGES) * 100),
  );

  return (
    <div className="w-full h-full max-w-5xl mx-auto flex flex-col min-h-0 gap-3">
      {/* Compact Hero Header with Resume + Bulk Offline Download */}
      <section className="shrink-0 rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] shadow-sm p-3.5 sm:p-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          {/* Left: Cover emblem + Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => onOpenMushaf(lastRead?.pageNumber ?? 1)}
              aria-label="Ouvrir le Mushaf"
              className="relative w-12 h-16 sm:w-14 sm:h-[74px] rounded-l-lg rounded-r-sm overflow-hidden shrink-0 border border-[#c5a059]/60 bg-gradient-to-br from-[#0e3a29] to-[#061d14] shadow-md cursor-pointer group"
            >
              <img
                src={COVER_THUMB_URL}
                alt="Couverture du Mushaf"
                className="w-full h-full object-cover scale-110 transition-transform duration-300 group-hover:scale-115"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
              <span
                dir="rtl"
                className="absolute inset-0 flex items-center justify-center font-quran text-[11px] text-[#f7e4a8] drop-shadow"
              >
                القرآن
              </span>
            </button>

            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[var(--mushaf-ink)] truncate">
                AL-QURAN — Les 114 Sourates
              </h1>
              <p className="text-xs text-[var(--mushaf-ink-muted)] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span>604 pages du Mushaf de Médine ·</span>
                <span className="inline-flex items-center gap-1 tabular-nums font-medium text-[var(--mushaf-ink)]">
                  {isAllOffline && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--mushaf-emerald)] shrink-0" />
                  )}
                  {offlineSurahsCount}/114 sourates prêtes hors-ligne
                </span>
              </p>
            </div>
          </div>

          {/* Right: Primary Open/Resume + Download All Offline */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {lastRead && lastRead.pageNumber > 1 ? (
              <button
                type="button"
                onClick={() => onOpenMushaf(lastRead.pageNumber)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/60 hover:bg-[var(--mushaf-paper-edge)] text-xs font-medium text-[var(--mushaf-ink)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
                <span>
                  Reprendre · p.{lastRead.pageNumber}
                  {lastSurah ? ` (${lastSurah.name_simple})` : ''}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenMushaf(1)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/60 hover:bg-[var(--mushaf-paper-edge)] text-xs font-medium text-[var(--mushaf-ink)] transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
                <span>Ouvrir le Mushaf</span>
              </button>
            )}

            {isAllOffline ? null : isDownloadingAll ? (
              <button
                type="button"
                onClick={onCancelDownloadAll}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)] text-xs font-medium text-[var(--mushaf-ink)] transition-colors cursor-pointer"
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--mushaf-emerald)]" />
                <span className="tabular-nums">
                  {cachedPagesCount}/{TOTAL_MUSHAF_PAGES} ({progressPercent}%)
                </span>
                <Square className="w-3 h-3 fill-current ml-1 text-[var(--mushaf-ink-muted)]" />
                <span>Arrêter</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onDownloadAll}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {cachedPagesCount > 0
                    ? `Télécharger tout hors-ligne (${progressPercent}%)`
                    : 'Télécharger les sourates hors-ligne'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Optional Live Bulk Progress Bar or Feedback Message */}
        {(isDownloadingAll || offlineStatusMessage) && (
          <div className="mt-3 pt-2.5 border-t border-[var(--mushaf-border)] space-y-1.5">
            {isDownloadingAll && (
              <div className="w-full h-1.5 rounded-full bg-[var(--mushaf-paper-edge)] overflow-hidden">
                <div
                  className="h-full bg-[var(--mushaf-emerald)] transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            )}
            {offlineStatusMessage && (
              <p className="text-[11px] text-[var(--mushaf-ink-muted)]">
                {offlineStatusMessage}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Search + Filter Bar */}
      <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--mushaf-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une sourate (nom arabe, français ou n° 1–114)…"
            aria-label="Rechercher une sourate"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-sm text-[var(--mushaf-ink)] placeholder:text-[var(--mushaf-ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] shrink-0">
          <button
            type="button"
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              filterMode === 'all'
                ? 'bg-[#0d4a34] text-[#faf6ec]'
                : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
            }`}
          >
            Toutes ({surahs.length || 114})
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('offline')}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
              filterMode === 'offline'
                ? 'bg-[#0d4a34] text-[#faf6ec]'
                : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
            }`}
          >
            <WifiOff className="w-3 h-3" />
            <span>Hors-ligne ({offlineSurahsCount})</span>
          </button>
        </div>
      </div>

      {/* Scrollable 114 Surahs Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto mushaf-scroll pr-0.5">
        {surahsLoading && surahs.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[72px] rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/70 animate-pulse"
              />
            ))}
          </div>
        ) : filteredSurahs.length === 0 ? (
          <div className="rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] p-8 text-center">
            <p className="text-sm text-[var(--mushaf-ink-muted)]">
              {filterMode === 'offline' && offlineSurahsCount === 0
                ? 'Aucune sourate n’est encore téléchargée hors-ligne. Cliquez sur « Télécharger les sourates hors-ligne » ci-dessus ou téléchargez une sourate individuellement.'
                : `Aucune sourate trouvée pour « ${query} ».`}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pb-2">
            {filteredSurahs.map((surah) => {
              const revPlace =
                surah.revelation_place === 'makkah' ? 'Mecquoise' : 'Médinoise';
              const offlineReady = isSurahOffline(surah);
              const downloading = downloadingSurahs[surah.id];
              const isLastReadSurah = lastRead?.surahId === surah.id;

              return (
                <div
                  key={surah.id}
                  onClick={() => onSelectSurah(surah.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectSurah(surah.id);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  className={`group flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)] ${
                    isLastReadSurah
                      ? 'border-[var(--mushaf-emerald)]/45 bg-[var(--mushaf-emerald-bg)]/60'
                      : 'border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)]/65'
                  }`}
                >
                  {/* Left: Number + Surah Names & Meta */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="w-8 h-8 rounded-lg border border-[var(--mushaf-gold)]/40 bg-[var(--mushaf-gold-soft)]/20 flex items-center justify-center text-xs font-semibold text-[var(--mushaf-gold)] tabular-nums shrink-0">
                      {surah.id}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--mushaf-ink)] truncate">
                        <span className="truncate">{surah.name_simple}</span>
                        <span
                          aria-hidden="true"
                          className="text-[var(--mushaf-ink-muted)] font-normal"
                        >
                          ·
                        </span>
                        <span className="text-xs font-normal text-[var(--mushaf-ink-muted)] truncate">
                          {surah.translated_name.name}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums mt-0.5 truncate">
                        {revPlace} · {surah.verses_count} versets · p.{surah.pages[0]}
                      </p>
                    </div>
                  </div>

                  {/* Right: Arabic Name + Offline Download Action */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      dir="rtl"
                      className="font-quran text-lg sm:text-xl text-[var(--mushaf-ink)] leading-none"
                    >
                      {surah.name_arabic}
                    </span>

                    {offlineReady ? (
                      <span
                        title="Disponible hors-ligne"
                        aria-label={`${surah.name_simple} disponible hors-ligne`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </span>
                    ) : downloading ? (
                      <span
                        title={`Téléchargement ${downloading.done}/${downloading.total}`}
                        className="inline-flex items-center gap-1 px-2 h-8 rounded-lg bg-[var(--mushaf-paper-edge)] text-[11px] font-medium text-[var(--mushaf-ink)] tabular-nums"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--mushaf-emerald)]" />
                        <span>
                          {downloading.done}/{downloading.total}
                        </span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDownloadSurah(surah);
                        }}
                        title={`Télécharger ${surah.name_simple} hors-ligne`}
                        aria-label={`Télécharger ${surah.name_simple} hors-ligne`}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-emerald-bg)] hover:border-[var(--mushaf-emerald)]/40 text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-emerald)] transition-colors cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
