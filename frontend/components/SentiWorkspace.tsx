'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { BarChart3, Copy, Check } from 'lucide-react';
import {
  DEFAULT_SESSION_LABEL,
  SAMPLES,
  SampleKey,
  SentimentResult,
  HistoryEntry,
  createPendingResult,
  buildSentimentResultFromApi,
  escapeRegExp,
} from '@/lib/sentiment';
import {
  checkBackendHealth,
  predictSentiment,
  SentimentApiError,
} from '@/lib/sentimentApi';
import InputAnalyzerWindow from '@/components/InputAnalyzerWindow';
import ScoreMeterWindow from '@/components/ScoreMeterWindow';
import KeywordsScanWindow from '@/components/KeywordsScanWindow';

const STORAGE_KEY = 'sentios_dramabox_history_v2';

type EngineStatus = 'checking' | 'ready' | 'offline';

const INITIAL_TEXT = SAMPLES.positif.text;
const INITIAL_LABEL = DEFAULT_SESSION_LABEL;
const INITIAL_RESULT = createPendingResult(INITIAL_TEXT);

export default function SentiWorkspace() {
  const [text, setText] = useState<string>(INITIAL_TEXT);
  const [sessionLabel, setSessionLabel] = useState<string>(INITIAL_LABEL);
  const [result, setResult] = useState<SentimentResult>(INITIAL_RESULT);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('checking');
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const [history, setHistory] = useState<HistoryEntry[]>([
    {
      id: 'initial',
      text: INITIAL_TEXT,
      sessionLabel: INITIAL_LABEL,
      result: INITIAL_RESULT,
      timestamp: 0,
    },
  ]);
  const [historyIndex, setHistoryIndex] = useState<number>(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    checkBackendHealth(controller.signal)
      .then((health) => {
        if (health?.status === 'ready') {
          setEngineStatus('ready');
        } else {
          setEngineStatus('offline');
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setEngineStatus('offline');
      });

    return () => controller.abort();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as HistoryEntry[];
          if (Array.isArray(parsed) && parsed.length > 0) {
            const validEntries = parsed.filter(
              (e) =>
                typeof e?.text === 'string' &&
                typeof e?.sessionLabel === 'string' &&
                e?.result &&
                typeof e.result.score === 'number'
            );
            if (validEntries.length > 0) {
              const latest = validEntries[validEntries.length - 1];
              setHistory(validEntries);
              setHistoryIndex(validEntries.length - 1);
              setText(latest.text);
              setSessionLabel(latest.sessionLabel);
              setResult(latest.result);
            }
          }
        }
      } catch {
        // Ignore malformed local storage
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const persistHistory = useCallback((entries: HistoryEntry[]) => {
    try {
      const trimmed = entries.slice(-20);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const pushHistory = useCallback(
    (entryText: string, entryLabel: string, entryResult: SentimentResult) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        const last = sliced[sliced.length - 1];
        if (
          last &&
          last.text === entryText &&
          last.sessionLabel === entryLabel &&
          last.result.score === entryResult.score &&
          last.result.source === entryResult.source
        ) {
          return sliced;
        }
        const nextEntry: HistoryEntry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          text: entryText,
          sessionLabel: entryLabel,
          result: entryResult,
          timestamp: Date.now(),
        };
        const next = [...sliced, nextEntry].slice(-20);
        setHistoryIndex(next.length - 1);
        persistHistory(next);
        return next;
      });
    },
    [historyIndex, persistHistory]
  );

  const handleTextChange = (value: string) => {
    setText(value);
    setApiError(null);
    setResult(createPendingResult(value));
  };

  const handleSelectSample = (key: SampleKey) => {
    const sample = SAMPLES[key];
    const pending = createPendingResult(sample.text);
    setText(sample.text);
    setSessionLabel(sample.sessionLabel);
    setResult(pending);
    setApiError(null);
  };

  const handleClear = () => {
    setText('');
    setApiError(null);
    setResult(createPendingResult(''));
    textareaRef.current?.focus();
  };

  const handleAnalyze = async () => {
    const trimmed = text.trim();
    if (!trimmed) {
      setApiError(
        'Teks ulasan tidak boleh kosong. Masukkan ulasan Dramabox terlebih dahulu.'
      );
      textareaRef.current?.focus();
      return;
    }

    setIsAnalyzing(true);
    setApiError(null);

    try {
      const data = await predictSentiment(trimmed);
      const apiResult = buildSentimentResultFromApi(data);

      setEngineStatus('ready');
      setResult(apiResult);
      pushHistory(trimmed, sessionLabel, apiResult);
    } catch (err) {
      if (err instanceof SentimentApiError && err.isNetworkError) {
        setEngineStatus('offline');
      }
      setApiError(
        err instanceof Error
          ? err.message
          : 'Gagal terhubung ke backend analisis sentimen. Pastikan server FastAPI aktif.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleHistoryBack = () => {
    if (historyIndex <= 0) return;
    const targetIdx = historyIndex - 1;
    const entry = history[targetIdx];
    if (entry) {
      setHistoryIndex(targetIdx);
      setText(entry.text);
      setSessionLabel(entry.sessionLabel);
      setResult(entry.result);
      setApiError(null);
    }
  };

  const handleHistoryForward = () => {
    if (historyIndex >= history.length - 1) return;
    const targetIdx = historyIndex + 1;
    const entry = history[targetIdx];
    if (entry) {
      setHistoryIndex(targetIdx);
      setText(entry.text);
      setSessionLabel(entry.sessionLabel);
      setResult(entry.result);
      setApiError(null);
    }
  };

  const handleHighlightKeyword = (word: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const match = new RegExp(`\\b${escapeRegExp(word)}\\b`, 'i').exec(text);
    if (match && typeof match.index === 'number') {
      el.focus();
      el.setSelectionRange(match.index, match.index + match[0].length);
    }
  };

  const handleCopyReport = async () => {
    const polarityStr =
      result.category === 'Menunggu'
        ? '0.00'
        : `${result.polarity > 0 ? '+' : ''}${result.polarity.toFixed(2)}`;
    const kwList =
      result.keywords.length > 0
        ? result.keywords
            .map((k) => `${k.word} (${k.val > 0 ? '+' : ''}${k.val})`)
            .join(', ')
        : '-';
    const report = [
      `SentiOS Report — ${sessionLabel || 'Analisis Umum'}`,
      `Skor: ${result.score}/100 (${result.category}) | Polaritas: ${polarityStr} | ${result.category === 'Netral' ? 'Keseimbangan' : 'Keyakinan'}: ${result.confidence}%`,
      `Bobot relatif: Positif ${result.distribution.positive}% · Netral ${result.distribution.neutral}% · Negatif ${result.distribution.negative}%`,
      `Kata Kunci: ${kwList}`,
      `Ringkasan: ${result.toneSummary}`,
    ].join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(report);
      }
    } catch {
      // Ignore clipboard permission errors
    }

    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="y2k-grid-bg min-h-screen flex flex-col">
        {/* Top OS Taskbar */}
        <header className="sticky top-0 z-30 bg-light-surface-container-lowest border-b-2 border-window-border px-4 lg:px-8 py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded border-2 border-window-border bg-light-primary text-light-on-primary flex items-center justify-center shrink-0">
                <BarChart3 className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-headline text-[18px] leading-[24px] font-bold text-light-on-surface whitespace-nowrap shrink-0">
                  SentiOS
                </span>
                <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant whitespace-nowrap shrink-0">
                  v2.4 // ANALYZER
                </span>
              </div>
            </div>

            <nav
              aria-label="Menu sistem"
              className="flex flex-wrap items-center gap-2"
            >
              <span
                role="status"
                aria-label={
                  engineStatus === 'offline'
                    ? 'Mesin sentimen offline'
                    : engineStatus === 'checking'
                    ? 'Memeriksa status mesin sentimen'
                    : 'Mesin sentimen aktif'
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-surface-container border-2 border-window-border font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface whitespace-nowrap shrink-0"
              >
                <span
                  className={`inline-block w-2.5 h-2.5 rounded-full border border-window-border ${
                    isAnalyzing || engineStatus === 'checking'
                      ? 'bg-light-tertiary-container animate-pulse'
                      : engineStatus === 'offline'
                      ? 'bg-light-error'
                      : 'bg-light-secondary'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {isAnalyzing
                    ? 'SCANNING'
                    : engineStatus === 'offline'
                    ? 'ENGINE OFFLINE'
                    : engineStatus === 'checking'
                    ? 'CHECKING...'
                    : 'ENGINE READY'}
                </span>
              </span>

              <button
                id="copy-report-btn"
                data-component-id="button-secondary"
                data-component-type="button"
                data-component-variant="secondary"
                type="button"
                onClick={handleCopyReport}
                className="y2k-btn-shadow inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-light-surface-container-lowest text-light-on-surface border-2 border-window-border font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold transition-transform duration-100 ease-out hover:bg-light-surface-container cursor-pointer whitespace-nowrap shrink-0"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-light-secondary" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{copied ? 'Tersalin!' : 'Salin Laporan'}</span>
              </button>
            </nav>
          </div>
        </header>

        {/* Main Desktop Workspace */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 lg:px-8 py-6 lg:py-8 flex flex-col gap-6">
          {/* Page Intro Banner Window */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-4 bg-light-surface-container-lowest border-2 border-window-border rounded-md p-4 lg:p-6 y2k-window-shadow"
          >
            <div className="flex flex-col gap-1">
              <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-secondary">
                MODUL_01 // ANALISIS TEKS &amp; SKOR REAL-TIME
              </span>
              <h1 className="font-headline text-[32px] leading-[38px] tracking-[-0.25px] font-bold text-light-on-surface text-balance">
                Analisis Sentimen &amp; Skor Teks
              </h1>
              <p className="font-body text-[14px] leading-[20px] text-light-on-surface-variant text-pretty max-w-prose">
                Tempelkan ulasan aplikasi Dramabox (bahasa Indonesia atau
                Inggris) untuk menghitung skor sentimen 0–100 menggunakan model
                XLM-R dan memindai kata kunci pemicu.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="px-4 py-2 rounded border-2 border-window-border bg-light-surface-container text-right">
                <span className="block font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant">
                  BAHASA DETEKSI
                </span>
                <span className="font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold text-light-primary whitespace-nowrap">
                  {result.detectedLanguage}
                </span>
              </div>
            </div>
          </motion.section>

          {/* 2-Column OS Windows Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN (7 cols): Input Analyzer Window */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7"
            >
              <InputAnalyzerWindow
                text={text}
                sessionLabel={sessionLabel}
                isAnalyzing={isAnalyzing}
                apiError={apiError}
                canGoBack={historyIndex > 0}
                canGoForward={historyIndex < history.length - 1}
                textareaRef={textareaRef}
                onTextChange={handleTextChange}
                onSessionLabelChange={setSessionLabel}
                onSelectSample={handleSelectSample}
                onClear={handleClear}
                onAnalyze={handleAnalyze}
                onHistoryBack={handleHistoryBack}
                onHistoryForward={handleHistoryForward}
                onDismissError={() => setApiError(null)}
              />
            </motion.section>

            {/* RIGHT COLUMN (5 cols): Score Meter + Keyword Breakdown Windows */}
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 flex flex-col gap-6"
            >
              <ScoreMeterWindow result={result} isAnalyzing={isAnalyzing} />
              <KeywordsScanWindow
                result={result}
                hasText={text.trim().length > 0}
                onHighlightKeyword={handleHighlightKeyword}
              />
            </motion.section>
          </div>
        </main>

        {/* Retro OS Bottom Status Bar */}
        <footer className="bg-light-surface-container-lowest border-t-2 border-window-border px-4 lg:px-8 py-2">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant">
            <span>SentiOS // Sentiment Scoring System</span>
            <span className="tabular-nums">
              {history.length > 1 ? `RIWAYAT: ${history.length} • ` : ''}
              STATUS: {engineStatus === 'offline' ? 'OFFLINE' : 'ONLINE'} • SKALA 0–100
            </span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}