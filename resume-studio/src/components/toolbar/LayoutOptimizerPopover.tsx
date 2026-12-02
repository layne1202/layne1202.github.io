'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  FileCheck2,
  Layers,
  Loader2,
  RotateCcw,
  ShieldAlert,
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
  privacyMode?: boolean;
  onNotify: (message: string) => void;
}

export function LayoutOptimizerPopover({
  open,
  privacyMode = false,
  onNotify,
}: LayoutOptimizerPopoverProps): React.ReactElement | null {
  const undo = useResumeStore((s) => s.undo);
  const autoBoldAllMetricsInActiveVersion = useResumeStore(
    (s) => s.autoBoldAllMetricsInActiveVersion
  );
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

  const handleAutoBoldAll = (): void => {
    const count = autoBoldAllMetricsInActiveVersion();
    if (count > 0) {
      onNotify(`已自动标粗全简历 ${count} 处量化数据与关键指标`);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          setSnapshot(measureLiveLayoutState());
        });
      });
    } else {
      onNotify('未检测到可新增标粗的量化数据，可在编辑区选中关键词按 ⌘B 手动加粗');
    }
  };

  const score = snapshot?.evaluation.totalScore ?? 0;
  const grade = snapshot?.evaluation.grade ?? 'A';
  const fillPct = snapshot ? Math.round(snapshot.metrics.fillRatio * 100) : 0;
  const missingBoldEmphasis = Boolean(
    snapshot?.evaluation.issues.some((iss) => iss.includes('缺少加粗重点词'))
  );

  return (
    <div className="mac-popover animate-mac-pop fixed inset-x-3 top-[92px] z-50 max-h-[76dvh] overflow-y-auto rounded-2xl border border-black/[0.08] p-4 text-xs xl:absolute xl:inset-x-auto xl:top-full xl:left-1/2 xl:mt-2.5 xl:max-h-[84vh] xl:w-[392px] xl:-translate-x-1/2 xl:rounded-2xl">
      {/* Header: Title + Live Score Badge */}
      <div className="flex items-start justify-between gap-3 border-b border-black/[0.06] pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-[8px] bg-gradient-to-b from-[#6366F1] to-[#4F46E5] text-white shadow-[0_2px_6px_rgba(79,70,229,0.35),inset_0_1px_0_rgba(255,255,255,0.28)]">
              <Wand2 className="h-3.5 w-3.5" strokeWidth={2} />
            </span>
            <h3 className="text-[13.5px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
              一键智能排版引擎
            </h3>
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-[#6E6E73]">
            闭环实测 A4 纸面与打印分页保护，智能博弈单页/双页，兼容科研院所与高密学术履历。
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

      {/* Privacy Mode Notice */}
      {privacyMode && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-[#5E5CE6]/25 bg-[#5E5CE6]/[0.07] px-2.5 py-2 text-[10.5px] leading-snug text-[#3730A3]">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5E5CE6]" />
          <span>当前处于隐私脱敏视图，排版高度基于掩码文本测算；最终导出前建议关闭脱敏再精排一次。</span>
        </div>
      )}

      {/* Primary Action Buttons (Hero Auto + 3-Col Specialized Modes) */}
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
            {runningMode === 'smart-auto' ? '正在闭环博弈最佳版式…' : '一键智能布局优化（推荐）'}
          </span>
        </button>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => void handleRun('smart-one-page')}
            data-testid="btn-optimize-one-page"
            className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-black/[0.08] bg-black/[0.03] px-2 py-2 text-[11px] font-medium text-[#1D1D1F] transition-all duration-150 hover:border-[#0071E3]/30 hover:bg-[#0071E3]/[0.07] hover:text-[#0071E3] active:scale-[0.985] disabled:opacity-50"
            title="强制向黄金单页满版收敛（超物理极限时自动保护不崩版）"
          >
            {runningMode === 'smart-one-page' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
            ) : (
              <FileCheck2 className="h-3.5 w-3.5 text-[#0071E3]" strokeWidth={1.85} />
            )}
            <span>黄金单页</span>
          </button>

          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => void handleRun('smart-two-page')}
            data-testid="btn-optimize-two-page"
            className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-black/[0.08] bg-black/[0.03] px-2 py-2 text-[11px] font-medium text-[#1D1D1F] transition-all duration-150 hover:border-[#248A3D]/30 hover:bg-[#34C759]/[0.08] hover:text-[#1D7A36] active:scale-[0.985] disabled:opacity-50"
            title="适合科研院所/硕博详版，打印防溢至第 3 页且自动避免超大字号注水"
          >
            {runningMode === 'smart-two-page' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#248A3D]" />
            ) : (
              <BookOpen className="h-3.5 w-3.5 text-[#248A3D]" strokeWidth={1.85} />
            )}
            <span>黄金双页</span>
          </button>

          <button
            type="button"
            disabled={runningMode !== null}
            onClick={() => void handleRun('hierarchy-polish')}
            data-testid="btn-optimize-hierarchy"
            className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border border-black/[0.08] bg-black/[0.03] px-2 py-2 text-[11px] font-medium text-[#1D1D1F] transition-all duration-150 hover:border-[#5E5CE6]/30 hover:bg-[#5E5CE6]/[0.07] hover:text-[#4338CA] active:scale-[0.985] disabled:opacity-50"
            title="保持现有页数不溢页，精细拉开模块与条目主次层级比"
          >
            {runningMode === 'hierarchy-polish' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#5E5CE6]" />
            ) : (
              <Layers className="h-3.5 w-3.5 text-[#5E5CE6]" strokeWidth={1.85} />
            )}
            <span>主次精修</span>
          </button>
        </div>
      </div>

      {/* Before -> After Optimization Receipt (with Safety Guard & Alternative CTA) */}
      {lastResult && (
        <div
          data-testid="optimizer-result-receipt"
          className={cn(
            'mt-3 rounded-xl border p-2.5',
            lastResult.warningNote
              ? 'border-[#FF9F0A]/35 bg-[#FF9F0A]/[0.09] text-[#9A4200]'
              : 'border-[#34C759]/30 bg-[#34C759]/[0.08] text-[#1D7A36]'
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 font-semibold">
              {lastResult.warningNote ? (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
              )}
              <span className="font-mono">
                {lastResult.applied
                  ? `评分 ${lastResult.beforeScore.totalScore} → ${lastResult.afterScore.totalScore}${
                      lastResult.afterScore.totalScore >= lastResult.beforeScore.totalScore
                        ? ` (+${lastResult.afterScore.totalScore - lastResult.beforeScore.totalScore})`
                        : ''
                    }`
                  : `已保护原版式 (${lastResult.afterScore.totalScore} 分)`}
              </span>
            </div>
            {lastResult.applied && (
              <button
                type="button"
                onClick={handleUndoLast}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors hover:bg-black/[0.06]"
              >
                <RotateCcw className="h-2.5 w-2.5" />
                <span>撤销优化</span>
              </button>
            )}
          </div>

          {lastResult.warningNote && (
            <p className="mt-1.5 text-[10.5px] leading-relaxed">{lastResult.warningNote}</p>
          )}

          {lastResult.recommendedAlternative && (
            <button
              type="button"
              disabled={runningMode !== null}
              onClick={() => void handleRun(lastResult.recommendedAlternative!)}
              data-testid="btn-optimize-recommended-alt"
              className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0071E3] px-2.5 py-1 text-[10.5px] font-semibold text-white shadow-2xs transition-all hover:bg-[#0077ED]"
            >
              <Sparkles className="h-3 w-3" />
              <span>
                {lastResult.recommendedAlternative === 'smart-two-page'
                  ? '一键改用「黄金双页均衡」'
                  : '一键改用「黄金单页满版」'}
              </span>
            </button>
          )}

          {lastResult.applied && (
            <div className="mt-2 flex flex-wrap gap-1 font-mono text-[10px]">
              <span className="rounded-md bg-white/75 px-1.5 py-0.5 text-[#1D1D1F] ring-1 ring-black/[0.06]">
                字号 {lastResult.afterTheme.fontSize}px
              </span>
              <span className="rounded-md bg-white/75 px-1.5 py-0.5 text-[#1D1D1F] ring-1 ring-black/[0.06]">
                行高 {lastResult.afterTheme.lineHeight}
              </span>
              <span className="rounded-md bg-white/75 px-1.5 py-0.5 text-[#1D1D1F] ring-1 ring-black/[0.06]">
                边距 {lastResult.afterTheme.pagePadding}mm
              </span>
              <span className="rounded-md bg-white/75 px-1.5 py-0.5 text-[#1D1D1F] ring-1 ring-black/[0.06]">
                间距 {lastResult.afterTheme.sectionGap}/{lastResult.afterTheme.itemGap ?? 9}px
              </span>
            </div>
          )}

          {lastResult.actionsTaken.length > 0 && (
            <ul className="mt-1.5 space-y-0.5 text-[10.5px] opacity-90">
              {lastResult.actionsTaken.slice(0, 4).map((note, idx) => (
                <li key={idx} className="leading-snug">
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

      {/* Top Detected Issues + One-Click Actionable Fix */}
      {snapshot && snapshot.evaluation.issues.length > 0 && (
        <div className="mt-3.5 rounded-xl border border-[#FF9F0A]/30 bg-[#FF9F0A]/[0.08] p-2.5 text-[10.5px] text-[#9A4200]">
          <div className="mb-1 flex items-center justify-between gap-2 font-semibold">
            <span className="inline-flex items-center gap-1">
              <AlertCircle className="h-3 w-3 shrink-0 text-[#D97706]" />
              <span>发现 {snapshot.evaluation.issues.length} 项可优化点</span>
            </span>
            {missingBoldEmphasis && (
              <button
                type="button"
                onClick={handleAutoBoldAll}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-[#5E5CE6] shadow-2xs ring-1 ring-[#5E5CE6]/25 transition-colors hover:bg-[#5E5CE6] hover:text-white"
              >
                <Sparkles className="h-2.5 w-2.5" />
                <span>一键标粗数据</span>
              </button>
            )}
          </div>
          <ul className="space-y-0.5 leading-snug">
            {snapshot.evaluation.issues.slice(0, 3).map((issue, idx) => (
              <li key={idx}>• {issue}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
