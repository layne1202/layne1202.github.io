'use client';

import { useEffect, useState, type RefObject } from 'react';
import { measureResumeDomMetrics } from '@/lib/layoutOptimizer';

const FALLBACK_A4_HEIGHT_PX = (297 / 25.4) * 96; // 1122.52px at 96dpi

export interface PageBreakMetrics {
  pageHeightPx: number;
  contentHeightPx: number;
  naturalContentHeightPx: number;
  pageCount: number;
  overflowPx: number;
  fillRatio: number;
  breakPositionsPx: number[];
  straddlingItemCount: number;
  horizontalOverflowPx: number;
  orphanHeadingCount: number;
}

export function usePageBreak(
  paperRef: RefObject<HTMLDivElement | null>,
  probeRef: RefObject<HTMLDivElement | null>,
  depsKey: string
): PageBreakMetrics {
  const [metrics, setMetrics] = useState<PageBreakMetrics>({
    pageHeightPx: FALLBACK_A4_HEIGHT_PX,
    contentHeightPx: FALLBACK_A4_HEIGHT_PX,
    naturalContentHeightPx: FALLBACK_A4_HEIGHT_PX,
    pageCount: 1,
    overflowPx: 0,
    fillRatio: 0.95,
    breakPositionsPx: [],
    straddlingItemCount: 0,
    horizontalOverflowPx: 0,
    orphanHeadingCount: 0,
  });

  useEffect(() => {
    const paperEl = paperRef.current;
    if (!paperEl) return;

    const measure = (): void => {
      const probeHeight = probeRef.current?.getBoundingClientRect().height ?? 0;
      const dom = measureResumeDomMetrics(paperEl, probeHeight > 500 ? probeHeight : undefined);

      const breakPositionsPx: number[] = [];
      for (let i = 1; i < dom.pageCount; i += 1) {
        breakPositionsPx.push(i * dom.pageHeightPx);
      }

      setMetrics({
        pageHeightPx: dom.pageHeightPx,
        contentHeightPx: dom.renderedHeightPx,
        naturalContentHeightPx: dom.naturalContentHeightPx,
        pageCount: dom.pageCount,
        overflowPx: dom.overflowPx,
        fillRatio: dom.fillRatio,
        breakPositionsPx,
        straddlingItemCount: dom.straddlingItemCount,
        horizontalOverflowPx: dom.horizontalOverflowPx,
        orphanHeadingCount: dom.orphanHeadingCount,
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
