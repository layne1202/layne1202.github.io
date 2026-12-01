'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Printer,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { Button, Modal } from '@/components/ui/primitives';
import { useResumePrint } from '@/hooks/useResumePrint';
import { exportResumeAsOfflineHtml, exportResumeAsWordDoc } from '@/lib/exportUtils';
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
  onOpenLibrary: () => void;
  onNotify?: (message: string) => void;
  compact?: boolean;
}

const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5MB safety cap

export function ActionButtons({
  activeVersion,
  onOpenLibrary,
  onNotify,
  compact = false,
}: ActionButtonsProps): React.ReactElement {
  const masterLibrary = useResumeStore((s) => s.masterLibrary);
  const versions = useResumeStore((s) => s.versions);
  const activeVersionId = useResumeStore((s) => s.activeVersionId);
  const importSingleVersion = useResumeStore((s) => s.importSingleVersion);
  const importFullWorkspace = useResumeStore((s) => s.importFullWorkspace);
  const resetToDemoData = useResumeStore((s) => s.resetToDemoData);

  const { isPrinting, triggerPrint } = useResumePrint();

  const [ioModalOpen, setIoModalOpen] = useState<boolean>(false);
  const [exportModalOpen, setExportModalOpen] = useState<boolean>(false);
  const [pasteText, setPasteText] = useState<string>('');
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [pendingFullImport, setPendingFullImport] =
    useState<FullWorkspaceExportPayload | null>(null);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [dragOverFile, setDragOverFile] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportSingle = (): void => {
    const payload = createSingleVersionExport(activeVersion);
    const filename = `resume_${safeFileSlug(activeVersion.title || 'version')}_${todayStamp()}.json`;
    downloadJsonFile(payload, filename);
    onNotify?.(`已导出当前版本 JSON：${filename}`);
  };

  const handleExportFull = (): void => {
    const payload = createFullWorkspaceExport(masterLibrary, versions, activeVersionId);
    const filename = `resume-studio_full-backup_${todayStamp()}.json`;
    downloadJsonFile(payload, filename);
    onNotify?.(`已导出全库备份 JSON（含 ${versions.length} 个版本与 ${masterLibrary.items.length} 条履历）`);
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

      {/* Multi-Format Free Watermark-Free Export Modal (Exceeding YCResume VIP Export) */}
      <Modal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        title="下载 / 导出简历（全部免费 · 零水印）"
        description={`当前导出版本：「${activeVersion.title}」${
          activeVersion.coverLetter?.enabled ? '（含独立 A4 自荐信首页）' : ''
        }`}
        maxWidthClassName="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          {/* Quick Pre-Export Check Strip */}
          {(!activeVersion.basics.phone.trim() || !activeVersion.basics.email.trim()) ? (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <p className="font-semibold">导出前温馨提醒</p>
                <p className="mt-0.5 text-[11px]">
                  检测到电话或邮箱尚未填写，建议先在「基本信息」补全后再投递。
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>联系方式完整，已就绪无损 A4 排版与背景色精确渲染。</span>
            </div>
          )}

          {/* 3 Free Export Cards */}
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
                    支持直接使用 Microsoft Word 或 WPS 打开，便于部分国企/网申系统的 Word 提交或二次编辑。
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
          </div>
        </div>
      </Modal>

      {/* JSON Backup & Restore Modal */}
      <Modal
        open={ioModalOpen}
        onClose={() => setIoModalOpen(false)}
        title="数据备份与导入恢复 (JSON + Zod 强校验)"
        description="全量状态已实时持久化至本地浏览器 LocalStorage；可随时导出单版本或全库 JSON 进行跨设备迁移"
        maxWidthClassName="max-w-xl"
      >
        <div className="space-y-5 text-xs">
          {/* Export Section */}
          <section className="space-y-2.5">
            <h4 className="font-semibold text-slate-900">1. 导出 JSON 数据</h4>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={handleExportSingle}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <Download className="h-3.5 w-3.5 text-blue-600" />
                  导出当前版本 JSON
                </span>
                <span className="text-[11px] text-slate-500">
                  仅导出「{activeVersion.title}」的排版配置与内容，便于单份投递留档
                </span>
              </button>

              <button
                type="button"
                onClick={handleExportFull}
                className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-left transition-colors hover:border-blue-400 hover:bg-blue-50/40"
              >
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                  <Download className="h-3.5 w-3.5 text-emerald-600" />
                  导出全库完整备份
                </span>
                <span className="text-[11px] text-slate-500">
                  包含全部 {versions.length} 个投递版本 + 全局履历池（{masterLibrary.items.length} 条）
                </span>
              </button>
            </div>
          </section>

          {/* Import Section */}
          <section className="space-y-2.5 border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-slate-900">2. 导入 JSON 恢复</h4>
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
                'rounded-lg border-2 border-dashed p-1 transition-colors',
                dragOverFile
                  ? 'border-blue-500 bg-blue-50/60'
                  : 'border-slate-200 bg-slate-50/60'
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
                className="w-full rounded-md border-none bg-transparent p-2 font-mono text-[11px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
              />
            </div>

            {importErrors.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800">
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
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div className="flex-1">
                    <p className="font-semibold">检测到有效的全库备份文件</p>
                    <p className="mt-0.5 text-[11px] text-emerald-800">
                      包含 <strong>{pendingFullImport.versions.length}</strong> 个简历版本与{' '}
                      <strong>{pendingFullImport.masterLibrary.items.length}</strong> 条全局履历库记录。确认后将替换当前工作区全部数据。
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <Button variant="secondary" size="xs" onClick={handleConfirmFullRestore}>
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
                variant="secondary"
                size="sm"
                disabled={!pasteText.trim()}
                onClick={() => processRawJsonText(pasteText)}
              >
                校验并导入 JSON
              </Button>
            </div>
          </section>

          {/* Reset Blank Section */}
          <section className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
            <div className="text-[11px] text-slate-500">
              需要重新从零整理简历？可先导出 JSON 备份，再清空为空白工作区。
            </div>
            {!confirmReset ? (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => setConfirmReset(true)}
                className="text-slate-500 hover:text-rose-600"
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
