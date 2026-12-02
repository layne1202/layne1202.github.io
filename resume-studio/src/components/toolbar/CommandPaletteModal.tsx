'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Check,
  ClipboardList,
  Columns2,
  CornerDownLeft,
  Database,
  EyeOff,
  FileCode2,
  FileJson,
  FileText,
  GitCompareArrows,
  GraduationCap,
  LayoutTemplate,
  MailOpen,
  MessageSquareQuote,
  Moon,
  PanelBottom,
  Printer,
  ScanEye,
  Search,
  Share2,
  Shield,
  Sparkles,
  Sun,
  Target,
  Terminal,
  Wand2,
} from 'lucide-react';
import type { ActiveEditorTab } from '@/components/editor/BottomEditorDrawer';
import { cn } from '@/lib/utils';
import type { ResumeVersion } from '@/types/resume';

export interface CommandPaletteActionItem {
  id: string;
  group: 'jump' | 'action' | 'version';
  title: string;
  subtitle?: string;
  keywords: string;
  shortcut?: string;
  badge?: string;
  active?: boolean;
  icon: React.ReactNode;
  onSelect: () => void;
}

interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  activeVersion: ResumeVersion;
  versions: ResumeVersion[];
  layoutMode: 'bottom' | 'split';
  deskTheme: 'light' | 'dark';
  privacyMode: boolean;
  scanMode?: boolean;
  drawerOpen: boolean;
  onSelectTab: (tab: ActiveEditorTab) => void;
  onSwitchVersion: (versionId: string) => void;
  onToggleLayoutMode: () => void;
  onToggleDeskTheme: () => void;
  onTogglePrivacyMode: () => void;
  onToggleScanMode?: () => void;
  onToggleDrawer: () => void;
  onRunAutoOptimize: () => void;
  onRunTwoPageOptimize: () => void;
  onOpenTemplates: () => void;
  onOpenVersions?: () => void;
  onOpenLibrary: () => void;
  onOpenJdMatch: () => void;
  onOpenCoverLetter: () => void;
  onOpenAppCopier: () => void;
  onOpenPublicationImport?: () => void;
  onOpenTracker?: () => void;
  onOpenAiInterview?: () => void;
  onOpenShareLinks?: () => void;
  onOpenIoModal?: () => void;
  onPrintPdf: () => void;
  onExportMarkdown: () => void;
  onExportLatex?: () => void;
  onExportRenderCv?: () => void;
}

