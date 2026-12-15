'use client';

import React from 'react';
import { Tag } from 'lucide-react';
import { SentimentResult } from '@/lib/sentiment';

interface KeywordsScanWindowProps {
  result: SentimentResult;
  hasText: boolean;
  onHighlightKeyword: (word: string) => void;
}

export default function KeywordsScanWindow({
  result,
  hasText,
  onHighlightKeyword,
}: KeywordsScanWindowProps) {
  const { keywords, toneSummary } = result;

  return (
    <article
      data-component-id="card-elevated"
      data-component-type="card"
      data-component-variant="elevated"
      className="y2k-window-shadow rounded-md border-2 border-window-border bg-light-surface-container-lowest overflow-hidden"
    >
      {/* Window Title Bar (Solar Amber / Tertiary) */}
      <header className="flex items-center justify-between gap-2 px-4 py-2 bg-light-tertiary text-light-on-tertiary border-b-2 border-window-border">
        <div className="flex items-center gap-2 min-w-0">
          <Tag className="w-4 h-4 shrink-0" aria-hidden="true" />
          <h2 className="font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold truncate">
            KEYWORDS_SCAN.DAT
          </h2>
        </div>
        <span
          role="status"
          aria-label={`${keywords.length} kata kunci terdeteksi`}
          className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-window-border font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold tabular-nums shrink-0"
        >
          {keywords.length}
        </span>
      </header>

      <div className="p-4 lg:p-6 flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant">
            KATA KUNCI TERDETEKSI
          </span>
          <div className="flex flex-wrap gap-2">
            {!hasText ? (
              <span className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                Masukkan teks untuk mendeteksi frasa sentimen.
              </span>
            ) : keywords.length === 0 ? (
              <span className="font-body text-[14px] leading-[20px] text-light-on-surface-variant">
                Tidak ada frasa ekstrem terdeteksi; teks bersifat informatif.
              </span>
            ) : (
              keywords.map((item) => {
                const isPos = item.val > 0;
                return (
                  <button
                    key={`${item.word}-${item.val}`}
                    type="button"
                    onClick={() => onHighlightKeyword(item.word)}
                    title={`Sorot "${item.word}" di editor`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded border-2 border-window-border font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold transition-transform duration-100 hover:-translate-y-0.5 cursor-pointer whitespace-nowrap shrink-0 ${
                      isPos
                        ? 'bg-light-secondary-container text-light-on-secondary-container'
                        : 'bg-light-error-container text-light-on-error-container'
                    }`}
                  >
                    <span>
                      {item.word} ({isPos ? '+' : ''}
                      {item.val})
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        <div className="p-4 rounded border-2 border-window-border bg-light-surface-container-low flex flex-col gap-1">
          <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant">
            RINGKASAN NADA
          </span>
          <p className="font-body text-[14px] leading-[20px] text-light-on-surface text-pretty">
            {toneSummary}
          </p>
        </div>
      </div>
    </article>
  );
}