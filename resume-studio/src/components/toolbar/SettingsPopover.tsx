'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Columns2,
  FileJson,
  FileText,
  HardDrive,
  KeyRound,
  Keyboard,
  Loader2,
  Moon,
  PanelBottom,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Trash2,
} from 'lucide-react';
import type { DeskTheme, WorkspaceLayoutMode } from '@/components/preview/Canvas';
import type { CloudSyncStatus } from '@/components/toolbar/TopStyleBar';
import { Switch } from '@/components/ui/primitives';
import { clearByokConfig, loadByokConfig } from '@/lib/aiCopilot';
import { buildExportFilenameBase } from '@/lib/exportUtils';
import { cn, formatClockTime } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type {
  EntryHeaderLayout,
  ExportFilenamePattern,
  PaperSize,
  RedactOptions,
  ResumeVersion,
  TemplateId,
} from '@/types/resume';

type SettingsTab = 'document' | 'workspace' | 'data';

const D1_MAX_BYTES = 2 * 1024 * 1024; // 2.0 MB Cloudflare D1 workspace limit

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

interface SettingsPopoverProps {
  activeVersion: ResumeVersion;
  layoutMode: WorkspaceLayoutMode;
  deskTheme: DeskTheme;
  privacyMode: boolean;
  redactOptions: RedactOptions;
  scanMode: boolean;
  showPageGuides: boolean;
  autoScrollToSection: boolean;
  filenamePattern: ExportFilenamePattern;
  cloudSyncStatus: CloudSyncStatus;
  cloudConnected: boolean;
  manualSyncing: boolean;
  onClose: () => void;
  onSetLayoutMode?: (mode: WorkspaceLayoutMode) => void;
  onSetDeskTheme?: (theme: DeskTheme) => void;
  onTogglePrivacyMode?: () => void;
  onUpdateRedactOptions?: (patch: Partial<RedactOptions>) => void;
  onToggleScanMode?: () => void;
  onTogglePageGuides?: () => void;
  onToggleAutoScroll?: () => void;
  onSetFilenamePattern?: (pattern: ExportFilenamePattern) => void;
  onManualCloudSync?: () => void;
  onOpenIoModal?: () => void;
  onNotify: (message: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export function SettingsPopover({
  activeVersion,
  layoutMode,
  deskTheme,
  privacyMode,
  redactOptions,
  scanMode,
  showPageGuides,
  autoScrollToSection,
  filenamePattern,
  cloudSyncStatus,
  cloudConnected,
  manualSyncing,
  onClose,
  onSetLayoutMode,
  onSetDeskTheme,
  onTogglePrivacyMode,
  onUpdateRedactOptions,
  onToggleScanMode,
  onTogglePageGuides,
  onToggleAutoScroll,
  onSetFilenamePattern,
  onManualCloudSync,
  onOpenIoModal,
  onNotify,
}: SettingsPopoverProps): React.ReactElement {
  const masterLibrary = useResumeStore((s) => s.masterLibrary);
  const versions = useResumeStore((s) => s.versions);
  const activeVersionId = useResumeStore((s) => s.activeVersionId);
  const snapshots = useResumeStore((s) => s.snapshots);
  const applications = useResumeStore((s) => s.applications);
  const lastSavedAt = useResumeStore((s) => s.lastSavedAt);
  const updateThemeConfig = useResumeStore((s) => s.updateThemeConfig);
  const resetThemeConfig = useResumeStore((s) => s.resetThemeConfig);

  const [activeTab, setActiveTab] = useState<SettingsTab>('document');
  const [byokTick, setByokTick] = useState<number>(0);

  const { themeConfig } = activeVersion;
  const paperSize: PaperSize = themeConfig.paperSize ?? 'a4';
  const paperLabel = paperSize === 'letter' ? 'US Letter' : 'A4';

  const filenamePreview = useMemo(
    () => `${buildExportFilenameBase(activeVersion, filenamePattern)}.pdf`,
    [activeVersion, filenamePattern]
  );

  // Measure live D1 workspace payload bytes only when the Data tab is active
  const payloadBytes = useMemo(() => {
    if (activeTab !== 'data') return 0;
    try {
      const json = JSON.stringify({
        schemaVersion: 1,
        masterLibrary,
        versions,
        activeVersionId,
        snapshots,
        applications,
        updatedAt: lastSavedAt,
      });
      return new TextEncoder().encode(json).length;
    } catch {
      return 0;
    }
  }, [activeTab, masterLibrary, versions, activeVersionId, snapshots, applications, lastSavedAt]);

  const byokInfo = useMemo(() => {
    if (activeTab !== 'data') return { hasKey: false, modelLabel: '' };
    const cfg = loadByokConfig();
    return {
      hasKey: Boolean(cfg.apiKey.trim()),
      modelLabel: cfg.model.trim() || cfg.provider,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, byokTick]);

  const quotaPct = Math.min(100, (payloadBytes / D1_MAX_BYTES) * 100);
  const quotaBarColor =
    quotaPct >= 85 ? 'bg-[#FF3B30]' : quotaPct >= 65 ? 'bg-[#FF9F0A]' : 'bg-[#34C759]';

  const handleClearByok = (): void => {
    clearByokConfig();
    setByokTick((n) => n + 1);
    onNotify('已清除本机保存的 AI API Key');
  };

  return (
    <div
      data-testid="workspace-settings-popover"
      className="mac-popover animate-mac-pop fixed inset-x-3 top-[54px] z-50 max-h-[82dvh] overflow-y-auto rounded-2xl border border-black/[0.08] p-4 text-xs xl:absolute xl:inset-x-auto xl:top-full xl:right-4 xl:mt-2.5 xl:w-[392px]"
    >
      {/* Header */}
      <div className="mb-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
            设置中心
          </h3>
          <span className="max-w-[210px] truncate rounded-full bg-black/[0.045] px-2 py-0.5 text-[10px] font-medium text-[#6E6E73]">
            {activeTab === 'document'
              ? `文档：${activeVersion.title}`
              : activeTab === 'workspace'
                ? '工作台偏好 · 自动记忆'
                : '同步与本机数据'}
          </span>
        </div>

        {/* 3-Tab macOS Sequoia Segmented Control */}
        <div
          role="tablist"
          aria-label="设置分组"
          className="mt-2.5 grid grid-cols-3 gap-0.5 rounded-[10px] bg-black/[0.055] p-0.5"
        >
          {(
            [
              { id: 'document', label: '文档设置', icon: FileText },
              { id: 'workspace', label: '工作台', icon: SlidersHorizontal },
              { id: 'data', label: '数据与快捷键', icon: HardDrive },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`settings-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'flex cursor-pointer items-center justify-center gap-1 rounded-[8px] px-1.5 py-1.5 text-[11px] font-medium transition-all duration-150',
                  active
                    ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0_0_0.5px_rgba(0,0,0,0.04)]'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                )}
              >
                <Icon className="h-3 w-3 shrink-0" strokeWidth={1.9} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================
          TAB 1: DOCUMENT & EXPORT SETTINGS (Per-Version + File Naming)
         ================================================================ */}
      {activeTab === 'document' && (
        <div data-testid="settings-panel-document" className="space-y-3.5">
          {/* 1. Paper Size (A4 vs US Letter) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11.5px] font-medium text-[#424245]">纸张规格</span>
              <span className="font-mono text-[10px] text-[#86868B]">
                {paperSize === 'letter' ? '215.9 × 279.4 mm (8.5×11")' : '210 × 297 mm'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-black/[0.055] p-0.5">
              {(
                [
                  { value: 'a4', label: 'A4 国际标准' },
                  { value: 'letter', label: 'US Letter 美标' },
                ] as ReadonlyArray<{ value: PaperSize; label: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`pref-paper-${opt.value}`}
                  onClick={() => {
                    updateThemeConfig({ paperSize: opt.value });
                    onNotify(
                      opt.value === 'letter'
                        ? '已切换为 US Letter 美标纸张（北美科研/外企投递推荐）'
                        : '已切换为 A4 国际标准纸张'
                    );
                  }}
                  className={cn(
                    'cursor-pointer rounded-[8px] py-1.5 text-center text-[11px] font-medium transition-all duration-150',
                    paperSize === opt.value
                      ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* 2. Export Filename Pattern + Live Preview */}
          <div>
            <span className="mb-1.5 block text-[11.5px] font-medium text-[#424245]">
              导出文件命名规则（PDF / Word / PNG / LaTeX）
            </span>
            <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-black/[0.055] p-0.5">
              {(
                [
                  { value: 'name-role', label: '姓名-岗位' },
                  { value: 'name-title-date', label: '姓名-版本-日期' },
                  { value: 'title-only', label: '仅版本名' },
                ] as ReadonlyArray<{ value: ExportFilenamePattern; label: string }>
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`pref-filename-${opt.value}`}
                  onClick={() => onSetFilenamePattern?.(opt.value)}
                  className={cn(
                    'cursor-pointer rounded-[8px] px-1 py-1.5 text-center text-[10.5px] font-medium transition-all duration-150',
                    filenamePattern === opt.value
                      ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div
              data-testid="pref-filename-preview"
              className="mt-1.5 flex items-center gap-1.5 rounded-lg bg-black/[0.03] px-2.5 py-1 text-[10.5px] text-[#6E6E73]"
            >
              <span className="shrink-0 text-[#86868B]">预览：</span>
              <span className="truncate font-mono text-[#1D1D1F]">{filenamePreview}</span>
            </div>
          </div>

          {/* 3. Document Layout Detail Switches */}
          <div className="space-y-2.5 rounded-xl border border-black/[0.06] bg-black/[0.02] p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-medium text-[#1D1D1F]">多页简历自动页码</div>
                <div className="text-[10px] text-[#86868B]">
                  仅 ≥ 2 页时在页底显示 1 / 2，单页自动隐藏不占位
                </div>
              </div>
              <Switch
                checked={Boolean(themeConfig.showPageNumbers)}
                onCheckedChange={(checked) => updateThemeConfig({ showPageNumbers: checked })}
                ariaLabel="切换多页简历自动页码"
              />
            </div>

            <div className="h-[1px] bg-black/[0.05]" />

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-medium text-[#1D1D1F]">显示经历标签胶囊</div>
                <div className="text-[10px] text-[#86868B]">
                  展示或隐藏经历底部的技术栈与核心关键词
                </div>
              </div>
              <Switch
                checked={themeConfig.showItemTags !== false}
                onCheckedChange={(checked) => updateThemeConfig({ showItemTags: checked })}
                ariaLabel="切换是否显示经历标签胶囊"
              />
            </div>

            <div className="h-[1px] bg-black/[0.05]" />

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-medium text-[#1D1D1F]">显示联系方式小图标</div>
                <div className="text-[10px] text-[#86868B]">
                  关闭后隐藏电话/邮箱/主页装饰图标，呈纯文本学术风
                </div>
              </div>
              <Switch
                checked={themeConfig.showContactIcons !== false}
                onCheckedChange={(checked) => updateThemeConfig({ showContactIcons: checked })}
                ariaLabel="切换是否显示联系方式小图标"
              />
            </div>

            {THREE_COL_SUPPORTED_TEMPLATES.has(themeConfig.templateId) && (
              <>
                <div className="h-[1px] bg-black/[0.05]" />
                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-[#424245]">
                    单条经历头部布局
                  </span>
                  <div className="grid grid-cols-2 gap-0.5 rounded-[9px] bg-black/[0.055] p-0.5">
                    {(
                      [
                        { value: 'two-col', label: '常规两栏（时间靠右）' },
                        { value: 'three-col', label: '学术三栏（英才经典）' },
                      ] as ReadonlyArray<{ value: EntryHeaderLayout; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        data-testid={`pref-entry-${opt.value}`}
                        onClick={() => updateThemeConfig({ entryLayout: opt.value })}
                        className={cn(
                          'cursor-pointer rounded-[7px] py-1 text-[10.5px] font-medium transition-all duration-150',
                          (themeConfig.entryLayout ?? 'two-col') === opt.value
                            ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 4. Reset Current Document Formatting */}
          <button
            type="button"
            data-testid="btn-reset-doc-theme"
            onClick={() => {
              resetThemeConfig();
              onNotify('已恢复当前版本的默认排版参数');
            }}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-black/[0.08] bg-white py-2 text-[11px] font-medium text-[#515154] transition-colors hover:border-[#0071E3]/35 hover:bg-[#0071E3]/[0.04] hover:text-[#0071E3]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>恢复当前版本默认排版参数</span>
          </button>
        </div>
      )}

      {/* ================================================================
          TAB 2: WORKSPACE & VIEW PREFERENCES (Editor UI Only)
         ================================================================ */}
      {activeTab === 'workspace' && (
        <div data-testid="settings-panel-workspace" className="space-y-3.5">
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
                data-testid="pref-desk-light"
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
                data-testid="pref-desk-dark"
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

          {/* 3. Canvas Review & Editor Behavior Switches */}
          <div className="space-y-2.5 rounded-xl border border-black/[0.06] bg-black/[0.02] p-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-medium text-[#1D1D1F]">
                  显示 {paperLabel} 分页参考线
                </div>
                <div className="text-[10px] text-[#86868B]">
                  实时标注跨页断点，确保打印零截断
                </div>
              </div>
              <Switch
                checked={showPageGuides}
                onCheckedChange={() => onTogglePageGuides?.()}
                ariaLabel="显示或隐藏分页参考线"
              />
            </div>

            <div className="h-[1px] bg-black/[0.05]" />

            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11.5px] font-medium text-[#1D1D1F]">一键隐私脱敏预览</div>
                  <div className="text-[10px] text-[#86868B]">
                    仅预览与导出时掩码，绝不改动原数据
                  </div>
                </div>
                <Switch
                  checked={privacyMode}
                  onCheckedChange={() => onTogglePrivacyMode?.()}
                  ariaLabel="开启或关闭隐私脱敏模式"
                />
              </div>

              {/* Fine-Grained Redaction Scope Chips */}
              <div
                data-testid="redact-scope-controls"
                className={cn(
                  'mt-2 flex flex-wrap items-center gap-1.5 transition-opacity',
                  !privacyMode && 'opacity-65'
                )}
              >
                {(
                  [
                    { key: 'maskName', label: '隐藏姓名', testId: 'redact-scope-name' },
                    { key: 'maskContact', label: '隐藏手机/邮箱', testId: 'redact-scope-contact' },
                    { key: 'blurMedia', label: '模糊照片/二维码', testId: 'redact-scope-media' },
                  ] as const
                ).map((item) => {
                  const active = redactOptions[item.key];
                  return (
                    <button
                      key={item.key}
                      type="button"
                      data-testid={item.testId}
                      aria-pressed={active}
                      onClick={() => onUpdateRedactOptions?.({ [item.key]: !active })}
                      className={cn(
                        'cursor-pointer rounded-full border px-2 py-0.5 text-[10px] font-medium transition-all',
                        active
                          ? 'border-[#5E5CE6]/35 bg-[#5E5CE6]/12 text-[#4338CA]'
                          : 'border-black/[0.08] bg-white text-[#86868B] hover:text-[#424245]'
                      )}
                    >
                      {active ? '✓ ' : ''}
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="h-[1px] bg-black/[0.05]" />

            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-[11.5px] font-medium text-[#1D1D1F]">
                  6 秒 HR 扫读热区模拟
                </div>
                <div className="text-[10px] text-[#86868B]">
                  弱化普通正文，检验标题与加粗成果抓眼度
                </div>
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
                <div className="text-[11.5px] font-medium text-[#1D1D1F]">
                  点击模块自动滚动画布
                </div>
                <div className="text-[10px] text-[#86868B]">
                  切换编辑标签时自动平滑滚动并高亮对应区域
                </div>
              </div>
              <Switch
                checked={autoScrollToSection}
                onCheckedChange={() => onToggleAutoScroll?.()}
                ariaLabel="切换点击模块自动滚动画布"
              />
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 3: CLOUD SYNC, D1 QUOTA, BACKUP & SHORTCUTS
         ================================================================ */}
      {activeTab === 'data' && (
        <div data-testid="settings-panel-data" className="space-y-3.5">
          {/* 1. Cloud Sync Status + D1 Payload Quota Bar */}
          <div className="space-y-2.5 rounded-xl border border-black/[0.06] bg-black/[0.02] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {cloudSyncStatus === 'error' ? (
                  <CloudOff className="h-4 w-4 text-[#FF9F0A]" />
                ) : cloudConnected ? (
                  <Cloud
                    className={cn(
                      'h-4 w-4',
                      cloudSyncStatus === 'syncing' || manualSyncing
                        ? 'animate-pulse text-[#0071E3]'
                        : 'text-[#34C759]'
                    )}
                  />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-[#34C759]" />
                )}
                <div>
                  <div className="text-[11.5px] font-semibold text-[#1D1D1F]">
                    {cloudSyncStatus === 'syncing' || manualSyncing
                      ? '正在同步至 Cloudflare D1…'
                      : cloudSyncStatus === 'error'
                        ? '云端同步异常（本地已保存）'
                        : cloudConnected
                          ? 'Cloudflare D1 云端已同步'
                          : '本地离线存储模式'}
                  </div>
                  <div className="text-[10px] text-[#86868B]">
                    最近保存：{formatClockTime(lastSavedAt)} · {versions.length} 版本 ·{' '}
                    {masterLibrary.items.length} 履历 · {snapshots.length} 快照 ·{' '}
                    {applications.length} 投递
                  </div>
                </div>
              </div>
            </div>

            {/* Storage Quota Bar */}
            <div data-testid="settings-d1-quota" className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-[#6E6E73]">工作区数据体积</span>
                <span className="font-mono font-medium text-[#1D1D1F]">
                  {formatBytes(payloadBytes)} / 2.0 MB ({quotaPct.toFixed(1)}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/[0.07]">
                <div
                  className={cn('h-full rounded-full transition-all duration-300', quotaBarColor)}
                  style={{ width: `${Math.max(2, quotaPct)}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              data-testid="btn-manual-cloud-sync"
              disabled={!cloudConnected || manualSyncing}
              onClick={() => onManualCloudSync?.()}
              className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-black/[0.08] bg-white py-1.5 text-[11px] font-medium text-[#1D1D1F] transition-colors hover:border-[#0071E3]/35 hover:bg-[#0071E3]/[0.05] hover:text-[#0071E3] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {manualSyncing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071E3]" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>
                {!cloudConnected
                  ? '离线模式（登录后支持云端同步）'
                  : manualSyncing
                    ? '正在推送至云端…'
                    : '立即同步到云端'}
              </span>
            </button>
          </div>

          {/* 2. JSON Backup/Restore + Local BYOK Key Management */}
          <div className="space-y-2">
            {onOpenIoModal && (
              <button
                type="button"
                data-testid="btn-open-io-from-settings"
                onClick={() => {
                  onClose();
                  onOpenIoModal();
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-black/[0.08] bg-white px-3 py-2.5 text-left transition-colors hover:border-[#0071E3]/35 hover:bg-[#0071E3]/[0.04]"
              >
                <span className="inline-flex items-center gap-2 font-medium text-[#1D1D1F]">
                  <FileJson className="h-3.5 w-3.5 text-[#0071E3]" />
                  <span>JSON 数据备份 / 导入恢复中心</span>
                </span>
                <span className="text-[10.5px] text-[#0071E3]">打开 →</span>
              </button>
            )}

            <div
              data-testid="settings-byok-row"
              className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-black/[0.02] px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <KeyRound
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    byokInfo.hasKey ? 'text-[#5E5CE6]' : 'text-[#86868B]'
                  )}
                />
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-medium text-[#1D1D1F]">
                    {byokInfo.hasKey
                      ? `本机 AI Key 已配置 (${byokInfo.modelLabel})`
                      : '本机 AI Key 未配置'}
                  </div>
                  <div className="text-[10px] text-[#86868B]">仅存于浏览器 localStorage，永不上传</div>
                </div>
              </div>
              {byokInfo.hasKey && (
                <button
                  type="button"
                  data-testid="btn-clear-byok-key"
                  onClick={handleClearByok}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-2 py-1 text-[10.5px] font-medium text-[#D70015] transition-colors hover:bg-[#FF3B30]/15"
                >
                  <Trash2 className="h-3 w-3" />
                  清除
                </button>
              )}
            </div>
          </div>

          {/* 3. Compact Keyboard Shortcut Reference */}
          <div className="border-t border-black/[0.06] pt-2.5">
            <div className="mb-1.5 flex items-center gap-1.5 text-[10.5px] font-semibold text-[#6E6E73]">
              <Keyboard className="h-3 w-3" />
              <span>快捷键速查（Mac 用 ⌘ / Win 用 Ctrl）</span>
            </div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[10.5px] text-[#515154]">
              <div className="flex items-center justify-between">
                <span>聚光灯命令</span>
                <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">
                  ⌘K
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>切换分屏</span>
                <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">
                  ⌘\
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>收展编辑区</span>
                <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">
                  ⌘E
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>画布适应宽度</span>
                <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">
                  ⌘0
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>加粗 / 斜体</span>
                <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">
                  ⌘B / I
                </kbd>
              </div>
              <div className="flex items-center justify-between">
                <span>撤销 / 重做</span>
                <kbd className="rounded bg-black/[0.05] px-1.5 py-0.2 font-mono text-[10px]">
                  ⌘Z / ⇧⌘Z
                </kbd>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
