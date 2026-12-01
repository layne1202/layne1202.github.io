'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileCheck2,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type {
  LayoutDomMetrics,
  LayoutEvaluation,
  OptimizationMode,
  OptimizationResult,
} from '@/lib/layoutOptimizer';
import { measureLiveLayoutState, runLiveLayoutOptimization } from '@/lib/liveLayoutRunner';
import { cn } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';

interface LayoutOptimizerPopoverProps {
  open: boolean;
  onNotify: (message: string) => void;
}

export function LayoutOptimizerPopover({
  open,
  onNotify,
}: LayoutOptimizerPopoverProps): React.ReactElement | null {
  const undo = useResumeStore((s) => s.undo);
  const activeVersionId = useResumeStore((s) => s.activeVersionId);
  const lastSavedAt = useResumeStore((s) => s.lastSavedAt);

  const [snapshot, setSnapshot] = useState<{
    metrics: LayoutDomMetrics;
    evaluation: LayoutEvaluation;
  } | null>(null);
  const [runningMode, setRunningMode] = useState<OptimizationMode | null>(null);
  const [lastResult, setLastResult] = useState<OptimizationResult | null>(null);

  useEffect(() => {
    if (!open) return;
    const rafId = window.requestAnimationFrame(() => {
      setSnapshot(measureLiveLayoutState());
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [open, activeVersionId, lastSavedAt]);

  useEffect(() => {
    setLastResult(null);
  }, [activeVersionId]);

  if (!open) return null;

  const handleRun = async (mode: OptimizationMode): Promise<void> => {
    if (runningMode) return;
    setRunningMode(mode);
    try {
      const result = await runLiveLayoutOptimization(mode);
      if (result) {
        setLastResult(result);
        setSnapshot({ metrics: result.afterMetrics, evaluation: result.afterScore });
        onNotify(result.summary);
      }
    } finally {
      setRunningMode(null);
    }
  };

  const handleUndoLast = (): void => {
    if (undo()) {
      setLastResult(null);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setSnapshot(measureLiveLayoutState());
        });
      });
      onNotify('已一键还原至优化前排版');
    }
  };

  const score = snapshot?.evaluation.totalScore ?? 0;
  const grade = snapshot?.evaluation.grade ?? 'A';
  const fillPct = snapshot ? Math.round(snapshot.metrics.fillRatio * 100) : 0;

  return (
    <div className="mac-popover animate-mac-pop fixed inset-x-3 top-[92px] z-50 max-h-[72dvh] overflow-y-auto rounded-2xl border border-black/[0.08] p-4 text-xs xl:absolute xl:inset-x-auto xl:top-full xl:left-1/2 xl:mt-2.5 xl:max-h-[82vh] xl:w-[376px] xl:-translate-x-1/2 xl:rounded-2xl">
      {/* Header: Title + Live Score Badge */}
      <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-[8px] bg-gradient-to-b from-[#6366F1] to-[#4F46E5] text-white shadow-[0_2px_6px_rgba(79,70,229,0.35),inset_0_1px_0_rgba(255,255,255,0.28)]">
              <Wand2 className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <h3 className="text-[13.5px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              一键布局排版优化
            </h3>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#6E6E73]">
            融合 Harvard / Jake / 英才高分规范，实测 A4 纸面闭环收敛，实现主次分明与黄金满版。
          </p>
        </div>

        {snapshot && (
          <div
            className={cn(
              'flex shrink-0 flex-col items-center rounded-xl border px-2.5 py-1.5',
              score >= 90
                ? 'border-[#34C759]/30 bg-[#34C759]/[0.08] text-[#1D7A36]'
                : score >= 78
                  ? 'border-[#0071E3]/25 bg-[#0071E3]/[0.08] text-[#0071E3]'
                  : 'border-[#FF9F0A]/35 bg-[#FF9F0A]/[0.1] text-[#B25000]'
            )}
          >
            <div className="flex items-baseline gap-0.5 leading-none">
              <span className="font-mono text-lg font-bold tracking-tight">{score}</span>
              <span className="text-[10px] font-semibold opacity-80">{grade}</span>
            </div>
            <span className="mt-0.5 font-mono text-[10px] opacity-80">
              {snapshot.metrics.pageCount}页 · {fillPct}%
            </span>
          </div>
        )}
      </div>

      {/* Primary Action Buttons */}
      <div className="mt-3.5 space-y-2">
        <button
          type="button"
          disabled={runningMode !== null}
          onClick={() => void handleRun('smart-auto')}
          data-testid="btn-optimize-smart-auto"
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-[#1682F6] to-[#0071E3] px-3 py-2.5 text-xs font-semibold text-white shadow-[0_2px_10px_-2px_rgba(0,113,227,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 hover:brightness-105 active:scale-[0.985] disabled:cursor-wait disabled:opacity-65"
        >
          {runningMode === 'smart-auto' ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>
            {runningMode === 'smart-auto' ? '正在闭环计算最佳版式…' : '一键智能布局优化（推荐）'}
          </span>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => void handleRun('smart-one-page')}
            data-testid="btn-optimize-one-page"
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-black/[0.08] bg-black/[0.03] px-2.5 py-2 text-[11px] font-medium text-[#1D1D1F] transition-all duration-150 hover:border-[#0071E3]/30 hover:bg-[#0071E3]/[0.07] hover:text-[#0071E3] active:scale-[0.985] disabled:opacity-50"
          >
            {runningMode === 'smart-one-page' ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <FileCheck2 className="h-3.5 w-3.5 text-[#0071E3]" strokeWidth={1.85} />
            )}
            <span>黄金一页满版</span>
          </button>

          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => void handleRun('hierarchy-polish')}
            data-testid="btn-optimize-hierarchy"
            className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-black/[0.08] bg-black/[0.03] px-2.5 py-2 text-[11px] font-medium text-[#1D1D1F] transition-all duration-150 hover:border-[#5E5CE6]/30 hover:bg-[#5E5CE6]/[0.07] hover:text-[#4338CA] active:scale-[0.985] disabled:opacity-50"
          >
            {runningMode === 'hierarchy-polish' ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Layers className="h-3.5 w-3.5 text-[#5E5CE6]" strokeWidth={1.85} />
            )}
            <span>主次层级精修</span>
          </button>
        </div>
      </div>

      {/* Before -> After Optimization Diff Receipt */}
      {lastResult && (
        <div className="mt-3 rounded-xl border border-[#34C759]/30 bg-[#34C759]/[0.08] p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-[#1D7A36]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
              <span className="font-mono">
                评分 {lastResult.beforeScore.totalScore} → {lastResult.afterScore.totalScore}
                {lastResult.afterScore.totalScore >= lastResult.beforeScore.totalScore
                  ? ` (+${lastResult.afterScore.totalScore - lastResult.beforeScore.totalScore})`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={handleUndoLast}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-[#1D7A36] transition-colors hover:bg-[#34C759]/15"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>撤销优化</span>
            </button>
          </div>
          {lastResult.actionsTaken.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-[10.5px] text-[#1D7A36]/90">
              {lastResult.actionsTaken.slice(0, 4).map((note, idx) => (
                <li key={idx} className="truncate">
                  · {note}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* 6-Dimension Live Diagnostic Scorecard */}
      {snapshot && (
        <div className="mt-3.5 border-t border-black/[0.06] pt-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[#1D1D1F]">六维实时版式诊断</span>
            <span className="font-mono text-[10px] text-[#86868B]">
              标题比 {snapshot.metrics.headingContrastRatio}×
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3.5 gap-y-2.5">
            {snapshot.evaluation.dimensions.map((dim) => {
              const ratioPct = Math.round((dim.score / dim.maxScore) * 100);
              return (
                <div key={dim.key} className="min-w-0" title={dim.detail}>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-medium text-[#424245]">{dim.label}</span>
                    <span
                      className={cn(
                        'font-mono font-semibold',
                        dim.status === 'excellent'
                          ? 'text-[#248A3D]'
                          : dim.status === 'good'
                            ? 'text-[#0071E3]'
                            : 'text-[#B25000]'
                      )}
                    >
                      {dim.score}/{dim.maxScore}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/[0.06]">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300 ease-out',
                        dim.status === 'excellent'
                          ? 'bg-[#34C759]'
                          : dim.status === 'good'
                            ? 'bg-[#0071E3]'
                            : 'bg-[#FF9F0A]'
                      )}
                      style={{ width: `${ratioPct}%` }}
                    />
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[#86868B]">{dim.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Detected Issues */}
      {snapshot && snapshot.evaluation.issues.length > 0 && (
        <div className="mt-3.5 rounded-xl border border-[#FF9F0A]/30 bg-[#FF9F0A]/[0.08] p-2.5 text-[10.5px] text-[#9A4200]">
          <div className="mb-1 flex items-center gap-1 font-semibold">
            <AlertCircle className="h-3 w-3 shrink-0 text-[#D97706]" />
            <span>发现 {snapshot.evaluation.issues.length} 项可优化点</span>
          </div>
          <ul className="space-y-0.5 leading-snug">
            {snapshot.evaluation.issues.slice(0, 2).map((issue, idx) => (
              <li key={idx}>• {issue}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
