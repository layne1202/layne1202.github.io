'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Columns2,
  Eye,
  EyeOff,
  Maximize2,
  Minus,
  Moon,
  PanelBottom,
  Plus,
  ScanEye,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { PageDivider } from '@/components/preview/PageDivider';
import { ResumeRenderer } from '@/components/preview/ResumeRenderer';
import { CoverLetterSheet } from '@/components/templates/SharedParts';
import { usePageBreak } from '@/hooks/usePageBreak';
import { runLiveLayoutOptimization } from '@/lib/liveLayoutRunner';
import { cn } from '@/lib/utils';
import type { RedactOptions, ResumeVersion } from '@/types/resume';

export type DeskTheme = 'light' | 'dark';
export type WorkspaceLayoutMode = 'bottom' | 'split';

export interface CanvasFocusRequest {
  targetId: string;
  seq: number;
}

interface CanvasProps {
  version: ResumeVersion;
  focusRequest?: CanvasFocusRequest | null;
  deskTheme: DeskTheme;
  onToggleDeskTheme: () => void;
  layoutMode: WorkspaceLayoutMode;
  onToggleLayoutMode: () => void;
  privacyMode: boolean;
  redactOptions?: RedactOptions;
  blurMedia?: boolean;
  onTogglePrivacyMode: () => void;
  scanMode?: boolean;
  onToggleScanMode?: () => void;
  showPageGuides: boolean;
  onTogglePageGuides: () => void;
  onSelectBasics?: () => void;
  onSelectSection?: (sectionId: string) => void;
  onOpenCoverLetter?: () => void;
  onNotify?: (message: string) => void;
}

const A4_WIDTH_FALLBACK_PX = (210 / 25.4) * 96; // 793.7px at 96dpi
const LETTER_WIDTH_FALLBACK_PX = (215.9 / 25.4) * 96; // 816px at 96dpi
const MIN_ZOOM = 0.32;
const MAX_ZOOM = 1.35;

