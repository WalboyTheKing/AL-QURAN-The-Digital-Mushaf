import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  RotateCcw,
  Search,
  Volume2,
} from 'lucide-react';
import type { LastReadPosition, Surah } from '../../types/quran';

interface MushafHomeProps {
  surahs: Surah[];
  surahsLoading: boolean;
  surahsById: Record<number, Surah>;
  lastRead: LastReadPosition | null;
  activeReciterName?: string;
  activeReciterOfflineCount: number;
  onSelectSurah: (surahId: number) => void;
  onOpenMushaf: (page: number) => void;
  onOpenVoiceManager: () => void;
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
  activeReciterName,
  activeReciterOfflineCount,
  onSelectSurah,
  onOpenMushaf,
  onOpenVoiceManager,
}: MushafHomeProps) {
  const [query, setQuery] = useState('');

  const filteredSurahs = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        String(s.id) === q ||
        normalizeSearch(s.name_simple).includes(q) ||
        normalizeSearch(s.name_complex).includes(q) ||
        normalizeSearch(s.translated_name.name).includes(q) ||
        normalizeSearch(s.name_arabic).includes(q),
    );
  }, [surahs, query]);

  const lastSurah = lastRead ? surahsById[lastRead.surahId] : undefined;

  return (
    <div className="w-full h-full max-w-5xl mx-auto flex flex-col min-h-0 gap-3">
      {/* Compact Hero Header with Resume + Voice Manager */}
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
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--mushaf-emerald)] shrink-0" />
                <span>604 pages & 114 sourates prêtes hors-ligne</span>
                {activeReciterName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums truncate">
                      {activeReciterName} ({activeReciterOfflineCount}/114 audio)
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Right: Open/Resume + Voices & Offline Audio */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {lastRead && lastRead.pageNumber > 1 ? (
              <button
                type="button"
                onClick={() => onOpenMushaf(lastRead.pageNumber)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium shadow-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  Reprendre · p.{lastRead.pageNumber}
                  {lastSurah ? ` (${lastSurah.name_simple})` : ''}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onOpenMushaf(1)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium shadow-sm transition-colors cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Ouvrir le Mushaf</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenVoiceManager}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/60 hover:bg-[var(--mushaf-paper-edge)] text-xs font-medium text-[var(--mushaf-ink)] transition-colors cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
              <span>Voix & Audio hors-ligne</span>
            </button>
          </div>
        </div>
      </section>

      {/* Search Bar */}
      <div className="shrink-0 relative">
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
              Aucune sourate trouvée pour « {query} ».
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pb-2">
            {filteredSurahs.map((surah) => {
              const revPlace =
                surah.revelation_place === 'makkah' ? 'Mecquoise' : 'Médinoise';
              const isLastReadSurah = lastRead?.surahId === surah.id;

              return (
                <button
                  key={surah.id}
                  type="button"
                  onClick={() => onSelectSurah(surah.id)}
                  className={`group flex items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)] ${
                    isLastReadSurah
                      ? 'border-[var(--mushaf-emerald)]/45 bg-[var(--mushaf-emerald-bg)]/60'
                      : 'border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)]/65'
                  }`}
                >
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

                  <span
                    dir="rtl"
                    className="font-quran text-lg sm:text-xl text-[var(--mushaf-ink)] leading-none shrink-0"
                  >
                    {surah.name_arabic}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
