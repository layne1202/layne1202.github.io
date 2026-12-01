'use client';

import React, { useEffect, useRef, useState } from 'react';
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
  horizontalListSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Database,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { BasicsForm } from '@/components/editor/BasicsForm';
import { SectionItem } from '@/components/editor/SectionItem';
import { Button, Switch } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import {
  SECTION_TYPE_META,
  type ResumeItem,
  type ResumeSection,
  type ResumeSectionType,
  type ResumeVersion,
} from '@/types/resume';

export type ActiveEditorTab = 'basics' | string; // 'basics' or sectionId

interface BottomEditorDrawerProps {
  version: ResumeVersion;
  open: boolean;
  activeTab: ActiveEditorTab;
  onToggleOpen: () => void;
  onSelectTab: (tab: ActiveEditorTab) => void;
  onOpenLibrary: (category?: ResumeSectionType) => void;
  onNotify?: (message: string) => void;
}

const ADDABLE_SECTION_TYPES: ResumeSectionType[] = [
  'education',
  'experience',
  'project',
  'skills',
  'custom',
];

interface SortableModuleTabProps {
  section: ResumeSection;
  index: number;
  totalCount: number;
  isSelected: boolean;
  isRenaming: boolean;
  renameDraft: string;
  onSelect: () => void;
  onToggleEnabled: () => void;
  onMoveOffset: (delta: -1 | 1) => void;
  onStartRename: () => void;
  onRenameChange: (val: string) => void;
  onCommitRename: () => void;
  onCancelRename: () => void;
}

function SortableModuleTab({
  section,
  index,
  totalCount,
  isSelected,
  isRenaming,
  renameDraft,
  onSelect,
  onToggleEnabled,
  onMoveOffset,
  onStartRename,
  onRenameChange,
  onCommitRename,
  onCancelRename,
}: SortableModuleTabProps): React.ReactElement {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: section.id,
  });

  const visibleCount = section.items.filter((i) => i.enabled).length;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      className={cn(
        'relative flex shrink-0 flex-col items-center px-1.5',
        isDragging && 'z-40 opacity-50'
      )}
    >
      {/* Top Micro Control Row above Tab Label */}
      <div className="mb-1 flex h-5 items-center justify-center gap-1">
        {isSelected ? (
          <>
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMoveOffset(-1)}
              className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-30"
              title="向左移动此模块（也可直接拖拽标签排序）"
              aria-label={`前移模块「${section.title}」`}
            >
              <ChevronLeft className="h-3 w-3" />
            </button>
            <Switch
              checked={section.enabled}
              onCheckedChange={onToggleEnabled}
              ariaLabel={section.enabled ? `隐藏模块「${section.title}」` : `显示模块「${section.title}」`}
            />
            <button
              type="button"
              disabled={index === totalCount - 1}
              onClick={() => onMoveOffset(1)}
              className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-blue-50 text-blue-600 transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-30"
              title="向右移动此模块（也可直接拖拽标签排序）"
              aria-label={`后移模块「${section.title}」`}
            >
              <ChevronRight className="h-3 w-3" />
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onToggleEnabled}
            title={
              section.enabled
                ? `模块「${section.title}」已展示（点击蓝点隐藏）`
                : `模块「${section.title}」已隐藏（点击灰点开启）`
            }
            aria-label={`快速切换模块「${section.title}」显隐`}
            className={cn(
              'h-2.5 w-2.5 cursor-pointer rounded-full transition-transform hover:scale-125',
              section.enabled
                ? visibleCount > 0
                  ? 'bg-blue-500'
                  : 'bg-amber-400'
                : 'bg-slate-300 hover:bg-slate-400'
            )}
          />
        )}
      </div>

      {/* Tab Title (Supports Horizontal Drag-to-Reorder + Click + Inline Rename) */}
      <div className="relative flex items-center gap-1 px-2 pb-2.5">
        {isRenaming ? (
          <div className="flex items-center gap-1">
            <input
              autoFocus
              value={renameDraft}
              onChange={(e) => onRenameChange(e.target.value)}
              onBlur={onCommitRename}
              onKeyDown={(e) => {
                if (e.key === 'Enter') onCommitRename();
                if (e.key === 'Escape') onCancelRename();
              }}
              className="h-6 w-28 rounded border border-blue-500 bg-white px-1.5 text-xs font-semibold text-slate-900 focus:outline-none"
            />
            <button
              type="button"
              onClick={onCommitRename}
              className="cursor-pointer rounded p-0.5 text-blue-600 hover:bg-blue-50"
              aria-label="保存模块名"
            >
              <Check className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              {...attributes}
              {...listeners}
              onClick={onSelect}
              title="点击编辑此模块，按住可左右拖拽调整模块顺序"
              className={cn(
                'max-w-[120px] cursor-pointer truncate text-xs transition-colors active:cursor-grabbing',
                isSelected
                  ? 'font-semibold text-blue-600'
                  : section.enabled
                    ? 'font-medium text-slate-700 hover:text-slate-950'
                    : 'font-normal text-slate-400 hover:text-slate-600'
              )}
            >
              {section.title}
            </button>
            {isSelected && (
              <button
                type="button"
                onClick={onStartRename}
                className="cursor-pointer rounded p-0.5 text-blue-500 hover:bg-blue-50"
                title="重命名模块标题"
                aria-label={`重命名模块「${section.title}」`}
              >
                <Pencil className="h-3 w-3" />
              </button>
            )}
          </>
        )}

        {isSelected && (
          <span className="absolute right-1 bottom-0 left-1 h-[2.5px] rounded-t-full bg-blue-600" />
        )}
      </div>
    </div>
  );
}

