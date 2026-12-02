'use client';

import {
  evaluateLayoutScore,
  measureResumeDomMetrics,
  optimizeResumeLayout,
  type LayoutDomMetrics,
  type LayoutEvaluation,
  type OptimizationMode,
  type OptimizationResult,
} from '@/lib/layoutOptimizer';
import { selectActiveVersion, useResumeStore } from '@/stores/useResumeStore';
import type { ThemeConfig } from '@/types/resume';

function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve());
    });
  });
}

function findStageNodes(): { paperStage: HTMLElement | null; probeHeightPx: number | undefined } {
  const paperStage = document.querySelector<HTMLElement>('[data-resume-paper-stage="true"]');
  const probeEl = document.querySelector<HTMLElement>('[data-a4-probe="true"]');
  const probeHeight = probeEl?.getBoundingClientRect().height ?? 0;
  return {
    paperStage,
    probeHeightPx: probeHeight > 500 ? probeHeight : undefined,
  };
}

export function measureLiveLayoutState(): {
  metrics: LayoutDomMetrics;
  evaluation: LayoutEvaluation;
} | null {
  const { paperStage, probeHeightPx } = findStageNodes();
  if (!paperStage) return null;
  const activeVersion = selectActiveVersion(useResumeStore.getState());
  const metrics = measureResumeDomMetrics(paperStage, probeHeightPx);
  const evaluation = evaluateLayoutScore(activeVersion, metrics);
  return { metrics, evaluation };
}

export async function runLiveLayoutOptimization(
  mode: OptimizationMode,
  options?: { commitToHistory?: boolean }
): Promise<OptimizationResult | null> {
  const { paperStage, probeHeightPx } = findStageNodes();
  if (!paperStage) return null;

  const store = useResumeStore.getState();
  const activeVersion = selectActiveVersion(store);

  const measureDom = (): LayoutDomMetrics => measureResumeDomMetrics(paperStage, probeHeightPx);

  const probeTheme = async (candidate: ThemeConfig): Promise<LayoutDomMetrics> => {
    useResumeStore.getState().previewThemePatch(candidate);
    await waitForPaint();
    return measureDom();
  };

  const result = await optimizeResumeLayout({
    version: activeVersion,
    mode,
    measureDom,
    probeTheme,
  });

  if (options?.commitToHistory !== false) {
    if (result.applied) {
      useResumeStore.getState().commitThemeOptimization(result.beforeTheme, result.afterTheme);
    } else {
      useResumeStore.getState().previewThemePatch(result.beforeTheme);
    }
  } else {
    useResumeStore.getState().previewThemePatch(result.afterTheme);
  }

  await waitForPaint();
  return result;
}
