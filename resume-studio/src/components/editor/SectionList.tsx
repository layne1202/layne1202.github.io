'use client';

import React, { useEffect, useState } from 'react';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  Database,
  FolderKanban,
  GraduationCap,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  Trash2,
  Wrench,
} from 'lucide-react';
import { SectionItem } from '@/components/editor/SectionItem';
import { Button, Switch } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import {
  SECTION_TYPE_META,
  type ResumeItem,
  type ResumeSection,
  type ResumeSectionType,
} from '@/types/resume';

interface SectionListProps {
  sections: ResumeSection[];
  onOpenLibrary: (category?: ResumeSectionType) => void;
  onNotify?: (message: string) => void;
}

function getSectionIcon(type: ResumeSectionType): React.ReactNode {
  switch (type) {
    case 'education':
      return <GraduationCap className="h-4 w-4 text-blue-600" />;
    case 'experience':
      return <Briefcase className="h-4 w-4 text-emerald-600" />;
    case 'project':
      return <FolderKanban className="h-4 w-4 text-indigo-600" />;
    case 'skills':
      return <Wrench className="h-4 w-4 text-amber-600" />;
    case 'custom':
    default:
      return <Layers className="h-4 w-4 text-purple-600" />;
  }
}

interface SortableSectionCardProps {
  section: ResumeSection;
  expanded: boolean;
  isFocused: boolean;
  onToggleExpand: () => void;
  onOpenLibrary: (category?: ResumeSectionType) => void;
  onNotify?: (message: string) => void;
}