export function BottomEditorDrawer({
  version,
  open,
  activeTab,
  onToggleOpen,
  onSelectTab,
  onOpenLibrary,
  onNotify,
}: BottomEditorDrawerProps): React.ReactElement {
  const toggleSectionEnabled = useResumeStore((s) => s.toggleSectionEnabled);
  const updateSectionTitle = useResumeStore((s) => s.updateSectionTitle);
  const moveSectionByOffset = useResumeStore((s) => s.moveSectionByOffset);
  const reorderSections = useResumeStore((s) => s.reorderSections);
  const addSection = useResumeStore((s) => s.addSection);
  const deleteSection = useResumeStore((s) => s.deleteSection);
  const addItem = useResumeStore((s) => s.addItem);
  const reorderItems = useResumeStore((s) => s.reorderItems);

  const [renamingSectionId, setRenamingSectionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState<string>('');
  const [addMenuOpen, setAddMenuOpen] = useState<boolean>(false);
  const [confirmDeleteSection, setConfirmDeleteSection] = useState<boolean>(false);
  const [draggingItemId, setDraggingItemId] = useState<string | null>(null);
  const addMenuRef = useRef<HTMLDivElement | null>(null);

  const activeSection: ResumeSection | undefined =
    activeTab === 'basics'
      ? undefined
      : version.sections.find((s) => s.id === activeTab);

  useEffect(() => {
    setConfirmDeleteSection(false);
    setRenamingSectionId(null);
  }, [activeTab, version.id]);

  useEffect(() => {
    if (!addMenuOpen) return;
    const onOutside = (e: MouseEvent): void => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setAddMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [addMenuOpen]);

  // Require 8px horizontal drag distance so regular clicks select tabs cleanly without misfiring drag
  const tabSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const itemSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleTabDragEnd = (event: DragEndEvent): void => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderSections(String(active.id), String(over.id));
  };

  const handleItemDragStart = (event: DragStartEvent): void => {
    setDraggingItemId(String(event.active.id));
  };

  const handleItemDragEnd = (event: DragEndEvent): void => {
    setDraggingItemId(null);
    if (!activeSection) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    reorderItems(activeSection.id, String(active.id), String(over.id));
  };

  const startRename = (section: ResumeSection): void => {
    setRenamingSectionId(section.id);
    setRenameDraft(section.title);
  };

  const commitRename = (section: ResumeSection): void => {
    const trimmed = renameDraft.trim();
    if (trimmed) {
      updateSectionTitle(section.id, trimmed);
    }
    setRenamingSectionId(null);
  };

  const activeDraggedItem: ResumeItem | undefined =
    draggingItemId && activeSection
      ? activeSection.items.find((i) => i.id === draggingItemId)
      : undefined;

  const activeSectionEnabledCount = activeSection
    ? activeSection.items.filter((i) => i.enabled).length
    : 0;
  const activeSectionAllHidden =
    Boolean(activeSection) &&
    Boolean(activeSection?.enabled) &&
    (activeSection?.items.length ?? 0) > 0 &&
    activeSectionEnabledCount === 0;

  return (
    <div className="relative z-30 shrink-0 border-t border-slate-200 bg-white shadow-[0_-10px_28px_-12px_rgba(15,23,42,0.22)]">
      {/* Centered Semicircle Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label={open ? '收起编辑区' : '展开编辑区'}
        title={open ? '收起编辑区，完整预览 A4 简历' : '展开底部编辑区'}
        className="absolute -top-6 left-1/2 z-40 flex h-6 w-16 -translate-x-1/2 cursor-pointer items-center justify-center rounded-t-full border border-b-0 border-slate-200 bg-white text-blue-600 shadow-xs transition-colors hover:bg-blue-50"
      >
        {open ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
      </button>

      {/* Module Tab Strip Bar: Scrollable Sortable Tabs + Non-Clipped External "+ 添加模块" Menu */}
      <div className="border-b border-slate-200/90 bg-white px-2.5 sm:px-4">
        <div className="mx-auto flex max-w-6xl items-end justify-center gap-1.5 sm:gap-2">
          {/* Horizontally Scrollable Tab Track */}
          <div className="no-scrollbar flex min-w-0 flex-1 items-end justify-start gap-1 overflow-x-auto pt-2.5 sm:justify-center">
            {/* Basics Tab */}
            <button
              type="button"
              onClick={() => onSelectTab('basics')}
              className={cn(
                'relative flex shrink-0 cursor-pointer flex-col items-center px-3.5 pt-5 pb-2.5 text-xs font-medium transition-colors',
                activeTab === 'basics'
                  ? 'font-semibold text-blue-600'
                  : 'text-slate-600 hover:text-slate-950'
              )}
            >
              <span>基本信息</span>
              {activeTab === 'basics' && (
                <span className="absolute right-2 bottom-0 left-2 h-[2.5px] rounded-t-full bg-blue-600" />
              )}
            </button>

            {/* Sortable Section Tabs (supports BOTH horizontal drag AND < > arrows) */}
            <DndContext
              sensors={tabSensors}
              collisionDetection={closestCenter}
              onDragEnd={handleTabDragEnd}
            >
              <SortableContext
                items={version.sections.map((s) => s.id)}
                strategy={horizontalListSortingStrategy}
              >
                {version.sections.map((sec, idx) => (
                  <SortableModuleTab
                    key={sec.id}
                    section={sec}
                    index={idx}
                    totalCount={version.sections.length}
                    isSelected={activeTab === sec.id}
                    isRenaming={renamingSectionId === sec.id}
                    renameDraft={renameDraft}
                    onSelect={() => onSelectTab(sec.id)}
                    onToggleEnabled={() => toggleSectionEnabled(sec.id)}
                    onMoveOffset={(delta) => moveSectionByOffset(sec.id, delta)}
                    onStartRename={() => startRename(sec)}
                    onRenameChange={setRenameDraft}
                    onCommitRename={() => commitRename(sec)}
                    onCancelRename={() => setRenamingSectionId(null)}
                  />
                ))}
              </SortableContext>
            </DndContext>
          </div>

          {/* Pinned "+ 添加模块" Trigger OUTSIDE overflow-x-auto so popover is NEVER clipped */}
          <div ref={addMenuRef} className="relative shrink-0 pb-2">
            <button
              type="button"
              onClick={() => setAddMenuOpen((v) => !v)}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-[11px] font-medium transition-colors',
                addMenuOpen
                  ? 'border-blue-500 bg-blue-50 text-blue-700'
                  : 'border-slate-300 text-slate-500 hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-600'
              )}
            >
              <Plus className="h-3 w-3" />
              <span>添加模块</span>
            </button>

            {addMenuOpen && (
              <div className="absolute right-0 bottom-full z-50 mb-2.5 w-48 overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-2xl">
                <p className="px-2.5 py-1 text-[10px] font-medium text-slate-400">
                  选择新增模块类型
                </p>
                {ADDABLE_SECTION_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      const isEn = version.themeConfig.locale === 'en';
                      const defaultName = isEn
                        ? SECTION_TYPE_META[type].englishTitle
                        : SECTION_TYPE_META[type].defaultTitle;
                      const newSecId = addSection(type, defaultName);
                      setAddMenuOpen(false);
                      onSelectTab(newSecId);
                      onNotify?.(`已添加模块「${defaultName}」`);
                    }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <Plus className="h-3 w-3 text-blue-600" />
                    <span>{SECTION_TYPE_META[type].label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collapsible Single-Module Form Area */}
      {open && (
        <div className="workbench-scroll h-[320px] max-h-[46dvh] overflow-y-auto bg-white px-3.5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-h-[44vh] sm:px-5 sm:py-4">
          <div className="mx-auto max-w-5xl">
            {activeTab === 'basics' || !activeSection ? (
              <BasicsForm basics={version.basics} onNotify={onNotify} />
            ) : (
              <div className="space-y-3">
                {/* Active Section Clean Utility Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">
                      {activeSection.title}
                    </h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      展示 {activeSectionEnabledCount}/{activeSection.items.length} 条
                    </span>
                    {!activeSection.enabled && (
                      <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        此模块当前已隐藏（不参与渲染和打印）
                      </span>
                    )}
                    {activeSectionAllHidden && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        条目全隐 · 画布自动隐藏
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => onOpenLibrary(activeSection.type)}
                    >
                      <Database className="h-3.5 w-3.5 text-blue-600" />
                      从全局履历池勾选导入
                    </Button>

                    {confirmDeleteSection ? (
                      <div className="flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px]">
                        <span className="font-medium text-rose-700">删除此模块？</span>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSection(false)}
                          className="cursor-pointer rounded px-1.5 py-0.5 text-slate-600 hover:bg-white"
                        >
                          取消
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const title = activeSection.title;
                            deleteSection(activeSection.id);
                            setConfirmDeleteSection(false);
                            onSelectTab('basics');
                            onNotify?.(`已移除模块「${title}」（可通过撤销恢复）`);
                          }}
                          className="cursor-pointer rounded bg-rose-600 px-1.5 py-0.5 font-semibold text-white hover:bg-rose-700"
                        >
                          确认删除
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (activeSection.items.length === 0) {
                            const title = activeSection.title;
                            deleteSection(activeSection.id);
                            onSelectTab('basics');
                            onNotify?.(`已移除空模块「${title}」`);
                          } else {
                            setConfirmDeleteSection(true);
                          }
                        }}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="从当前版本删除此模块"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>删除模块</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Sortable Items inside Active Section */}
                <DndContext
                  sensors={itemSensors}
                  collisionDetection={closestCenter}
                  onDragStart={handleItemDragStart}
                  onDragEnd={handleItemDragEnd}
                  onDragCancel={() => setDraggingItemId(null)}
                >
                  <SortableContext
                    items={activeSection.items.map((i) => i.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-2.5">
                      {activeSection.items.map((item, idx) => (
                        <SectionItem
                          key={item.id}
                          sectionId={activeSection.id}
                          sectionType={activeSection.type}
                          item={item}
                          defaultExpanded={activeSection.items.length === 1 || idx === 0}
                          onNotify={onNotify}
                        />
                      ))}
                    </div>
                  </SortableContext>

                  <DragOverlay dropAnimation={null}>
                    {activeDraggedItem ? (
                      <div className="flex items-center gap-2 rounded-lg border border-blue-500 bg-white px-3 py-2.5 shadow-2xl ring-2 ring-blue-500/20">
                        <GripVertical className="h-3.5 w-3.5 text-blue-600" />
                        <span className="text-xs font-semibold text-slate-900">
                          {activeDraggedItem.title.trim() || '未命名条目'}
                        </span>
                      </div>
                    ) : null}
                  </DragOverlay>
                </DndContext>

                {activeSection.items.length === 0 && (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 py-8 text-center text-xs text-slate-400">
                    此模块暂无经历，点击下方「新增一条」或从全局履历池一键勾选导入。
                  </div>
                )}

                {/* Prominent Primary Add Button */}
                <div className="pt-1 pb-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => addItem(activeSection.id)}
                    className="rounded-lg bg-blue-600 px-4 hover:bg-blue-700"
                  >
                    <Plus className="h-4 w-4" />
                    新增一条 {activeSection.title}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
