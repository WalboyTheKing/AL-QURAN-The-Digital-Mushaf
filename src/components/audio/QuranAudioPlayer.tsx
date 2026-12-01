import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpenCheck,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Loader2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import type { OfflineAudioDownloadProgress } from '../../services/offlineAudioStorage';
import type { VerseHifzEntry, VerseMemorizationStatus } from '../../types/hifz';
import type {
  AfterVerseRepeatAction,
  HifzConfig,
  HifzSessionState,
  PauseDelaySeconds,
  RangeRepeatStrategy,
  ReciterInfo,
  RepeatCountOption,
  RepeatMode,
  SyncState,
} from '../../types/audio';
import type { Surah } from '../../types/quran';
import { parseVerseKey } from '../../utils/quranPagination';
import { AudioProgress } from './AudioProgress';
import { ReciterSelector } from './ReciterSelector';
import { RepeatPopover } from './RepeatPopover';

interface QuranAudioPlayerProps {
  surahs: Surah[];
  reciters: ReciterInfo[];
  recitersLoading: boolean;
  activeReciter: ReciterInfo | null;
  activeSurahId: number;
  currentPageSurahId: number;
  currentPageFirstVerseNumber: number;
  isPlaying: boolean;
  isBuffering: boolean;
  audioError: string | null;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  repeatMode: RepeatMode;
  continuousPlay: boolean;
  hifzConfig: HifzConfig;
  hifzSession: HifzSessionState;
  sync: SyncState;
  pendingPlayVerseKey?: string | null;
  downloadedSurahIds: number[];
  downloadingSingleKey: string | null;
  downloadingState: OfflineAudioDownloadProgress | null;
  offlineStatusMessage: string | null;
  offlineStatusIsError: boolean;
  onDownloadSurah: (surahId: number) => void;
  onCancelDownload: () => void;
  onClearOfflineStatus: () => void;
  onClearAudioError?: () => void;
  onNavigateToSurah?: (surahId: number) => void;
  onPlaySurah: (surahId: number, verseNumber?: number) => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onRestartCurrentVerse: () => void;
  onPrevVerse: () => void;
  onNextVerse: () => void;
  onSelectReciter: (reciterId: string) => void;
  onSeek: (seconds: number) => void;
  onChangeVolume: (v: number) => void;
  onToggleMute: () => void;
  onChangePlaybackRate: (rate: number) => void;
  onApplyRepeatMode: (
    nextMode: RepeatMode,
    options?: {
      repeatCount?: RepeatCountOption;
      pauseSeconds?: PauseDelaySeconds;
      strategy?: RangeRepeatStrategy;
      surahId?: number;
      startVerse?: number;
      endVerse?: number;
      afterSingleVerseAction?: AfterVerseRepeatAction;
    },
  ) => void;
  onUpdateHifzConfig: (patch: Partial<HifzConfig>) => void;
  onSetVerseRepeatGoal: (count: number | 'infinite') => void;
  onRepeatSpecificVerse: (
    surahId: number,
    verseNumber: number,
    count: number | 'infinite',
  ) => void;
  onStartHifz: () => void;
  onOpenHifzPanel: () => void;
  onOpenVoiceManager?: () => void;
  onToggleContinuousPlay: () => void;
  hifzVersesMap?: Record<string, VerseHifzEntry>;
  onSetVerseHifzStatus?: (
    surahId: number,
    verseNumber: number,
    status: VerseMemorizationStatus | 'none',
  ) => void;
}

