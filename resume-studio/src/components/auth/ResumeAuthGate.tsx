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
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#0F2437] via-[#1B334B] to-[#232D3F] px-4 py-10">
      {/* Subtle Ambient Ocean Light Orbs */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-28 -left-24 h-80 w-80 rounded-full bg-sky-400/12 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-24 -bottom-28 h-96 w-96 rounded-full bg-blue-500/12 blur-3xl"
      />

      <section className="relative z-10 w-full max-w-[420px] rounded-2xl border border-white/15 bg-white/[0.97] p-7 shadow-[0_28px_70px_-15px_rgba(0,0,0,0.55)] backdrop-blur-md sm:p-8">
        {/* Crest & Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0F4C81] text-white shadow-md shadow-blue-950/20">
            <FileText className="h-6 w-6" />
          </div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#2F6F8F] uppercase">
            PRIVATE RESUME WORKBENCH
          </p>
          <h1 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
            个人简历工坊
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
            与「午后书房」共用同一私密会话密钥，简历数据与证件照仅存于私有云端数据库。
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="space-y-4" autoComplete="on">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">用户名</span>
            <input
              id="resume-login-username"
              name="username"
              type="text"
              autoComplete="username"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="输入站长账号"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F4C81] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-700">私密密码</span>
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
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0F4C81] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0F4C81]/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-1 text-slate-400 transition-colors hover:text-slate-700"
                aria-label={showPassword ? '隐藏密码' : '显示密码'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-600 select-none">
            <input
              id="resume-login-remember"
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer rounded border-slate-300 accent-[#0F4C81]"
            />
            <span>保持 14 天登录状态（跨子页免重复验证）</span>
          </label>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <button
            id="resume-login-submit"
            type="submit"
            disabled={submitting}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#0B3B66] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            <span>{submitting ? '正在验证身份…' : '验证进入简历工坊'}</span>
          </button>
        </form>

        {/* Security Assurance Strip */}
        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>PBKDF2-SHA256 · HttpOnly 会话 · 5 次防爆破锁定</span>
        </div>

        {/* Local-Only Dev Offline Fallback (NEVER rendered on production domain) */}
        {allowLocalFallback && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-center">
            <p className="text-[11px] text-amber-800">
              检测到当前为本地开发地址且未启动 `worker/dev-server.mjs`
            </p>
            <button
              type="button"
              onClick={onEnterLocalOffline}
              className="mt-1.5 cursor-pointer text-xs font-semibold text-amber-900 underline hover:text-amber-950"
            >
              以本地离线预览模式进入
            </button>
          </div>
        )}

        {/* Footer Links Matching /stats/ & /journal/ */}
        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs font-medium text-slate-500">
          <a
            href="../"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#0F4C81]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>返回学术主页</span>
          </a>
          <a
            href="../journal/"
            className="inline-flex items-center gap-1 transition-colors hover:text-[#0F4C81]"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>前往午后书房</span>
          </a>
        </div>
      </section>
    </main>
  );
}
