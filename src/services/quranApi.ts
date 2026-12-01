import {
  getOfflineMeta,
  getOfflinePage,
  saveOfflineMeta,
  saveOfflinePage,
} from './offlineStorage';
import type {
  JuzMapping,
  MushafPageData,
  QuranVerse,
  SearchVerseResult,
  Surah,
  TranslationOption,
} from '../types/quran';
import {
  clampPage,
  parseVerseKey,
  stripHtmlTags,
  TOTAL_MUSHAF_PAGES,
} from '../utils/quranPagination';

const QURAN_API_BASE = 'https://api.quran.com/api/v4';

export const AVAILABLE_TRANSLATIONS: TranslationOption[] = [
  {
    id: 136,
    label: 'Français — Montada Islamic Foundation',
    language: 'fr',
    author: 'Montada Islamic Foundation',
  },
  {
    id: 31,
    label: 'Français — Muhammad Hamidullah',
    language: 'fr',
    author: 'Muhammad Hamidullah',
  },
  {
    id: 85,
    label: 'Anglais — M.A.S. Abdel Haleem',
    language: 'en',
    author: 'Abdel Haleem',
  },
];

interface NavIndexData {
  juzPages: Record<string, number>;
  hizbPages: Record<string, number>;
  rubPages: Record<string, number>;
  versePages: Record<string, number>;
  chapterMeta: Record<
    string,
    Array<{ id: number; verse_key: string; verse_number: number; page_number: number }>
  >;
}

type SearchIndexRow = [string, number, string, string];

