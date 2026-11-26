import { useState } from 'react';
import {
  BookOpen,
  BookOpenCheck,
  Check,
  Download,
  Flame,
  Infinity as InfinityIcon,
  Pause,
  Play,
  Plus,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  type HifzConfig,
  type HifzSessionState,
  normalizeRepeatCount,
  type PauseDelaySeconds,
  type ReciterInfo,
  type SavedHifzProgress,
} from '../../types/audio';
import type {
  DailyHifzGoalConfig,
  DailyHifzLog,
  HifzGoalTarget,
  HifzStats,
  SurahHifzSummary,
  VerseHifzEntry,
  VerseMemorizationStatus,
} from '../../types/hifz';
import type { Surah } from '../../types/quran';

type HifzTab = 'session' | 'goals' | 'progress';

interface HifzPanelProps {
  isOpen: boolean;
  onClose: () => void;
  surahs: Surah[];
  reciters: ReciterInfo[];
  hifzConfig: HifzConfig;
  hifzSession: HifzSessionState;
  savedHifz: SavedHifzProgress | null;
  versesMap: Record<string, VerseHifzEntry>;
  targets: HifzGoalTarget[];
  activeTargetId: string | null;
  dailyGoal: DailyHifzGoalConfig;
  stats: HifzStats;
  effectiveStreak: number;
  todayLog: DailyHifzLog;
  globalSummary: {
    mastered: number;
    inProgress: number;
    toReview: number;
    totalVerses: number;
    percent: number;
  };
  surahSummaries: Record<number, SurahHifzSummary>;
  reviewVerses: VerseHifzEntry[];
  offlinePagesCount: number;
  getTargetProgress: (target: HifzGoalTarget) => {
    total: number;
    mastered: number;
    inProgress: number;
    toReview: number;
    remaining: number;
    percent: number;
  };
  onUpdateConfig: (patch: Partial<HifzConfig>) => void;
  onSelectReciter: (reciterId: string) => void;
  onStartSession: (
    override?: Partial<HifzConfig>,
    resumeVerse?: number,
    resumeRep?: number,
  ) => void;
  onRepeatVerse: (
    surahId: number,
    verseNumber: number,
    count: number | 'infinite',
  ) => void;
  onPauseSession: () => void;
  onResumeSession: () => void;
  onStopSession: () => void;
  onRestartCurrentVerse: () => void;
  onPrevVerse: () => void;
  onNextVerse: () => void;
  onSetVerseStatus: (
    surahId: number,
    verseNumber: number,
    status: VerseMemorizationStatus | 'none',
  ) => void;
  onUpdateDailyGoal: (patch: Partial<DailyHifzGoalConfig>) => void;
  onSaveGoalTarget: (
    surahId: number,
    startVerse: number,
    endVerse: number,
  ) => string;
  onRemoveGoalTarget: (targetId: string) => void;
  onSelectTarget: (targetId: string | null) => void;
  onOpenVerseInMushaf: (surahId: number, verseNumber: number) => Promise<void> | void;
  onCacheSurahOffline: (surahId: number) => void;
}

const REPEAT_CHOICES: Array<{ value: number; label: string }> = [
  { value: 1, label: '1' },
  { value: 3, label: '3' },
  { value: 5, label: '5' },
  { value: 10, label: '10' },
  { value: 20, label: '20' },
  { value: 50, label: '50' },
];

const PAUSE_CHOICES: Array<{ value: PauseDelaySeconds; label: string }> = [
  { value: 0, label: 'Sans pause' },
  { value: 2, label: '2 s' },
  { value: 3, label: '3 s' },
  { value: 5, label: '5 s' },
  { value: 10, label: '10 s' },
];

