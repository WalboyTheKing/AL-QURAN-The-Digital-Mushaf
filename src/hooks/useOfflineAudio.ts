import { useCallback, useEffect, useRef, useState } from 'react';
import { getChapterAudio, getChapterVerseMeta } from '../services/audioService';
import {
  deleteReciterOfflineAudio,
  downloadFullReciterOffline,
  downloadReciterSurahOffline,
  getDownloadedAudioMap,
  type OfflineAudioDownloadProgress,
} from '../services/offlineAudioStorage';
import type { ReciterInfo } from '../types/audio';
import { TOTAL_SURAHS } from '../utils/quranPagination';

export function useOfflineAudio() {
  const [downloadedMap, setDownloadedMap] = useState<Record<string, number[]>>(() =>
    getDownloadedAudioMap(),
  );
  const [downloadingState, setDownloadingState] =
    useState<OfflineAudioDownloadProgress | null>(null);
  const [downloadingSingleKey, setDownloadingSingleKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const refreshDownloadedMap = useCallback(() => {
    setDownloadedMap(getDownloadedAudioMap());
  }, []);

  useEffect(() => {
    refreshDownloadedMap();
  }, [refreshDownloadedMap]);

  const cancelDownload = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setDownloadingState(null);
    setDownloadingSingleKey(null);
    setStatusMessage('Téléchargement audio mis en pause. Vous pourrez reprendre plus tard.');
    refreshDownloadedMap();
  }, [refreshDownloadedMap]);

  const downloadSurah = useCallback(
    async (reciter: ReciterInfo, surahId: number) => {
      if (downloadingState || downloadingSingleKey) return;
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setDownloadingSingleKey(`${reciter.id}:${surahId}`);
      setStatusMessage(null);

      try {
        await downloadReciterSurahOffline(
          reciter,
          surahId,
          getChapterVerseMeta,
          getChapterAudio,
          undefined,
          controller.signal,
        );
        refreshDownloadedMap();
        setStatusMessage(`Sourate ${surahId} (${reciter.name}) prête hors-ligne.`);
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          setStatusMessage(
            `Impossible de télécharger la sourate ${surahId} (${reciter.name}). Vérifiez votre connexion.`,
          );
        }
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

      const controller = new AbortController();
      abortControllerRef.current = controller;
      setStatusMessage(null);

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
          },
          controller.signal,
        );

        refreshDownloadedMap();
        if (!controller.signal.aborted) {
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
          setStatusMessage(
            `Téléchargement interrompu pour ${reciter.name}. Vous pouvez reprendre à tout moment.`,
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
    refreshDownloadedMap,
    downloadSurah,
    downloadFullVoice,
    cancelDownload,
    deleteVoiceOffline,
  };
}
