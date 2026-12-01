'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  Maximize2,
  Minus,
  Plus,
  Sparkles,
} from 'lucide-react';
import { PageDivider } from '@/components/preview/PageDivider';
import { ResumeRenderer } from '@/components/preview/ResumeRenderer';
import { CoverLetterSheet } from '@/components/templates/SharedParts';
import { usePageBreak } from '@/hooks/usePageBreak';
import { runLiveLayoutOptimization } from '@/lib/liveLayoutRunner';
import { cn } from '@/lib/utils';
import type { ResumeVersion } from '@/types/resume';

interface CanvasProps {
  version: ResumeVersion;
  onSelectBasics?: () => void;
  onSelectSection?: (sectionId: string) => void;
  onOpenCoverLetter?: () => void;
  onNotify?: (message: string) => void;
}

const A4_WIDTH_FALLBACK_PX = (210 / 25.4) * 96; // 793.7px at 96dpi
const MIN_ZOOM = 0.32;
const MAX_ZOOM = 1.35;

export function Canvas({
  version,
  onSelectBasics,
  onSelectSection,
  onOpenCoverLetter,
  onNotify,
}: CanvasProps): React.ReactElement {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const probeRef = useRef<HTMLDivElement | null>(null);

  const [autoFit, setAutoFit] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [showPageGuides, setShowPageGuides] = useState<boolean>(true);
  const [paperWidthPx, setPaperWidthPx] = useState<number>(A4_WIDTH_FALLBACK_PX);
  const [optimizing, setOptimizing] = useState<boolean>(false);

  const depsKey = useMemo(
    () =>
      JSON.stringify({
        id: version.id,
        updatedAt: version.updatedAt,
        theme: version.themeConfig,
      }),
    [version.id, version.updatedAt, version.themeConfig]
  );

  const pageMetrics = usePageBreak(paperRef, probeRef, depsKey);

  // Compute generous full-scale auto-fit zoom (targets crisp 100% A4 readability on desktop)
  useEffect(() => {
    const viewport = viewportRef.current;
    const probe = probeRef.current;
    if (!viewport) return;

    const recalc = (): void => {
      const measuredW = probe?.getBoundingClientRect().width ?? 0;
      const realA4Width = measuredW > 400 ? measuredW : A4_WIDTH_FALLBACK_PX;
      setPaperWidthPx(realA4Width);

      if (autoFit) {
        const horizontalPad = viewport.clientWidth < 640 ? 20 : 72;
        const availableWidth = Math.max(260, viewport.clientWidth - horizontalPad);
        const computed = Math.min(1.02, Math.max(MIN_ZOOM, availableWidth / realA4Width));
        setZoom(Number(computed.toFixed(2)));
      }
    };

    recalc();
    const observer = new ResizeObserver(recalc);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [autoFit]);

  const handleZoomStep = useCallback((delta: number) => {
    setAutoFit(false);
    setZoom((prev) => Number(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev + delta)).toFixed(2)));
  }, []);

  const handleSetZoom = useCallback((target: number) => {
    setAutoFit(false);
    setZoom(target);
  }, []);

  const handleQuickOptimize = useCallback(
    async (mode: 'smart-one-page' | 'smart-auto') => {
      if (optimizing) return;
      setOptimizing(true);
      try {
        const result = await runLiveLayoutOptimization(mode);
        if (result && onNotify) {
          onNotify(result.summary);
        }
      } finally {
        setOptimizing(false);
      }
    },
    [onNotify, optimizing]
  );

  const scaledWidth = Math.round(paperWidthPx * zoom);
  const scaledHeight = Math.round(
    Math.max(pageMetrics.pageHeightPx, pageMetrics.contentHeightPx) * zoom
  );

  const fillPct = Math.round(pageMetrics.fillRatio * 100);

  return (
    <div className="canvas-backdrop relative flex h-full w-full flex-col overflow-hidden">
      {/* Hidden exact physical A4 probe (210mm x 297mm) */}
      <div
        ref={probeRef}
        data-a4-probe="true"
        aria-hidden="true"
        className="pointer-events-none invisible fixed top-0 left-0 -z-50"
        style={{ width: '210mm', height: '297mm' }}
      />

      {/* Minimal Zoom & Guide Pill: static centered strip on mobile (never overlaps A4), floating top-right on desktop */}
      <div className="z-20 flex shrink-0 items-center justify-center border-b border-white/10 bg-slate-900/45 px-2.5 py-1.5 md:pointer-events-none md:absolute md:top-3.5 md:right-4 md:border-0 md:bg-transparent md:p-0">
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/10 bg-slate-900/80 px-2 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleZoomStep(-0.1)}
            className="cursor-pointer rounded-full p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="缩小画布"
          >
            <Minus className="h-3 w-3" />
          </button>

          {([0.75, 1, 1.2] as const).map((preset) => {
            const activePreset = !autoFit && Math.abs(zoom - preset) < 0.015;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => handleSetZoom(preset)}
                className={cn(
                  'hidden cursor-pointer rounded-full px-1.5 py-0.5 font-mono text-[10px] transition-colors md:inline-block',
                  activePreset
                    ? 'bg-blue-600 font-semibold text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                )}
              >
                {Math.round(preset * 100)}%
              </button>
            );
          })}

          <span className="min-w-[38px] text-center font-mono text-[11px] text-slate-100 md:hidden">
            {Math.round(zoom * 100)}%
          </span>

          <button
            type="button"
            onClick={() => handleZoomStep(0.1)}
            className="cursor-pointer rounded-full p-1 text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="放大画布"
          >
            <Plus className="h-3 w-3" />
          </button>

          <span className="mx-0.5 h-3.5 w-[1px] bg-white/15" />

          <button
            type="button"
            onClick={() => setAutoFit(true)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 transition-colors',
              autoFit ? 'bg-blue-500/30 text-blue-200' : 'text-slate-300 hover:bg-white/10'
            )}
            title="适应画布宽度"
          >
            <Maximize2 className="h-3 w-3" />
            <span>适应</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPageGuides((v) => !v)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 transition-colors',
              showPageGuides ? 'bg-white/15 text-white' : 'text-slate-400 hover:bg-white/10'
            )}
            title="显示/隐藏 A4 虚拟分页参考线"
          >
            {showPageGuides ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            <span className="hidden sm:inline">分页线</span>
          </button>
        </div>
      </div>

      {/* Centered Full-Scale A4 Paper Stage */}
      <div
        ref={viewportRef}
        className="workbench-scroll relative flex-1 overflow-auto px-2.5 pt-3 pb-10 sm:px-6 sm:pt-7 sm:pb-12"
      >
        <div className="mx-auto flex flex-col items-center gap-6">
          {/* Optional Standalone A4 Cover Letter Page (when enabled) */}
          {version.coverLetter?.enabled && (
            <div className="flex flex-col items-center gap-2">
              <span className="rounded-full bg-slate-950/60 px-3 py-0.5 text-[11px] font-medium text-blue-200 ring-1 ring-blue-400/30">
                独立首页 · 自荐信（点击纸面或顶栏「自荐信」修改）
              </span>
              <div
                className="relative transition-[width,height] duration-150 ease-out"
                style={{
                  width: `${scaledWidth}px`,
                  height: `${Math.round(pageMetrics.pageHeightPx * zoom)}px`,
                }}
              >
                <div
                  className="origin-top-left shadow-[0_22px_55px_-12px_rgba(0,0,0,0.55)]"
                  style={{
                    width: `${paperWidthPx}px`,
                    transform: `scale(${zoom})`,
                  }}
                >
                  <CoverLetterSheet
                    version={version}
                    interactive
                    onClick={onOpenCoverLetter}
                  />
                </div>
              </div>
            </div>
          )}

          <div
            className="relative transition-[width,height] duration-150 ease-out"
            style={{
              width: `${scaledWidth}px`,
              height: `${scaledHeight}px`,
            }}
          >
            <div
              className="relative origin-top-left shadow-[0_22px_55px_-12px_rgba(0,0,0,0.55)]"
              style={{
                width: `${paperWidthPx}px`,
                transform: `scale(${zoom})`,
              }}
            >
              <div ref={paperRef} data-resume-paper-stage="true" className="relative bg-white">
                <ResumeRenderer
                  version={version}
                  interactive
                  onBasicsClick={onSelectBasics}
                  onSectionClick={onSelectSection}
                />
              </div>
              <PageDivider
                breakPositionsPx={pageMetrics.breakPositionsPx}
                visible={showPageGuides}
              />
            </div>
          </div>

          {/* YCResume-Inspired Centered Page Count Pill beneath A4 Paper */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-xs">
            {pageMetrics.pageCount === 1 ? (
              <>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/55 px-3.5 py-1 text-slate-200 ring-1 ring-white/10">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span>
                    第 1 页（共 <strong className="text-emerald-300">1</strong> 页 · 填充率{' '}
                    <strong className="text-emerald-300">{fillPct}%</strong>
                    {fillPct >= 86 ? ' · 黄金单页' : fillPct < 74 ? ' · 页底偏空' : ''}）
                  </span>
                </div>
                {fillPct < 80 && (
                  <button
                    type="button"
                    disabled={optimizing}
                    onClick={() => void handleQuickOptimize('smart-one-page')}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-indigo-400/45 bg-indigo-500/25 px-3 py-1 font-medium text-indigo-100 transition-colors hover:bg-indigo-500/40 disabled:opacity-50"
                    title="自动扩充留白与行距，让内容舒展饱满至黄金单页"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{optimizing ? '排版优化中…' : '一键舒展满版'}</span>
                  </button>
                )}
              </>
            ) : (
              <>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-950/65 px-3.5 py-1 text-amber-100 ring-1 ring-amber-400/35">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  <span>
                    共 <strong className="text-amber-300">{pageMetrics.pageCount}</strong> 页（占用{' '}
                    {fillPct}% · 超出单页 +{pageMetrics.overflowPx}px）
                  </span>
                </div>

                <button
                  type="button"
                  disabled={optimizing}
                  onClick={() =>
                    void handleQuickOptimize(
                      pageMetrics.fillRatio <= 1.32 ? 'smart-one-page' : 'smart-auto'
                    )
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-blue-400/45 bg-blue-500/25 px-3 py-1 font-medium text-blue-100 transition-colors hover:bg-blue-500/40 disabled:opacity-50"
                  title="闭环测量 A4 纸面高度，智能收敛至主次分明的黄金排版"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {optimizing
                      ? '闭环计算中…'
                      : pageMetrics.fillRatio <= 1.32
                        ? '一键优化至单页'
                        : '一键智能双页优化'}
                  </span>
                </button>
              </>
            )}

            {pageMetrics.straddlingItemCount > 0 && (
              <span className="rounded-full bg-slate-950/45 px-2.5 py-1 text-[11px] text-slate-300 ring-1 ring-white/10">
                {pageMetrics.straddlingItemCount} 处跨页条目已开启防截断保护
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
