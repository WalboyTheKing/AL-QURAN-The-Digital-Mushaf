export type VerseMemorizationStatus = 'mastered' | 'in_progress' | 'to_review';

export interface VerseHifzEntry {
  verseKey: string;
  surahId: number;
  verseNumber: number;
  status: VerseMemorizationStatus;
  repetitions: number;
  lastPracticedAt?: number;
  masteredAt?: number;
  reviewedAt?: number;
}

export interface HifzGoalTarget {
  id: string;
  surahId: number;
  startVerse: number;
  endVerse: number;
  createdAt: number;
  updatedAt: number;
}

export interface DailyHifzGoalConfig {
  versesPerDay: number;
  repetitionsPerDay: number;
}

export interface DailyHifzLog {
  date: string; // YYYY-MM-DD (local time)
  repetitions: number;
  versesMastered: number;
  masteredVerseKeys: string[];
  practicedVerseKeys: string[];
  sessionsCompleted: number;
}

export interface HifzStats {
  totalRepetitions: number;
  totalSessionsCompleted: number;
  streakDays: number;
  lastActiveDate: string | null;
  dailyHistory: Record<string, DailyHifzLog>;
}

export interface HifzTrackerState {
  verses: Record<string, VerseHifzEntry>;
  targets: HifzGoalTarget[];
  activeTargetId: string | null;
  dailyGoal: DailyHifzGoalConfig;
  stats: HifzStats;
}

export interface SurahHifzSummary {
  surahId: number;
  totalVerses: number;
  mastered: number;
  inProgress: number;
  toReview: number;
  repetitions: number;
  percent: number;
}
