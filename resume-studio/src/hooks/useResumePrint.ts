'use client';

import { useCallback, useState } from 'react';
import { buildExportFilenameBase } from '@/lib/exportUtils';
import { measureLiveLayoutState } from '@/lib/liveLayoutRunner';
import type { ResumeVersion } from '@/types/resume';

interface UseResumePrintResult {
  isPrinting: boolean;
  triggerPrint: (version: ResumeVersion) => void;
}

const PRINT_STYLE_TAG_ID = 'resume-dynamic-print-page-style';

function syncDynamicPrintPageStyle(version: ResumeVersion): void {
  if (typeof document === 'undefined') return;
  const isLetter = version.themeConfig.paperSize === 'letter';
  const paperWidth = isLetter ? '215.9mm' : '210mm';
  const paperHeight = isLetter ? '279.4mm' : '297mm';

  // Multi-page page numbers ONLY render when explicitly enabled AND document spans >= 2 pages
  const liveState = measureLiveLayoutState();
  const estimatedPages =
    (liveState?.metrics.pageCount ?? 1) + (version.coverLetter?.enabled ? 1 : 0);
  const enablePageNums = Boolean(version.themeConfig.showPageNumbers && estimatedPages >= 2);
  const isEn = version.themeConfig.locale === 'en';
  const counterExpr = isEn
    ? '"Page " counter(page) " / " counter(pages)'
    : 'counter(page) " / " counter(pages)';

  const css = `
@page {
  size: ${isLetter ? 'letter' : 'A4'} portrait;
  margin: 12mm 0 ${enablePageNums ? '10mm' : '0'} 0;
  ${
    enablePageNums
      ? `@bottom-center {
    content: ${counterExpr};
    font-size: 9pt;
    color: #64748b;
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", sans-serif;
  }`
      : ''
  }
}
@page :first {
  margin-top: 0;
}
@media print {
  html, body, .print-only, .resume-paper {
    width: ${paperWidth} !important;
  }
  .resume-paper {
    min-height: ${paperHeight} !important;
  }
}
`.trim();

  let tag = document.getElementById(PRINT_STYLE_TAG_ID) as HTMLStyleElement | null;
  if (!tag) {
    tag = document.createElement('style');
    tag.id = PRINT_STYLE_TAG_ID;
    document.head.appendChild(tag);
  }
  tag.textContent = css;
}

export function useResumePrint(): UseResumePrintResult {
  const [isPrinting, setIsPrinting] = useState(false);

  const triggerPrint = useCallback((version: ResumeVersion) => {
    if (typeof window === 'undefined') return;

    const originalTitle = document.title;
    document.title = buildExportFilenameBase(version);
    syncDynamicPrintPageStyle(version);
    setIsPrinting(true);

    const restore = (): void => {
      document.title = originalTitle;
      setIsPrinting(false);
      window.removeEventListener('afterprint', restore);
    };

    window.addEventListener('afterprint', restore);

    // Wait one animation frame so PrintContainer has latest committed layout
    window.requestAnimationFrame(() => {
      window.print();
      // Safety fallback in case a browser does not fire afterprint on cancel
      window.setTimeout(() => {
        if (document.title !== originalTitle) {
          restore();
        }
      }, 1500);
    });
  }, []);

  return { isPrinting, triggerPrint };
}
