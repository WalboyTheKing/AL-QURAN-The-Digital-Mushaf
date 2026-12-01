import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getChapterAudio,
  getChapterVerseMeta,
  invalidateChapterAudioCache,
} from '../services/audioService';
import {
  deleteReciterOfflineAudio,
  downloadFullReciterOffline,
  downloadReciterSurahOffline,
  getDownloadedAudioMap,
  isBundledMisharySurah,
  type OfflineAudioDownloadProgress,
} from '../services/offlineAudioStorage';
import type { ReciterInfo } from '../types/audio';
import { TOTAL_SURAHS } from '../utils/quranPagination';

interface UseOfflineAudioOptions {
  onSurahDownloaded?: (reciterId: string, surahId: number) => void;
}

export function useOfflineAudio(options?: UseOfflineAudioOptions) {
  const [downloadedMap, setDownloadedMap] = useState<Record<string, number[]>>(() =>
    getDownloadedAudioMap(),
  );
  const [downloadingState, setDownloadingState] =
    useState<OfflineAudioDownloadProgress | null>(null);
  const [downloadingSingleKey, setDownloadingSingleKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [statusIsError, setStatusIsError] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const onSurahDownloadedRef = useRef(options?.onSurahDownloaded);
  onSurahDownloadedRef.current = options?.onSurahDownloaded;

  const refreshDownloadedMap = useCallback(() => {
    setDownloadedMap(getDownloadedAudioMap());
  }, []);

  useEffect(() => {
    refreshDownloadedMap();
  }, [refreshDownloadedMap]);

  const clearStatus = useCallback(() => {
    setStatusMessage(null);
    setStatusIsError(false);
  }, []);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = window.setTimeout(() => {
      setStatusMessage(null);
      setStatusIsError(false);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [statusMessage]);

  const cancelDownload = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setDownloadingState(null);
    setDownloadingSingleKey(null);
    setStatusIsError(false);
    setStatusMessage('Téléchargement audio interrompu.');
    refreshDownloadedMap();
  }, [refreshDownloadedMap]);

  const downloadSurah = useCallback(
    async (reciter: ReciterInfo, surahId: number): Promise<boolean> => {
      if (downloadingState || downloadingSingleKey) return false;

      if (
        !isBundledMisharySurah(reciter.id, surahId) &&
        typeof navigator !== 'undefined' &&
        navigator.onLine === false
      ) {
        setStatusIsError(true);
        setStatusMessage(
          'Connexion Internet désactivée. Connectez-vous pour télécharger l’audio de cette sourate.',
        );
        return false;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setDownloadingSingleKey(`${reciter.id}:${surahId}`);
      setStatusMessage(null);
      setStatusIsError(false);

      try {
        await downloadReciterSurahOffline(
          reciter,
          surahId,
          getChapterVerseMeta,
          getChapterAudio,
          undefined,
          controller.signal,
        );
        invalidateChapterAudioCache(reciter.id, surahId);
        refreshDownloadedMap();
        onSurahDownloadedRef.current?.(reciter.id, surahId);
        setStatusIsError(false);
        setStatusMessage(`Sourate ${surahId} (${reciter.name}) téléchargée hors-ligne.`);
        return true;
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          const isOffline =
            typeof navigator !== 'undefined' && navigator.onLine === false;
          setStatusIsError(true);
          setStatusMessage(
            isOffline
              ? 'Connexion Internet désactivée. Connectez-vous pour télécharger cet audio.'
              : `Connexion Internet indisponible ou forfait épuisé pour télécharger la sourate ${surahId}.`,
          );
        }
        return false;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setDownloadingSingleKey(null);
      }
    },
    [downloadingSingleKey, downloadingState, refreshDownloadedMap],
  );

  const downloadFullVoice = useCallback(
    async (reciter: ReciterInfo) => {
      if (downloadingState || downloadingSingleKey) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setStatusIsError(true);
        setStatusMessage(
          'Connexion Internet désactivée. Connectez-vous pour télécharger les sourates.',
        );
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setStatusMessage(null);
      setStatusIsError(false);

      const allSurahIds = Array.from({ length: TOTAL_SURAHS }, (_, idx) => idx + 1);
      const existing = downloadedMap[reciter.id] ?? [];

      setDownloadingState({
        reciterId: reciter.id,
        completedSurahs: existing.length,
        totalSurahs: TOTAL_SURAHS,
        currentSurahId: 1,
      });

      try {
        const doneCount = await downloadFullReciterOffline(
          reciter,
          allSurahIds,
          getChapterVerseMeta,
          getChapterAudio,
          (progress) => {
            setDownloadingState(progress);
            refreshDownloadedMap();
            onSurahDownloadedRef.current?.(reciter.id, progress.currentSurahId);
          },
          controller.signal,
        );

        refreshDownloadedMap();
        if (!controller.signal.aborted) {
          setStatusIsError(false);
          if (doneCount >= TOTAL_SURAHS) {
            setStatusMessage(
              `Voix complète de ${reciter.name} (114/114 sourates) téléchargée hors-ligne.`,
            );
          } else {
            setStatusMessage(
              `${doneCount}/${TOTAL_SURAHS} sourates téléchargées pour ${reciter.name}.`,
            );
          }
        }
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          const isOffline =
            typeof navigator !== 'undefined' && navigator.onLine === false;
          setStatusIsError(true);
          setStatusMessage(
            isOffline
              ? 'Connexion Internet coupée pendant le téléchargement.'
              : `Téléchargement interrompu pour ${reciter.name}. Vous pouvez reprendre à tout moment.`,
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setDownloadingState(null);
      }
    },
    [downloadedMap, downloadingSingleKey, downloadingState, refreshDownloadedMap],
  );

  const deleteVoiceOffline = useCallback(
    async (reciter: ReciterInfo) => {
      await deleteReciterOfflineAudio(reciter.id, reciter.editionIdentifier);
      refreshDownloadedMap();
      setStatusIsError(false);
      setStatusMessage(
        reciter.id === 'qdc:7'
          ? 'Audios téléchargés supprimés (les 4 sourates incluses restent prêtes hors-ligne).'
          : `Audios hors-ligne de ${reciter.name} supprimés.`,
      );
    },
    [refreshDownloadedMap],
  );

  return {
    downloadedMap,
    downloadingState,
    downloadingSingleKey,
    statusMessage,
    statusIsError,
    clearStatus,
    refreshDownloadedMap,
    downloadSurah,
    downloadFullVoice,
    cancelDownload,
    deleteVoiceOffline,
  };
}
