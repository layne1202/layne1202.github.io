'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Cloud,
  CloudOff,
  Columns2,
  Copy,
  Database,
  FileText,
  GraduationCap,
  Home,
  Keyboard,
  LayoutTemplate,
  Layers,
  LogOut,
  MailOpen,
  Moon,
  Palette,
  PanelBottom,
  Redo2,
  RotateCcw,
  Search,
  Settings,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import type { DeskTheme, WorkspaceLayoutMode } from '@/components/preview/Canvas';
import { ActionButtons } from '@/components/toolbar/ActionButtons';
import { LayoutOptimizerPopover } from '@/components/toolbar/LayoutOptimizerPopover';
import { TemplateGalleryModal } from '@/components/toolbar/TemplateGalleryModal';
import { getTemplateMeta, TEMPLATE_CATALOG } from '@/components/templates/templateCatalog';
import { Button, Switch } from '@/components/ui/primitives';
import { runLiveLayoutOptimization } from '@/lib/liveLayoutRunner';
import { cn, formatClockTime, normalizeHex } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import {
  COLOR_PRESETS,
  FONT_PRESET_OPTIONS,
  type EntryHeaderLayout,
  type FontPreset,
  type ResumeLocale,
  type ResumeVersion,
  type TemplateId,
} from '@/types/resume';

type ActivePopover = 'optimize' | 'spacing' | 'font' | 'skin' | 'version' | 'workspace' | 'spaces' | null;

const THREE_COL_SUPPORTED_TEMPLATES = new Set<TemplateId>([
  'academic',
  'formal-badge',
  'capsule-banner',
  'dual-header',
  'slashed-flag',
  'wall-street',
  'top-accent-clean',
  'diagonal-banner',
  'banner-split',
  'icon-spine',
  'table-grid',
  'framed-artistic',
]);

export type CloudSyncStatus = 'synced' | 'syncing' | 'error' | 'offline';

export interface ExportModalTrigger {
  tab: 'files' | 'copier';
  seq: number;
}

interface TopStyleBarProps {
  activeVersion: ResumeVersion;
  exportVersion?: ResumeVersion;
  privacyMode?: boolean;
  scanMode?: boolean;
  layoutMode?: WorkspaceLayoutMode;
  deskTheme?: DeskTheme;
  drawerOpen?: boolean;
  showPageGuides?: boolean;
  savePulse: boolean;
  cloudSyncStatus?: CloudSyncStatus;
  externalTemplateOpenSeq?: number;
  exportModalTrigger?: ExportModalTrigger | null;
  onStylePopoverOpen: () => void;
  onOpenCommandPalette: () => void;
  onSetLayoutMode?: (mode: WorkspaceLayoutMode) => void;
  onSetDeskTheme?: (theme: DeskTheme) => void;
  onTogglePrivacyMode?: () => void;
  onToggleScanMode?: () => void;
  onToggleDrawer?: () => void;
  onTogglePageGuides?: () => void;
  onOpenAppCopier?: () => void;
  onOpenVersions: () => void;
  onOpenLibrary: () => void;
  onOpenJdMatch: () => void;
  onOpenCoverLetter: () => void;
  onOpenTracker?: () => void;
  onOpenAiInterview?: () => void;
  onOpenShareLinks?: () => void;
  onOpenPublicationImport?: () => void;
  onLogout?: () => void;
  onNotify: (message: string) => void;
}

const FONT_SIZE_OPTIONS: ReadonlyArray<number> = [11, 11.5, 12, 12.5, 13, 13.5, 14, 15];

