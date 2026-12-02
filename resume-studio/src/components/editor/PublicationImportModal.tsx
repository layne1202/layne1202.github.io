'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  FileCode2,
  GraduationCap,
  Link2,
  Loader2,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import { MarkdownText } from '@/lib/markdown';
import {
  CITATION_STYLE_META,
  extractDoisFromText,
  fetchPublicationByDoi,
  fetchPublicationsByOrcid,
  formatPublicationBullet,
  normalizeOrcidId,
  parseBibTeX,
  SAMPLE_BIBTEX,
  type CitationStyle,
  type ParsedPublication,
} from '@/lib/publicationImporter';
import { cn } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type { ResumeVersion } from '@/types/resume';

interface PublicationImportModalProps {
  open: boolean;
  onClose: () => void;
  version: ResumeVersion;
  defaultSectionId?: string;
  onImportedSection?: (sectionId: string) => void;
  onNotify?: (message: string) => void;
}

type ImportMode = 'doi' | 'bibtex' | 'orcid';

export function PublicationImportModal({
  open,
  onClose,
  version,
  defaultSectionId,
  onImportedSection,
  onNotify,
}: PublicationImportModalProps): React.ReactElement | null {
  const importPublicationBullets = useResumeStore((s) => s.importPublicationBullets);

  const [mode, setMode] = useState<ImportMode>('doi');
  const [doiInput, setDoiInput] = useState<string>('');
  const [bibInput, setBibInput] = useState<string>('');
  const [orcidInput, setOrcidInput] = useState<string>('');

  const [highlightInput, setHighlightInput] = useState<string>(() => {
    const names = [version.basics.name.trim()].filter(Boolean);
    return names.join(', ');
  });
  const [citationStyle, setCitationStyle] = useState<CitationStyle>('compact');
  const [targetSectionId, setTargetSectionId] = useState<string>(
    defaultSectionId ||
      version.sections.find((s) => /论文|成果|科研|publication/i.test(s.title))?.id ||
      'new-custom'
  );
  const [itemTitle, setItemTitle] = useState<string>(() =>
    version.themeConfig.locale === 'en' ? 'Selected Publications' : '代表性学术论文与成果'
  );
  const [newSectionTitle, setNewSectionTitle] = useState<string>(() =>
    version.themeConfig.locale === 'en' ? 'Publications & Research' : '学术论文与科研成果'
  );

  const [loading, setLoading] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [parsedList, setParsedList] = useState<ParsedPublication[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const ownerName = version.basics.name.trim();
    if (ownerName) {
      setHighlightInput((prev) => (prev.trim() ? prev : ownerName));
    }
    const preferredSection =
      defaultSectionId ||
      version.sections.find((s) => /论文|成果|科研|publication/i.test(s.title))?.id ||
      'new-custom';
    setTargetSectionId(preferredSection);
  }, [open, version.basics.name, version.sections, defaultSectionId]);

  const highlightNames = useMemo(
    () =>
      highlightInput
        .split(/[,，;；\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    [highlightInput]
  );

  const formattedPreviews = useMemo(() => {
    let idx = 0;
    return parsedList.map((pub) => {
      const checked = selectedIds.has(pub.id);
      const line = formatPublicationBullet(pub, citationStyle, highlightNames, idx);
      if (checked) idx += 1;
      return { pub, checked, line };
    });
  }, [parsedList, selectedIds, citationStyle, highlightNames]);

  if (!open) return null;

  const setResults = (items: ParsedPublication[], note: string): void => {
    setParsedList(items);
    setSelectedIds(new Set(items.map((item) => item.id)));
    setStatusNote(note);
    setErrorMsg(null);
  };

  const handleResolveDois = async (): Promise<void> => {
    const dois = extractDoisFromText(doiInput);
    if (dois.length === 0) {
      setErrorMsg('未识别到有效 DOI（示例格式：10.1029/2024JC021456 或 10.5281/zenodo.17615657）');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setStatusNote(`正在通过 Crossref / DataCite 解析 ${dois.length} 个 DOI…`);

    const resolved: ParsedPublication[] = [];
    const failed: string[] = [];

    for (const doi of dois.slice(0, 15)) {
      const pub = await fetchPublicationByDoi(doi);
      if (pub) {
        resolved.push(pub);
      } else {
        failed.push(doi);
      }
    }

    setLoading(false);
    if (resolved.length === 0) {
      setErrorMsg(`未能解析以下 DOI：${failed.join(', ')}，请检查网络或改用 BibTeX 导入。`);
      setStatusNote(null);
      return;
    }

    const failNote = failed.length > 0 ? `（${failed.length} 条未命中）` : '';
    setResults(resolved, `成功解析 ${resolved.length} 篇学术文献/数据集${failNote}`);
  };

  const handleParseBib = (rawOverride?: string): void => {
    const text = rawOverride ?? bibInput;
    if (!text.trim()) {
      setErrorMsg('请粘贴 BibTeX 文本或上传 .bib 文件');
      return;
    }
    const items = parseBibTeX(text);
    if (items.length === 0) {
      setErrorMsg('未解析到有效的 BibTeX 条目（需包含 @article / @inproceedings 等条目与 title 字段）');
      return;
    }
    setResults(items, `本地即时解析成功，共识别 ${items.length} 条 BibTeX 文献`);
  };

  const handleFetchOrcid = async (): Promise<void> => {
    const orcid = normalizeOrcidId(orcidInput);
    if (!orcid) {
      setErrorMsg('请输入有效的 16 位 ORCID 编号（例如：0000-0002-1825-0097）');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setStatusNote(`正在连接 ORCID Public API (${orcid}) 并补全作者元数据…`);

    try {
      const items = await fetchPublicationsByOrcid(orcid);
      setLoading(false);
      if (items.length === 0) {
        setErrorMsg('该 ORCID 公开记录中未找到论文条目（请确认 ORCID 成果可见性设为公开）。');
        setStatusNote(null);
        return;
      }
      setResults(items, `已从 ORCID (${orcid}) 同步 ${items.length} 条公开学术成果`);
    } catch {
      setLoading(false);
      setErrorMsg('连接 ORCID 服务失败，请检查网络连接或改用 BibTeX / DOI 导入。');
      setStatusNote(null);
    }
  };

  const handleBibFileUpload = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setBibInput(content);
      handleParseBib(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toggleItem = (id: string): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCommitImport = (): void => {
    const selectedEntries = formattedPreviews.filter((entry) => entry.checked);
    if (selectedEntries.length === 0) {
      setErrorMsg('请至少勾选 1 条成果后再写入简历');
      return;
    }

    const years = selectedEntries
      .map((e) => Number(e.pub.year))
      .filter((y) => Number.isFinite(y) && y > 1900)
      .sort((a, b) => a - b);
    const dateRange =
      years.length >= 2
        ? `${years[0]} – ${years[years.length - 1]}`
        : years.length === 1
          ? String(years[0])
          : '';

    const bullets = selectedEntries.map((entry, idx) =>
      formatPublicationBullet(entry.pub, citationStyle, highlightNames, idx)
    );

    const destSecId = importPublicationBullets({
      targetSectionId,
      sectionTitle: newSectionTitle,
      itemTitle: itemTitle.trim() || '代表性学术论文与成果',
      subtitle: `${CITATION_STYLE_META[citationStyle].label} · 共 ${bullets.length} 篇`,
      dateRange,
      bullets,
      tags: ['Academic Publications'],
    });

    onImportedSection?.(destSecId);
    onNotify?.(`已将 ${bullets.length} 条标准格式论文写入简历`);
    onClose();
  };

  const selectedCount = selectedIds.size;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/32 p-3 backdrop-blur-[6px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="科研论文与成果智能导入"
        data-testid="publication-import-modal"
        className="animate-mac-pop flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[22px] border border-black/[0.08] bg-white shadow-[0_32px_90px_-24px_rgba(15,23,42,0.42)]"
      >
        {/* macOS Sheet Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FBFBFD] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0071E3]/10 text-[#0071E3]">
              <GraduationCap className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                科研论文 / 成果智能导入器
              </h2>
              <p className="text-[11px] text-[#86868B]">
                支持 DOI (Crossref / DataCite / Zenodo)、BibTeX 与 ORCID 自动拉取，本人姓名自动加粗、期刊自动斜体
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭论文导入弹窗"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#86868B] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="workbench-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Mode Segmented Control */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-black/[0.05] p-1">
              {(
                [
                  { id: 'doi', label: 'DOI 批量解析', icon: Link2 },
                  { id: 'bibtex', label: 'BibTeX / .bib 导入', icon: FileCode2 },
                  { id: 'orcid', label: 'ORCID 公开成果同步', icon: BookOpen },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = mode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setMode(tab.id);
                      setErrorMsg(null);
                    }}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all',
                      active
                        ? 'bg-white text-[#1D1D1F] shadow-sm'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 text-[#0071E3]" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {mode === 'bibtex' && (
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".bib,.txt"
                  onChange={handleBibFileUpload}
                  className="hidden"
                />
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  上传 .bib 文件
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    setBibInput(SAMPLE_BIBTEX);
                    handleParseBib(SAMPLE_BIBTEX);
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#0071E3]" />
                  填入示例 BibTeX
                </Button>
              </div>
            )}
          </div>

          {/* Source Input Area */}
          {mode === 'doi' && (
            <div className="space-y-2 rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-3.5">
              <label className="block text-[11px] font-medium text-[#515154]">
                输入一个或多个 DOI（每行一条，或直接粘贴包含 DOI 链接的文本；支持期刊论文与 Zenodo 数据集）
              </label>
              <textarea
                rows={3}
                value={doiInput}
                onChange={(e) => setDoiInput(e.target.value)}
                placeholder={'10.1029/2024JC021456\nhttps://doi.org/10.5281/zenodo.17615657'}
                className="w-full rounded-xl border border-black/[0.1] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] placeholder:text-[#AEAEB2] focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15 focus:outline-none"
              />
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#86868B]">
                  自动优先查询 Crossref，未命中时无缝回退至 DataCite / Zenodo 元数据接口
                </span>
                <Button
                  variant="primary"
                  size="xs"
                  disabled={loading}
                  onClick={() => void handleResolveDois()}
                >
                  {loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  解析 DOI
                </Button>
              </div>
            </div>
          )}

          {mode === 'bibtex' && (
            <div className="space-y-2 rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-3.5">
              <label className="block text-[11px] font-medium text-[#515154]">
                粘贴 Google Scholar / Zotero / Web of Science 导出的 BibTeX（纯本地离线解析，毫秒级完成）
              </label>
              <textarea
                rows={5}
                value={bibInput}
                onChange={(e) => setBibInput(e.target.value)}
                placeholder="@article{key2025, title={...}, author={...}, journal={...}, year={2025}, doi={...}}"
                className="w-full rounded-xl border border-black/[0.1] bg-white px-3 py-2 font-mono text-[11.5px] leading-relaxed text-[#1D1D1F] placeholder:text-[#AEAEB2] focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15 focus:outline-none"
              />
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => handleParseBib()}
                >
                  <FileCode2 className="h-3.5 w-3.5" />
                  解析 BibTeX 条目
                </Button>
              </div>
            </div>
          )}

          {mode === 'orcid' && (
            <div className="space-y-2 rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-3.5">
              <label className="block text-[11px] font-medium text-[#515154]">
                输入 ORCID 编号或主页链接（无需登录，通过 ORCID Public API v3 同步公开成果列表）
              </label>
              <div className="flex items-center gap-2">
                <input
                  value={orcidInput}
                  onChange={(e) => setOrcidInput(e.target.value)}
                  placeholder="0000-0002-1825-0097 或 https://orcid.org/0000-0002-1825-0097"
                  className="h-9 flex-1 rounded-xl border border-black/[0.1] bg-white px-3 font-mono text-xs text-[#1D1D1F] placeholder:text-[#AEAEB2] focus:border-[#0071E3] focus:ring-2 focus:ring-[#0071E3]/15 focus:outline-none"
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={loading}
                  onClick={() => void handleFetchOrcid()}
                >
                  {loading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BookOpen className="h-3.5 w-3.5" />
                  )}
                  拉取公开成果
                </Button>
              </div>
            </div>
          )}

          {/* Author Highlight + Citation Style Config */}
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-black/[0.07] bg-white p-3.5 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#515154]">
                自动加粗的本人作者名（支持中英文多别名，用逗号隔开）
              </label>
              <input
                value={highlightInput}
                onChange={(e) => setHighlightInput(e.target.value)}
                placeholder="如：Alex Chen, Chen A., 张三"
                className="h-8 w-full rounded-lg border border-black/[0.1] bg-[#FBFBFD] px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#515154]">
                引用排版规范
              </label>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/[0.04] p-0.5">
                {(['compact', 'apa', 'ieee', 'gbt7714'] as CitationStyle[]).map((style) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => setCitationStyle(style)}
                    title={CITATION_STYLE_META[style].shortDesc}
                    className={cn(
                      'cursor-pointer rounded-lg py-1.5 text-[11px] font-medium transition-all',
                      citationStyle === style
                        ? 'bg-white text-[#0071E3] shadow-sm'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    {CITATION_STYLE_META[style].label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Feedback banners */}
          {errorMsg && (
            <div className="rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-3.5 py-2 text-xs text-[#D70015]">
              {errorMsg}
            </div>
          )}
          {statusNote && !errorMsg && (
            <div className="rounded-xl border border-[#0071E3]/20 bg-[#0071E3]/[0.05] px-3.5 py-2 text-xs text-[#005BB5]">
              {statusNote}
            </div>
          )}

          {/* Parsed Publication Preview List */}
          {formattedPreviews.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1D1D1F]">
                  预览排版结果（已选 {selectedCount}/{formattedPreviews.length} 条）
                </span>
                <div className="flex items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set(parsedList.map((p) => p.id)))}
                    className="cursor-pointer text-[#0071E3] hover:underline"
                  >
                    全选
                  </button>
                  <span className="text-black/20">|</span>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="cursor-pointer text-[#6E6E73] hover:text-[#1D1D1F]"
                  >
                    清空
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {formattedPreviews.map(({ pub, checked, line }) => (
                  <button
                    key={pub.id}
                    type="button"
                    onClick={() => toggleItem(pub.id)}
                    className={cn(
                      'flex w-full cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-all',
                      checked
                        ? 'border-[#0071E3]/40 bg-[#0071E3]/[0.04]'
                        : 'border-black/[0.07] bg-white opacity-60 hover:opacity-90'
                    )}
                  >
                    <span
                      className={cn(
                        'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors',
                        checked
                          ? 'border-[#0071E3] bg-[#0071E3] text-white'
                          : 'border-black/25 bg-white'
                      )}
                    >
                      {checked && <Check className="h-3 w-3" strokeWidth={2.5} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs leading-relaxed text-[#1D1D1F]">
                        <MarkdownText text={line} />
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-[#86868B]">
                        <span className="rounded bg-black/[0.05] px-1.5 py-0.5 uppercase">
                          {pub.type}
                        </span>
                        {pub.year && <span>{pub.year}</span>}
                        {pub.doi && <span className="font-mono">{pub.doi}</span>}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Target Destination Controls */}
              <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#515154]">
                    写入目标模块
                  </label>
                  <select
                    value={targetSectionId}
                    onChange={(e) => setTargetSectionId(e.target.value)}
                    className="h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  >
                    <option value="new-custom">+ 新建独立论文模块</option>
                    {version.sections.map((sec) => (
                      <option key={sec.id} value={sec.id}>
                        追加到「{sec.title}」
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#515154]">
                    {targetSectionId === 'new-custom' ? '新模块名称' : '条目分组标题'}
                  </label>
                  <input
                    value={targetSectionId === 'new-custom' ? newSectionTitle : itemTitle}
                    onChange={(e) =>
                      targetSectionId === 'new-custom'
                        ? setNewSectionTitle(e.target.value)
                        : setItemTitle(e.target.value)
                    }
                    className="h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-black/[0.06] bg-[#FBFBFD] px-5 py-3">
          <span className="text-[11px] text-[#86868B]">
            导入后将自动保留 DOI 防插件屏障与 Markdown 富文本格式，支持随时 ⌘Z 撤销
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={selectedCount === 0}
              onClick={handleCommitImport}
            >
              <Check className="h-3.5 w-3.5" />
              写入简历 ({selectedCount})
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
