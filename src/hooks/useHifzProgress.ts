import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getOfflineHifzBackup,
  getOfflinePagesCount,
  saveOfflineHifzBackup,
} from '../services/offlineStorage';
import { prefetchMushafPages } from '../services/quranApi';
import type {
  DailyHifzGoalConfig,
  DailyHifzLog,
  HifzGoalTarget,
  HifzStats,
  HifzTrackerState,
  SurahHifzSummary,
  VerseHifzEntry,
  VerseMemorizationStatus,
} from '../types/hifz';
import type { Surah } from '../types/quran';

const HIFZ_TRACKER_STORAGE_KEY = 'mushaf_hifz_tracker_v1';

const DEFAULT_DAILY_GOAL: DailyHifzGoalConfig = {
  versesPerDay: 3,
  repetitionsPerDay: 20,
};

const DEFAULT_STATS: HifzStats = {
  totalRepetitions: 0,
  totalSessionsCompleted: 0,
  streakDays: 0,
  lastActiveDate: null,
  dailyHistory: {},
};

const DEFAULT_TRACKER_STATE: HifzTrackerState = {
  verses: {},
  targets: [],
  activeTargetId: null,
  dailyGoal: DEFAULT_DAILY_GOAL,
  stats: DEFAULT_STATS,
};

function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

function createEmptyDailyLog(date: string): DailyHifzLog {
  return {
    date,
    repetitions: 0,
    versesMastered: 0,
    masteredVerseKeys: [],
    practicedVerseKeys: [],
    sessionsCompleted: 0,
  };
}

function pruneDailyHistory(
  history: Record<string, DailyHifzLog>,
): Record<string, DailyHifzLog> {
  const keys = Object.keys(history).sort();
  if (keys.length <= 60) return history;
  const keep = new Set(keys.slice(keys.length - 60));
  const pruned: Record<string, DailyHifzLog> = {};
  for (const k of keys) {
    if (keep.has(k)) pruned[k] = history[k];
  }
  return pruned;
}

function computeNextStreak(stats: HifzStats, todayKey: string): number {
  if (stats.lastActiveDate === todayKey) {
    return Math.max(1, stats.streakDays);
  }
  if (stats.lastActiveDate === getYesterdayDateKey()) {
    return Math.max(1, stats.streakDays) + 1;
  }
  return 1;
}

function readLocalTrackerState(): HifzTrackerState {
  try {
    const raw = localStorage.getItem(HIFZ_TRACKER_STORAGE_KEY);
    if (!raw) return DEFAULT_TRACKER_STATE;
    const parsed = JSON.parse(raw) as Partial<HifzTrackerState>;
    return {
      verses: parsed.verses ?? {},
      targets: Array.isArray(parsed.targets) ? parsed.targets : [],
      activeTargetId: parsed.activeTargetId ?? null,
      dailyGoal: {
        ...DEFAULT_DAILY_GOAL,
        ...(parsed.dailyGoal ?? {}),
      },
      stats: {
        ...DEFAULT_STATS,
        ...(parsed.stats ?? {}),
        dailyHistory: parsed.stats?.dailyHistory ?? {},
      },
    };
  } catch {
    return DEFAULT_TRACKER_STATE;
  }
}

