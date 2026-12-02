'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  FileText,
  Loader2,
  Lock,
  Minus,
  Plus,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { PrintContainer } from '@/components/preview/PrintContainer';
import { ResumeRenderer } from '@/components/preview/ResumeRenderer';
import { CoverLetterSheet } from '@/components/templates/SharedParts';
import { Button } from '@/components/ui/primitives';
import { useResumePrint } from '@/hooks/useResumePrint';
import {
  fetchPublicShare,
  unlockPublicShare,
  type PublicShareResponse,
} from '@/lib/resumeCloudApi';
import type { ResumeVersion } from '@/types/resume';

interface SharedResumeViewerProps {
  token: string;
}

export function SharedResumeViewer({ token }: SharedResumeViewerProps): React.ReactElement {
  const { triggerPrint } = useResumePrint();

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [meta, setMeta] = useState<PublicShareResponse | null>(null);
  const [version, setVersion] = useState<ResumeVersion | null>(null);

  const [passcode, setPasscode] = useState<string>('');
  const [unlocking, setUnlocking] = useState<boolean>(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);

  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      setLoading(true);
      setErrorMsg(null);
      const res = await fetchPublicShare(token);
      if (cancelled) return;
      setLoading(false);

      if (!res.ok || !res.data) {
        setErrorMsg(res.error || '该分享链接已过期、被撤销或不存在。');
        return;
      }

      setMeta(res.data);
      if (res.data.version) {
        setVersion(res.data.version);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const widthMm = version?.themeConfig.paperSize === 'letter' ? 215.9 : 210;
    const fit = (): void => {
      const paperPx = (widthMm / 25.4) * 96;
      const avail = Math.max(280, window.innerWidth - 32);
      setZoom(Number(Math.min(1, avail / paperPx).toFixed(2)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [version?.themeConfig.paperSize]);

  const handleUnlock = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!passcode.trim()) {
      setUnlockError('请输入访问口令');
      return;
    }
    setUnlocking(true);
    setUnlockError(null);
    const res = await unlockPublicShare(token, passcode.trim());
    setUnlocking(false);
    if (!res.ok || !res.data?.version) {
      setUnlockError(res.error || '访问口令错误');
      return;
    }
    setMeta(res.data);
    setVersion(res.data.version);
  };

  if (loading) {
    return (
      <div className="flex h-[100dvh] w-screen flex-col items-center justify-center gap-3 bg-[#F5F5F7] text-[#1D1D1F]">
        <Loader2 className="h-6 w-6 animate-spin text-[#0071E3]" />
        <p className="text-xs text-[#6E6E73]">正在安全加载分享简历…</p>
      </div>
    );
  }

  if (errorMsg) {
    return (
      <div className="flex h-[100dvh] w-screen items-center justify-center bg-[#F5F5F7] p-4">
        <div className="w-full max-w-md rounded-3xl border border-black/[0.08] bg-white p-7 text-center shadow-lg">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FF3B30]/10 text-[#D70015]">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-base font-semibold text-[#1D1D1F]">无法访问该分享链接</h1>
          <p className="mt-2 text-xs leading-relaxed text-[#6E6E73]">{errorMsg}</p>
        </div>
      </div>
    );
  }

  if (meta?.requiresPassword && !version) {
    return (
      <div className="flex h-[100dvh] w-screen items-center justify-center bg-[#F5F5F7] p-4">
        <form
          onSubmit={(e) => void handleUnlock(e)}
          className="w-full max-w-sm space-y-4 rounded-3xl border border-black/[0.08] bg-white p-6 shadow-lg"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0071E3]/10 text-[#0071E3]">
              <Lock className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-[#1D1D1F]">
                {meta.label || '受保护的只读简历'}
              </h1>
              <p className="text-[11px] text-[#86868B]">发布者已设置访问口令，请输入后查阅</p>
            </div>
          </div>

          <input
            type="password"
            autoFocus
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder="请输入访问口令"
            className="h-10 w-full rounded-xl border border-black/[0.12] bg-[#FBFBFD] px-3 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
          />

          {unlockError && (
            <p className="text-xs text-[#D70015]">{unlockError}</p>
          )}

          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={unlocking}
            className="w-full justify-center"
          >
            {unlocking ? <Loader2 className="h-4 w-4 animate-spin" /> : '验证并查阅简历'}
          </Button>
        </form>
      </div>
    );
  }

  if (!version) return <div />;

  const paperSize = version.themeConfig.paperSize ?? 'a4';
  const paperWidthPx = ((paperSize === 'letter' ? 215.9 : 210) / 25.4) * 96;

  return (
    <>
      <div className="no-print flex min-h-[100dvh] w-full flex-col bg-[#E9ECF0] text-[#1D1D1F]">
        {/* Clean Read-Only Top Bar */}
        <header className="mac-toolbar sticky top-0 z-30 flex h-13 items-center justify-between gap-3 border-b border-black/[0.08] px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#0071E3] text-white">
              <FileText className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xs font-semibold text-[#1D1D1F]">
                {version.basics.name ? `${version.basics.name} · ` : ''}
                {meta?.versionTitle || version.title}
              </h1>
              <p className="text-[10px] text-[#86868B]">
                只读分享预览{meta?.redacted ? ' · 隐私脱敏版' : ''}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {meta?.redacted && (
              <span className="hidden items-center gap-1 rounded-full bg-[#5E5CE6]/10 px-2.5 py-1 text-[10.5px] font-medium text-[#4338CA] sm:inline-flex">
                <ShieldCheck className="h-3 w-3" />
                已脱敏
              </span>
            )}

            <div className="flex items-center gap-0.5 rounded-full bg-black/[0.05] px-1.5 py-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.1).toFixed(2))))}
                className="cursor-pointer rounded-full p-1 hover:bg-white"
                aria-label="缩小"
              >
                <Minus className="h-3 w-3" />
              </button>
              <span className="w-10 text-center font-mono text-[10.5px]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.25, Number((z + 0.1).toFixed(2))))}
                className="cursor-pointer rounded-full p-1 hover:bg-white"
                aria-label="放大"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>

            {meta?.allowPrint !== false && (
              <Button
                variant="primary"
                size="xs"
                onClick={() => triggerPrint(version)}
              >
                <Printer className="h-3.5 w-3.5" />
                打印 / 存为 PDF
              </Button>
            )}
          </div>
        </header>

        {/* Centered Read-Only Stage */}
        <main
          data-paper-size={paperSize}
          className="flex flex-1 flex-col items-center gap-6 overflow-auto px-3 py-6 sm:px-6"
        >
          {version.coverLetter?.enabled && (
            <div
              className="mac-paper-shadow-light origin-top rounded-[3px] bg-white"
              style={{ width: `${paperWidthPx}px`, transform: `scale(${zoom})` }}
            >
              <CoverLetterSheet version={version} interactive={false} />
            </div>
          )}
          <div
            className={`mac-paper-shadow-light origin-top rounded-[3px] bg-white ${
              meta?.redacted ? 'privacy-redact-active' : ''
            }`}
            style={{ width: `${paperWidthPx}px`, transform: `scale(${zoom})` }}
          >
            <ResumeRenderer version={version} interactive={false} />
          </div>
        </main>
      </div>

      {meta?.allowPrint !== false && (
        <PrintContainer version={version} privacyMode={Boolean(meta?.redacted)} />
      )}
    </>
  );
}
