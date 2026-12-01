import type {
  ChapterAudioData,
  ReciterInfo,
  VerseTimestamp,
  WordSegment,
} from '../types/audio';
import {
  getBundledMisharyAudioUrl,
  getOfflineChapterAudioMeta,
  isBundledMisharySurah,
  saveOfflineChapterAudioMeta,
} from './offlineAudioStorage';

const QURAN_API_BASE = 'https://api.quran.com/api/v4';
const ALQURAN_CLOUD_AUDIO_API = 'https://api.alquran.cloud/v1/edition/format/audio';
const ISLAMIC_NETWORK_AUDIO_CDN = 'https://cdn.islamic.network/quran/audio/128';
const ISLAMIC_NETWORK_SURAH_CDN = 'https://cdn.islamic.network/quran/audio-surah/128';
const CUSTOM_RECITERS_STORAGE_KEY = 'mushaf_custom_reciters_v1';

interface QuranComRecitation {
  id: number;
  reciter_name: string;
  style: string | null;
}

interface AlQuranCloudEdition {
  identifier: string;
  language: string;
  name: string;
  englishName: string;
  format: string;
  type: 'versebyverse' | 'surahbysurah' | 'translation' | string;
}

interface RecitersCatalogJson {
  qdc: QuranComRecitation[];
  aqc: AlQuranCloudEdition[];
}

interface NavIndexAudioMeta {
  chapterMeta?: Record<string, ChapterVerseMeta[]>;
}

interface RawChapterAudioResponse {
  audio_file?: {
    audio_url: string;
    timestamps?: Array<{
      verse_key: string;
      timestamp_from: number;
      timestamp_to: number;
      duration: number;
      segments?: number[][];
    }>;
  };
}

export interface ChapterVerseMeta {
  id: number;
  verse_key: string;
  verse_number: number;
  page_number: number;
}

let catalogCache: RecitersCatalogJson | null = null;
let misharyStarterCache: Record<string, ChapterAudioData> | null = null;
let navChapterMetaCache: Record<string, ChapterVerseMeta[]> | null = null;
const chapterAudioCache = new Map<string, ChapterAudioData>();
const chapterVerseMetaCache = new Map<number, ChapterVerseMeta[]>();

export const DEFAULT_MISHARY_RECITER: ReciterInfo = {
  id: 'qdc:7',
  numericId: 7,
  provider: 'qurancom',
  playbackMode: 'chapter_segments',
  name: 'Mishary Rashid Al-Afasy',
  style: null,
  syncPrecision: 'word',
  available: true,
};

export function invalidateChapterAudioCache(reciterId: string, chapterId: number): void {
  chapterAudioCache.delete(`${reciterId}:${chapterId}`);
}

const RECITER_FRENCH_NAMES: Record<string, string> = {
  'Mishari Rashid al-`Afasy': 'Mishary Rashid Al-Afasy',
  'Abdur-Rahman as-Sudais': 'Abdul Rahman Al-Sudais',
  'AbdulBaset AbdulSamad': 'Abdul Basit Abdus Samad',
  'Mohamed Siddiq al-Minshawi': 'Muhammad Siddiq Al-Minshawi',
  'Mahmoud Khalil Al-Husary': 'Mahmoud Khalil Al-Husary',
  'Hani ar-Rifai': 'Hani Ar-Rifai',
  'Abu Bakr al-Shatri': 'Abu Bakr Al-Shatri',
  'Sa`ud ash-Shuraym': 'Saoud Al-Shuraim',
  'Mohamed al-Tablawi': 'Muhammad Al-Tablawi',
};

const WORD_SEGMENT_CAPABLE_QDC_IDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);

const FALLBACK_QDC_RECITATIONS: QuranComRecitation[] = [
  { id: 7, reciter_name: 'Mishari Rashid al-`Afasy', style: null },
  { id: 2, reciter_name: 'AbdulBaset AbdulSamad', style: 'Murattal' },
  { id: 1, reciter_name: 'AbdulBaset AbdulSamad', style: 'Mujawwad' },
  { id: 3, reciter_name: 'Abdur-Rahman as-Sudais', style: null },
  { id: 9, reciter_name: 'Mohamed Siddiq al-Minshawi', style: 'Murattal' },
  { id: 8, reciter_name: 'Mohamed Siddiq al-Minshawi', style: 'Mujawwad' },
  { id: 6, reciter_name: 'Mahmoud Khalil Al-Husary', style: null },
  { id: 12, reciter_name: 'Mahmoud Khalil Al-Husary', style: 'Muallim' },
  { id: 5, reciter_name: 'Hani ar-Rifai', style: null },
  { id: 4, reciter_name: 'Abu Bakr al-Shatri', style: null },
  { id: 10, reciter_name: 'Sa`ud ash-Shuraym', style: null },
  { id: 11, reciter_name: 'Mohamed al-Tablawi', style: null },
];

