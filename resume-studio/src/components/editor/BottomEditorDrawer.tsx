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
  GraduationCap,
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
  layoutMode?: 'bottom' | 'split';
  activeTab: ActiveEditorTab;
  onToggleOpen: () => void;
  onSelectTab: (tab: ActiveEditorTab) => void;
  onOpenLibrary: (category?: ResumeSectionType) => void;
  onOpenPublicationImport?: (sectionId?: string) => void;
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
      <div className="mb-1 flex h-5.5 items-center justify-center gap-1">
        {isSelected ? (
          <>
            <button
              type="button"
              disabled={index === 0}
              onClick={() => onMoveOffset(-1)}
              className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-[#0071E3]/10 text-[#0071E3] transition-colors hover:bg-[#0071E3]/20 disabled:cursor-not-allowed disabled:opacity-30"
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
              className="flex h-4 w-4 cursor-pointer items-center justify-center rounded-full bg-[#0071E3]/10 text-[#0071E3] transition-colors hover:bg-[#0071E3]/20 disabled:cursor-not-allowed disabled:opacity-30"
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
                ? `模块「${section.title}」已展示（点击绿点隐藏）`
                : `模块「${section.title}」已隐藏（点击灰点开启）`
            }
            aria-label={`快速切换模块「${section.title}」显隐`}
            className={cn(
              'h-2 w-2 cursor-pointer rounded-full transition-transform hover:scale-125',
              section.enabled
                ? visibleCount > 0
                  ? 'bg-[#34C759]'
                  : 'bg-[#FF9F0A]'
                : 'bg-black/20 hover:bg-black/35'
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
              className="h-6 w-28 rounded-md border border-[#0071E3] bg-white px-1.5 text-xs font-semibold text-[#1D1D1F] focus:ring-2 focus:ring-[#0071E3]/20 focus:outline-none"
            />
            <button
              type="button"
              onClick={onCommitRename}
              className="cursor-pointer rounded p-0.5 text-[#0071E3] hover:bg-[#0071E3]/10"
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
                  ? 'font-semibold text-[#0071E3]'
                  : section.enabled
                    ? 'font-medium text-[#424245] hover:text-[#1D1D1F]'
                    : 'font-normal text-[#86868B] hover:text-[#424245]'
              )}
            >
              {section.title}
            </button>
            {isSelected && (
              <button
                type="button"
                onClick={onStartRename}
                className="cursor-pointer rounded p-0.5 text-[#0071E3]/80 hover:bg-[#0071E3]/10 hover:text-[#0071E3]"
                title="重命名模块标题"
                aria-label={`重命名模块「${section.title}」`}
              >
                <Pencil className="h-3 w-3" />
              </button>
            )}
          </>
        )}

        {isSelected && (
          <span className="absolute right-1.5 bottom-0 left-1.5 h-[2px] rounded-full bg-[#0071E3]" />
        )}
      </div>
    </div>
  );
}

