'use client';

import React, { useState } from 'react';
import {
  Terminal,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Sparkles,
  Loader2,
  AlertCircle,
  X,
} from 'lucide-react';
import {
  SAMPLES,
  SampleKey,
  slugifySessionLabel,
} from '@/lib/sentiment';

interface InputAnalyzerWindowProps {
  text: string;
  sessionLabel: string;
  isAnalyzing: boolean;
  apiError: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  onTextChange: (value: string) => void;
  onSessionLabelChange: (value: string) => void;
  onSelectSample: (key: SampleKey) => void;
  onClear: () => void;
  onAnalyze: () => void;
  onHistoryBack: () => void;
  onHistoryForward: () => void;
  onDismissError: () => void;
}

export default function InputAnalyzerWindow({
  text,
  sessionLabel,
  isAnalyzing,
  apiError,
  canGoBack,
  canGoForward,
  textareaRef,
  onTextChange,
  onSessionLabelChange,
  onSelectSample,
  onClear,
  onAnalyze,
  onHistoryBack,
  onHistoryForward,
  onDismissError,
}: InputAnalyzerWindowProps) {
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const trimmed = text.trim();
  const wordCount = trimmed ? trimmed.split(/\s+/).length : 0;
  const charCount = text.length;
  const addressSlug = slugifySessionLabel(sessionLabel);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isAnalyzing) {
        onAnalyze();
      }
    }
  };

  return (
    <article
      data-component-id="card-action"
      data-component-type="card"
      data-component-variant="action"
      className="y2k-window-shadow rounded-md border-2 border-window-border bg-light-surface-container-lowest overflow-hidden flex flex-col"
    >
      {/* OS Window Title Bar (Cyber Teal) */}
      <header className="flex items-center justify-between gap-2 px-4 py-2 bg-light-secondary text-light-on-secondary border-b-2 border-window-border">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
          <h2 className="font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold truncate">
            INPUT_ANALYZER.EXE
          </h2>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setIsMinimized((prev) => !prev)}
            title={isMinimized ? 'Pulihkan jendela' : 'Kecilkan jendela'}
            aria-label={isMinimized ? 'Pulihkan jendela' : 'Kecilkan jendela'}
            className="w-6 h-6 rounded-sm bg-light-surface-container-lowest text-light-on-surface border-2 border-window-border flex items-center justify-center font-label text-[12px] font-bold hover:bg-light-surface-container transition-colors cursor-pointer"
          >
            _
          </button>
          <button
            type="button"
            onClick={() => {
              if (isMinimized) setIsMinimized(false);
              setIsExpanded((prev) => !prev);
            }}
            title={isExpanded ? 'Ukuran normal' : 'Perluas editor'}
            aria-label={isExpanded ? 'Ukuran normal' : 'Perluas editor'}
            className="w-6 h-6 rounded-sm bg-light-surface-container-lowest text-light-on-surface border-2 border-window-border flex items-center justify-center font-label text-[12px] font-bold hover:bg-light-surface-container transition-colors cursor-pointer"
          >
            □
          </button>
          <button
            type="button"
            onClick={() => {
              if (isMinimized) {
                setIsMinimized(false);
              } else {
                onClear();
              }
            }}
            title="Bersihkan input"
            aria-label="Bersihkan input"
            className="w-6 h-6 rounded-sm bg-light-surface-container-lowest text-light-on-surface border-2 border-window-border flex items-center justify-center font-label text-[12px] font-bold hover:bg-light-error-container hover:text-light-on-error-container transition-colors cursor-pointer"
          >
            ×
          </button>
        </div>
      </header>

      {!isMinimized && (
        <>
          {/* Retro Browser Address Bar */}
          <div className="flex items-center gap-2 px-4 py-2 bg-light-surface-container border-b-2 border-window-border">
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onHistoryBack}
                disabled={!canGoBack}
                title="Riwayat sebelumnya"
                aria-label="Riwayat sebelumnya"
                className="w-7 h-7 rounded-sm border-2 border-window-border bg-light-surface-container-lowest flex items-center justify-center text-light-on-surface disabled:opacity-40 disabled:cursor-not-allowed hover:bg-light-surface-container-high transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onHistoryForward}
                disabled={!canGoForward}
                title="Riwayat berikutnya"
                aria-label="Riwayat berikutnya"
                className="w-7 h-7 rounded-sm border-2 border-window-border bg-light-surface-container-lowest flex items-center justify-center text-light-on-surface disabled:opacity-40 disabled:cursor-not-allowed hover:bg-light-surface-container-high transition-colors cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 px-4 py-1 rounded-full border-2 border-window-border bg-light-surface-container-lowest font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant truncate">
              senti://workspace/{addressSlug}
            </div>
          </div>

          {/* Window Body */}
          <div className="p-4 lg:p-6 flex flex-col gap-4">
            {/* Preset Sample Chips */}
            <div className="flex flex-col gap-1">
              <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant">
                MUAT CONTOH CEPAT:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSelectSample('positif')}
                  className={`px-4 py-1 rounded-full border-2 border-window-border bg-light-secondary-container text-light-on-secondary-container font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold transition-transform duration-100 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    text === SAMPLES.positif.text
                      ? 'ring-2 ring-window-border ring-offset-1'
                      : ''
                  }`}
                >
                  {SAMPLES.positif.label}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSample('campuran')}
                  className={`px-4 py-1 rounded-full border-2 border-window-border bg-light-surface-container-high text-light-tertiary font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold transition-transform duration-100 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    text === SAMPLES.campuran.text
                      ? 'ring-2 ring-window-border ring-offset-1'
                      : ''
                  }`}
                >
                  {SAMPLES.campuran.label}
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSample('negatif')}
                  className={`px-4 py-1 rounded-full border-2 border-window-border bg-light-error-container text-light-on-error-container font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold transition-transform duration-100 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    text === SAMPLES.negatif.text
                      ? 'ring-2 ring-window-border ring-offset-1'
                      : ''
                  }`}
                >
                  {SAMPLES.negatif.label}
                </button>
              </div>
            </div>

            {/* Textarea Input */}
            <label htmlFor="sentiment-input" className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface">
                  TEKS / ULASAN UNTUK DIANALISIS
                </span>
                <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant tabular-nums">
                  {wordCount} kata • {charCount} karakter
                </span>
              </div>
              <textarea
                ref={textareaRef}
                id="sentiment-input"
                rows={isExpanded ? 12 : 8}
                value={text}
                onChange={(e) => onTextChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Tempelkan ulasan aplikasi Dramabox di sini (bahasa Indonesia atau Inggris)..."
                className="y2k-inset w-full rounded border-2 border-window-border bg-light-surface-container-low p-4 font-body text-[16px] leading-[24px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary resize-y"
              />
            </label>

            {/* Context Tag Input */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label
                data-component-id="input-field-text"
                data-component-type="input-field"
                data-component-variant="text"
                className="flex flex-col gap-1"
              >
                <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface">
                  Label Sesi (Opsional)
                </span>
                <input
                  id="session-label"
                  type="text"
                  value={sessionLabel}
                  onChange={(e) => onSessionLabelChange(e.target.value)}
                  placeholder="Contoh: Ulasan Dramabox"
                  className="w-full px-4 py-2 rounded border-2 border-window-border bg-light-surface-container-lowest text-light-on-surface font-body text-[14px] leading-[20px] focus:outline-none focus:ring-2 focus:ring-light-primary"
                />
              </label>

              <div className="flex flex-col gap-1 justify-end">
                <div className="px-4 py-2 rounded border-2 border-window-border bg-light-surface-container flex items-center justify-between gap-2">
                  <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant">
                    MODE SKOR
                  </span>
                  <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface">
                    0–100 + POLARITAS
                  </span>
                </div>
              </div>
            </div>

            {apiError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-2 px-4 py-3 rounded border-2 border-window-border bg-light-error-container text-light-on-error-container"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <p className="font-body text-[13px] leading-[18px]">
                    {apiError}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onDismissError}
                  aria-label="Tutup peringatan"
                  className="p-0.5 rounded hover:bg-black/10 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>

          {/* Action Footer */}
          <footer className="flex flex-wrap items-center justify-between gap-4 px-4 lg:px-6 py-4 bg-light-surface-container-low border-t-2 border-window-border">
            <button
              id="clear-btn"
              data-component-id="button-secondary"
              data-component-type="button"
              data-component-variant="secondary"
              type="button"
              onClick={onClear}
              className="y2k-btn-shadow inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-light-surface-container-lowest text-light-on-surface border-2 border-window-border font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold transition-transform duration-100 ease-out hover:bg-light-surface-container cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>Bersihkan</span>
            </button>

            <button
              id="analyze-btn"
              data-component-id="button-with-icon"
              data-component-type="button"
              data-component-variant="with-icon"
              type="button"
              disabled={isAnalyzing}
              onClick={onAnalyze}
              className="y2k-btn-shadow inline-flex items-center justify-center gap-2 px-6 py-2 rounded bg-light-primary text-light-on-primary border-2 border-window-border font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold transition-transform duration-100 ease-out disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap shrink-0"
            >
              {isAnalyzing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              <span>{isAnalyzing ? 'Menganalisis...' : 'Analisis Sentimen'}</span>
            </button>
          </footer>
        </>
      )}
    </article>
  );
}