export function Canvas({
  version,
  focusRequest,
  deskTheme,
  onToggleDeskTheme,
  layoutMode,
  onToggleLayoutMode,
  privacyMode,
  redactOptions,
  blurMedia = true,
  onTogglePrivacyMode,
  scanMode = false,
  onToggleScanMode,
  showPageGuides,
  onTogglePageGuides,
  onSelectBasics,
  onSelectSection,
  onOpenCoverLetter,
  onNotify,
}: CanvasProps): React.ReactElement {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const paperRef = useRef<HTMLDivElement | null>(null);
  const probeRef = useRef<HTMLDivElement | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const paperSize = version.themeConfig.paperSize ?? 'a4';
  const isLetter = paperSize === 'letter';
  const fallbackWidthPx = isLetter ? LETTER_WIDTH_FALLBACK_PX : A4_WIDTH_FALLBACK_PX;

  const [autoFit, setAutoFit] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1);
  const [paperWidthPx, setPaperWidthPx] = useState<number>(fallbackWidthPx);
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

  // Compute generous full-scale auto-fit zoom (targets crisp 100% A4 / US Letter readability on desktop)
  useEffect(() => {
    const viewport = viewportRef.current;
    const probe = probeRef.current;
    if (!viewport) return;

    const recalc = (): void => {
      const measuredW = probe?.getBoundingClientRect().width ?? 0;
      const realPaperWidth = measuredW > 400 ? measuredW : fallbackWidthPx;
      setPaperWidthPx(realPaperWidth);

      if (autoFit) {
        const horizontalPad = viewport.clientWidth < 640 ? 20 : 72;
        const availableWidth = Math.max(260, viewport.clientWidth - horizontalPad);
        const computed = Math.min(1.02, Math.max(MIN_ZOOM, availableWidth / realPaperWidth));
        setZoom(Number(computed.toFixed(2)));
      }
    };

    recalc();
    const rafId = window.requestAnimationFrame(recalc);
    const observer = new ResizeObserver(recalc);
    observer.observe(viewport);
    if (probe) observer.observe(probe);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [autoFit, fallbackWidthPx, paperSize]);

  const handleZoomStep = useCallback((delta: number) => {
    setAutoFit(false);
    setZoom((prev) => Number(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev + delta)).toFixed(2)));
  }, []);

  const handleSetZoom = useCallback((target: number) => {
    setAutoFit(false);
    setZoom(target);
  }, []);

  // Native macOS trackpad pinch / Ctrl+Wheel smooth zoom + ⌘0 Fit Width shortcut
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const step = e.deltaY > 0 ? -0.05 : 0.05;
      setAutoFit(false);
      setZoom((prev) => Number(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, prev + step)).toFixed(2)));
    };

    const handleKey = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (!e.metaKey && !e.ctrlKey) return;
      if (e.key === '0') {
        e.preventDefault();
        setAutoFit(true);
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        handleZoomStep(0.1);
      } else if (e.key === '-') {
        e.preventDefault();
        handleZoomStep(-0.1);
      }
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', handleKey);
    return () => {
      viewport.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', handleKey);
    };
  }, [handleZoomStep]);

  // Smoothly auto-scroll & gently highlight the corresponding resume module when selecting a bottom tab
  useEffect(() => {
    if (!focusRequest) return;

    const findTargetEl = (): HTMLElement | null => {
      const paper = paperRef.current;
      if (!paper) return null;
      const safeId =
        typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
          ? CSS.escape(focusRequest.targetId)
          : focusRequest.targetId.replace(/"/g, '\\"');
      return paper.querySelector<HTMLElement>(`[data-resume-target="${safeId}"]`);
    };

    const scrollToTarget = (flash: boolean): void => {
      const viewport = viewportRef.current;
      const targetEl = findTargetEl();
      if (!viewport || !targetEl) return;

      const viewportRect = viewport.getBoundingClientRect();
      const targetRect = targetEl.getBoundingClientRect();
      const absoluteTopInScroll = targetRect.top - viewportRect.top + viewport.scrollTop;
      const comfortMargin =
        focusRequest.targetId === 'basics'
          ? 24
          : Math.min(48, Math.max(18, Math.round(viewport.clientHeight * 0.1)));
      const desiredTop = Math.max(0, Math.round(absoluteTopInScroll - comfortMargin));

      viewport.scrollTo({
        top: desiredTop,
        behavior: 'smooth',
      });

      if (flash) {
        targetEl.classList.remove('resume-target-flash');
        void targetEl.offsetWidth;
        targetEl.classList.add('resume-target-flash');
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
        }
        flashTimerRef.current = window.setTimeout(() => {
          targetEl.classList.remove('resume-target-flash');
        }, 1200);
      }
    };

    const rafId = window.requestAnimationFrame(() => {
      scrollToTarget(true);
    });

    // Re-align gently after the 300ms bottom drawer spring expansion settles if drawer just opened
    const settleTimer = window.setTimeout(() => {
      const viewport = viewportRef.current;
      const targetEl = findTargetEl();
      if (!viewport || !targetEl) return;
      const vRect = viewport.getBoundingClientRect();
      const tRect = targetEl.getBoundingClientRect();
      if (tRect.top < vRect.top + 8 || tRect.top > vRect.bottom - 72) {
        scrollToTarget(false);
      }
    }, 340);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(settleTimer);
    };
  }, [focusRequest]);

  const handleQuickOptimize = useCallback(
    async (mode: 'smart-one-page' | 'smart-two-page' | 'smart-auto') => {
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
  const isDarkDesk = deskTheme === 'dark';

  return (
    <div
      className={cn(
        'relative flex h-full w-full flex-col overflow-hidden transition-colors duration-300',
        isDarkDesk ? 'canvas-backdrop-dark' : 'canvas-backdrop-light'
      )}
    >
      {/* Hidden exact physical paper probe (A4: 210x297mm | US Letter: 215.9x279.4mm) */}
      <div
        ref={probeRef}
        data-a4-probe="true"
        data-paper-size={paperSize}
        aria-hidden="true"
        className="pointer-events-none invisible fixed top-0 left-0 -z-50"
        style={
          isLetter
            ? { width: '215.9mm', height: '279.4mm' }
            : { width: '210mm', height: '297mm' }
        }
      />

      {/* macOS Frosted Glass Zoom & Desk Pill: static strip on mobile, floating top-right on desktop */}
      <div
        className={cn(
          'z-20 flex shrink-0 items-center justify-center border-b px-2.5 py-1.5 md:pointer-events-none md:absolute md:right-4 md:border-0 md:bg-transparent md:p-0',
          privacyMode && scanMode
            ? 'md:top-[84px]'
            : privacyMode || scanMode
              ? 'md:top-12'
              : 'md:top-3.5',
          isDarkDesk
            ? 'border-white/10 bg-[#1C1E24]/75'
            : 'border-black/[0.06] bg-white/60 backdrop-blur-md'
        )}
      >
        <div
          className={cn(
            'pointer-events-auto flex items-center gap-0.5 rounded-full border px-2 py-1 text-[11px] backdrop-blur-xl transition-colors duration-200',
            isDarkDesk
              ? 'border-white/12 bg-[#2C2C2E]/88 text-[#F5F5F7] shadow-[0_10px_28px_-8px_rgba(0,0,0,0.5)]'
              : 'border-black/[0.08] bg-white/85 text-[#1D1D1F] shadow-[0_6px_20px_-6px_rgba(15,23,42,0.16),0_0_0_0.5px_rgba(0,0,0,0.03)]'
          )}
        >
          <button
            type="button"
            onClick={() => handleZoomStep(-0.1)}
            className={cn(
              'cursor-pointer rounded-full p-1 transition-colors',
              isDarkDesk
                ? 'text-slate-300 hover:bg-white/12 hover:text-white'
                : 'text-[#515154] hover:bg-black/[0.06] hover:text-[#1D1D1F]'
            )}
            aria-label="缩小画布"
            title="缩小画布 (⌘-)"
          >
            <Minus className="h-3 w-3" strokeWidth={2} />
          </button>

          {([0.75, 1, 1.2] as const).map((preset) => {
            const activePreset = !autoFit && Math.abs(zoom - preset) < 0.015;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => handleSetZoom(preset)}
                className={cn(
                  'hidden cursor-pointer rounded-full px-2 py-0.5 font-mono text-[10.5px] transition-all duration-150 md:inline-block',
                  activePreset
                    ? 'bg-[#0071E3] font-semibold text-white shadow-2xs'
                    : isDarkDesk
                      ? 'text-slate-300 hover:bg-white/10 hover:text-white'
                      : 'text-[#515154] hover:bg-black/[0.06] hover:text-[#1D1D1F]'
                )}
              >
                {Math.round(preset * 100)}%
              </button>
            );
          })}

          <span
            className={cn(
              'min-w-[38px] text-center font-mono text-[11px] font-medium md:hidden',
              isDarkDesk ? 'text-slate-100' : 'text-[#1D1D1F]'
            )}
          >
            {Math.round(zoom * 100)}%
          </span>

          <button
            type="button"
            onClick={() => handleZoomStep(0.1)}
            className={cn(
              'cursor-pointer rounded-full p-1 transition-colors',
              isDarkDesk
                ? 'text-slate-300 hover:bg-white/12 hover:text-white'
                : 'text-[#515154] hover:bg-black/[0.06] hover:text-[#1D1D1F]'
            )}
            aria-label="放大画布"
            title="放大画布 (⌘+)"
          >
            <Plus className="h-3 w-3" strokeWidth={2} />
          </button>

          <span
            className={cn('mx-1 h-3.5 w-[1px]', isDarkDesk ? 'bg-white/15' : 'bg-black/[0.1]')}
          />

          <button
            type="button"
            onClick={() => setAutoFit(true)}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors',
              autoFit
                ? isDarkDesk
                  ? 'bg-[#0A84FF]/28 text-[#8AC4FF]'
                  : 'bg-[#0071E3]/12 text-[#0071E3]'
                : isDarkDesk
                  ? 'text-slate-300 hover:bg-white/10'
                  : 'text-[#515154] hover:bg-black/[0.06]'
            )}
            title="适应画布宽度 (⌘0)"
          >
            <Maximize2 className="h-3 w-3" strokeWidth={1.85} />
            <span>适应</span>
          </button>

          <button
            type="button"
            onClick={onTogglePageGuides}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors',
              showPageGuides
                ? isDarkDesk
                  ? 'bg-white/15 text-white'
                  : 'bg-black/[0.07] text-[#1D1D1F]'
                : isDarkDesk
                  ? 'text-slate-400 hover:bg-white/10'
                  : 'text-[#86868B] hover:bg-black/[0.06]'
            )}
            title="显示/隐藏 A4 虚拟分页参考线"
          >
            {showPageGuides ? (
              <Eye className="h-3 w-3" strokeWidth={1.85} />
            ) : (
              <EyeOff className="h-3 w-3" strokeWidth={1.85} />
            )}
            <span className="hidden sm:inline">分页线</span>
          </button>

          <span
            className={cn('mx-0.5 h-3.5 w-[1px]', isDarkDesk ? 'bg-white/15' : 'bg-black/[0.1]')}
          />

          <button
            type="button"
            data-testid="btn-toggle-layout-mode"
            onClick={onToggleLayoutMode}
            className={cn(
              'hidden cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors lg:inline-flex',
              layoutMode === 'split'
                ? isDarkDesk
                  ? 'bg-[#0A84FF]/28 text-[#8AC4FF]'
                  : 'bg-[#0071E3]/12 text-[#0071E3]'
                : isDarkDesk
                  ? 'text-slate-300 hover:bg-white/10'
                  : 'text-[#515154] hover:bg-black/[0.06]'
            )}
            title={
              layoutMode === 'split'
                ? '当前为左右分屏模式（左简历 · 右编辑），点击切回上下分屏 (⌘\\)'
                : '切换为左右分屏写作模式（左侧整页简历 · 右侧输入面板 · ⌘\\）'
            }
          >
            {layoutMode === 'split' ? (
              <PanelBottom className="h-3 w-3" strokeWidth={1.85} />
            ) : (
              <Columns2 className="h-3 w-3" strokeWidth={1.85} />
            )}
            <span>{layoutMode === 'split' ? '上下' : '分屏'}</span>
          </button>

          {onToggleScanMode && (
            <button
              type="button"
              data-testid="btn-toggle-scan-mode"
              onClick={onToggleScanMode}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors',
                scanMode
                  ? 'bg-[#FF9F0A] text-white shadow-2xs'
                  : isDarkDesk
                    ? 'text-slate-300 hover:bg-white/10'
                    : 'text-[#515154] hover:bg-black/[0.06]'
              )}
              title={
                scanMode
                  ? '关闭 6 秒 HR 扫读热区模拟'
                  : '开启 6 秒 HR 扫读热区模拟（弱化普通正文，检验大标题、机构与加粗数据是否一眼抓眼球）'
              }
            >
              <ScanEye className="h-3 w-3" strokeWidth={1.9} />
              <span className="hidden sm:inline">{scanMode ? '扫读中' : '6s扫读'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-toggle-privacy-mode"
            onClick={onTogglePrivacyMode}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors',
              privacyMode
                ? 'bg-[#5E5CE6] text-white shadow-2xs'
                : isDarkDesk
                  ? 'text-slate-300 hover:bg-white/10'
                  : 'text-[#515154] hover:bg-black/[0.06]'
            )}
            title={
              privacyMode
                ? '隐私脱敏预览已开启（点击恢复真实信息）'
                : '开启一键隐私脱敏模式（分享/录屏前自动隐藏手机/邮箱/姓名与模糊照片，不修改原数据）'
            }
          >
            {privacyMode ? (
              <ShieldCheck className="h-3 w-3" strokeWidth={2} />
            ) : (
              <Shield className="h-3 w-3" strokeWidth={1.85} />
            )}
            <span className="hidden sm:inline">{privacyMode ? '已脱敏' : '脱敏'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-toggle-desk-theme"
            onClick={onToggleDeskTheme}
            className={cn(
              'inline-flex cursor-pointer items-center justify-center rounded-full p-1 transition-colors',
              isDarkDesk
                ? 'text-amber-300 hover:bg-white/12'
                : 'text-[#515154] hover:bg-black/[0.06] hover:text-[#1D1D1F]'
            )}
            title={isDarkDesk ? '切换至明亮工作室桌面（Apple Pages 风格）' : '切换至深色沉浸审阅桌面'}
            aria-label={isDarkDesk ? '切换至明亮画布桌面' : '切换至深色画布桌面'}
          >
            {isDarkDesk ? (
              <Sun className="h-3.5 w-3.5" strokeWidth={1.9} />
            ) : (
              <Moon className="h-3.5 w-3.5" strokeWidth={1.9} />
            )}
          </button>
        </div>
      </div>

      {/* Zero-Mutation Privacy Redact Banner */}
      {privacyMode && (
        <div
          data-testid="privacy-mode-banner"
          className="z-10 flex shrink-0 items-center justify-center border-b border-[#5E5CE6]/20 bg-[#5E5CE6]/[0.1] px-3 py-1.5 text-[11px] text-[#3730A3] backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#5E5CE6]" />
            <span>
              <strong>隐私脱敏模式已开启</strong>：
              {(() => {
                const maskedItems = [
                  redactOptions?.maskName !== false ? '姓名' : '',
                  redactOptions?.maskContact !== false ? '电话/邮箱' : '',
                  (redactOptions?.blurMedia ?? blurMedia) ? '照片/二维码' : '',
                ].filter(Boolean);
                return maskedItems.length > 0
                  ? `${maskedItems.join('、')}已自动掩码（仅影响预览与导出，真实云端数据安全保留）`
                  : '当前未勾选掩码项（可在「设置 → 工作台」勾选脱敏范围）';
              })()}
            </span>
            <button
              type="button"
              onClick={onTogglePrivacyMode}
              className="cursor-pointer rounded-full bg-[#5E5CE6] px-2.5 py-0.5 text-[10.5px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              恢复真实视图
            </button>
          </div>
        </div>
      )}

      {/* 6-Second HR Scan Review Mode Banner */}
      {scanMode && (
        <div
          data-testid="scan-mode-banner"
          className="z-10 flex shrink-0 items-center justify-center border-b border-[#FF9F0A]/25 bg-[#FF9F0A]/[0.12] px-3 py-1.5 text-[11px] text-[#8A4B00] backdrop-blur-md"
        >
          <div className="flex flex-wrap items-center justify-center gap-2">
            <ScanEye className="h-3.5 w-3.5 shrink-0 text-[#D97706]" />
            <span>
              <strong>6 秒 HR 扫读热区模拟</strong>：普通正文已淡化，请检验姓名、模块标题与 <strong className="rounded bg-amber-200/80 px-1">加粗核心数据</strong> 能否在 6 秒内传递核心卖点
            </span>
            {onToggleScanMode && (
              <button
                type="button"
                onClick={onToggleScanMode}
                className="cursor-pointer rounded-full bg-[#D97706] px-2.5 py-0.5 text-[10.5px] font-semibold text-white transition-opacity hover:opacity-90"
              >
                退出扫读模拟
              </button>
            )}
          </div>
        </div>
      )}

      {/* Centered Full-Scale Paper Stage (A4 / US Letter) */}
      <div
        ref={viewportRef}
        data-paper-size={paperSize}
        className={cn(
          'workbench-scroll relative flex-1 overflow-auto px-2.5 pt-3.5 pb-24 sm:px-6 sm:pt-8 sm:pb-28',
          privacyMode && 'privacy-redact-active',
          privacyMode && !blurMedia && 'privacy-no-blur',
          scanMode && 'scan-review-active'
        )}
      >
        <div className="mx-auto flex flex-col items-center gap-6">
          {/* Optional Standalone Cover Letter Page (when enabled) */}
          {version.coverLetter?.enabled && (
            <div className="flex flex-col items-center gap-2.5">
              <span
                className={cn(
                  'rounded-full px-3 py-0.5 text-[11px] font-medium backdrop-blur-md',
                  isDarkDesk
                    ? 'bg-black/45 text-blue-200 ring-1 ring-blue-400/30'
                    : 'bg-white/85 text-[#0071E3] ring-1 ring-[#0071E3]/20 shadow-2xs'
                )}
              >
                独立首页 · 自荐信（点击纸面或顶栏「自荐信」修改）
              </span>
              <div
                className="relative transition-[width,height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                style={{
                  width: `${scaledWidth}px`,
                  height: `${Math.round(pageMetrics.pageHeightPx * zoom)}px`,
                }}
              >
                <div
                  className={cn(
                    'origin-top-left rounded-[3px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                    isDarkDesk ? 'mac-paper-shadow-dark' : 'mac-paper-shadow-light'
                  )}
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
            className="relative transition-[width,height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{
              width: `${scaledWidth}px`,
              height: `${scaledHeight}px`,
            }}
          >
            <div
              className={cn(
                'relative origin-top-left rounded-[3px] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
                isDarkDesk ? 'mac-paper-shadow-dark' : 'mac-paper-shadow-light'
              )}
              style={{
                width: `${paperWidthPx}px`,
                transform: `scale(${zoom})`,
              }}
            >
              <div
                ref={paperRef}
                data-resume-paper-stage="true"
                data-paper-size={paperSize}
                className="relative overflow-hidden rounded-[3px] bg-white"
              >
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
                paperSize={paperSize}
                pageHeightPx={pageMetrics.pageHeightPx}
                pageCount={pageMetrics.pageCount}
                showPageNumbers={Boolean(version.themeConfig.showPageNumbers)}
                isEn={version.themeConfig.locale === 'en'}
              />
            </div>
          </div>

          {/* Harmonized Centered Page Status Pill beneath A4 Paper */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs">
            {pageMetrics.pageCount === 1 ? (
              <>
                <div
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 backdrop-blur-md transition-colors',
                    isDarkDesk
                      ? 'bg-[#2C2C2E]/85 text-slate-200 ring-1 ring-white/10'
                      : 'bg-white/85 text-[#424245] shadow-2xs ring-1 ring-black/[0.07]'
                  )}
                >
                  <CheckCircle2
                    className={cn(
                      'h-3.5 w-3.5',
                      isDarkDesk ? 'text-[#30D158]' : 'text-[#248A3D]'
                    )}
                    strokeWidth={2}
                  />
                  <span>
                    第 1 页 · 填充率{' '}
                    <strong
                      className={cn(
                        'font-mono font-semibold',
                        isDarkDesk ? 'text-[#30D158]' : 'text-[#1D7A36]'
                      )}
                    >
                      {fillPct}%
                    </strong>
                    {fillPct >= 86 ? ' · 黄金单页' : fillPct < 74 ? ' · 页底偏空' : ''}
                  </span>
                </div>
                {fillPct < 80 && (
                  <button
                    type="button"
                    disabled={optimizing}
                    onClick={() => void handleQuickOptimize('smart-one-page')}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-50',
                      isDarkDesk
                        ? 'border border-[#5E5CE6]/50 bg-[#5E5CE6]/25 text-indigo-100 hover:bg-[#5E5CE6]/40'
                        : 'bg-[#0071E3] text-white shadow-[0_2px_8px_-2px_rgba(0,113,227,0.4)] hover:bg-[#0077ED]'
                    )}
                    title="自动扩充留白与行距，让内容舒展饱满至黄金单页"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{optimizing ? '排版优化中…' : '一键舒展满版'}</span>
                  </button>
                )}
              </>
            ) : pageMetrics.pageCount === 2 &&
              pageMetrics.fillRatio >= 1.62 &&
              pageMetrics.fillRatio <= 2.005 ? (
              <>
                <div
                  data-testid="canvas-status-balanced-2p"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 backdrop-blur-md transition-colors',
                    isDarkDesk
                      ? 'bg-[#2C2C2E]/85 text-slate-200 ring-1 ring-white/10'
                      : 'bg-white/85 text-[#424245] shadow-2xs ring-1 ring-black/[0.07]'
                  )}
                >
                  <CheckCircle2
                    className={cn(
                      'h-3.5 w-3.5',
                      isDarkDesk ? 'text-[#30D158]' : 'text-[#248A3D]'
                    )}
                    strokeWidth={2}
                  />
                  <span>
                    共 <strong className="font-mono font-semibold">2</strong> 页 · 双页黄金均衡{' '}
                    <strong
                      className={cn(
                        'font-mono font-semibold',
                        isDarkDesk ? 'text-[#30D158]' : 'text-[#1D7A36]'
                      )}
                    >
                      {fillPct}%
                    </strong>
                  </span>
                </div>

                <button
                  type="button"
                  disabled={optimizing}
                  onClick={() => void handleQuickOptimize('smart-two-page')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-50',
                    isDarkDesk
                      ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                      : 'bg-white/80 text-[#515154] ring-1 ring-black/[0.08] hover:bg-white hover:text-[#0071E3]'
                  )}
                  title="检查打印防溢缓冲并精调双页均衡度"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>{optimizing ? '微调中…' : '双页精调'}</span>
                </button>
              </>
            ) : (
              <>
                <div
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 backdrop-blur-md transition-colors',
                    isDarkDesk
                      ? 'bg-[#2C2C2E]/90 text-amber-100 ring-1 ring-amber-400/35'
                      : 'bg-white/90 text-[#9A4200] shadow-2xs ring-1 ring-[#FF9F0A]/35'
                  )}
                >
                  <AlertTriangle
                    className={cn(
                      'h-3.5 w-3.5',
                      isDarkDesk ? 'text-[#FF9F0A]' : 'text-[#D97706]'
                    )}
                    strokeWidth={2}
                  />
                  <span>
                    共 <strong className="font-mono font-semibold">{pageMetrics.pageCount}</strong> 页（占用{' '}
                    <span className="font-mono">{fillPct}%</span>
                    {pageMetrics.pageCount === 2 && pageMetrics.fillRatio <= 1.32
                      ? ` · 超出单页 +${pageMetrics.overflowPx}px`
                      : pageMetrics.pageCount === 2
                        ? ` · 第 2 页仅占 ${Math.max(1, fillPct - 100)}%`
                        : ''}
                    ）
                  </span>
                </div>

                <button
                  type="button"
                  disabled={optimizing}
                  onClick={() =>
                    void handleQuickOptimize(
                      pageMetrics.fillRatio <= 1.24
                        ? 'smart-one-page'
                        : pageMetrics.pageCount >= 2 && pageMetrics.fillRatio > 1.35
                          ? 'smart-two-page'
                          : 'smart-auto'
                    )
                  }
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition-all duration-150 active:scale-[0.98] disabled:opacity-50',
                    isDarkDesk
                      ? 'border border-[#0A84FF]/50 bg-[#0A84FF]/28 text-blue-100 hover:bg-[#0A84FF]/42'
                      : 'bg-[#0071E3] text-white shadow-[0_2px_8px_-2px_rgba(0,113,227,0.4)] hover:bg-[#0077ED]'
                  )}
                  title="闭环测量 A4 纸面与打印分页边界，智能收敛至主次分明的黄金排版"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>
                    {optimizing
                      ? '闭环计算中…'
                      : pageMetrics.fillRatio <= 1.24
                        ? '一键收进单页'
                        : pageMetrics.pageCount >= 2 && pageMetrics.fillRatio > 1.35
                          ? '一键双页均衡'
                          : '一键智能排版'}
                  </span>
                </button>
              </>
            )}

            {pageMetrics.straddlingItemCount > 0 && (
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] backdrop-blur-md',
                  isDarkDesk
                    ? 'bg-[#2C2C2E]/75 text-slate-300 ring-1 ring-white/10'
                    : 'bg-white/75 text-[#6E6E73] ring-1 ring-black/[0.06]'
                )}
              >
                {pageMetrics.straddlingItemCount} 处跨页条目已开启防截断保护
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
