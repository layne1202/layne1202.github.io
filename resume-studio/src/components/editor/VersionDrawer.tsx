'use client';

import React, { useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Download,
  FilePlus2,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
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
import { useResumeStore } from '@/stores/useResumeStore';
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
  const setActiveVersion = useResumeStore((s) => s.setActiveVersion);
  const createVersionFromMaster = useResumeStore((s) => s.createVersionFromMaster);
  const createBlankVersion = useResumeStore((s) => s.createBlankVersion);
  const duplicateVersion = useResumeStore((s) => s.duplicateVersion);
  const updateVersionMeta = useResumeStore((s) => s.updateVersionMeta);
  const deleteVersion = useResumeStore((s) => s.deleteVersion);

  const [creating, setCreating] = useState<boolean>(false);
  const [createSource, setCreateSource] = useState<'master' | 'blank'>('master');
  const [newTitle, setNewTitle] = useState<string>('');
  const [newCompany, setNewCompany] = useState<string>('');
  const [newRole, setNewRole] = useState<string>('');
  const [newTemplate, setNewTemplate] = useState<TemplateId>('modern');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState<string>('');
  const [editCompany, setEditCompany] = useState<string>('');
  const [editRole, setEditRole] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCreate = (e: React.FormEvent): void => {
    e.preventDefault();
    const resolvedTitle =
      newTitle.trim() ||
      [newCompany.trim(), newRole.trim()].filter(Boolean).join(' - ') ||
      '新建投递版本';

    if (createSource === 'master') {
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
    <div className="space-y-3 p-3.5 text-xs">
      {/* Top Action Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-slate-900">投递版本列表 ({versions.length})</p>
          <p className="mt-0.5 text-[11px] text-slate-500">各版本独立解耦，改写互不污染</p>
        </div>
        <Button
          variant={creating ? 'ghost' : 'secondary'}
          size="xs"
          onClick={() => {
            setConfirmDeleteId(null);
            setCreating((v) => !v);
          }}
          className="shrink-0 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          {creating ? '取消' : '新建'}
        </Button>
      </div>

      {/* Inline Create Version Form */}
      {creating && (
        <form
          onSubmit={handleCreate}
          className="space-y-2.5 rounded-xl border border-blue-200 bg-blue-50/50 p-3"
        >
          <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setCreateSource('master')}
              className={cn(
                'flex cursor-pointer items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition-colors',
                createSource === 'master'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <Sparkles className="h-3 w-3" />
              从履历池生成
            </button>
            <button
              type="button"
              onClick={() => setCreateSource('blank')}
              className={cn(
                'flex cursor-pointer items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition-colors',
                createSource === 'blank'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              )}
            >
              <FilePlus2 className="h-3 w-3" />
              空白版本
            </button>
          </div>

          <Input
            label="版本名称"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="如：中金公司 - 量化策略岗"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="目标公司（选填）"
              value={newCompany}
              onChange={(e) => setNewCompany(e.target.value)}
              placeholder="如：中金公司"
            />
            <Input
              label="目标岗位（选填）"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="如：量化策略"
            />
          </div>

          {createSource === 'master' && (
            <div>
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                初始模板（共 {TEMPLATE_CATALOG.length} 套可选）
              </span>
              <select
                value={newTemplate}
                onChange={(e) => setNewTemplate(e.target.value as TemplateId)}
                className="w-full cursor-pointer rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none"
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
            <Button type="submit" variant="secondary" size="xs">
              创建并切换
            </Button>
          </div>
        </form>
      )}

      {/* Version Cards */}
      <div className="space-y-2">
        {versions.map((ver) => {
          const isActive = ver.id === activeVersionId;
          const isEditing = editingId === ver.id;
          const isConfirmingDelete = confirmDeleteId === ver.id;
          const totalItems = ver.sections.reduce((acc, s) => acc + s.items.length, 0);
          const activeItems = ver.sections.reduce(
            (acc, s) => acc + (s.enabled ? s.items.filter((i) => i.enabled).length : 0),
            0
          );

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
                'group rounded-xl border p-2.5 transition-all',
                !isEditing && !isConfirmingDelete && 'cursor-pointer',
                isActive
                  ? 'border-blue-600 bg-blue-50/55 ring-1 ring-blue-600/20'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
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
                      label="目标公司"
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
                    <Button variant="secondary" size="xs" onClick={() => commitEdit(ver.id)}>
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
                          className="h-2.5 w-2.5 shrink-0 rounded-full ring-1 ring-black/10"
                          style={{ backgroundColor: ver.themeConfig.primaryColor }}
                        />
                        <span
                          className={cn(
                            'truncate text-xs font-semibold',
                            isActive ? 'text-blue-900' : 'text-slate-900'
                          )}
                        >
                          {ver.title}
                        </span>
                      </div>

                      {(ver.targetCompany || ver.targetRole) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px]">
                          {ver.targetCompany && (
                            <span className="inline-flex max-w-full items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                              <Building2 className="h-2.5 w-2.5 shrink-0 text-slate-400" />
                              <span className="truncate">{ver.targetCompany}</span>
                            </span>
                          )}
                          {ver.targetRole && (
                            <span className="max-w-full truncate rounded bg-blue-50 px-1.5 py-0.5 font-medium text-blue-700">
                              {ver.targetRole}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    {isActive && (
                      <span className="shrink-0 whitespace-nowrap rounded-full bg-blue-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        当前
                      </span>
                    )}
                  </div>

                  {/* Meta & Actions Row */}
                  <div className="mt-2 flex flex-col gap-1.5 border-t border-slate-200/60 pt-2 text-[10px] text-slate-500">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                          {getTemplateMeta(ver.themeConfig.templateId).name}
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap">
                          <Layers className="h-2.5 w-2.5" />
                          {activeItems}/{totalItems} 项
                        </span>
                      </div>
                      <span className="shrink-0 whitespace-nowrap text-slate-400">
                        {formatRelativeTime(ver.updatedAt)}
                      </span>
                    </div>

                    {isConfirmingDelete ? (
                      <div
                        className="flex items-center justify-between gap-1 rounded-md border border-rose-200 bg-rose-50 px-2 py-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-medium text-rose-700">确认删除此版本？</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] text-slate-600 hover:bg-white"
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
                            className="cursor-pointer rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-700"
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
                          className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                          title="一键导出该版本的独立 JSON 文件"
                        >
                          <Download className="h-3 w-3" />
                          <span>导出</span>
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
                            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                            title="深度复制为新版本（完全独立不污染原版）"
                          >
                            <Copy className="h-3 w-3" />
                            <span>复制</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(ver)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
                            title="编辑版本名称与目标岗位"
                          >
                            <Pencil className="h-3 w-3" />
                            <span>编辑</span>
                          </button>
                          <button
                            type="button"
                            disabled={versions.length <= 1}
                            onClick={() => setConfirmDeleteId(ver.id)}
                            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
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
      description="为不同公司与岗位维护独立简历版本，支持一键深度复制、单份 JSON 导出与自由切换"
    >
      <VersionManagerPanel onVersionSelected={onClose} onNotify={onNotify} />
    </Drawer>
  );
}
