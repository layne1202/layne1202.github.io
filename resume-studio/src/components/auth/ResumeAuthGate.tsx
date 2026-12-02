'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Eye,
  EyeOff,
  FileText,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  getGoogleQuickLoginUrl,
  isLocalHostname,
  loginPrivateVault,
} from '@/lib/resumeCloudApi';

interface ResumeAuthGateProps {
  apiUnreachable?: boolean;
  googleQuickLoginEnabled?: boolean;
  initialError?: string;
  onAuthenticated: () => void;
  onEnterLocalOffline?: () => void;
}

export function ResumeAuthGate({
  apiUnreachable = false,
  googleQuickLoginEnabled = false,
  initialError = '',
  onAuthenticated,
  onEnterLocalOffline,
}: ResumeAuthGateProps): React.ReactElement {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [remember, setRemember] = useState<boolean>(true);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>(initialError);

  useEffect(() => {
    if (initialError) {
      setErrorMsg(initialError);
    }
  }, [initialError]);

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

        {/* Bound Owner Google One-Click Login */}
        {googleQuickLoginEnabled && (
          <div id="resume-google-wrap" className="mt-4">
            <div className="mb-3 flex items-center gap-2.5 text-[11px] text-[#86868B]">
              <span className="h-px flex-1 bg-black/[0.08]" />
              <span>或使用已绑定账号</span>
              <span className="h-px flex-1 bg-black/[0.08]" />
            </div>
            <a
              id="resume-google-btn"
              href={getGoogleQuickLoginUrl('/resume/')}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-black/[0.1] bg-white px-4 py-2.5 text-sm font-medium text-[#1D1D1F] shadow-[0_2px_8px_-3px_rgba(15,23,42,0.12)] transition-all duration-150 hover:border-[#0071E3]/40 hover:bg-[#F8FAFF] active:scale-[0.985]"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.27 14.29A7.12 7.12 0 0 1 4.9 12c0-.79.14-1.56.37-2.29V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
              <span>使用已绑定的 Google 账号一键进入</span>
            </a>
          </div>
        )}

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

        {/* Footer Links Matching /, /journal/, and /stats/ */}
        <div className="mt-5 flex items-center justify-between gap-2 border-t border-black/[0.07] pt-4 text-xs font-medium text-[#6E6E73]">
          <a
            href="../"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#0071E3]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>学术主页</span>
          </a>
          <a
            href="../journal/"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#0071E3]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>午后书房</span>
          </a>
          <a
            href="../stats/"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#0071E3]"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>访客观测台</span>
          </a>
        </div>
      </section>
    </main>
  );
}
