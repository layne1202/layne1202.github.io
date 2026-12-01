'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Pencil,
  Plus,
  Search,
  Square,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { Button, Drawer, Input } from '@/components/ui/primitives';
import { MarkdownText } from '@/lib/markdown';
import { cn } from '@/lib/utils';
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

  // Sync category filter & clear stale selection when opening
  React.useEffect(() => {
    if (open) {
      setCategory(initialCategory);
      setSelectedIds([]);
      setConfirmDeleteId(null);
    }
  }, [open, initialCategory]);

  // Draft form state for creating / editing master record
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
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setEditingMasterBasics((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left hover:bg-slate-100/70"
          >
            <span className="flex items-center gap-2 font-semibold text-slate-800">
              {editingMasterBasics ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )}
              <UserCircle2 className="h-4 w-4 text-blue-600" />
              主库标准个人信息（新建版本默认继承）
            </span>
            <span className="text-[11px] text-slate-500">
              {masterLibrary.basics.name || '未设置'} · {masterLibrary.basics.email}
            </span>
          </button>

          {editingMasterBasics && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-slate-200 bg-white p-3.5 sm:grid-cols-2">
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

        {/* Search & Add Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索公司、项目、技能关键词或备注..."
              className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50 pr-8 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Button variant="secondary" size="sm" onClick={openCreateForm}>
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
                  'cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors',
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                )}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Batch Checkbox Selection Bar */}
        {filteredItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSelectAllFiltered}
                className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700 hover:text-slate-950"
              >
                {allFilteredSelected ? (
                  <CheckSquare className="h-3.5 w-3.5 text-blue-600" />
                ) : (
                  <Square className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>{allFilteredSelected ? '取消全选当前列表' : '全选当前筛选'}</span>
              </button>
              {selectedIds.length > 0 && (
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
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
                variant="secondary"
                size="xs"
                disabled={selectedIds.length === 0}
                onClick={handleBatchImport}
              >
                <Download className="h-3 w-3" />
                一键批量导入所选 ({selectedIds.length})
              </Button>
            </div>
          </div>
        )}

        {/* Inline Create / Edit Master Record Form */}
        {(creatingNew || editingItemId !== null) && (
          <form
            onSubmit={handleSaveMasterForm}
            className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/45 p-4"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-blue-950">
                {creatingNew ? '录入新履历到全局履历池' : '编辑全局履历库条目'}
              </span>
              <button
                type="button"
                onClick={closeForm}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">所属分类</span>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value as ResumeSectionType)}
                  className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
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
                placeholder="如：量化投递核心经历"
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
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                STAR 描述（每行一条，支持 **加粗** 与 *斜体*）
              </span>
              <textarea
                rows={4}
                value={draftBulletsText}
                onChange={(e) => setDraftBulletsText(e.target.value)}
                placeholder="每行输入一条经历要点..."
                className="w-full rounded-md border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <Input
              label="技术栈 / 关键词（逗号分隔）"
              value={draftTagsText}
              onChange={(e) => setDraftTagsText(e.target.value)}
              placeholder="Python, LightGBM, Next.js"
            />

            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="xs" onClick={closeForm}>
                取消
              </Button>
              <Button type="submit" variant="secondary" size="xs">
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
                  'rounded-xl border bg-white p-3.5 shadow-2xs transition-colors',
                  isChecked
                    ? 'border-blue-500 bg-blue-50/25 ring-1 ring-blue-500/20'
                    : 'border-slate-200 hover:border-slate-300'
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <button
                      type="button"
                      onClick={() => toggleSelectItem(item.id)}
                      className="mt-0.5 shrink-0 cursor-pointer text-slate-400 hover:text-blue-600"
                      aria-label={`勾选履历「${item.title}」`}
                    >
                      {isChecked ? (
                        <CheckSquare className="h-4 w-4 text-blue-600" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                          {SECTION_TYPE_META[item.category].label}
                        </span>
                        <h4 className="text-xs font-bold text-slate-950">{item.title}</h4>
                        {alreadyUsed && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 ring-1 ring-emerald-200">
                            <CheckCircle2 className="h-2.5 w-2.5" />
                            当前版本已采用
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {[item.subtitle, item.dateRange, item.location].filter(Boolean).join(' · ')}
                      </p>
                      {item.note && (
                        <p className="mt-1 text-[11px] text-blue-600">备注：{item.note}</p>
                      )}
                    </div>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="flex shrink-0 items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1">
                      <span className="text-[11px] font-medium text-rose-700">确认移除？</span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-white"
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
                        className="cursor-pointer rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-700"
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
                        <Download className="h-3 w-3 text-blue-600" />
                        导入当前版本
                      </Button>
                      <button
                        type="button"
                        onClick={() => openEditForm(item)}
                        className="cursor-pointer rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="编辑履历库条目"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="cursor-pointer rounded p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="删除履历库条目（不影响已导入的版本）"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {item.description.filter(Boolean).length > 0 && (
                  <ul className="mt-2 space-y-1 border-t border-slate-100 pt-2 pl-6 text-[11px] text-slate-600">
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
                        className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600"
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
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 py-10 text-center text-slate-400">
              <Database className="mb-2 h-7 w-7 opacity-40" />
              <p className="text-xs font-medium text-slate-500">没有匹配的履历库条目</p>
              <p className="mt-0.5 text-[11px]">尝试切换分类筛选，或点击「录入新履历」添加</p>
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