export function HifzPanel({
  isOpen,
  onClose,
  surahs,
  reciters,
  hifzConfig,
  hifzSession,
  savedHifz,
  versesMap,
  targets,
  activeTargetId,
  dailyGoal,
  stats,
  effectiveStreak,
  todayLog,
  globalSummary,
  surahSummaries,
  reviewVerses,
  offlinePagesCount,
  getTargetProgress,
  onUpdateConfig,
  onSelectReciter,
  onStartSession,
  onRepeatVerse,
  onPauseSession,
  onResumeSession,
  onStopSession,
  onRestartCurrentVerse,
  onPrevVerse,
  onNextVerse,
  onSetVerseStatus,
  onUpdateDailyGoal,
  onSaveGoalTarget,
  onRemoveGoalTarget,
  onSelectTarget,
  onOpenVerseInMushaf,
  onCacheSurahOffline,
}: HifzPanelProps) {
  const [tab, setTab] = useState<HifzTab>('session');
  const [goalSavedMsg, setGoalSavedMsg] = useState(false);

  // Target creator state inside Objectifs tab
  const [newTargetSurahId, setNewTargetSurahId] = useState<number>(hifzConfig.surahId);
  const [newTargetStart, setNewTargetStart] = useState<number>(1);
  const [newTargetEnd, setNewTargetEnd] = useState<number>(7);

  // Surah verse inspector inside Progression tab
  const [inspectedSurahId, setInspectedSurahId] = useState<number>(hifzConfig.surahId);
  const [inspectedVerseNum, setInspectedVerseNum] = useState<number>(1);

  if (!isOpen) return null;

  const selectedSurah = surahs.find((s) => s.id === hifzConfig.surahId);
  const maxVerse = selectedSurah?.verses_count ?? 286;

  const sessionSurah = surahs.find((s) => s.id === hifzSession.surahId);
  const totalVersesInRange = Math.max(
    1,
    hifzSession.endVerse - hifzSession.startVerse + 1,
  );
  const currentVerseIndex = Math.max(
    1,
    Math.min(
      totalVersesInRange,
      hifzSession.currentVerseNumber - hifzSession.startVerse + 1,
    ),
  );

  const isActive =
    hifzSession.status === 'playing' || hifzSession.status === 'pausing_between';
  const isPaused = hifzSession.status === 'paused';
  const isInfinite = hifzConfig.repeatCount === 0;

  const savedSurah = savedHifz
    ? surahs.find((s) => s.id === savedHifz.config.surahId)
    : undefined;

  const currentStudiedKey = `${hifzSession.surahId}:${hifzSession.currentVerseNumber}`;
  const currentStudiedEntry = versesMap[currentStudiedKey];

  const todayVersesPct = Math.min(
    100,
    Math.round((todayLog.versesMastered / Math.max(1, dailyGoal.versesPerDay)) * 100),
  );
  const todayRepsPct = Math.min(
    100,
    Math.round((todayLog.repetitions / Math.max(1, dailyGoal.repetitionsPerDay)) * 100),
  );

  const targetSurahObj = surahs.find((s) => s.id === newTargetSurahId);
  const targetMaxVerse = targetSurahObj?.verses_count ?? 286;

  const inspectedSurahObj = surahs.find((s) => s.id === inspectedSurahId);
  const inspectedMaxVerse = inspectedSurahObj?.verses_count ?? 7;
  const clampedInspectedVerse = Math.max(
    1,
    Math.min(inspectedMaxVerse, inspectedVerseNum),
  );
  const inspectedVerseKey = `${inspectedSurahId}:${clampedInspectedVerse}`;
  const inspectedEntry = versesMap[inspectedVerseKey];

  const startedSurahs = Object.values(surahSummaries)
    .filter((s) => s.mastered > 0 || s.inProgress > 0 || s.toReview > 0)
    .sort((a, b) => b.mastered - a.mastered || a.surahId - b.surahId);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        aria-label="Mode Hifz — Mémorisation du Coran"
        className="relative z-10 flex flex-col w-full max-w-md h-full bg-[var(--mushaf-paper)] border-l border-[var(--mushaf-border)] shadow-2xl p-4 sm:p-5 overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-[var(--mushaf-border)] shrink-0">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="w-5 h-5 text-[var(--mushaf-emerald)]" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[var(--mushaf-ink)] leading-none">
                Mode Hifz
              </h2>
              <p className="text-[11px] text-[var(--mushaf-ink-muted)] mt-0.5">
                Mémorisation réelle, objectifs et révision
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le mode Hifz"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Compact Global & Today Summary Strip */}
        <div className="mt-2.5 px-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/60 flex items-center justify-between gap-2 text-[11px] tabular-nums shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-semibold text-[var(--mushaf-emerald)] truncate">
              {globalSummary.mastered} / {globalSummary.totalVerses} maîtrisés (
              {globalSummary.percent}%)
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0 text-[var(--mushaf-ink-muted)]">
            {reviewVerses.length > 0 && (
              <button
                type="button"
                onClick={() => setTab('progress')}
                className="font-semibold text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
              >
                {reviewVerses.length} à réviser
              </button>
            )}
            <span className="inline-flex items-center gap-1 font-medium text-[var(--mushaf-ink)]">
              <Flame className="w-3.5 h-3.5 text-[var(--mushaf-gold)]" />
              {effectiveStreak} j
            </span>
          </div>
        </div>

        {/* 3 Clean Section Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 my-3 rounded-lg bg-[var(--mushaf-paper-edge)] shrink-0">
          {(
            [
              ['session', 'Session'],
              ['goals', `Objectifs (${targets.length})`],
              ['progress', 'Progression'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`py-1.5 px-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                tab === key
                  ? 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink)] shadow-sm'
                  : 'text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto mushaf-scroll pr-0.5 space-y-4">
          {/* ======================== TAB 1: SESSION ======================== */}
          {tab === 'session' && (
            <>
              {/* Live Session Status Box */}
              <div className="p-3.5 rounded-xl border border-[var(--mushaf-gold-soft)] bg-[var(--mushaf-paper-edge)]/65 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--mushaf-ink)] truncate">
                    {sessionSurah?.name_simple ?? `Sourate ${hifzSession.surahId}`} — Verset{' '}
                    <span className="tabular-nums">
                      {hifzSession.surahId}:{hifzSession.currentVerseNumber}
                    </span>
                  </span>
                  <span className="text-[11px] font-medium text-[var(--mushaf-emerald)] shrink-0">
                    {hifzSession.status === 'playing' && 'En récitation'}
                    {hifzSession.status === 'pausing_between' &&
                      `Pause (${hifzSession.pauseRemainingSec}s)`}
                    {hifzSession.status === 'paused' && 'En pause'}
                    {hifzSession.status === 'completed' && 'Session terminée'}
                    {hifzSession.status === 'idle' && 'Prêt'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mushaf-ink-muted)] tabular-nums">
                  <span>
                    Répétition :{' '}
                    <strong className="text-[var(--mushaf-ink)]">
                      {hifzSession.currentRepetition} /{' '}
                      {isInfinite ? '∞' : hifzConfig.repeatCount}
                    </strong>
                  </span>
                  <span>
                    Plage :{' '}
                    <strong className="text-[var(--mushaf-ink)]">
                      {currentVerseIndex} / {totalVersesInRange} verset
                      {totalVersesInRange > 1 ? 's' : ''}
                    </strong>
                  </span>
                </div>

                {/* Explicit Mastery / Review Toggle + Open in Mushaf for Current Studied Verse */}
                <div className="pt-2 border-t border-[var(--mushaf-border)] space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                    <span>
                      Répétitions cumulées sur ce verset :{' '}
                      <strong className="text-[var(--mushaf-ink)]">
                        {currentStudiedEntry?.repetitions ?? 0}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void onOpenVerseInMushaf(
                          hifzSession.surahId,
                          hifzSession.currentVerseNumber,
                        );
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 font-medium text-[var(--mushaf-gold)] hover:underline cursor-pointer"
                    >
                      <BookOpen className="w-3 h-3" />
                      <span>Voir dans le Mushaf</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseStatus(
                          hifzSession.surahId,
                          hifzSession.currentVerseNumber,
                          'in_progress',
                        )
                      }
                      className={`py-1 px-2 rounded-md border font-medium transition-colors cursor-pointer ${
                        currentStudiedEntry?.status === 'in_progress'
                          ? 'border-[var(--mushaf-gold)] bg-[var(--mushaf-gold-soft)]/35 text-[var(--mushaf-ink)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:bg-[var(--mushaf-paper)]'
                      }`}
                    >
                      En cours
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseStatus(
                          hifzSession.surahId,
                          hifzSession.currentVerseNumber,
                          currentStudiedEntry?.status === 'mastered'
                            ? 'in_progress'
                            : 'mastered',
                        )
                      }
                      className={`inline-flex items-center justify-center gap-1 py-1 px-2 rounded-md border font-medium transition-colors cursor-pointer ${
                        currentStudiedEntry?.status === 'mastered'
                          ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper)]'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      <span>Maîtrisé</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseStatus(
                          hifzSession.surahId,
                          hifzSession.currentVerseNumber,
                          currentStudiedEntry?.status === 'to_review'
                            ? 'in_progress'
                            : 'to_review',
                        )
                      }
                      className={`inline-flex items-center justify-center gap-1 py-1 px-2 rounded-md border font-medium transition-colors cursor-pointer ${
                        currentStudiedEntry?.status === 'to_review'
                          ? 'border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:bg-[var(--mushaf-paper)]'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>À réviser</span>
                    </button>
                  </div>
                </div>

                {/* Session Transport Controls */}
                <div className="pt-1 flex flex-wrap items-center gap-1.5">
                  {!isActive && !isPaused && (
                    <button
                      type="button"
                      onClick={() => onStartSession()}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Démarrer</span>
                    </button>
                  )}

                  {isActive && (
                    <button
                      type="button"
                      onClick={onPauseSession}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  )}

                  {isPaused && (
                    <button
                      type="button"
                      onClick={onResumeSession}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-xs font-medium cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Reprendre</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={onStopSession}
                    disabled={hifzSession.status === 'idle'}
                    title="Arrêter la session"
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper)] text-xs font-medium text-[var(--mushaf-ink)] disabled:opacity-40 cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Arrêter</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={onPrevVerse}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)] text-[11px] font-medium text-[var(--mushaf-ink)] cursor-pointer"
                  >
                    <SkipBack className="w-3 h-3" />
                    <span>Précédent</span>
                  </button>

                  <button
                    type="button"
                    onClick={onRestartCurrentVerse}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)] text-[11px] font-medium text-[var(--mushaf-ink)] cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Recommencer</span>
                  </button>

                  <button
                    type="button"
                    onClick={onNextVerse}
                    className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)] text-[11px] font-medium text-[var(--mushaf-ink)] cursor-pointer"
                  >
                    <span>Suivant</span>
                    <SkipForward className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Resume Last Saved Session */}
              {savedHifz && hifzSession.status === 'idle' && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-emerald-bg)]/50 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--mushaf-ink)] truncate tabular-nums">
                      Session interrompue :{' '}
                      {savedSurah?.name_simple ?? `S.${savedHifz.config.surahId}`} · v.
                      {savedHifz.currentVerseNumber} ({savedHifz.config.startVerse}–
                      {savedHifz.config.endVerse})
                    </div>
                    <div className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                      Répétition {savedHifz.currentRepetition} /{' '}
                      {savedHifz.config.repeatCount === 0
                        ? '∞'
                        : savedHifz.config.repeatCount}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onStartSession(
                        savedHifz.config,
                        savedHifz.currentVerseNumber,
                        savedHifz.currentRepetition,
                      )
                    }
                    className="px-2.5 py-1.5 rounded-md bg-[#0d4a34] text-[#faf6ec] text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Reprendre
                  </button>
                </div>
              )}

              {/* Configuration Controls */}
              <div className="space-y-3.5 text-xs pt-1">
                <div>
                  <label
                    htmlFor="hifz-surah"
                    className="block font-medium text-[var(--mushaf-ink-muted)] mb-1"
                  >
                    Sourate
                  </label>
                  <select
                    id="hifz-surah"
                    value={hifzConfig.surahId}
                    onChange={(e) => {
                      const newId = Number(e.target.value);
                      const s = surahs.find((item) => item.id === newId);
                      onUpdateConfig({
                        surahId: newId,
                        startVerse: 1,
                        endVerse: Math.min(5, s?.verses_count ?? 7),
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-sm text-[var(--mushaf-ink)]"
                  >
                    {surahs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.id}. {s.name_simple} ({s.translated_name.name}) · {s.verses_count} v.
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="hifz-start-verse"
                      className="block font-medium text-[var(--mushaf-ink-muted)] mb-1 tabular-nums"
                    >
                      Premier verset (1–{maxVerse})
                    </label>
                    <input
                      id="hifz-start-verse"
                      type="number"
                      min={1}
                      max={maxVerse}
                      value={hifzConfig.startVerse}
                      onChange={(e) => {
                        const val = Math.max(
                          1,
                          Math.min(maxVerse, Number(e.target.value) || 1),
                        );
                        onUpdateConfig({
                          startVerse: val,
                          endVerse: Math.max(val, hifzConfig.endVerse),
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-sm tabular-nums"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="hifz-end-verse"
                      className="block font-medium text-[var(--mushaf-ink-muted)] mb-1 tabular-nums"
                    >
                      Dernier verset (1–{maxVerse})
                    </label>
                    <input
                      id="hifz-end-verse"
                      type="number"
                      min={hifzConfig.startVerse}
                      max={maxVerse}
                      value={hifzConfig.endVerse}
                      onChange={(e) => {
                        const val = Math.max(
                          hifzConfig.startVerse,
                          Math.min(
                            maxVerse,
                            Number(e.target.value) || hifzConfig.startVerse,
                          ),
                        );
                        onUpdateConfig({ endVerse: val });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-sm tabular-nums"
                    />
                  </div>
                </div>

                {/* Save current range directly as a Hifz target */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveGoalTarget(
                        hifzConfig.surahId,
                        hifzConfig.startVerse,
                        hifzConfig.endVerse,
                      );
                      setGoalSavedMsg(true);
                      window.setTimeout(() => setGoalSavedMsg(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--mushaf-emerald)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {goalSavedMsg
                        ? 'Objectif enregistré ✓'
                        : 'Enregistrer cette plage dans mes objectifs'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void onOpenVerseInMushaf(
                        hifzConfig.surahId,
                        hifzConfig.startVerse,
                      );
                      onClose();
                    }}
                    className="text-[11px] font-medium text-[var(--mushaf-gold)] hover:underline cursor-pointer"
                  >
                    Ouvrir v.{hifzConfig.startVerse}
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="hifz-reciter"
                    className="block font-medium text-[var(--mushaf-ink-muted)] mb-1"
                  >
                    Récitateur
                  </label>
                  <select
                    id="hifz-reciter"
                    value={hifzConfig.reciterId}
                    onChange={(e) => {
                      onUpdateConfig({ reciterId: e.target.value });
                      onSelectReciter(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-sm text-[var(--mushaf-ink)]"
                  >
                    {reciters.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                        {r.style ? ` (${r.style})` : ''} —{' '}
                        {r.syncPrecision === 'word' ? 'Mot/mot' : 'Verset'}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block font-medium text-[var(--mushaf-ink-muted)] mb-1.5">
                    Mode de mémorisation
                  </span>
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ strategy: 'individual' })}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        hifzConfig.strategy === 'individual'
                          ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-ink)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:bg-[var(--mushaf-paper-edge)]/60'
                      }`}
                    >
                      <div className="font-semibold text-[var(--mushaf-ink)]">
                        Mode A — Répétition individuelle
                      </div>
                      <div className="text-[11px] text-[var(--mushaf-ink-muted)] mt-0.5">
                        Répète chaque verset N fois avant de passer au suivant.
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ strategy: 'sequence' })}
                      className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                        hifzConfig.strategy === 'sequence'
                          ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-ink)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:bg-[var(--mushaf-paper-edge)]/60'
                      }`}
                    >
                      <div className="font-semibold text-[var(--mushaf-ink)]">
                        Mode B — Répétition de la séquence
                      </div>
                      <div className="text-[11px] text-[var(--mushaf-ink-muted)] mt-0.5">
                        Lit toute la plage dans l’ordre puis recommence la séquence N fois.
                      </div>
                    </button>
                  </div>
                </div>

                {/* Exact or Indefinite Repetition Count */}
                <div className="space-y-2">
                  <span className="block font-medium text-[var(--mushaf-ink-muted)]">
                    Nombre de répétitions audio (sans valider automatiquement la mémorisation)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {REPEAT_CHOICES.map((opt) => {
                      const active = !isInfinite && hifzConfig.repeatCount === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onUpdateConfig({ repeatCount: opt.value })}
                          className={`px-3 py-1.5 rounded-md border font-medium tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                              : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)]'
                          }`}
                        >
                          {opt.label}×
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => onUpdateConfig({ repeatCount: 0 })}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-md border font-medium transition-colors cursor-pointer ${
                        isInfinite
                          ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)]'
                      }`}
                    >
                      <InfinityIcon className="w-3.5 h-3.5" />
                      <span>Indéfiniment</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="hifz-custom-repeat"
                      className="text-[11px] text-[var(--mushaf-ink-muted)] whitespace-nowrap"
                    >
                      Nombre personnalisé :
                    </label>
                    <input
                      id="hifz-custom-repeat"
                      type="number"
                      min={1}
                      max={999}
                      placeholder="ex: 15"
                      value={isInfinite ? '' : hifzConfig.repeatCount}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val) && val >= 1) {
                          onUpdateConfig({ repeatCount: normalizeRepeatCount(val) });
                        }
                      }}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs tabular-nums"
                    />
                    <span className="text-[11px] text-[var(--mushaf-ink-muted)]">
                      {isInfinite ? 'Boucle infinie (∞)' : 'répétitions'}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="block font-medium text-[var(--mushaf-ink-muted)] mb-1.5">
                    Pause après chaque verset
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PAUSE_CHOICES.map((opt) => {
                      const active = hifzConfig.pauseSeconds === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onUpdateConfig({ pauseSeconds: opt.value })}
                          className={`px-3 py-1.5 rounded-md border font-medium tabular-nums transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                              : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ======================== TAB 2: OBJECTIFS ======================== */}
          {tab === 'goals' && (
            <div className="space-y-5 text-xs">
              {/* Daily Customizable Goal */}
              <section className="p-3.5 rounded-xl border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/55 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[var(--mushaf-ink)] flex items-center gap-1.5">
                    <Target className="w-4 h-4 text-[var(--mushaf-emerald)]" />
                    <span>Objectif quotidien</span>
                  </h3>
                  <span className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                    Série : <strong className="text-[var(--mushaf-ink)]">{effectiveStreak} j</strong>
                  </span>
                </div>

                {/* Verses / day */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="daily-verses-goal"
                      className="text-[11px] text-[var(--mushaf-ink-muted)]"
                    >
                      Versets maîtrisés aujourd’hui :{' '}
                      <strong className="text-[var(--mushaf-ink)] tabular-nums">
                        {todayLog.versesMastered} / {dailyGoal.versesPerDay}
                      </strong>
                    </label>
                    <input
                      id="daily-verses-goal"
                      type="number"
                      min={1}
                      max={200}
                      value={dailyGoal.versesPerDay}
                      onChange={(e) =>
                        onUpdateDailyGoal({
                          versesPerDay: Number(e.target.value) || 1,
                        })
                      }
                      aria-label="Objectif quotidien de versets"
                      className="w-16 px-2 py-1 rounded border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-center tabular-nums"
                    />
                  </div>
                  <div className="h-2 rounded-full bg-[var(--mushaf-border)] overflow-hidden">
                    <div
                      className="h-full bg-[#0d4a34] dark:bg-[var(--mushaf-emerald)] transition-all duration-300"
                      style={{ width: `${todayVersesPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                    {Math.max(0, dailyGoal.versesPerDay - todayLog.versesMastered) === 0
                      ? 'Objectif versets atteint pour aujourd’hui.'
                      : `Reste ${dailyGoal.versesPerDay - todayLog.versesMastered} verset(s) à maîtriser aujourd’hui.`}
                  </p>
                </div>

                {/* Repetitions / day */}
                <div className="space-y-1.5 pt-1 border-t border-[var(--mushaf-border)]">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="daily-reps-goal"
                      className="text-[11px] text-[var(--mushaf-ink-muted)]"
                    >
                      Répétitions aujourd’hui :{' '}
                      <strong className="text-[var(--mushaf-ink)] tabular-nums">
                        {todayLog.repetitions} / {dailyGoal.repetitionsPerDay}
                      </strong>
                    </label>
                    <input
                      id="daily-reps-goal"
                      type="number"
                      min={1}
                      max={999}
                      value={dailyGoal.repetitionsPerDay}
                      onChange={(e) =>
                        onUpdateDailyGoal({
                          repetitionsPerDay: Number(e.target.value) || 1,
                        })
                      }
                      aria-label="Objectif quotidien de répétitions"
                      className="w-16 px-2 py-1 rounded border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-center tabular-nums"
                    />
                  </div>
                  <div className="h-2 rounded-full bg-[var(--mushaf-border)] overflow-hidden">
                    <div
                      className="h-full bg-[var(--mushaf-gold)] transition-all duration-300"
                      style={{ width: `${todayRepsPct}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* Create New Surah or Verse Range Target */}
              <section className="p-3.5 rounded-xl border border-[var(--mushaf-border)] space-y-2.5">
                <h3 className="font-semibold text-[var(--mushaf-ink)]">
                  Nouvel objectif (sourate ou plage)
                </h3>
                <select
                  value={newTargetSurahId}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    const s = surahs.find((item) => item.id === id);
                    setNewTargetSurahId(id);
                    setNewTargetStart(1);
                    setNewTargetEnd(s?.verses_count ?? 7);
                  }}
                  aria-label="Sourate du nouvel objectif"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs text-[var(--mushaf-ink)]"
                >
                  {surahs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id}. {s.name_simple} ({s.verses_count} v.)
                    </option>
                  ))}
                </select>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="new-target-start"
                      className="block text-[11px] text-[var(--mushaf-ink-muted)] mb-0.5"
                    >
                      Début
                    </label>
                    <input
                      id="new-target-start"
                      type="number"
                      min={1}
                      max={targetMaxVerse}
                      value={newTargetStart}
                      onChange={(e) => {
                        const v = Math.max(
                          1,
                          Math.min(targetMaxVerse, Number(e.target.value) || 1),
                        );
                        setNewTargetStart(v);
                        setNewTargetEnd((prev) => Math.max(v, prev));
                      }}
                      className="w-full px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] tabular-nums"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-target-end"
                      className="block text-[11px] text-[var(--mushaf-ink-muted)] mb-0.5"
                    >
                      Fin
                    </label>
                    <input
                      id="new-target-end"
                      type="number"
                      min={newTargetStart}
                      max={targetMaxVerse}
                      value={newTargetEnd}
                      onChange={(e) => {
                        const v = Math.max(
                          newTargetStart,
                          Math.min(
                            targetMaxVerse,
                            Number(e.target.value) || newTargetStart,
                          ),
                        );
                        setNewTargetEnd(v);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] tabular-nums"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setNewTargetStart(1);
                      setNewTargetEnd(targetMaxVerse);
                    }}
                    className="text-[11px] font-medium text-[var(--mushaf-gold)] hover:underline cursor-pointer"
                  >
                    Toute la sourate ({targetMaxVerse} v.)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveGoalTarget(newTargetSurahId, newTargetStart, newTargetEnd)
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter l’objectif</span>
                  </button>
                </div>
              </section>

              {/* Saved Goals List */}
              <section className="space-y-2">
                <h3 className="font-semibold text-[var(--mushaf-ink)]">
                  Mes objectifs en cours ({targets.length})
                </h3>

                {targets.length === 0 ? (
                  <p className="text-[11px] text-[var(--mushaf-ink-muted)] py-4 text-center border border-dashed border-[var(--mushaf-border)] rounded-lg">
                    Aucun objectif défini. Ajoutez une sourate ou une plage ci-dessus, ou cliquez « Objectif » sur un verset du Mushaf.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {targets.map((target) => {
                      const s = surahs.find((item) => item.id === target.surahId);
                      const prog = getTargetProgress(target);
                      const isTargetActive = activeTargetId === target.id;
                      const isFullSurah =
                        target.startVerse === 1 &&
                        s &&
                        target.endVerse === s.verses_count;

                      return (
                        <div
                          key={target.id}
                          onClick={() => onSelectTarget(target.id)}
                          className={`p-3 rounded-xl border transition-colors space-y-2 cursor-pointer ${
                            isTargetActive
                              ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)]/45'
                              : 'border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)]/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-[var(--mushaf-ink)] truncate tabular-nums">
                                {target.surahId}. {s?.name_simple ?? `Sourate ${target.surahId}`}
                                {' · '}
                                {isFullSurah
                                  ? 'Sourate complète'
                                  : target.startVerse === target.endVerse
                                    ? `Verset ${target.startVerse}`
                                    : `Versets ${target.startVerse}–${target.endVerse}`}
                              </div>
                              <div className="text-[11px] text-[var(--mushaf-ink-muted)] mt-0.5 tabular-nums">
                                <strong className="text-[var(--mushaf-emerald)]">
                                  {prog.mastered} / {prog.total}
                                </strong>{' '}
                                maîtrisés ({prog.percent}%) · {prog.remaining} restant
                                {prog.remaining > 1 ? 's' : ''}
                                {prog.toReview > 0 ? ` · ${prog.toReview} à réviser` : ''}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveGoalTarget(target.id);
                              }}
                              aria-label="Supprimer cet objectif"
                              className="p-1 rounded text-[var(--mushaf-ink-muted)] hover:text-red-600 cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="h-1.5 rounded-full bg-[var(--mushaf-border)] overflow-hidden">
                            <div
                              className="h-full bg-[#0d4a34] dark:bg-[var(--mushaf-emerald)] transition-all duration-300"
                              style={{ width: `${prog.percent}%` }}
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectTarget(target.id);
                                onStartSession({
                                  surahId: target.surahId,
                                  startVerse: target.startVerse,
                                  endVerse: target.endVerse,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0d4a34] hover:bg-[#0a3b29] text-[#faf6ec] text-[11px] font-medium cursor-pointer"
                            >
                              <Play className="w-3 h-3" />
                              <span>Réciter</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void onOpenVerseInMushaf(
                                  target.surahId,
                                  target.startVerse,
                                );
                                onClose();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] hover:bg-[var(--mushaf-paper-edge)] text-[11px] font-medium text-[var(--mushaf-ink)] cursor-pointer"
                            >
                              <BookOpen className="w-3 h-3" />
                              <span>Mushaf</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onCacheSurahOffline(target.surahId);
                              }}
                              title="Enregistrer les pages de cette sourate hors-ligne"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--mushaf-border)] text-[11px] text-[var(--mushaf-ink-muted)] hover:text-[var(--mushaf-ink)] cursor-pointer ml-auto"
                            >
                              <Download className="w-3 h-3" />
                              <span>Hors-ligne</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ======================== TAB 3: PROGRESSION & RÉVISION ======================== */}
          {tab === 'progress' && (
            <div className="space-y-5 text-xs">
              {/* Real Statistics Grid */}
              <section className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="p-2.5 rounded-lg border border-[var(--mushaf-emerald)]/35 bg-[var(--mushaf-emerald-bg)]/50">
                  <div className="text-[11px] text-[var(--mushaf-ink-muted)]">
                    Versets maîtrisés
                  </div>
                  <div className="text-base font-bold text-[var(--mushaf-emerald)] mt-0.5">
                    {globalSummary.mastered}{' '}
                    <span className="text-[11px] font-normal text-[var(--mushaf-ink-muted)]">
                      / {globalSummary.totalVerses}
                    </span>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10">
                  <div className="text-[11px] text-[var(--mushaf-ink-muted)]">
                    À réviser
                  </div>
                  <div className="text-base font-bold text-amber-700 dark:text-amber-300 mt-0.5">
                    {globalSummary.toReview}{' '}
                    <span className="text-[11px] font-normal text-[var(--mushaf-ink-muted)]">
                      · {globalSummary.inProgress} en cours
                    </span>
                  </div>
                </div>

                <div className="p-2.5 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/55">
                  <div className="text-[11px] text-[var(--mushaf-ink-muted)]">
                    Répétitions effectuées
                  </div>
                  <div className="text-base font-bold text-[var(--mushaf-ink)] mt-0.5">
                    {stats.totalRepetitions}
                  </div>
                </div>

                <div className="p-2.5 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper-edge)]/55">
                  <div className="text-[11px] text-[var(--mushaf-ink-muted)]">
                    Sessions / Hors-ligne
                  </div>
                  <div className="text-base font-bold text-[var(--mushaf-ink)] mt-0.5">
                    {stats.totalSessionsCompleted}{' '}
                    <span className="text-[11px] font-normal text-[var(--mushaf-ink-muted)]">
                      · {offlinePagesCount} p. en cache
                    </span>
                  </div>
                </div>
              </section>

              {/* Quick Access Revision Queue */}
              <section className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-[var(--mushaf-ink)] flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Versets à réviser ({reviewVerses.length})</span>
                  </h3>
                </div>

                {reviewVerses.length === 0 ? (
                  <p className="text-[11px] text-[var(--mushaf-ink-muted)] py-3 px-3 rounded-lg border border-dashed border-[var(--mushaf-border)] text-center">
                    Aucun verset marqué « À réviser ». Marquez un verset depuis le Mushaf ou pendant votre session.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--mushaf-border)] rounded-lg border border-[var(--mushaf-border)] overflow-hidden">
                    {reviewVerses.map((v) => {
                      const s = surahs.find((item) => item.id === v.surahId);
                      return (
                        <div
                          key={v.verseKey}
                          className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--mushaf-paper)]"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--mushaf-ink)] truncate tabular-nums">
                              {s?.name_simple ?? `Sourate ${v.surahId}`} · Verset{' '}
                              {v.verseKey}
                            </div>
                            <div className="text-[11px] text-[var(--mushaf-ink-muted)] tabular-nums">
                              {v.repetitions} répétition{v.repetitions > 1 ? 's' : ''}
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                void onOpenVerseInMushaf(v.surahId, v.verseNumber);
                                onClose();
                              }}
                              title="Ouvrir dans le Mushaf"
                              className="p-1.5 rounded border border-[var(--mushaf-border)] text-[var(--mushaf-ink)] hover:bg-[var(--mushaf-paper-edge)] cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onRepeatVerse(
                                  v.surahId,
                                  v.verseNumber,
                                  hifzConfig.repeatCount === 0
                                    ? 'infinite'
                                    : hifzConfig.repeatCount,
                                )
                              }
                              title="Répéter ce verset"
                              className="p-1.5 rounded bg-[#0d4a34] text-[#faf6ec] cursor-pointer"
                            >
                              <Repeat1 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onSetVerseStatus(v.surahId, v.verseNumber, 'mastered')
                              }
                              title="Valider comme Maîtrisé"
                              className="p-1.5 rounded border border-[var(--mushaf-emerald)] text-[var(--mushaf-emerald)] hover:bg-[var(--mushaf-emerald-bg)] cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Progress by Surah */}
              {startedSurahs.length > 0 && (
                <section className="space-y-2">
                  <h3 className="font-semibold text-[var(--mushaf-ink)]">
                    Progression par sourate
                  </h3>
                  <div className="space-y-1.5">
                    {startedSurahs.map((sum) => {
                      const s = surahs.find((item) => item.id === sum.surahId);
                      return (
                        <button
                          key={sum.surahId}
                          type="button"
                          onClick={() => {
                            setInspectedSurahId(sum.surahId);
                            setInspectedVerseNum(1);
                          }}
                          className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer space-y-1 ${
                            inspectedSurahId === sum.surahId
                              ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)]/35'
                              : 'border-[var(--mushaf-border)] hover:bg-[var(--mushaf-paper-edge)]/50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 tabular-nums">
                            <span className="font-medium text-[var(--mushaf-ink)] truncate">
                              {sum.surahId}. {s?.name_simple ?? `Sourate ${sum.surahId}`}
                            </span>
                            <span className="text-[11px] font-semibold text-[var(--mushaf-emerald)] shrink-0">
                              {sum.mastered} / {sum.totalVerses} ({sum.percent}%)
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[var(--mushaf-border)] overflow-hidden">
                            <div
                              className="h-full bg-[#0d4a34] dark:bg-[var(--mushaf-emerald)]"
                              style={{ width: `${sum.percent}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Surah Verse Explorer (Explicit Verse Marking & Mushaf Jump) */}
              <section className="p-3 rounded-xl border border-[var(--mushaf-border)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-[var(--mushaf-ink)]">
                    Marquer les versets d’une sourate
                  </h3>
                </div>

                <select
                  value={inspectedSurahId}
                  onChange={(e) => {
                    setInspectedSurahId(Number(e.target.value));
                    setInspectedVerseNum(1);
                  }}
                  aria-label="Choisir une sourate à inspecter"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--mushaf-border)] bg-[var(--mushaf-paper)] text-xs text-[var(--mushaf-ink)]"
                >
                  {surahs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id}. {s.name_simple} ({s.verses_count} v.)
                    </option>
                  ))}
                </select>

                {/* Compact Verse Grid */}
                <div className="max-h-36 overflow-y-auto mushaf-scroll grid grid-cols-7 gap-1 pr-0.5">
                  {Array.from({ length: inspectedMaxVerse }, (_, idx) => {
                    const vNum = idx + 1;
                    const entry = versesMap[`${inspectedSurahId}:${vNum}`];
                    const selected = clampedInspectedVerse === vNum;
                    const statusStyle =
                      entry?.status === 'mastered'
                        ? 'bg-[#0d4a34] text-[#faf6ec] border-[#0d4a34]'
                        : entry?.status === 'to_review'
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-200 border-amber-500/60'
                          : entry?.status === 'in_progress'
                            ? 'bg-[var(--mushaf-gold-soft)]/45 text-[var(--mushaf-ink)] border-[var(--mushaf-gold)]/50'
                            : 'bg-[var(--mushaf-paper)] text-[var(--mushaf-ink-muted)] border-[var(--mushaf-border)]';

                    return (
                      <button
                        key={vNum}
                        type="button"
                        onClick={() => setInspectedVerseNum(vNum)}
                        className={`h-7 rounded border text-[11px] font-medium tabular-nums cursor-pointer transition-all ${statusStyle} ${
                          selected ? 'ring-2 ring-[var(--mushaf-gold)]' : ''
                        }`}
                      >
                        {vNum}
                      </button>
                    );
                  })}
                </div>

                {/* Selected Verse Controls */}
                <div className="pt-2 border-t border-[var(--mushaf-border)] space-y-2">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className="font-semibold text-[var(--mushaf-ink)]">
                      Verset {inspectedVerseKey} · {inspectedEntry?.repetitions ?? 0} rép.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          void onOpenVerseInMushaf(
                            inspectedSurahId,
                            clampedInspectedVerse,
                          );
                          onClose();
                        }}
                        className="text-[var(--mushaf-gold)] font-medium hover:underline cursor-pointer"
                      >
                        Mushaf
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRepeatVerse(
                            inspectedSurahId,
                            clampedInspectedVerse,
                            hifzConfig.repeatCount === 0
                              ? 'infinite'
                              : hifzConfig.repeatCount,
                          )
                        }
                        className="text-[var(--mushaf-emerald)] font-medium hover:underline cursor-pointer"
                      >
                        Répéter
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseStatus(
                          inspectedSurahId,
                          clampedInspectedVerse,
                          'mastered',
                        )
                      }
                      className={`py-1 rounded border font-medium cursor-pointer ${
                        inspectedEntry?.status === 'mastered'
                          ? 'border-[var(--mushaf-emerald)] bg-[var(--mushaf-emerald-bg)] text-[var(--mushaf-emerald)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink)]'
                      }`}
                    >
                      Maîtrisé
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseStatus(
                          inspectedSurahId,
                          clampedInspectedVerse,
                          'in_progress',
                        )
                      }
                      className={`py-1 rounded border font-medium cursor-pointer ${
                        inspectedEntry?.status === 'in_progress'
                          ? 'border-[var(--mushaf-gold)] bg-[var(--mushaf-gold-soft)]/35 text-[var(--mushaf-ink)]'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)]'
                      }`}
                    >
                      En cours
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseStatus(
                          inspectedSurahId,
                          clampedInspectedVerse,
                          'to_review',
                        )
                      }
                      className={`py-1 rounded border font-medium cursor-pointer ${
                        inspectedEntry?.status === 'to_review'
                          ? 'border-amber-500/70 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : 'border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)]'
                      }`}
                    >
                      À réviser
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSetVerseStatus(
                          inspectedSurahId,
                          clampedInspectedVerse,
                          'none',
                        )
                      }
                      className="py-1 rounded border border-[var(--mushaf-border)] text-[var(--mushaf-ink-muted)] hover:text-red-600 cursor-pointer"
                    >
                      Effacer
                    </button>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
