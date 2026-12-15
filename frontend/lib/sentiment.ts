import type { PredictResponse } from '@/lib/sentimentApi';

export type SentimentCategory = 'Positif' | 'Netral' | 'Negatif' | 'Menunggu';

export interface SentimentKeyword {
  word: string;
  val: number;
}

export interface SentimentDistribution {
  positive: number;
  neutral: number;
  negative: number;
}

export interface SentimentResult {
  score: number;
  polarity: number;
  confidence: number;
  category: SentimentCategory;
  distribution: SentimentDistribution;
  keywords: SentimentKeyword[];
  toneSummary: string;
  detectedLanguage: string;
  source: 'pending' | 'api';
}

export type SampleKey = 'positif' | 'campuran' | 'negatif';

export interface HistoryEntry {
  id: string;
  text: string;
  sessionLabel: string;
  result: SentimentResult;
  timestamp: number;
}

export const DEFAULT_SESSION_LABEL = 'Ulasan Dramabox';

export const SAMPLES: Record<
  SampleKey,
  { label: string; text: string; sessionLabel: string }
> = {
  positif: {
    label: 'Ulasan Positif',
    sessionLabel: DEFAULT_SESSION_LABEL,
    text: 'Aplikasinya bagus banget, dramanya seru dan gambarnya jernih! Very good, bikin nagih nonton tiap malam.',
  },
  campuran: {
    label: 'Ulasan Campuran / Netral',
    sessionLabel: DEFAULT_SESSION_LABEL,
    text: 'Ceritanya lumayan menarik dan aktingnya oke, tapi iklannya tolong dikurangi sedikit biar makin nyaman.',
  },
  negatif: {
    label: 'Komplain / Negatif',
    sessionLabel: DEFAULT_SESSION_LABEL,
    text: 'Kebanyakan iklan, baru nonton 10 detik langsung disuruh bayar koin mahal banget. Not recommended!',
  },
};

const POSITIVE_KEYWORDS: Record<string, number> = {
  'very good': 14,
  'bikin nagih': 13,
  recommended: 12,
  seru: 12,
  bagus: 12,
  jernih: 10,
  menarik: 11,
  nyaman: 11,
  nagih: 11,
  gratis: 10,
  keren: 11,
  mantap: 12,
  lancar: 10,
  puas: 13,
  suka: 10,
  terbaik: 14,
  oke: 8,
  asik: 10,
  asyik: 10,
  jelas: 8,
  baper: 9,
  good: 10,
  great: 12,
  love: 13,
  amazing: 14,
  awesome: 13,
  best: 13,
  smooth: 10,
};

const NEGATIVE_KEYWORDS: Record<string, number> = {
  'not recommended': -16,
  'kebanyakan iklan': -15,
  'force close': -14,
  'tidak bisa': -12,
  scam: -16,
  penipuan: -16,
  penipu: -15,
  jelek: -14,
  buruk: -14,
  kecewa: -15,
  parah: -14,
  error: -13,
  crash: -14,
  loading: -10,
  buffering: -12,
  lag: -12,
  lemot: -12,
  lambat: -11,
  iklan: -10,
  iklannya: -10,
  koin: -9,
  berbayar: -11,
  bayar: -10,
  mahal: -12,
  boros: -10,
  susah: -10,
  ribet: -10,
  gagal: -13,
  uninstall: -14,
  paywall: -13,
  ads: -10,
  bad: -12,
  worst: -16,
  slow: -10,
  broken: -14,
  terrible: -15,
  disappointed: -14,
};

const ENGLISH_MARKERS =
  /\b(the|and|is|was|very|good|great|bad|slow|fast|love|amazing|broken|worst|not|recommended|scam|error|loading|ads|best|nice|app|drama|watch|coins?)\b/gi;
const INDONESIAN_MARKERS =
  /\b(dan|yang|sangat|banget|dengan|tidak|untuk|ini|itu|aplikasinya|aplikasi|dramanya|drama|ceritanya|aktingnya|iklannya|iklan|koin|bayar|berbayar|gratis|seru|bagus|jelek|mahal|nyaman|nonton|nagih|lumayan|tapi|biar|makin|baru|langsung|disuruh)\b/gi;

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function detectLanguageTag(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return 'ID / EN AUTO';
  const idMatches = (trimmed.match(INDONESIAN_MARKERS) || []).length;
  const enMatches = (trimmed.match(ENGLISH_MARKERS) || []).length;
  if (idMatches > 0 && enMatches > 0) return 'ID / EN MIX';
  if (enMatches > idMatches) return 'EN AUTO';
  if (idMatches > 0) return 'ID AUTO';
  return 'ID / EN AUTO';
}