export function BottomEditorDrawer({
  version,
  open,
  layoutMode = 'bottom',
  activeTab,
  onToggleOpen,
  onSelectTab,
  onOpenLibrary,
  onOpenPublicationImport,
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
  const [drawerHeight, setDrawerHeight] = useState<number>(320);
  const [splitWidth, setSplitWidth] = useState<number>(476);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const addMenuRef = useRef<HTMLDivElement | null>(null);
  const resizeStartYRef = useRef<number>(0);
  const resizeStartHRef = useRef<number>(320);
  const resizeStartXRef = useRef<number>(0);
  const resizeStartWRef = useRef<number>(476);

  const handleResizePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!open) return;
    event.preventDefault();
    resizeStartYRef.current = event.clientY;
    resizeStartHRef.current = drawerHeight;
    setIsResizing(true);

    const handleMove = (e: PointerEvent): void => {
      const delta = resizeStartYRef.current - e.clientY;
      const maxAllowed = Math.min(540, Math.round(window.innerHeight * 0.62));
      const next = Math.max(210, Math.min(maxAllowed, resizeStartHRef.current + delta));
      setDrawerHeight(next);
    };

    const handleUp = (): void => {
      setIsResizing(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleSplitWidthPointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!open) return;
    event.preventDefault();
    resizeStartXRef.current = event.clientX;
    resizeStartWRef.current = splitWidth;
    setIsResizing(true);

    const handleMove = (e: PointerEvent): void => {
      const delta = resizeStartXRef.current - e.clientX;
      const maxAllowed = Math.min(680, Math.round(window.innerWidth * 0.54));
      const next = Math.max(360, Math.min(maxAllowed, resizeStartWRef.current + delta));
      setSplitWidth(next);
    };

    const handleUp = (): void => {
      setIsResizing(false);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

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

  const isSplit = layoutMode === 'split';

  const moduleTabStrip = (
    <div className="border-b border-black/[0.06] bg-transparent px-2.5 sm:px-4">
      <div
        className={cn(
          'mx-auto flex items-end gap-1.5 sm:gap-2',
          isSplit ? 'max-w-none justify-between' : 'max-w-6xl justify-center'
        )}
      >
        {/* Horizontally Scrollable Tab Track */}
        <div
          className={cn(
            'no-scrollbar flex min-w-0 flex-1 items-end justify-start gap-1 overflow-x-auto pt-3.5',
            !isSplit && 'sm:justify-center'
          )}
        >
          {/* Basics Tab */}
          <button
            type="button"
            onClick={() => onSelectTab('basics')}
            className={cn(
              'relative flex shrink-0 cursor-pointer flex-col items-center px-3.5 pt-5.5 pb-2.5 text-xs font-medium transition-colors',
              activeTab === 'basics'
                ? 'font-semibold text-[#0071E3]'
                : 'text-[#424245] hover:text-[#1D1D1F]'
            )}
          >
            <span>基本信息</span>
            {activeTab === 'basics' && (
              <span className="absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[#0071E3]" />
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
              'inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-all duration-150',
              addMenuOpen
                ? 'border-[#0071E3]/35 bg-[#0071E3]/10 text-[#0071E3]'
                : 'border-black/[0.1] bg-black/[0.03] text-[#424245] hover:border-[#0071E3]/35 hover:bg-[#0071E3]/[0.06] hover:text-[#0071E3]'
            )}
          >
            <Plus className="h-3 w-3" strokeWidth={2} />
            <span>{isSplit ? '添加' : '添加模块'}</span>
          </button>

          {addMenuOpen && (
            <div
              className={cn(
                'mac-popover animate-mac-pop absolute right-0 z-50 w-48 overflow-hidden rounded-2xl border border-black/[0.08] p-1.5',
                isSplit ? 'top-full mt-2' : 'bottom-full mb-2.5'
              )}
            >
              <p className="px-2.5 py-1 text-[10px] font-medium text-[#86868B]">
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
                  className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-[#1D1D1F] transition-colors hover:bg-[#0071E3]/10 hover:text-[#0071E3]"
                >
                  <Plus className="h-3 w-3 text-[#0071E3]" />
                  <span>{SECTION_TYPE_META[type].label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const editorBody = (
    <div className={cn('mx-auto', isSplit ? 'max-w-none' : 'max-w-5xl')}>
      {activeTab === 'basics' || !activeSection ? (
        <BasicsForm basics={version.basics} compact={isSplit} onNotify={onNotify} />
      ) : (
        <div className="space-y-3">
          {/* Active Section Clean Utility Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[14px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                {activeSection.title}
              </h3>
              <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 text-[11px] font-medium text-[#515154]">
                展示 {activeSectionEnabledCount}/{activeSection.items.length} 条
              </span>
              {!activeSection.enabled && (
                <span className="rounded-full bg-black/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-[#6E6E73]">
                  此模块当前已隐藏（不参与渲染和打印）
                </span>
              )}
              {activeSectionAllHidden && (
                <span className="rounded-full bg-[#FF9F0A]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#B25000]">
                  条目全隐 · 画布自动隐藏
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onOpenPublicationImport && (
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => onOpenPublicationImport(activeSection.id)}
                >
                  <GraduationCap className="h-3.5 w-3.5 text-[#0071E3]" />
                  {isSplit ? '导入论文' : '导入论文 / DOI'}
                </Button>
              )}
              <Button
                variant="outline"
                size="xs"
                onClick={() => onOpenLibrary(activeSection.type)}
              >
                <Database className="h-3.5 w-3.5 text-[#0071E3]" />
                {isSplit ? '履历池导入' : '从全局履历池勾选导入'}
              </Button>

              {confirmDeleteSection ? (
                <div className="flex items-center gap-1 rounded-lg border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-2 py-1 text-[11px]">
                  <span className="font-medium text-[#D70015]">删除此模块？</span>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSection(false)}
                    className="cursor-pointer rounded px-1.5 py-0.5 text-[#515154] hover:bg-white"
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
                    className="cursor-pointer rounded bg-[#FF3B30] px-1.5 py-0.5 font-semibold text-white hover:bg-[#D70015]"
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
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#86868B] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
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
                <div className="flex items-center gap-2 rounded-xl border border-[#0071E3] bg-white/95 px-3.5 py-2.5 shadow-2xl ring-2 ring-[#0071E3]/20 backdrop-blur-md">
                  <GripVertical className="h-3.5 w-3.5 text-[#0071E3]" />
                  <span className="text-xs font-semibold text-[#1D1D1F]">
                    {activeDraggedItem.title.trim() || '未命名条目'}
                  </span>
                </div>
              ) : null}
            </DragOverlay>
          </DndContext>

          {activeSection.items.length === 0 && (
            <div className="rounded-2xl border border-dashed border-black/[0.1] bg-black/[0.02] py-8 text-center text-xs text-[#86868B]">
              此模块暂无经历，点击下方「新增一条」或从全局履历池一键勾选导入。
            </div>
          )}

          {/* Prominent Primary Add Button */}
          <div className="pt-1 pb-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => addItem(activeSection.id)}
              className="rounded-xl px-4"
            >
              <Plus className="h-4 w-4" />
              新增一条 {activeSection.title}
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  // Desktop Split-Screen Right macOS Inspector Mode (Left: Resume Canvas, Right: Editor Panel)
  if (isSplit) {
    return (
      <aside
        data-testid="split-editor-sidebar"
        style={{ width: open ? `${splitWidth}px` : '0px' }}
        className={cn(
          'mac-drawer-surface relative z-30 flex h-full shrink-0 flex-col border-l border-black/[0.08] shadow-[-10px_0_32px_-18px_rgba(15,23,42,0.16)]',
          isResizing
            ? 'transition-none'
            : 'transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]'
        )}
      >
        {/* Left-Edge Pull-Tab Toggle (Collapse / Expand Right Inspector) */}
        <button
          type="button"
          onClick={onToggleOpen}
          aria-label={open ? '收起右侧编辑面板' : '展开右侧编辑面板'}
          title={open ? '收起右侧编辑区，全屏审阅 A4 (⌘E)' : '展开右侧编辑区 (⌘E)'}
          className="absolute top-1/2 -left-6 z-40 flex h-14 w-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded-l-xl border border-r-0 border-black/[0.12] bg-white/98 text-[#515154] shadow-[-4px_0_12px_-3px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all duration-150 hover:bg-white hover:text-[#0071E3]"
        >
          {open ? (
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.2} />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.2} />
          )}
        </button>

        {/* Left-Edge Drag Resize Handle */}
        {open && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="拖拽调整右侧编辑区宽度"
            onPointerDown={handleSplitWidthPointerDown}
            title="左右拖拽调整编辑面板宽度"
            className="group absolute top-0 bottom-0 -left-1 z-30 flex w-2.5 cursor-ew-resize items-center justify-center"
          >
            <span
              className={cn(
                'h-12 w-[3px] rounded-full transition-all duration-150',
                isResizing ? 'h-20 bg-[#0071E3]' : 'bg-transparent group-hover:bg-black/20'
              )}
            />
          </div>
        )}

        <div
          className={cn(
            'flex h-full min-h-0 flex-col overflow-hidden transition-opacity duration-200',
            open ? 'opacity-100' : 'pointer-events-none opacity-0'
          )}
        >
          {moduleTabStrip}
          <div className="workbench-scroll min-h-0 flex-1 overflow-y-auto bg-[#FBFBFD] px-4 py-4">
            {editorBody}
          </div>
        </div>
      </aside>
    );
  }

  return (
    <div className="mac-drawer-surface relative z-30 shrink-0 border-t border-black/[0.08] shadow-[0_-10px_32px_-16px_rgba(15,23,42,0.18)]">
      {/* Desktop Top-Edge Drag Resize Handle (60fps smooth height adjustment) */}
      {open && (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="拖拽调整底部编辑区高度"
          onPointerDown={handleResizePointerDown}
          title="上下拖拽调整编辑区高度"
          className="group absolute -top-1 right-0 left-0 z-30 hidden h-2.5 cursor-ns-resize items-center justify-center md:flex"
        >
          <span
            className={cn(
              'h-[3px] w-10 rounded-full transition-all duration-150',
              isResizing
                ? 'w-16 bg-[#0071E3]'
                : 'bg-transparent group-hover:bg-black/20'
            )}
          />
        </div>
      )}

      {/* Minimal macOS Frosted Pull-Tab Toggle */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label={open ? '收起编辑区' : '展开编辑区'}
        title={open ? '收起编辑区，完整预览 A4 简历 (⌘E)' : '展开底部编辑区 (⌘E)'}
        className="absolute -top-6 left-1/2 z-40 flex h-6 w-14 -translate-x-1/2 cursor-pointer items-center justify-center rounded-t-xl border border-b-0 border-black/[0.12] bg-white/98 text-[#515154] shadow-[0_-4px_12px_-3px_rgba(15,23,42,0.14)] backdrop-blur-md transition-all duration-150 hover:bg-white hover:text-[#0071E3]"
      >
        {open ? (
          <ChevronDown className="h-3.5 w-3.5" strokeWidth={2.2} />
        ) : (
          <ChevronUp className="h-3.5 w-3.5" strokeWidth={2.2} />
        )}
      </button>

      {/* Module Tab Strip Bar: Scrollable Sortable Tabs + Non-Clipped External "+ 添加模块" Menu */}
      {moduleTabStrip}

      {/* Silky Spring-Animated Collapsible Form Area */}
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] ease-[cubic-bezier(0.22,1,0.36,1)]',
          isResizing ? 'duration-0' : 'duration-300',
          open ? 'grid-rows-[1fr] opacity-100' : 'pointer-events-none grid-rows-[0fr] opacity-0'
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div
            style={{ height: `min(${drawerHeight}px, 46dvh)` }}
            className="workbench-scroll overflow-y-auto bg-[#FBFBFD] px-3.5 pt-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-4"
          >
            {editorBody}
          </div>
        </div>
      </div>
    </div>
  );
}
