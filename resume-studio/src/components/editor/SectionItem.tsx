'use client';

import React, { useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowDown,
  ArrowUp,
  Bold,
  BookMarked,
  ChevronDown,
  ChevronRight,
  Copy,
  Database,
  Eraser,
  Eye,
  EyeOff,
  GripVertical,
  Italic,
  Link2,
  Plus,
  Sparkles,
  Trash2,
  Underline,
  X,
} from 'lucide-react';
import { Button, Input, Switch } from '@/components/ui/primitives';
import { stripInlineFormatting } from '@/lib/markdown';
import { cn, createId } from '@/lib/utils';
import {
  ACTION_VERB_CATEGORIES,
  analyzeBulletQuality,
  autoBoldBulletMetrics,
} from '@/lib/writingCopilot';
import { useResumeStore } from '@/stores/useResumeStore';
import {
  SECTION_TYPE_META,
  type ResumeItem,
  type ResumeSectionType,
  type SkillBarItem,
} from '@/types/resume';

interface SectionItemProps {
  sectionId: string;
  sectionType: ResumeSectionType;
  item: ResumeItem;
  defaultExpanded?: boolean;
  onNotify?: (message: string) => void;
}

export function SectionItem({
  sectionId,
  sectionType,
  item,
  defaultExpanded = false,
  onNotify,
}: SectionItemProps): React.ReactElement {
  const updateItem = useResumeStore((s) => s.updateItem);
  const toggleItemEnabled = useResumeStore((s) => s.toggleItemEnabled);
  const duplicateItem = useResumeStore((s) => s.duplicateItem);
  const deleteItem = useResumeStore((s) => s.deleteItem);
  const addBullet = useResumeStore((s) => s.addBullet);
  const updateBullet = useResumeStore((s) => s.updateBullet);
  const removeBullet = useResumeStore((s) => s.removeBullet);
  const moveBullet = useResumeStore((s) => s.moveBullet);
  const pushVersionItemToMaster = useResumeStore((s) => s.pushVersionItemToMaster);
  const masterItems = useResumeStore((s) => s.masterLibrary.items);

  const [expanded, setExpanded] = useState<boolean>(defaultExpanded || !item.title.trim());
  const [tagDraft, setTagDraft] = useState<string>('');
  const [skillBarDraft, setSkillBarDraft] = useState<string>('');
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [verbPickerIdx, setVerbPickerIdx] = useState<number | null>(null);
  const [verbCategory, setVerbCategory] = useState<string>(ACTION_VERB_CATEGORIES[0].id);
  const bulletRefs = useRef<Array<HTMLTextAreaElement | null>>([]);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
  });

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const meta = SECTION_TYPE_META[sectionType];
  const hasLinkedMaster = Boolean(
    item.masterItemId && masterItems.some((m) => m.id === item.masterItemId)
  );
  const hasContent = Boolean(
    item.title.trim() ||
      item.subtitle?.trim() ||
      item.description.some((line) => line.trim().length > 0)
  );

  const handleWrapBulletMarker = (
    index: number,
    marker: '**' | '*' | '__' | 'link'
  ): void => {
    const el = bulletRefs.current[index];
    const current = item.description[index] ?? '';
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;

    let next: string;
    let nextSelStart: number;
    let nextSelEnd: number;

    if (marker === 'link') {
      const label = start === end ? '项目链接' : current.slice(start, end);
      const inserted = `[${label}](https://example.com)`;
      next = `${current.slice(0, start)}${inserted}${current.slice(end)}`;
      nextSelStart = start + label.length + 3;
      nextSelEnd = start + inserted.length - 1;
    } else if (start === end) {
      const placeholder =
        marker === '**' ? '关键数据/成果' : marker === '*' ? '期刊或英文术语' : '下划线重点';
      next = `${current.slice(0, start)}${marker}${placeholder}${marker}${current.slice(end)}`;
      nextSelStart = start + marker.length;
      nextSelEnd = start + marker.length + placeholder.length;
    } else {
      const selected = current.slice(start, end);
      const isAlreadyWrapped =
        selected.startsWith(marker) &&
        selected.endsWith(marker) &&
        selected.length >= marker.length * 2;
      const wrapped = isAlreadyWrapped
        ? selected.slice(marker.length, -marker.length)
        : `${marker}${selected}${marker}`;
      next = `${current.slice(0, start)}${wrapped}${current.slice(end)}`;
      nextSelStart = start;
      nextSelEnd = start + wrapped.length;
    }

    updateBullet(sectionId, item.id, index, next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextSelStart, nextSelEnd);
    });
  };

  const handleClearBulletFormatting = (index: number): void => {
    const current = item.description[index] ?? '';
    const cleaned = stripInlineFormatting(current);
    updateBullet(sectionId, item.id, index, cleaned);
    onNotify?.('已清除该分点的行内格式与多余空白');
  };

  const handleAutoBoldMetrics = (index: number): void => {
    const current = item.description[index] ?? '';
    const { next, boldedCount } = autoBoldBulletMetrics(current);
    if (boldedCount > 0) {
      updateBullet(sectionId, item.id, index, next);
      onNotify?.(`已自动标粗 ${boldedCount} 处核心量化数据`);
    } else {
      onNotify?.('未发现新的未加粗数据指标（可补充 %、排名、倍数等量化成果）');
    }
  };

  const handleInsertActionPhrase = (index: number, phrase: string): void => {
    const el = bulletRefs.current[index];
    const current = item.description[index] ?? '';
    const isSuffixPhrase = phrase.startsWith('，');

    let next: string;
    let caretPos: number;

    if (isSuffixPhrase) {
      const base = current.replace(/[。.;；\s]+$/, '');
      next = `${base}${phrase}`;
      caretPos = next.length;
    } else if (el && document.activeElement === el) {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const needsSpace = /^[A-Za-z]/.test(phrase) && end < current.length && !/^\s/.test(current.slice(end));
      const inserted = needsSpace ? `${phrase} ` : phrase;
      next = `${current.slice(0, start)}${inserted}${current.slice(end)}`;
      caretPos = start + inserted.length;
    } else {
      const needsSpace = /^[A-Za-z]/.test(phrase) && current.trim().length > 0;
      const inserted = needsSpace ? `${phrase} ` : phrase;
      next = `${inserted}${current}`;
      caretPos = inserted.length;
    }

    updateBullet(sectionId, item.id, index, next);
    window.requestAnimationFrame(() => {
      if (el) {
        el.focus();
        el.setSelectionRange(caretPos, caretPos);
      }
    });
  };

  const handleAddSkillBar = (name: string): void => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const currentBars = item.skillBars ?? [];
    if (currentBars.some((b) => b.name.toLowerCase() === trimmed.toLowerCase())) return;
    const nextBar: SkillBarItem = {
      id: createId('sb'),
      name: trimmed,
      level: 85,
      showPercent: true,
    };
    updateItem(sectionId, item.id, { skillBars: [...currentBars, nextBar] });
    setSkillBarDraft('');
  };

  const handleUpdateSkillBar = (
    barId: string,
    patch: Partial<Omit<SkillBarItem, 'id'>>
  ): void => {
    const next = (item.skillBars ?? []).map((b) => (b.id === barId ? { ...b, ...patch } : b));
    updateItem(sectionId, item.id, { skillBars: next });
  };

  const handleRemoveSkillBar = (barId: string): void => {
    updateItem(sectionId, item.id, {
      skillBars: (item.skillBars ?? []).filter((b) => b.id !== barId),
    });
  };

  const handleAddTagsFromDraft = (raw: string): void => {
    const candidates = raw
      .split(/[,，、\n]/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);
    if (candidates.length === 0) return;

    const currentTags = item.tags ?? [];
    const merged = [...currentTags];
    candidates.forEach((tag) => {
      if (!merged.includes(tag)) merged.push(tag);
    });
    updateItem(sectionId, item.id, { tags: merged });
    setTagDraft('');
  };

  const handleRemoveTag = (tagToRemove: string): void => {
    const next = (item.tags ?? []).filter((t) => t !== tagToRemove);
    updateItem(sectionId, item.id, { tags: next });
  };

  const handleAppendPresent = (): void => {
    const trimmed = item.dateRange.trim();
    if (!trimmed) {
      updateItem(sectionId, item.id, { dateRange: '2025.09 - 至今' });
      return;
    }
    if (trimmed.includes('至今')) return;
    const base = trimmed.replace(/\s*[-–—]\s*$/, '');
    updateItem(sectionId, item.id, { dateRange: `${base} - 至今` });
  };

  const handleDeleteClick = (): void => {
    if (!hasContent) {
      deleteItem(sectionId, item.id);
      return;
    }
    setConfirmDelete(true);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group/item overflow-hidden rounded-2xl border transition-all duration-150',
        isDragging
          ? 'border-2 border-dashed border-[#0071E3] bg-[#0071E3]/[0.05] opacity-50 shadow-none'
          : item.enabled
            ? 'border-black/[0.08] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-black/[0.14] hover:shadow-[0_4px_12px_-6px_rgba(15,23,42,0.09)]'
            : 'border-dashed border-black/[0.09] bg-black/[0.02] opacity-75'
      )}
    >
      {/* Item Header */}
      <div
        onClick={() => setExpanded((v) => !v)}
        className="flex cursor-pointer items-center gap-2 px-3 py-2.5"
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="cursor-grab rounded-lg bg-black/[0.04] p-1 text-[#86868B] transition-colors hover:bg-[#0071E3]/10 hover:text-[#0071E3] active:cursor-grabbing"
          aria-label="拖拽调整条目顺序"
          title="按住拖拽排序"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </button>

        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#86868B]" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-[#86868B]" />
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className={cn(
                'truncate text-xs font-semibold',
                item.enabled ? 'text-[#1D1D1F]' : 'text-[#86868B] line-through'
              )}
            >
              {item.title.trim() || '未命名条目'}
            </span>
            {!item.enabled && (
              <span className="shrink-0 rounded-full bg-black/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-[#6E6E73]">
                已隐藏
              </span>
            )}
          </div>
          {(item.subtitle || item.dateRange) && (
            <p className="truncate text-[11px] text-[#6E6E73]">
              {item.subtitle}
              {item.subtitle && item.dateRange ? ' · ' : ''}
              {item.dateRange}
            </p>
          )}
        </div>

        {/* Item Quick Controls */}
        <div
          className="flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          {confirmDelete ? (
            <div className="flex items-center gap-1 rounded-lg border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-1.5 py-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="cursor-pointer rounded px-1 text-[#515154] hover:bg-white"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteItem(sectionId, item.id);
                  setConfirmDelete(false);
                  onNotify?.(`已删除条目「${item.title || '未命名条目'}」（可撤销恢复）`);
                }}
                className="cursor-pointer rounded bg-[#FF3B30] px-1.5 py-0.5 font-semibold text-white hover:bg-[#D70015]"
              >
                确认删除
              </button>
            </div>
          ) : (
            <>
              <span
                className={cn(
                  'hidden text-[10px] sm:inline',
                  item.enabled ? 'text-[#0071E3]' : 'text-[#86868B]'
                )}
                title={item.enabled ? '当前版本展示此条目' : '当前版本隐藏此条目（不删除数据）'}
              >
                {item.enabled ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </span>
              <Switch
                checked={item.enabled}
                onCheckedChange={() => toggleItemEnabled(sectionId, item.id)}
                ariaLabel={item.enabled ? '在当前版本隐藏此条目' : '在当前版本显示此条目'}
              />

              <button
                type="button"
                onClick={() => {
                  duplicateItem(sectionId, item.id);
                  onNotify?.('已复制该条目');
                }}
                className="cursor-pointer rounded-md p-1 text-[#86868B] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                title="复制条目"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={handleDeleteClick}
                className="cursor-pointer rounded-md p-1 text-[#86868B] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                title="从当前版本删除条目"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Silky Spring-Animated Expanded Item Form */}
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]',
          expanded ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="space-y-3 border-t border-black/[0.06] bg-[#F5F5F7]/65 p-3.5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Input
                label="主标题（职位 / 学位 / 项目名）"
                value={item.title}
                onChange={(e) => updateItem(sectionId, item.id, { title: e.target.value })}
                placeholder={meta.itemTitlePlaceholder}
              />
              <Input
                label="副标题（公司 / 院校 / 课题组）"
                value={item.subtitle ?? ''}
                onChange={(e) => updateItem(sectionId, item.id, { subtitle: e.target.value })}
                placeholder={meta.subtitlePlaceholder}
              />

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[#6E6E73]">起止时间</span>
                  <button
                    type="button"
                    onClick={handleAppendPresent}
                    className="cursor-pointer text-[10.5px] font-medium text-[#0071E3] hover:underline"
                  >
                    + 至今
                  </button>
                </div>
                <input
                  value={item.dateRange}
                  onChange={(e) => updateItem(sectionId, item.id, { dateRange: e.target.value })}
                  placeholder="如：2024.09 - 至今"
                  className="h-8.5 w-full rounded-[9px] border border-black/[0.08] bg-white px-2.5 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:outline-none focus:ring-[3px] focus:ring-[#0071E3]/15"
                />
              </div>

              <Input
                label="地点（选填）"
                value={item.location ?? ''}
                onChange={(e) => updateItem(sectionId, item.id, { location: e.target.value })}
                placeholder="如：上海 / 深圳"
              />
            </div>

            {/* STAR Bullet Editor */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#515154]">
                  STAR 分点描述（支持{' '}
                  <code className="rounded bg-black/[0.06] px-1 text-[10px]">**加粗**</code> /{' '}
                  <code className="rounded bg-black/[0.06] px-1 text-[10px]">*斜体*</code>，按{' '}
                  <kbd className="rounded border border-black/[0.12] bg-white px-1 text-[10px]">⌘B</kbd>）
                </span>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => addBullet(sectionId, item.id, '')}
                  className="h-6 shrink-0 px-2 text-[11px] text-[#0071E3] hover:bg-[#0071E3]/10"
                >
                  <Plus className="h-3 w-3" />
                  新增分点
                </Button>
              </div>

              <div className="space-y-2">
                {item.description.map((bullet, idx) => {
                  const quality = analyzeBulletQuality(bullet);
                  const activeVerbCat =
                    ACTION_VERB_CATEGORIES.find((c) => c.id === verbCategory) ??
                    ACTION_VERB_CATEGORIES[0];

                  return (
                  <div
                    key={idx}
                    className="group rounded-xl border border-black/[0.08] bg-white p-2 transition-all focus-within:border-[#0071E3] focus-within:ring-[3px] focus-within:ring-[#0071E3]/15"
                  >
                    <textarea
                      ref={(el) => {
                        bulletRefs.current[idx] = el;
                      }}
                      rows={2}
                      value={bullet}
                      onChange={(e) => updateBullet(sectionId, item.id, idx, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.ctrlKey || e.metaKey) {
                          const k = e.key.toLowerCase();
                          if (k === 'b') {
                            e.preventDefault();
                            handleWrapBulletMarker(idx, '**');
                          } else if (k === 'i') {
                            e.preventDefault();
                            handleWrapBulletMarker(idx, '*');
                          } else if (k === 'u') {
                            e.preventDefault();
                            handleWrapBulletMarker(idx, '__');
                          }
                        }
                      }}
                      placeholder="用 STAR 法则量化成果，例如：重构数据流水线使耗时降低 **62%**..."
                      className="w-full resize-y border-none bg-transparent px-1.5 py-0.5 text-xs leading-relaxed text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none"
                    />
                    <div className="mt-1 flex flex-wrap items-center justify-between gap-1 border-t border-black/[0.06] px-1 pt-1">
                      <div className="flex flex-wrap items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleWrapBulletMarker(idx, '**')}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                          title="加粗选中（⌘B / Ctrl+B）"
                        >
                          <Bold className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWrapBulletMarker(idx, '*')}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                          title="斜体选中（⌘I / Ctrl+I）"
                        >
                          <Italic className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWrapBulletMarker(idx, '__')}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                          title="下划线选中（⌘U / Ctrl+U）"
                        >
                          <Underline className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleWrapBulletMarker(idx, 'link')}
                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                          title="插入链接（[文案](https://...)）"
                        >
                          <Link2 className="h-3 w-3" />
                        </button>

                        <span className="mx-0.5 h-3 w-[1px] bg-black/[0.08]" />

                        <button
                          type="button"
                          data-testid={`btn-auto-bold-metrics-${idx}`}
                          onClick={() => handleAutoBoldMetrics(idx)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-[#5E5CE6] transition-colors hover:bg-[#5E5CE6]/10"
                          title="自动识别本句中的百分比、排名、倍数、GPA/R² 等量化指标并一键加粗"
                        >
                          <Sparkles className="h-3 w-3" />
                          <span>标粗数据</span>
                        </button>

                        <button
                          type="button"
                          data-testid={`btn-toggle-verb-bank-${idx}`}
                          onClick={() => setVerbPickerIdx((prev) => (prev === idx ? null : idx))}
                          className={cn(
                            'inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium transition-colors',
                            verbPickerIdx === idx
                              ? 'bg-[#0071E3]/12 text-[#0071E3]'
                              : 'text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]'
                          )}
                          title="插入科研/量化/算法高分强动词或 STAR 量化句式"
                        >
                          <BookMarked className="h-3 w-3" />
                          <span>强动词库</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleClearBulletFormatting(idx)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                          title="清除选中文本的 Markdown 标记与多余空格"
                        >
                          <Eraser className="h-3 w-3" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {/* Real-Time STAR Writing Quality Micro-Badges */}
                        {quality.charCount > 0 && (
                          <div className="flex items-center gap-1 text-[10px]">
                            <span
                              className={cn(
                                'rounded-full px-1.5 py-0.2 font-mono',
                                quality.lengthStatus === 'long'
                                  ? 'bg-[#FF9F0A]/15 text-[#B25000]'
                                  : 'bg-black/[0.045] text-[#6E6E73]'
                              )}
                              title={
                                quality.lengthStatus === 'long'
                                  ? '单条偏长，建议精简在 2 行以内便于 HR 6 秒扫读'
                                  : '当前有效字数'
                              }
                            >
                              {quality.charCount}字
                            </span>
                            {quality.hasQuantMetric ? (
                              <span className="rounded-full bg-[#34C759]/12 px-1.5 py-0.2 font-medium text-[#1D7A36]">
                                ✓ 含数据
                              </span>
                            ) : (
                              <span
                                className="rounded-full bg-black/[0.04] px-1.5 py-0.2 text-[#86868B]"
                                title="补充百分比、耗时降幅、排名或规模数字可显著提升面试邀约率"
                              >
                                可量化
                              </span>
                            )}
                            {quality.weakVerbMatch && (
                              <button
                                type="button"
                                onClick={() => setVerbPickerIdx(idx)}
                                className="cursor-pointer rounded-full bg-[#FF9F0A]/15 px-1.5 py-0.2 font-medium text-[#B25000] hover:bg-[#FF9F0A]/25"
                                title={`「${quality.weakVerbMatch}」偏被动，点击打开强动词库替换为更具主导感的表达`}
                              >
                                换强动词
                              </button>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveBullet(sectionId, item.id, idx, idx - 1)}
                            className="cursor-pointer rounded-md p-1 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F] disabled:opacity-30"
                            title="上移分点"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === item.description.length - 1}
                            onClick={() => moveBullet(sectionId, item.id, idx, idx + 1)}
                            className="cursor-pointer rounded-md p-1 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F] disabled:opacity-30"
                            title="下移分点"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeBullet(sectionId, item.id, idx)}
                            className="cursor-pointer rounded-md p-1 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                            title="删除此分点"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Inline Curated High-Impact Action Verb & STAR Phrase Tray */}
                    {verbPickerIdx === idx && (
                      <div className="animate-mac-pop mt-2 rounded-xl border border-black/[0.07] bg-[#F5F5F7]/90 p-2.5">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {ACTION_VERB_CATEGORIES.map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setVerbCategory(cat.id)}
                                className={cn(
                                  'cursor-pointer rounded-full px-2 py-0.5 text-[10.5px] font-medium transition-colors',
                                  activeVerbCat.id === cat.id
                                    ? 'bg-[#1D1D1F] text-white'
                                    : 'bg-white text-[#515154] hover:bg-black/[0.06]'
                                )}
                              >
                                {cat.label}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            onClick={() => setVerbPickerIdx(null)}
                            className="cursor-pointer rounded p-0.5 text-[#86868B] hover:bg-black/[0.06] hover:text-[#1D1D1F]"
                            aria-label="关闭强动词库"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeVerbCat.verbs.map((phrase) => (
                            <button
                              key={phrase}
                              type="button"
                              onClick={() => handleInsertActionPhrase(idx, phrase)}
                              className="cursor-pointer rounded-lg border border-black/[0.08] bg-white px-2 py-1 text-[11px] text-[#1D1D1F] shadow-2xs transition-all hover:border-[#0071E3]/40 hover:bg-[#0071E3]/[0.06] hover:text-[#0071E3] active:scale-[0.98]"
                            >
                              + {phrase}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })}

                {item.description.length === 0 && (
                  <button
                    type="button"
                    onClick={() => addBullet(sectionId, item.id, '')}
                    className="w-full cursor-pointer rounded-xl border border-dashed border-black/[0.14] py-2.5 text-xs text-[#6E6E73] transition-colors hover:border-[#0071E3] hover:text-[#0071E3]"
                  >
                    + 添加第一条分点描述
                  </button>
                )}
              </div>
            </div>

            {/* Tech Stack / Keyword Tags */}
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                核心技术栈 / 关键词标签（按回车或逗号添加）
              </span>
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 transition-all focus-within:border-[#0071E3] focus-within:ring-[3px] focus-within:ring-[#0071E3]/15">
                {(item.tags ?? []).map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-black/[0.055] px-2.5 py-0.5 text-[11px] font-medium text-[#1D1D1F]"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="cursor-pointer rounded-full p-0.5 text-[#86868B] hover:bg-black/[0.1] hover:text-[#1D1D1F]"
                      aria-label={`移除标签 ${tag}`}
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
                <input
                  value={tagDraft}
                  onChange={(e) => setTagDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTagsFromDraft(tagDraft);
                    }
                  }}
                  onBlur={() => {
                    if (tagDraft.trim()) handleAddTagsFromDraft(tagDraft);
                  }}
                  placeholder="输入关键词回车添加..."
                  className="min-w-[110px] flex-1 bg-transparent text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none"
                />
              </div>
            </div>

            {/* Skill Proficiency Bars Builder (skills section only) */}
            {sectionType === 'skills' && (
              <div className="space-y-2 rounded-xl border border-black/[0.07] bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[#1D1D1F]">
                    可视化技能熟练度条（选填）
                  </span>
                  <span className="text-[10px] text-[#86868B]">点击常用技能芯片快速添加</span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {[
                    'Python',
                    'TypeScript',
                    'SQL',
                    'PyTorch',
                    'LightGBM',
                    'Next.js',
                    'C++',
                    'Office / Excel',
                    'LaTeX',
                    '英语 CET-6',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleAddSkillBar(preset)}
                      className="cursor-pointer rounded-full border border-black/[0.08] bg-black/[0.03] px-2.5 py-0.5 text-[10px] font-medium text-[#424245] transition-colors hover:border-[#0071E3]/35 hover:bg-[#0071E3]/[0.08] hover:text-[#0071E3]"
                    >
                      + {preset}
                    </button>
                  ))}
                </div>

                {(item.skillBars ?? []).length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {(item.skillBars ?? []).map((bar) => (
                      <div
                        key={bar.id}
                        className="flex flex-wrap items-center gap-2 rounded-lg bg-[#F5F5F7] px-2.5 py-1.5 text-[11px]"
                      >
                        <input
                          value={bar.name}
                          onChange={(e) => handleUpdateSkillBar(bar.id, { name: e.target.value })}
                          className="h-6 min-w-[90px] flex-1 rounded-md border border-black/[0.08] bg-white px-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                        <select
                          value={bar.level}
                          onChange={(e) =>
                            handleUpdateSkillBar(bar.id, { level: Number(e.target.value) })
                          }
                          className="h-6 rounded-md border border-black/[0.08] bg-white px-1.5 text-[11px] text-[#424245] focus:border-[#0071E3] focus:outline-none"
                        >
                          <option value={50}>了解 (50%)</option>
                          <option value={70}>熟悉 (70%)</option>
                          <option value={85}>熟练 (85%)</option>
                          <option value={95}>精通 (95%)</option>
                        </select>
                        <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-[#515154] select-none">
                          <input
                            type="checkbox"
                            checked={bar.showPercent !== false}
                            onChange={(e) =>
                              handleUpdateSkillBar(bar.id, { showPercent: e.target.checked })
                            }
                            className="h-3 w-3 accent-[#0071E3]"
                          />
                          <span>显示%</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleRemoveSkillBar(bar.id)}
                          className="cursor-pointer rounded p-0.5 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                          aria-label="删除技能条"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-1.5">
                  <input
                    value={skillBarDraft}
                    onChange={(e) => setSkillBarDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSkillBar(skillBarDraft);
                      }
                    }}
                    placeholder="输入自定义技能名称（如：Rust / Bloomberg）回车添加..."
                    className="h-7 flex-1 rounded-lg border border-black/[0.08] bg-black/[0.03] px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
                  />
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={!skillBarDraft.trim()}
                    onClick={() => handleAddSkillBar(skillBarDraft)}
                  >
                    + 添加技能条
                  </Button>
                </div>
              </div>
            )}

            {/* Master Library Sync Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5 text-[11px]">
              <span className="text-[#86868B]">
                {hasLinkedMaster ? '源自全局履历池（当前版本独立改写，互不污染）' : '当前版本本地条目'}
              </span>
              <div className="flex items-center gap-1.5">
                {hasLinkedMaster && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      pushVersionItemToMaster(sectionId, item.id, 'update-linked');
                      onNotify?.(`已用当前改写更新全局履历池中的「${item.title || '条目'}」`);
                    }}
                    className="h-6 px-2 text-[11px] text-[#515154]"
                  >
                    <Database className="h-3 w-3" />
                    更新主库原条目
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    pushVersionItemToMaster(sectionId, item.id, 'create');
                    onNotify?.(`已沉淀为全局履历池新条目：「${item.title || '未命名经历'}」`);
                  }}
                  className="h-6 px-2 text-[11px]"
                >
                  <Database className="h-3 w-3 text-[#0071E3]" />
                  {hasLinkedMaster ? '另存为新主库条目' : '沉淀到全局履历池'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
