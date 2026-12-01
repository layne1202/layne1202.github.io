'use client';

import { useCallback, useState } from 'react';
import type { ResumeVersion } from '@/types/resume';

interface UseResumePrintResult {
  isPrinting: boolean;
  triggerPrint: (version: ResumeVersion) => void;
}

function sanitizeFileName(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .trim();
}

export function useResumePrint(): UseResumePrintResult {
  const [isPrinting, setIsPrinting] = useState(false);

  const triggerPrint = useCallback((version: ResumeVersion) => {
    if (typeof window === 'undefined') return;

    const originalTitle = document.title;
    const candidateName = version.basics.name.trim() || '个人简历';
    const versionTitle = version.title.trim() || '默认版本';
    document.title = sanitizeFileName(`${candidateName}_${versionTitle}`);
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
