'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  CopyPlus,
  Download,
  FilePlus2,
  Layers,
  Pencil,
  Plus,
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
import { selectActiveVersion, useResumeStore } from '@/stores/useResumeStore';
import type { ResumeVersion, TemplateId } from '@/types/resume';

interface VersionManagerPanelProps {
  onVersionSelected?: () => void;
  onNotify?: (message: string) => void;
}

export function VersionManagerPanel({
  onVersionSelected,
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
    <div className="space-y-3 p-4 text-xs">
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
                        <button
                          type="button"
                          onClick={() => handleExportVersionJson(ver)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-[#6E6E73] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                          title="一键导出该版本的独立 JSON 文件"
                        >
                          <Download className="h-3 w-3" />
                          <span>导出 JSON</span>
                        </button>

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

export function VersionDrawer({
  open,
  onClose,
  onNotify,
}: VersionDrawerProps): React.ReactElement {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="left"
      widthClassName="max-w-md"
      title="多版本投递管理"
      description="为科研院所、企业与海外申请维护独立版本，支持克隆当前版、单份 JSON 导出与自由切换"
    >
      <VersionManagerPanel onVersionSelected={onClose} onNotify={onNotify} />
    </Drawer>
  );
}
