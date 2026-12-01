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
    <div className="fixed inset-x-3 top-[92px] z-50 max-h-[72dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-2xl xl:absolute xl:inset-x-auto xl:top-full xl:left-1/2 xl:mt-2 xl:max-h-[82vh] xl:w-[360px] xl:-translate-x-1/2 xl:rounded-xl">
      {/* Header: Title + Live Score Badge */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
              <Wand2 className="h-3 w-3" />
            </span>
            <h3 className="text-[13px] font-bold text-slate-900">一键布局排版优化</h3>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            融合 Harvard / Jake / 英才高分规范，实测 A4 纸面闭环收敛，实现主次分明与黄金满版。
          </p>
        </div>

        {snapshot && (
          <div
            className={cn(
              'flex shrink-0 flex-col items-center rounded-lg border px-2.5 py-1.5',
              score >= 90
                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                : score >= 78
                  ? 'border-blue-200 bg-blue-50/70 text-blue-700'
                  : 'border-amber-200 bg-amber-50/70 text-amber-700'
            )}
          >
            <div className="flex items-baseline gap-0.5 leading-none">
              <span className="font-mono text-lg font-extrabold">{score}</span>
              <span className="text-[10px] font-bold opacity-80">{grade}</span>
            </div>
            <span className="mt-0.5 text-[10px] opacity-80">
              {snapshot.metrics.pageCount}页 · {fillPct}%
            </span>
          </div>
        )}
      </div>

      {/* Primary Action Buttons */}
      <div className="mt-3 space-y-2">
        <button
          type="button"
          disabled={runningMode !== null}
          onClick={() => void handleRun('smart-auto')}
          data-testid="btn-optimize-smart-auto"
          className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#0F4C81] to-[#2563EB] px-3 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:brightness-110 disabled:cursor-wait disabled:opacity-65"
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
            className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 disabled:opacity-50"
          >
            {runningMode === 'smart-one-page' ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <FileCheck2 className="h-3 w-3 text-blue-600" />
            )}
            <span>黄金一页满版</span>
          </button>

          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => void handleRun('hierarchy-polish')}
            data-testid="btn-optimize-hierarchy"
            className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 disabled:opacity-50"
          >
            {runningMode === 'hierarchy-polish' ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Layers className="h-3 w-3 text-indigo-600" />
            )}
            <span>主次层级精修</span>
          </button>
        </div>
      </div>

      {/* Before -> After Optimization Diff Receipt */}
      {lastResult && (
        <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              <span>
                评分 {lastResult.beforeScore.totalScore} → {lastResult.afterScore.totalScore}
                {lastResult.afterScore.totalScore >= lastResult.beforeScore.totalScore
                  ? ` (+${lastResult.afterScore.totalScore - lastResult.beforeScore.totalScore})`
                  : ''}
              </span>
            </div>
            <button
              type="button"
              onClick={handleUndoLast}
              className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 transition-colors hover:bg-emerald-100"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              <span>撤销优化</span>
            </button>
          </div>
          {lastResult.actionsTaken.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-[10.5px] text-emerald-900/85">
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
        <div className="mt-3 border-t border-slate-100 pt-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-semibold text-slate-800">六维实时版式诊断</span>
            <span className="text-[10px] text-slate-400">
              标题比 {snapshot.metrics.headingContrastRatio}×
            </span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {snapshot.evaluation.dimensions.map((dim) => {
              const ratioPct = Math.round((dim.score / dim.maxScore) * 100);
              return (
                <div key={dim.key} className="min-w-0" title={dim.detail}>
                  <div className="flex items-center justify-between text-[10.5px]">
                    <span className="font-medium text-slate-700">{dim.label}</span>
                    <span
                      className={cn(
                        'font-mono font-semibold',
                        dim.status === 'excellent'
                          ? 'text-emerald-600'
                          : dim.status === 'good'
                            ? 'text-blue-600'
                            : 'text-amber-600'
                      )}
                    >
                      {dim.score}/{dim.maxScore}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-200',
                        dim.status === 'excellent'
                          ? 'bg-emerald-500'
                          : dim.status === 'good'
                            ? 'bg-blue-500'
                            : 'bg-amber-500'
                      )}
                      style={{ width: `${ratioPct}%` }}
                    />
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-slate-400">{dim.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Detected Issues */}
      {snapshot && snapshot.evaluation.issues.length > 0 && (
        <div className="mt-3 rounded-lg border border-amber-200/80 bg-amber-50/60 p-2 text-[10.5px] text-amber-800">
          <div className="mb-1 flex items-center gap-1 font-semibold">
            <AlertCircle className="h-3 w-3 shrink-0 text-amber-600" />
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
