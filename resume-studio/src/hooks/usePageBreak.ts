'use client';

import { useEffect, useState, type RefObject } from 'react';

const FALLBACK_A4_HEIGHT_PX = (297 / 25.4) * 96; // 1122.52px at 96dpi
const OVERFLOW_EPSILON_PX = 3;

export interface PageBreakMetrics {
  pageHeightPx: number;
  contentHeightPx: number;
  pageCount: number;
  overflowPx: number;
  fillRatio: number;
  breakPositionsPx: number[];
  straddlingItemCount: number;
}

export function usePageBreak(
  paperRef: RefObject<HTMLDivElement | null>,
  probeRef: RefObject<HTMLDivElement | null>,
  depsKey: string
): PageBreakMetrics {
  const [metrics, setMetrics] = useState<PageBreakMetrics>({
    pageHeightPx: FALLBACK_A4_HEIGHT_PX,
    contentHeightPx: FALLBACK_A4_HEIGHT_PX,
    pageCount: 1,
    overflowPx: 0,
    fillRatio: 1,
    breakPositionsPx: [],
    straddlingItemCount: 0,
  });

  useEffect(() => {
    const paperEl = paperRef.current;
    if (!paperEl) return;

    const measure = (): void => {
      const probeHeight = probeRef.current?.getBoundingClientRect().height ?? 0;
      const pageHeightPx = probeHeight > 500 ? probeHeight : FALLBACK_A4_HEIGHT_PX;

      // scrollHeight & offsetHeight are unaffected by ancestor CSS transforms
      const contentHeightPx = Math.max(paperEl.scrollHeight, paperEl.offsetHeight);
      const effectiveHeight = Math.max(0, contentHeightPx - OVERFLOW_EPSILON_PX);
      const pageCount = Math.max(1, Math.ceil(effectiveHeight / pageHeightPx));
      const overflowPx = Math.max(0, Math.round(contentHeightPx - pageHeightPx));
      const fillRatio = contentHeightPx / pageHeightPx;

      const breakPositionsPx: number[] = [];
      for (let i = 1; i < pageCount; i += 1) {
        breakPositionsPx.push(i * pageHeightPx);
      }

      // Detect items straddling any virtual A4 page boundary using unscaled offset metrics
      let straddlingItemCount = 0;
      if (breakPositionsPx.length > 0) {
        const paperRect = paperEl.getBoundingClientRect();
        const scale = paperEl.offsetWidth > 0 ? paperRect.width / paperEl.offsetWidth : 1;
        const safeScale = scale > 0.05 ? scale : 1;
        const itemNodes = paperEl.querySelectorAll<HTMLElement>('.resume-item');
        itemNodes.forEach((node) => {
          const rect = node.getBoundingClientRect();
          const topUnscaled = (rect.top - paperRect.top) / safeScale;
          const bottomUnscaled = (rect.bottom - paperRect.top) / safeScale;
          const crosses = breakPositionsPx.some(
            (breakY) => topUnscaled < breakY - 2 && bottomUnscaled > breakY + 2
          );
          if (crosses) {
            straddlingItemCount += 1;
          }
        });
      }

      setMetrics({
        pageHeightPx,
        contentHeightPx,
        pageCount,
        overflowPx,
        fillRatio,
        breakPositionsPx,
        straddlingItemCount,
      });
    };

    const rafId = window.requestAnimationFrame(() => {
      measure();
      window.requestAnimationFrame(measure);
    });
    const timerId = window.setTimeout(measure, 80);
    const observer = new ResizeObserver(() => {
      window.requestAnimationFrame(measure);
    });
    observer.observe(paperEl);
    if (probeRef.current) {
      observer.observe(probeRef.current);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      observer.disconnect();
    };
  }, [paperRef, probeRef, depsKey]);

  return metrics;
}
