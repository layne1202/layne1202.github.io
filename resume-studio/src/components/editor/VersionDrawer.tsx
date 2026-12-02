'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  Building2,
  Camera,
  Check,
  Clock,
  Copy,
  CopyPlus,
  Download,
  FilePlus2,
  GitCompareArrows,
  History,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  getTemplateMeta,
  TEMPLATE_CATALOG,
} from '@/components/templates/templateCatalog';
import { Button, Drawer, Input } from '@/components/ui/primitives';
import { createSingleVersionExport } from '@/lib/schemas';
import {
  cn,
  downloadJsonFile,
  formatRelativeTime,
  safeFileSlug,
  todayStamp,
} from '@/lib/utils';
import { diffResumeVersions } from '@/lib/versionDiff';
import {
  hydrateSnapshotVersion,
  selectActiveVersion,
  useResumeStore,
} from '@/stores/useResumeStore';
import type { ResumeVersion, TemplateId } from '@/types/resume';

interface VersionManagerPanelProps {
  onVersionSelected?: () => void;
  onQuickSnapshot?: (version: ResumeVersion) => void;
  onNotify?: (message: string) => void;
}

export function VersionManagerPanel({
  onVersionSelected,
  onQuickSnapshot,
  onNotify,
}: VersionManagerPanelProps): React.ReactElement {
  const versions = useResumeStore((s) => s.versions);
  const activeVersionId = useResumeStore((s) => s.activeVersionId);
  const activeVersion = useResumeStore(selectActiveVersion);
  const setActiveVersion = useResumeStore((s) => s.setActiveVersion);
  const createVersionFromMaster = useResumeStore((s) => s.createVersionFromMaster);
  const createBlankVersion = useResumeStore((s) => s.createBlankVersion);
  const duplicateVersion = useResumeStore((s) => s.duplicateVersion);
  const updateVersionMeta = useResumeStore((s) => s.updateVersionMeta);
  const deleteVersion = useResumeStore((s) => s.deleteVersion);

  const [creating, setCreating] = useState<boolean>(false);
  const [createSource, setCreateSource] = useState<'clone' | 'master' | 'blank'>('clone');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newCompany, setNewCompany] = useState<string>('');
  const [newRole, setNewRole] = useState<string>('');
  const [newTemplate, setNewTemplate] = useState<TemplateId>('minimal-grid');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editCompany, setEditCompany] = useState<string>('');
  const [editRole, setEditRole] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredVersions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return versions;
    return versions.filter((ver) => {
      const tpl = getTemplateMeta(ver.themeConfig.templateId).name;
      const hay = `${ver.title} ${ver.targetCompany ?? ''} ${ver.targetRole ?? ''} ${tpl}`.toLowerCase();
      return hay.includes(q);
    });
  }, [versions, searchQuery]);

  const handleCreate = (e: React.FormEvent): void => {
    e.preventDefault();
    const resolvedTitle =
      newTitle.trim() ||
      [newCompany.trim(), newRole.trim()].filter(Boolean).join(' - ') ||
      (createSource === 'clone' ? `${activeVersion.title} (定制版)` : '新建投递版本');

    if (createSource === 'clone') {
      const createdId = duplicateVersion(activeVersion.id, resolvedTitle);
      if (createdId && (newCompany.trim() || newRole.trim())) {
        updateVersionMeta(createdId, {
          targetCompany: newCompany.trim() || activeVersion.targetCompany,
          targetRole: newRole.trim() || activeVersion.targetRole,
        });
      }
      onNotify?.(`已基于当前版本深度克隆「${resolvedTitle}」`);
    } else if (createSource === 'master') {
      createVersionFromMaster({
        title: resolvedTitle,
        targetCompany: newCompany,
        targetRole: newRole,
        templateId: newTemplate,
      });
      onNotify?.(`已从全局履历池创建独立版本「${resolvedTitle}」`);
    } else {
      createBlankVersion({
        title: resolvedTitle,
        targetCompany: newCompany,
        targetRole: newRole,
      });
      onNotify?.(`已创建空白投递版本「${resolvedTitle}」`);
    }

    setNewTitle('');
    setNewCompany('');
    setNewRole('');
    setCreating(false);
    onVersionSelected?.();
  };

  const startEdit = (version: ResumeVersion): void => {
    setConfirmDeleteId(null);
    setEditingId(version.id);
    setEditTitle(version.title);
    setEditCompany(version.targetCompany ?? '');
    setEditRole(version.targetRole ?? '');
  };

  const commitEdit = (versionId: string): void => {
    updateVersionMeta(versionId, {
      title: editTitle.trim() || '未命名版本',
      targetCompany: editCompany.trim() || undefined,
      targetRole: editRole.trim() || undefined,
    });
    setEditingId(null);
    onNotify?.('已更新版本投递信息');
  };

  const handleExportVersionJson = (version: ResumeVersion): void => {
    const payload = createSingleVersionExport(version);
    const filename = `resume_${safeFileSlug(version.title)}_${todayStamp()}.json`;
    downloadJsonFile(payload, filename);
    onNotify?.(`已导出单份 JSON：「${version.title}」`);
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Top Action Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-[#1D1D1F]">投递版本列表 ({versions.length})</p>
          <p className="mt-0.5 text-[11px] text-[#6E6E73]">各版本独立解耦，模板与改写互不污染</p>
        </div>
        <Button
          variant={creating ? 'ghost' : 'primary'}
          size="xs"
          onClick={() => {
            setConfirmDeleteId(null);
            setCreating((v) => !v);
          }}
          className="shrink-0 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          {creating ? '取消' : '新建版本'}
        </Button>
      </div>

      {/* Quick Search when managing 4+ versions */}
      {versions.length >= 4 && !creating && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="快速搜索版本名、单位、岗位或模板..."
            className="h-8.5 w-full rounded-[9px] border border-black/[0.08] bg-black/[0.03] pr-8 pl-8 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[#86868B] hover:text-[#1D1D1F]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Inline Create Version Form */}
      {creating && (
        <form
          onSubmit={handleCreate}
          className="animate-mac-pop space-y-2.5 rounded-2xl border border-[#0071E3]/25 bg-[#0071E3]/[0.04] p-3.5"
        >
          <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-black/[0.06] p-0.5">
            {(
              [
                { id: 'clone', label: '克隆当前版', icon: CopyPlus },
                { id: 'master', label: '从履历池', icon: Sparkles },
                { id: 'blank', label: '空白版本', icon: FilePlus2 },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCreateSource(opt.id)}
                  className={cn(
                    'flex cursor-pointer items-center justify-center gap-1 rounded-[8px] py-1.5 text-[10.5px] font-medium transition-all duration-150',
                    createSource === opt.id
                      ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  )}
                >
                  <Icon className="h-3 w-3" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <Input
            label="版本名称"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={
              createSource === 'clone'
                ? `如：${activeVersion.title} - 科研院所版`
                : '如：科研院所 - 助理研究员'
            }
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="目标单位 / 公司"
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="如：中科院 / 国家气象中心"
            />
            <Input
              label="目标岗位"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="如：助理研究员"
            />
          </div>

          {createSource === 'master' && (
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                初始模板（共 {TEMPLATE_CATALOG.length} 套可选）
              </span>
              <select
                value={newTemplate}
                onChange={(e) => setNewTemplate(e.target.value as TemplateId)}
                className="h-8.5 w-full cursor-pointer rounded-[9px] border border-black/[0.09] bg-white px-2.5 text-xs font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
              >
                {TEMPLATE_CATALOG.map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.name} · {tpl.tags[0]}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex justify-end gap-1.5 pt-1">
            <Button variant="ghost" size="xs" onClick={() => setCreating(false)}>
              取消
            </Button>
            <Button type="submit" variant="primary" size="xs">
              创建并切换
            </Button>
          </div>
        </form>
      )}

      {/* Version Cards */}
      <div className="space-y-2">
        {filteredVersions.map((ver) => {
          const isActive = ver.id === activeVersionId;
          const isEditing = editingId === ver.id;
          const isConfirmingDelete = confirmDeleteId === ver.id;
          const totalItems = ver.sections.reduce((acc, s) => acc + s.items.length, 0);
          const activeItems = ver.sections.reduce(
            (acc, s) => acc + (s.enabled ? s.items.filter((i) => i.enabled).length : 0),
            0
          );
          const isEn = ver.themeConfig.locale === 'en';

          return (
            <div
              key={ver.id}
              onClick={() => {
                if (!isEditing && !isConfirmingDelete) {
                  setActiveVersion(ver.id);
                  onVersionSelected?.();
                }
              }}
              className={cn(
                'group rounded-2xl border p-3 transition-all duration-150',
                !isEditing && !isConfirmingDelete && 'cursor-pointer',
                isActive
                  ? 'border-[#0071E3] bg-[#0071E3]/[0.05] ring-1 ring-[#0071E3]/20'
                  : 'border-black/[0.08] bg-white hover:border-black/[0.15] hover:bg-[#F5F5F7]/50'
              )}
            >
              {isEditing ? (
                <div className="space-y-2" onClick={(e) => e.stopPropagation()}>
                  <Input
                    label="版本标题"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                  <div className="grid grid-cols-2 gap-1.5">
                    <Input
                      label="目标单位 / 公司"
                      value={editCompany}
                      onChange={(e) => setEditCompany(e.target.value)}
                    />
                    <Input
                      label="目标岗位"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value)}
                    />
                  </div>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="xs" onClick={() => setEditingId(null)}>
                      取消
                    </Button>
                    <Button variant="primary" size="xs" onClick={() => commitEdit(ver.id)}>
                      <Check className="h-3 w-3" />
                      保存
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/15"
                          style={{ backgroundColor: ver.themeConfig.primaryColor }}
                        />
                        <span
                          className={cn(
                            'truncate text-xs font-semibold',
                            isActive ? 'text-[#0071E3]' : 'text-[#1D1D1F]'
                          )}
                        >
                          {ver.title}
                        </span>
                      </div>

                      {(ver.targetCompany || ver.targetRole) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                          {ver.targetCompany && (
                            <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-black/[0.05] px-1.5 py-0.5 font-medium text-[#515154]">
                              <Building2 className="h-2.5 w-2.5 shrink-0 text-[#86868B]" />
                              <span className="truncate">{ver.targetCompany}</span>
                            </span>
                          )}
                          {ver.targetRole && (
                            <span className="max-w-full truncate rounded-md bg-[#0071E3]/[0.09] px-1.5 py-0.5 font-medium text-[#0071E3]">
                              {ver.targetRole}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {isActive && (
                      <span className="shrink-0 rounded-full bg-[#0071E3] px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-white">
                        当前
                      </span>
                    )}
                  </div>

                  {/* Meta & Actions Row */}
                  <div className="mt-2.5 flex flex-col gap-1.5 border-t border-black/[0.06] pt-2 text-[10px] text-[#6E6E73]">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <span className="shrink-0 rounded-md bg-black/[0.045] px-1.5 py-0.5 font-medium whitespace-nowrap text-[#424245]">
                          {getTemplateMeta(ver.themeConfig.templateId).name}
                        </span>
                        <span className="shrink-0 rounded-md bg-black/[0.045] px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-[#515154]">
                          {isEn ? 'EN' : '中'} · {ver.themeConfig.fontSize}px
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap">
                          <Layers className="h-2.5 w-2.5" />
                          {activeItems}/{totalItems} 项
                        </span>
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-[#86868B]">
                        {formatRelativeTime(ver.updatedAt)}
                      </span>
                    </div>

                    {isConfirmingDelete ? (
                      <div
                        className="flex items-center justify-between gap-1 rounded-lg border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-2 py-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-medium text-[#D70015]">确认删除此版本？</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] text-[#515154] hover:bg-white"
                          >
                            取消
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const ok = deleteVersion(ver.id);
                              setConfirmDeleteId(null);
                              if (ok) onNotify?.(`已删除版本「${ver.title}」（可通过撤销恢复）`);
                            }}
                            className="cursor-pointer rounded bg-[#FF3B30] px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[#D70015]"
                          >
                            确认删除
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="flex items-center justify-between gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleExportVersionJson(ver)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                            title="一键导出该版本的独立 JSON 文件"
                          >
                            <Download className="h-3 w-3" />
                            <span>JSON</span>
                          </button>
                          {onQuickSnapshot && (
                            <button
                              type="button"
                              onClick={() => onQuickSnapshot(ver)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#0071E3] transition-colors hover:bg-[#0071E3]/10"
                              title="为该版本保存一个云端里程碑快照"
                            >
                              <Camera className="h-3 w-3" />
                              <span>存快照</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              const newId = duplicateVersion(ver.id);
                              if (newId) {
                                onNotify?.(`已深度复制独立版本「${ver.title} (副本)」`);
                              }
                            }}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                            title="深度复制为新版本（完全独立不污染原版）"
                          >
                            <Copy className="h-3 w-3" />
                            <span>复制</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(ver)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                            title="编辑版本名称与目标岗位"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>编辑</span>
                          </button>
                          <button
                            type="button"
                            disabled={versions.length <= 1}
                            onClick={() => setConfirmDeleteId(ver.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#86868B] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#D70015] disabled:opacity-30"
                            title={versions.length <= 1 ? '至少保留一个简历版本' : '删除此版本'}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}

        {filteredVersions.length === 0 && (
          <div className="rounded-2xl border border-dashed border-black/[0.1] py-8 text-center text-[#86868B]">
            未找到匹配「{searchQuery}」的简历版本
          </div>
        )}
      </div>
    </div>
  );
}

interface VersionDrawerProps {
  open: boolean;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

type DrawerTab = 'versions' | 'diff' | 'snapshots';

export function VersionDrawer({
  open,
  onClose,
  onNotify,
}: VersionDrawerProps): React.ReactElement {
  const versions = useResumeStore((s) => s.versions);
  const activeVersion = useResumeStore(selectActiveVersion);
  const masterAvatar = useResumeStore((s) => s.masterLibrary.basics.avatar);
  const masterWechatQrImage = useResumeStore((s) => s.masterLibrary.basics.wechatQrImage);
  const snapshots = useResumeStore((s) => s.snapshots);
  const createSnapshot = useResumeStore((s) => s.createSnapshot);
  const restoreSnapshot = useResumeStore((s) => s.restoreSnapshot);
  const deleteSnapshot = useResumeStore((s) => s.deleteSnapshot);
  const mergeItemAcrossVersions = useResumeStore((s) => s.mergeItemAcrossVersions);

  const [tab, setTab] = useState<DrawerTab>('versions');

  // Diff selectors (prefix 'ver:' or 'snap:')
  const [leftKey, setLeftKey] = useState<string>('');
  const [rightKey, setRightKey] = useState<string>('');
  const [onlyShowChanges, setOnlyShowChanges] = useState<boolean>(true);

  // Snapshot creation form
  const [snapshotLabel, setSnapshotLabel] = useState<string>('');

  const resolvedLeftKey = leftKey || `ver:${activeVersion.id}`;
  const resolvedRightKey =
    rightKey ||
    (versions.length > 1
      ? `ver:${versions.find((v) => v.id !== activeVersion.id)?.id ?? activeVersion.id}`
      : snapshots[0]
        ? `snap:${snapshots[0].id}`
        : `ver:${activeVersion.id}`);

  const resolveVersionByKey = (
    key: string
  ): { version: ResumeVersion; isLive: boolean; label: string } | null => {
    if (key.startsWith('ver:')) {
      const id = key.slice(4);
      const found = versions.find((v) => v.id === id);
      return found ? { version: found, isLive: true, label: found.title } : null;
    }
    if (key.startsWith('snap:')) {
      const id = key.slice(5);
      const found = snapshots.find((s) => s.id === id);
      return found
        ? {
            version: hydrateSnapshotVersion(found.version, masterAvatar, masterWechatQrImage),
            isLive: false,
            label: `[快照] ${found.label}`,
          }
        : null;
    }
    return null;
  };

  const leftResolved = resolveVersionByKey(resolvedLeftKey);
  const rightResolved = resolveVersionByKey(resolvedRightKey);

  const diffReport = useMemo(() => {
    if (!leftResolved || !rightResolved) return null;
    return diffResumeVersions(leftResolved.version, rightResolved.version);
  }, [leftResolved, rightResolved]);

  const handleQuickSnapshot = (ver: ResumeVersion): void => {
    const label = `${ver.title} · ${todayStamp()}`;
    const snapId = createSnapshot(label, ver.id);
    if (snapId) {
      onNotify?.(`已保存云端快照：「${label}」`);
    }
  };

  const handleCreateCustomSnapshot = (e: React.FormEvent): void => {
    e.preventDefault();
    const label = snapshotLabel.trim() || `${activeVersion.title} · ${todayStamp()} 里程碑`;
    const snapId = createSnapshot(label, activeVersion.id);
    if (snapId) {
      setSnapshotLabel('');
      onNotify?.(`已归档云端快照：「${label}」`);
    }
  };

  const handleCompareSnapshotWithActive = (snapshotId: string): void => {
    setLeftKey(`snap:${snapshotId}`);
    setRightKey(`ver:${activeVersion.id}`);
    setTab('diff');
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="left"
      widthClassName="max-w-xl"
      title="多版本管理 · Diff 对比与云端快照"
      description="独立管理投递版本、可视化对比文本差异、一键跨版本同步条目与保存云端里程碑快照"
    >
      <div className="flex flex-col" data-testid="version-drawer-root">
        {/* Top macOS Segmented Tab Bar */}
        <div className="sticky top-0 z-10 border-b border-black/[0.06] bg-white/95 px-4 py-2.5 backdrop-blur-md">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.05] p-1">
            {(
              [
                { id: 'versions', label: `版本列表 (${versions.length})`, icon: Layers },
                { id: 'diff', label: '版本对比 (Diff)', icon: GitCompareArrows },
                { id: 'snapshots', label: `云端快照 (${snapshots.length})`, icon: History },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11.5px] font-medium transition-all',
                    active
                      ? 'bg-white text-[#0071E3] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-4">
          {tab === 'versions' && (
            <VersionManagerPanel
              onVersionSelected={onClose}
              onQuickSnapshot={handleQuickSnapshot}
              onNotify={onNotify}
            />
          )}

          {tab === 'diff' && (
            <div className="space-y-3.5 text-xs">
              {/* Selectors */}
              <div className="grid grid-cols-1 gap-2 rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
                <div>
                  <label className="mb-1 block text-[10.5px] font-medium text-[#6E6E73]">
                    基准版本 A（旧 / 左侧）
                  </label>
                  <select
                    value={resolvedLeftKey}
                    onChange={(e) => setLeftKey(e.target.value)}
                    className="h-8.5 w-full rounded-lg border border-black/[0.1] bg-white px-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  >
                    <optgroup label="当前简历版本">
                      {versions.map((v) => (
                        <option key={v.id} value={`ver:${v.id}`}>
                          {v.title}
                        </option>
                      ))}
                    </optgroup>
                    {snapshots.length > 0 && (
                      <optgroup label="云端里程碑快照">
                        {snapshots.map((s) => (
                          <option key={s.id} value={`snap:${s.id}`}>
                            [快照] {s.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const l = resolvedLeftKey;
                    const r = resolvedRightKey;
                    setLeftKey(r);
                    setRightKey(l);
                  }}
                  title="交换左右对比版本"
                  className="flex h-8.5 w-8.5 shrink-0 cursor-pointer items-center justify-center self-center rounded-lg border border-black/[0.08] bg-white text-[#515154] transition-colors hover:border-[#0071E3]/40 hover:text-[#0071E3]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </button>

                <div>
                  <label className="mb-1 block text-[10.5px] font-medium text-[#6E6E73]">
                    目标版本 B（新 / 右侧）
                  </label>
                  <select
                    value={resolvedRightKey}
                    onChange={(e) => setRightKey(e.target.value)}
                    className="h-8.5 w-full rounded-lg border border-black/[0.1] bg-white px-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  >
                    <optgroup label="当前简历版本">
                      {versions.map((v) => (
                        <option key={v.id} value={`ver:${v.id}`}>
                          {v.title}
                        </option>
                      ))}
                    </optgroup>
                    {snapshots.length > 0 && (
                      <optgroup label="云端里程碑快照">
                        {snapshots.map((s) => (
                          <option key={s.id} value={`snap:${s.id}`}>
                            [快照] {s.label}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {/* Diff Summary Bar */}
              {diffReport && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F5F5F7] px-3 py-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#34C759]/15 px-1.5 py-0.5 font-medium text-[#15803D]">
                      +{diffReport.stats.addedItems} 新增
                    </span>
                    <span className="rounded-md bg-[#FF9F0A]/15 px-1.5 py-0.5 font-medium text-[#B25000]">
                      ~{diffReport.stats.modifiedItems} 改写
                    </span>
                    <span className="rounded-md bg-[#FF3B30]/12 px-1.5 py-0.5 font-medium text-[#D70015]">
                      -{diffReport.stats.removedItems} 仅在基准
                    </span>
                    <span className="text-[#86868B]">{diffReport.stats.sameItems} 条一致</span>
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#515154]">
                    <input
                      type="checkbox"
                      checked={onlyShowChanges}
                      onChange={(e) => setOnlyShowChanges(e.target.checked)}
                      className="rounded border-black/20 accent-[#0071E3]"
                    />
                    仅看有差异项
                  </label>
                </div>
              )}

              {resolvedLeftKey === resolvedRightKey && (
                <div className="rounded-2xl border border-dashed border-black/[0.12] py-8 text-center text-[#86868B]">
                  两侧选择了相同的版本，请在上方下拉菜单中选择另一个版本或历史快照进行对比。
                </div>
              )}

              {diffReport && resolvedLeftKey !== resolvedRightKey && (
                <div className="space-y-3">
                  {/* Basics & Theme Diffs */}
                  {(diffReport.basicsDiffs.length > 0 || diffReport.themeDiffs.length > 0) && (
                    <div className="space-y-2 rounded-2xl border border-black/[0.08] bg-white p-3">
                      <p className="text-[11px] font-semibold text-[#1D1D1F]">
                        基本信息与排版参数差异
                      </p>
                      <div className="space-y-1.5">
                        {[...diffReport.basicsDiffs, ...diffReport.themeDiffs].map((d) => (
                          <div
                            key={d.field}
                            className="grid grid-cols-[72px_1fr] gap-2 rounded-lg bg-[#FBFBFD] px-2.5 py-1.5 text-[11px]"
                          >
                            <span className="font-medium text-[#6E6E73]">{d.label}</span>
                            <div className="min-w-0 space-y-0.5">
                              <p className="truncate text-[#B91C1C] line-through opacity-80">
                                {d.left || '（空）'}
                              </p>
                              <p className="truncate font-medium text-[#15803D]">
                                {d.right || '（空）'}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Section & Item Diffs */}
                  {diffReport.sectionDiffs
                    .filter((sec) => !onlyShowChanges || sec.status !== 'same')
                    .map((sec) => {
                      const visibleItems = sec.items.filter(
                        (it) => !onlyShowChanges || it.status !== 'same'
                      );
                      return (
                        <div
                          key={sec.key}
                          className="space-y-2 rounded-2xl border border-black/[0.08] bg-white p-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[#1D1D1F]">{sec.title}</span>
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10px] font-medium',
                                sec.status === 'added'
                                  ? 'bg-[#34C759]/15 text-[#15803D]'
                                  : sec.status === 'removed'
                                    ? 'bg-[#FF3B30]/12 text-[#D70015]'
                                    : sec.status === 'modified'
                                      ? 'bg-[#FF9F0A]/15 text-[#B25000]'
                                      : 'bg-black/[0.05] text-[#6E6E73]'
                              )}
                            >
                              {sec.status === 'added'
                                ? 'B 新增模块'
                                : sec.status === 'removed'
                                  ? '仅 A 包含'
                                  : sec.status === 'modified'
                                    ? '内容有变更'
                                    : '完全一致'}
                            </span>
                          </div>

                          <div className="space-y-2">
                            {visibleItems.map((it) => {
                              const canMergeLeftToRight =
                                Boolean(leftResolved?.isLive && rightResolved?.isLive) &&
                                Boolean(it.leftSectionId && it.leftItem) &&
                                it.status !== 'same';
                              const canMergeRightToLeft =
                                Boolean(leftResolved?.isLive && rightResolved?.isLive) &&
                                Boolean(it.rightSectionId && it.rightItem) &&
                                it.status !== 'same';

                              return (
                                <div
                                  key={it.key}
                                  className="rounded-xl border border-black/[0.06] bg-[#FBFBFD] p-2.5"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-[#1D1D1F]">
                                        {it.title}
                                      </p>
                                      {it.subtitle && (
                                        <p className="truncate text-[10.5px] text-[#6E6E73]">
                                          {it.subtitle}
                                        </p>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-1">
                                      {canMergeLeftToRight && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (
                                              leftResolved &&
                                              rightResolved &&
                                              it.leftSectionId &&
                                              it.leftItem
                                            ) {
                                              const ok = mergeItemAcrossVersions(
                                                leftResolved.version.id,
                                                it.leftSectionId,
                                                it.leftItem.id,
                                                rightResolved.version.id
                                              );
                                              if (ok) {
                                                onNotify?.(
                                                  `已将「${it.title}」同步到「${rightResolved.version.title}」`
                                                );
                                              }
                                            }
                                          }}
                                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-md bg-[#0071E3]/10 px-2 py-0.5 text-[10px] font-medium text-[#0071E3] hover:bg-[#0071E3]/20"
                                          title="将基准版 A 的此条目一键同步/覆盖至目标版 B"
                                        >
                                          <span>同步 A</span>
                                          <ArrowRight className="h-2.5 w-2.5" />
                                          <span>B</span>
                                        </button>
                                      )}
                                      {canMergeRightToLeft && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            if (
                                              leftResolved &&
                                              rightResolved &&
                                              it.rightSectionId &&
                                              it.rightItem
                                            ) {
                                              const ok = mergeItemAcrossVersions(
                                                rightResolved.version.id,
                                                it.rightSectionId,
                                                it.rightItem.id,
                                                leftResolved.version.id
                                              );
                                              if (ok) {
                                                onNotify?.(
                                                  `已将「${it.title}」同步到「${leftResolved.version.title}」`
                                                );
                                              }
                                            }
                                          }}
                                          className="inline-flex cursor-pointer items-center gap-0.5 rounded-md bg-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#424245] hover:bg-black/[0.12]"
                                          title="将目标版 B 的此条目一键同步/覆盖至基准版 A"
                                        >
                                          <span>同步 B → A</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>

                                  {/* Inline Word-Level Bullet Diffs */}
                                  <div className="mt-2 space-y-1 text-[11px] leading-relaxed">
                                    {it.bulletDiffs
                                      .filter((b) => !onlyShowChanges || b.status !== 'same')
                                      .map((b, bIdx) => (
                                        <div
                                          key={bIdx}
                                          className={cn(
                                            'rounded-md px-2 py-1',
                                            b.status === 'added' && 'bg-[#34C759]/10 text-[#14532D]',
                                            b.status === 'removed' &&
                                              'bg-[#FF3B30]/10 text-[#991B1B] line-through',
                                            b.status === 'modified' && 'bg-white ring-1 ring-black/[0.05]',
                                            b.status === 'same' && 'text-[#6E6E73]'
                                          )}
                                        >
                                          {b.status === 'added' && `+ ${b.rightText}`}
                                          {b.status === 'removed' && `- ${b.leftText}`}
                                          {b.status === 'same' && b.leftText}
                                          {b.status === 'modified' &&
                                            b.chunks?.map((c, cIdx) => (
                                              <span
                                                key={cIdx}
                                                className={cn(
                                                  c.kind === 'add' &&
                                                    'rounded bg-[#34C759]/20 px-0.5 font-medium text-[#14532D]',
                                                  c.kind === 'del' &&
                                                    'rounded bg-[#FF3B30]/15 px-0.5 text-[#B91C1C] line-through'
                                                )}
                                              >
                                                {c.text}
                                              </span>
                                            ))}
                                        </div>
                                      ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                  {diffReport.basicsDiffs.length === 0 &&
                    diffReport.themeDiffs.length === 0 &&
                    diffReport.sectionDiffs.every((s) => s.status === 'same') && (
                      <div className="rounded-2xl border border-[#34C759]/25 bg-[#34C759]/[0.06] py-6 text-center font-medium text-[#15803D]">
                        这两个版本的正文内容与样式完全一致
                      </div>
                    )}
                </div>
              )}
            </div>
          )}

          {tab === 'snapshots' && (
            <div className="space-y-3.5 text-xs">
              {/* Save Snapshot Form */}
              <form
                onSubmit={handleCreateCustomSnapshot}
                className="space-y-2 rounded-2xl border border-[#0071E3]/25 bg-[#0071E3]/[0.04] p-3.5"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1D1F]">
                  <Bookmark className="h-3.5 w-3.5 text-[#0071E3]" />
                  <span>为当前版本「{activeVersion.title}」创建云端里程碑快照</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    value={snapshotLabel}
                    onChange={(e) => setSnapshotLabel(e.target.value)}
                    placeholder={`如：${todayStamp()} 投递定稿 / 导师批改前备份`}
                    className="h-8.5 flex-1 rounded-lg border border-black/[0.1] bg-white px-2.5 text-xs text-[#1D1D1F] placeholder:text-[#AEAEB2] focus:border-[#0071E3] focus:outline-none"
                  />
                  <Button type="submit" variant="primary" size="xs">
                    <Camera className="h-3.5 w-3.5" />
                    保存快照
                  </Button>
                </div>
                <p className="text-[10.5px] text-[#6E6E73]">
                  快照自动去重证件照数据并随云端工作区持久同步（最多保留最近 25 个里程碑）
                </p>
              </form>

              {/* Snapshot List */}
              {snapshots.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-black/[0.12] bg-[#FBFBFD] px-5 py-10 text-center text-[#86868B]">
                  <History className="mx-auto mb-2 h-6 w-6 opacity-45" />
                  <p className="font-medium text-[#515154]">尚未创建云端里程碑快照</p>
                  <p className="mt-1 text-[11px]">
                    每次大幅改稿或正式投递前存一个快照，随时可做 Diff 对比或一键回滚。
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {snapshots.map((snap) => {
                    const tplName = getTemplateMeta(snap.version.themeConfig.templateId).name;
                    const itemCount = snap.version.sections.reduce(
                      (acc, s) => acc + s.items.length,
                      0
                    );
                    return (
                      <div
                        key={snap.id}
                        data-testid={`snapshot-card-${snap.id}`}
                        className="rounded-2xl border border-black/[0.08] bg-white p-3 transition-all hover:border-black/[0.15]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[#1D1D1F]">{snap.label}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#6E6E73]">
                              <span className="rounded bg-black/[0.05] px-1.5 py-0.5">
                                {snap.versionTitle}
                              </span>
                              <span className="rounded bg-black/[0.05] px-1.5 py-0.5">
                                {tplName}
                              </span>
                              <span>{itemCount} 条经历</span>
                              <span className="inline-flex items-center gap-0.5 text-[#86868B]">
                                <Clock className="h-2.5 w-2.5" />
                                {formatRelativeTime(snap.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between border-t border-black/[0.06] pt-2">
                          <button
                            type="button"
                            onClick={() => handleCompareSnapshotWithActive(snap.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/10"
                          >
                            <GitCompareArrows className="h-3 w-3" />
                            与当前版本对比
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                const ok = restoreSnapshot(snap.id);
                                if (ok) {
                                  onNotify?.(`已一键恢复快照：「${snap.label}」（可 ⌘Z 撤销）`);
                                  onClose();
                                }
                              }}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[#0071E3] px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-[#005BB5]"
                            >
                              <RotateCcw className="h-3 w-3" />
                              一键恢复
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                deleteSnapshot(snap.id);
                                onNotify?.(`已删除快照「${snap.label}」`);
                              }}
                              title="删除快照"
                              className="cursor-pointer rounded-md p-1 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
