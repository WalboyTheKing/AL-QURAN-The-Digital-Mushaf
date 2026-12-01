import { useCallback, useEffect, useRef, useState } from 'react';
import { getOfflineStoredPageNumbers } from '../services/offlineStorage';
import {
  downloadAllMushafPagesOffline,
  downloadSurahOffline,
  type OfflineBulkProgress,
} from '../services/quranApi';
import type { Surah } from '../types/quran';
import { TOTAL_MUSHAF_PAGES } from '../utils/quranPagination';

export interface SurahDownloadState {
  done: number;
  total: number;
}

export function useOfflineMushaf() {
  const [cachedPageSet, setCachedPageSet] = useState<Set<number>>(() => new Set());
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<OfflineBulkProgress | null>(null);
  const [downloadingSurahs, setDownloadingSurahs] = useState<
    Record<number, SurahDownloadState>
  >({});
  const [offlineStatusMessage, setOfflineStatusMessage] = useState<string | null>(
    null,
  );
  const bulkAbortRef = useRef<AbortController | null>(null);

  const refreshCachedPages = useCallback(async () => {
    const set = await getOfflineStoredPageNumbers();
    setCachedPageSet(set);
    return set;
  }, []);

  useEffect(() => {
    void refreshCachedPages();
    return () => {
      bulkAbortRef.current?.abort();
    };
  }, [refreshCachedPages]);

  const isSurahOffline = useCallback(
    (surah: Surah): boolean => {
      const [rawStart, rawEnd] = surah.pages;
      const start = Math.min(rawStart, rawEnd);
      const end = Math.max(rawStart, rawEnd);
      if (cachedPageSet.size === 0) return false;
      for (let p = start; p <= end; p++) {
        if (!cachedPageSet.has(p)) return false;
      }
      return true;
    },
    [cachedPageSet],
  );

  const downloadAllSurahs = useCallback(async () => {
    if (isDownloadingAll) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setOfflineStatusMessage(
        'Connexion Internet requise pour télécharger les sourates.',
      );
      return;
    }

    const controller = new AbortController();
    bulkAbortRef.current = controller;
    setIsDownloadingAll(true);
    setOfflineStatusMessage(null);

    try {
      const result = await downloadAllMushafPagesOffline(
        (progress) => {
          setBulkProgress(progress);
        },
        controller.signal,
      );
      await refreshCachedPages();

      if (controller.signal.aborted) {
        setOfflineStatusMessage(
          `Téléchargement mis en pause (${result.completedPages}/${result.totalPages} pages enregistrées).`,
        );
      } else if (result.failedPages > 0) {
        setOfflineStatusMessage(
          `${result.completedPages}/${result.totalPages} pages enregistrées (${result.failedPages} page(s) en échec).`,
        );
      } else {
        setOfflineStatusMessage(null);
      }
    } catch {
      setOfflineStatusMessage(
        'Impossible de terminer le téléchargement hors-ligne.',
      );
    } finally {
      setIsDownloadingAll(false);
      bulkAbortRef.current = null;
    }
  }, [isDownloadingAll, refreshCachedPages]);

  const cancelBulkDownload = useCallback(() => {
    bulkAbortRef.current?.abort();
  }, []);

  const downloadSingleSurah = useCallback(
    async (surah: Surah) => {
      if (downloadingSurahs[surah.id]) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setOfflineStatusMessage(
          `Connexion Internet requise pour télécharger ${surah.name_simple}.`,
        );
        return;
      }

      const total = Math.max(
        1,
        Math.abs(surah.pages[1] - surah.pages[0]) + 1,
      );
      setDownloadingSurahs((prev) => ({
        ...prev,
        [surah.id]: { done: 0, total },
      }));
      setOfflineStatusMessage(null);

      try {
        const result = await downloadSurahOffline(surah, (prog) => {
          setDownloadingSurahs((prev) => ({
            ...prev,
            [surah.id]: { done: prog.completed, total: prog.total },
          }));
        });
        await refreshCachedPages();
        if (result.failed > 0) {
          setOfflineStatusMessage(
            `${surah.name_simple} : ${result.failed} page(s) n’ont pas pu être téléchargées.`,
          );
        }
      } catch {
        setOfflineStatusMessage(
          `Erreur lors du téléchargement de ${surah.name_simple}.`,
        );
      } finally {
        setDownloadingSurahs((prev) => {
          const next = { ...prev };
          delete next[surah.id];
          return next;
        });
      }
    },
    [downloadingSurahs, refreshCachedPages],
  );

  const cachedPagesCount = isDownloadingAll
    ? Math.max(cachedPageSet.size, bulkProgress?.completedPages ?? 0)
    : cachedPageSet.size;

  const isAllOffline = cachedPagesCount >= TOTAL_MUSHAF_PAGES;

  return {
    cachedPageSet,
    cachedPagesCount,
    isAllOffline,
    isDownloadingAll,
    bulkProgress,
    downloadingSurahs,
    offlineStatusMessage,
    refreshCachedPages,
    downloadAllSurahs,
    cancelBulkDownload,
    downloadSingleSurah,
    isSurahOffline,
  };
}
