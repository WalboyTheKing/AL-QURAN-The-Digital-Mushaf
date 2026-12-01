import type { ChapterAudioData, ReciterInfo } from '../types/audio';

const AUDIO_CACHE_NAME = 'al-quran-audio-offline-v1';
const AUDIO_INDEX_KEY = 'mushaf_offline_audio_index_v1';
const AUDIO_META_DB_NAME = 'al_quran_audio_meta_v1';
const AUDIO_META_DB_VERSION = 1;
const STORE_CHAPTER_AUDIO_META = 'chapter_audio_meta';

export const BUNDLED_MISHARY_RECITER_ID = 'qdc:7';
export const BUNDLED_MISHARY_SURAHS: readonly number[] = [1, 112, 113, 114];

export interface AudioChapterVerseMeta {
  id: number;
  verse_key: string;
  verse_number: number;
  page_number: number;
}

export interface OfflineAudioDownloadProgress {
  reciterId: string;
  completedSurahs: number;
  totalSurahs: number;
  currentSurahId: number;
  currentSurahVerseDone?: number;
  currentSurahVerseTotal?: number;
}

let audioDbPromise: Promise<IDBDatabase | null> | null = null;

function openAudioMetaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  if (audioDbPromise) return audioDbPromise;

  audioDbPromise = new Promise((resolve) => {
    try {
      const request = indexedDB.open(AUDIO_META_DB_NAME, AUDIO_META_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_CHAPTER_AUDIO_META)) {
          db.createObjectStore(STORE_CHAPTER_AUDIO_META, { keyPath: 'key' });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return audioDbPromise;
}

function getChapterCacheKey(reciterId: string, surahId: number): string {
  return `/__offline_audio__/chapter/${encodeURIComponent(reciterId)}/${surahId}.mp3`;
}

function getVerseCacheKey(editionIdentifier: string, globalVerseId: number): string {
  return `/__offline_audio__/verse/${encodeURIComponent(editionIdentifier)}/${globalVerseId}.mp3`;
}

export function isBundledMisharySurah(reciterId: string, surahId: number): boolean {
  return (
    reciterId === BUNDLED_MISHARY_RECITER_ID &&
    BUNDLED_MISHARY_SURAHS.includes(surahId)
  );
}

export function getBundledMisharyAudioUrl(surahId: number): string {
  return `/audio/mishary/${surahId}.mp3`;
}

function readRawAudioIndex(): Record<string, number[]> {
  try {
    const raw = localStorage.getItem(AUDIO_INDEX_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (Array.isArray(v)) {
        clean[k] = Array.from(
          new Set(v.map(Number).filter((n) => Number.isFinite(n) && n >= 1 && n <= 114)),
        ).sort((a, b) => a - b);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function writeRawAudioIndex(index: Record<string, number[]>): void {
  try {
    localStorage.setItem(AUDIO_INDEX_KEY, JSON.stringify(index));
  } catch {
    // Ignore storage quota errors
  }
}

export function getDownloadedAudioMap(): Record<string, number[]> {
  const index = readRawAudioIndex();
  const existingMishary = new Set(index[BUNDLED_MISHARY_RECITER_ID] ?? []);
  for (const s of BUNDLED_MISHARY_SURAHS) {
    existingMishary.add(s);
  }
  index[BUNDLED_MISHARY_RECITER_ID] = Array.from(existingMishary).sort((a, b) => a - b);
  return index;
}

export function getDownloadedSurahsForReciter(reciterId: string): number[] {
  const map = getDownloadedAudioMap();
  return map[reciterId] ?? [];
}

export function isSurahAudioOffline(reciterId: string, surahId: number): boolean {
  if (isBundledMisharySurah(reciterId, surahId)) return true;
  return getDownloadedSurahsForReciter(reciterId).includes(surahId);
}

function markSurahAudioDownloaded(reciterId: string, surahId: number): void {
  const index = readRawAudioIndex();
  const list = new Set(index[reciterId] ?? []);
  list.add(surahId);
  index[reciterId] = Array.from(list).sort((a, b) => a - b);
  writeRawAudioIndex(index);
}

export async function saveOfflineChapterAudioMeta(
  data: ChapterAudioData,
): Promise<void> {
  const db = await openAudioMetaDb();
  if (!db) return;
  const key = `${data.reciterId}:${data.chapterId}`;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTER_AUDIO_META, 'readwrite');
      tx.objectStore(STORE_CHAPTER_AUDIO_META).put({
        key,
        data,
        updatedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getOfflineChapterAudioMeta(
  reciterId: string,
  chapterId: number,
): Promise<ChapterAudioData | null> {
  const db = await openAudioMetaDb();
  if (!db) return null;
  const key = `${reciterId}:${chapterId}`;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_CHAPTER_AUDIO_META, 'readonly');
      const req = tx.objectStore(STORE_CHAPTER_AUDIO_META).get(key);
      req.onsuccess = () => {
        const row = req.result as { data?: ChapterAudioData } | undefined;
        resolve(row?.data ?? null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putAudioBlobInCache(cacheKey: string, response: Response): Promise<void> {
  if (typeof caches === 'undefined') {
    throw new Error('Cache hors-ligne non pris en charge par ce navigateur.');
  }
  const cache = await caches.open(AUDIO_CACHE_NAME);
  await cache.put(cacheKey, response);
}

async function getAudioBlobUrlFromCache(cacheKey: string): Promise<string | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(cacheKey);
    if (!match) return null;
    const blob = await match.blob();
    if (!blob || blob.size === 0) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function resolveOfflineOrRemoteAudioUrl(
  reciterId: string,
  surahId: number,
  remoteUrl: string,
): Promise<{ url: string; isObjectUrl: boolean }> {
  if (isBundledMisharySurah(reciterId, surahId)) {
    return { url: getBundledMisharyAudioUrl(surahId), isObjectUrl: false };
  }

  const cachedBlobUrl = await getAudioBlobUrlFromCache(
    getChapterCacheKey(reciterId, surahId),
  );
  if (cachedBlobUrl) {
    return { url: cachedBlobUrl, isObjectUrl: true };
  }

  return { url: remoteUrl, isObjectUrl: false };
}

export async function resolveOfflineOrRemoteVerseAudioUrl(
  editionIdentifier: string,
  globalVerseId: number,
  remoteUrl: string,
): Promise<{ url: string; isObjectUrl: boolean }> {
  const cachedBlobUrl = await getAudioBlobUrlFromCache(
    getVerseCacheKey(editionIdentifier, globalVerseId),
  );
  if (cachedBlobUrl) {
    return { url: cachedBlobUrl, isObjectUrl: true };
  }
  return { url: remoteUrl, isObjectUrl: false };
}

async function fetchAudioBlobChecked(
  url: string,
  signal?: AbortSignal,
  timeoutMs = 30000,
): Promise<{ blob: Blob; contentType: string }> {
  const controller = new AbortController();
  let timedOut = false;

  const onParentAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onParentAbort, { once: true });
  }

  const timer = window.setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Erreur réseau (${response.status}).`);
    }
    const contentType = (response.headers.get('Content-Type') ?? '').toLowerCase();
    if (contentType.includes('text/html') || contentType.includes('application/xhtml')) {
      throw new Error('Connexion Internet indisponible ou forfait expiré.');
    }
    const blob = await response.blob();
    if (!blob || blob.size < 512) {
      throw new Error('Fichier audio incomplet. Vérifiez votre connexion Internet.');
    }
    return {
      blob,
      contentType: contentType || 'audio/mpeg',
    };
  } catch (err) {
    if (timedOut) {
      throw new Error('Délai dépassé. Vérifiez votre connexion Internet ou votre forfait.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
    if (signal) {
      signal.removeEventListener('abort', onParentAbort);
    }
  }
}

export async function downloadReciterSurahOffline(
  reciter: ReciterInfo,
  surahId: number,
  getChapterMetaFn: (chapterId: number) => Promise<AudioChapterVerseMeta[]>,
  fetchChapterAudioFn: (
    reciter: ReciterInfo,
    chapterId: number,
  ) => Promise<ChapterAudioData>,
  onVerseProgress?: (done: number, total: number) => void,
  signal?: AbortSignal,
): Promise<void> {
  if (signal?.aborted) {
    throw new DOMException('Aborted', 'AbortError');
  }

  if (isBundledMisharySurah(reciter.id, surahId)) {
    markSurahAudioDownloaded(reciter.id, surahId);
    return;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Connexion Internet requise pour télécharger cet audio.');
  }

  const playbackMode =
    reciter.playbackMode ??
    (reciter.provider === 'qurancom' ? 'chapter_segments' : 'per_verse');

  if (playbackMode === 'chapter_segments' || playbackMode === 'full_surah') {
    const data = await fetchChapterAudioFn(reciter, surahId);
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const { blob, contentType } = await fetchAudioBlobChecked(
      data.audioUrl,
      signal,
      45000,
    );
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    await saveOfflineChapterAudioMeta(data);
    await putAudioBlobInCache(
      getChapterCacheKey(reciter.id, surahId),
      new Response(blob, {
        status: 200,
        headers: {
          'Content-Type': contentType,
        },
      }),
    );

    markSurahAudioDownloaded(reciter.id, surahId);
    onVerseProgress?.(1, 1);
    return;
  }

  // Per-verse reciter (Islamic Network verse-by-verse CDN)
  if (!reciter.editionIdentifier) {
    throw new Error('Identifiant du récitateur manquant.');
  }

  const versesMeta = await getChapterMetaFn(surahId);
  const total = versesMeta.length;
  let done = 0;
  onVerseProgress?.(0, total);

  const cache =
    typeof caches !== 'undefined' ? await caches.open(AUDIO_CACHE_NAME) : null;
  if (!cache) {
    throw new Error('Stockage hors-ligne indisponible sur cet appareil.');
  }

  const BATCH_SIZE = 4;
  for (let i = 0; i < versesMeta.length; i += BATCH_SIZE) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

    const batch = versesMeta.slice(i, i + BATCH_SIZE);
    await Promise.all(
      batch.map(async (verse) => {
        const key = getVerseCacheKey(reciter.editionIdentifier!, verse.id);
        const existing = await cache.match(key);
        if (!existing) {
          const url = `https://cdn.islamic.network/quran/audio/128/${reciter.editionIdentifier}/${verse.id}.mp3`;
          const { blob, contentType } = await fetchAudioBlobChecked(url, signal, 20000);
          await cache.put(
            key,
            new Response(blob, {
              status: 200,
              headers: {
                'Content-Type': contentType,
              },
            }),
          );
        }
        done += 1;
        onVerseProgress?.(done, total);
      }),
    );
  }

  markSurahAudioDownloaded(reciter.id, surahId);
}

export async function downloadFullReciterOffline(
  reciter: ReciterInfo,
  surahIds: number[],
  getChapterMetaFn: (chapterId: number) => Promise<AudioChapterVerseMeta[]>,
  fetchChapterAudioFn: (
    reciter: ReciterInfo,
    chapterId: number,
  ) => Promise<ChapterAudioData>,
  onProgress: (progress: OfflineAudioDownloadProgress) => void,
  signal: AbortSignal,
): Promise<number> {
  const alreadyDownloaded = new Set(getDownloadedSurahsForReciter(reciter.id));
  const totalSurahs = surahIds.length;
  let completedSurahs = surahIds.filter((id) => alreadyDownloaded.has(id)).length;

  for (const surahId of surahIds) {
    if (signal.aborted) break;
    if (alreadyDownloaded.has(surahId)) continue;

    onProgress({
      reciterId: reciter.id,
      completedSurahs,
      totalSurahs,
      currentSurahId: surahId,
    });

    await downloadReciterSurahOffline(
      reciter,
      surahId,
      getChapterMetaFn,
      fetchChapterAudioFn,
      (vDone, vTotal) => {
        onProgress({
          reciterId: reciter.id,
          completedSurahs,
          totalSurahs,
          currentSurahId: surahId,
          currentSurahVerseDone: vDone,
          currentSurahVerseTotal: vTotal,
        });
      },
      signal,
    );

    alreadyDownloaded.add(surahId);
    completedSurahs += 1;
    onProgress({
      reciterId: reciter.id,
      completedSurahs,
      totalSurahs,
      currentSurahId: surahId,
    });
  }

  return completedSurahs;
}

export async function deleteReciterOfflineAudio(
  reciterId: string,
  editionIdentifier?: string,
): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      const keys = await cache.keys();
      const chapterPrefix = `/__offline_audio__/chapter/${encodeURIComponent(reciterId)}/`;
      const versePrefix = editionIdentifier
        ? `/__offline_audio__/verse/${encodeURIComponent(editionIdentifier)}/`
        : null;

      await Promise.all(
        keys
          .filter((req) => {
            const pathname = new URL(req.url).pathname;
            if (pathname.startsWith(chapterPrefix)) return true;
            if (versePrefix && pathname.startsWith(versePrefix)) return true;
            return false;
          })
          .map((req) => cache.delete(req)),
      );
    } catch {
      // Ignore cache cleanup errors
    }
  }

  const db = await openAudioMetaDb();
  if (db) {
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_CHAPTER_AUDIO_META, 'readwrite');
        const store = tx.objectStore(STORE_CHAPTER_AUDIO_META);
        const req = store.getAllKeys();
        req.onsuccess = () => {
          const allKeys = Array.isArray(req.result) ? req.result : [];
          for (const k of allKeys) {
            if (String(k).startsWith(`${reciterId}:`)) {
              store.delete(k);
            }
          }
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  const index = readRawAudioIndex();
  if (reciterId === BUNDLED_MISHARY_RECITER_ID) {
    index[reciterId] = [...BUNDLED_MISHARY_SURAHS];
  } else {
    delete index[reciterId];
  }
  writeRawAudioIndex(index);
}