function SortableSectionCard({
  section,
  expanded,
  isFocused,
  onToggleExpand,
  onOpenLibrary,
  onNotify,
}: SortableSectionCardProps): React.ReactElement {
  const updateSectionTitle = useResumeStore((s) => s.updateSectionTitle);
  const toggleSectionEnabled = useResumeStore((s) => s.toggleSectionEnabled);
  const deleteSection = useResumeStore((s) => s.deleteSection);
  const addItem = useResumeStore((s) => s.addItem);
  const reorderItems = useResumeStore((s) => s.reorderItems);

  const [editingTitle, setEditingTitle] = useState<boolean>(false);
  const [titleDraft, setTitleDraft] = useState<string>(section.title);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);

  useEffect(() => {
    setTitleDraft(section.title);
  }, [section.title]);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });

  const itemSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleItemDragStart = (event: DragStartEvent): void => {
    setDraggingItemId(String(event.active.id));
  };

  const handleItemDragEnd = (event: DragEndEvent): void => {
    setDraggingItemId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderItems(section.id, String(active.id), String(over.id));
  };

  const commitTitle = (): void => {
    const trimmed = titleDraft.trim();
    if (trimmed) {
      updateSectionTitle(section.id, trimmed);
    } else {
      setTitleDraft(section.title);
    }
    setEditingTitle(false);
  };

  const enabledCount = section.items.filter((i) => i.enabled).length;
  const allItemsHidden = section.enabled && section.items.length > 0 && enabledCount === 0;
  const activeDraggedItem: ResumeItem | undefined = draggingItemId
    ? section.items.find((i) => i.id === draggingItemId)
    : undefined;

  return (
    <div
      id={`editor-section-${section.id}`}
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'overflow-hidden rounded-xl border transition-all',
        isDragging
          ? 'border-2 border-dashed border-blue-400 bg-blue-50/45 opacity-45 shadow-none'
          : isFocused
            ? 'border-blue-400 bg-white shadow-sm ring-2 ring-blue-500/15'
            : section.enabled
              ? 'border-slate-200 bg-white shadow-2xs'
              : 'border-dashed border-slate-300 bg-slate-50/70 opacity-75'
      )}
    >
      {/* Section Accordion Header */}
      <div
        onClick={onToggleExpand}
        className="flex cursor-pointer items-center gap-2 bg-slate-50/75 px-3 py-2.5 transition-colors hover:bg-slate-50"
      >
        <button
          type="button"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="cursor-grab rounded bg-slate-200/60 p-1 text-slate-500 transition-colors hover:bg-blue-100 hover:text-blue-700 active:cursor-grabbing"
          aria-label={`拖拽调整模块「${section.title}」顺序`}
          title="按住拖拽排序模块"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        )}

        <span className="shrink-0">{getSectionIcon(section.type)}</span>

        {/* Inline Editable Title */}
        <div className="min-w-0 flex-1" onClick={(e) => editingTitle && e.stopPropagation()}>
          {editingTitle ? (
            <div className="flex items-center gap-1">
              <input
                autoFocus
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={commitTitle}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitTitle();
                  if (e.key === 'Escape') {
                    setTitleDraft(section.title);
                    setEditingTitle(false);
                  }
                }}
                className="h-7 w-full max-w-[200px] rounded border border-blue-500 bg-white px-2 text-xs font-semibold text-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={commitTitle}
                className="cursor-pointer rounded p-1 text-blue-600 hover:bg-blue-50"
                aria-label="保存标题"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={cn(
                  'truncate text-xs font-semibold',
                  section.enabled ? 'text-slate-900' : 'text-slate-500 line-through'
                )}
              >
                {section.title}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditingTitle(true);
                }}
                className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                title="重命名模块标题"
                aria-label="重命名模块"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <span className="shrink-0 rounded-full bg-slate-200/75 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                {enabledCount}/{section.items.length}
              </span>
              {allItemsHidden && (
                <span
                  className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800"
                  title="该模块下全部条目已隐藏，画布和 PDF 导出将自动隐藏此模块标题"
                >
                  条目全隐 · 画布自动隐藏
                </span>
              )}
            </div>
          )}
        </div>

        {/* Section Right Controls */}
        <div
          className="flex shrink-0 items-center gap-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          {confirmDelete ? (
            <div className="flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px]">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="cursor-pointer rounded px-1 text-slate-600 hover:bg-white"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteSection(section.id);
                  setConfirmDelete(false);
                  onNotify?.(`已移除模块「${section.title}」（可通过撤销恢复）`);
                }}
                className="cursor-pointer rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white hover:bg-rose-700"
              >
                确认删除
              </button>
            </div>
          ) : (
            <>
              <Switch
                checked={section.enabled}
                onCheckedChange={() => toggleSectionEnabled(section.id)}
                ariaLabel={
                  section.enabled ? `隐藏模块「${section.title}」` : `显示模块「${section.title}」`
                }
              />
              <button
                type="button"
                onClick={() => {
                  if (section.items.length === 0) {
                    deleteSection(section.id);
                    onNotify?.(`已移除空模块「${section.title}」`);
                  } else {
                    setConfirmDelete(true);
                  }
                }}
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="删除模块"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Expanded Section Items */}
      {expanded && (
        <div className="space-y-2.5 border-t border-slate-100 p-3">
          <DndContext
            sensors={itemSensors}
            collisionDetection={closestCenter}
            onDragStart={handleItemDragStart}
            onDragEnd={handleItemDragEnd}
            onDragCancel={() => setDraggingItemId(null)}
          >
            <SortableContext
              items={section.items.map((i) => i.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="space-y-2">
                {section.items.map((item) => (
                  <SectionItem
                    key={item.id}
                    sectionId={section.id}
                    sectionType={section.type}
                    item={item}
                    onNotify={onNotify}
                  />
                ))}
              </div>
            </SortableContext>

            <DragOverlay dropAnimation={null}>
              {activeDraggedItem ? (
                <div className="flex items-center gap-2 rounded-lg border border-blue-500 bg-white px-3 py-2.5 shadow-2xl ring-2 ring-blue-500/20">
                  <GripVertical className="h-3.5 w-3.5 text-blue-600" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {activeDraggedItem.title.trim() || '未命名条目'}
                    </p>
                    {(activeDraggedItem.subtitle || activeDraggedItem.dateRange) && (
                      <p className="truncate text-[11px] text-slate-500">
                        {[activeDraggedItem.subtitle, activeDraggedItem.dateRange]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    )}
                  </div>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>

          {section.items.length === 0 && (
            <div className="rounded-lg border border-dashed border-slate-200 py-5 text-center text-xs text-slate-400">
              此模块暂无条目，可直接新增或从全局履历池一键勾选导入。
            </div>
          )}

          {/* Section Footer Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              variant="outline"
              size="xs"
              onClick={() => addItem(section.id)}
              className="border-dashed border-slate-300 text-slate-700 hover:border-blue-400 hover:text-blue-700"
            >
              <Plus className="h-3.5 w-3.5" />
              新增一条经历
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={() => onOpenLibrary(section.type)}
              className="text-blue-600 hover:bg-blue-50 hover:text-blue-700"
            >
              <Database className="h-3.5 w-3.5" />
              从全局履历池勾选导入
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const ADDABLE_SECTION_TYPES: ResumeSectionType[] = [
  'education',
  'experience',
  'project',
  'skills',
  'custom',
];

export function SectionList({
  sections,
  onOpenLibrary,
  onNotify,
}: SectionListProps): React.ReactElement {
  const reorderSections = useResumeStore((s) => s.reorderSections);
  const addSection = useResumeStore((s) => s.addSection);
  const toggleSectionEnabled = useResumeStore((s) => s.toggleSectionEnabled);
  const focusedSectionId = useResumeStore((s) => s.focusedSectionId);
  const setFocusedSectionId = useResumeStore((s) => s.setFocusedSectionId);

  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    sections.forEach((sec, idx) => {
      initial[sec.id] = idx < 2;
    });
    return initial;
  });

  const [draggingSectionId, setDraggingSectionId] = useState<string | null>(null);

  // When a section is focused (e.g., clicked on A4 preview or newly added), auto-expand & scroll to it
  useEffect(() => {
    if (!focusedSectionId) return;
    setExpandedMap((prev) => ({ ...prev, [focusedSectionId]: true }));
    const targetEl = document.getElementById(`editor-section-${focusedSectionId}`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [focusedSectionId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleSectionDragStart = (event: DragStartEvent): void => {
    setDraggingSectionId(String(event.active.id));
  };

  const handleSectionDragEnd = (event: DragEndEvent): void => {
    setDraggingSectionId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderSections(String(active.id), String(over.id));
  };

  const handleJumpToSection = (sectionId: string): void => {
    setFocusedSectionId(sectionId);
    setExpandedMap((prev) => ({ ...prev, [sectionId]: true }));
    const targetEl = document.getElementById(`editor-section-${sectionId}`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const activeDraggedSection = draggingSectionId
    ? sections.find((s) => s.id === draggingSectionId)
    : undefined;

  return (
    <div className="space-y-3">
      {/* Quick Module Navigation Strip */}
      <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-2xs">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-medium text-slate-700">模块导航与快速显隐（拖拽左侧手柄排序）</span>
          <span>点击圆点一键开关</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {sections.map((sec) => {
            const isFocused = focusedSectionId === sec.id;
            const visibleItems = sec.items.filter((i) => i.enabled).length;
            const actuallyRendered = sec.enabled && visibleItems > 0;
            return (
              <div
                key={sec.id}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition-all',
                  isFocused
                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                    : actuallyRendered
                      ? 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                      : 'border-dashed border-slate-200 bg-white text-slate-400'
                )}
              >
                <button
                  type="button"
                  onClick={() => toggleSectionEnabled(sec.id)}
                  title={sec.enabled ? '点击隐藏该模块' : '点击显示该模块'}
                  className={cn(
                    'h-2.5 w-2.5 cursor-pointer rounded-full transition-colors',
                    sec.enabled
                      ? visibleItems > 0
                        ? 'bg-blue-600 ring-2 ring-blue-100'
                        : 'bg-amber-400 ring-2 ring-amber-100'
                      : 'bg-slate-300 hover:bg-slate-400'
                  )}
                  aria-label={`快速切换模块「${sec.title}」显隐`}
                />
                <button
                  type="button"
                  onClick={() => handleJumpToSection(sec.id)}
                  className="max-w-[110px] cursor-pointer truncate"
                >
                  {sec.title}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Drag-and-drop Section Accordions */}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragStart={handleSectionDragStart}
        onDragEnd={handleSectionDragEnd}
        onDragCancel={() => setDraggingSectionId(null)}
      >
        <SortableContext
          items={sections.map((s) => s.id)}
          strategy={verticalListSortingStrategy}
        >
          <div className="space-y-2.5">
            {sections.map((section) => (
              <SortableSectionCard
                key={section.id}
                section={section}
                expanded={Boolean(expandedMap[section.id])}
                isFocused={focusedSectionId === section.id}
                onToggleExpand={() =>
                  setExpandedMap((prev) => ({
                    ...prev,
                    [section.id]: !prev[section.id],
                  }))
                }
                onOpenLibrary={onOpenLibrary}
                onNotify={onNotify}
              />
            ))}
          </div>
        </SortableContext>

        <DragOverlay dropAnimation={null}>
          {activeDraggedSection ? (
            <div className="flex items-center gap-2 rounded-xl border border-blue-500 bg-white px-3.5 py-2.5 shadow-2xl ring-2 ring-blue-500/20">
              <GripVertical className="h-4 w-4 text-blue-600" />
              {getSectionIcon(activeDraggedSection.type)}
              <span className="text-xs font-semibold text-slate-900">
                {activeDraggedSection.title}
              </span>
              <span className="ml-auto rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700">
                {activeDraggedSection.items.filter((i) => i.enabled).length}/
                {activeDraggedSection.items.length} 条
              </span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      {/* Add New Section Bar */}
      <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3">
        <p className="mb-2 text-[11px] font-medium text-slate-500">添加新简历模块</p>
        <div className="flex flex-wrap gap-1.5">
          {ADDABLE_SECTION_TYPES.map((type) => (
            <Button
              key={type}
              variant="outline"
              size="xs"
              onClick={() => {
                const newId = addSection(type);
                setExpandedMap((prev) => ({ ...prev, [newId]: true }));
                onNotify?.(`已添加模块「${SECTION_TYPE_META[type].defaultTitle}」`);
              }}
              className="bg-white"
            >
              <Plus className="h-3 w-3 text-blue-600" />
              {SECTION_TYPE_META[type].label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}
