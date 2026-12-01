import { useCallback, useEffect, useRef, useState } from 'react';
import {
  type ChapterVerseMeta,
  DEFAULT_MISHARY_RECITER,
  getAvailableReciters,
  getChapterAudio,
  getChapterVerseMeta,
  getPerVerseAudioUrl,
  invalidateChapterAudioCache,
  removeCustomReciter as removeStoredCustomReciter,
  saveCustomReciter as saveStoredCustomReciter,
} from '../services/audioService';
import {
  resolveOfflineOrRemoteAudioUrl,
  resolveOfflineOrRemoteVerseAudioUrl,
} from '../services/offlineAudioStorage';
import { findVerseTimestampByKey, getAdjacentVerseKey } from '../services/synchronizationService';
import {
  type ChapterAudioData,
  type HifzConfig,
  type HifzSessionState,
  normalizeRepeatCount,
  type PauseDelaySeconds,
  type RangeRepeatStrategy,
  type ReciterInfo,
  type RepeatCountOption,
  type RepeatMode,
  type SavedHifzProgress,
} from '../types/audio';
import type { Surah } from '../types/quran';
import { parseVerseKey } from '../utils/quranPagination';
import { useVerseSynchronization } from './useVerseSynchronization';

const HIFZ_STORAGE_KEY = 'mushaf_hifz_session_v1';
const AUDIO_PREFS_STORAGE_KEY = 'mushaf_audio_prefs_v1';

interface StoredAudioPrefs {
  reciterId: string;
  volume: number;
  isMuted: boolean;
  playbackRate: number;
  continuousPlay: boolean;
}

const DEFAULT_AUDIO_PREFS: StoredAudioPrefs = {
  reciterId: 'qdc:7',
  volume: 0.9,
  isMuted: false,
  playbackRate: 1,
  continuousPlay: true,
};

function readAudioPrefs(): StoredAudioPrefs {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_AUDIO_PREFS;
    const parsed = JSON.parse(raw) as Partial<StoredAudioPrefs>;
    const vol = Number(parsed.volume);
    const rate = Number(parsed.playbackRate);
    return {
      reciterId:
        typeof parsed.reciterId === 'string' && parsed.reciterId.trim()
          ? parsed.reciterId
          : DEFAULT_AUDIO_PREFS.reciterId,
      volume: Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : DEFAULT_AUDIO_PREFS.volume,
      isMuted:
        typeof parsed.isMuted === 'boolean' ? parsed.isMuted : DEFAULT_AUDIO_PREFS.isMuted,
      playbackRate:
        Number.isFinite(rate) && rate >= 0.5 && rate <= 2
          ? rate
          : DEFAULT_AUDIO_PREFS.playbackRate,
      continuousPlay:
        typeof parsed.continuousPlay === 'boolean'
          ? parsed.continuousPlay
          : DEFAULT_AUDIO_PREFS.continuousPlay,
    };
  } catch {
    return DEFAULT_AUDIO_PREFS;
  }
}

function saveAudioPrefs(patch: Partial<StoredAudioPrefs>): void {
  try {
    const current = readAudioPrefs();
    localStorage.setItem(
      AUDIO_PREFS_STORAGE_KEY,
      JSON.stringify({ ...current, ...patch }),
    );
  } catch {
    // Ignore storage quota errors
  }
}

const DEFAULT_HIFZ_CONFIG: HifzConfig = {
  surahId: 1,
  startVerse: 1,
  endVerse: 7,
  reciterId: 'qdc:7',
  repeatCount: 5,
  pauseSeconds: 0,
  strategy: 'individual',
  afterSingleVerseAction: 'stop',
};