export function useHifzProgress(surahs: Surah[]) {
  const [state, setState] = useState<HifzTrackerState>(() => readLocalTrackerState());
  const [offlinePagesCount, setOfflinePagesCount] = useState<number>(0);

  // Hydrate from IndexedDB backup if localStorage was empty
  useEffect(() => {
    const hasLocal = Boolean(localStorage.getItem(HIFZ_TRACKER_STORAGE_KEY));
    if (!hasLocal) {
      void getOfflineHifzBackup().then((backup) => {
        if (backup) {
          setState({
            verses: backup.verses ?? {},
            targets: Array.isArray(backup.targets) ? backup.targets : [],
            activeTargetId: backup.activeTargetId ?? null,
            dailyGoal: { ...DEFAULT_DAILY_GOAL, ...(backup.dailyGoal ?? {}) },
            stats: {
              ...DEFAULT_STATS,
              ...(backup.stats ?? {}),
              dailyHistory: backup.stats?.dailyHistory ?? {},
            },
          });
        }
      });
    }
    void getOfflinePagesCount().then(setOfflinePagesCount);
  }, []);

  // Persist synchronously to localStorage + mirror to IndexedDB
  useEffect(() => {
    try {
      localStorage.setItem(HIFZ_TRACKER_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors; IndexedDB backup still persists
    }
    void saveOfflineHifzBackup(state);
  }, [state]);

  const refreshOfflinePagesCount = useCallback(() => {
    void getOfflinePagesCount().then(setOfflinePagesCount);
  }, []);

  const cacheSurahForOffline = useCallback(
    (surahId: number) => {
      const s = surahs.find((item) => item.id === surahId);
      if (!s) return;
      const [startPage, endPage] = s.pages;
      const pages: number[] = [];
      for (let p = startPage; p <= endPage; p++) {
        pages.push(p);
      }
      prefetchMushafPages(pages);
      window.setTimeout(() => {
        void getOfflinePagesCount().then(setOfflinePagesCount);
      }, 1500);
    },
    [surahs],
  );

  // Explicitly set verse memorization status (never called automatically by repetition counts)
  const setVerseStatus = useCallback(
    (
      surahId: number,
      verseNumber: number,
      status: VerseMemorizationStatus | 'none',
    ) => {
      const verseKey = `${surahId}:${verseNumber}`;
      const todayKey = getLocalDateKey();
      const now = Date.now();

      setState((prev) => {
        const nextVerses = { ...prev.verses };
        const existing = nextVerses[verseKey];

        const prevToday =
          prev.stats.dailyHistory[todayKey] ?? createEmptyDailyLog(todayKey);
        let nextMasteredKeys = [...prevToday.masteredVerseKeys];

        if (status === 'none') {
          delete nextVerses[verseKey];
          nextMasteredKeys = nextMasteredKeys.filter((k) => k !== verseKey);
        } else {
          nextVerses[verseKey] = {
            verseKey,
            surahId,
            verseNumber,
            status,
            repetitions: existing?.repetitions ?? 0,
            lastPracticedAt: existing?.lastPracticedAt,
            masteredAt:
              status === 'mastered' ? existing?.masteredAt ?? now : existing?.masteredAt,
            reviewedAt: status === 'to_review' ? now : existing?.reviewedAt,
          };

          if (status === 'mastered') {
            if (!nextMasteredKeys.includes(verseKey)) {
              nextMasteredKeys.push(verseKey);
            }
          } else {
            nextMasteredKeys = nextMasteredKeys.filter((k) => k !== verseKey);
          }
        }

        const nextTodayLog: DailyHifzLog = {
          ...prevToday,
          masteredVerseKeys: nextMasteredKeys,
          versesMastered: nextMasteredKeys.length,
        };

        const nextHistory = pruneDailyHistory({
          ...prev.stats.dailyHistory,
          [todayKey]: nextTodayLog,
        });

        return {
          ...prev,
          verses: nextVerses,
          stats: {
            ...prev.stats,
            streakDays:
              status !== 'none'
                ? computeNextStreak(prev.stats, todayKey)
                : prev.stats.streakDays,
            lastActiveDate:
              status !== 'none' ? todayKey : prev.stats.lastActiveDate,
            dailyHistory: nextHistory,
          },
        };
      });
    },
    [],
  );

  // Record a genuine completed audio repetition (NEVER auto-promotes to 'mastered')
  const recordPracticeRepetition = useCallback(
    (surahId: number, verseNumber: number) => {
      const verseKey = `${surahId}:${verseNumber}`;
      const todayKey = getLocalDateKey();
      const now = Date.now();

      setState((prev) => {
        const existing = prev.verses[verseKey];
        const nextEntry: VerseHifzEntry = {
          verseKey,
          surahId,
          verseNumber,
          // Preserve existing status ('mastered' / 'to_review' / 'in_progress'); never auto-master
          status: existing?.status ?? 'in_progress',
          repetitions: (existing?.repetitions ?? 0) + 1,
          lastPracticedAt: now,
          masteredAt: existing?.masteredAt,
          reviewedAt: existing?.reviewedAt,
        };

        const prevToday =
          prev.stats.dailyHistory[todayKey] ?? createEmptyDailyLog(todayKey);
        const practicedKeys = prevToday.practicedVerseKeys.includes(verseKey)
          ? prevToday.practicedVerseKeys
          : [...prevToday.practicedVerseKeys, verseKey];

        const nextTodayLog: DailyHifzLog = {
          ...prevToday,
          repetitions: prevToday.repetitions + 1,
          practicedVerseKeys: practicedKeys,
        };

        return {
          ...prev,
          verses: {
            ...prev.verses,
            [verseKey]: nextEntry,
          },
          stats: {
            ...prev.stats,
            totalRepetitions: prev.stats.totalRepetitions + 1,
            streakDays: computeNextStreak(prev.stats, todayKey),
            lastActiveDate: todayKey,
            dailyHistory: pruneDailyHistory({
              ...prev.stats.dailyHistory,
              [todayKey]: nextTodayLog,
            }),
          },
        };
      });
    },
    [],
  );

  const recordSessionCompleted = useCallback(() => {
    const todayKey = getLocalDateKey();
    setState((prev) => {
      const prevToday =
        prev.stats.dailyHistory[todayKey] ?? createEmptyDailyLog(todayKey);
      return {
        ...prev,
        stats: {
          ...prev.stats,
          totalSessionsCompleted: prev.stats.totalSessionsCompleted + 1,
          streakDays: computeNextStreak(prev.stats, todayKey),
          lastActiveDate: todayKey,
          dailyHistory: pruneDailyHistory({
            ...prev.stats.dailyHistory,
            [todayKey]: {
              ...prevToday,
              sessionsCompleted: prevToday.sessionsCompleted + 1,
            },
          }),
        },
      };
    });
  }, []);

  const updateDailyGoal = useCallback((patch: Partial<DailyHifzGoalConfig>) => {
    setState((prev) => ({
      ...prev,
      dailyGoal: {
        versesPerDay:
          patch.versesPerDay !== undefined
            ? Math.max(1, Math.min(200, Math.floor(patch.versesPerDay)))
            : prev.dailyGoal.versesPerDay,
        repetitionsPerDay:
          patch.repetitionsPerDay !== undefined
            ? Math.max(1, Math.min(999, Math.floor(patch.repetitionsPerDay)))
            : prev.dailyGoal.repetitionsPerDay,
      },
    }));
  }, []);

  const saveGoalTarget = useCallback(
    (surahId: number, startVerse: number, endVerse: number): string => {
      const start = Math.max(1, startVerse);
      const end = Math.max(start, endVerse);
      const now = Date.now();
      let resolvedId = `target:${surahId}:${start}-${end}:${now}`;

      setState((prev) => {
        const existing = prev.targets.find(
          (t) =>
            t.surahId === surahId && t.startVerse === start && t.endVerse === end,
        );
        if (existing) {
          resolvedId = existing.id;
          return {
            ...prev,
            activeTargetId: existing.id,
          };
        }
        const nextTarget: HifzGoalTarget = {
          id: resolvedId,
          surahId,
          startVerse: start,
          endVerse: end,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          targets: [nextTarget, ...prev.targets],
          activeTargetId: resolvedId,
        };
      });

      return resolvedId;
    },
    [],
  );

  // Add a single Mushaf verse into an active Hifz goal (or create/expand one for that surah)
  const addVerseToGoal = useCallback(
    (
      surahId: number,
      verseNumber: number,
    ): 'created' | 'expanded' | 'already_in_goal' => {
      const now = Date.now();
      let outcome: 'created' | 'expanded' | 'already_in_goal' = 'created';

      setState((prev) => {
        const activeTarget = prev.targets.find((t) => t.id === prev.activeTargetId);
        const sameSurahTarget =
          activeTarget?.surahId === surahId
            ? activeTarget
            : prev.targets.find((t) => t.surahId === surahId);

        if (sameSurahTarget) {
          if (
            verseNumber >= sameSurahTarget.startVerse &&
            verseNumber <= sameSurahTarget.endVerse
          ) {
            outcome = 'already_in_goal';
            return {
              ...prev,
              activeTargetId: sameSurahTarget.id,
            };
          }
          outcome = 'expanded';
          const updatedTarget: HifzGoalTarget = {
            ...sameSurahTarget,
            startVerse: Math.min(sameSurahTarget.startVerse, verseNumber),
            endVerse: Math.max(sameSurahTarget.endVerse, verseNumber),
            updatedAt: now,
          };
          return {
            ...prev,
            targets: prev.targets.map((t) =>
              t.id === sameSurahTarget.id ? updatedTarget : t,
            ),
            activeTargetId: sameSurahTarget.id,
          };
        }

        outcome = 'created';
        const newId = `target:${surahId}:${verseNumber}-${verseNumber}:${now}`;
        const created: HifzGoalTarget = {
          id: newId,
          surahId,
          startVerse: verseNumber,
          endVerse: verseNumber,
          createdAt: now,
          updatedAt: now,
        };
        return {
          ...prev,
          targets: [created, ...prev.targets],
          activeTargetId: newId,
        };
      });

      return outcome;
    },
    [],
  );

  const removeGoalTarget = useCallback((targetId: string) => {
    setState((prev) => {
      const remaining = prev.targets.filter((t) => t.id !== targetId);
      return {
        ...prev,
        targets: remaining,
        activeTargetId:
          prev.activeTargetId === targetId ? (remaining[0]?.id ?? null) : prev.activeTargetId,
      };
    });
  }, []);

  const setActiveTarget = useCallback((targetId: string | null) => {
    setState((prev) => ({
      ...prev,
      activeTargetId: targetId,
    }));
  }, []);

  // Derived summaries
  const totalQuranVerses = useMemo(() => {
    if (surahs.length === 0) return 6236;
    return surahs.reduce((sum, s) => sum + s.verses_count, 0);
  }, [surahs]);

  const surahSummaries = useMemo(() => {
    const map: Record<number, SurahHifzSummary> = {};
    for (const s of surahs) {
      map[s.id] = {
        surahId: s.id,
        totalVerses: s.verses_count,
        mastered: 0,
        inProgress: 0,
        toReview: 0,
        repetitions: 0,
        percent: 0,
      };
    }

    for (const entry of Object.values(state.verses)) {
      const bucket = map[entry.surahId] ?? {
        surahId: entry.surahId,
        totalVerses: 1,
        mastered: 0,
        inProgress: 0,
        toReview: 0,
        repetitions: 0,
        percent: 0,
      };
      if (entry.status === 'mastered') bucket.mastered += 1;
      else if (entry.status === 'in_progress') bucket.inProgress += 1;
      else if (entry.status === 'to_review') bucket.toReview += 1;
      bucket.repetitions += entry.repetitions;
      map[entry.surahId] = bucket;
    }

    for (const key of Object.keys(map)) {
      const id = Number(key);
      const b = map[id];
      b.percent =
        b.totalVerses > 0 ? Math.round((b.mastered / b.totalVerses) * 100) : 0;
    }

    return map;
  }, [state.verses, surahs]);

  const globalSummary = useMemo(() => {
    let mastered = 0;
    let inProgress = 0;
    let toReview = 0;
    for (const entry of Object.values(state.verses)) {
      if (entry.status === 'mastered') mastered += 1;
      else if (entry.status === 'in_progress') inProgress += 1;
      else if (entry.status === 'to_review') toReview += 1;
    }
    const percent =
      totalQuranVerses > 0
        ? Number(((mastered / totalQuranVerses) * 100).toFixed(1))
        : 0;
    return {
      mastered,
      inProgress,
      toReview,
      totalVerses: totalQuranVerses,
      percent,
    };
  }, [state.verses, totalQuranVerses]);

  const reviewVerses = useMemo(() => {
    return Object.values(state.verses)
      .filter((v) => v.status === 'to_review')
      .sort((a, b) => {
        if (a.surahId !== b.surahId) return a.surahId - b.surahId;
        return a.verseNumber - b.verseNumber;
      });
  }, [state.verses]);

  const todayKey = getLocalDateKey();
  const todayLog = state.stats.dailyHistory[todayKey] ?? createEmptyDailyLog(todayKey);

  const effectiveStreak = useMemo(() => {
    if (
      state.stats.lastActiveDate === todayKey ||
      state.stats.lastActiveDate === getYesterdayDateKey()
    ) {
      return state.stats.streakDays;
    }
    return 0;
  }, [state.stats.lastActiveDate, state.stats.streakDays, todayKey]);

  const getTargetProgress = useCallback(
    (target: HifzGoalTarget) => {
      const total = Math.max(1, target.endVerse - target.startVerse + 1);
      let mastered = 0;
      let inProgress = 0;
      let toReview = 0;
      for (let v = target.startVerse; v <= target.endVerse; v++) {
        const entry = state.verses[`${target.surahId}:${v}`];
        if (!entry) continue;
        if (entry.status === 'mastered') mastered += 1;
        else if (entry.status === 'in_progress') inProgress += 1;
        else if (entry.status === 'to_review') toReview += 1;
      }
      return {
        total,
        mastered,
        inProgress,
        toReview,
        remaining: Math.max(0, total - mastered),
        percent: Math.round((mastered / total) * 100),
      };
    },
    [state.verses],
  );

  return {
    versesMap: state.verses,
    targets: state.targets,
    activeTargetId: state.activeTargetId,
    dailyGoal: state.dailyGoal,
    stats: state.stats,
    effectiveStreak,
    todayLog,
    globalSummary,
    surahSummaries,
    reviewVerses,
    offlinePagesCount,
    setVerseStatus,
    recordPracticeRepetition,
    recordSessionCompleted,
    updateDailyGoal,
    saveGoalTarget,
    addVerseToGoal,
    removeGoalTarget,
    setActiveTarget,
    getTargetProgress,
    refreshOfflinePagesCount,
    cacheSurahForOffline,
  };
}
