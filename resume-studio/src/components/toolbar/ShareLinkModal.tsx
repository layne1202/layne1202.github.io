'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Copy,
  Eye,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  Printer,
  RefreshCw,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import {
  createShareLink,
  listShareLinks,
  revokeShareLink,
  type ResumeShareSummary,
} from '@/lib/resumeCloudApi';
import { cn, formatRelativeTime } from '@/lib/utils';
import { createRedactedResumeVersion } from '@/lib/writingCopilot';
import type { ResumeVersion } from '@/types/resume';

interface ShareLinkModalProps {
  open: boolean;
  onClose: () => void;
  version: ResumeVersion;
  cloudConnected: boolean;
  onNotify?: (message: string) => void;
}

const EXPIRY_OPTIONS: ReadonlyArray<{ label: string; days: number | null }> = [
  { label: '3 天有效', days: 3 },
  { label: '7 天有效', days: 7 },
  { label: '30 天有效', days: 30 },
  { label: '长期有效', days: null },
];

function buildShareUrl(token: string): string {
  if (typeof window === 'undefined') {
    return `https://zhenguowang.dpdns.org/resume/?share=${encodeURIComponent(token)}`;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?share=${encodeURIComponent(token)}`;
}

export function ShareLinkModal({
  open,
  onClose,
  version,
  cloudConnected,
  onNotify,
}: ShareLinkModalProps): React.ReactElement | null {
  const [shares, setShares] = useState<ResumeShareSummary[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [label, setLabel] = useState<string>('');
  const [expiresInDays, setExpiresInDays] = useState<number | null>(7);
  const [password, setPassword] = useState<string>('');
  const [redacted, setRedacted] = useState<boolean>(false);
  const [allowPrint, setAllowPrint] = useState<boolean>(true);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  const refreshShares = useCallback(async () => {
    if (!cloudConnected) return;
    setLoadingList(true);
    setErrorMsg(null);
    const res = await listShareLinks();
    setLoadingList(false);
    if (res.ok && res.data?.shares) {
      setShares(res.data.shares);
    } else if (res.error) {
      setErrorMsg(res.error);
    }
  }, [cloudConnected]);

  useEffect(() => {
    if (open) {
      setLabel(`${version.title} · 分享预览`);
      setErrorMsg(null);
      void refreshShares();
    }
  }, [open, version.title, refreshShares]);

  if (!open) return null;

  const handleCopy = async (token: string, withPitch = false, shareLabel?: string): Promise<void> => {
    const url = buildShareUrl(token);
    const text = withPitch
      ? `您好，附上我的最新简历在线高清版本（${shareLabel || version.title}），点击可直接查阅：${url}`
      : url;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToken(`${token}_${withPitch ? 'pitch' : 'url'}`);
      onNotify?.(withPitch ? '已复制微信/邮件转发话术与链接' : '已复制可控只读分享链接');
      window.setTimeout(() => setCopiedToken(null), 1800);
    } catch {
      onNotify?.(`分享链接：${url}`);
    }
  };

  const handleCreate = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!cloudConnected) {
      setErrorMsg('当前处于本地离线模式，登录后即可生成由 Cloudflare D1 托管的可控只读分享链接。');
      return;
    }

    setCreating(true);
    setErrorMsg(null);
    const payloadVersion = redacted ? createRedactedResumeVersion(version) : version;
    const res = await createShareLink({
      label: label.trim() || `${version.title} 分享链接`,
      version: payloadVersion,
      password: password.trim() || undefined,
      redacted,
      allowPrint,
      expiresInDays,
    });
    setCreating(false);

    if (!res.ok || !res.data?.share) {
      setErrorMsg(res.error || '创建分享链接失败，请检查网络与登录状态。');
      return;
    }

    const created = res.data.share;
    setShares((prev) => [created, ...prev]);
    setPassword('');
    await handleCopy(created.token, false, created.label);
  };

  const handleRevoke = async (token: string, shareLabel: string): Promise<void> => {
    const res = await revokeShareLink(token);
    if (res.ok) {
      setShares((prev) => prev.map((s) => (s.token === token ? { ...s, revoked: true } : s)));
      onNotify?.(`已立即吊销外链「${shareLabel}」`);
    } else {
      setErrorMsg(res.error || '撤销外链失败');
    }
  };

  const activeShares = shares.filter((s) => !s.revoked);
  const revokedShares = shares.filter((s) => s.revoked);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/32 p-3 backdrop-blur-[6px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="可控只读分享外链与阅览统计"
        data-testid="share-link-modal"
        className="animate-mac-pop flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-[22px] border border-black/[0.08] bg-white shadow-[0_32px_90px_-24px_rgba(15,23,42,0.42)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FBFBFD] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#0071E3]/10 text-[#0071E3]">
              <Share2 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                可控只读分享外链 & 阅览统计
              </h2>
              <p className="text-[11px] text-[#86868B]">
                生成专属只读快照链接发给导师或 HR，支持有效期、访问口令、脱敏与实时统计打开次数
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭分享外链弹窗"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#86868B] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="workbench-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {!cloudConnected && (
            <div className="rounded-2xl border border-[#FF9F0A]/30 bg-[#FF9F0A]/[0.08] px-3.5 py-2.5 text-[#9A4200]">
              当前为本地离线模式，连接私密云端账号后即可生成托管于 Cloudflare D1 的可控只读外链与查看阅览统计。
            </div>
          )}

          {/* Create Share Form */}
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="space-y-3 rounded-2xl border border-[#0071E3]/20 bg-[#0071E3]/[0.03] p-4"
          >
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#1D1D1F]">
                为当前版本「{version.title}」创建新外链
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium text-[#6E6E73] ring-1 ring-black/[0.06]">
                只读独立快照 · 不暴露其他版本
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#515154]">
                  外链备注（如：发给某导师 / 内推 HR）
                </span>
                <input
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="例如：中科院大气所 - 导师审阅版"
                  className="h-8.5 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#515154]">
                  访问口令（选填，留空则凭链接直接查阅）
                </span>
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="可选：设置 4–16 位访问密码"
                  className="h-8.5 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {EXPIRY_OPTIONS.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setExpiresInDays(opt.days)}
                    className={cn(
                      'cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors',
                      expiresInDays === opt.days
                        ? 'bg-[#0071E3] text-white'
                        : 'bg-white text-[#515154] ring-1 ring-black/[0.08] hover:bg-black/[0.04]'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#424245]">
                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={redacted}
                    onChange={(e) => setRedacted(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#5E5CE6]"
                  />
                  <ShieldCheck className="h-3.5 w-3.5 text-[#5E5CE6]" />
                  <span>脱敏分享</span>
                </label>

                <label className="inline-flex cursor-pointer items-center gap-1.5 select-none">
                  <input
                    type="checkbox"
                    checked={allowPrint}
                    onChange={(e) => setAllowPrint(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#0071E3]"
                  />
                  <Printer className="h-3.5 w-3.5 text-[#0071E3]" />
                  <span>允许对方打印 PDF</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={creating || !cloudConnected}
                data-testid="btn-create-share-link"
              >
                {creating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
                生成并复制分享链接
              </Button>
            </div>
          </form>

          {errorMsg && (
            <div className="rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-3.5 py-2 text-xs text-[#D70015]">
              {errorMsg}
            </div>
          )}

          {/* Active Share Links + Analytics */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#1D1D1F]">
                生效中的分享外链 ({activeShares.length})
              </span>
              {cloudConnected && (
                <button
                  type="button"
                  onClick={() => void refreshShares()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[#0071E3] hover:bg-[#0071E3]/10"
                >
                  <RefreshCw className={cn('h-3 w-3', loadingList && 'animate-spin')} />
                  刷新阅览数
                </button>
              )}
            </div>

            {activeShares.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/[0.1] bg-[#FBFBFD] py-8 text-center text-[#86868B]">
                暂无生效中的分享外链，点击上方按钮即可创建。
              </div>
            ) : (
              <div className="space-y-2">
                {activeShares.map((s) => {
                  const expired = Boolean(s.expiresAt && Date.parse(s.expiresAt) < Date.now());
                  return (
                    <div
                      key={s.token}
                      className="rounded-2xl border border-black/[0.08] bg-white p-3.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate font-semibold text-[#1D1D1F]">{s.label}</span>
                            {s.hasPassword && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FF9F0A]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#B25000]">
                                <Lock className="h-2.5 w-2.5" />
                                口令保护
                              </span>
                            )}
                            {s.redacted && (
                              <span className="rounded-full bg-[#5E5CE6]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#4338CA]">
                                已脱敏
                              </span>
                            )}
                            {expired && (
                              <span className="rounded-full bg-[#FF3B30]/12 px-1.5 py-0.5 text-[10px] font-medium text-[#D70015]">
                                已过期
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10.5px] text-[#6E6E73]">
                            <span className="inline-flex items-center gap-1 font-medium text-[#0071E3]">
                              <Eye className="h-3 w-3" />
                              已阅览 <strong className="font-mono">{s.viewsCount}</strong> 次
                            </span>
                            {s.lastViewedAt && (
                              <span>最近打开：{formatRelativeTime(s.lastViewedAt)}</span>
                            )}
                            <span className="inline-flex items-center gap-0.5 text-[#86868B]">
                              <Clock className="h-2.5 w-2.5" />
                              {s.expiresAt
                                ? `有效期至 ${s.expiresAt.slice(0, 10)}`
                                : '长期有效'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-black/[0.06] pt-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => void handleCopy(s.token, false, s.label)}
                          >
                            {copiedToken === `${s.token}_url` ? (
                              <Check className="h-3 w-3 text-[#248A3D]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            复制链接
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => void handleCopy(s.token, true, s.label)}
                          >
                            {copiedToken === `${s.token}_pitch` ? (
                              <Check className="h-3 w-3 text-[#248A3D]" />
                            ) : (
                              <Share2 className="h-3 w-3" />
                            )}
                            复制转发话术
                          </Button>
                          <a
                            href={buildShareUrl(s.token)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                          >
                            <ExternalLink className="h-3 w-3" />
                            预览
                          </a>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleRevoke(s.token, s.label)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#D70015] transition-colors hover:bg-[#FF3B30]/10"
                        >
                          <Ban className="h-3 w-3" />
                          立即吊销
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {revokedShares.length > 0 && (
              <details className="pt-1">
                <summary className="cursor-pointer text-[11px] text-[#86868B] hover:text-[#515154]">
                  已吊销历史外链 ({revokedShares.length})
                </summary>
                <div className="mt-2 space-y-1.5 opacity-60">
                  {revokedShares.slice(0, 8).map((s) => (
                    <div
                      key={s.token}
                      className="flex items-center justify-between rounded-xl border border-black/[0.06] bg-[#FBFBFD] px-3 py-2 text-[11px]"
                    >
                      <span className="truncate line-through">{s.label}</span>
                      <span className="shrink-0 text-[#86868B]">累计阅览 {s.viewsCount} 次</span>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
