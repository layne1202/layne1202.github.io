'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Copy,
  Database,
  FileText,
  LayoutTemplate,
  Layers,
  LogOut,
  MailOpen,
  Palette,
  Redo2,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import { ActionButtons } from '@/components/toolbar/ActionButtons';
import { LayoutOptimizerPopover } from '@/components/toolbar/LayoutOptimizerPopover';
import { TemplateGalleryModal } from '@/components/toolbar/TemplateGalleryModal';
import { getTemplateMeta, TEMPLATE_CATALOG } from '@/components/templates/templateCatalog';
import { Button, Switch } from '@/components/ui/primitives';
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

type ActivePopover = 'optimize' | 'spacing' | 'font' | 'skin' | 'version' | null;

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

interface TopStyleBarProps {
  activeVersion: ResumeVersion;
  savePulse: boolean;
  cloudSyncStatus?: CloudSyncStatus;
  onStylePopoverOpen: () => void;
  onOpenVersions: () => void;
  onOpenLibrary: () => void;
  onOpenJdMatch: () => void;
  onOpenCoverLetter: () => void;
  onLogout?: () => void;
  onNotify: (message: string) => void;
}

const FONT_SIZE_OPTIONS: ReadonlyArray<number> = [12, 12.5, 13, 13.5, 14, 15, 16];