export function CommandPaletteModal({
  open,
  onClose,
  activeVersion,
  versions,
  layoutMode,
  deskTheme,
  privacyMode,
  scanMode = false,
  drawerOpen,
  onSelectTab,
  onSwitchVersion,
  onToggleLayoutMode,
  onToggleDeskTheme,
  onTogglePrivacyMode,
  onToggleScanMode,
  onToggleDrawer,
  onRunAutoOptimize,
  onRunTwoPageOptimize,
  onOpenTemplates,
  onOpenVersions,
  onOpenLibrary,
  onOpenJdMatch,
  onOpenCoverLetter,
  onOpenAppCopier,
  onOpenPublicationImport,
  onOpenTracker,
  onOpenAiInterview,
  onOpenShareLinks,
  onOpenIoModal,
  onPrintPdf,
  onExportMarkdown,
  onExportLatex,
  onExportRenderCv,
}: CommandPaletteModalProps): React.ReactElement | null {
  const [query, setQuery] = useState<string>('');
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const allItems = useMemo<CommandPaletteActionItem[]>(() => {
    const items: CommandPaletteActionItem[] = [];

    // 1. Jump to resume modules
    items.push({
      id: 'jump-basics',
      group: 'jump',
      title: '跳转到：基本信息',
      subtitle: '姓名、求职意向、联系方式与证件照',
      keywords: 'basics 基本信息 姓名 联系方式 照片 头像 header',
      icon: <FileText className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
      onSelect: () => onSelectTab('basics'),
    });

    for (const sec of activeVersion.sections) {
      const visibleCount = sec.items.filter((i) => i.enabled).length;
      items.push({
        id: `jump-${sec.id}`,
        group: 'jump',
        title: `跳转到：${sec.title}`,
        subtitle: sec.enabled
          ? `展示 ${visibleCount}/${sec.items.length} 条 · 点击自动定位画布`
          : '当前已隐藏（点击打开编辑表单）',
        keywords: `jump section 模块 ${sec.title} ${sec.type}`,
        badge: sec.enabled ? undefined : '已隐藏',
        icon: (
          <span
            className={cn(
              'h-2.5 w-2.5 rounded-full',
              sec.enabled ? 'bg-[#34C759]' : 'bg-black/25'
            )}
          />
        ),
        onSelect: () => onSelectTab(sec.id),
      });
    }

    // 2. Quick Power Actions
    items.push(
      {
        id: 'act-optimize',
        group: 'action',
        title: '一键智能布局排版优化',
        subtitle: '闭环实测 A4 纸面与打印分页边界，自动博弈最佳单页/双页',
        keywords: 'optimize 一键排版 布局 黄金单页 美化 layout smart',
        icon: <Wand2 className="h-4 w-4 text-[#5E5CE6]" strokeWidth={1.85} />,
        onSelect: onRunAutoOptimize,
      },
      {
        id: 'act-optimize-two-page',
        group: 'action',
        title: '一键黄金双页均衡（科研院所 / 学术详版）',
        subtitle: '打印防溢至第 3 页，自动避免过大字号注水，适合论文/成果丰富的长履历',
        keywords: 'two page 双页 科研 学术 长履历 optimize layout',
        icon: <BookOpen className="h-4 w-4 text-[#248A3D]" strokeWidth={1.85} />,
        onSelect: onRunTwoPageOptimize,
      },
      {
        id: 'act-split',
        group: 'action',
        title: layoutMode === 'split' ? '切换为上下分屏布局' : '切换为左右分屏沉浸写作模式',
        subtitle:
          layoutMode === 'split'
            ? '编辑面板移回底部抽屉，释放完整横向宽度'
            : '左侧完整 A4 简历预览 + 右侧独立输入面板（大屏推荐）',
        keywords: 'split 分屏 左右 上下 layout 布局 沉浸',
        shortcut: '⌘\\',
        icon:
          layoutMode === 'split' ? (
            <PanelBottom className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />
          ) : (
            <Columns2 className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />
          ),
        onSelect: onToggleLayoutMode,
      },
      {
        id: 'act-privacy',
        group: 'action',
        title: privacyMode ? '关闭隐私脱敏模式（恢复真实信息）' : '开启一键隐私脱敏模式',
        subtitle: '仅在预览与导出时掩码姓名/手机/邮箱/照片，绝不修改云端数据',
        keywords: 'privacy 隐私 脱敏 打码 分享 审阅 mask redact',
        badge: privacyMode ? '已开启' : undefined,
        icon: privacyMode ? (
          <EyeOff className="h-4 w-4 text-[#5E5CE6]" strokeWidth={1.85} />
        ) : (
          <Shield className="h-4 w-4 text-[#5E5CE6]" strokeWidth={1.85} />
        ),
        onSelect: onTogglePrivacyMode,
      },
      {
        id: 'act-desk',
        group: 'action',
        title: deskTheme === 'light' ? '切换至深色沉浸审阅桌面' : '切换至明亮 Apple Pages 桌面',
        subtitle: '切换画布背景明暗主题（仅影响工作台，不影响打印白纸）',
        keywords: 'theme dark light 深色 明亮 桌面 夜间 模式',
        icon:
          deskTheme === 'light' ? (
            <Moon className="h-4 w-4 text-[#515154]" strokeWidth={1.85} />
          ) : (
            <Sun className="h-4 w-4 text-[#FF9F0A]" strokeWidth={1.85} />
          ),
        onSelect: onToggleDeskTheme,
      },
      {
        id: 'act-drawer',
        group: 'action',
        title: drawerOpen ? '收起编辑面板（全屏审阅 A4）' : '展开编辑面板',
        subtitle: '快速切换写作状态与全览审阅状态',
        keywords: 'drawer editor 收起 展开 预览 编辑区',
        shortcut: '⌘E',
        icon: <Sparkles className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
        onSelect: onToggleDrawer,
      },
      {
        id: 'act-copier',
        group: 'action',
        title: '打开网申极速复制中心',
        subtitle: '自动去除 Markdown 符号，按经历分块一键粘贴到北森 / Moka / 高校网申',
        keywords: 'copy 网申 复制 北森 moka 表单 纯文本 ats',
        icon: <ClipboardList className="h-4 w-4 text-[#248A3D]" strokeWidth={1.85} />,
        onSelect: onOpenAppCopier,
      },
      {
        id: 'act-pdf',
        group: 'action',
        title: '导出无损矢量 PDF（打印另存）',
        subtitle: '零水印 · 文字可选中 · 支持 ATS 机筛与防截断分页',
        keywords: 'pdf print 打印 导出 下载 export',
        icon: <Printer className="h-4 w-4 text-[#1D1D1F]" strokeWidth={1.85} />,
        onSelect: onPrintPdf,
      },
      {
        id: 'act-md',
        group: 'action',
        title: '导出 Markdown 简历 (.md)',
        subtitle: '可直接导入 Notion / Obsidian 或发送给 AI 模拟面试',
        keywords: 'markdown md notion obsidian 导出 文本',
        icon: <FileCode2 className="h-4 w-4 text-[#515154]" strokeWidth={1.85} />,
        onSelect: onExportMarkdown,
      },
      {
        id: 'act-templates',
        group: 'action',
        title: '打开 24 套简历模板库',
        subtitle: '学术 / 量化 / 现代双栏 / 时间轴 / 表格式自由切换',
        keywords: 'template 模板 换肤 样式 24',
        icon: <LayoutTemplate className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
        onSelect: onOpenTemplates,
      },
      {
        id: 'act-library',
        group: 'action',
        title: '打开全局履历池',
        subtitle: '跨版本复用、沉淀与勾选导入经历条目',
        keywords: 'library 履历池 经历库 master database',
        icon: <Database className="h-4 w-4 text-[#515154]" strokeWidth={1.85} />,
        onSelect: onOpenLibrary,
      },
      {
        id: 'act-jd',
        group: 'action',
        title: '打开岗位 JD 匹配诊断',
        subtitle: '粘贴目标岗位描述，自动扫描缺失关键词与量化密度',
        keywords: 'jd match 岗位 匹配 关键词 诊断',
        icon: <Target className="h-4 w-4 text-[#248A3D]" strokeWidth={1.85} />,
        onSelect: onOpenJdMatch,
      },
      {
        id: 'act-cover',
        group: 'action',
        title: '编辑顶部标题条与独立自荐信',
        subtitle: '管理简历首页自荐信与顶部标语',
        keywords: 'cover letter 自荐信 标题条',
        icon: <MailOpen className="h-4 w-4 text-[#515154]" strokeWidth={1.85} />,
        onSelect: onOpenCoverLetter,
      }
    );

    if (onOpenPublicationImport) {
      items.push({
        id: 'act-pub-import',
        group: 'action',
        title: '导入科研论文 / 成果 (DOI / BibTeX / ORCID)',
        subtitle: '自动拉取 Crossref / DataCite / ORCID 元数据，本人加粗、期刊斜体',
        keywords: 'doi bibtex orcid 论文 文献 成果 导入 publication paper scholar',
        icon: <GraduationCap className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
        onSelect: onOpenPublicationImport,
      });
    }

    if (onOpenTracker) {
      items.push({
        id: 'act-tracker',
        group: 'action',
        title: '打开投递进度追踪看板 (CRM)',
        subtitle: '看板/列表追踪目标单位、绑定简历版本、JD 归档与面经备注',
        keywords: 'tracker crm 投递 看板 进度 面试 offer application',
        icon: <Briefcase className="h-4 w-4 text-[#15803D]" strokeWidth={1.85} />,
        onSelect: onOpenTracker,
      });
    }

    if (onOpenVersions) {
      items.push({
        id: 'act-version-diff',
        group: 'action',
        title: '打开版本对比 (Diff) 与云端快照',
        subtitle: '可视化对比不同版本差异、一键跨版本同步条目与恢复历史里程碑',
        keywords: 'diff snapshot 版本 对比 快照 恢复 历史 merge',
        icon: <GitCompareArrows className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
        onSelect: onOpenVersions,
      });
    }

    if (onToggleScanMode) {
      items.push({
        id: 'act-scan-mode',
        group: 'action',
        title: scanMode ? '关闭 6 秒 HR 扫读热区模拟' : '开启 6 秒 HR 扫读热区模拟',
        subtitle: '弱化普通正文，检验大标题与加粗成果能否在 6 秒内抓眼球',
        keywords: 'scan hr 6s 扫读 热区 审阅 锚点',
        badge: scanMode ? '已开启' : undefined,
        icon: <ScanEye className="h-4 w-4 text-[#D97706]" strokeWidth={1.85} />,
        onSelect: onToggleScanMode,
      });
    }

    if (onOpenAiInterview) {
      items.push({
        id: 'act-ai-interview',
        group: 'action',
        title: '打开智能面试深挖与 AI 协同工作台',
        subtitle: '本地简历深挖题库 + 脱敏高精度提示词包 + 自带 API Key 调用',
        keywords: 'ai interview 面试 深挖 提示词 prompt byok deepseek',
        icon: <MessageSquareQuote className="h-4 w-4 text-[#5E5CE6]" strokeWidth={1.85} />,
        onSelect: onOpenAiInterview,
      });
    }

    if (onOpenShareLinks) {
      items.push({
        id: 'act-share-links',
        group: 'action',
        title: '管理可控只读分享外链 & 阅览统计',
        subtitle: '设置有效期、访问口令、脱敏与实时查看导师/HR 打开次数',
        keywords: 'share link 分享 外链 链接 口令 阅览 统计',
        icon: <Share2 className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
        onSelect: onOpenShareLinks,
      });
    }

    if (onOpenIoModal) {
      items.push({
        id: 'act-json-backup',
        group: 'action',
        title: '打开 JSON 数据备份 / 导入恢复中心',
        subtitle: '导出单版本或全库 JSON 归档，或通过 Zod 强校验安全恢复备份',
        keywords: 'json backup restore import export 备份 导入 恢复 迁移',
        icon: <FileJson className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
        onSelect: onOpenIoModal,
      });
    }

    if (onExportLatex) {
      items.push({
        id: 'act-export-latex',
        group: 'action',
        title: '导出学术 LaTeX 源码 (.tex)',
        subtitle: 'Overleaf / XeLaTeX 开箱即编，自动包含 xeCJK 中文支持',
        keywords: 'latex tex overleaf xelatex 学术 导出',
        icon: <Terminal className="h-4 w-4 text-[#0071E3]" strokeWidth={1.85} />,
        onSelect: onExportLatex,
      });
    }

    if (onExportRenderCv) {
      items.push({
        id: 'act-export-rendercv',
        group: 'action',
        title: '导出 RenderCV 配置文件 (.yaml)',
        subtitle: '结构化 YAML，适配 Git 版本管理与 RenderCV Typst/LaTeX 引擎',
        keywords: 'rendercv yaml typst git 导出',
        icon: <FileCode2 className="h-4 w-4 text-[#047857]" strokeWidth={1.85} />,
        onSelect: onExportRenderCv,
      });
    }

    // 3. Switch resume versions
    for (const ver of versions) {
      const isActive = ver.id === activeVersion.id;
      items.push({
        id: `ver-${ver.id}`,
        group: 'version',
        title: `切换版本：${ver.title}`,
        subtitle:
          [ver.targetCompany, ver.targetRole].filter(Boolean).join(' · ') || '独立投递版本',
        keywords: `version 版本 切换 ${ver.title} ${ver.targetCompany ?? ''} ${ver.targetRole ?? ''}`,
        active: isActive,
        icon: (
          <span
            className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
            style={{ backgroundColor: ver.themeConfig.primaryColor }}
          />
        ),
        onSelect: () => onSwitchVersion(ver.id),
      });
    }

    return items;
  }, [
    activeVersion,
    versions,
    layoutMode,
    deskTheme,
    privacyMode,
    scanMode,
    drawerOpen,
    onSelectTab,
    onSwitchVersion,
    onToggleLayoutMode,
    onToggleDeskTheme,
    onTogglePrivacyMode,
    onToggleScanMode,
    onToggleDrawer,
    onRunAutoOptimize,
    onRunTwoPageOptimize,
    onOpenTemplates,
    onOpenVersions,
    onOpenLibrary,
    onOpenJdMatch,
    onOpenCoverLetter,
    onOpenAppCopier,
    onOpenPublicationImport,
    onOpenTracker,
    onOpenAiInterview,
    onOpenShareLinks,
    onOpenIoModal,
    onPrintPdf,
    onExportMarkdown,
    onExportLatex,
    onExportRenderCv,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    const tokens = q.split(/\s+/).filter(Boolean);
    return allItems.filter((item) => {
      const haystack = `${item.title} ${item.subtitle ?? ''} ${item.keywords}`.toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [allItems, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter') {
        const chosen = filtered[selectedIndex];
        if (chosen) {
          e.preventDefault();
          onClose();
          chosen.onSelect();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, filtered, selectedIndex, onClose]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>('[data-cmd-selected="true"]');
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, open]);

  if (!open) return null;

  const groups: Array<{ key: CommandPaletteActionItem['group']; label: string }> = [
    { key: 'jump', label: '定位简历模块（自动滚动画布）' },
    { key: 'action', label: '快捷命令与工作台控制' },
    { key: 'version', label: `切换投递版本（${versions.length}）` },
  ];

  let flatCursor = -1;

  return (
    <div
      className="no-print fixed inset-0 z-[70] flex items-start justify-center bg-black/28 px-3 pt-[11vh] backdrop-blur-sm sm:px-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Spotlight 命令面板"
        data-testid="spotlight-command-palette"
        onClick={(e) => e.stopPropagation()}
        className="mac-popover animate-mac-modal flex max-h-[72dvh] w-full max-w-[560px] flex-col overflow-hidden rounded-2xl border border-black/[0.1]"
      >
        {/* Spotlight Search Bar */}
        <div className="flex items-center gap-2.5 border-b border-black/[0.07] px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#0071E3]" strokeWidth={2} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索模块、版本或命令（如：分屏、脱敏、科研成果、网申、PDF）…"
            className="w-full bg-transparent text-[14px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none"
          />
          <kbd className="hidden shrink-0 rounded-md border border-black/[0.1] bg-black/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-[#6E6E73] sm:inline-block">
            ESC
          </kbd>
        </div>

        {/* Grouped Command Results */}
        <div ref={listRef} className="workbench-scroll flex-1 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#86868B]">
              未找到匹配「{query}」的模块或命令
            </div>
          ) : (
            <div className="space-y-2.5">
              {groups.map((grp) => {
                const groupItems = filtered.filter((item) => item.group === grp.key);
                if (groupItems.length === 0) return null;
                return (
                  <div key={grp.key}>
                    <div className="px-2.5 py-1 text-[10.5px] font-semibold tracking-wide text-[#86868B]">
                      {grp.label}
                    </div>
                    <div className="space-y-0.5">
                      {groupItems.map((item) => {
                        flatCursor += 1;
                        const myIdx = flatCursor;
                        const isSelected = myIdx === selectedIndex;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            data-cmd-selected={isSelected ? 'true' : 'false'}
                            onMouseEnter={() => setSelectedIndex(myIdx)}
                            onClick={() => {
                              onClose();
                              item.onSelect();
                            }}
                            className={cn(
                              'flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors',
                              isSelected
                                ? 'bg-[#0071E3] text-white'
                                : 'text-[#1D1D1F] hover:bg-black/[0.04]'
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className={cn(
                                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                                  isSelected ? 'bg-white/20 text-white' : 'bg-black/[0.045]'
                                )}
                              >
                                {item.icon}
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-[12.5px] font-medium">
                                    {item.title}
                                  </span>
                                  {item.badge && (
                                    <span
                                      className={cn(
                                        'rounded-full px-1.5 py-0.2 text-[10px] font-medium',
                                        isSelected
                                          ? 'bg-white/20 text-white'
                                          : 'bg-[#5E5CE6]/12 text-[#4338CA]'
                                      )}
                                    >
                                      {item.badge}
                                    </span>
                                  )}
                                </div>
                                {item.subtitle && (
                                  <p
                                    className={cn(
                                      'truncate text-[11px]',
                                      isSelected ? 'text-white/80' : 'text-[#6E6E73]'
                                    )}
                                  >
                                    {item.subtitle}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {item.active && (
                                <Check
                                  className={cn(
                                    'h-3.5 w-3.5',
                                    isSelected ? 'text-white' : 'text-[#0071E3]'
                                  )}
                                />
                              )}
                              {item.shortcut && (
                                <kbd
                                  className={cn(
                                    'rounded-md px-1.5 py-0.5 font-mono text-[10px]',
                                    isSelected
                                      ? 'bg-white/20 text-white'
                                      : 'border border-black/[0.08] bg-black/[0.04] text-[#6E6E73]'
                                  )}
                                >
                                  {item.shortcut}
                                </kbd>
                              )}
                              {isSelected && <CornerDownLeft className="h-3.5 w-3.5 opacity-80" />}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer Shortcut Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] bg-black/[0.025] px-4 py-2 text-[10.5px] text-[#6E6E73]">
          <div className="flex items-center gap-3">
            <span>↑↓ 选择</span>
            <span>↵ 执行</span>
            <span>⌘K 唤起</span>
          </div>
          <div className="hidden items-center gap-2.5 sm:flex">
            <span>⌘\ 切换分屏</span>
            <span>⌘E 收展编辑</span>
            <span>⌘0 适应画布</span>
          </div>
        </div>
      </div>
    </div>
  );
}