export function QuranAudioPlayer({
  surahs,
  reciters,
  recitersLoading,
  activeReciter,
  activeSurahId,
  currentPageSurahId,
  currentPageFirstVerseNumber,
  isPlaying,
  isBuffering,
  audioError,
  currentTime,
  duration,
  volume,
  isMuted,
  playbackRate,
  repeatMode,
  continuousPlay,
  hifzConfig,
  hifzSession,
  sync,
  pendingPlayVerseKey,
  downloadedSurahIds,
  downloadingSingleKey,
  downloadingState,
  offlineStatusMessage,
  offlineStatusIsError,
  onDownloadSurah,
  onCancelDownload,
  onClearOfflineStatus,
  onClearAudioError,
  onNavigateToSurah,
  onPlaySurah,
  onTogglePlayPause,
  onStop,
  onRestartCurrentVerse,
  onPrevVerse,
  onNextVerse,
  onSelectReciter,
  onSeek,
  onChangeVolume,
  onToggleMute,
  onChangePlaybackRate,
  onApplyRepeatMode,
  onUpdateHifzConfig,
  onSetVerseRepeatGoal,
  onRepeatSpecificVerse,
  onStartHifz,
  onOpenHifzPanel,
  onOpenVoiceManager,
  onToggleContinuousPlay,
  hifzVersesMap,
  onSetVerseHifzStatus,
}: QuranAudioPlayerProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [repeatPopoverOpen, setRepeatPopoverOpen] = useState(false);
  const playerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!repeatPopoverOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (playerRef.current && !playerRef.current.contains(e.target as Node)) {
        setRepeatPopoverOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setRepeatPopoverOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [repeatPopoverOpen]);

  useEffect(() => {
    const onAppBack = (e: Event) => {
      if (repeatPopoverOpen) {
        e.preventDefault();
        setRepeatPopoverOpen(false);
        return;
      }
      if (mobileExpanded) {
        e.preventDefault();
        setMobileExpanded(false);
      }
    };
    window.addEventListener('alquran:back', onAppBack);
    return () => window.removeEventListener('alquran:back', onAppBack);
  }, [repeatPopoverOpen, mobileExpanded]);

  const displayedSurahId = isPlaying
    ? activeSurahId
    : pendingPlayVerseKey
      ? parseVerseKey(pendingPlayVerseKey).surahId
      : currentPageSurahId;
  const activeSurah = surahs.find((s) => s.id === displayedSurahId);
  const currentVerseNumber = sync.activeVerseKey
    ? parseVerseKey(sync.activeVerseKey).verseNumber
    : currentPageFirstVerseNumber;

  const activeReciterId = activeReciter?.id ?? 'qdc:7';
  const isCurrentSurahDownloaded = downloadedSurahIds.includes(displayedSurahId);
  const isDownloadingCurrent =
    downloadingSingleKey === `${activeReciterId}:${displayedSurahId}` ||
    (downloadingState?.reciterId === activeReciterId &&
      downloadingState?.currentSurahId === displayedSurahId);

  const syncPrecisionLabel =
    activeReciter?.playbackMode === 'full_surah'
      ? 'Sourate complète'
      : activeReciter?.syncPrecision === 'word'
        ? 'Mot par mot'
        : 'Verset par verset';

  const bannerMessage = offlineStatusMessage ?? audioError;
  const bannerIsError = offlineStatusMessage ? offlineStatusIsError : Boolean(audioError);

  const showRepeatStrip =
    repeatMode !== 'none' ||
    hifzSession.status === 'playing' ||
    hifzSession.status === 'pausing_between' ||
    hifzSession.status === 'paused' ||
    hifzSession.status === 'completed';

  const sessionSurah = surahs.find((s) => s.id === hifzSession.surahId);
  const totalRangeVerses = Math.max(
    1,
    hifzSession.endVerse - hifzSession.startVerse + 1,
  );
  const currentRangeIdx = Math.max(
    1,
    Math.min(
      totalRangeVerses,
      hifzSession.currentVerseNumber - hifzSession.startVerse + 1,
    ),
  );

  return (
    <footer ref={playerRef} className="audio-player relative">
      {/* Repeat Configuration Popover anchored cleanly above audio bar */}
      <RepeatPopover
        isOpen={repeatPopoverOpen}
        onClose={() => setRepeatPopoverOpen(false)}
        surahs={surahs}
        repeatMode={repeatMode}
        hifzConfig={hifzConfig}
        currentVerseNumber={currentVerseNumber}
        currentSurahId={displayedSurahId}
        onApplyRepeat={onApplyRepeatMode}
        onUpdateConfig={onUpdateHifzConfig}
        onSetVerseRepeatGoal={onSetVerseRepeatGoal}
        onRepeatSpecificVerse={onRepeatSpecificVerse}
        onStartHifz={onStartHifz}
        onOpenHifzPanel={onOpenHifzPanel}
      />

      {/* Live Repetition & Hifz Counter Strip (never covers Mushaf pages) */}
      {showRepeatStrip && (
        <div className="border-b border-[var(--mushaf-border)] bg-[var(--mushaf-emerald-bg)]/55 px-3 sm:px-6 py-1">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs">
            <div className="flex flex-wrap items-center gap-2 text-[var(--mushaf-ink)] tabular-nums">
              <span className="font-semibold text-[var(--mushaf-emerald)]">
                {repeatMode === 'verse'
                  ? 'Répétition verset'
                  : hifzSession.mode === 'hifz'
                    ? 'Mode Hifz'
                    : hifzConfig.strategy === 'sequence'
                      ? `Boucle ${hifzSession.surahId}:${hifzSession.startVerse}–${hifzSession.endVerse}`
                      : `Plage ${hifzSession.surahId}:${hifzSession.startVerse}–${hifzSession.endVerse}`}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {sessionSurah?.name_simple ?? `Sourate ${hifzSession.surahId}`} — Verset{' '}
                <strong>
                  {hifzSession.surahId}:{hifzSession.currentVerseNumber}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Répétition{' '}
                <strong>
                  {hifzSession.currentRepetition} /{' '}
                  {hifzConfig.repeatCount === 0 ? '∞' : hifzConfig.repeatCount}
                </strong>
              </span>
              {repeatMode === 'range' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Progression :{' '}
                    <strong>
                      {currentRangeIdx} / {totalRangeVerses}
                    </strong>{' '}
                    verset{totalRangeVerses > 1 ? 's' : ''}
                  </span>
                </>
              )}
              {hifzSession.status === 'pausing_between' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--mushaf-gold)]">
                    Pause {hifzSession.pauseRemainingSec}s…
                  </span>
                </>
              )}
              {hifzSession.status === 'completed' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[var(--mushaf-emerald)]">
                    Terminé
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {onSetVerseHifzStatus && (() => {
                const key = `${hifzSession.surahId}:${hifzSession.currentVerseNumber}`;
                const status = hifzVersesMap?.[key]?.status;
                const isMastered = status === 'mastered';
                const isToReview = status === 'to_review';
                return (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseHifzStatus(
                          hifzSession.surahId,
                          hifzSession.currentVerseNumber,
                          isMastered ? 'in_progress' : 'mastered',
                        )
                      }
                      title={
                        isMastered
                          ? 'Retirer Maîtrisé'
                          : 'Marquer ce verset comme maîtrisé'
                      }
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                        isMastered
                          ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-paper)] text-[var(--mushaf-emerald)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper)]'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span className="hidden sm:inline">
                        {isMastered ? 'Maîtrisé' : 'Maîtriser'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseHifzStatus(
                          hifzSession.surahId,
                          hifzSession.currentVerseNumber,
                          isToReview ? 'in_progress' : 'to_review',
                        )
                      }
                      title={
                        isToReview ? 'Retirer de À réviser' : 'Marquer à réviser'
                      }
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] font-medium cursor-pointer ${
                        isToReview
                          ? 'border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:bg-[var(--mushaf-paper)]'
                      }`}
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                      <span className="hidden md:inline">À réviser</span>
                    </button>
                  </>
                );
              })()}
              <button
                type="button"
                onClick={onRestartCurrentVerse}
                title="Recommencer le verset actuel"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--mushaf-ink)] hover:text-[var(--mushaf-emerald)] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Recommencer</span>
              </button>
              <button
                type="button"
                onClick={onOpenHifzPanel}
                className="text-[11px] font-medium text-[var(--mushaf-gold)] hover:underline cursor-pointer"
              >
                Configurer
              </button>
              <button
                type="button"
                onClick={() => onApplyRepeatMode('none')}
                className="text-[11px] text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] cursor-pointer"
              >
                Quitter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shared Mobile & Desktop Offline / Audio Notification Strip */}
      {bannerMessage && (
        <div
          role={bannerIsError ? 'alert' : 'status'}
          className={`border-b px-3 sm:px-6 py-1.5 text-xs font-medium ${
            bannerIsError
              ? 'border-amber-600/35 bg-amber-500/15 text-amber-900 dark:text-amber-200'
              : 'border-[var(--mushaf-emerald)]/35 bg-[var(--mushaf-emerald-bg)]/80 text-[var(--mushaf-emerald)]'
          }`}
        >
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {bannerIsError ? (
                offlineStatusIsError ? (
                  <WifiOff className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                )
              ) : (
                <Check className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">{bannerMessage}</span>
            </div>
            {(offlineStatusMessage || (audioError && onClearAudioError)) && (
              <button
                type="button"
                onClick={offlineStatusMessage ? onClearOfflineStatus : onClearAudioError}
                aria-label="Fermer la notification"
                className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 py-2">
        {/* Mobile Compact Bar */}
        <div className="flex md:hidden items-center justify-between gap-2">
          {isPlaying ? (
            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label="Pause"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0d4a34] text-[#faf6ec] shrink-0 cursor-pointer"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Pause className="w-4 h-4" />
              )}
            </button>
          ) : isDownloadingCurrent ? (
            <button
              type="button"
              onClick={onCancelDownload}
              aria-label="Annuler le téléchargement"
              title="Annuler le téléchargement"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#9a6f1a] text-[#faf6ec] shrink-0 cursor-pointer"
            >
              <Loader2 className="w-4 h-4 animate-spin" />
            </button>
          ) : !isCurrentSurahDownloaded ? (
            <button
              type="button"
              onClick={() => onDownloadSurah(displayedSurahId)}
              aria-label="Télécharger l’audio de cette sourate"
              title="Télécharger l’audio de cette sourate"
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#9a6f1a] hover:bg-[#7d5914] text-[#faf6ec] shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onTogglePlayPause}
              aria-label={
                pendingPlayVerseKey
                  ? `Lire depuis le verset ${pendingPlayVerseKey}`
                  : 'Lire la récitation'
              }
              className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-[#0d4a34] text-[#faf6ec] shrink-0 cursor-pointer"
            >
              {isBuffering ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 ml-0.5" />
              )}
            </button>
          )}

          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-[var(--mushaf-ink)] truncate">
              <span className="truncate">
                {activeSurah ? `${activeSurah.id}. ${activeSurah.name_simple}` : 'Coran Audio'}
              </span>
              {sync.activeVerseKey && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--mushaf-emerald)] tabular-nums shrink-0">
                    {sync.activeVerseKey}
                  </span>
                </>
              )}
            </div>
            <p className="text-[11px] text-[var(--mushaf-ink-muted)] truncate">
              {activeReciter?.name ?? 'Mishary Rashid Al-Afasy'} ·{' '}
              {isDownloadingCurrent
                ? 'Téléchargement…'
                : !isCurrentSurahDownloaded
                  ? 'Audio à télécharger'
                  : syncPrecisionLabel}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRepeatPopoverOpen((prev) => !prev)}
            aria-label="Répéter un ou plusieurs versets"
            title="Répéter un ou plusieurs versets"
            className={`inline-flex items-center justify-center w-9 h-9 rounded-md border shrink-0 cursor-pointer ${
              repeatMode !== 'none'
                ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)]'
            }`}
          >
            {repeatMode === 'verse' ? (
              <Repeat1 className="w-4 h-4" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenHifzPanel}
            className="inline-flex items-center gap-1 px-2.5 h-9 rounded-md border border-[var(--mushaf-border)] text-xs font-medium text-[var(--mushaf-emerald)] shrink-0 cursor-pointer"
          >
            <BookOpenCheck className="w-3.5 h-3.5" />
            <span>Hifz</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            aria-label={
              mobileExpanded ? 'Réduire les options audio' : 'Ouvrir les options audio'
            }
            className="inline-flex items-center justify-center w-9 h-9 rounded-md border border-[var(--mushaf-border)] text-[var(--mushaf-ink)] shrink-0 cursor-pointer"
          >
            {mobileExpanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Desktop 2-Row Bar / Mobile Expanded Secondary Panel */}
        <div
          className={`${
            mobileExpanded
              ? 'mt-2.5 pt-2.5 border-t border-[var(--mushaf-border)] max-h-[42dvh] overflow-y-auto block space-y-2.5'
              : 'hidden md:block space-y-1.5'
          }`}
        >
          {/* ROW 1 (.audio-player-main): Left (Surah/Reciter/Sync/Verse) | Center (Transport) | Right (Répéter/Mode Hifz/Continu/Vitesse/Volume) */}
          <div className="audio-player-main flex-col md:flex-row">
            {/* Left Zone */}
            <div className="flex flex-wrap items-center gap-2 min-w-0 w-full md:w-auto">
              <select
                value={displayedSurahId}
                onChange={(e) => {
                  const targetSurahId = Number(e.target.value);
                  if (downloadedSurahIds.includes(targetSurahId)) {
                    onPlaySurah(targetSurahId, 1);
                  } else if (onNavigateToSurah) {
                    onNavigateToSurah(targetSurahId);
                  } else {
                    onPlaySurah(targetSurahId, 1);
                  }
                }}
                aria-label="Sourate à réciter"
                className="px-2 py-1 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs font-medium text-[var(--mushaf-ink)] max-w-[165px] truncate cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--mushaf-gold)]"
              >
                {surahs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}. {s.name_simple}
                  </option>
                ))}
              </select>

              <ReciterSelector
                reciters={reciters}
                activeReciter={activeReciter}
                loading={recitersLoading}
                onSelectReciter={onSelectReciter}
              />

              {onOpenVoiceManager && (
                <button
                  type="button"
                  onClick={onOpenVoiceManager}
                  title="Télécharger une voix hors-ligne ou rechercher un récitateur (+170 voix)"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-emerald-bg)] text-xs font-medium text-[var(--mushaf-ink)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[var(--mushaf-emerald)]" />
                  <span>Voix</span>
                </button>
              )}

              <div className="hidden xl:flex items-center gap-1.5 text-[11px] text-[var(--mushaf-ink-muted)] whitespace-nowrap">
                <span>
                  {isDownloadingCurrent
                    ? 'Téléchargement…'
                    : !isCurrentSurahDownloaded
                      ? 'Audio non téléchargé'
                      : syncPrecisionLabel}
                </span>
                {!isPlaying && pendingPlayVerseKey ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[var(--mushaf-emerald)] tabular-nums">
                      Prêt : v. {pendingPlayVerseKey}
                    </span>
                  </>
                ) : (
                  sync.activeVerseKey && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--mushaf-emerald)] tabular-nums">
                        Verset {sync.activeVerseKey}
                      </span>
                    </>
                  )
                )}
              </div>
            </div>

            {/* Center Zone: Transport Controls */}
            <div className="flex items-center justify-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onPrevVerse}
                title="Verset précédent"
                aria-label="Verset précédent"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper)] transition-colors cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              {isPlaying ? (
                <button
                  type="button"
                  onClick={onTogglePlayPause}
                  title="Pause"
                  aria-label="Mettre en pause"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] shadow-sm transition-colors cursor-pointer"
                >
                  {isBuffering ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Pause className="w-4 h-4" />
                  )}
                </button>
              ) : isDownloadingCurrent ? (
                <button
                  type="button"
                  onClick={onCancelDownload}
                  title="Annuler le téléchargement"
                  aria-label="Annuler le téléchargement"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#9a6f1a] hover:bg-[#7d5914] text-[#faf6ec] shadow-sm transition-colors cursor-pointer"
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                </button>
              ) : !isCurrentSurahDownloaded ? (
                <button
                  type="button"
                  onClick={() => onDownloadSurah(displayedSurahId)}
                  title="Télécharger l’audio de cette sourate"
                  aria-label="Télécharger l’audio de cette sourate"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#9a6f1a] hover:bg-[#7d5914] text-[#faf6ec] shadow-sm transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onTogglePlayPause}
                  title={
                    pendingPlayVerseKey
                      ? `Lire depuis le verset ${pendingPlayVerseKey}`
                      : 'Lecture'
                  }
                  aria-label={
                    pendingPlayVerseKey
                      ? `Lire depuis le verset ${pendingPlayVerseKey}`
                      : 'Lire la récitation'
                  }
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] shadow-sm transition-colors cursor-pointer"
                >
                  {isBuffering ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 ml-0.5" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onStop}
                title="Arrêter"
                aria-label="Arrêter la récitation"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper)] transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={onNextVerse}
                title="Verset suivant"
                aria-label="Verset suivant"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper)] transition-colors cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            {/* Right Zone: Répéter, Mode Hifz, Continu, Vitesse, Volume */}
            <div className="flex flex-wrap items-center justify-center md:justify-end gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setRepeatPopoverOpen((prev) => !prev)}
                aria-expanded={repeatPopoverOpen}
                title="Configurer un nombre exact de répétitions ou une répétition illimitée"
                className={`inline-flex items-center gap-1 px-2.5 h-7 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  repeatMode !== 'none'
                    ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                    : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper)]'
                }`}
              >
                {repeatMode === 'verse' ? (
                  <Repeat1 className="w-3.5 h-3.5" />
                ) : (
                  <Repeat className="w-3.5 h-3.5" />
                )}
                <span>Répéter</span>
                {repeatMode !== 'none' && (
                  <span className="tabular-nums text-[11px]">
                    ({hifzConfig.repeatCount === 0 ? '∞' : `${hifzConfig.repeatCount}×`})
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRepeatPopoverOpen(false);
                  onOpenHifzPanel();
                }}
                title="Ouvrir l’espace de mémorisation (Mode Hifz)"
                className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  hifzSession.status !== 'idle' && repeatMode === 'range'
                    ? 'bg-[#0d4a34] text-[#faf6ec]'
                    : 'border border-[var(--mushaf-gold)]/50 text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper)]'
                }`}
              >
                <BookOpenCheck className="w-3.5 h-3.5 text-[var(--mushaf-gold)]" />
                <span>Mode Hifz</span>
              </button>

              <button
                type="button"
                onClick={onToggleContinuousPlay}
                title="Lecture continue d'une sourate à la suivante"
                className={`inline-flex items-center px-2 h-7 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  continuousPlay
                    ? 'bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                    : 'text-[var(--mushaf-ink-muted)] hover:bg-[var(--mushaf-paper)]'
                }`}
              >
                Continu
              </button>

              <select
                value={playbackRate}
                onChange={(e) => onChangePlaybackRate(Number(e.target.value))}
                aria-label="Vitesse de lecture"
                className="px-1.5 h-7 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs font-medium text-[var(--mushaf-ink)] tabular-nums cursor-pointer"
              >
                <option value={0.75}>0.75×</option>
                <option value={1}>1×</option>
                <option value={1.25}>1.25×</option>
                <option value={1.5}>1.5×</option>
              </select>

              <div className="hidden lg:flex items-center gap-1 pl-1">
                <button
                  type="button"
                  onClick={onToggleMute}
                  aria-label={isMuted ? 'Activer le son' : 'Couper le son'}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] cursor-pointer"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={isMuted ? 0 : volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  aria-label="Volume"
                  className="w-16 h-1.5 accent-[var(--mushaf-emerald)] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* ROW 2 (.audio-player-progress): Elapsed Time · Seekbar · Total Duration */}
          <div className="audio-player-progress">
            <AudioProgress
              currentTime={currentTime}
              duration={duration}
              disabled={
                activeReciter?.provider === 'islamicnetwork' &&
                activeReciter?.playbackMode !== 'full_surah'
              }
              onSeek={onSeek}
            />
          </div>

        </div>
      </div>
    </footer>
  );
}