export function TopStyleBar({
  activeVersion,
  exportVersion,
  privacyMode = false,
  scanMode = false,
  layoutMode = 'bottom',
  deskTheme = 'light',
  drawerOpen = true,
  showPageGuides = true,
  savePulse,
  cloudSyncStatus = 'offline',
  externalTemplateOpenSeq = 0,
  exportModalTrigger = null,
  onStylePopoverOpen,
  onOpenCommandPalette,
  onSetLayoutMode,
  onSetDeskTheme,
  onTogglePrivacyMode,
  onToggleScanMode,
  onToggleDrawer,
  onTogglePageGuides,
  onOpenAppCopier,
  onOpenVersions,
  onOpenLibrary,
  onOpenJdMatch,
  onOpenCoverLetter,
  onOpenTracker,
  onOpenAiInterview,
  onOpenShareLinks,
  onOpenPublicationImport,
  onLogout,
  onNotify,
}: TopStyleBarProps): React.ReactElement {
  const versions = useResumeStore((s) => s.versions);
  const masterCount = useResumeStore((s) => s.masterLibrary.items.length);
  const applicationsCount = useResumeStore((s) => s.applications.length);
  const lastSavedAt = useResumeStore((s) => s.lastSavedAt);
  const pastLength = useResumeStore((s) => s.past.length);
  const futureLength = useResumeStore((s) => s.future.length);
  const undo = useResumeStore((s) => s.undo);
  const redo = useResumeStore((s) => s.redo);
  const setActiveVersion = useResumeStore((s) => s.setActiveVersion);
  const duplicateVersion = useResumeStore((s) => s.duplicateVersion);
  const updateThemeConfig = useResumeStore((s) => s.updateThemeConfig);
  const resetThemeConfig = useResumeStore((s) => s.resetThemeConfig);
  const applyLocaleSectionTitles = useResumeStore((s) => s.applyLocaleSectionTitles);

  const [popover, setPopover] = useState<ActivePopover>(null);
  const [templateModalOpen, setTemplateModalOpen] = useState<boolean>(false);
  const [hexDraft, setHexDraft] = useState<string>(activeVersion.themeConfig.primaryColor);
  const barRef = useRef<HTMLDivElement | null>(null);

  const { themeConfig } = activeVersion;
  const activeFontPreset: FontPreset =
    themeConfig.fontPreset ?? (themeConfig.fontFamily === 'serif' ? 'songti' : 'yahei');
  const hasCoverOrTitle = Boolean(
    activeVersion.coverLetter?.enabled || activeVersion.titleBar?.enabled
  );

  useEffect(() => {
    setHexDraft(themeConfig.primaryColor);
  }, [themeConfig.primaryColor]);

  useEffect(() => {
    if (externalTemplateOpenSeq > 0) {
      setPopover(null);
      setTemplateModalOpen(true);
    }
  }, [externalTemplateOpenSeq]);

  useEffect(() => {
    if (!popover) return;
    const handleOutside = (e: MouseEvent): void => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setPopover(null);
      }
    };
    const handleEsc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPopover(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [popover]);

  const toggleStylePopover = (target: Exclude<ActivePopover, null | 'version' | 'spaces'>): void => {
    setPopover((prev) => {
      const next = prev === target ? null : target;
      if (next !== null) {
        onStylePopoverOpen();
      }
      return next;
    });
  };

  const handleHexChange = (val: string): void => {
    setHexDraft(val);
    const cleaned = val.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) {
      updateThemeConfig({ primaryColor: cleaned.toUpperCase() });
    }
  };

  const handleHexBlur = (): void => {
    const norm = normalizeHex(hexDraft);
    setHexDraft(norm);
    updateThemeConfig({ primaryColor: norm });
  };

  const toolBtnClass = (active: boolean): string =>
    cn(
      'flex shrink-0 cursor-pointer flex-row items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-all duration-150 active:scale-[0.97] xl:flex-col xl:gap-0.5 xl:rounded-[10px] xl:border-0 xl:px-2.5 xl:py-1.5',
      active
        ? 'border-[#0071E3]/25 bg-[#0071E3]/[0.1] text-[#0071E3]'
        : 'border-black/[0.07] bg-white/90 text-[#3A3A3C] hover:bg-black/[0.05] hover:text-[#1D1D1F] xl:bg-transparent xl:text-[#424245] xl:hover:bg-black/[0.055]'
    );

  const popoverSheetClass =
    'mac-popover animate-mac-pop fixed inset-x-3 top-[92px] z-50 max-h-[72dvh] overflow-y-auto rounded-2xl border border-black/[0.08] p-4 text-xs xl:absolute xl:inset-x-auto xl:top-full xl:left-1/2 xl:mt-2.5 xl:max-h-[82vh] xl:-translate-x-1/2 xl:rounded-2xl';

  return (
    <>
      <header
        ref={barRef}
        className="mac-toolbar relative z-40 flex shrink-0 flex-col border-b border-black/[0.08] xl:h-[58px] xl:flex-row xl:items-center xl:justify-between xl:gap-2 xl:px-4"
      >
        {/* Mobile Row 1 (Primary Identity + Actions) — Unwraps cleanly on xl desktop */}
        <div className="flex h-12 items-center justify-between gap-2 px-2.5 sm:px-3 xl:contents">
          {/* Left: Brand 4-Space Switcher + Active Version Quick Switcher */}
          <div className="flex min-w-0 items-center gap-2 xl:order-1">
            <div className="relative">
              <button
                type="button"
                id="resume-space-switcher-btn"
                onClick={() => setPopover((p) => (p === 'spaces' ? null : 'spaces'))}
                aria-expanded={popover === 'spaces'}
                className={cn(
                  'group flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-1 py-0.5 transition-all hover:bg-black/[0.04]',
                  popover === 'spaces' && 'bg-black/[0.05]'
                )}
                title="切换个人空间（学术主页 / 午后书房 / 简历工坊 / 访客观测台）"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px] bg-gradient-to-b from-[#1682F6] to-[#0071E3] text-white shadow-[0_1px_4px_rgba(0,113,227,0.34),inset_0_1px_0_rgba(255,255,255,0.28)] transition-transform duration-150 group-hover:scale-[1.04]">
                  <FileText className="h-4 w-4" strokeWidth={1.9} />
                </div>
                <div className="hidden text-left 2xl:block">
                  <h1 className="text-[13.5px] leading-none font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                    Resume Studio
                  </h1>
                  <p className="mt-0.5 text-[10px] font-medium text-[#86868B] transition-colors group-hover:text-[#0071E3]">
                    切换空间
                  </p>
                </div>
                <ChevronDown
                  className={cn(
                    'h-3.5 w-3.5 text-[#86868B] transition-transform duration-150',
                    popover === 'spaces' && 'rotate-180 text-[#0071E3]'
                  )}
                />
              </button>

              {popover === 'spaces' && (
                <div
                  id="resume-space-switcher-menu"
                  className="mac-popover animate-mac-pop absolute top-full left-0 z-50 mt-2 w-56 rounded-2xl border border-black/[0.08] p-2 text-xs shadow-xl"
                >
                  <p className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-wide text-[#86868B] uppercase">
                    统一私密空间 · SSO
                  </p>
                  <div className="space-y-0.5">
                    <a
                      href="../"
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[#1D1D1F] transition-colors hover:bg-black/[0.05]"
                    >
                      <Home className="h-3.5 w-3.5 text-[#0071E3]" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">学术主页</div>
                        <div className="text-[10px] text-[#86868B]">zhenguowang.dpdns.org</div>
                      </div>
                    </a>
                    <a
                      href="../journal/"
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[#1D1D1F] transition-colors hover:bg-black/[0.05]"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#9A5E35]" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">午后书房</div>
                        <div className="text-[10px] text-[#86868B]">日记 · 书架 · 反思手札</div>
                      </div>
                    </a>
                    <div className="flex items-center gap-2.5 rounded-xl bg-[#0071E3]/[0.08] px-2.5 py-2 text-[#0071E3]">
                      <FileText className="h-3.5 w-3.5" />
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold">简历工坊</div>
                        <div className="text-[10px] text-[#0071E3]/80">当前所在空间</div>
                      </div>
                      <Check className="h-3.5 w-3.5 shrink-0" />
                    </div>
                    <a
                      href="../stats/"
                      className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[#1D1D1F] transition-colors hover:bg-black/[0.05]"
                    >
                      <BarChart3 className="h-3.5 w-3.5 text-[#2F6F8F]" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">访客观测台</div>
                        <div className="text-[10px] text-[#86868B]">第一方匿名地理统计</div>
                      </div>
                    </a>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden h-4 w-[1px] bg-black/[0.1] sm:block" />

            {/* Active Version Switcher Pill */}
            <button
              type="button"
              onClick={() => setPopover((p) => (p === 'version' ? null : 'version'))}
              className={cn(
                'flex max-w-[168px] min-w-0 cursor-pointer items-center gap-1.5 rounded-[9px] border px-2.5 py-1.5 text-left whitespace-nowrap transition-all duration-150 sm:max-w-[204px]',
                popover === 'version'
                  ? 'border-[#0071E3]/30 bg-[#0071E3]/[0.08] text-[#0071E3]'
                  : 'border-black/[0.07] bg-black/[0.04] text-[#1D1D1F] hover:bg-black/[0.075]'
              )}
              title="切换或复制投递版本"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                style={{ backgroundColor: themeConfig.primaryColor }}
              />
              <span className="truncate text-xs font-medium text-[#1D1D1F]">
                {activeVersion.title}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#86868B]" strokeWidth={1.85} />
            </button>

            {/* macOS Spotlight Command Palette Trigger (⌘K) */}
            <button
              type="button"
              data-testid="btn-open-spotlight"
              onClick={onOpenCommandPalette}
              className="hidden h-8 cursor-pointer items-center gap-1.5 rounded-[9px] border border-black/[0.07] bg-black/[0.035] px-2 text-[11px] font-medium text-[#6E6E73] transition-all duration-150 hover:bg-black/[0.07] hover:text-[#1D1D1F] sm:inline-flex"
              title="打开 Spotlight 快捷命令面板 (⌘K / Ctrl+K)"
              aria-label="打开快捷命令面板"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.9} />
              <kbd className="font-mono text-[10px] text-[#86868B]">⌘K</kbd>
            </button>
          </div>

          {/* Right: Undo/Redo + Cloud Sync + Backup/Export + Logout */}
          <div className="flex shrink-0 items-center gap-1.5 xl:order-3">
            <div className="hidden items-center rounded-[9px] border border-black/[0.07] bg-black/[0.04] p-0.5 xl:flex">
              <button
                type="button"
                disabled={pastLength === 0}
                onClick={() => {
                  if (undo()) onNotify('已撤销上一步操作');
                }}
                className="cursor-pointer rounded-[7px] p-1 text-[#424245] transition-all hover:bg-white hover:text-[#1D1D1F] hover:shadow-2xs disabled:cursor-not-allowed disabled:opacity-35"
                title={pastLength > 0 ? `撤销（可撤销 ${pastLength} 步 · ⌘Z / Ctrl+Z）` : '暂无可撤销操作'}
                aria-label="撤销"
              >
                <Undo2 className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                disabled={futureLength === 0}
                onClick={() => {
                  if (redo()) onNotify('已重做操作');
                }}
                className="cursor-pointer rounded-[7px] p-1 text-[#424245] transition-all hover:bg-white hover:text-[#1D1D1F] hover:shadow-2xs disabled:cursor-not-allowed disabled:opacity-35"
                title={futureLength > 0 ? `重做（可重做 ${futureLength} 步 · ⇧⌘Z / Ctrl+Shift+Z）` : '暂无可重做操作'}
                aria-label="重做"
              >
                <Redo2 className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
            </div>

            <div
              className={cn(
                'hidden items-center gap-1.5 rounded-full px-2 py-1 text-[11px] transition-colors md:inline-flex',
                cloudSyncStatus === 'error'
                  ? 'bg-[#FF9F0A]/12 text-[#B25000]'
                  : cloudSyncStatus === 'syncing' || savePulse
                    ? 'bg-[#34C759]/12 text-[#1D7A36]'
                    : 'text-[#6E6E73]'
              )}
              title={
                cloudSyncStatus === 'synced'
                  ? `已加密同步至 Cloudflare D1 私有云端库 (${formatClockTime(lastSavedAt)})`
                  : cloudSyncStatus === 'syncing'
                    ? '正在同步至 Cloudflare D1 云端库...'
                    : cloudSyncStatus === 'error'
                      ? '云端同步暂未成功，当前已安全保存在本地浏览器'
                      : `全部修改自动实时保存至本地 (${formatClockTime(lastSavedAt)})`
              }
            >
              {cloudSyncStatus === 'error' ? (
                <CloudOff className="h-3.5 w-3.5 text-[#FF9F0A]" strokeWidth={1.9} />
              ) : cloudSyncStatus === 'synced' || cloudSyncStatus === 'syncing' ? (
                <Cloud
                  className={cn(
                    'h-3.5 w-3.5',
                    cloudSyncStatus === 'syncing'
                      ? 'animate-pulse text-[#0071E3]'
                      : 'text-[#34C759]'
                  )}
                  strokeWidth={1.9}
                />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-[#34C759]" strokeWidth={1.9} />
              )}
              <span className="hidden whitespace-nowrap 2xl:inline">
                {cloudSyncStatus === 'syncing'
                  ? '云端同步中…'
                  : cloudSyncStatus === 'error'
                    ? '本地已存'
                    : cloudSyncStatus === 'synced'
                      ? `已同步 ${formatClockTime(lastSavedAt)}`
                      : savePulse
                        ? '已保存'
                        : `自动保存 ${formatClockTime(lastSavedAt)}`}
              </span>
            </div>

            {/* Workspace & View Preferences Popover Trigger (GUI controls for all modes & shortcuts) */}
            <button
              type="button"
              data-testid="btn-open-workspace-settings"
              onClick={() => setPopover((p) => (p === 'workspace' ? null : 'workspace'))}
              className={cn(
                'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all duration-150',
                popover === 'workspace'
                  ? 'border-[#0071E3]/35 bg-[#0071E3]/[0.1] text-[#0071E3]'
                  : 'border-black/[0.08] bg-black/[0.035] text-[#515154] hover:bg-black/[0.075] hover:text-[#1D1D1F]'
              )}
              title="工作台视图设置（分屏方向、明暗桌面、隐私脱敏、分页线与快捷键）"
              aria-label="工作台视图设置"
            >
              <Settings className="h-3.5 w-3.5" strokeWidth={1.85} />
            </button>

            <ActionButtons
              activeVersion={exportVersion ?? activeVersion}
              privacyMode={privacyMode}
              externalExportTrigger={exportModalTrigger}
              onOpenLibrary={onOpenLibrary}
              onNotify={onNotify}
              compact
            />

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-black/[0.08] bg-black/[0.035] text-[#515154] transition-all duration-150 hover:border-[#FF3B30]/30 hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                title="安全退出私密会话并清除本机缓存"
                aria-label="退出登录"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.8} />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Row 2 (Horizontal Scrollable Pill Ribbon) / Desktop Center Nav */}
        <nav
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-black/[0.06] bg-white/60 px-2.5 py-1.5 xl:order-2 xl:gap-0.5 xl:overflow-visible xl:border-t-0 xl:bg-transparent xl:p-0"
          aria-label="简历排版与管理工具栏"
        >
          {/* 0. 一键排版 (Closed-Loop Smart Layout Optimizer) */}
          <button
            type="button"
            data-testid="btn-open-optimizer"
            onClick={() => toggleStylePopover('optimize')}
            className={cn(
              toolBtnClass(popover === 'optimize'),
              popover !== 'optimize' &&
                'border-[#5E5CE6]/25 bg-[#5E5CE6]/[0.08] text-[#4338CA] hover:bg-[#5E5CE6]/[0.14] xl:border-0 xl:bg-transparent xl:text-[#4338CA] xl:hover:bg-[#5E5CE6]/[0.09]'
            )}
            title="闭环实测 A4 纸面，一键实现主次分明与黄金单页/双页排版"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0 text-[#5E5CE6] xl:h-[15px] xl:w-[15px]" strokeWidth={1.85} />
            <span className="font-semibold">一键排版</span>
          </button>

          {/* 1. 间距设置 */}
          <button
            type="button"
            onClick={() => toggleStylePopover('spacing')}
            className={toolBtnClass(popover === 'spacing')}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
            <span>间距</span>
          </button>

          {/* 2. 字体/语言 */}
          <button
            type="button"
            onClick={() => toggleStylePopover('font')}
            className={toolBtnClass(popover === 'font')}
          >
            <Type className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
            <span>字体</span>
          </button>

          {/* 3. 皮肤设置 */}
          <button
            type="button"
            onClick={() => toggleStylePopover('skin')}
            className={toolBtnClass(popover === 'skin')}
          >
            <Palette className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
            <span>主题色</span>
          </button>

          {/* 4. 标题/自荐信 */}
          <button
            type="button"
            onClick={() => {
              setPopover(null);
              onOpenCoverLetter();
            }}
            className={toolBtnClass(false)}
            title="开启/编辑简历顶部标题条与独立 A4 自荐信页"
          >
            <span className="relative flex items-center">
              <MailOpen className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
              {hasCoverOrTitle && (
                <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-[#34C759] ring-2 ring-white" />
              )}
            </span>
            <span>自荐信</span>
          </button>

          {/* 5. 更换模板 (24 Templates Gallery) */}
          <button
            type="button"
            onClick={() => {
              setPopover(null);
              setTemplateModalOpen(true);
            }}
            className={toolBtnClass(templateModalOpen)}
            title={`当前模板：${getTemplateMeta(themeConfig.templateId).name}（共 ${TEMPLATE_CATALOG.length} 套免费模板）`}
          >
            <span className="relative flex items-center">
              <LayoutTemplate className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
              <span className="hidden rounded-full bg-[#ECEEF2] px-1 text-[9px] leading-[14px] font-semibold text-[#515154] ring-[1.5px] ring-white xl:absolute xl:-top-1.5 xl:-right-4 xl:inline-block">
                {TEMPLATE_CATALOG.length}
              </span>
            </span>
            <span>模板</span>
            <span className="rounded-full bg-black/[0.06] px-1.5 text-[10px] font-semibold text-[#515154] xl:hidden">
              {TEMPLATE_CATALOG.length}
            </span>
          </button>

          <div className="mx-1 hidden h-5 w-[1px] bg-black/[0.09] xl:block" />

          {/* 6. 投递版本 */}
          <button
            type="button"
            onClick={() => {
              setPopover(null);
              onOpenVersions();
            }}
            className={toolBtnClass(false)}
          >
            <span className="relative flex items-center">
              <Layers className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
              <span className="hidden rounded-full bg-[#E5F1FD] px-1 text-[9px] leading-[14px] font-semibold text-[#0071E3] ring-[1.5px] ring-white xl:absolute xl:-top-1.5 xl:-right-3 xl:inline-block">
                {versions.length}
              </span>
            </span>
            <span>版本</span>
            <span className="rounded-full bg-[#0071E3]/12 px-1.5 text-[10px] font-semibold text-[#0071E3] xl:hidden">
              {versions.length}
            </span>
          </button>

          {/* 7. 全局履历池 */}
          <button
            type="button"
            onClick={() => {
              setPopover(null);
              onOpenLibrary();
            }}
            className={toolBtnClass(false)}
          >
            <span className="relative flex items-center">
              <Database className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
              <span className="hidden rounded-full bg-[#ECEEF2] px-1 text-[9px] leading-[14px] font-semibold text-[#515154] ring-[1.5px] ring-white xl:absolute xl:-top-1.5 xl:-right-3.5 xl:inline-block">
                {masterCount}
              </span>
            </span>
            <span>履历池</span>
            <span className="rounded-full bg-black/[0.06] px-1.5 text-[10px] font-semibold text-[#515154] xl:hidden">
              {masterCount}
            </span>
          </button>

          {/* 8. 岗位匹配 */}
          <button
            type="button"
            onClick={() => {
              setPopover(null);
              onOpenJdMatch();
            }}
            className={toolBtnClass(false)}
            title="粘贴目标公司 JD 诊断关键词匹配度、ATS 机筛透视与简历健康度"
          >
            <Target className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
            <span>JD/ATS</span>
          </button>

          {/* 9. 投递看板 (Application Tracker CRM) */}
          {onOpenTracker && (
            <button
              type="button"
              data-testid="btn-open-tracker"
              onClick={() => {
                setPopover(null);
                onOpenTracker();
              }}
              className={toolBtnClass(false)}
              title="打开投递进度追踪看板（记录目标单位、绑定版本与面试复盘）"
            >
              <span className="relative flex items-center">
                <Briefcase className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
                {applicationsCount > 0 && (
                  <span className="hidden rounded-full bg-[#34C759]/18 px-1 text-[9px] leading-[14px] font-semibold text-[#15803D] ring-[1.5px] ring-white xl:absolute xl:-top-1.5 xl:-right-3.5 xl:inline-block">
                    {applicationsCount}
                  </span>
                )}
              </span>
              <span>投递</span>
              {applicationsCount > 0 && (
                <span className="rounded-full bg-[#34C759]/15 px-1.5 text-[10px] font-semibold text-[#15803D] xl:hidden">
                  {applicationsCount}
                </span>
              )}
            </button>
          )}

          {/* 10. AI 面试深挖 */}
          {onOpenAiInterview && (
            <button
              type="button"
              data-testid="btn-open-ai-interview"
              onClick={() => {
                setPopover(null);
                onOpenAiInterview();
              }}
              className={toolBtnClass(false)}
              title="本地简历深挖面试题 + 零成本脱敏 AI 提示词包 + 自带 Key 调用"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#5E5CE6] xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
              <span>AI 面试</span>
            </button>
          )}

          {/* 11. 可控只读分享外链 */}
          {onOpenShareLinks && (
            <button
              type="button"
              data-testid="btn-open-share-links"
              onClick={() => {
                setPopover(null);
                onOpenShareLinks();
              }}
              className={toolBtnClass(false)}
              title="生成可控只读分享外链（支持有效期、口令、脱敏与阅览次数统计）"
            >
              <Share2 className="h-3.5 w-3.5 shrink-0 xl:h-[15px] xl:w-[15px]" strokeWidth={1.75} />
              <span>分享</span>
            </button>
          )}

          {/* Mobile-only Undo / Redo quick pills inside scroll strip */}
          <button
            type="button"
            disabled={pastLength === 0}
            onClick={() => {
              if (undo()) onNotify('已撤销上一步操作');
            }}
            className={cn(toolBtnClass(false), 'disabled:opacity-40 xl:hidden')}
            aria-label="撤销"
          >
            <Undo2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span>撤销</span>
          </button>
          <button
            type="button"
            disabled={futureLength === 0}
            onClick={() => {
              if (redo()) onNotify('已重做操作');
            }}
            className={cn(toolBtnClass(false), 'disabled:opacity-40 xl:hidden')}
            aria-label="重做"
          >
            <Redo2 className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            <span>重做</span>
          </button>
        </nav>

        {/* === Non-Clipped Floating Popovers (rendered directly inside <header> outside overflow-x-auto) === */}

        {/* Version Switcher Popover */}
        {popover === 'version' && (
          <div className="mac-popover animate-mac-pop fixed inset-x-3 top-[54px] z-50 max-h-[70dvh] overflow-hidden rounded-2xl border border-black/[0.08] xl:absolute xl:inset-x-auto xl:top-full xl:left-14 xl:mt-2.5 xl:w-80 xl:rounded-2xl">
            <div className="border-b border-black/[0.06] bg-black/[0.025] px-3.5 py-2.5 text-[11px] font-medium text-[#6E6E73]">
              切换投递版本（共 {versions.length} 个独立版本）
            </div>
            <div className="max-h-64 overflow-y-auto p-1.5">
              {versions.map((ver) => {
                const active = ver.id === activeVersion.id;
                return (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => {
                      setActiveVersion(ver.id);
                      setPopover(null);
                    }}
                    className={cn(
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition-colors',
                      active
                        ? 'bg-[#0071E3]/[0.1] text-[#0071E3]'
                        : 'text-[#1D1D1F] hover:bg-black/[0.04]'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: ver.themeConfig.primaryColor }}
                        />
                        <span className="truncate font-semibold">{ver.title}</span>
                      </div>
                      {(ver.targetCompany || ver.targetRole) && (
                        <p className="mt-0.5 truncate pl-4.5 text-[10px] text-[#6E6E73]">
                          {[ver.targetCompany, ver.targetRole].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" strokeWidth={2.2} />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-1.5 border-t border-black/[0.06] bg-black/[0.02] p-2">
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  const newId = duplicateVersion(activeVersion.id);
                  setPopover(null);
                  if (newId) onNotify(`已深度复制「${activeVersion.title}」为独立新版本`);
                }}
              >
                <Copy className="h-3 w-3" />
                深度复制当前版
              </Button>
              <Button
                variant="outline"
                size="xs"
                onClick={() => {
                  setPopover(null);
                  onOpenVersions();
                }}
              >
                <Layers className="h-3 w-3" />
                管理全部版本
              </Button>
            </div>
          </div>
        )}

        {/* One-Click Layout Optimizer Popover */}
        <LayoutOptimizerPopover
          open={popover === 'optimize'}
          privacyMode={privacyMode}
          onNotify={onNotify}
        />

        {/* Spacing Popover */}
        {popover === 'spacing' && (
          <div className={cn(popoverSheetClass, 'xl:w-80')}>
            <div className="mb-3.5 flex items-center justify-between">
              <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                间距与精细排版
              </span>
              <button
                type="button"
                onClick={() => {
                  resetThemeConfig();
                  onNotify('已恢复推荐排版间距');
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/10"
              >
                <RotateCcw className="h-3 w-3" />
                重置
              </button>
            </div>

            <div className="space-y-3.5">
              <label className="block">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-[#515154]">模块上下间距</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {themeConfig.sectionGap} px
                  </span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={36}
                  step={1}
                  value={themeConfig.sectionGap}
                  onChange={(e) => updateThemeConfig({ sectionGap: Number(e.target.value) })}
                  className="mac-slider w-full cursor-pointer"
                />
              </label>

              <label className="block">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-[#515154]">经历条目间距</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {themeConfig.itemGap ?? 9} px
                  </span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={22}
                  step={1}
                  value={themeConfig.itemGap ?? 9}
                  onChange={(e) => updateThemeConfig({ itemGap: Number(e.target.value) })}
                  className="mac-slider w-full cursor-pointer"
                />
              </label>

              <label className="block">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-[#515154]">正文行间距</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {themeConfig.lineHeight.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={1.16}
                  max={1.9}
                  step={0.02}
                  value={themeConfig.lineHeight}
                  onChange={(e) => updateThemeConfig({ lineHeight: Number(e.target.value) })}
                  className="mac-slider w-full cursor-pointer"
                />
              </label>

              <label className="block">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-[#515154]">文字字间距</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {(themeConfig.letterSpacing ?? 0).toFixed(1)} px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1.5}
                  step={0.1}
                  value={themeConfig.letterSpacing ?? 0}
                  onChange={(e) =>
                    updateThemeConfig({ letterSpacing: Number(e.target.value) })
                  }
                  className="mac-slider w-full cursor-pointer"
                />
              </label>

              <label className="block">
                <div className="mb-1.5 flex items-center justify-between text-[11px]">
                  <span className="text-[#515154]">A4 页面边距</span>
                  <span className="font-mono font-semibold text-[#1D1D1F]">
                    {themeConfig.pagePadding} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={30}
                  step={1}
                  value={themeConfig.pagePadding}
                  onChange={(e) => updateThemeConfig({ pagePadding: Number(e.target.value) })}
                  className="mac-slider w-full cursor-pointer"
                />
              </label>

              <div className="space-y-3 border-t border-black/[0.06] pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#424245]">
                    显示条目关键词标签
                  </span>
                  <Switch
                    checked={themeConfig.showItemTags !== false}
                    onCheckedChange={(checked) => updateThemeConfig({ showItemTags: checked })}
                    ariaLabel="切换是否显示条目关键词标签"
                  />
                </div>

                {THREE_COL_SUPPORTED_TEMPLATES.has(themeConfig.templateId) && (
                  <div>
                    <span className="mb-1.5 block text-[11px] font-medium text-[#424245]">
                      经历行排版风格
                    </span>
                    <div className="grid grid-cols-2 gap-0.5 rounded-[9px] bg-black/[0.055] p-0.5">
                      {(
                        [
                          { value: 'two-col', label: '两栏（时间靠右）' },
                          { value: 'three-col', label: '三栏（英才经典）' },
                        ] as ReadonlyArray<{ value: EntryHeaderLayout; label: string }>
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateThemeConfig({ entryLayout: opt.value })}
                          className={cn(
                            'cursor-pointer rounded-[7px] py-1 text-[10.5px] font-medium transition-all duration-150',
                            (themeConfig.entryLayout ?? 'two-col') === opt.value
                              ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]'
                              : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                          )}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Font & Locale Popover */}
        {popover === 'font' && (
          <div className={cn(popoverSheetClass, 'xl:w-[344px]')}>
            <div className="space-y-4">
              <div>
                <span className="mb-2 block text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  精选双语字体（6 套出版级方案）
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {FONT_PRESET_OPTIONS.map((opt) => {
                    const active = activeFontPreset === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          updateThemeConfig({
                            fontPreset: opt.value,
                            fontFamily: opt.familyFallback,
                          })
                        }
                        className={cn(
                          'cursor-pointer rounded-xl border px-2.5 py-2 text-left text-[11.5px] font-medium transition-all duration-150',
                          opt.className,
                          active
                            ? 'border-[#0071E3] bg-[#0071E3] text-white shadow-[0_2px_8px_-2px_rgba(0,113,227,0.4)]'
                            : 'border-black/[0.08] bg-white/90 text-[#1D1D1F] hover:border-black/[0.16] hover:bg-black/[0.03]'
                        )}
                      >
                        <div className="truncate">{opt.label}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#1D1D1F]">正文字号</span>
                  <span className="font-mono text-[11px] font-semibold text-[#0071E3]">
                    {themeConfig.fontSize} px
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {FONT_SIZE_OPTIONS.map((size) => {
                    const active = Math.abs(themeConfig.fontSize - size) < 0.05;
                    return (
                      <button
                        key={size}
                        type="button"
                        onClick={() => updateThemeConfig({ fontSize: size })}
                        className={cn(
                          'cursor-pointer rounded-lg border py-1 font-mono text-[11px] font-medium transition-all duration-150',
                          active
                            ? 'border-[#0071E3] bg-[#0071E3] text-white shadow-2xs'
                            : 'border-black/[0.08] bg-white text-[#424245] hover:border-black/[0.16] hover:bg-black/[0.03]'
                        )}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-black/[0.06] pt-3">
                <span className="mb-1.5 block text-[12px] font-semibold text-[#1D1D1F]">
                  简历语言（自动适配标点与标签）
                </span>
                <div className="grid grid-cols-2 gap-0.5 rounded-[9px] bg-black/[0.055] p-0.5">
                  {(
                    [
                      { value: 'zh', label: '中文（简体）' },
                      { value: 'en', label: 'English' },
                    ] as ReadonlyArray<{ value: ResumeLocale; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => updateThemeConfig({ locale: opt.value })}
                      className={cn(
                        'cursor-pointer rounded-[7px] py-1.5 text-center text-[11px] font-medium transition-all duration-150',
                        (themeConfig.locale ?? 'zh') === opt.value
                          ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const targetLocale: ResumeLocale =
                      (themeConfig.locale ?? 'zh') === 'en' ? 'en' : 'zh';
                    applyLocaleSectionTitles(targetLocale);
                    onNotify(
                      targetLocale === 'en'
                        ? '已将全部模块标题同步切换为标准英文'
                        : '已将全部模块标题同步切换为标准中文'
                    );
                  }}
                  className="mt-2.5 w-full cursor-pointer rounded-lg border border-black/[0.08] bg-black/[0.03] py-1.5 text-[11px] font-medium text-[#424245] transition-colors hover:border-[#0071E3]/30 hover:bg-[#0071E3]/[0.06] hover:text-[#0071E3]"
                >
                  一键将模块标题同步为
                  {(themeConfig.locale ?? 'zh') === 'en' ? '英文标准名称' : '中文标准名称'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Workspace & View Preferences Popover (Full Mouse Controls + Shortcuts Reference) */}
        {popover === 'workspace' && (
          <div
            data-testid="workspace-settings-popover"
            className="mac-popover animate-mac-pop fixed inset-x-3 top-[54px] z-50 max-h-[78dvh] overflow-y-auto rounded-2xl border border-black/[0.08] p-4 text-xs xl:absolute xl:inset-x-auto xl:top-full xl:right-4 xl:mt-2.5 xl:w-[356px]"
          >
            <div className="mb-3 flex items-center justify-between border-b border-black/[0.06] pb-2.5">
              <div>
                <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  工作台与视图设置
                </h3>
                <p className="mt-0.5 text-[10.5px] text-[#86868B]">
                  全部偏好均支持鼠标一键切换并自动记忆
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPopover(null);
                  onOpenCommandPalette();
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-black/[0.08] bg-black/[0.03] px-2 py-1 text-[10.5px] font-medium text-[#424245] transition-colors hover:bg-[#0071E3]/[0.08] hover:text-[#0071E3]"
              >
                <Search className="h-3 w-3" />
                <span>聚光灯 ⌘K</span>
              </button>
            </div>

            <div className="space-y-3.5">
              {/* 1. Split Layout Mode */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[#424245]">写作分屏布局</span>
                  <kbd className="rounded bg-black/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-[#86868B]">
                    ⌘\
                  </kbd>
                </div>
                <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-black/[0.055] p-0.5">
                  <button
                    type="button"
                    data-testid="pref-layout-bottom"
                    onClick={() => onSetLayoutMode?.('bottom')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[11px] font-medium transition-all duration-150',
                      layoutMode === 'bottom'
                        ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    <PanelBottom className="h-3.5 w-3.5" />
                    <span>上下分屏</span>
                  </button>
                  <button
                    type="button"
                    data-testid="pref-layout-split"
                    onClick={() => onSetLayoutMode?.('split')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[11px] font-medium transition-all duration-150',
                      layoutMode === 'split'
                        ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    <Columns2 className="h-3.5 w-3.5" />
                    <span>左简历 · 右编辑</span>
                  </button>
                </div>
              </div>

              {/* 2. Studio Desk Theme */}
              <div>
                <span className="mb-1.5 block text-[11.5px] font-medium text-[#424245]">
                  画布桌面氛围（不影响导出白纸）
                </span>
                <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-black/[0.055] p-0.5">
                  <button
                    type="button"
                    onClick={() => onSetDeskTheme?.('light')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[11px] font-medium transition-all duration-150',
                      deskTheme === 'light'
                        ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    <Sun className="h-3.5 w-3.5 text-[#F59E0B]" />
                    <span>明亮工作室</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetDeskTheme?.('dark')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-[11px] font-medium transition-all duration-150',
                      deskTheme === 'dark'
                        ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    <Moon className="h-3.5 w-3.5 text-[#5E5CE6]" />
                    <span>深色沉浸</span>
                  </button>
                </div>
              </div>

              {/* 3. Direct Mouse Toggle Switches */}
              <div className="space-y-2.5 rounded-xl border border-black/[0.06] bg-black/[0.02] p-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11.5px] font-medium text-[#1D1D1F]">展开编辑输入面板</div>
                    <div className="text-[10px] text-[#86868B]">关闭后可全屏沉浸审阅 A4 版式 (⌘E)</div>
                  </div>
                  <Switch
                    checked={drawerOpen}
                    onCheckedChange={() => onToggleDrawer?.()}
                    ariaLabel="展开或收起编辑输入面板"
                  />
                </div>

                <div className="h-[1px] bg-black/[0.05]" />

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11.5px] font-medium text-[#1D1D1F]">一键隐私脱敏预览</div>
                    <div className="text-[10px] text-[#86868B]">隐藏姓名/手机/邮箱并模糊证件照，不改原数据</div>
                  </div>
                  <Switch
                    checked={privacyMode}
                    onCheckedChange={() => onTogglePrivacyMode?.()}
                    ariaLabel="开启或关闭隐私脱敏模式"
                  />
                </div>

                <div className="h-[1px] bg-black/[0.05]" />

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11.5px] font-medium text-[#1D1D1F]">6 秒 HR 扫读热区模拟</div>
                    <div className="text-[10px] text-[#86868B]">弱化正文检验标题与加粗成果抓眼度</div>
                  </div>
                  <Switch
                    checked={scanMode}
                    onCheckedChange={() => onToggleScanMode?.()}
                    ariaLabel="开启或关闭 6 秒 HR 扫读热区模拟"
                  />
                </div>

                <div className="h-[1px] bg-black/[0.05]" />

                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11.5px] font-medium text-[#1D1D1F]">显示 A4 分页参考线</div>
                    <div className="text-[10px] text-[#86868B]">实时标注跨页断点，确保打印零截断</div>
                  </div>
                  <Switch
                    checked={showPageGuides}
                    onCheckedChange={() => onTogglePageGuides?.()}
                    ariaLabel="显示或隐藏 A4 分页参考线"
                  />
                </div>
              </div>

              {/* 4. Quick Mouse Utility Buttons */}
              <div className="space-y-1.5">
                {onOpenPublicationImport && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover(null);
                      onOpenPublicationImport();
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-left transition-colors hover:border-[#0071E3]/35 hover:bg-[#0071E3]/[0.04]"
                  >
                    <span className="inline-flex items-center gap-2 font-medium text-[#1D1D1F]">
                      <GraduationCap className="h-3.5 w-3.5 text-[#0071E3]" />
                      <span>导入科研论文 (DOI / BibTeX / ORCID)</span>
                    </span>
                    <span className="text-[10.5px] text-[#0071E3]">前往 →</span>
                  </button>
                )}
                {onOpenAppCopier && (
                  <button
                    type="button"
                    onClick={() => {
                      setPopover(null);
                      onOpenAppCopier();
                    }}
                    className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-left transition-colors hover:border-[#0071E3]/35 hover:bg-[#0071E3]/[0.04]"
                  >
                    <span className="inline-flex items-center gap-2 font-medium text-[#1D1D1F]">
                      <ClipboardList className="h-3.5 w-3.5 text-[#248A3D]" />
                      <span>打开网申极速分块复制中心</span>
                    </span>
                    <span className="text-[10.5px] text-[#0071E3]">前往 →</span>
                  </button>
                )}
              </div>

              {/* 5. Compact Keyboard Shortcut Legend */}
              <div className="border-t border-black/[0.06] pt-2.5">
                <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold text-[#6E6E73]">
                  <Keyboard className="h-3 w-3" />
                  <span>快捷键速查（Mac 用 ⌘ / Win 用 Ctrl）</span>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] text-[#515154]">
                  <div className="flex items-center justify-between">
                    <span>聚光灯命令</span>
                    <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">⌘K</kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>切换分屏</span>
                    <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">⌘\</kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>收展编辑区</span>
                    <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">⌘E</kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>画布适应宽度</span>
                    <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">⌘0</kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>加粗 / 斜体</span>
                    <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">⌘B / I</kbd>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>撤销 / 重做</span>
                    <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">⌘Z / ⇧⌘Z</kbd>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Skin Color Popover */}
        {popover === 'skin' && (
          <div className={cn(popoverSheetClass, 'xl:w-80')}>
            <p className="mb-3 text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
              主题色（18 套经典学术与商务色）
            </p>
            <div className="grid grid-cols-6 gap-2">
              {COLOR_PRESETS.map((preset) => {
                const selected =
                  themeConfig.primaryColor.toUpperCase() === preset.hex.toUpperCase();
                return (
                  <button
                    key={preset.hex}
                    type="button"
                    title={`${preset.name} (${preset.hex})`}
                    onClick={() => updateThemeConfig({ primaryColor: preset.hex })}
                    className={cn(
                      'flex h-7 w-full cursor-pointer items-center justify-center rounded-lg border transition-all duration-150 hover:scale-105',
                      selected
                        ? 'border-[#1D1D1F] ring-2 ring-[#0071E3]/35 ring-offset-1'
                        : 'border-black/10'
                    )}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-white drop-shadow-xs" strokeWidth={2.4} />}
                  </button>
                );
              })}
            </div>

            <div className="mt-3.5 flex items-center gap-2 border-t border-black/[0.06] pt-3">
              <span className="shrink-0 text-[11px] font-medium text-[#6E6E73]">自定义色</span>
              <input
                type="color"
                aria-label="自定义主题色"
                value={normalizeHex(themeConfig.primaryColor)}
                onChange={(e) =>
                  updateThemeConfig({ primaryColor: e.target.value.toUpperCase() })
                }
                className="h-7 w-8 shrink-0 cursor-pointer rounded-lg border border-black/[0.1] bg-white p-0.5"
              />
              <input
                type="text"
                value={hexDraft}
                onChange={(e) => handleHexChange(e.target.value)}
                onBlur={handleHexBlur}
                maxLength={7}
                className="h-7 flex-1 rounded-lg border border-black/[0.08] bg-black/[0.03] px-2.5 font-mono text-xs uppercase text-[#1D1D1F] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
              />
            </div>
          </div>
        )}
      </header>

      {/* 24-Template Visual Gallery Modal with Category Filters & Search */}
      <TemplateGalleryModal
        open={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        activeTemplateId={themeConfig.templateId}
        currentColor={themeConfig.primaryColor}
        onSelectTemplate={(templateId, recommendedColor, autoOptimize) => {
          updateThemeConfig(
            recommendedColor ? { templateId, primaryColor: recommendedColor } : { templateId }
          );
          const meta = getTemplateMeta(templateId);
          if (autoOptimize) {
            onNotify(`已切换为「${meta.name}」，正在自动闭环重排…`);
            window.requestAnimationFrame(() => {
              window.requestAnimationFrame(() => {
                void runLiveLayoutOptimization('smart-auto').then((res) => {
                  if (res) onNotify(`「${meta.name}」${res.summary}`);
                });
              });
            });
          } else {
            onNotify(
              recommendedColor
                ? `已切换为「${meta.name}」并同步推荐配色`
                : `已切换为「${meta.name}」`
            );
          }
        }}
      />
    </>
  );
}
