'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  ArchiveRestore,
  Bold,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Square,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { Button, Drawer, Input } from '@/components/ui/primitives';
import { MarkdownText } from '@/lib/markdown';
import { cn } from '@/lib/utils';
import { autoBoldBulletMetrics } from '@/lib/writingCopilot';
import { selectActiveVersion, useResumeStore } from '@/stores/useResumeStore';
import {
  SECTION_TYPE_META,
  type MasterLibraryItem,
  type ResumeSectionType,
} from '@/types/resume';

interface MasterLibraryDrawerProps {
  open: boolean;
  initialCategory?: ResumeSectionType | 'all';
  onClose: () => void;
  onNotify?: (message: string) => void;
}

const CATEGORIES: Array<{ value: ResumeSectionType | 'all'; label: string }> = [
  { value: 'all', label: '全部履历' },
  { value: 'education', label: '教育背景' },
  { value: 'experience', label: '实习/工作' },
  { value: 'project', label: '科研/项目' },
  { value: 'skills', label: '专业技能' },
  { value: 'custom', label: '成果/自定义' },
];

export function MasterLibraryDrawer({
  open,
  initialCategory = 'all',
  onClose,
  onNotify,
}: MasterLibraryDrawerProps): React.ReactElement {
  const masterLibrary = useResumeStore((s) => s.masterLibrary);
  const activeVersion = useResumeStore(selectActiveVersion);
  const pullMasterItemToVersion = useResumeStore((s) => s.pullMasterItemToVersion);
  const pullMasterItemsToVersion = useResumeStore((s) => s.pullMasterItemsToVersion);
  const syncAllActiveItemsToMaster = useResumeStore((s) => s.syncAllActiveItemsToMaster);
  const updateMasterBasics = useResumeStore((s) => s.updateMasterBasics);
  const addMasterItem = useResumeStore((s) => s.addMasterItem);
  const updateMasterItem = useResumeStore((s) => s.updateMasterItem);
  const deleteMasterItem = useResumeStore((s) => s.deleteMasterItem);

  const [category, setCategory] = useState<ResumeSectionType | 'all'>(initialCategory);
  const [query, setQuery] = useState<string>('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingMasterBasics, setEditingMasterBasics] = useState<boolean>(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [creatingNew, setCreatingNew] = useState<boolean>(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const bulletsRef = useRef<HTMLTextAreaElement | null>(null);

  React.useEffect(() => {
    if (open) {
      setCategory(initialCategory);
      setSelectedIds([]);
      setConfirmDeleteId(null);
    }
  }, [open, initialCategory]);

  const [draftCategory, setDraftCategory] = useState<ResumeSectionType>('experience');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [draftSubtitle, setDraftSubtitle] = useState<string>('');
  const [draftDate, setDraftDate] = useState<string>('');
  const [draftLocation, setDraftLocation] = useState<string>('');
  const [draftBulletsText, setDraftBulletsText] = useState<string>('');
  const [draftTagsText, setDraftTagsText] = useState<string>('');
  const [draftNote, setDraftNote] = useState<string>('');

  const usedMasterIds = useMemo(() => {
    const ids = new Set<string>();
    activeVersion.sections.forEach((sec) => {
      sec.items.forEach((item) => {
        if (item.masterItemId) ids.add(item.masterItemId);
      });
    });
    return ids;
  }, [activeVersion]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return masterLibrary.items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      const haystack = [
        item.title,
        item.subtitle ?? '',
        item.note ?? '',
        ...(item.tags ?? []),
        ...item.description,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [masterLibrary.items, category, query]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const allFilteredSelected =
    filteredItems.length > 0 && filteredItems.every((item) => selectedSet.has(item.id));

  const toggleSelectItem = (id: string): void => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
    );
  };

  const toggleSelectAllFiltered = (): void => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredItems.map((i) => i.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set(selectedIds);
      filteredItems.forEach((item) => merged.add(item.id));
      setSelectedIds(Array.from(merged));
    }
  };

  const handleBatchImport = (): void => {
    if (selectedIds.length === 0) return;
    const importedCount = pullMasterItemsToVersion(selectedIds);
    setSelectedIds([]);
    if (importedCount > 0) {
      onNotify?.(`已批量深拷贝导入 ${importedCount} 条履历到「${activeVersion.title}」`);
    }
  };

  const handleSyncActiveVersion = (): void => {
    const { added, updated } = syncAllActiveItemsToMaster();
    if (added === 0 && updated === 0) {
      onNotify?.('当前简历暂无可归档的非空经历条目');
      return;
    }
    onNotify?.(
      `已归档「${activeVersion.title}」全部经历至履历池（新增 ${added} 条，更新 ${updated} 条）`
    );
  };

  const handleBoldDraftSelection = (): void => {
    const el = bulletsRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const current = draftBulletsText;
    let next: string;
    let nextStart: number;
    let nextEnd: number;
    if (start === end) {
      const ph = '核心成果';
      next = `${current.slice(0, start)}**${ph}**${current.slice(end)}`;
      nextStart = start + 2;
      nextEnd = start + 2 + ph.length;
    } else {
      const sel = current.slice(start, end);
      const unwrapped = sel.startsWith('**') && sel.endsWith('**') && sel.length >= 4;
      const wrapped = unwrapped ? sel.slice(2, -2) : `**${sel}**`;
      next = `${current.slice(0, start)}${wrapped}${current.slice(end)}`;
      nextStart = start;
      nextEnd = start + wrapped.length;
    }
    setDraftBulletsText(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextStart, nextEnd);
    });
  };

  const handleAutoBoldDraft = (): void => {
    const lines = draftBulletsText.split('\n');
    let count = 0;
    const nextLines = lines.map((line) => {
      const res = autoBoldBulletMetrics(line);
      count += res.boldedCount;
      return res.next;
    });
    if (count > 0) {
      setDraftBulletsText(nextLines.join('\n'));
      onNotify?.(`已自动标粗 ${count} 处量化指标`);
    } else {
      onNotify?.('未发现新的未加粗量化指标');
    }
  };

  const openCreateForm = (): void => {
    setEditingItemId(null);
    setConfirmDeleteId(null);
    setDraftCategory(category === 'all' ? 'experience' : category);
    setDraftTitle('');
    setDraftSubtitle('');
    setDraftDate('');
    setDraftLocation('');
    setDraftBulletsText('');
    setDraftTagsText('');
    setDraftNote('');
    setCreatingNew(true);
  };

  const openEditForm = (item: MasterLibraryItem): void => {
    setCreatingNew(false);
    setConfirmDeleteId(null);
    setEditingItemId(item.id);
    setDraftCategory(item.category);
    setDraftTitle(item.title);
    setDraftSubtitle(item.subtitle ?? '');
    setDraftDate(item.dateRange);
    setDraftLocation(item.location ?? '');
    setDraftBulletsText(item.description.join('\n'));
    setDraftTagsText((item.tags ?? []).join(', '));
    setDraftNote(item.note ?? '');
  };

  const closeForm = (): void => {
    setCreatingNew(false);
    setEditingItemId(null);
  };

  const handleSaveMasterForm = (e: React.FormEvent): void => {
    e.preventDefault();
    const bullets = draftBulletsText
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const tags = draftTagsText
      .split(/[,，、]/)
      .map((t) => t.trim())
      .filter((t) => t.length > 0);

    if (creatingNew) {
      addMasterItem(draftCategory, {
        title: draftTitle.trim() || '新建履历条目',
        subtitle: draftSubtitle.trim() || undefined,
        dateRange: draftDate.trim(),
        location: draftLocation.trim() || undefined,
        description: bullets.length > 0 ? bullets : [''],
        tags,
        note: draftNote.trim() || undefined,
      });
      onNotify?.(`已新增履历库条目「${draftTitle.trim() || '新建履历条目'}」`);
    } else if (editingItemId) {
      updateMasterItem(editingItemId, {
        category: draftCategory,
        title: draftTitle.trim() || '未命名条目',
        subtitle: draftSubtitle.trim() || undefined,
        dateRange: draftDate.trim(),
        location: draftLocation.trim() || undefined,
        description: bullets.length > 0 ? bullets : [''],
        tags,
        note: draftNote.trim() || undefined,
      });
      onNotify?.('已保存全局履历库修改（不影响已有投递版本的独立改写）');
    }

    closeForm();
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="right"
      widthClassName="max-w-2xl"
      title="全局履历池 (Master Library)"
      description={`集中沉淀全部教育、科研、实习与项目经历；勾选后一键深拷贝导入「${activeVersion.title}」，互不污染`}
    >
      <div className="space-y-4 p-5 text-xs">
        {/* Collapsible Master Basics Card */}
        <div className="overflow-hidden rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75">
          <button
            type="button"
            onClick={() => setEditingMasterBasics((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left transition-colors hover:bg-black/[0.03]"
          >
            <span className="flex items-center gap-2 font-semibold text-[#1D1D1F]">
              {editingMasterBasics ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#86868B]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#86868B]" />
              )}
              <UserCircle2 className="h-4 w-4 text-[#0071E3]" />
              主库标准个人信息（新建版本默认继承）
            </span>
            <span className="max-w-[200px] truncate text-[11px] text-[#6E6E73]">
              {masterLibrary.basics.name || '未设置'}
              {masterLibrary.basics.email ? ` · ${masterLibrary.basics.email}` : ''}
            </span>
          </button>

          {editingMasterBasics && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-black/[0.06] bg-white p-3.5 sm:grid-cols-2">
              <Input
                label="标准姓名"
                value={masterLibrary.basics.name}
                onChange={(e) => updateMasterBasics({ name: e.target.value })}
              />
              <Input
                label="默认定位副标题"
                value={masterLibrary.basics.label}
                onChange={(e) => updateMasterBasics({ label: e.target.value })}
              />
              <Input
                label="联系电话"
                value={masterLibrary.basics.phone}
                onChange={(e) => updateMasterBasics({ phone: e.target.value })}
              />
              <Input
                label="电子邮箱"
                value={masterLibrary.basics.email}
                onChange={(e) => updateMasterBasics({ email: e.target.value })}
              />
              <Input
                label="所在城市"
                value={masterLibrary.basics.location}
                onChange={(e) => updateMasterBasics({ location: e.target.value })}
              />
              <Input
                label="个人主页"
                value={masterLibrary.basics.website ?? ''}
                onChange={(e) => updateMasterBasics({ website: e.target.value })}
              />
            </div>
          )}
        </div>

        {/* Search, Bulk Archive & Add Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索单位、项目、技能关键词或备注..."
              className="h-8.5 w-full rounded-[9px] border border-black/[0.08] bg-black/[0.03] pr-8 pl-8 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[#86868B] hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleSyncActiveVersion}
            data-testid="btn-sync-active-to-master"
            title="将当前简历的全部经历自动去重并沉淀至全局履历池，方便跨版本复用"
          >
            <ArchiveRestore className="h-3.5 w-3.5 text-[#0071E3]" />
            归档当前简历
          </Button>
          <Button variant="primary" size="sm" onClick={openCreateForm}>
            <Plus className="h-3.5 w-3.5" />
            录入新履历
          </Button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const count =
              cat.value === 'all'
                ? masterLibrary.items.length
                : masterLibrary.items.filter((i) => i.category === cat.value).length;
            const active = category === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => setCategory(cat.value)}
                className={cn(
                  'cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all duration-150',
                  active
                    ? 'border-[#1D1D1F] bg-[#1D1D1F] text-white shadow-2xs'
                    : 'border-black/[0.08] bg-white text-[#515154] hover:border-black/[0.16] hover:bg-black/[0.03]'
                )}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Batch Checkbox Selection Bar */}
        {filteredItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/[0.07] bg-[#F5F5F7]/85 px-3 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#424245] hover:text-[#1D1D1F]"
              >
                {allFilteredSelected ? (
                  <CheckSquare className="h-3.5 w-3.5 text-[#0071E3]" />
                ) : (
                  <Square className="h-3.5 w-3.5 text-[#86868B]" />
                )}
                <span>{allFilteredSelected ? '取消全选当前列表' : '全选当前筛选'}</span>
              </button>
              {selectedIds.length > 0 && (
                <span className="rounded-full bg-[#0071E3]/12 px-2 py-0.5 text-[10px] font-semibold text-[#0071E3]">
                  已勾选 {selectedIds.length} 条
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {selectedIds.length > 0 && (
                <Button variant="ghost" size="xs" onClick={() => setSelectedIds([])}>
                  清空勾选
                </Button>
              )}
              <Button
                variant="primary"
                size="xs"
                disabled={selectedIds.length === 0}
                onClick={handleBatchImport}
              >
                <Download className="h-3 w-3" />
                批量导入所选 ({selectedIds.length})
              </Button>
            </div>
          </div>
        )}

        {/* Inline Create / Edit Master Record Form */}
        {(creatingNew || editingItemId !== null) && (
          <form
            onSubmit={handleSaveMasterForm}
            className="animate-mac-pop space-y-3 rounded-2xl border border-[#0071E3]/25 bg-[#0071E3]/[0.04] p-4"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#1D1D1F]">
                {creatingNew ? '录入新履历到全局履历池' : '编辑全局履历库条目'}
              </span>
              <button
                type="button"
                onClick={closeForm}
                className="cursor-pointer rounded-md p-1 text-[#86868B] hover:bg-white hover:text-[#1D1D1F]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">所属分类</span>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value as ResumeSectionType)}
                  className="h-8.5 w-full rounded-[9px] border border-black/[0.09] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
                >
                  {(Object.keys(SECTION_TYPE_META) as ResumeSectionType[]).map((key) => (
                    <option key={key} value={key}>
                      {SECTION_TYPE_META[key].label}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label="内部备注（如适用岗位方向）"
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="如：科研院所 / 气候金融核心经历"
              />
              <Input
                label="主标题（职位 / 学位 / 项目名）"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                required
              />
              <Input
                label="副标题（公司 / 院校 / 课题组）"
                value={draftSubtitle}
                onChange={(e) => setDraftSubtitle(e.target.value)}
              />
              <Input
                label="起止时间"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                placeholder="2025.06 - 2025.09"
              />
              <Input
                label="地点"
                value={draftLocation}
                onChange={(e) => setDraftLocation(e.target.value)}
                placeholder="上海"
              />
            </div>

            <div>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-[11px] font-medium text-[#6E6E73]">
                  STAR 描述（每行一条，支持 **加粗** 与 ⌘B）
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleBoldDraftSelection}
                    className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border border-black/[0.08] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#424245] hover:bg-black/[0.03]"
                  >
                    <Bold className="h-3 w-3" />
                    <span>加粗</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAutoBoldDraft}
                    className="inline-flex cursor-pointer items-center gap-0.5 rounded-md border border-[#5E5CE6]/25 bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#5E5CE6] hover:bg-[#5E5CE6]/[0.08]"
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>标粗数据</span>
                  </button>
                </div>
              </div>
              <textarea
                ref={bulletsRef}
                rows={4}
                value={draftBulletsText}
                onChange={(e) => setDraftBulletsText(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
                    e.preventDefault();
                    handleBoldDraftSelection();
                  }
                }}
                placeholder="每行输入一条经历要点..."
                className="w-full rounded-xl border border-black/[0.09] bg-white p-2.5 text-xs leading-relaxed text-[#1D1D1F] focus:border-[#0071E3] focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
              />
            </div>

            <Input
              label="技术栈 / 关键词（逗号分隔）"
              value={draftTagsText}
              onChange={(e) => setDraftTagsText(e.target.value)}
              placeholder="Python, PyTorch, xarray, LightGBM"
            />

            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="xs" onClick={closeForm}>
                取消
              </Button>
              <Button type="submit" variant="primary" size="xs">
                保存到全局履历池
              </Button>
            </div>
          </form>
        )}

        {/* Master Items List */}
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const alreadyUsed = usedMasterIds.has(item.id);
            const isChecked = selectedSet.has(item.id);
            const isConfirmingDelete = confirmDeleteId === item.id;

            return (
              <div
                key={item.id}
                className={cn(
                  'rounded-2xl border bg-white p-3.5 transition-all duration-150',
                  isChecked
                    ? 'border-[#0071E3] bg-[#0071E3]/[0.03] ring-1 ring-[#0071E3]/20'
                    : 'border-black/[0.08] shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-black/[0.15]'
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSelectItem(item.id)}
                      className="mt-0.5 shrink-0 cursor-pointer text-[#86868B] hover:text-[#0071E3]"
                      aria-label={`勾选履历「${item.title}」`}
                    >
                      {isChecked ? (
                        <CheckSquare className="h-4 w-4 text-[#0071E3]" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[10px] font-semibold text-[#515154]">
                          {SECTION_TYPE_META[item.category].label}
                        </span>
                        <h4 className="text-xs font-semibold text-[#1D1D1F]">{item.title}</h4>
                        {alreadyUsed && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-[#34C759]/12 px-2 py-0.5 text-[10px] font-medium text-[#1D7A36]">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            当前版本已采用
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                        {[item.subtitle, item.dateRange, item.location].filter(Boolean).join(' · ')}
                      </p>
                      {item.note && (
                        <p className="mt-1 text-[11px] text-[#0071E3]">备注：{item.note}</p>
                      )}
                    </div>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="flex shrink-0 items-center gap-1 rounded-lg border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-2 py-1">
                      <span className="text-[11px] font-medium text-[#D70015]">确认移除？</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-[#515154] hover:bg-white"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deleteMasterItem(item.id);
                          setSelectedIds((prev) => prev.filter((id) => id !== item.id));
                          setConfirmDeleteId(null);
                          onNotify?.(`已从全局履历池移除「${item.title}」`);
                        }}
                        className="cursor-pointer rounded bg-[#FF3B30] px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#D70015]"
                      >
                        确认
                      </button>
                    </div>
                  ) : (
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => {
                          pullMasterItemToVersion(item.id);
                          onNotify?.(`已深拷贝导入「${item.title}」到当前版本`);
                        }}
                      >
                        <Download className="h-3 w-3 text-[#0071E3]" />
                        导入当前版
                      </Button>
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="cursor-pointer rounded-md p-1.5 text-[#86868B] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                        title="编辑履历库条目"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="cursor-pointer rounded-md p-1.5 text-[#86868B] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                        title="删除履历库条目（不影响已导入的版本）"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {item.description.filter(Boolean).length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-black/[0.05] pt-2 pl-6 text-[11px] text-[#515154]">
                    {item.description
                      .filter((line) => line.trim().length > 0)
                      .map((line, idx) => (
                        <li key={idx} className="list-disc">
                          <MarkdownText text={line} />
                        </li>
                      ))}
                  </ul>
                )}

                {item.tags && item.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1 pl-6">
                    {item.tags.map((tag, idx) => (
                      <span
                        key={`${tag}-${idx}`}
                        className="rounded-full bg-black/[0.05] px-2 py-0.5 text-[10px] font-medium text-[#515154]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {filteredItems.length === 0 && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.1] bg-black/[0.015] py-10 text-center text-[#86868B]">
              <Database className="mb-2 h-7 w-7 opacity-40" />
              <p className="text-xs font-medium text-[#515154]">
                {masterLibrary.items.length === 0 ? '全局履历池暂无沉淀经历' : '没有匹配的履历库条目'}
              </p>
              <p className="mt-1 text-[11px]">
                {masterLibrary.items.length === 0
                  ? '可一键把当前简历里的全部经历归档入库，跨版本自由复用'
                  : '尝试切换分类筛选，或点击「录入新履历」添加'}
              </p>
              {masterLibrary.items.length === 0 && (
                <Button variant="primary" size="xs" onClick={handleSyncActiveVersion} className="mt-3">
                  <ArchiveRestore className="h-3.5 w-3.5" />
                  一键归档当前简历全部经历
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
