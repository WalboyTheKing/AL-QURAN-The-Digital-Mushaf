import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  Search,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { searchReciterCatalog } from '../../services/audioService';
import {
  BUNDLED_MISHARY_SURAHS,
  type OfflineAudioDownloadProgress,
} from '../../services/offlineAudioStorage';
import type { ReciterInfo } from '../../types/audio';
import type { Surah } from '../../types/quran';
import { TOTAL_SURAHS } from '../../utils/quranPagination';

interface VoiceManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  surahs: Surah[];
  reciters: ReciterInfo[];
  activeReciter: ReciterInfo | null;
  downloadedMap: Record<string, number[]>;
  downloadingState: OfflineAudioDownloadProgress | null;
  downloadingSingleKey: string | null;
  statusMessage: string | null;
  onSelectReciter: (reciterId: string) => void;
  onAddCustomReciter: (reciter: ReciterInfo, autoSelect?: boolean) => void;
  onRemoveCustomReciter: (reciterId: string) => void;
  onDownloadSurah: (reciter: ReciterInfo, surahId: number) => void;
  onDownloadFullVoice: (reciter: ReciterInfo) => void;
  onCancelDownload: () => void;
  onDeleteVoiceOffline: (reciter: ReciterInfo) => void;
}

type VoiceTab = 'offline' | 'search';

function getSyncModeLabel(reciter: ReciterInfo): string {
  if (reciter.playbackMode === 'full_surah') return 'Sourate complète';
  if (reciter.syncPrecision === 'word') return 'Mot par mot';
  return 'Verset par verset';
}