export function scanDramaboxKeywords(rawInput: string): SentimentKeyword[] {
  const raw = rawInput.trim();
  if (!raw) return [];

  const found: SentimentKeyword[] = [];
  const matchedPhrases: string[] = [];

  // Gabungkan semua kata kunci, prioritaskan frasa multi-kata terlebih dahulu
  const allEntries: Array<{ word: string; val: number }> = [
    ...Object.entries(NEGATIVE_KEYWORDS).map(([word, val]) => ({ word, val })),
    ...Object.entries(POSITIVE_KEYWORDS).map(([word, val]) => ({ word, val })),
  ].sort((a, b) => {
    const aMulti = a.word.includes(' ') ? 1 : 0;
    const bMulti = b.word.includes(' ') ? 1 : 0;
    if (bMulti !== aMulti) return bMulti - aMulti;
    return Math.abs(b.val) - Math.abs(a.val);
  });

  for (const entry of allEntries) {
    // Hindari duplikasi kata tunggal yang sudah tercakup dalam frasa multi-kata
    // (mis. "recommended" di dalam "not recommended", "good" di dalam "very good", "iklan" di dalam "kebanyakan iklan")
    if (
      !entry.word.includes(' ') &&
      matchedPhrases.some((phrase) =>
        new RegExp(`\\b${escapeRegExp(entry.word)}\\b`, 'i').test(phrase)
      )
    ) {
      continue;
    }

    const pattern = new RegExp(`\\b${escapeRegExp(entry.word)}\\b`, 'i');
    if (pattern.test(raw)) {
      if (entry.word.includes(' ')) {
        matchedPhrases.push(entry.word);
      }
      found.push(entry);
    }
  }

  found.sort((a, b) => Math.abs(b.val) - Math.abs(a.val));
  return found.slice(0, 8);
}

export function createPendingResult(rawInput: string): SentimentResult {
  const raw = rawInput.trim();
  const keywords = scanDramaboxKeywords(raw);

  return {
    score: 0,
    polarity: 0,
    confidence: 0,
    category: 'Menunggu',
    distribution: { positive: 0, neutral: 0, negative: 0 },
    keywords,
    toneSummary: raw
      ? 'Klik tombol "Analisis Sentimen" untuk menjalankan prediksi model XLM-R Dramabox.'
      : 'Belum ada teks yang dianalisis. Ketik ulasan Dramabox atau pilih salah satu contoh di panel kiri.',
    detectedLanguage: detectLanguageTag(raw),
    source: 'pending',
  };
}

export function buildSentimentResultFromApi(
  data: PredictResponse
): SentimentResult {
  const keywords = scanDramaboxKeywords(data.text);
  const topWord = keywords[0]?.word;

  let toneSummary = `Model XLM-R mengklasifikasikan ulasan ini sebagai Netral (keyakinan ${data.confidence}%), mencerminkan nada seimbang atau campuran antara pujian dan catatan perbaikan.`;

  if (data.sentiment === 'Positif') {
    toneSummary = topWord
      ? `Model XLM-R mendeteksi sentimen Positif dengan keyakinan ${data.confidence}%. Sinyal kata kunci dominan meliputi "${topWord}".`
      : `Model XLM-R mendeteksi sentimen Positif dengan tingkat keyakinan ${data.confidence}%.`;
  } else if (data.sentiment === 'Negatif') {
    toneSummary = topWord
      ? `Model XLM-R mendeteksi sentimen Negatif dengan keyakinan ${data.confidence}%. Keluhan terindikasi terkait "${topWord}".`
      : `Model XLM-R mendeteksi sentimen Negatif dengan tingkat keyakinan ${data.confidence}%.`;
  }

  return {
    score: data.score_100,
    polarity: data.polarity,
    confidence: data.confidence,
    category: data.sentiment,
    distribution: {
      positive: data.scores.positif,
      neutral: data.scores.netral,
      negative: data.scores.negatif,
    },
    keywords,
    toneSummary,
    detectedLanguage: detectLanguageTag(data.text),
    source: 'api',
  };
}

export function slugifySessionLabel(label: string): string {
  const cleaned = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'ulasan-dramabox';
}
