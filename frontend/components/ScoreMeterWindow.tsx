'use client';

import React from 'react';
import {
  Gauge,
  Smile,
  Meh,
  Frown,
  Hourglass,
} from 'lucide-react';
import { SentimentResult } from '@/lib/sentiment';

interface ScoreMeterWindowProps {
  result: SentimentResult;
  isAnalyzing: boolean;
}

export default function ScoreMeterWindow({
  result,
  isAnalyzing,
}: ScoreMeterWindowProps) {
  const { score, polarity, confidence, category, distribution, source } = result;

  const polarityStr =
    category === 'Menunggu'
      ? '0.00'
      : `${polarity > 0 ? '+' : ''}${polarity.toFixed(2)}`;

  const totalSegments = 10;
  const filledSegments = Math.max(
    0,
    Math.min(totalSegments, Math.round(score / 10))
  );

  const badgeStyle =
    category === 'Positif'
      ? 'bg-light-secondary-container text-light-on-secondary-container'
      : category === 'Netral'
      ? 'bg-light-surface-container-high text-light-tertiary'
      : category === 'Negatif'
      ? 'bg-light-error-container text-light-on-error-container'
      : 'bg-light-surface-container-high text-light-on-surface';

  const segmentFillClass =
    category === 'Positif'
      ? 'bg-light-secondary'
      : category === 'Netral'
      ? 'bg-light-tertiary-container'
      : category === 'Negatif'
      ? 'bg-light-error'
      : 'bg-light-surface-container-lowest';

  const renderBadgeIcon = () => {
    if (category === 'Positif') {
      return <Smile className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    }
    if (category === 'Netral') {
      return <Meh className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    }
    if (category === 'Negatif') {
      return <Frown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    }
    return <Hourglass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
  };

  return (
    <article
      data-component-id="card-elevated"
      data-component-type="card"
      data-component-variant="elevated"
      className="y2k-window-shadow rounded-md border-2 border-window-border bg-light-surface-container-lowest overflow-hidden"
    >
      {/* Window Title Bar (Electric Indigo) */}
      <header className="flex items-center justify-between gap-2 px-4 py-2 bg-light-primary text-light-on-primary border-b-2 border-window-border">
        <div className="flex items-center gap-2 min-w-0">
          <Gauge className="w-4 h-4 shrink-0" aria-hidden="true" />
          <h2 className="font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold truncate">
            SCORE_METER.SYS
          </h2>
        </div>
        <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold whitespace-nowrap shrink-0">
          {isAnalyzing ? 'SCANNING' : source === 'api' ? 'XLM-R' : 'STANDBY'}
        </span>
      </header>

      <div className="p-4 lg:p-6 flex flex-col gap-4">
        {/* Big Score + Classification Badge */}
        <div className="flex items-center justify-between gap-4 pb-4 border-b-2 border-light-outline-variant">
          <div className="flex items-baseline gap-1">
            <span
              id="score-value"
              className="font-mono text-[32px] leading-[36px] lg:text-[44px] lg:leading-[48px] tracking-[-1px] font-bold text-light-on-surface tabular-nums"
            >
              {score}
            </span>
            <span className="font-label text-[14px] leading-[20px] tracking-[0.2px] font-bold text-light-on-surface-variant tabular-nums">
              /100
            </span>
          </div>

          <div className="flex flex-col items-end gap-1">
            <span
              id="sentiment-badge"
              role="status"
              className={`inline-flex items-center gap-1 px-4 py-1 rounded-full border-2 border-window-border font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold whitespace-nowrap shrink-0 ${badgeStyle}`}
            >
              {renderBadgeIcon()}
              <span>{category}</span>
            </span>
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant tabular-nums">
              Polaritas: {polarityStr}
            </span>
          </div>
        </div>

        {/* Y2K Segmented Progress Bar */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface-variant">
              SKALA SEGMEN
            </span>
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface tabular-nums">
              {category === 'Netral' ? 'Keseimbangan' : 'Keyakinan'}: {category === 'Menunggu' ? '—' : `${confidence}%`}
            </span>
          </div>

          <div
            role="meter"
            aria-label="Meteran skor sentimen"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score}
            className="grid grid-cols-10 gap-1 p-1 rounded border-2 border-window-border bg-light-surface-container-low"
          >
            {Array.from({ length: totalSegments }).map((_, idx) => (
              <div
                key={idx}
                className={`h-6 rounded-sm border-2 border-window-border transition-colors duration-150 ${
                  idx < filledSegments
                    ? segmentFillClass
                    : 'bg-light-surface-container-lowest'
                }`}
              />
            ))}
          </div>
        </div>

        <p className="text-xs leading-5 text-light-on-surface-variant">
          XLM-R menilai positif dan negatif. Jika keduanya di bawah 75%, aplikasi
          memberi label Netral. Ketiga batang menunjukkan bobot yang dinormalisasi.
        </p>
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface w-20 shrink-0">
              Positif
            </span>
            <div className="flex-1 h-3.5 rounded-full border-2 border-window-border bg-light-surface-container overflow-hidden">
              <div
                className="h-full bg-light-secondary transition-all duration-200 ease-out"
                style={{ width: `${distribution.positive}%` }}
              />
            </div>
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface tabular-nums w-12 text-right shrink-0">
              {distribution.positive}%
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface w-20 shrink-0">
              Netral
            </span>
            <div className="flex-1 h-3.5 rounded-full border-2 border-window-border bg-light-surface-container overflow-hidden">
              <div
                className="h-full bg-light-tertiary-container transition-all duration-200 ease-out"
                style={{ width: `${distribution.neutral}%` }}
              />
            </div>
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface tabular-nums w-12 text-right shrink-0">
              {distribution.neutral}%
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface w-20 shrink-0">
              Negatif
            </span>
            <div className="flex-1 h-3.5 rounded-full border-2 border-window-border bg-light-surface-container overflow-hidden">
              <div
                className="h-full bg-light-error transition-all duration-200 ease-out"
                style={{ width: `${distribution.negative}%` }}
              />
            </div>
            <span className="font-label text-[12px] leading-[16px] tracking-[0.3px] font-bold text-light-on-surface tabular-nums w-12 text-right shrink-0">
              {distribution.negative}%
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}