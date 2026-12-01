import { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Download,
  Loader2,
  RotateCcw,
  Search,
  WifiOff,
  X,
} from 'lucide-react';
import type { OfflineAudioDownloadProgress } from '../../services/offlineAudioStorage';
import type { ReciterInfo } from '../../types/audio';
import type { LastReadPosition, Surah } from '../../types/quran';

interface MushafHomeProps {
  surahs: Surah[];
  surahsLoading: boolean;
  surahsById: Record<number, Surah>;
  lastRead: LastReadPosition | null;
  activeReciter?: ReciterInfo | null;
  downloadedSurahIds: number[];
  downloadingSingleKey: string | null;
  downloadingState: OfflineAudioDownloadProgress | null;
  offlineStatusMessage: string | null;
  offlineStatusIsError: boolean;
  onSelectSurah: (surahId: number) => void;
  onOpenMushaf: (page: number, verseKey?: string) => void;
  onDownloadSurah: (surahId: number) => void;
  onCancelDownload: () => void;
  onClearOfflineStatus: () => void;
}

type RevelationFilter = 'all' | 'makkah' | 'madinah';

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
  activeReciter,
  downloadedSurahIds,
  downloadingSingleKey,
  downloadingState,
  offlineStatusMessage,
  offlineStatusIsError,
  onSelectSurah,
  onOpenMushaf,
  onDownloadSurah,
  onCancelDownload,
  onClearOfflineStatus,
}: MushafHomeProps) {
  const [query, setQuery] = useState('');
  const [revFilter, setRevFilter] = useState<RevelationFilter>('all');

  const downloadedSet = useMemo(
    () => new Set(downloadedSurahIds),
    [downloadedSurahIds],
  );
  const activeReciterId = activeReciter?.id ?? 'qdc:7';
  const activeReciterName = activeReciter?.name ?? 'Mishary Rashid Al-Afasy';

  const filteredSurahs = useMemo(() => {
    const q = normalizeSearch(query);
    return surahs.filter((s) => {
      if (revFilter !== 'all' && s.revelation_place !== revFilter) {
        return false;
      }
      if (!q) return true;
      return (
        String(s.id) === q ||
        normalizeSearch(s.name_simple).includes(q) ||
        normalizeSearch(s.name_complex).includes(q) ||
        normalizeSearch(s.translated_name.name).includes(q) ||
        normalizeSearch(s.name_arabic).includes(q)
      );
    });
  }, [surahs, query, revFilter]);

  const lastSurah = lastRead ? surahsById[lastRead.surahId] : undefined;
  const hasResume = Boolean(
    lastRead && (lastRead.pageNumber > 1 || Boolean(lastRead.verseKey)),
  );

  return (
    <div className="w-full h-full max-w-7xl mx-auto flex flex-col min-h-0 gap-3 px-1 sm:px-2">
      {/* Editorial Index Header + Primary Action */}
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 pt-1 pb-2 border-b border-[var(--mushaf-border)]">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--mushaf-ink)] text-balance">
            Les 114 Sourates
          </h1>
          <span className="hidden sm:inline text-xs text-[var(--mushaf-ink-muted)] tabular-nums whitespace-nowrap">
            604 pages · Voix : {activeReciterName} ({downloadedSurahIds.length}/114)
          </span>
        </div>

        <button
          type="button"
          onClick={() =>
            onOpenMushaf(
              hasResume ? lastRead!.pageNumber : 1,
              hasResume ? lastRead!.verseKey : undefined,
            )
          }
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs sm:text-sm font-medium shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)]"
        >
          {hasResume ? (
            <>
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">
                Reprendre · {lastSurah ? `${lastSurah.name_simple} ` : ''}
                {lastRead!.verseKey ? `v. ${lastRead!.verseKey} · ` : ''}
                p. {lastRead!.pageNumber}
              </span>
            </>
          ) : (
            <>
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Ouvrir le Mushaf</span>
            </>
          )}
        </button>
      </div>

      {/* Search + Revelation Filter Row */}
      <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--mushaf-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher une sourate (nom arabe, français ou n° 1–114)…"
            aria-label="Rechercher une sourate"
            className="w-full pl-9 pr-8 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-sm text-[var(--mushaf-ink)] placeholder:text-[var(--mushaf-ink-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filtrer par lieu de révélation"
          className="inline-flex items-center p-1 rounded-lg bg-[var(--mushaf-paper-edge)]/80 border border-[var(--mushaf-border)] shrink-0 self-start sm:self-auto"
        >
          {(
            [
              ['all', 'Toutes'],
              ['makkah', 'Mecquoises'],
              ['madinah', 'Médinoises'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRevFilter(key)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                revFilter === key
                  ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Offline / Download Notification Banner */}
      {offlineStatusMessage && (
        <div
          role={offlineStatusIsError ? 'alert' : 'status'}
          className={`shrink-0 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
            offlineStatusIsError
              ? 'border-amber-600/40 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              : 'border-[var(--mushaf-emerald)]/35 bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {offlineStatusIsError ? (
              <WifiOff className="w-4 h-4 shrink-0" />
            ) : (
              <Check className="w-4 h-4 shrink-0" />
            )}
            <span className="truncate">{offlineStatusMessage}</span>
          </div>
          <button
            type="button"
            onClick={onClearOfflineStatus}
            aria-label="Fermer la notification"
            className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Responsive 3-Column Surah Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto mushaf-scroll pr-0.5">
        {surahsLoading && surahs.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div
                key={idx}
                className="h-[68px] rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)]/70 animate-pulse"
              />
            ))}
          </div>
        ) : filteredSurahs.length === 0 ? (
          <div className="rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] p-8 text-center">
            <p className="text-sm text-[var(--mushaf-ink-muted)]">
              Aucune sourate trouvée{query ? ` pour « ${query} »` : ''}.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pb-2">
            {filteredSurahs.map((surah) => {
              const revPlace =
                surah.revelation_place === 'makkah' ? 'Mecquoise' : 'Médinoise';
              const isLastReadSurah = lastRead?.surahId === surah.id;
              const isDownloaded = downloadedSet.has(surah.id);
              const isDownloadingThis =
                downloadingSingleKey === `${activeReciterId}:${surah.id}` ||
                (downloadingState?.reciterId === activeReciterId &&
                  downloadingState?.currentSurahId === surah.id);

              return (
                <div
                  key={surah.id}
                  className={`group flex items-center justify-between gap-2 rounded-xl border px-3 py-2 min-h-[66px] transition-colors ${
                    isLastReadSurah
                      ? 'border-[var(--mushaf-emerald)]/50 bg-[var(--mushaf-emerald-bg)]/50'
                      : 'border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)]/65'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSurah(surah.id)}
                    className="flex items-center justify-between gap-2.5 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)] rounded-lg py-0.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <span className="w-8 h-8 rounded-lg border border-[var(--mushaf-gold)]/35 bg-[var(--mushaf-gold-soft)]/15 flex items-center justify-center text-xs font-semibold text-[var(--mushaf-gold)] tabular-nums shrink-0">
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
                          {revPlace} · {surah.verses_count} v. · p. {surah.pages[0]}
                          {isLastReadSurah
                            ? lastRead?.verseKey
                              ? ` · En cours (v. ${lastRead.verseKey})`
                              : ' · En cours'
                            : ''}
                        </p>
                      </div>
                    </div>

                    <span
                      dir="rtl"
                      className="font-quran text-lg sm:text-xl text-[var(--mushaf-ink)] leading-none shrink-0"
                    >
                      {surah.name_arabic}
                    </span>
                  </button>

                  {isDownloadingThis ? (
                    <button
                      type="button"
                      onClick={onCancelDownload}
                      title="Annuler le téléchargement"
                      aria-label={`Annuler le téléchargement de ${surah.name_simple}`}
                      className="w-8 h-8 rounded-lg border border-[var(--mushaf-gold)]/50 bg-[var(--mushaf-gold-soft)]/15 text-[var(--mushaf-gold)] flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--mushaf-gold-soft)]/25 transition-colors"
                    >
                      <Loader2 className="w-4 h-4 animate-spin" />
                    </button>
                  ) : isDownloaded ? (
                    <span
                      title={`Audio prêt hors-ligne (${activeReciterName})`}
                      aria-label={`Audio de ${surah.name_simple} prêt hors-ligne`}
                      className="w-8 h-8 rounded-lg bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)] flex items-center justify-center shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onDownloadSurah(surah.id)}
                      title={`Télécharger l’audio (${activeReciterName})`}
                      aria-label={`Télécharger l’audio de ${surah.name_simple}`}
                      className="w-8 h-8 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/60 hover:bg-[var(--mushaf-emerald-bg)] hover:border-[var(--mushaf-emerald)]/50 text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-emerald)] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