function normalizeSearchStr(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[`'’-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getCustomReciters(): ReciterInfo[] {
  try {
    const raw = localStorage.getItem(CUSTOM_RECITERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ReciterInfo[];
    return Array.isArray(parsed)
      ? parsed.map((r) => ({ ...r, isCustom: true, available: true }))
      : [];
  } catch {
    return [];
  }
}

function persistCustomReciters(list: ReciterInfo[]): void {
  try {
    localStorage.setItem(CUSTOM_RECITERS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export function saveCustomReciter(reciter: ReciterInfo): ReciterInfo[] {
  const existing = getCustomReciters();
  const normalized: ReciterInfo = { ...reciter, isCustom: true, available: true };
  const withoutSame = existing.filter((r) => r.id !== normalized.id);
  const next = [normalized, ...withoutSame];
  persistCustomReciters(next);
  return next;
}

export function removeCustomReciter(reciterId: string): ReciterInfo[] {
  const next = getCustomReciters().filter((r) => r.id !== reciterId);
  persistCustomReciters(next);
  return next;
}

async function loadBundledCatalog(): Promise<RecitersCatalogJson> {
  if (catalogCache) return catalogCache;
  try {
    const res = await fetch('/data/reciters-catalog.json');
    if (res.ok) {
      const json = (await res.json()) as RecitersCatalogJson;
      catalogCache = json;
      return json;
    }
  } catch {
    // Fallback below
  }
  return { qdc: FALLBACK_QDC_RECITATIONS, aqc: [] };
}

async function loadMisharyStarter(): Promise<Record<string, ChapterAudioData>> {
  if (misharyStarterCache) return misharyStarterCache;
  try {
    const res = await fetch('/data/mishary-starter.json');
    if (res.ok) {
      const json = (await res.json()) as Record<string, ChapterAudioData>;
      misharyStarterCache = json;
      return json;
    }
  } catch {
    // Ignore
  }
  return {};
}

function mapQdcRecitation(rec: QuranComRecitation): ReciterInfo {
  const displayName = RECITER_FRENCH_NAMES[rec.reciter_name] ?? rec.reciter_name;
  const hasWordSync = WORD_SEGMENT_CAPABLE_QDC_IDS.has(rec.id);
  return {
    id: `qdc:${rec.id}`,
    numericId: rec.id,
    provider: 'qurancom',
    playbackMode: 'chapter_segments',
    name: displayName,
    style: rec.style,
    syncPrecision: hasWordSync ? 'word' : 'verse',
    available: true,
  };
}

function mapAqcEdition(ed: AlQuranCloudEdition): ReciterInfo | null {
  if (ed.format !== 'audio') return null;
  // Skip non-Quran translation-only voiceovers unless explicitly kept as surah audio
  const isSurahMode = ed.type === 'surahbysurah';
  const playbackMode = isSurahMode ? 'full_surah' : 'per_verse';
  return {
    id: `in:${ed.identifier}`,
    editionIdentifier: ed.identifier,
    provider: 'islamicnetwork',
    playbackMode,
    name: ed.englishName || ed.name,
    arabicName: ed.name,
    style: isSurahMode ? 'Sourate complète' : 'Murattal',
    syncPrecision: 'verse',
    available: true,
  };
}

export async function getAvailableReciters(): Promise<ReciterInfo[]> {
  let qdcSource: QuranComRecitation[] = [];

  try {
    const response = await fetch(`${QURAN_API_BASE}/resources/recitations`);
    if (response.ok) {
      const data = (await response.json()) as { recitations: QuranComRecitation[] };
      if (Array.isArray(data.recitations) && data.recitations.length > 0) {
        qdcSource = data.recitations;
      }
    }
  } catch {
    // Offline: use bundled catalog
  }

  if (qdcSource.length === 0) {
    const bundled = await loadBundledCatalog();
    qdcSource = bundled.qdc.length > 0 ? bundled.qdc : FALLBACK_QDC_RECITATIONS;
  }

  const qdcReciters: ReciterInfo[] = qdcSource.map(mapQdcRecitation);

  const preferredOrder = [7, 2, 1, 3, 9, 8, 6, 12, 5, 4, 10, 11];
  qdcReciters.sort((a, b) => {
    const idxA = preferredOrder.indexOf(a.numericId ?? 999);
    const idxB = preferredOrder.indexOf(b.numericId ?? 999);
    return (idxA === -1 ? 999 : idxA) - (idxB === -1 ? 999 : idxB);
  });

  const extraDefaults: ReciterInfo[] = [
    {
      id: 'in:ar.mahermuaiqly',
      editionIdentifier: 'ar.mahermuaiqly',
      provider: 'islamicnetwork',
      playbackMode: 'per_verse',
      name: 'Maher Al-Muaiqly',
      arabicName: 'ماهر المعيقلي',
      style: 'Murattal',
      syncPrecision: 'verse',
      available: true,
    },
  ];

  const defaults = [
    ...qdcReciters.slice(0, 4),
    ...extraDefaults,
    ...qdcReciters.slice(4),
  ];

  const customReciters = getCustomReciters();
  const seenIds = new Set(defaults.map((r) => r.id));
  const merged = [...defaults];
  for (const c of customReciters) {
    if (!seenIds.has(c.id)) {
      seenIds.add(c.id);
      merged.push({ ...c, isCustom: true });
    }
  }

  return merged;
}

export async function searchReciterCatalog(query: string): Promise<ReciterInfo[]> {
  const bundled = await loadBundledCatalog();
  let aqcList = bundled.aqc;
  let qdcList = bundled.qdc;

  // Optionally refresh from AlQuran Cloud API when online
  if (typeof navigator === 'undefined' || navigator.onLine) {
    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(ALQURAN_CLOUD_AUDIO_API, { signal: controller.signal });
      window.clearTimeout(timeout);
      if (res.ok) {
        const json = (await res.json()) as { data?: AlQuranCloudEdition[] };
        if (Array.isArray(json.data) && json.data.length > 0) {
          aqcList = json.data.filter(
            (e) => e.language === 'ar' && e.format === 'audio',
          );
        }
      }
    } catch {
      // Offline or timeout: keep bundled 176+ reciters catalog
    }
  }

  const results: ReciterInfo[] = [];
  const seenIds = new Set<string>();

  for (const q of qdcList) {
    const mapped = mapQdcRecitation(q);
    if (!seenIds.has(mapped.id)) {
      seenIds.add(mapped.id);
      results.push(mapped);
    }
  }

  for (const ed of aqcList) {
    // Skip duplicate -2 suffix entries from AlQuran Cloud if base identifier exists
    if (ed.identifier.endsWith('-2')) continue;
    const mapped = mapAqcEdition(ed);
    if (mapped && !seenIds.has(mapped.id)) {
      seenIds.add(mapped.id);
      results.push(mapped);
    }
  }

  const normalizedQuery = normalizeSearchStr(query);
  if (!normalizedQuery) {
    return results;
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  return results.filter((rec) => {
    const haystack = normalizeSearchStr(
      `${rec.name} ${rec.arabicName ?? ''} ${rec.style ?? ''} ${rec.editionIdentifier ?? ''}`,
    );
    return tokens.every((t) => haystack.includes(t));
  });
}

export async function getChapterVerseMeta(chapterId: number): Promise<ChapterVerseMeta[]> {
  const cached = chapterVerseMetaCache.get(chapterId);
  if (cached) return cached;

  // 1. Read bundled offline nav-index.json first (zero network required)
  if (!navChapterMetaCache) {
    try {
      const res = await fetch('/data/nav-index.json');
      if (res.ok) {
        const json = (await res.json()) as NavIndexAudioMeta;
        if (json.chapterMeta) {
          navChapterMetaCache = json.chapterMeta;
        }
      }
    } catch {
      // Fall back to API below
    }
  }

  const bundledMeta = navChapterMetaCache?.[String(chapterId)];
  if (bundledMeta && bundledMeta.length > 0) {
    chapterVerseMetaCache.set(chapterId, bundledMeta);
    return bundledMeta;
  }

  // 2. Fallback online API if needed
  const all: ChapterVerseMeta[] = [];
  let page = 1;
  let hasNext = true;

  while (hasNext) {
    const res = await fetch(
      `${QURAN_API_BASE}/verses/by_chapter/${chapterId}?per_page=300&page=${page}&fields=verse_key,verse_number,page_number`,
    );
    if (!res.ok) {
      throw new Error(`Erreur chargement métadonnées sourate ${chapterId}`);
    }
    const json = (await res.json()) as {
      verses: ChapterVerseMeta[];
      pagination?: { next_page: number | null };
    };
    all.push(...json.verses);
    if (json.pagination?.next_page) {
      page = json.pagination.next_page;
    } else {
      hasNext = false;
    }
  }

  chapterVerseMetaCache.set(chapterId, all);
  return all;
}

export async function getChapterAudio(
  reciter: ReciterInfo,
  chapterId: number,
): Promise<ChapterAudioData> {
  const cacheKey = `${reciter.id}:${chapterId}`;
  const cached = chapterAudioCache.get(cacheKey);
  if (cached) return cached;

  // 1. Embedded Mishary starter surahs (1, 112, 113, 114)
  if (isBundledMisharySurah(reciter.id, chapterId)) {
    const starterMap = await loadMisharyStarter();
    const starter = starterMap[String(chapterId)];
    if (starter) {
      const bundledResult: ChapterAudioData = {
        ...starter,
        audioUrl: getBundledMisharyAudioUrl(chapterId),
      };
      chapterAudioCache.set(cacheKey, bundledResult);
      return bundledResult;
    }
  }

  // 2. Offline IndexedDB chapter metadata (timestamps + audioUrl)
  const offlineMeta = await getOfflineChapterAudioMeta(reciter.id, chapterId);
  if (offlineMeta) {
    chapterAudioCache.set(cacheKey, offlineMeta);
    return offlineMeta;
  }

  // 3. Quran.com chapter audio with word & verse segments
  if (reciter.provider === 'qurancom' && reciter.numericId) {
    const res = await fetch(
      `${QURAN_API_BASE}/chapter_recitations/${reciter.numericId}/${chapterId}?segments=true`,
    );
    if (!res.ok) {
      throw new Error(`Audio indisponible pour ${reciter.name} (Sourate ${chapterId}).`);
    }
    const json = (await res.json()) as RawChapterAudioResponse;
    const af = json.audio_file;
    if (!af?.audio_url) {
      throw new Error(`Fichier audio introuvable pour ${reciter.name}.`);
    }

    let hasWordSegments = false;
    const timestamps: VerseTimestamp[] = (af.timestamps ?? []).map((t) => {
      const cleanSegments: WordSegment[] = [];
      if (Array.isArray(t.segments)) {
        for (const seg of t.segments) {
          if (
            Array.isArray(seg) &&
            seg.length >= 3 &&
            typeof seg[0] === 'number' &&
            typeof seg[1] === 'number' &&
            typeof seg[2] === 'number'
          ) {
            cleanSegments.push([seg[0], seg[1], seg[2]]);
          }
        }
      }
      if (cleanSegments.length > 0) hasWordSegments = true;
      return {
        verse_key: t.verse_key,
        timestamp_from: t.timestamp_from,
        timestamp_to: t.timestamp_to,
        duration: t.duration,
        segments: cleanSegments,
      };
    });

    const result: ChapterAudioData = {
      reciterId: reciter.id,
      chapterId,
      audioUrl: af.audio_url,
      timestamps,
      hasWordSegments,
    };
    chapterAudioCache.set(cacheKey, result);
    void saveOfflineChapterAudioMeta(result);
    return result;
  }

  // 4. Full-surah CDN provider (Islamic Network audio-surah)
  if (reciter.playbackMode === 'full_surah' && reciter.editionIdentifier) {
    const result: ChapterAudioData = {
      reciterId: reciter.id,
      chapterId,
      audioUrl: getFullSurahAudioUrl(reciter.editionIdentifier, chapterId),
      timestamps: [],
      hasWordSegments: false,
    };
    chapterAudioCache.set(cacheKey, result);
    void saveOfflineChapterAudioMeta(result);
    return result;
  }

  // 5. Per-ayah provider (Islamic Network CDN)
  const meta = await getChapterVerseMeta(chapterId);
  const result: ChapterAudioData = {
    reciterId: reciter.id,
    chapterId,
    audioUrl: `${ISLAMIC_NETWORK_AUDIO_CDN}/${reciter.editionIdentifier}/${meta[0]?.id ?? 1}.mp3`,
    timestamps: [],
    hasWordSegments: false,
  };
  chapterAudioCache.set(cacheKey, result);
  return result;
}

export function getPerVerseAudioUrl(editionIdentifier: string, globalVerseId: number): string {
  return `${ISLAMIC_NETWORK_AUDIO_CDN}/${editionIdentifier}/${globalVerseId}.mp3`;
}

export function getFullSurahAudioUrl(editionIdentifier: string, surahId: number): string {
  return `${ISLAMIC_NETWORK_SURAH_CDN}/${editionIdentifier}/${surahId}.mp3`;
}
