'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  Columns3,
  FileText,
  List,
  MapPin,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Button, Drawer, Input } from '@/components/ui/primitives';
import { cn, formatRelativeTime } from '@/lib/utils';
import { selectActiveVersion, useResumeStore } from '@/stores/useResumeStore';
import {
  APPLICATION_STATUS_META,
  type ApplicationStatus,
  type JobApplicationRecord,
} from '@/types/resume';

export interface ApplicationDraftSeed {
  company?: string;
  role?: string;
  jdText?: string;
  matchScore?: number;
  versionId?: string;
  versionTitle?: string;
  seq: number;
}

interface ApplicationTrackerDrawerProps {
  open: boolean;
  onClose: () => void;
  draftSeed?: ApplicationDraftSeed | null;
  onJumpToVersion?: (versionId: string) => void;
  onOpenAiPrep?: (jdText: string) => void;
  onNotify?: (message: string) => void;
}

const STATUS_ORDER: ApplicationStatus[] = [
  'wishlist',
  'applied',
  'screening',
  'interview',
  'offer',
  'archived',
];

function todayDateInput(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function ApplicationTrackerDrawer({
  open,
  onClose,
  draftSeed,
  onJumpToVersion,
  onOpenAiPrep,
  onNotify,
}: ApplicationTrackerDrawerProps): React.ReactElement {
  const applications = useResumeStore((s) => s.applications);
  const versions = useResumeStore((s) => s.versions);
  const activeVersion = useResumeStore(selectActiveVersion);
  const addApplication = useResumeStore((s) => s.addApplication);
  const updateApplication = useResumeStore((s) => s.updateApplication);
  const deleteApplication = useResumeStore((s) => s.deleteApplication);

  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'all'>('all');

  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [company, setCompany] = useState<string>('');
  const [role, setRole] = useState<string>('');
  const [status, setStatus] = useState<ApplicationStatus>('applied');
  const [versionId, setVersionId] = useState<string>(activeVersion.id);
  const [appliedAt, setAppliedAt] = useState<string>(todayDateInput());
  const [deadline, setDeadline] = useState<string>('');
  const [location, setLocation] = useState<string>('');
  const [compensation, setCompensation] = useState<string>('');
  const [jdText, setJdText] = useState<string>('');
  const [matchScore, setMatchScore] = useState<number | undefined>(undefined);
  const [notes, setNotes] = useState<string>('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Pre-fill form when launched from JD Match Drawer
  useEffect(() => {
    if (!draftSeed || !open) return;
    setEditingId(null);
    setCompany(draftSeed.company ?? '');
    setRole(draftSeed.role ?? '');
    setStatus('applied');
    setVersionId(draftSeed.versionId ?? activeVersion.id);
    setAppliedAt(todayDateInput());
    setDeadline('');
    setLocation('');
    setCompensation('');
    setJdText(draftSeed.jdText ?? '');
    setMatchScore(draftSeed.matchScore);
    setNotes('');
    setFormOpen(true);
  }, [draftSeed, open, activeVersion.id]);

  const stats = useMemo(() => {
    const total = applications.length;
    const active = applications.filter(
      (a) => a.status === 'applied' || a.status === 'screening' || a.status === 'interview'
    ).length;
    const interviewing = applications.filter((a) => a.status === 'interview').length;
    const offers = applications.filter((a) => a.status === 'offer').length;
    return { total, active, interviewing, offers };
  }, [applications]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (!q) return true;
      const hay = `${app.company} ${app.role} ${app.location ?? ''} ${app.versionTitle ?? ''} ${app.notes ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [applications, searchQuery, statusFilter]);

  const resetForm = (): void => {
    setEditingId(null);
    setCompany('');
    setRole('');
    setStatus('applied');
    setVersionId(activeVersion.id);
    setAppliedAt(todayDateInput());
    setDeadline('');
    setLocation('');
    setCompensation('');
    setJdText('');
    setMatchScore(undefined);
    setNotes('');
    setFormOpen(false);
  };

  const startCreate = (): void => {
    setEditingId(null);
    setCompany(activeVersion.targetCompany ?? '');
    setRole(activeVersion.targetRole ?? '');
    setStatus('applied');
    setVersionId(activeVersion.id);
    setAppliedAt(todayDateInput());
    setDeadline('');
    setLocation('');
    setCompensation('');
    setJdText('');
    setMatchScore(undefined);
    setNotes('');
    setFormOpen(true);
  };

  const startEdit = (app: JobApplicationRecord): void => {
    setEditingId(app.id);
    setCompany(app.company);
    setRole(app.role);
    setStatus(app.status);
    setVersionId(app.versionId || activeVersion.id);
    setAppliedAt(app.appliedAt ?? '');
    setDeadline(app.deadline ?? '');
    setLocation(app.location ?? '');
    setCompensation(app.compensation ?? '');
    setJdText(app.jdText ?? '');
    setMatchScore(app.matchScore);
    setNotes(app.notes ?? '');
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    const cleanCompany = company.trim() || '未命名单位';
    const cleanRole = role.trim() || '目标岗位';
    const boundVersion = versions.find((v) => v.id === versionId);

    const payload: Omit<JobApplicationRecord, 'id' | 'updatedAt'> = {
      company: cleanCompany,
      role: cleanRole,
      status,
      versionId: boundVersion?.id,
      versionTitle: boundVersion?.title,
      appliedAt: appliedAt.trim() || undefined,
      deadline: deadline.trim() || undefined,
      location: location.trim() || undefined,
      compensation: compensation.trim() || undefined,
      jdText: jdText.trim() || undefined,
      matchScore,
      notes: notes.trim() || undefined,
    };

    if (editingId) {
      updateApplication(editingId, payload);
      onNotify?.(`已更新投递记录：「${cleanCompany} · ${cleanRole}」`);
    } else {
      addApplication(payload);
      onNotify?.(`已记录投递：「${cleanCompany} · ${cleanRole}」`);
    }
    resetForm();
  };

  const renderCard = (app: JobApplicationRecord, compact = false): React.ReactElement => {
    const meta = APPLICATION_STATUS_META[app.status];
    const boundExists = Boolean(app.versionId && versions.some((v) => v.id === app.versionId));
    const isConfirming = confirmDeleteId === app.id;

    return (
      <div
        key={app.id}
        data-testid={`tracker-card-${app.id}`}
        className="group rounded-2xl border border-black/[0.08] bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] transition-all hover:border-black/[0.15] hover:shadow-sm"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" />
              <h4 className="truncate text-xs font-semibold text-[#1D1D1F]">{app.company}</h4>
            </div>
            <p className="mt-0.5 truncate text-[11.5px] font-medium text-[#424245]">{app.role}</p>
          </div>
          {typeof app.matchScore === 'number' && (
            <span
              className={cn(
                'shrink-0 rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold',
                app.matchScore >= 75
                  ? 'bg-[#34C759]/15 text-[#1B7E32]'
                  : app.matchScore >= 50
                    ? 'bg-[#0071E3]/12 text-[#0071E3]'
                    : 'bg-[#FF9F0A]/15 text-[#B25000]'
              )}
              title="JD 关键词匹配度"
            >
              {app.matchScore}%
            </span>
          )}
        </div>

        {/* Meta tags */}
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] text-[#6E6E73]">
          {app.versionTitle && (
            <button
              type="button"
              disabled={!boundExists}
              onClick={() => {
                if (app.versionId && boundExists) {
                  onJumpToVersion?.(app.versionId);
                  onClose();
                }
              }}
              className={cn(
                'inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors',
                boundExists
                  ? 'cursor-pointer bg-[#0071E3]/[0.08] text-[#0071E3] hover:bg-[#0071E3]/16'
                  : 'bg-black/[0.04] text-[#86868B]'
              )}
              title={boundExists ? '点击立即切换到该投递对应的简历版本' : '原绑定版本已被删除'}
            >
              <FileText className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{app.versionTitle}</span>
              {boundExists && <ArrowUpRight className="h-2.5 w-2.5 shrink-0" />}
            </button>
          )}
          {app.location && (
            <span className="inline-flex items-center gap-0.5 rounded-md bg-black/[0.04] px-1.5 py-0.5">
              <MapPin className="h-2.5 w-2.5" />
              {app.location}
            </span>
          )}
          {app.compensation && (
            <span className="rounded-md bg-[#34C759]/10 px-1.5 py-0.5 font-medium text-[#1B7E32]">
              {app.compensation}
            </span>
          )}
        </div>

        {/* Dates */}
        {(app.appliedAt || app.deadline) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] text-[#86868B]">
            {app.appliedAt && (
              <span className="inline-flex items-center gap-0.5">
                <Calendar className="h-2.5 w-2.5" />
                投递 {app.appliedAt}
              </span>
            )}
            {app.deadline && (
              <span className="inline-flex items-center gap-0.5 text-[#D97706]">
                截止 {app.deadline}
              </span>
            )}
          </div>
        )}

        {/* Notes preview */}
        {app.notes && !compact && (
          <p className="mt-2 line-clamp-2 rounded-lg bg-[#F5F5F7] px-2 py-1.5 text-[11px] leading-relaxed text-[#515154]">
            {app.notes}
          </p>
        )}

        {/* Status selector & actions */}
        <div className="mt-2.5 flex items-center justify-between gap-1.5 border-t border-black/[0.06] pt-2">
          <select
            value={app.status}
            aria-label={`修改「${app.company}」状态`}
            onChange={(e) => {
              const nextStatus = e.target.value as ApplicationStatus;
              updateApplication(app.id, { status: nextStatus });
              onNotify?.(
                `已将「${app.company}」推进至「${APPLICATION_STATUS_META[nextStatus].label}」`
              );
            }}
            className={cn(
              'h-6 cursor-pointer rounded-md border border-transparent px-1.5 text-[10.5px] font-medium focus:border-[#0071E3] focus:outline-none',
              meta.badgeClass
            )}
          >
            {STATUS_ORDER.map((st) => (
              <option key={st} value={st} className="bg-white text-[#1D1D1F]">
                {APPLICATION_STATUS_META[st].label}
              </option>
            ))}
          </select>

          {isConfirming ? (
            <div className="flex items-center gap-1 text-[10px]">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="cursor-pointer rounded px-1.5 py-0.5 text-[#515154] hover:bg-black/[0.05]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteApplication(app.id);
                  setConfirmDeleteId(null);
                  onNotify?.(`已删除投递记录「${app.company}」`);
                }}
                className="cursor-pointer rounded bg-[#FF3B30] px-1.5 py-0.5 font-semibold text-white"
              >
                删除
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-0.5">
              {app.jdText && onOpenAiPrep && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenAiPrep(app.jdText!);
                    onClose();
                  }}
                  title="基于该岗位 JD 生成面试深挖题"
                  className="cursor-pointer rounded-md p-1 text-[#0071E3] transition-colors hover:bg-[#0071E3]/10"
                >
                  <Sparkles className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => startEdit(app)}
                title="编辑投递详情与面经笔记"
                className="cursor-pointer rounded-md p-1 text-[#6E6E73] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F]"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteId(app.id)}
                title="删除此条投递记录"
                className="cursor-pointer rounded-md p-1 text-[#86868B] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="right"
      widthClassName="max-w-3xl"
      title="投递进度追踪看板 (CRM)"
      description="记录每一次投递的单位、岗位、对应简历版本与 JD 归档，随云端私有工作区实时同步"
    >
      <div className="space-y-4 p-4 text-xs" data-testid="application-tracker-drawer">
        {/* KPI Summary Strip */}
        <div className="grid grid-cols-4 gap-2">
          {[
            { label: '总投递数', value: stats.total, tone: 'text-[#1D1D1F] bg-[#F5F5F7]' },
            { label: '流程推进中', value: stats.active, tone: 'text-[#0071E3] bg-[#0071E3]/[0.07]' },
            { label: '面试阶段', value: stats.interviewing, tone: 'text-[#6D28D9] bg-[#8B5CF6]/[0.09]' },
            { label: '已获 Offer', value: stats.offers, tone: 'text-[#15803D] bg-[#34C759]/[0.12]' },
          ].map((kpi) => (
            <div key={kpi.label} className={cn('rounded-2xl px-3 py-2.5', kpi.tone)}>
              <p className="text-[10.5px] font-medium opacity-80">{kpi.label}</p>
              <p className="mt-0.5 font-mono text-lg font-bold tracking-tight">{kpi.value}</p>
            </div>
          ))}
        </div>

        {/* Toolbar Row: Search + View Mode + New Button */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索单位、岗位、城市或绑定版本..."
              className="h-8.5 w-full rounded-[9px] border border-black/[0.08] bg-black/[0.03] pr-8 pl-8 text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:border-[#0071E3] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-[#86868B]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-[9px] bg-black/[0.05] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1 rounded-[7px] px-2.5 py-1 text-[11px] font-medium transition-all',
                  viewMode === 'kanban'
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                )}
              >
                <Columns3 className="h-3.5 w-3.5" />
                看板
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1 rounded-[7px] px-2.5 py-1 text-[11px] font-medium transition-all',
                  viewMode === 'list'
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                )}
              >
                <List className="h-3.5 w-3.5" />
                列表
              </button>
            </div>

            <Button
              variant={formOpen ? 'ghost' : 'primary'}
              size="xs"
              onClick={() => (formOpen ? resetForm() : startCreate())}
            >
              <Plus className="h-3.5 w-3.5" />
              {formOpen ? '收起表单' : '记录新投递'}
            </Button>
          </div>
        </div>

        {/* Inline Add / Edit Form */}
        {formOpen && (
          <form
            onSubmit={handleSubmit}
            className="animate-mac-pop space-y-3 rounded-2xl border border-[#0071E3]/25 bg-[#0071E3]/[0.03] p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1D1D1F]">
                {editingId ? '编辑投递记录' : '新增投递记录'}
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="cursor-pointer text-[#86868B] hover:text-[#1D1D1F]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Input
                label="目标单位 / 课题组 / 公司 *"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="如：中科院大气物理所 / 国家气象中心"
                required
              />
              <Input
                label="申请岗位 *"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                placeholder="如：博士后 / 助理研究员 / AI 气象算法"
                required
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div>
                <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">当前阶段</span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                  className="h-8.5 w-full rounded-[9px] border border-black/[0.09] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                >
                  {STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {APPLICATION_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                  绑定的投递简历版本
                </span>
                <select
                  value={versionId}
                  onChange={(e) => setVersionId(e.target.value)}
                  className="h-8.5 w-full rounded-[9px] border border-black/[0.09] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                >
                  {versions.map((ver) => (
                    <option key={ver.id} value={ver.id}>
                      {ver.title}
                    </option>
                  ))}
                </select>
              </div>

              <Input
                label="工作城市"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="如：上海 / 北京 / 深圳"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <Input
                label="投递日期"
                type="date"
                value={appliedAt}
                onChange={(e) => setAppliedAt(e.target.value)}
              />
              <Input
                label="截止 / 面试日期"
                type="date"
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
              />
              <Input
                label="薪资 / 待遇备注"
                value={compensation}
                onChange={(e) => setCompensation(e.target.value)}
                placeholder="如：35-45w / 编制+人才房"
              />
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                面试复盘 / 进展备注
              </span>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="记录联系人、一面考察问题、待补充材料等..."
                className="w-full rounded-[9px] border border-black/[0.09] bg-white px-2.5 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                岗位 JD 存档（可选，方便复盘与一键生成面试深挖题）
              </span>
              <textarea
                rows={2}
                value={jdText}
                onChange={(e) => setJdText(e.target.value)}
                placeholder="粘贴该岗位招聘要求..."
                className="w-full rounded-[9px] border border-black/[0.09] bg-white px-2.5 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <Button variant="ghost" size="xs" onClick={resetForm}>
                取消
              </Button>
              <Button type="submit" variant="primary" size="xs">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {editingId ? '保存修改' : '保存到投递看板'}
              </Button>
            </div>
          </form>
        )}

        {/* Status Filter Pills (List Mode) */}
        {viewMode === 'list' && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={cn(
                'cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                statusFilter === 'all'
                  ? 'bg-[#1D1D1F] text-white'
                  : 'bg-black/[0.05] text-[#515154] hover:bg-black/[0.09]'
              )}
            >
              全部 ({applications.length})
            </button>
            {STATUS_ORDER.map((st) => {
              const count = applications.filter((a) => a.status === st).length;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={cn(
                    'cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                    statusFilter === st
                      ? 'bg-[#0071E3] text-white'
                      : 'bg-black/[0.05] text-[#515154] hover:bg-black/[0.09]'
                  )}
                >
                  {APPLICATION_STATUS_META[st].label} ({count})
                </button>
              );
            })}
          </div>
        )}

        {/* Empty State */}
        {applications.length === 0 && !formOpen ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-black/[0.12] bg-[#FBFBFD] px-6 py-12 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0071E3]/10 text-[#0071E3]">
              <Briefcase className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-semibold text-[#1D1D1F]">暂无投递记录</h3>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-[#6E6E73]">
              在这里追踪每一家意向单位、投递日期、绑定的简历版本与面试进度，也可在「JD 匹配与体检」中一键记入看板。
            </p>
            <Button variant="primary" size="sm" onClick={startCreate} className="mt-4">
              <Plus className="h-4 w-4" />
              记录第一条投递
            </Button>
          </div>
        ) : viewMode === 'kanban' ? (
          /* Kanban Columns */
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {STATUS_ORDER.map((st) => {
              const items = filteredApps.filter((a) => a.status === st);
              const meta = APPLICATION_STATUS_META[st];
              return (
                <div
                  key={st}
                  className="flex flex-col rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/75 p-2.5"
                >
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-semibold', meta.badgeClass)}>
                      {meta.label}
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#86868B]">
                      {items.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {items.length === 0 ? (
                      <p className="py-4 text-center text-[10.5px] text-[#AEAEB2]">暂无</p>
                    ) : (
                      items.map((item) => renderCard(item, true))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* List View */
          <div className="space-y-2">
            {filteredApps.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/[0.1] py-8 text-center text-[#86868B]">
                未找到匹配的投递记录
              </div>
            ) : (
              filteredApps.map((app) => (
                <div key={app.id} className="space-y-1">
                  {renderCard(app, false)}
                  <p className="pr-1 text-right text-[10px] text-[#AEAEB2]">
                    更新于 {formatRelativeTime(app.updatedAt)}
                  </p>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </Drawer>
  );
}