export function VoiceManagerModal({
  isOpen,
  onClose,
  surahs,
  reciters,
  activeReciter,
  downloadedMap,
  downloadingState,
  downloadingSingleKey,
  statusMessage,
  onSelectReciter,
  onAddCustomReciter,
  onRemoveCustomReciter,
  onDownloadSurah,
  onDownloadFullVoice,
  onCancelDownload,
  onDeleteVoiceOffline,
}: VoiceManagerModalProps) {
  const [tab, setTab] = useState<VoiceTab>('offline');
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(
    activeReciter?.id ?? 'qdc:7',
  );
  const [surahQuery, setSurahQuery] = useState('');
  const [catalogQuery, setCatalogQuery] = useState('');
  const [catalogResults, setCatalogResults] = useState<ReciterInfo[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);

  useEffect(() => {
    if (isOpen && activeReciter) {
      setSelectedVoiceId(activeReciter.id);
    }
  }, [isOpen, activeReciter]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || tab !== 'search') return;
    let active = true;
    setCatalogLoading(true);
    const timer = window.setTimeout(() => {
      void searchReciterCatalog(catalogQuery)
        .then((list) => {
          if (active) setCatalogResults(list);
        })
        .finally(() => {
          if (active) setCatalogLoading(false);
        });
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [isOpen, tab, catalogQuery]);

  const installedIds = useMemo(
    () => new Set(reciters.map((r) => r.id)),
    [reciters],
  );

  const managedReciter = useMemo(
    () =>
      reciters.find((r) => r.id === selectedVoiceId) ??
      activeReciter ??
      reciters[0] ??
      null,
    [reciters, selectedVoiceId, activeReciter],
  );

  const downloadedSurahs = useMemo(() => {
    if (!managedReciter) return new Set<number>();
    return new Set(downloadedMap[managedReciter.id] ?? []);
  }, [downloadedMap, managedReciter]);

  const filteredSurahs = useMemo(() => {
    const q = surahQuery.trim().toLowerCase();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        String(s.id) === q ||
        s.name_simple.toLowerCase().includes(q) ||
        s.translated_name.name.toLowerCase().includes(q) ||
        s.name_arabic.includes(q),
    );
  }, [surahs, surahQuery]);

  if (!isOpen) return null;

  const isDownloadingThisReciter =
    downloadingState !== null &&
    managedReciter !== null &&
    downloadingState.reciterId === managedReciter.id;
  const isDownloadingAny = downloadingState !== null || downloadingSingleKey !== null;

  const downloadedCount = downloadedSurahs.size;
  const isVoiceComplete = downloadedCount >= TOTAL_SURAHS;
  const progressPct = isDownloadingThisReciter
    ? Math.min(
        100,
        Math.round(
          (downloadingState.completedSurahs /
            Math.max(1, downloadingState.totalSurahs)) *
            100,
        ),
      )
    : Math.min(100, Math.round((downloadedCount / TOTAL_SURAHS) * 100));

  const canDeleteOffline =
    managedReciter !== null &&
    (managedReciter.id === 'qdc:7'
      ? downloadedCount > BUNDLED_MISHARY_SURAHS.length
      : downloadedCount > 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-manager-title"
        className="relative z-10 flex flex-col w-full max-w-2xl max-h-[88dvh] rounded-xl bg-[var(--mushaf-paper)] border border-[var(--mushaf-border)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-[var(--mushaf-border)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Volume2 className="w-5 h-5 text-[var(--mushaf-emerald)] shrink-0" />
            <div className="min-w-0">
              <h2
                id="voice-manager-title"
                className="font-display text-xl sm:text-2xl font-semibold text-[var(--mushaf-ink)] leading-tight truncate"
              >
                Voix & Audio hors-ligne
              </h2>
              <p className="text-[11px] text-[var(--mushaf-ink-muted)] truncate">
                Téléchargez la voix de votre choix ou ajoutez parmi +170 récitateurs
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le gestionnaire de voix"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 2 Tabs */}
        <div className="px-4 sm:px-5 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[var(--mushaf-paper-edge)]">
            <button
              type="button"
              onClick={() => setTab('offline')}
              className={`py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                tab === 'offline'
                  ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
              }`}
            >
              Mes voix & Hors-ligne ({reciters.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('search')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                tab === 'search'
                  ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Rechercher (+170 voix)</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col p-4 sm:p-5 space-y-3.5 overflow-hidden">
          {tab === 'offline' && managedReciter && (
            <>
              {/* Reciter picker + summary card */}
              <div className="rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/50 p-3.5 space-y-3 shrink-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="voice-manager-reciter-select"
                      className="block text-[11px] font-medium text-[var(--mushaf-ink-muted)] mb-1"
                    >
                      Récitateur sélectionné
                    </label>
                    <select
                      id="voice-manager-reciter-select"
                      value={managedReciter.id}
                      onChange={(e) => {
                        setSelectedVoiceId(e.target.value);
                        onSelectReciter(e.target.value);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs sm:text-sm font-medium text-[var(--mushaf-ink)] cursor-pointer"
                    >
                      {reciters.map((r) => {
                        const cnt = downloadedMap[r.id]?.length ?? 0;
                        return (
                          <option key={r.id} value={r.id}>
                            {r.name}
                            {r.style ? ` (${r.style})` : ''} — {getSyncModeLabel(r)} (
                            {cnt}/114)
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {managedReciter.isCustom && (
                    <button
                      type="button"
                      onClick={() => onRemoveCustomReciter(managedReciter.id)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-[var(--mushaf-border)] hover:text-red-600 text-xs font-medium text-[var(--mushaf-ink-muted)] cursor-pointer self-end"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Retirer de ma liste</span>
                    </button>
                  )}
                </div>

                {/* Download Progress + Action Row */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-medium text-[var(--mushaf-ink)]">
                      {managedReciter.id === 'qdc:7' && downloadedCount === 4
                        ? '4 sourates incluses hors-ligne (Al-Fâtiha + 3 Qul)'
                        : `${downloadedCount} / ${TOTAL_SURAHS} sourates disponibles hors-ligne`}
                    </span>
                    <span className="text-[var(--mushaf-ink-muted)]">
                      {progressPct}%
                    </span>
                  </div>

                  <div className="w-full h-1.5 rounded-full bg-[var(--mushaf-border)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--mushaf-emerald)] transition-all duration-300"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {isDownloadingThisReciter ? (
                      <button
                        type="button"
                        onClick={onCancelDownload}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs font-medium text-[var(--mushaf-ink)] cursor-pointer"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--mushaf-emerald)]" />
                        <span className="tabular-nums">
                          Sourate {downloadingState.currentSurahId}
                          {downloadingState.currentSurahVerseTotal
                            ? ` (${downloadingState.currentSurahVerseDone ?? 0}/${downloadingState.currentSurahVerseTotal} v.)`
                            : ''}{' '}
                          · {downloadingState.completedSurahs}/{TOTAL_SURAHS}
                        </span>
                        <Square className="w-3 h-3 fill-current ml-1" />
                        <span>Arrêter</span>
                      </button>
                    ) : isVoiceComplete ? (
                      <div className="flex-1 inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)] text-xs font-medium">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Voix complète prête hors-ligne (114/114)</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isDownloadingAny}
                        onClick={() => onDownloadFullVoice(managedReciter)}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] disabled:opacity-50 text-[#faf6ec] text-xs font-medium cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {downloadedCount > 0
                            ? `Télécharger le reste (${downloadedCount}/114)`
                            : 'Télécharger toute la voix (114 sourates)'}
                        </span>
                      </button>
                    )}

                    {canDeleteOffline && !isDownloadingThisReciter && (
                      <button
                        type="button"
                        onClick={() => void onDeleteVoiceOffline(managedReciter)}
                        title="Libérer l'espace de stockage de cette voix"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper)] text-xs font-medium text-[var(--mushaf-ink-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer</span>
                      </button>
                    )}
                  </div>

                  {statusMessage && (
                    <p className="text-[11px] text-[var(--mushaf-ink-muted)]">
                      {statusMessage}
                    </p>
                  )}
                </div>
              </div>

              {/* Filter individual surah for audio download */}
              <div className="relative shrink-0">
                <Search className="w-4 h-4 text-[var(--mushaf-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={surahQuery}
                  onChange={(e) => setSurahQuery(e.target.value)}
                  placeholder="Filtrer une sourate à télécharger individuellement…"
                  aria-label="Filtrer les sourates"
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs sm:text-sm text-[var(--mushaf-ink)]"
                />
              </div>

              {/* Scrollable Surah Audio List */}
              <div className="flex-1 min-h-0 overflow-y-auto mushaf-scroll divide-y divide-[var(--mushaf-border)] rounded-xl border border-[var(--mushaf-border)]">
                {filteredSurahs.map((s) => {
                  const isCached = downloadedSurahs.has(s.id);
                  const isBundled =
                    managedReciter.id === 'qdc:7' &&
                    BUNDLED_MISHARY_SURAHS.includes(s.id);
                  const isSingleBusy =
                    downloadingSingleKey === `${managedReciter.id}:${s.id}` ||
                    (isDownloadingThisReciter &&
                      downloadingState?.currentSurahId === s.id);

                  return (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0 flex items-center gap-2.5">
                        <span className="w-7 text-center font-semibold text-[var(--mushaf-gold)] tabular-nums shrink-0">
                          {s.id}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-[var(--mushaf-ink)] truncate">
                            {s.name_simple}{' '}
                            <span className="text-[var(--mushaf-ink-muted)] font-normal">
                              · {s.translated_name.name}
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                            {s.verses_count} versets
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isBundled ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)] text-[11px] font-medium">
                            <Check className="w-3 h-3" />
                            <span>Inclus</span>
                          </span>
                        ) : isCached ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)] text-[11px] font-medium">
                            <Check className="w-3 h-3" />
                            <span>Hors-ligne</span>
                          </span>
                        ) : isSingleBusy ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] text-[var(--mushaf-ink-muted)]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--mushaf-emerald)]" />
                            <span>En cours…</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isDownloadingAny}
                            onClick={() => void onDownloadSurah(managedReciter, s.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)] disabled:opacity-40 text-[11px] font-medium text-[var(--mushaf-ink)] cursor-pointer"
                          >
                            <Download className="w-3 h-3 text-[var(--mushaf-emerald)]" />
                            <span>Télécharger</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {tab === 'search' && (
            <>
              <div className="relative shrink-0">
                <Search className="w-4 h-4 text-[var(--mushaf-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="Ex : Yasser Al-Dosari, Nasser Al-Qatami, Khalid Al-Jalil, Al-Ajmi, ياسر الدوسري…"
                  aria-label="Rechercher un récitateur dans le catalogue"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs sm:text-sm text-[var(--mushaf-ink)]"
                />
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto mushaf-scroll divide-y divide-[var(--mushaf-border)] rounded-xl border border-[var(--mushaf-border)]">
                {catalogLoading && catalogResults.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[var(--mushaf-ink-muted)]">
                    Chargement du catalogue (+170 récitateurs)…
                  </div>
                ) : catalogResults.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[var(--mushaf-ink-muted)]">
                    Aucun récitateur trouvé pour « {catalogQuery} ». Essayez un nom en anglais ou en arabe (ex : Dosari, Qatami, Jalil, Kazabri, Abbad).
                  </div>
                ) : (
                  catalogResults.map((rec) => {
                    const isInstalled = installedIds.has(rec.id);
                    const isActive = activeReciter?.id === rec.id;
                    const offlineCount = downloadedMap[rec.id]?.length ?? 0;

                    return (
                      <div
                        key={rec.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-3.5 py-3 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-[var(--mushaf-ink)]">
                              {rec.name}
                            </span>
                            {rec.arabicName && (
                              <span
                                dir="rtl"
                                className="font-quran text-sm text-[var(--mushaf-ink-muted)]"
                              >
                                {rec.arabicName}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--mushaf-ink-muted)] flex items-center gap-2 flex-wrap">
                            <span>{getSyncModeLabel(rec)}</span>
                            {offlineCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[var(--mushaf-emerald)] font-medium tabular-nums">
                                  {offlineCount}/114 hors-ligne
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {isInstalled ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onSelectReciter(rec.id);
                                  setSelectedVoiceId(rec.id);
                                  setTab('offline');
                                }}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer ${
                                  isActive
                                    ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                                    : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)]'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                <span>{isActive ? 'Actif · Gérer' : 'Télécharger'}</span>
                              </button>

                              {reciters.find((r) => r.id === rec.id)?.isCustom && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveCustomReciter(rec.id)}
                                  aria-label={`Retirer ${rec.name}`}
                                  className="p-1.5 rounded-md border border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:text-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  onAddCustomReciter(rec, true);
                                  setSelectedVoiceId(rec.id);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)] text-[11px] font-medium text-[var(--mushaf-ink)] cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
                                <span>Ajouter</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onAddCustomReciter(rec, true);
                                  setSelectedVoiceId(rec.id);
                                  setTab('offline');
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-[11px] font-medium cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Installer & Hors-ligne</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
