'use client';

import React from 'react';
import { Scissors } from 'lucide-react';
import type { PaperSize } from '@/types/resume';

interface PageDividerProps {
  breakPositionsPx: number[];
  visible: boolean;
  paperSize?: PaperSize;
  pageHeightPx?: number;
  pageCount?: number;
  showPageNumbers?: boolean;
  isEn?: boolean;
}

export function PageDivider({
  breakPositionsPx,
  visible,
  paperSize = 'a4',
  pageHeightPx = 1122.5,
  pageCount = 1,
  showPageNumbers = false,
  isEn = false,
}: PageDividerProps): React.ReactElement | null {
  const renderGuides = visible && breakPositionsPx.length > 0;
  const renderPageNums = showPageNumbers && pageCount >= 2 && pageHeightPx > 500;

  if (!renderGuides && !renderPageNums) return null;

  const paperLabel = paperSize === 'letter' ? 'US Letter' : 'A4';

  return (
    <div
      className="page-divider-overlay pointer-events-none absolute inset-0 z-20 overflow-visible"
      aria-hidden="true"
    >
      {renderGuides &&
        breakPositionsPx.map((topPx, index) => (
          <div
            key={`guide-${index}`}
            className="absolute right-0 left-0 flex items-center"
            style={{ top: `${topPx}px`, transform: 'translateY(-50%)' }}
          >
            <div className="h-0 flex-1 border-t-2 border-dashed border-amber-500/80" />
            <div className="mr-3 ml-2 flex items-center gap-1.5 rounded-full border border-amber-400/80 bg-amber-50/92 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 shadow-xs backdrop-blur-xs">
              <Scissors className="h-3 w-3 text-amber-600" />
              <span>
                第 {index + 1} 页结束 / 第 {index + 2} 页开始 ({paperLabel} 分页线)
              </span>
            </div>
          </div>
        ))}

      {renderPageNums &&
        Array.from({ length: pageCount }, (_, pageIdx) => {
          const bottomAnchorPx = Math.round((pageIdx + 1) * pageHeightPx - 22);
          return (
            <div
              key={`pagenum-${pageIdx}`}
              data-testid="resume-page-number-badge"
              className="no-print absolute right-0 left-0 flex justify-center"
              style={{ top: `${bottomAnchorPx}px` }}
            >
              <span className="rounded-full bg-white/85 px-2 py-0.5 font-mono text-[10px] font-medium tracking-wider text-slate-500">
                {isEn
                  ? `Page ${pageIdx + 1} / ${pageCount}`
                  : `${pageIdx + 1} / ${pageCount}`}
              </span>
            </div>
          );
        })}
    </div>
  );
}
