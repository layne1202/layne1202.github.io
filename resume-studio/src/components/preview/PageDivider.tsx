'use client';

import React from 'react';
import { Scissors } from 'lucide-react';

interface PageDividerProps {
  breakPositionsPx: number[];
  visible: boolean;
}

export function PageDivider({
  breakPositionsPx,
  visible,
}: PageDividerProps): React.ReactElement | null {
  if (!visible || breakPositionsPx.length === 0) return null;

  return (
    <div
      className="page-divider-overlay pointer-events-none absolute inset-0 z-20 overflow-visible"
      aria-hidden="true"
    >
      {breakPositionsPx.map((topPx, index) => (
        <div
          key={index}
          className="absolute right-0 left-0 flex items-center"
          style={{ top: `${topPx}px`, transform: 'translateY(-50%)' }}
        >
          <div className="h-0 flex-1 border-t-2 border-dashed border-amber-500/80" />
          <div className="mr-3 ml-2 flex items-center gap-1.5 rounded-full border border-amber-400/80 bg-amber-50/92 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 shadow-xs backdrop-blur-xs">
            <Scissors className="h-3 w-3 text-amber-600" />
            <span>
              第 {index + 1} 页结束 / 第 {index + 2} 页开始 (A4 分页线)
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