function readSavedHifz(): SavedHifzProgress | null {
  try {
    const raw = localStorage.getItem(HIFZ_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SavedHifzProgress;
  } catch {
    return null;
  }
}

interface UseAudioPlayerArgs {
  surahsById?: Record<number, Surah>;
  onVersePageRequest?: (pageNumber: number, verseKey: string) => void;
  onVerseRepetitionCompleted?: (surahId: number, verseNumber: number) => void;
  onHifzSessionCompleted?: () => void;
}

export function useAudioPlayer({
  surahsById,
  onVersePageRequest,
  onVerseRepetitionCompleted,
  onHifzSessionCompleted,
}: UseAudioPlayerArgs) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const [reciters, setReciters] = useState<ReciterInfo[]>([]);
  const [recitersLoading, setRecitersLoading] = useState(true);
  const [activeReciter, setActiveReciter] = useState<ReciterInfo | null>(
    DEFAULT_MISHARY_RECITER,
  );

  const [activeSurahId, setActiveSurahId] = useState<number>(1);
  const [chapterAudio, setChapterAudio] = useState<ChapterAudioData | null>(null);
  const [chapterVersesMeta, setChapterVersesMeta] = useState<ChapterVerseMeta[]>([]);
  const [perVerseActiveKey, setPerVerseActiveKey] = useState<string | null>(null);
  const [lockedVerseKey, setLockedVerseKey] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [hasActiveTrack, setHasActiveTrack] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(() => readAudioPrefs().volume);
  const [isMuted, setIsMuted] = useState(() => readAudioPrefs().isMuted);
  const [playbackRate, setPlaybackRateState] = useState(() => readAudioPrefs().playbackRate);

  const [repeatMode, setRepeatMode] = useState<RepeatMode>('none');
  const [continuousPlay, setContinuousPlayState] = useState(() => readAudioPrefs().continuousPlay);

  const [savedHifz, setSavedHifz] = useState<SavedHifzProgress | null>(() => readSavedHifz());

  const [hifzConfig, setHifzConfig] = useState<HifzConfig>(() => {
    const prefs = readAudioPrefs();
    return {
      ...DEFAULT_HIFZ_CONFIG,
      reciterId: prefs.reciterId,
      ...(readSavedHifz()?.config ?? {}),
    };
  });

  const [hifzSession, setHifzSession] = useState<HifzSessionState>(() => {
    const saved = readSavedHifz();
    const cfg = { ...DEFAULT_HIFZ_CONFIG, ...(saved?.config ?? {}) };
    return {
      status: 'idle',
      mode: 'hifz',
      surahId: cfg.surahId,
      startVerse: cfg.startVerse,
      endVerse: cfg.endVerse,
      currentVerseNumber: saved?.currentVerseNumber ?? cfg.startVerse,
      currentRepetition: saved?.currentRepetition ?? 1,
      repeatCount: cfg.repeatCount,
      pauseSeconds: cfg.pauseSeconds,
      strategy: cfg.strategy,
      pauseRemainingSec: 0,
    };
  });

  const sync = useVerseSynchronization({
    audioRef,
    isPlaying,
    chapterAudio,
    activeReciter,
    perVerseActiveKey,
    lockedVerseKey,
  });

  // Refs to avoid stale closures and race conditions
  const activeReciterRef = useRef(activeReciter);
  activeReciterRef.current = activeReciter;
  const activeSurahIdRef = useRef(activeSurahId);
  activeSurahIdRef.current = activeSurahId;
  const chapterAudioRef = useRef(chapterAudio);
  chapterAudioRef.current = chapterAudio;
  const chapterMetaRef = useRef(chapterVersesMeta);
  chapterMetaRef.current = chapterVersesMeta;
  const repeatModeRef = useRef(repeatMode);
  repeatModeRef.current = repeatMode;
  const continuousPlayRef = useRef(continuousPlay);
  continuousPlayRef.current = continuousPlay;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const hifzConfigRef = useRef(hifzConfig);
  hifzConfigRef.current = hifzConfig;
  const hifzSessionRef = useRef(hifzSession);
  hifzSessionRef.current = hifzSession;
  const syncVerseKeyRef = useRef(sync.activeVerseKey);
  syncVerseKeyRef.current = sync.activeVerseKey;
  const onVersePageRequestRef = useRef(onVersePageRequest);
  onVersePageRequestRef.current = onVersePageRequest;
  const onVerseRepetitionCompletedRef = useRef(onVerseRepetitionCompleted);
  onVerseRepetitionCompletedRef.current = onVerseRepetitionCompleted;
  const onHifzSessionCompletedRef = useRef(onHifzSessionCompleted);
  onHifzSessionCompletedRef.current = onHifzSessionCompleted;
  const lastNotifiedVerseRef = useRef<string | null>(null);

  const loadRequestIdRef = useRef(0);
  const lastObjectUrlRef = useRef<string | null>(null);
  const loadedChapterKeyRef = useRef<string | null>(null);
  const isHandlingVerseEndRef = useRef(false);
  const pauseTimerRef = useRef<number | null>(null);
  const pendingNextStepRef = useRef<{
    surahId: number;
    verseNumber: number;
    repetition: number;
  } | null>(null);

  const revokeLastObjectUrl = useCallback(() => {
    if (lastObjectUrlRef.current) {
      URL.revokeObjectURL(lastObjectUrlRef.current);
      lastObjectUrlRef.current = null;
    }
  }, []);

  const clearPauseTimer = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearInterval(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
  }, []);

  const persistHifzProgress = useCallback(
    (cfg: HifzConfig, verseNumber: number, repetition: number) => {
      const payload: SavedHifzProgress = {
        config: cfg,
        currentVerseNumber: verseNumber,
        currentRepetition: repetition,
        updatedAt: Date.now(),
      };
      setSavedHifz(payload);
      try {
        localStorage.setItem(HIFZ_STORAGE_KEY, JSON.stringify(payload));
      } catch {
        // Ignore storage errors
      }
    },
    [],
  );

  // Initialize persistent HTML5 Audio element once
  useEffect(() => {
    const prefs = readAudioPrefs();
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.volume = prefs.volume;
    audio.muted = prefs.isMuted;
    audio.playbackRate = prefs.playbackRate;
    audioRef.current = audio;

    return () => {
      clearPauseTimer();
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      revokeLastObjectUrl();
      audioRef.current = null;
    };
  }, [clearPauseTimer, revokeLastObjectUrl]);

  // Load reciters list and match saved reciter if any
  useEffect(() => {
    let active = true;
    getAvailableReciters()
      .then((list) => {
        if (!active) return;
        setReciters(list);
        const savedReciterId = readAudioPrefs().reciterId || hifzConfigRef.current.reciterId;
        const preferred =
          list.find((r) => r.id === savedReciterId) ??
          list.find((r) => r.id === 'qdc:7') ??
          list[0] ??
          DEFAULT_MISHARY_RECITER;
        setActiveReciter(preferred);
        if (preferred) {
          setHifzConfig((prev) => ({ ...prev, reciterId: preferred.id }));
        }
      })
      .catch(() => {
        if (active) {
          setActiveReciter((prev) => prev ?? DEFAULT_MISHARY_RECITER);
        }
      })
      .finally(() => {
        if (active) setRecitersLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Notify Mushaf book to auto-flip page whenever active recited verse changes
  useEffect(() => {
    if (!isPlaying && !sync.activeVerseKey && !lockedVerseKey) return;
    const verseKey = lockedVerseKey ?? sync.activeVerseKey;
    if (!verseKey || verseKey === lastNotifiedVerseRef.current) return;
    lastNotifiedVerseRef.current = verseKey;

    const meta = chapterMetaRef.current.find((m) => m.verse_key === verseKey);
    if (meta && onVersePageRequestRef.current) {
      onVersePageRequestRef.current(meta.page_number, verseKey);
    }
  }, [sync.activeVerseKey, isPlaying, lockedVerseKey]);

  const loadAndPlay = useCallback(
    async (
      reciter: ReciterInfo,
      surahId: number,
      targetVerseNumber = 1,
      autoPlay = true,
    ) => {
      const audio = audioRef.current;
      if (!audio) return;

      const reqId = ++loadRequestIdRef.current;
      clearPauseTimer();
      pendingNextStepRef.current = null;
      setLockedVerseKey(null);
      setAudioError(null);
      setIsBuffering(true);
      setActiveSurahId(surahId);
      isHandlingVerseEndRef.current = true;

      // Pause immediately to prevent any audio overlap while switching
      if (!audio.paused) {
        audio.pause();
      }

      try {
        const [metaList, audioData] = await Promise.all([
          getChapterVerseMeta(surahId),
          getChapterAudio(reciter, surahId),
        ]);

        if (reqId !== loadRequestIdRef.current) return;

        setChapterVersesMeta(metaList);
        setChapterAudio(audioData);

        const clampedVerse = Math.max(
          1,
          Math.min(metaList.length || 1, targetVerseNumber),
        );
        const targetVerseKey = `${surahId}:${clampedVerse}`;

        const playbackMode =
          reciter.playbackMode ??
          (reciter.provider === 'qurancom' ? 'chapter_segments' : 'per_verse');

        if (playbackMode === 'chapter_segments' || playbackMode === 'full_surah') {
          const ts =
            playbackMode === 'chapter_segments'
              ? findVerseTimestampByKey(audioData, targetVerseKey)
              : null;
          const startSec = ts ? ts.timestamp_from / 1000 : 0;
          const logicalKey = `${reciter.id}:${surahId}`;

          if (playbackMode === 'full_surah') {
            setPerVerseActiveKey(null);
          }

          const applySeekAndPlay = () => {
            if (reqId !== loadRequestIdRef.current) return;
            audio.currentTime = startSec;
            audio.playbackRate = playbackRateRef.current;
            isHandlingVerseEndRef.current = false;
            setHasActiveTrack(true);
            if (autoPlay) {
              void audio.play().catch(() => {
                setIsPlaying(false);
                setIsBuffering(false);
              });
            } else {
              setIsBuffering(false);
            }
          };

          if (
            loadedChapterKeyRef.current !== logicalKey ||
            !audio.src ||
            Boolean(audio.error)
          ) {
            const resolved = await resolveOfflineOrRemoteAudioUrl(
              reciter.id,
              surahId,
              audioData.audioUrl,
            );
            if (reqId !== loadRequestIdRef.current) {
              if (resolved.isObjectUrl) URL.revokeObjectURL(resolved.url);
              return;
            }
            revokeLastObjectUrl();
            if (resolved.isObjectUrl) {
              lastObjectUrlRef.current = resolved.url;
            }
            loadedChapterKeyRef.current = logicalKey;
            let settled = false;
            const onLoaded = () => {
              if (settled) return;
              settled = true;
              audio.removeEventListener('loadedmetadata', onLoaded);
              audio.removeEventListener('canplay', onLoaded);
              applySeekAndPlay();
            };
            audio.addEventListener('loadedmetadata', onLoaded);
            audio.addEventListener('canplay', onLoaded);
            audio.src = resolved.url;
            audio.load();
            if (audio.readyState >= 1) {
              onLoaded();
            }
          } else if (audio.readyState >= 1) {
            applySeekAndPlay();
          } else {
            let settled = false;
            const onLoaded = () => {
              if (settled) return;
              settled = true;
              audio.removeEventListener('loadedmetadata', onLoaded);
              audio.removeEventListener('canplay', onLoaded);
              applySeekAndPlay();
            };
            audio.addEventListener('loadedmetadata', onLoaded);
            audio.addEventListener('canplay', onLoaded);
          }
        } else {
          const verseMeta =
            metaList.find((m) => m.verse_number === clampedVerse) ?? metaList[0];
          if (!verseMeta || !reciter.editionIdentifier) {
            throw new Error('Verset audio introuvable.');
          }
          setPerVerseActiveKey(verseMeta.verse_key);
          const remoteUrl = getPerVerseAudioUrl(reciter.editionIdentifier, verseMeta.id);
          const resolved = await resolveOfflineOrRemoteVerseAudioUrl(
            reciter.editionIdentifier,
            verseMeta.id,
            remoteUrl,
          );
          if (reqId !== loadRequestIdRef.current) {
            if (resolved.isObjectUrl) URL.revokeObjectURL(resolved.url);
            return;
          }
          revokeLastObjectUrl();
          if (resolved.isObjectUrl) {
            lastObjectUrlRef.current = resolved.url;
          }
          loadedChapterKeyRef.current = null;
          audio.src = resolved.url;
          audio.load();
          audio.playbackRate = playbackRateRef.current;
          isHandlingVerseEndRef.current = false;
          setHasActiveTrack(true);
          if (autoPlay) {
            void audio.play().catch(() => {
              setIsPlaying(false);
              setIsBuffering(false);
            });
          } else {
            setIsBuffering(false);
          }
        }

        const targetMeta = metaList.find((m) => m.verse_key === targetVerseKey);
        if (targetMeta && onVersePageRequestRef.current && autoPlay) {
          lastNotifiedVerseRef.current = targetVerseKey;
          onVersePageRequestRef.current(targetMeta.page_number, targetVerseKey);
        }
      } catch (err) {
        if (reqId !== loadRequestIdRef.current) return;
        isHandlingVerseEndRef.current = false;
        const message =
          err instanceof Error ? err.message : 'Erreur lors du chargement audio.';
        setAudioError(message);
        setIsPlaying(false);
        setIsBuffering(false);
      }
    },
    [clearPauseTimer, revokeLastObjectUrl],
  );

  // Execute transition to a specific verse & repetition (used both immediately and after pause timer)
  const executeVerseTransition = useCallback(
    (surahId: number, verseNumber: number, repetition: number) => {
      const reciter = activeReciterRef.current;
      const audio = audioRef.current;
      if (!reciter || !audio) return;

      setLockedVerseKey(null);
      pendingNextStepRef.current = null;

      setHifzSession((prev) => ({
        ...prev,
        status: 'playing',
        surahId,
        currentVerseNumber: verseNumber,
        currentRepetition: repetition,
        pauseRemainingSec: 0,
      }));
      persistHifzProgress(hifzConfigRef.current, verseNumber, repetition);

      if (
        reciter.provider === 'qurancom' &&
        activeSurahIdRef.current === surahId &&
        chapterAudioRef.current &&
        loadedChapterKeyRef.current === `${reciter.id}:${surahId}` &&
        audio.readyState >= 1
      ) {
        const ts = findVerseTimestampByKey(
          chapterAudioRef.current,
          `${surahId}:${verseNumber}`,
        );
        if (ts) {
          isHandlingVerseEndRef.current = true;
          audio.currentTime = ts.timestamp_from / 1000;
          audio.playbackRate = playbackRateRef.current;
          const onSeeked = () => {
            audio.removeEventListener('seeked', onSeeked);
            isHandlingVerseEndRef.current = false;
          };
          audio.addEventListener('seeked', onSeeked);
          // Safety fallback in case seeked fires synchronously or already at target
          window.setTimeout(() => {
            isHandlingVerseEndRef.current = false;
          }, 120);

          if (audio.paused) {
            void audio.play().catch(() => {
              setIsPlaying(false);
            });
          }
          const meta = chapterMetaRef.current.find(
            (m) => m.verse_key === `${surahId}:${verseNumber}`,
          );
          if (meta && onVersePageRequestRef.current) {
            lastNotifiedVerseRef.current = meta.verse_key;
            onVersePageRequestRef.current(meta.page_number, meta.verse_key);
          }
          return;
        }
      }

      void loadAndPlay(reciter, surahId, verseNumber, true);
    },
    [loadAndPlay, persistHifzProgress],
  );

  // Core handler invoked strictly at the REAL end of a verse's audio playback
  const handleRealVerseFinished = useCallback(
    (finishedVerseNumber: number) => {
      if (isHandlingVerseEndRef.current) return;
      isHandlingVerseEndRef.current = true;

      const audio = audioRef.current;
      const mode = repeatModeRef.current;
      const session = hifzSessionRef.current;
      const cfg = hifzConfigRef.current;
      const surahId = activeSurahIdRef.current;
      const totalVerses = chapterMetaRef.current.length || 1;

      if (mode === 'none' && session.status !== 'playing') {
        isHandlingVerseEndRef.current = false;
        return;
      }

      // Record genuine completed repetition (strictly separate from memorization mastery)
      onVerseRepetitionCompletedRef.current?.(surahId, finishedVerseNumber);

      const limit = cfg.repeatCount; // 0 = unlimited
      const currentRep = session.currentRepetition;
      const pauseSec = cfg.pauseSeconds;

      let nextStep: { surahId: number; verseNumber: number; repetition: number } | null = null;

      if (mode === 'verse') {
        if (limit === 0 || currentRep < limit) {
          nextStep = {
            surahId,
            verseNumber: finishedVerseNumber,
            repetition: currentRep + 1,
          };
        } else if (
          cfg.afterSingleVerseAction === 'next' &&
          finishedVerseNumber < totalVerses
        ) {
          nextStep = {
            surahId,
            verseNumber: finishedVerseNumber + 1,
            repetition: 1,
          };
        }
      } else if (mode === 'range') {
        const startV = Math.max(1, Math.min(totalVerses, cfg.startVerse));
        const endV = Math.max(startV, Math.min(totalVerses, cfg.endVerse));

        if (cfg.strategy === 'individual') {
          if (limit === 0 || currentRep < limit) {
            nextStep = {
              surahId,
              verseNumber: finishedVerseNumber,
              repetition: currentRep + 1,
            };
          } else if (finishedVerseNumber < endV) {
            nextStep = {
              surahId,
              verseNumber: finishedVerseNumber + 1,
              repetition: 1,
            };
          }
        } else {
          // Sequence mode: read startV..endV in order, then repeat sequence
          if (finishedVerseNumber < endV) {
            nextStep = {
              surahId,
              verseNumber: finishedVerseNumber + 1,
              repetition: currentRep,
            };
          } else if (limit === 0 || currentRep < limit) {
            nextStep = {
              surahId,
              verseNumber: startV,
              repetition: currentRep + 1,
            };
          }
        }
      }

      if (!nextStep) {
        // Repetition target reached -> complete session cleanly
        if (audio && !audio.paused) {
          audio.pause();
        }
        setLockedVerseKey(null);
        setIsPlaying(false);
        setHifzSession((prev) => ({
          ...prev,
          status: 'completed',
          pauseRemainingSec: 0,
        }));
        onHifzSessionCompletedRef.current?.();
        isHandlingVerseEndRef.current = false;
        return;
      }

      if (pauseSec > 0) {
        if (audio && !audio.paused) {
          audio.pause();
        }
        setLockedVerseKey(`${surahId}:${finishedVerseNumber}`);
        pendingNextStepRef.current = nextStep;
        const endTime = Date.now() + pauseSec * 1000;

        setHifzSession((prev) => ({
          ...prev,
          status: 'pausing_between',
          pauseRemainingSec: pauseSec,
        }));

        clearPauseTimer();
        pauseTimerRef.current = window.setInterval(() => {
          const remainingMs = endTime - Date.now();
          if (remainingMs <= 0) {
            clearPauseTimer();
            const pending = pendingNextStepRef.current;
            isHandlingVerseEndRef.current = false;
            if (pending) {
              executeVerseTransition(
                pending.surahId,
                pending.verseNumber,
                pending.repetition,
              );
            }
          } else {
            const ceilSec = Math.ceil(remainingMs / 1000);
            setHifzSession((prev) =>
              prev.pauseRemainingSec === ceilSec
                ? prev
                : { ...prev, pauseRemainingSec: ceilSec },
            );
          }
        }, 200);
      } else {
        isHandlingVerseEndRef.current = false;
        executeVerseTransition(
          nextStep.surahId,
          nextStep.verseNumber,
          nextStep.repetition,
        );
      }
    },
    [clearPauseTimer, executeVerseTransition],
  );

  // High-precision rAF end-of-verse boundary monitor for Quran.com chapter audio
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !isPlaying) return;
    if (activeReciter?.provider !== 'qurancom' || !chapterAudio) return;
    if (repeatMode === 'none') return;

    let rafId = 0;
    const checkBoundary = () => {
      if (!audio.paused && !isHandlingVerseEndRef.current) {
        const session = hifzSessionRef.current;
        const surahId = activeSurahIdRef.current;
        const targetKey =
          session.status === 'playing'
            ? `${surahId}:${session.currentVerseNumber}`
            : syncVerseKeyRef.current;

        if (targetKey) {
          const ts = findVerseTimestampByKey(chapterAudio, targetKey);
          const currentMs = audio.currentTime * 1000;
          // Ensure playback genuinely reached the end of this verse (past start + 80ms)
          if (
            ts &&
            currentMs >= ts.timestamp_to - 35 &&
            currentMs > ts.timestamp_from + 80
          ) {
            const { verseNumber } = parseVerseKey(targetKey);
            handleRealVerseFinished(verseNumber);
            return;
          }
        }
      }
      rafId = requestAnimationFrame(checkBoundary);
    };

    rafId = requestAnimationFrame(checkBoundary);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeReciter, chapterAudio, repeatMode, handleRealVerseFinished]);

  // HTML5 Audio event listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onPlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const onPause = () => {
      setIsPlaying(false);
    };
    const onWaiting = () => setIsBuffering(true);
    const onPlaying = () => setIsBuffering(false);
    const onLoadedMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      setIsBuffering(false);
    };
    const onError = () => {
      loadedChapterKeyRef.current = null;
      setHasActiveTrack(false);
      setAudioError('Flux audio momentanément indisponible. Vérifiez votre connexion.');
      setIsPlaying(false);
      setIsBuffering(false);
      isHandlingVerseEndRef.current = false;
    };

    const onTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);

      // Update currentVerseNumber passively during free range playback or normal playback
      const reciter = activeReciterRef.current;
      const mode = repeatModeRef.current;
      if (reciter?.provider === 'qurancom' && mode !== 'none') {
        const data = chapterAudioRef.current;
        const session = hifzSessionRef.current;
        const surahId = activeSurahIdRef.current;
        const targetKey =
          session.status === 'playing'
            ? `${surahId}:${session.currentVerseNumber}`
            : syncVerseKeyRef.current;
        if (data && targetKey && !audio.paused && !isHandlingVerseEndRef.current) {
          const ts = findVerseTimestampByKey(data, targetKey);
          const currentMs = audio.currentTime * 1000;
          if (
            ts &&
            currentMs >= ts.timestamp_to - 35 &&
            currentMs > ts.timestamp_from + 80
          ) {
            handleRealVerseFinished(parseVerseKey(targetKey).verseNumber);
          }
        }
      }
    };

    const onEnded = () => {
      const reciter = activeReciterRef.current;
      const surahId = activeSurahIdRef.current;
      const mode = repeatModeRef.current;
      const session = hifzSessionRef.current;

      if (mode !== 'none') {
        const currentKey =
          session.status === 'playing'
            ? `${surahId}:${session.currentVerseNumber}`
            : syncVerseKeyRef.current ?? `${surahId}:1`;
        const { verseNumber } = parseVerseKey(currentKey);
        handleRealVerseFinished(verseNumber);
        return;
      }

      if (
        reciter?.provider === 'islamicnetwork' &&
        reciter.playbackMode !== 'full_surah'
      ) {
        const currentKey = syncVerseKeyRef.current ?? `${surahId}:1`;
        const { verseNumber } = parseVerseKey(currentKey);
        const metaList = chapterMetaRef.current;
        if (verseNumber < metaList.length) {
          void loadAndPlay(reciter, surahId, verseNumber + 1, true);
          return;
        }
      }

      if (continuousPlayRef.current && reciter && surahId < 114) {
        void loadAndPlay(reciter, surahId + 1, 1, true);
      } else {
        setIsPlaying(false);
      }
    };

    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [loadAndPlay, handleRealVerseFinished]);

  const playFromVerse = useCallback(
    (surahId: number, verseNumber = 1) => {
      const reciter = activeReciterRef.current;
      if (!reciter) return;
      clearPauseTimer();
      pendingNextStepRef.current = null;
      isHandlingVerseEndRef.current = false;

      if (repeatModeRef.current === 'verse') {
        setHifzSession((prev) => ({
          ...prev,
          status: 'playing',
          mode: 'verse',
          surahId,
          startVerse: verseNumber,
          endVerse: verseNumber,
          currentVerseNumber: verseNumber,
          currentRepetition: 1,
          pauseRemainingSec: 0,
        }));
      } else if (repeatModeRef.current === 'range') {
        const cfg = hifzConfigRef.current;
        if (
          surahId !== cfg.surahId ||
          verseNumber < cfg.startVerse ||
          verseNumber > cfg.endVerse
        ) {
          repeatModeRef.current = 'none';
          setRepeatMode('none');
          setHifzSession((prev) => ({
            ...prev,
            status: 'idle',
            pauseRemainingSec: 0,
          }));
        } else {
          setHifzSession((prev) => ({
            ...prev,
            status: 'playing',
            surahId,
            currentVerseNumber: verseNumber,
            currentRepetition: 1,
            pauseRemainingSec: 0,
          }));
        }
      }

      void loadAndPlay(reciter, surahId, verseNumber, true);
    },
    [clearPauseTimer, loadAndPlay],
  );

  // Start or restart a dedicated Hifz / Repeat session
  const startHifzSession = useCallback(
    (overrideConfig?: Partial<HifzConfig>, resumeFromVerse?: number, resumeRep?: number) => {
      const merged: HifzConfig = {
        ...hifzConfigRef.current,
        ...overrideConfig,
      };
      const startV = Math.max(1, merged.startVerse);
      const endV = Math.max(startV, merged.endVerse);
      merged.startVerse = startV;
      merged.endVerse = endV;

      const targetReciter =
        reciters.find((r) => r.id === merged.reciterId) ?? activeReciterRef.current;
      if (!targetReciter) return;

      if (targetReciter.id !== activeReciterRef.current?.id) {
        setActiveReciter(targetReciter);
      }

      const initialVerse =
        resumeFromVerse && resumeFromVerse >= startV && resumeFromVerse <= endV
          ? resumeFromVerse
          : startV;
      const initialRep = resumeRep && resumeRep >= 1 ? resumeRep : 1;

      setHifzConfig(merged);
      setRepeatMode('range');
      setHifzSession({
        status: 'playing',
        mode: 'hifz',
        surahId: merged.surahId,
        startVerse: startV,
        endVerse: endV,
        currentVerseNumber: initialVerse,
        currentRepetition: initialRep,
        repeatCount: merged.repeatCount,
        pauseSeconds: merged.pauseSeconds,
        strategy: merged.strategy,
        pauseRemainingSec: 0,
      });
      persistHifzProgress(merged, initialVerse, initialRep);

      void loadAndPlay(targetReciter, merged.surahId, initialVerse, true);
    },
    [loadAndPlay, persistHifzProgress, reciters],
  );

  // Configure repeat from the quick Repeat popover (either single verse or range)
  const applyRepeatMode = useCallback(
    (
      nextMode: RepeatMode,
      options?: {
        repeatCount?: RepeatCountOption;
        pauseSeconds?: PauseDelaySeconds;
        strategy?: RangeRepeatStrategy;
        surahId?: number;
        startVerse?: number;
        endVerse?: number;
        afterSingleVerseAction?: 'stop' | 'next';
      },
    ) => {
      const currentKey = syncVerseKeyRef.current;
      const parsed = currentKey
        ? parseVerseKey(currentKey)
        : { surahId: activeSurahIdRef.current, verseNumber: 1 };

      const updatedCfg: HifzConfig = {
        ...hifzConfigRef.current,
        surahId: options?.surahId ?? parsed.surahId,
        startVerse:
          options?.startVerse ??
          (nextMode === 'verse' ? parsed.verseNumber : hifzConfigRef.current.startVerse),
        endVerse:
          options?.endVerse ??
          (nextMode === 'verse' ? parsed.verseNumber : hifzConfigRef.current.endVerse),
        repeatCount:
          options?.repeatCount !== undefined
            ? normalizeRepeatCount(options.repeatCount)
            : hifzConfigRef.current.repeatCount,
        pauseSeconds: options?.pauseSeconds ?? hifzConfigRef.current.pauseSeconds,
        strategy: options?.strategy ?? hifzConfigRef.current.strategy,
        afterSingleVerseAction:
          options?.afterSingleVerseAction ?? hifzConfigRef.current.afterSingleVerseAction,
      };

      hifzConfigRef.current = updatedCfg;
      setHifzConfig(updatedCfg);
      repeatModeRef.current = nextMode;
      setRepeatMode(nextMode);

      if (nextMode === 'none') {
        clearPauseTimer();
        pendingNextStepRef.current = null;
        setLockedVerseKey(null);
        setHifzSession((prev) => ({
          ...prev,
          status: 'idle',
          pauseRemainingSec: 0,
        }));
      } else {
        const activeVerse =
          nextMode === 'verse'
            ? parsed.verseNumber
            : Math.max(
                updatedCfg.startVerse,
                Math.min(updatedCfg.endVerse, hifzSessionRef.current.currentVerseNumber),
              );

        setHifzSession((prev) => ({
          ...prev,
          status: isPlaying ? 'playing' : prev.status === 'pausing_between' ? 'pausing_between' : 'paused',
          mode: nextMode,
          surahId: updatedCfg.surahId,
          startVerse: updatedCfg.startVerse,
          endVerse: updatedCfg.endVerse,
          currentVerseNumber: activeVerse,
          currentRepetition:
            prev.status === 'idle' || prev.status === 'completed' ? 1 : prev.currentRepetition,
          repeatCount: updatedCfg.repeatCount,
          pauseSeconds: updatedCfg.pauseSeconds,
          strategy: updatedCfg.strategy,
        }));
      }
    },
    [clearPauseTimer, isPlaying],
  );

  const updateHifzConfig = useCallback((patch: Partial<HifzConfig>) => {
    setHifzConfig((prev) => {
      const next: HifzConfig = {
        ...prev,
        ...patch,
        repeatCount:
          patch.repeatCount !== undefined
            ? normalizeRepeatCount(patch.repeatCount)
            : prev.repeatCount,
      };
      if (next.endVerse < next.startVerse) {
        next.endVerse = next.startVerse;
      }
      hifzConfigRef.current = next;
      setHifzSession((sess) => ({
        ...sess,
        surahId: next.surahId,
        startVerse: next.startVerse,
        endVerse: next.endVerse,
        repeatCount: next.repeatCount,
        pauseSeconds: next.pauseSeconds,
        strategy: next.strategy,
      }));
      persistHifzProgress(
        next,
        hifzSessionRef.current.currentVerseNumber,
        hifzSessionRef.current.currentRepetition,
      );
      return next;
    });
  }, [persistHifzProgress]);

  const setVerseRepeatGoal = useCallback(
    (count: number | 'infinite') => {
      const normalized = normalizeRepeatCount(count);
      const currentKey = lockedVerseKey ?? syncVerseKeyRef.current;
      const parsed = currentKey
        ? parseVerseKey(currentKey)
        : {
            surahId: activeSurahIdRef.current,
            verseNumber: hifzSessionRef.current.currentVerseNumber || 1,
          };

      const prevCfg = hifzConfigRef.current;
      const wasNone = repeatModeRef.current === 'none';

      const nextCfg: HifzConfig = {
        ...prevCfg,
        surahId: wasNone ? parsed.surahId : prevCfg.surahId,
        startVerse: wasNone ? parsed.verseNumber : prevCfg.startVerse,
        endVerse: wasNone ? parsed.verseNumber : prevCfg.endVerse,
        repeatCount: normalized,
      };

      hifzConfigRef.current = nextCfg;
      setHifzConfig(nextCfg);

      if (wasNone) {
        repeatModeRef.current = 'verse';
        setRepeatMode('verse');
      }

      setHifzSession((prev) => {
        const nextVerse = wasNone ? parsed.verseNumber : prev.currentVerseNumber;
        const nextRep =
          wasNone || prev.status === 'idle' || prev.status === 'completed'
            ? 1
            : prev.currentRepetition;
        const nextStatus =
          prev.status === 'pausing_between'
            ? 'pausing_between'
            : isPlaying
              ? 'playing'
              : 'paused';
        const updated: HifzSessionState = {
          ...prev,
          status: nextStatus,
          mode: wasNone ? 'verse' : prev.mode,
          surahId: wasNone ? parsed.surahId : prev.surahId,
          startVerse: wasNone ? parsed.verseNumber : prev.startVerse,
          endVerse: wasNone ? parsed.verseNumber : prev.endVerse,
          currentVerseNumber: nextVerse,
          currentRepetition: nextRep,
          repeatCount: normalized,
        };
        hifzSessionRef.current = updated;
        persistHifzProgress(nextCfg, nextVerse, nextRep);
        return updated;
      });
    },
    [isPlaying, lockedVerseKey, persistHifzProgress],
  );

  const repeatSpecificVerse = useCallback(
    (surahId: number, verseNumber: number, count: number | 'infinite') => {
      const reciter = activeReciterRef.current;
      if (!reciter) return;

      clearPauseTimer();
      pendingNextStepRef.current = null;
      isHandlingVerseEndRef.current = false;
      setLockedVerseKey(null);

      const normalized = normalizeRepeatCount(count);
      const prevCfg = hifzConfigRef.current;
      const nextCfg: HifzConfig = {
        ...prevCfg,
        surahId,
        startVerse: verseNumber,
        endVerse: verseNumber,
        repeatCount: normalized,
      };

      hifzConfigRef.current = nextCfg;
      setHifzConfig(nextCfg);
      repeatModeRef.current = 'verse';
      setRepeatMode('verse');

      const nextSession: HifzSessionState = {
        status: 'playing',
        mode: 'verse',
        surahId,
        startVerse: verseNumber,
        endVerse: verseNumber,
        currentVerseNumber: verseNumber,
        currentRepetition: 1,
        repeatCount: normalized,
        pauseSeconds: nextCfg.pauseSeconds,
        strategy: nextCfg.strategy,
        pauseRemainingSec: 0,
      };
      hifzSessionRef.current = nextSession;
      setHifzSession(nextSession);
      persistHifzProgress(nextCfg, verseNumber, 1);

      void loadAndPlay(reciter, surahId, verseNumber, true);
    },
    [clearPauseTimer, loadAndPlay, persistHifzProgress],
  );

  const repeatVerseRange = useCallback(
    (
      surahId: number,
      startVerse: number,
      endVerse: number,
      count: number | 'infinite',
      strategy: RangeRepeatStrategy = 'sequence',
    ) => {
      const startV = Math.max(1, Math.min(startVerse, endVerse));
      const endV = Math.max(startV, Math.max(startVerse, endVerse));
      if (startV === endV) {
        repeatSpecificVerse(surahId, startV, count);
        return;
      }

      const reciter = activeReciterRef.current;
      if (!reciter) return;

      clearPauseTimer();
      pendingNextStepRef.current = null;
      isHandlingVerseEndRef.current = false;
      setLockedVerseKey(null);

      const normalized = normalizeRepeatCount(count);
      const prevCfg = hifzConfigRef.current;
      const nextCfg: HifzConfig = {
        ...prevCfg,
        surahId,
        startVerse: startV,
        endVerse: endV,
        repeatCount: normalized,
        strategy,
      };

      hifzConfigRef.current = nextCfg;
      setHifzConfig(nextCfg);
      repeatModeRef.current = 'range';
      setRepeatMode('range');

      const nextSession: HifzSessionState = {
        status: 'playing',
        mode: 'range',
        surahId,
        startVerse: startV,
        endVerse: endV,
        currentVerseNumber: startV,
        currentRepetition: 1,
        repeatCount: normalized,
        pauseSeconds: nextCfg.pauseSeconds,
        strategy,
        pauseRemainingSec: 0,
      };
      hifzSessionRef.current = nextSession;
      setHifzSession(nextSession);
      persistHifzProgress(nextCfg, startV, 1);

      void loadAndPlay(reciter, surahId, startV, true);
    },
    [clearPauseTimer, loadAndPlay, persistHifzProgress, repeatSpecificVerse],
  );

  const pauseSession = useCallback(() => {
    const audio = audioRef.current;
    clearPauseTimer();
    isHandlingVerseEndRef.current = false;
    if (audio && !audio.paused) {
      audio.pause();
    }
    if (repeatModeRef.current !== 'none' || hifzSessionRef.current.status !== 'idle') {
      setHifzSession((prev) => ({
        ...prev,
        status: 'paused',
        pauseRemainingSec: 0,
      }));
    }
  }, [clearPauseTimer]);

  const resumeSession = useCallback(() => {
    const audio = audioRef.current;
    const reciter = activeReciterRef.current;
    if (!audio || !reciter) return;

    // If paused during an inter-repetition wait, execute the pending next repetition immediately
    if (pendingNextStepRef.current) {
      const pending = pendingNextStepRef.current;
      executeVerseTransition(pending.surahId, pending.verseNumber, pending.repetition);
      return;
    }

    if (repeatModeRef.current !== 'none') {
      const sess = hifzSessionRef.current;
      if (sess.status === 'completed') {
        startHifzSession();
        return;
      }
      setHifzSession((prev) => ({ ...prev, status: 'playing', pauseRemainingSec: 0 }));
      if (!audio.src || activeSurahIdRef.current !== sess.surahId) {
        void loadAndPlay(reciter, sess.surahId, sess.currentVerseNumber, true);
        return;
      }
    }

    if (audio.paused && audio.src) {
      void audio.play().catch(() => {
        setAudioError('Lecture impossible, veuillez réessayer.');
      });
    }
  }, [executeVerseTransition, loadAndPlay, startHifzSession]);

  const togglePlayPause = useCallback(
    (fallbackSurahId = 1, fallbackVerseNumber = 1) => {
      const audio = audioRef.current;
      const reciter = activeReciterRef.current;
      if (!audio || !reciter) return;

      if (hifzSessionRef.current.status === 'pausing_between') {
        pauseSession();
        return;
      }

      const expectedLogicalKey = `${reciter.id}:${fallbackSurahId}`;
      const needsFreshLoad =
        !audio.src ||
        Boolean(audio.error) ||
        (!hasActiveTrack && loadedChapterKeyRef.current !== expectedLogicalKey) ||
        (audio.paused && activeSurahIdRef.current !== fallbackSurahId);

      if (needsFreshLoad) {
        if (
          repeatModeRef.current !== 'none' &&
          !audio.src &&
          hifzSessionRef.current.surahId === fallbackSurahId
        ) {
          startHifzSession();
        } else {
          void loadAndPlay(reciter, fallbackSurahId, fallbackVerseNumber, true);
        }
        return;
      }

      if (audio.paused) {
        resumeSession();
      } else {
        pauseSession();
      }
    },
    [hasActiveTrack, loadAndPlay, pauseSession, resumeSession, startHifzSession],
  );

  const stop = useCallback(() => {
    const audio = audioRef.current;
    clearPauseTimer();
    pendingNextStepRef.current = null;
    isHandlingVerseEndRef.current = false;
    setLockedVerseKey(null);
    if (audio) {
      audio.pause();
      audio.currentTime = 0;
    }
    setCurrentTime(0);
    setIsPlaying(false);
    setHasActiveTrack(false);
    setPerVerseActiveKey(null);
    lastNotifiedVerseRef.current = null;
    setHifzSession((prev) => ({
      ...prev,
      status: 'idle',
      currentRepetition: 1,
      pauseRemainingSec: 0,
    }));
  }, [clearPauseTimer]);

  const restartCurrentVerse = useCallback(() => {
    clearPauseTimer();
    pendingNextStepRef.current = null;
    isHandlingVerseEndRef.current = false;
    const sess = hifzSessionRef.current;
    const surahId =
      repeatModeRef.current !== 'none' ? sess.surahId : activeSurahIdRef.current;
    const verseNum =
      repeatModeRef.current !== 'none'
        ? sess.currentVerseNumber
        : parseVerseKey(syncVerseKeyRef.current ?? `${surahId}:1`).verseNumber;

    executeVerseTransition(surahId, verseNum, sess.currentRepetition || 1);
  }, [clearPauseTimer, executeVerseTransition]);

  const jumpVerse = useCallback(
    (direction: 'next' | 'prev') => {
      const reciter = activeReciterRef.current;
      const surahId = activeSurahIdRef.current;
      if (!reciter) return;

      clearPauseTimer();
      pendingNextStepRef.current = null;
      isHandlingVerseEndRef.current = false;
      setLockedVerseKey(null);

      // Inside active range/Hifz mode, step cleanly within [startVerse, endVerse]
      if (repeatModeRef.current === 'range') {
        const cfg = hifzConfigRef.current;
        const sess = hifzSessionRef.current;
        const nextV =
          direction === 'next'
            ? Math.min(cfg.endVerse, sess.currentVerseNumber + 1)
            : Math.max(cfg.startVerse, sess.currentVerseNumber - 1);
        const nextRep = cfg.strategy === 'individual' ? 1 : sess.currentRepetition;
        executeVerseTransition(cfg.surahId, nextV, nextRep);
        return;
      }

      if (reciter.provider === 'qurancom' && chapterAudioRef.current) {
        const audio = audioRef.current;
        const targetKey = getAdjacentVerseKey(
          chapterAudioRef.current.timestamps,
          syncVerseKeyRef.current,
          direction,
        );
        if (targetKey && audio) {
          const { verseNumber } = parseVerseKey(targetKey);
          if (repeatModeRef.current === 'verse') {
            executeVerseTransition(surahId, verseNumber, 1);
            return;
          }
          const ts = findVerseTimestampByKey(chapterAudioRef.current, targetKey);
          if (ts) {
            audio.currentTime = ts.timestamp_from / 1000;
            if (!isPlaying) {
              void audio.play().catch(() => {});
            }
            return;
          }
        }
        if (!targetKey && direction === 'next' && surahId < 114) {
          void loadAndPlay(reciter, surahId + 1, 1, true);
        } else if (!targetKey && direction === 'prev' && surahId > 1) {
          void loadAndPlay(reciter, surahId - 1, 1, true);
        }
      } else if (reciter.playbackMode === 'full_surah') {
        if (direction === 'next' && surahId < 114) {
          void loadAndPlay(reciter, surahId + 1, 1, true);
        } else if (direction === 'prev' && surahId > 1) {
          void loadAndPlay(reciter, surahId - 1, 1, true);
        }
      } else {
        const currentKey = syncVerseKeyRef.current ?? `${surahId}:1`;
        const { verseNumber } = parseVerseKey(currentKey);
        const total = chapterMetaRef.current.length || 1;
        if (direction === 'next') {
          if (verseNumber < total) {
            void loadAndPlay(reciter, surahId, verseNumber + 1, true);
          } else if (surahId < 114) {
            void loadAndPlay(reciter, surahId + 1, 1, true);
          }
        } else {
          if (verseNumber > 1) {
            void loadAndPlay(reciter, surahId, verseNumber - 1, true);
          } else if (surahId > 1) {
            void loadAndPlay(reciter, surahId - 1, 1, true);
          }
        }
      }
    },
    [clearPauseTimer, executeVerseTransition, isPlaying, loadAndPlay],
  );

  const selectReciter = useCallback(
    (reciterId: string) => {
      const nextReciter = reciters.find((r) => r.id === reciterId);
      if (!nextReciter) return;
      const wasPlaying = isPlaying || Boolean(audioRef.current?.src);
      const currentKey = lockedVerseKey ?? syncVerseKeyRef.current;
      const parsed = currentKey
        ? parseVerseKey(currentKey)
        : {
            surahId:
              repeatModeRef.current !== 'none'
                ? hifzSessionRef.current.surahId
                : activeSurahIdRef.current,
            verseNumber:
              repeatModeRef.current !== 'none'
                ? hifzSessionRef.current.currentVerseNumber
                : 1,
          };

      setActiveReciter(nextReciter);
      saveAudioPrefs({ reciterId: nextReciter.id });
      setHifzConfig((prev) => ({ ...prev, reciterId: nextReciter.id }));
      if (wasPlaying) {
        void loadAndPlay(nextReciter, parsed.surahId, parsed.verseNumber, isPlaying);
      }
    },
    [reciters, isPlaying, lockedVerseKey, loadAndPlay],
  );

  const seekToTime = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration || seconds, seconds));
    setCurrentTime(audio.currentTime);
  }, []);

  const setVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolumeState(clamped);
    const muted = clamped === 0;
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = muted;
    }
    setIsMuted(muted);
    saveAudioPrefs({ volume: clamped, isMuted: muted });
  }, []);

  const toggleMute = useCallback(() => {
    if (!audioRef.current) return;
    const nextMuted = !isMuted;
    audioRef.current.muted = nextMuted;
    setIsMuted(nextMuted);
    saveAudioPrefs({ isMuted: nextMuted });
  }, [isMuted]);

  const setPlaybackRate = useCallback((rate: number) => {
    setPlaybackRateState(rate);
    if (audioRef.current) {
      audioRef.current.playbackRate = rate;
    }
    saveAudioPrefs({ playbackRate: rate });
  }, []);

  const setContinuousPlay = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) => {
      setContinuousPlayState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveAudioPrefs({ continuousPlay: next });
        return next;
      });
    },
    [],
  );

  const addCustomReciter = useCallback(
    (reciter: ReciterInfo, autoSelect = true) => {
      const normalized: ReciterInfo = { ...reciter, isCustom: true, available: true };
      saveStoredCustomReciter(normalized);
      setReciters((prev) => {
        if (prev.some((r) => r.id === normalized.id)) return prev;
        return [...prev, normalized];
      });
      if (autoSelect) {
        setActiveReciter(normalized);
        saveAudioPrefs({ reciterId: normalized.id });
        setHifzConfig((prev) => ({ ...prev, reciterId: normalized.id }));
        const wasPlaying = isPlaying || Boolean(audioRef.current?.src);
        if (wasPlaying) {
          void loadAndPlay(normalized, activeSurahIdRef.current, 1, isPlaying);
        }
      }
    },
    [isPlaying, loadAndPlay],
  );

  const removeCustomReciter = useCallback((reciterId: string) => {
    removeStoredCustomReciter(reciterId);
    setReciters((prev) => {
      const next = prev.filter((r) => r.id !== reciterId);
      if (activeReciterRef.current?.id === reciterId) {
        const fallback = next.find((r) => r.id === 'qdc:7') ?? next[0] ?? DEFAULT_MISHARY_RECITER;
        setActiveReciter(fallback);
        saveAudioPrefs({ reciterId: fallback.id });
        setHifzConfig((cfg) => ({ ...cfg, reciterId: fallback.id }));
      }
      return next;
    });
  }, []);

  const notifySurahDownloaded = useCallback(
    (reciterId: string, surahId: number) => {
      invalidateChapterAudioCache(reciterId, surahId);
      setAudioError(null);

      const audio = audioRef.current;
      const logicalKey = `${reciterId}:${surahId}`;
      if (loadedChapterKeyRef.current === logicalKey || Boolean(audio?.error)) {
        loadedChapterKeyRef.current = null;
        if (audio && audio.paused) {
          audio.removeAttribute('src');
          audio.load();
          revokeLastObjectUrl();
          setHasActiveTrack(false);
        }
      }

      const currentReciter = activeReciterRef.current;
      if (
        currentReciter &&
        currentReciter.id === reciterId &&
        (!audio ||
          (audio.paused &&
            (!hasActiveTrack ||
              activeSurahIdRef.current === surahId ||
              Boolean(audio.error))))
      ) {
        void loadAndPlay(currentReciter, surahId, 1, false);
      }
    },
    [hasActiveTrack, loadAndPlay, revokeLastObjectUrl],
  );

  const clearAudioError = useCallback(() => {
    setAudioError(null);
  }, []);

  useEffect(() => {
    if (!audioError) return;
    const timer = window.setTimeout(() => {
      setAudioError(null);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [audioError]);

  const mediaActionsRef = useRef({
    play: () => {},
    pause: () => {},
    toggle: () => {},
    next: () => {},
    prev: () => {},
    stop: () => {},
  });

  mediaActionsRef.current = {
    play: () => {
      if (hasActiveTrack) {
        resumeSession();
      } else {
        togglePlayPause(activeSurahIdRef.current, 1);
      }
    },
    pause: () => {
      pauseSession();
    },
    toggle: () => {
      togglePlayPause(activeSurahIdRef.current, 1);
    },
    next: () => {
      jumpVerse('next');
    },
    prev: () => {
      jumpVerse('prev');
    },
    stop: () => {
      stop();
    },
  };

  // Register Web MediaSession & Android native notification media action handlers
  useEffect(() => {
    const win = window as unknown as {
      __handleNativeMediaAction?: (action: string) => void;
    };

    win.__handleNativeMediaAction = (action: string) => {
      switch (action) {
        case 'play':
          mediaActionsRef.current.play();
          break;
        case 'pause':
          mediaActionsRef.current.pause();
          break;
        case 'toggle':
          mediaActionsRef.current.toggle();
          break;
        case 'next':
          mediaActionsRef.current.next();
          break;
        case 'prev':
          mediaActionsRef.current.prev();
          break;
        case 'stop':
          mediaActionsRef.current.stop();
          break;
        default:
          break;
      }
    };

    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;
    if (ms) {
      const safeSetHandler = (
        action: MediaSessionAction,
        handler: MediaSessionActionHandler | null,
      ) => {
        try {
          ms.setActionHandler(action, handler);
        } catch {
          // Ignore unsupported MediaSession actions
        }
      };

      safeSetHandler('play', () => mediaActionsRef.current.play());
      safeSetHandler('pause', () => mediaActionsRef.current.pause());
      safeSetHandler('previoustrack', () => mediaActionsRef.current.prev());
      safeSetHandler('nexttrack', () => mediaActionsRef.current.next());
      safeSetHandler('stop', () => mediaActionsRef.current.stop());
    }

    return () => {
      delete win.__handleNativeMediaAction;
      if (ms) {
        const actions: MediaSessionAction[] = [
          'play',
          'pause',
          'previoustrack',
          'nexttrack',
          'stop',
        ];
        for (const action of actions) {
          try {
            ms.setActionHandler(action, null);
          } catch {
            // Ignore cleanup errors
          }
        }
      }
    };
  }, []);

  // Keep Web MediaSession & Android notification bar controls synced with active recitation
  useEffect(() => {
    const win = window as unknown as {
      AndroidBridge?: {
        updateMediaState?: (title: string, artist: string, isPlaying: boolean) => void;
        stopMediaNotification?: () => void;
      };
    };

    const ms = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;

    if (!hasActiveTrack) {
      if (ms) {
        ms.playbackState = 'none';
      }
      win.AndroidBridge?.stopMediaNotification?.();
      return;
    }

    const surah = surahsById?.[activeSurahId];
    const surahLabel = surah
      ? `${surah.id}. ${surah.name_simple}`
      : `Sourate ${activeSurahId}`;
    const title = sync.activeVerseKey
      ? `${surahLabel} · Verset ${sync.activeVerseKey}`
      : surahLabel;
    const artist = activeReciter?.name ?? 'Mishary Rashid Al-Afasy';

    if (ms) {
      try {
        if (typeof MediaMetadata !== 'undefined') {
          ms.metadata = new MediaMetadata({
            title,
            artist,
            album: 'AL-QURAN — Digital Mushaf',
            artwork: [
              { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
              { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            ],
          });
        }
        ms.playbackState = isPlaying ? 'playing' : 'paused';
      } catch {
        // Ignore MediaMetadata errors on unsupported browsers
      }
    }

    win.AndroidBridge?.updateMediaState?.(title, artist, isPlaying);
  }, [
    activeReciter?.name,
    activeSurahId,
    hasActiveTrack,
    isPlaying,
    surahsById,
    sync.activeVerseKey,
  ]);

  return {
    reciters,
    recitersLoading,
    activeReciter,
    activeSurahId,
    chapterVersesCount: chapterVersesMeta.length,
    isPlaying,
    hasActiveTrack,
    isBuffering,
    audioError,
    clearAudioError,
    currentTime,
    duration,
    volume,
    isMuted,
    playbackRate,
    repeatMode,
    continuousPlay,
    hifzConfig,
    hifzSession,
    savedHifz,
    sync,
    playFromVerse,
    togglePlayPause,
    pauseSession,
    resumeSession,
    stop,
    restartCurrentVerse,
    nextVerse: () => jumpVerse('next'),
    prevVerse: () => jumpVerse('prev'),
    selectReciter,
    addCustomReciter,
    removeCustomReciter,
    seekToTime,
    setVolume,
    toggleMute,
    setPlaybackRate,
    applyRepeatMode,
    updateHifzConfig,
    setVerseRepeatGoal,
    repeatSpecificVerse,
    repeatVerseRange,
    startHifzSession,
    setContinuousPlay,
    notifySurahDownloaded,
  };
}
