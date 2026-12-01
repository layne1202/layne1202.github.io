'use client';

import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { isLocalHostname, loginPrivateVault } from '@/lib/resumeCloudApi';

interface ResumeAuthGateProps {
  apiUnreachable?: boolean;
  onAuthenticated: () => void;
  onEnterLocalOffline?: () => void;
}

export function ResumeAuthGate({
  apiUnreachable = false,
  onAuthenticated,
  onEnterLocalOffline,
}: ResumeAuthGateProps): React.ReactElement {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [remember, setRemember] = useState<boolean>(true);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');

  const allowLocalFallback = isLocalHostname() && apiUnreachable && Boolean(onEnterLocalOffline);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setSubmitting(true);

    try {
      const res = await loginPrivateVault(username.trim(), password, remember);
      if (!res.ok) {
        setErrorMsg(res.error || '登录失败，请检查账号或密码。');
        return;
      }
      setPassword('');
      onAuthenticated();
    } catch {
      setErrorMsg('网络异常，无法连接私密鉴权服务。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-gradient-to-br from-[#ECEFF5] via-[#F5F6FA] to-[#E5ECF6] px-4 py-10">
      {/* Subtle macOS Sequoia Diffused Ambient Mesh */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-28 -left-24 h-96 w-96 rounded-full bg-[#0071E3]/[0.11] blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -bottom-28 h-[420px] w-[420px] rounded-full bg-[#5E5CE6]/[0.1] blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute top-1/3 right-1/4 h-64 w-64 rounded-full bg-white/70 blur-3xl"
      />

      <section className="animate-mac-modal relative z-10 w-full max-w-[412px] rounded-[24px] border border-white/85 bg-white/82 p-7 shadow-[0_32px_80px_-20px_rgba(15,23,42,0.18),0_0_0_0.5px_rgba(15,23,42,0.06)] backdrop-blur-2xl sm:p-8">
        {/* Crest & Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-4 flex h-13 w-13 items-center justify-center rounded-[15px] bg-gradient-to-b from-[#1682F6] to-[#0071E3] text-white shadow-[0_8px_24px_-6px_rgba(0,113,227,0.48),inset_0_1px_0_rgba(255,255,255,0.3)]">
            <FileText className="h-6 w-6" strokeWidth={1.85} />
          </div>
          <p className="text-[10.5px] font-semibold tracking-[0.22em] text-[#0071E3] uppercase">
            PRIVATE RESUME STUDIO
          </p>
          <h1 className="mt-1.5 text-[22px] font-semibold tracking-[-0.025em] text-[#1D1D1F]">
            个人简历工坊
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#6E6E73]">
            与「午后书房」共用同一私密会话密钥，简历数据与证件照仅存于私有云端数据库。
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#424245]">用户名</span>
            <input
              id="resume-login-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="输入站长账号"
              className="w-full rounded-xl border border-black/[0.09] bg-black/[0.03] px-3.5 py-2.5 text-sm text-[#1D1D1F] placeholder:text-[#86868B] transition-all duration-150 hover:bg-black/[0.045] focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-[3px] focus:ring-[#0071E3]/15"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-[#424245]">私密密码</span>
            <div className="relative">
              <input
                id="resume-login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="输入私密密码"
                className="w-full rounded-xl border border-black/[0.09] bg-black/[0.03] py-2.5 pr-10 pl-3.5 text-sm text-[#1D1D1F] placeholder:text-[#86868B] transition-all duration-150 hover:bg-black/[0.045] focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-[3px] focus:ring-[#0071E3]/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-lg p-1 text-[#86868B] transition-colors hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#515154] select-none">
            <input
              id="resume-login-remember"
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer rounded border-black/20 accent-[#0071E3]"
            />
            <span>保持 14 天登录状态（跨子页免重复验证）</span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.07] px-3 py-2 text-xs text-[#D70015]"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            id="resume-login-submit"
            type="submit"
            disabled={submitting}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-[#1682F6] to-[#0071E3] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_-4px_rgba(0,113,227,0.5),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all duration-150 hover:brightness-105 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Lock className="h-4 w-4" strokeWidth={2} />
            <span>{submitting ? '正在验证身份…' : '验证进入简历工坊'}</span>
          </button>
        </form>

        {/* Security Assurance Strip */}
        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#86868B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#34C759]" strokeWidth={2} />
          <span>PBKDF2-SHA256 · HttpOnly 会话 · 5 次防爆破锁定</span>
        </div>

        {/* Local-Only Dev Offline Fallback (NEVER rendered on production domain) */}
        {allowLocalFallback && (
          <div className="mt-4 rounded-xl border border-[#FF9F0A]/30 bg-[#FF9F0A]/[0.08] p-2.5 text-center">
            <p className="text-[11px] text-[#9A4200]">
              检测到当前为本地开发地址且未启动 `worker/dev-server.mjs`
            </p>
            <button
              type="button"
              onClick={onEnterLocalOffline}
              className="mt-1.5 cursor-pointer text-xs font-semibold text-[#B25000] underline hover:text-[#7C2D12]"
            >
              以本地离线预览模式进入
            </button>
          </div>
        )}

        {/* Footer Links Matching /stats/ & /journal/ */}
        <div className="mt-5 flex items-center justify-between border-t border-black/[0.07] pt-4 text-xs font-medium text-[#6E6E73]">
          <a
            href="../"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#0071E3]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回学术主页</span>
          </a>
          <a
            href="../journal/"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#0071E3]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>前往午后书房</span>
          </a>
        </div>
      </section>
    </main>
  );
}