const pageCache = new Map<number, MushafPageData>();
const inFlightPageRequests = new Map<number, Promise<MushafPageData>>();
const loadedBlockPromises = new Map<string, Promise<void>>();
let chaptersCache: Surah[] | null = null;
let chaptersPromise: Promise<Surah[]> | null = null;
let juzsCache: JuzMapping[] | null = null;
let navIndexCache: NavIndexData | null = null;
let navIndexPromise: Promise<NavIndexData> | null = null;
let searchIndexCache: SearchIndexRow[] | null = null;
let searchIndexPromise: Promise<SearchIndexRow[]> | null = null;

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Erreur chargement Coran (${response.status})`);
  }
  return (await response.json()) as T;
}

function getBlockFilenameForPage(page: number): string {
  const blockIndex = Math.floor((page - 1) / 30);
  const start = blockIndex * 30 + 1;
  const end = Math.min(TOTAL_MUSHAF_PAGES, start + 29);
  const pad = (n: number) => String(n).padStart(3, '0');
  return `/data/pages-${pad(start)}-${pad(end)}.json`;
}

async function ensureBlockLoaded(page: number): Promise<void> {
  const filename = getBlockFilenameForPage(page);
  const existing = loadedBlockPromises.get(filename);
  if (existing) return existing;

  const task = fetchJson<Record<string, MushafPageData>>(filename)
    .then((block) => {
      for (const [key, pgData] of Object.entries(block)) {
        const num = Number(key);
        if (Number.isFinite(num) && pgData?.verses?.length) {
          pageCache.set(num, pgData);
        }
      }
    })
    .catch((err) => {
      loadedBlockPromises.delete(filename);
      throw err;
    });

  loadedBlockPromises.set(filename, task);
  return task;
}

export async function getNavIndex(): Promise<NavIndexData> {
  if (navIndexCache) return navIndexCache;
  if (navIndexPromise) return navIndexPromise;

  navIndexPromise = fetchJson<NavIndexData>('/data/nav-index.json')
    .then((data) => {
      navIndexCache = data;
      return data;
    })
    .finally(() => {
      navIndexPromise = null;
    });

  return navIndexPromise;
}

async function getLocalSearchIndex(): Promise<SearchIndexRow[]> {
  if (searchIndexCache) return searchIndexCache;
  if (searchIndexPromise) return searchIndexPromise;

  searchIndexPromise = fetchJson<SearchIndexRow[]>('/data/search-index.json')
    .then((rows) => {
      searchIndexCache = rows;
      return rows;
    })
    .finally(() => {
      searchIndexPromise = null;
    });

  return searchIndexPromise;
}

function normalizeTextForSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

export async function getChapters(): Promise<Surah[]> {
  if (chaptersCache) return chaptersCache;
  if (chaptersPromise) return chaptersPromise;

  chaptersPromise = (async () => {
    try {
      const local = await fetchJson<Surah[]>('/data/chapters.json');
      if (Array.isArray(local) && local.length > 0) {
        chaptersCache = local;
        return local;
      }
    } catch {
      // Fallback to IndexedDB / online API
    }

    const offline = await getOfflineMeta<Surah[]>('chapters');
    if (offline && offline.length > 0) {
      chaptersCache = offline;
      return offline;
    }

    const data = await fetchJson<{ chapters: Surah[] }>(
      `${QURAN_API_BASE}/chapters?language=fr`,
    );
    chaptersCache = data.chapters;
    void saveOfflineMeta('chapters', data.chapters);
    return data.chapters;
  })().finally(() => {
    chaptersPromise = null;
  });

  return chaptersPromise;
}

export async function getJuzs(): Promise<JuzMapping[]> {
  if (juzsCache) return juzsCache;

  try {
    const local = await fetchJson<JuzMapping[]>('/data/juzs.json');
    if (Array.isArray(local) && local.length > 0) {
      juzsCache = local;
      return local;
    }
  } catch {
    // Fallback to IndexedDB / online API
  }

  const offline = await getOfflineMeta<JuzMapping[]>('juzs');
  if (offline && offline.length > 0) {
    juzsCache = offline;
    return offline;
  }

  const data = await fetchJson<{ juzs: JuzMapping[] }>(`${QURAN_API_BASE}/juzs`);
  const seen = new Set<number>();
  const unique: JuzMapping[] = [];
  for (const j of data.juzs) {
    if (!seen.has(j.juz_number)) {
      seen.add(j.juz_number);
      unique.push(j);
    }
  }
  unique.sort((a, b) => a.juz_number - b.juz_number);
  juzsCache = unique;
  void saveOfflineMeta('juzs', unique);
  return unique;
}

export async function getMushafPage(pageNumber: number): Promise<MushafPageData> {
  const page = clampPage(pageNumber);
  const cached = pageCache.get(page);
  if (cached) return cached;

  const existing = inFlightPageRequests.get(page);
  if (existing) return existing;

  const request = (async (): Promise<MushafPageData> => {
    // 1. Built-in 100% offline Mushaf block bundle
    try {
      await ensureBlockLoaded(page);
      const fromBundle = pageCache.get(page);
      if (fromBundle) return fromBundle;
    } catch {
      // Continue to IndexedDB / online fallback
    }

    // 2. Legacy IndexedDB fallback
    const offline = await getOfflinePage(page);
    if (offline && offline.verses.length > 0) {
      pageCache.set(page, offline);
      return offline;
    }

    // 3. Online API fallback
    const allVerses: QuranVerse[] = [];
    let currentPage = 1;
    let hasNext = true;

    while (hasNext) {
      const url = `${QURAN_API_BASE}/verses/by_page/${page}?per_page=50&page=${currentPage}&language=fr&words=true&word_fields=text_qpc_hafs,text_uthmani,line_number,page_number,position&translations=136,31,85&fields=text_qpc_hafs,text_uthmani,verse_key,page_number,juz_number,hizb_number,rub_el_hizb_number,sajdah_number`;
      const data = await fetchJson<{
        verses: QuranVerse[];
        pagination?: { next_page: number | null };
      }>(url);

      for (const verse of data.verses) {
        const cleanedTranslations = verse.translations?.map((tr) => ({
          ...tr,
          text: stripHtmlTags(tr.text),
        }));
        allVerses.push({
          ...verse,
          translations: cleanedTranslations,
        });
      }

      if (data.pagination?.next_page) {
        currentPage = data.pagination.next_page;
      } else {
        hasNext = false;
      }
    }

    const surahIds: number[] = [];
    const surahSet = new Set<number>();
    for (const v of allVerses) {
      const { surahId } = parseVerseKey(v.verse_key);
      if (!surahSet.has(surahId)) {
        surahSet.add(surahId);
        surahIds.push(surahId);
      }
    }

    const first = allVerses[0];
    const result: MushafPageData = {
      pageNumber: page,
      verses: allVerses,
      juzNumber: first?.juz_number ?? 1,
      hizbNumber: first?.hizb_number ?? 1,
      rubElHizbNumber: first?.rub_el_hizb_number ?? 1,
      surahIds,
    };

    pageCache.set(page, result);
    void saveOfflinePage(result);
    return result;
  })().finally(() => {
    inFlightPageRequests.delete(page);
  });

  inFlightPageRequests.set(page, request);
  return request;
}

export function getCachedMushafPage(pageNumber: number): MushafPageData | undefined {
  return pageCache.get(clampPage(pageNumber));
}

export function prefetchMushafPages(pages: number[]): void {
  for (const p of pages) {
    const clamped = clampPage(p);
    if (!pageCache.has(clamped) && !inFlightPageRequests.has(clamped)) {
      void getMushafPage(clamped).catch(() => {});
    }
  }
}

export async function getPageForJuz(juzNumber: number): Promise<number> {
  const juz = Math.max(1, Math.min(30, juzNumber));
  try {
    const nav = await getNavIndex();
    const page = nav.juzPages[String(juz)];
    if (page) return page;
  } catch {
    // fallback online
  }

  const data = await fetchJson<{ verses: Array<{ page_number: number }> }>(
    `${QURAN_API_BASE}/verses/by_juz/${juz}?per_page=1&fields=page_number`,
  );
  return data.verses[0]?.page_number ?? 1;
}

export async function getPageForHizb(hizbNumber: number): Promise<number> {
  const hizb = Math.max(1, Math.min(60, hizbNumber));
  try {
    const nav = await getNavIndex();
    const page = nav.hizbPages[String(hizb)];
    if (page) return page;
  } catch {
    // fallback online
  }

  const data = await fetchJson<{ verses: Array<{ page_number: number }> }>(
    `${QURAN_API_BASE}/verses/by_hizb/${hizb}?per_page=1&fields=page_number`,
  );
  return data.verses[0]?.page_number ?? 1;
}

export async function getPageForRub(rubNumber: number): Promise<number> {
  const rub = Math.max(1, Math.min(240, rubNumber));
  try {
    const nav = await getNavIndex();
    const page = nav.rubPages[String(rub)];
    if (page) return page;
  } catch {
    // fallback online
  }

  const data = await fetchJson<{ verses: Array<{ page_number: number }> }>(
    `${QURAN_API_BASE}/verses/by_rub/${rub}?per_page=1&fields=page_number`,
  );
  return data.verses[0]?.page_number ?? 1;
}

export async function getPageForVerse(verseKey: string): Promise<number> {
  try {
    const nav = await getNavIndex();
    const page = nav.versePages[verseKey];
    if (page) return page;
  } catch {
    // fallback online
  }

  const data = await fetchJson<{ verse: { page_number: number } }>(
    `${QURAN_API_BASE}/verses/by_key/${encodeURIComponent(verseKey)}?fields=page_number`,
  );
  return data.verse?.page_number ?? 1;
}

export async function searchQuranVerses(
  query: string,
  signal?: AbortSignal,
): Promise<SearchVerseResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  // Search directly in bundled 100% offline 6,236-verse index
  try {
    const rows = await getLocalSearchIndex();
    if (signal?.aborted) return [];
    const normQuery = normalizeTextForSearch(trimmed);
    const matches: SearchVerseResult[] = [];
    for (const [verseKey, _page, textUthmani, trFr] of rows) {
      if (
        normalizeTextForSearch(textUthmani).includes(normQuery) ||
        normalizeTextForSearch(trFr).includes(normQuery) ||
        verseKey === trimmed
      ) {
        matches.push({
          verseKey,
          textUthmani,
          translationText: trFr || undefined,
        });
        if (matches.length >= 10) break;
      }
    }
    return matches;
  } catch {
    // Online fallback if local search index unavailable
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];
    const url = `${QURAN_API_BASE}/search?q=${encodeURIComponent(trimmed)}&size=8&language=fr`;
    const response = await fetch(url, { signal });
    if (!response.ok) return [];
    const data = (await response.json()) as {
      search?: {
        results?: Array<{
          verse_key: string;
          text?: string;
          translations?: Array<{ text: string }>;
        }>;
      };
    };
    return (data.search?.results ?? []).map((item) => ({
      verseKey: item.verse_key,
      textUthmani: item.text ?? '',
      translationText: item.translations?.[0]?.text
        ? stripHtmlTags(item.translations[0].text)
        : undefined,
    }));
  }
}
