'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileText,
  FileType,
  Image as ImageIcon,
  Loader2,
  Printer,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Upload,
} from 'lucide-react';
import type { ExportModalTrigger } from '@/components/toolbar/TopStyleBar';
import { Button, Modal } from '@/components/ui/primitives';
import { useResumePrint } from '@/hooks/useResumePrint';
import {
  buildApplicationCopyBlocks,
  buildResumeMarkdown,
  buildResumePlainText,
  exportResumeAsMarkdown,
  exportResumeAsOfflineHtml,
  exportResumeAsPlainText,
  exportResumeAsWordDoc,
} from '@/lib/exportUtils';
import {
  buildRenderCvYaml,
  buildResumeLatex,
  exportResumeAsLatex,
  exportResumeAsRenderCvYaml,
} from '@/lib/latexExport';
import { exportResumeAsLongPng, exportResumeAsPagedPngs } from '@/lib/pngExport';
import {
  createFullWorkspaceExport,
  createSingleVersionExport,
  validateImportJson,
} from '@/lib/schemas';
import { cn, downloadJsonFile, safeFileSlug, todayStamp } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type { FullWorkspaceExportPayload, ResumeVersion } from '@/types/resume';

interface ActionButtonsProps {
  activeVersion: ResumeVersion;
  privacyMode?: boolean;
  externalExportTrigger?: ExportModalTrigger | null;
  externalIoModalSeq?: number;
  hideBackupButton?: boolean;
  onOpenLibrary: () => void;
  onNotify?: (message: string) => void;
  compact?: boolean;
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5MB safety cap

export function ActionButtons({
  activeVersion,
  privacyMode = false,
  externalExportTrigger = null,
  externalIoModalSeq = 0,
  hideBackupButton = false,
  onOpenLibrary,
  onNotify,
  compact = false,
}: ActionButtonsProps): React.ReactElement {
  const masterLibrary = useResumeStore((s) => s.masterLibrary);
  const versions = useResumeStore((s) => s.versions);
  const activeVersionId = useResumeStore((s) => s.activeVersionId);
  const snapshots = useResumeStore((s) => s.snapshots);
  const applications = useResumeStore((s) => s.applications);
  const importSingleVersion = useResumeStore((s) => s.importSingleVersion);
  const importFullWorkspace = useResumeStore((s) => s.importFullWorkspace);
  const resetToDemoData = useResumeStore((s) => s.resetToDemoData);

  const { isPrinting, triggerPrint } = useResumePrint();

  const [ioModalOpen, setIoModalOpen] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [exportTab, setExportTab] = useState<'files' | 'copier'>('files');
  const [exportingPng, setExportingPng] = useState<'long' | 'paged' | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState<string>('');
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [pendingFullImport, setPendingFullImport] =
    useState<FullWorkspaceExportPayload | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [dragOverFile, setDragOverFile] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (externalExportTrigger && externalExportTrigger.seq > 0) {
      setExportTab(externalExportTrigger.tab);
      setExportModalOpen(true);
    }
  }, [externalExportTrigger]);

  useEffect(() => {
    if (externalIoModalSeq > 0) {
      setImportErrors([]);
      setPendingFullImport(null);
      setConfirmReset(false);
      setIoModalOpen(true);
    }
  }, [externalIoModalSeq]);

  const paperLabel = activeVersion.themeConfig.paperSize === 'letter' ? 'US Letter' : 'A4';

  const copyBlocks = useMemo(
    () => (exportModalOpen && exportTab === 'copier' ? buildApplicationCopyBlocks(activeVersion) : []),
    [activeVersion, exportModalOpen, exportTab]
  );

  const handleCopyText = async (id: string, text: string, label: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify?.(`已复制「${label}」纯文本，可直接粘贴到网申表单`);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === id ? null : prev));
      }, 1800);
    } catch {
      onNotify?.('剪贴板访问受限，请手动选择文本复制');
    }
  };

  const handleExportSingle = (): void => {
    const payload = createSingleVersionExport(activeVersion);
    const filename = `resume_${safeFileSlug(activeVersion.title || 'version')}_${todayStamp()}.json`;
    downloadJsonFile(payload, filename);
    onNotify?.(`已导出当前版本 JSON：${filename}`);
  };

  const handleExportFull = (): void => {
    const payload = createFullWorkspaceExport(masterLibrary, versions, activeVersionId, {
      snapshots,
      applications,
    });
    const filename = `resume-studio_full-backup_${todayStamp()}.json`;
    downloadJsonFile(payload, filename);
    onNotify?.(
      `已导出全库备份 JSON（含 ${versions.length} 个版本、${masterLibrary.items.length} 条履历、${snapshots.length} 个快照、${applications.length} 条投递）`
    );
  };

  const handleExportPng = async (mode: 'long' | 'paged'): Promise<void> => {
    setExportingPng(mode);
    try {
      if (mode === 'long') {
        const res = await exportResumeAsLongPng(activeVersion);
        onNotify?.(`已导出高清长图 PNG (${res.width}×${res.height})：${res.filename}`);
      } else {
        const res = await exportResumeAsPagedPngs(activeVersion);
        onNotify?.(
          res.pageCount > 1
            ? `已按 A4 切分为 ${res.pageCount} 张高清 PNG 图片并开始下载`
            : `已导出 A4 高清 PNG：${res.filenames[0]}`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '高清 PNG 导出失败，请重试';
      onNotify?.(msg);
    } finally {
      setExportingPng(null);
    }
  };

  const processRawJsonText = (rawText: string): void => {
    setImportErrors([]);
    setPendingFullImport(null);

    if (!rawText.trim()) {
      setImportErrors(['请先选择 JSON 文件或粘贴 JSON 内容。']);
      return;
    }

    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawText);
    } catch {
      setImportErrors(['JSON 语法解析失败，请检查文件内容是否完整、无损坏或多余尾逗号。']);
      return;
    }

    const result = validateImportJson(parsedJson);
    if (!result.ok) {
      setImportErrors(result.errors);
      return;
    }

    if (result.mode === 'single-version') {
      importSingleVersion(result.version);
      setPasteText('');
      setIoModalOpen(false);
      onNotify?.(`已校验并导入新版本「${result.version.title}」`);
      return;
    }

    setPendingFullImport(result.payload);
  };

  const readJsonFile = (file: File): void => {
    if (file.size > MAX_IMPORT_BYTES) {
      setImportErrors(['文件体积超过 5MB 上限，请确认选择的是有效的简历 JSON 备份文件。']);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      setImportErrors(['读取本地文件失败，请重试或直接粘贴 JSON 文本。']);
    };
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setPasteText(content);
      processRawJsonText(content);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    if (!file) return;
    readJsonFile(file);
    event.target.value = '';
  };

  const handleDropFile = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragOverFile(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    readJsonFile(file);
  };

  const handleConfirmFullRestore = (): void => {
    if (!pendingFullImport) return;
    importFullWorkspace(pendingFullImport);
    const versionCount = pendingFullImport.versions.length;
    const masterCount = pendingFullImport.masterLibrary.items.length;
    setPendingFullImport(null);
    setPasteText('');
    setIoModalOpen(false);
    onNotify?.(`已恢复全库数据（${versionCount} 个版本，${masterCount} 条履历库记录）`);
  };

  const handleResetDemo = (): void => {
    resetToDemoData();
    setConfirmReset(false);
    setIoModalOpen(false);
    onNotify?.('已重置为内置多版本演示数据（可通过撤销恢复）');
  };

  return (
    <>
      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        {!compact && (
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenLibrary}
            title="打开全局履历池，跨版本勾选导入或沉淀经历"
            className="shrink-0 whitespace-nowrap"
          >
            <Database className="h-3.5 w-3.5 text-blue-600" />
            <span className="hidden md:inline">全局履历池</span>
            <span className="rounded-full bg-blue-50 px-1.5 py-0.2 text-[10px] font-semibold text-blue-700">
              {masterLibrary.items.length}
            </span>
          </Button>
        )}

        {!hideBackupButton && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setImportErrors([]);
              setPendingFullImport(null);
              setConfirmReset(false);
              setIoModalOpen(true);
            }}
            title="导出或导入单版本 / 全库 JSON 备份"
            className="h-8 shrink-0 rounded-full border-black/[0.08] bg-black/[0.04] px-2.5 text-[#1D1D1F] shadow-none whitespace-nowrap hover:bg-black/[0.075] sm:px-3"
          >
            <FileJson className="h-3.5 w-3.5 text-[#515154]" strokeWidth={1.75} />
            <span className="hidden md:inline">备份 / 导入</span>
          </Button>
        )}

        <Button
          variant="primary"
          size="sm"
          disabled={isPrinting}
          onClick={() => setExportModalOpen(true)}
          className="h-8 shrink-0 rounded-full px-3 whitespace-nowrap sm:px-3.5"
          title="免费无水印多格式导出：PDF / Word (.doc) / 离线 HTML"
        >
          <Download className="h-3.5 w-3.5" strokeWidth={2} />
          <span className="sm:hidden">{isPrinting ? '打印中' : '导出'}</span>
          <span className="hidden sm:inline">{isPrinting ? '准备打印...' : '下载 / 导出'}</span>
        </Button>
      </div>

      {/* Multi-Format Free Watermark-Free Export & Web-Application Copier Modal */}
      <Modal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="下载导出 & 网申极速复制中心（全部免费 · 零水印）"
        description={`当前版本：「${activeVersion.title}」${
          activeVersion.coverLetter?.enabled ? '（含独立 A4 自荐信首页）' : ''
        }`}
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-4 text-xs">
          {/* Apple Segmented Control: File Export vs One-Click Web-Application Copier */}
          <div className="grid grid-cols-2 gap-0.5 rounded-[11px] bg-black/[0.055] p-1">
            <button
              type="button"
              data-testid="tab-export-files"
              onClick={() => setExportTab('files')}
              className={cn(
                'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs font-medium transition-all duration-150',
                exportTab === 'files'
                  ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              )}
            >
              <Download className="h-3.5 w-3.5" />
              <span>多格式文件导出 (8)</span>
            </button>
            <button
              type="button"
              data-testid="tab-export-copier"
              onClick={() => setExportTab('copier')}
              className={cn(
                'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 text-xs font-medium transition-all duration-150',
                exportTab === 'copier'
                  ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              )}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>网申极速分块复制</span>
            </button>
          </div>

          {privacyMode && (
            <div className="flex items-center gap-2 rounded-xl border border-[#5E5CE6]/25 bg-[#5E5CE6]/[0.07] px-3 py-2 text-[#3730A3]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#5E5CE6]" />
              <span>当前处于「隐私脱敏模式」，导出文件与复制内容均已自动掩码个人信息。</span>
            </div>
          )}

          {exportTab === 'files' ? (
            <>
              {/* Quick Pre-Export Check Strip */}
              {!activeVersion.basics.phone.trim() || !activeVersion.basics.email.trim() ? (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="font-semibold">导出前温馨提醒</p>
                    <p className="mt-0.5 text-[11px]">
                      检测到电话或邮箱尚未填写，建议先在「基本信息」补全后再投递。
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-[#34C759]/25 bg-[#34C759]/[0.07] px-3 py-2 text-[#1D7A36]">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#248A3D]" />
                  <span>联系方式完整，已就绪无损 {paperLabel} 排版与背景色精确渲染。</span>
                </div>
              )}

              {/* 5 Free Export Formats */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setExportModalOpen(false);
                    triggerPrint(activeVersion);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border-[1.5px] border-[#0071E3] bg-[#0071E3]/[0.04] p-3.5 text-left transition-all duration-150 hover:bg-[#0071E3]/[0.08] active:scale-[0.99]"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-[#1682F6] to-[#0071E3] text-white shadow-[0_2px_6px_rgba(0,113,227,0.3)]">
                      <Printer className="h-4.5 w-4.5" strokeWidth={1.8} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#1D1D1F]">导出无损矢量 PDF</span>
                        <span className="rounded-full bg-[#0071E3] px-2 py-0.5 text-[10px] font-medium text-white">
                          投递首选
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6E73]">
                        浏览器原生打印另存为 PDF：文字可选中、支持 ATS 机筛、自动防截断分页（请勾选「背景图形」）。
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const file = exportResumeAsWordDoc(activeVersion);
                    setExportModalOpen(false);
                    onNotify?.(`已导出 Word 兼容文档：${file}`);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white p-3.5 text-left transition-all duration-150 hover:border-black/[0.16] hover:bg-[#F5F5F7]/70 active:scale-[0.99]"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#5E5CE6]/10 text-[#5E5CE6]">
                      <FileText className="h-4.5 w-4.5" strokeWidth={1.8} />
                    </div>
                    <div>
                      <span className="font-semibold text-[#1D1D1F]">导出 Word 兼容文档 (.doc)</span>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6E73]">
                        支持直接使用 Microsoft Word 或 WPS 打开，便于国企/网申系统的 Word 提交或二次编辑。
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const file = exportResumeAsOfflineHtml(activeVersion);
                    setExportModalOpen(false);
                    onNotify?.(`已导出离线单文件 HTML：${file}`);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white p-3.5 text-left transition-all duration-150 hover:border-black/[0.16] hover:bg-[#F5F5F7]/70 active:scale-[0.99]"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#34C759]/12 text-[#248A3D]">
                      <FileCode2 className="h-4.5 w-4.5" strokeWidth={1.8} />
                    </div>
                    <div>
                      <span className="font-semibold text-[#1D1D1F]">导出独立离线网页 (.html)</span>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6E73]">
                        单文件内联全部样式与个人照片，微信/邮件转发给导师或面试官，浏览器双击即高清查阅。
                      </p>
                    </div>
                  </div>
                </button>

                {/* Retina HD PNG Export (Long Image + A4 Per-Page Slice) */}
                <div className="flex flex-col gap-2.5 rounded-2xl border border-black/[0.08] bg-white p-3.5">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#AF52DE]/12 text-[#8944AB]">
                      <ImageIcon className="h-4.5 w-4.5" strokeWidth={1.8} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[#1D1D1F]">导出高清图片 (.png)</span>
                        <span className="rounded-full bg-[#AF52DE]/12 px-2 py-0.5 text-[10px] font-medium text-[#8944AB]">
                          Retina 2.5×
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#6E6E73]">
                        纯本地渲染高清无水印图片，便于微信直发导师/内推人预览，或按 A4 比例逐页切分。
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-12">
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={exportingPng !== null}
                      onClick={() => void handleExportPng('long')}
                      data-testid="btn-export-png-long"
                    >
                      {exportingPng === 'long' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ImageIcon className="h-3 w-3 text-[#8944AB]" />
                      )}
                      {exportingPng === 'long' ? '正在渲染高清长图…' : '下载高清长图 PNG'}
                    </Button>
                    <Button
                      variant="outline"
                      size="xs"
                      disabled={exportingPng !== null}
                      onClick={() => void handleExportPng('paged')}
                      data-testid="btn-export-png-paged"
                    >
                      {exportingPng === 'paged' ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Download className="h-3 w-3 text-[#0071E3]" />
                      )}
                      {exportingPng === 'paged' ? '正在逐页切片…' : `按 ${paperLabel} 逐页切片 PNG`}
                    </Button>
                  </div>
                </div>

                {/* Compact 2-Col Academic & Developer Formats: LaTeX (.tex) + RenderCV (.yaml) */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-black/[0.08] bg-white p-3.5">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0071E3]/10 text-[#0071E3]">
                        <Terminal className="h-4 w-4" strokeWidth={1.8} />
                      </div>
                      <div>
                        <span className="font-semibold text-[#1D1D1F]">LaTeX 学术源码 (.tex)</span>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-[#6E6E73]">
                          Overleaf / XeLaTeX 开箱即编，自动含 xeCJK 中文支持
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        className="flex-1"
                        data-testid="btn-export-latex"
                        onClick={() => {
                          const file = exportResumeAsLatex(activeVersion);
                          onNotify?.(`已导出 Overleaf / XeLaTeX 源码：${file}`);
                        }}
                      >
                        <Download className="h-3 w-3" />
                        下载 .tex
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          void handleCopyText(
                            'latex-all',
                            buildResumeLatex(activeVersion),
                            'LaTeX (.tex) 源码'
                          )
                        }
                      >
                        {copiedId === 'latex-all' ? (
                          <Check className="h-3 w-3 text-[#248A3D]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        复制
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-black/[0.08] bg-white p-3.5">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#10B981]/12 text-[#047857]">
                        <FileCode2 className="h-4 w-4" strokeWidth={1.8} />
                      </div>
                      <div>
                        <span className="font-semibold text-[#1D1D1F]">RenderCV (.yaml)</span>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-[#6E6E73]">
                          Git 友好结构化 YAML，适配开源 RenderCV Typst/LaTeX 引擎
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        className="flex-1"
                        data-testid="btn-export-rendercv"
                        onClick={() => {
                          const file = exportResumeAsRenderCvYaml(activeVersion);
                          onNotify?.(`已导出 RenderCV YAML：${file}`);
                        }}
                      >
                        <Download className="h-3 w-3" />
                        下载 .yaml
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          void handleCopyText(
                            'yaml-all',
                            buildRenderCvYaml(activeVersion),
                            'RenderCV YAML 配置'
                          )
                        }
                      >
                        {copiedId === 'yaml-all' ? (
                          <Check className="h-3 w-3 text-[#248A3D]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        复制
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Compact 2-Col Developer & AI-Ready Formats: Markdown (.md) + ATS Plain Text (.txt) */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-black/[0.08] bg-white p-3.5">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-black/[0.05] text-[#1D1D1F]">
                        <FileCode2 className="h-4 w-4" strokeWidth={1.8} />
                      </div>
                      <div>
                        <span className="font-semibold text-[#1D1D1F]">Markdown (.md)</span>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-[#6E6E73]">
                          适配 Notion / Obsidian / AI 模拟面试
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        className="flex-1"
                        onClick={() => {
                          const file = exportResumeAsMarkdown(activeVersion);
                          onNotify?.(`已导出 Markdown：${file}`);
                        }}
                      >
                        <Download className="h-3 w-3" />
                        下载 .md
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          void handleCopyText('md-all', buildResumeMarkdown(activeVersion), 'Markdown 全文')
                        }
                      >
                        {copiedId === 'md-all' ? (
                          <Check className="h-3 w-3 text-[#248A3D]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        复制
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-black/[0.08] bg-white p-3.5">
                    <div className="flex items-start gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#FF9F0A]/12 text-[#B25000]">
                        <FileType className="h-4 w-4" strokeWidth={1.8} />
                      </div>
                      <div>
                        <span className="font-semibold text-[#1D1D1F]">ATS 纯文本 (.txt)</span>
                        <p className="mt-0.5 text-[10.5px] leading-snug text-[#6E6E73]">
                          零格式符号，兼容全部网申解析器
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        className="flex-1"
                        onClick={() => {
                          const file = exportResumeAsPlainText(activeVersion);
                          onNotify?.(`已导出 ATS 纯文本：${file}`);
                        }}
                      >
                        <Download className="h-3 w-3" />
                        下载 .txt
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() =>
                          void handleCopyText('txt-all', buildResumePlainText(activeVersion), 'ATS 纯文本全文')
                        }
                      >
                        {copiedId === 'txt-all' ? (
                          <Check className="h-3 w-3 text-[#248A3D]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        复制
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* One-Click Web-Application Copier View (Beisen / Moka / Academic Portals) */
            <div className="space-y-3" data-testid="app-copier-panel">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.07] bg-[#F5F5F7]/85 px-3 py-2.5">
                <span className="text-[11px] text-[#515154]">
                  已自动剥离 <code className="rounded bg-black/[0.06] px-1">**加粗**</code> 等标记，点击即可直接粘贴至网申表单框
                </span>
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={() =>
                    void handleCopyText('copier-full', buildResumePlainText(activeVersion), '整份纯文本简历')
                  }
                >
                  {copiedId === 'copier-full' ? (
                    <Check className="h-3 w-3" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  复制整份全文
                </Button>
              </div>

              <div className="workbench-scroll max-h-[46vh] space-y-2.5 overflow-y-auto pr-1">
                {copyBlocks.map((block) => {
                  const isCopied = copiedId === block.id;
                  return (
                    <div
                      key={block.id}
                      className="rounded-2xl border border-black/[0.08] bg-white p-3 transition-colors hover:border-black/[0.15]"
                    >
                      <div className="mb-1.5 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full bg-[#0071E3]/10 px-2 py-0.5 text-[10px] font-semibold text-[#0071E3]">
                              {block.sectionTitle}
                            </span>
                            <span className="truncate font-semibold text-[#1D1D1F]">
                              {block.itemTitle}
                            </span>
                            {block.dateRange && (
                              <span className="font-mono text-[10.5px] text-[#86868B]">
                                {block.dateRange}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(block.id, block.cleanText, block.itemTitle)}
                          className={cn(
                            'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-all',
                            isCopied
                              ? 'bg-[#34C759]/15 text-[#1D7A36]'
                              : 'bg-black/[0.045] text-[#1D1D1F] hover:bg-[#0071E3] hover:text-white'
                          )}
                        >
                          {isCopied ? (
                            <>
                              <Check className="h-3 w-3" />
                              <span>已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>复制正文</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="workbench-scroll max-h-24 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#F5F5F7]/75 p-2.5 font-sans text-[11px] leading-relaxed text-[#424245]">
                        {block.cleanText}
                      </pre>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </Modal>

      {/* JSON Backup & Restore Modal */}
      <Modal
        open={ioModalOpen}
        onClose={() => setIoModalOpen(false)}
        title="数据备份与导入恢复 (JSON + Zod 强校验)"
        description="全量状态实时持久化至云端私有库与本地浏览器；可随时导出单版本或全库 JSON 进行归档迁移"
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-5 text-xs">
          {/* Export Section */}
          <section className="space-y-2.5">
            <h4 className="font-semibold text-[#1D1D1F]">1. 导出 JSON 数据</h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportSingle}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-3.5 text-left transition-all duration-150 hover:border-[#0071E3]/40 hover:bg-[#0071E3]/[0.04]"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                  <Download className="h-3.5 w-3.5 text-[#0071E3]" />
                  导出当前版本 JSON
                </span>
                <span className="text-[11px] text-[#6E6E73]">
                  仅导出「{activeVersion.title}」的排版配置与内容，便于单份投递留档
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportFull}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-3.5 text-left transition-all duration-150 hover:border-[#34C759]/45 hover:bg-[#34C759]/[0.05]"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#1D1D1F]">
                  <Download className="h-3.5 w-3.5 text-[#248A3D]" />
                  导出全库完整备份
                </span>
                <span className="text-[11px] text-[#6E6E73]">
                  包含全部 {versions.length} 个投递版本 + 全局履历池（{masterLibrary.items.length} 条）
                </span>
              </button>
            </div>
          </section>

          {/* Import Section */}
          <section className="space-y-2.5 border-t border-black/[0.06] pt-4">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-[#1D1D1F]">2. 导入 JSON 恢复</h4>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3 w-3" />
                  选择本地 .json 文件
                </Button>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverFile(true);
              }}
              onDragLeave={() => setDragOverFile(false)}
              onDrop={handleDropFile}
              className={cn(
                'rounded-2xl border-2 border-dashed p-1.5 transition-colors',
                dragOverFile
                  ? 'border-[#0071E3] bg-[#0071E3]/[0.05]'
                  : 'border-black/[0.1] bg-[#F5F5F7]/65'
              )}
            >
              <textarea
                rows={5}
                value={pasteText}
                onChange={(e) => {
                  setPasteText(e.target.value);
                  setImportErrors([]);
                  setPendingFullImport(null);
                }}
                placeholder="拖拽 .json 文件到此处，或直接粘贴导出的单版本 / 全库 JSON 内容..."
                className="w-full rounded-xl border-none bg-transparent p-2 font-mono text-[11px] text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none"
              />
            </div>

            {importErrors.length > 0 && (
              <div className="rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] p-3 text-[#B91C1C]">
                <div className="mb-1 flex items-center gap-1.5 font-semibold">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>Zod Schema 数据校验未通过</span>
                </div>
                <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                  {importErrors.map((err, idx) => (
                    <li key={idx}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {pendingFullImport && (
              <div className="rounded-xl border border-[#34C759]/30 bg-[#34C759]/[0.08] p-3 text-[#1D7A36]">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#248A3D]" />
                  <div className="flex-1">
                    <p className="font-semibold">检测到有效的全库备份文件</p>
                    <p className="mt-0.5 text-[11px] opacity-90">
                      包含 <strong>{pendingFullImport.versions.length}</strong> 个简历版本与{' '}
                      <strong>{pendingFullImport.masterLibrary.items.length}</strong> 条全局履历库记录。确认后将替换当前工作区全部数据。
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <Button variant="primary" size="xs" onClick={handleConfirmFullRestore}>
                        确认覆盖恢复全库
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        onClick={() => setPendingFullImport(null)}
                      >
                        取消
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <Button
                variant="primary"
                size="sm"
                disabled={!pasteText.trim()}
                onClick={() => processRawJsonText(pasteText)}
              >
                校验并导入 JSON
              </Button>
            </div>
          </section>

          {/* Reset Blank Section */}
          <section className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-4">
            <div className="text-[11px] text-[#6E6E73]">
              需要重新从零整理简历？可先导出 JSON 备份，再清空为空白工作区。
            </div>
            {!confirmReset ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setConfirmReset(true)}
                className="text-[#6E6E73] hover:text-[#D70015]"
              >
                <RotateCcw className="h-3 w-3" />
                清空为空白工作区
              </Button>
            ) : (
              <div className="flex items-center gap-1.5">
                <Button variant="danger" size="xs" onClick={handleResetDemo}>
                  确认重置全部本地数据
                </Button>
                <Button variant="ghost" size="xs" onClick={() => setConfirmReset(false)}>
                  取消
                </Button>
              </div>
            )}
          </section>
        </div>
      </Modal>
    </>
  );
}