export function TopStyleBar({
  activeVersion,
  savePulse,
  cloudSyncStatus = 'offline',
  onStylePopoverOpen,
  onOpenVersions,
  onOpenLibrary,
  onOpenJdMatch,
  onOpenCoverLetter,
  onLogout,
  onNotify,
}: TopStyleBarProps): React.ReactElement {
  const versions = useResumeStore((s) => s.versions);
  const masterCount = useResumeStore((s) => s.masterLibrary.items.length);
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

  const toggleStylePopover = (target: Exclude<ActivePopover, null | 'version'>): void => {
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
      'flex shrink-0 cursor-pointer flex-row items-center justify-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors xl:flex-col xl:gap-0.5 xl:rounded-lg xl:border-0 xl:px-2 xl:py-1.5',
      active
        ? 'border-blue-200 bg-blue-50 text-blue-600'
        : 'border-slate-200/80 bg-white text-slate-700 hover:bg-slate-100/80 hover:text-slate-950 xl:bg-transparent xl:text-slate-600'
    );

  const popoverSheetClass =
    'fixed inset-x-3 top-[92px] z-50 max-h-[72dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 text-xs shadow-2xl xl:absolute xl:inset-x-auto xl:top-full xl:left-1/2 xl:mt-2 xl:max-h-[82vh] xl:-translate-x-1/2 xl:rounded-xl';

  return (
    <>
      <header
        ref={barRef}
        className="relative z-40 flex shrink-0 flex-col border-b border-slate-200 bg-white shadow-2xs xl:h-15 xl:flex-row xl:items-center xl:justify-between xl:gap-2 xl:px-4"
      >
        {/* Mobile Row 1 (Primary Identity + Actions) — Unwraps cleanly on xl desktop */}
        <div className="flex h-12 items-center justify-between gap-2 px-2.5 sm:px-3 xl:contents">
          {/* Left: Brand + Active Version Quick Switcher */}
          <div className="flex min-w-0 items-center gap-2 xl:order-1">
            <a
              href="../"
              className="group flex shrink-0 items-center gap-2 rounded-lg transition-opacity hover:opacity-90"
              title="返回个人主页 (zhenguowang.dpdns.org)"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white shadow-xs transition-transform group-hover:scale-105">
                <FileText className="h-4.5 w-4.5" />
              </div>
              <div className="hidden 2xl:block">
                <h1 className="text-sm leading-none font-bold tracking-tight text-slate-950">
                  Resume Studio
                </h1>
                <p className="mt-0.5 text-[10px] text-slate-400">← 返回个人主页</p>
              </div>
            </a>

            <div className="hidden h-5 w-[1px] bg-slate-200 sm:block" />

            {/* Active Version Switcher Pill */}
            <button
              type="button"
              onClick={() => setPopover((p) => (p === 'version' ? null : 'version'))}
              className="flex max-w-[168px] min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left whitespace-nowrap transition-colors hover:border-slate-300 hover:bg-slate-100 sm:max-w-[200px]"
              title="切换或复制投递版本"
            >
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                style={{ backgroundColor: themeConfig.primaryColor }}
              />
              <span className="truncate text-xs font-semibold text-slate-800">
                {activeVersion.title}
              </span>
              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </button>
          </div>

          {/* Right: Undo/Redo + Cloud Sync + Backup/Export + Logout */}
          <div className="flex shrink-0 items-center gap-1.5 xl:order-3">
            <div className="hidden items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 xl:flex">
              <button
                type="button"
                disabled={pastLength === 0}
                onClick={() => {
                  if (undo()) onNotify('已撤销上一步操作');
                }}
                className="cursor-pointer rounded-md p-1 text-slate-600 transition-colors hover:bg-white hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-35"
                title={pastLength > 0 ? `撤销（可撤销 ${pastLength} 步 · Ctrl+Z）` : '暂无可撤销操作'}
                aria-label="撤销"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={futureLength === 0}
                onClick={() => {
                  if (redo()) onNotify('已重做操作');
                }}
                className="cursor-pointer rounded-md p-1 text-slate-600 transition-colors hover:bg-white hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-35"
                title={futureLength > 0 ? `重做（可重做 ${futureLength} 步 · Ctrl+Shift+Z）` : '暂无可重做操作'}
                aria-label="重做"
              >
                <Redo2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <div
              className={cn(
                'hidden items-center gap-1 rounded-full px-2 py-1 text-[11px] transition-colors 2xl:inline-flex',
                cloudSyncStatus === 'error'
                  ? 'bg-amber-50 text-amber-700'
                  : cloudSyncStatus === 'syncing' || savePulse
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'text-slate-400'
              )}
              title={
                cloudSyncStatus === 'synced'
                  ? '已加密同步至 Cloudflare D1 私有云端库'
                  : cloudSyncStatus === 'syncing'
                    ? '正在同步至 Cloudflare D1 云端库...'
                    : cloudSyncStatus === 'error'
                      ? '云端同步暂未成功，当前已安全保存在本地浏览器'
                      : '全部修改自动实时保存至本地 LocalStorage'
              }
            >
              {cloudSyncStatus === 'error' ? (
                <CloudOff className="h-3.5 w-3.5 text-amber-500" />
              ) : cloudSyncStatus === 'synced' || cloudSyncStatus === 'syncing' ? (
                <Cloud className="h-3.5 w-3.5 text-emerald-500" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              )}
              <span className="whitespace-nowrap">
                {cloudSyncStatus === 'syncing'
                  ? '云端同步中…'
                  : cloudSyncStatus === 'error'
                    ? '本地已存'
                    : cloudSyncStatus === 'synced'
                      ? `云端已同步 ${formatClockTime(lastSavedAt)}`
                      : savePulse
                        ? '已保存'
                        : `已自动保存 ${formatClockTime(lastSavedAt)}`}
              </span>
            </div>

            <ActionButtons
              activeVersion={activeVersion}
              onOpenLibrary={onOpenLibrary}
              onNotify={onNotify}
              compact
            />

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                title="安全退出私密会话并清除本机缓存"
                aria-label="退出登录"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Row 2 (Horizontal Scrollable Pill Ribbon) / Desktop Center Nav */}
        <nav
          className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 bg-slate-50/85 px-2.5 py-1.5 xl:order-2 xl:gap-0.5 xl:overflow-visible xl:border-t-0 xl:bg-transparent xl:p-0"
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
                'border-indigo-200/80 bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100/70 xl:border-0 xl:bg-transparent xl:hover:bg-indigo-50/80'
            )}
            title="闭环实测 A4 纸面，一键实现主次分明与黄金单页/双页排版"
          >
            <Wand2 className="h-3.5 w-3.5 shrink-0 text-indigo-600 xl:h-4 xl:w-4" />
            <span className="font-semibold">一键排版</span>
          </button>

          {/* 1. 间距设置 */}
          <button
            type="button"
            onClick={() => toggleStylePopover('spacing')}
            className={toolBtnClass(popover === 'spacing')}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-blue-600 xl:h-4 xl:w-4" />
            <span>间距设置</span>
          </button>

          {/* 2. 字体/语言 */}
          <button
            type="button"
            onClick={() => toggleStylePopover('font')}
            className={toolBtnClass(popover === 'font')}
          >
            <Type className="h-3.5 w-3.5 shrink-0 text-blue-600 xl:h-4 xl:w-4" />
            <span>字体/语言</span>
          </button>

          {/* 3. 皮肤设置 */}
          <button
            type="button"
            onClick={() => toggleStylePopover('skin')}
            className={toolBtnClass(popover === 'skin')}
          >
            <Palette className="h-3.5 w-3.5 shrink-0 text-blue-600 xl:h-4 xl:w-4" />
            <span>皮肤设置</span>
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
              <MailOpen className="h-3.5 w-3.5 shrink-0 text-blue-600 xl:h-4 xl:w-4" />
              {hasCoverOrTitle && (
                <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-emerald-500 ring-2 ring-white" />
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
              <LayoutTemplate className="h-3.5 w-3.5 shrink-0 text-blue-600 xl:h-4 xl:w-4" />
              <span className="hidden rounded-full bg-indigo-100 px-1 text-[9px] font-bold text-indigo-700 xl:absolute xl:-top-1.5 xl:-right-3 xl:inline-block">
                {TEMPLATE_CATALOG.length}
              </span>
            </span>
            <span>更换模板</span>
            <span className="rounded-full bg-indigo-100 px-1.5 text-[10px] font-bold text-indigo-700 xl:hidden">
              {TEMPLATE_CATALOG.length}
            </span>
          </button>

          <div className="mx-0.5 hidden h-6 w-[1px] bg-slate-200 xl:block" />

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
              <Layers className="h-3.5 w-3.5 shrink-0 text-slate-700 xl:h-4 xl:w-4" />
              <span className="hidden rounded-full bg-blue-100 px-1 text-[9px] font-bold text-blue-700 xl:absolute xl:-top-1.5 xl:-right-2.5 xl:inline-block">
                {versions.length}
              </span>
            </span>
            <span>投递版本</span>
            <span className="rounded-full bg-blue-100 px-1.5 text-[10px] font-bold text-blue-700 xl:hidden">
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
              <Database className="h-3.5 w-3.5 shrink-0 text-slate-700 xl:h-4 xl:w-4" />
              <span className="hidden rounded-full bg-emerald-100 px-1 text-[9px] font-bold text-emerald-700 xl:absolute xl:-top-1.5 xl:-right-3 xl:inline-block">
                {masterCount}
              </span>
            </span>
            <span>履历池</span>
            <span className="rounded-full bg-emerald-100 px-1.5 text-[10px] font-bold text-emerald-700 xl:hidden">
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
            title="粘贴目标公司 JD 诊断关键词匹配度与简历健康度"
          >
            <Target className="h-3.5 w-3.5 shrink-0 text-emerald-600 xl:h-4 xl:w-4" />
            <span>岗位匹配</span>
          </button>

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
            <Undo2 className="h-3.5 w-3.5 shrink-0 text-slate-600" />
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
            <Redo2 className="h-3.5 w-3.5 shrink-0 text-slate-600" />
            <span>重做</span>
          </button>
        </nav>

        {/* === Non-Clipped Floating Popovers (rendered directly inside <header> outside overflow-x-auto) === */}

        {/* Version Switcher Popover */}
        {popover === 'version' && (
          <div className="fixed inset-x-3 top-[54px] z-50 max-h-[70dvh] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl xl:absolute xl:inset-x-auto xl:top-full xl:left-14 xl:mt-2 xl:w-76 xl:rounded-xl">
            <div className="border-b border-slate-100 bg-slate-50/80 px-3 py-2 text-[11px] font-medium text-slate-500">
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
                      'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors',
                      active
                        ? 'bg-blue-50 text-blue-900'
                        : 'text-slate-700 hover:bg-slate-50'
                    )}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: ver.themeConfig.primaryColor }}
                        />
                        <span className="truncate font-semibold">{ver.title}</span>
                      </div>
                      {(ver.targetCompany || ver.targetRole) && (
                        <p className="mt-0.5 truncate pl-3.5 text-[10px] text-slate-500">
                          {[ver.targetCompany, ver.targetRole].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    {active && <Check className="h-3.5 w-3.5 shrink-0 text-blue-600" />}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-1 border-t border-slate-100 bg-slate-50/70 p-2">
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
        <LayoutOptimizerPopover open={popover === 'optimize'} onNotify={onNotify} />

        {/* Spacing Popover */}
        {popover === 'spacing' && (
          <div className={cn(popoverSheetClass, 'xl:w-76')}>
            <div className="mb-3 flex items-center justify-between">
              <span className="font-semibold text-slate-900">间距与精细排版</span>
              <button
                type="button"
                onClick={() => {
                  resetThemeConfig();
                  onNotify('已恢复推荐排版间距');
                }}
                className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-blue-600 hover:bg-blue-50"
              >
                <RotateCcw className="h-3 w-3" />
                重置
              </button>
            </div>

            <div className="space-y-3">
              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">模块上下间距</span>
                  <span className="font-mono font-semibold text-slate-900">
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
                  className="w-full cursor-pointer accent-blue-600"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">经历条目间距</span>
                  <span className="font-mono font-semibold text-slate-900">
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
                  className="w-full cursor-pointer accent-blue-600"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">正文行间距</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {themeConfig.lineHeight.toFixed(2)}
                  </span>
                </div>
                <input
                  type="range"
                  min={1.2}
                  max={1.9}
                  step={0.04}
                  value={themeConfig.lineHeight}
                  onChange={(e) => updateThemeConfig({ lineHeight: Number(e.target.value) })}
                  className="w-full cursor-pointer accent-blue-600"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">文字字间距</span>
                  <span className="font-mono font-semibold text-slate-900">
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
                  className="w-full cursor-pointer accent-blue-600"
                />
              </label>

              <label className="block">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">A4 页面边距</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {themeConfig.pagePadding} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={30}
                  step={1}
                  value={themeConfig.pagePadding}
                  onChange={(e) => updateThemeConfig({ pagePadding: Number(e.target.value) })}
                  className="w-full cursor-pointer accent-blue-600"
                />
              </label>

              <div className="space-y-2.5 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-slate-600">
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
                    <span className="mb-1 block text-[11px] font-medium text-slate-600">
                      经历行排版风格
                    </span>
                    <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-0.5">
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
                            'cursor-pointer rounded-md py-1 text-[10px] font-medium transition-colors',
                            (themeConfig.entryLayout ?? 'two-col') === opt.value
                              ? 'bg-white text-blue-700 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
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
          <div className={cn(popoverSheetClass, 'xl:w-80')}>
            <div className="space-y-3.5">
              <div>
                <span className="mb-1.5 block font-semibold text-slate-900">
                  字体选择（6 套精选字体）
                </span>
                <div className="grid grid-cols-3 gap-1.5">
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
                          'cursor-pointer rounded-md border py-1.5 text-center text-[11px] font-medium transition-all',
                          opt.className,
                          active
                            ? 'border-blue-600 bg-blue-600 text-white shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-semibold text-slate-900">文字大小</span>
                  <span className="font-mono text-[11px] text-blue-600">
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
                          'cursor-pointer rounded-md border py-1 font-mono text-[11px] font-medium transition-colors',
                          active
                            ? 'border-blue-600 bg-blue-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300 hover:bg-blue-50/40'
                        )}
                      >
                        {size}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <span className="mb-1.5 block font-semibold text-slate-900">
                  简历语言（自动适配标点与标签）
                </span>
                <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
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
                        'cursor-pointer rounded-md py-1.5 text-center text-[11px] font-medium transition-all',
                        (themeConfig.locale ?? 'zh') === opt.value
                          ? 'bg-white text-blue-700 shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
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
                  className="mt-2 w-full cursor-pointer rounded-md border border-slate-200 bg-slate-50 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:border-blue-300 hover:bg-blue-50/50 hover:text-blue-700"
                >
                  一键将模块标题同步为
                  {(themeConfig.locale ?? 'zh') === 'en' ? '英文标准名称' : '中文标准名称'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Skin Color Popover */}
        {popover === 'skin' && (
          <div className={cn(popoverSheetClass, 'xl:w-76')}>
            <p className="mb-2.5 font-semibold text-slate-900">推荐皮肤（18 套官方商务/学术色）</p>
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
                      'flex h-7 w-full cursor-pointer items-center justify-center rounded-md border transition-transform hover:scale-105',
                      selected
                        ? 'border-slate-900 ring-2 ring-slate-900/20'
                        : 'border-black/10'
                    )}
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check className="h-3.5 w-3.5 text-white" />}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3">
              <span className="shrink-0 text-[11px] text-slate-500">自定义色</span>
              <input
                type="color"
                aria-label="自定义主题色"
                value={normalizeHex(themeConfig.primaryColor)}
                onChange={(e) =>
                  updateThemeConfig({ primaryColor: e.target.value.toUpperCase() })
                }
                className="h-7 w-8 shrink-0 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
              />
              <input
                type="text"
                value={hexDraft}
                onChange={(e) => handleHexChange(e.target.value)}
                onBlur={handleHexBlur}
                maxLength={7}
                className="h-7 flex-1 rounded-md border border-slate-200 px-2 font-mono text-xs uppercase text-slate-800 focus:border-blue-500 focus:outline-none"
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
        onSelectTemplate={(templateId, recommendedColor) => {
          updateThemeConfig(
            recommendedColor ? { templateId, primaryColor: recommendedColor } : { templateId }
          );
          const meta = getTemplateMeta(templateId);
          onNotify(
            recommendedColor
              ? `已切换为「${meta.name}」并同步推荐配色`
              : `已切换为「${meta.name}」`
          );
        }}
      />
    </>
  );
}
