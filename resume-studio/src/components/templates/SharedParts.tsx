'use client';

import React from 'react';
import { MarkdownText } from '@/lib/markdown';
import { cn, hexToRgba, normalizeHex } from '@/lib/utils';
import type { ResumeTitleBarConfig, ResumeVersion, SkillBarItem } from '@/types/resume';
import { getFontClassName, getPaperStyle } from './templateUtils';

export function ResumeTitleRibbon({
  titleBar,
  primary,
  padMm,
}: {
  titleBar?: ResumeTitleBarConfig;
  primary: string;
  padMm: number;
}): React.ReactElement | null {
  if (!titleBar?.enabled) return null;

  return (
    <div
      className="flex items-baseline justify-between gap-4 text-white"
      style={{
        backgroundColor: primary,
        paddingTop: '3.2mm',
        paddingBottom: '3.2mm',
        paddingLeft: `${padMm}mm`,
        paddingRight: `${padMm}mm`,
      }}
    >
      <span className="font-bold tracking-[0.14em]" style={{ fontSize: '1.15em' }}>
        {titleBar.title.trim() || '个人简历'}
      </span>
      {titleBar.slogan?.trim() && (
        <span className="truncate opacity-85" style={{ fontSize: '0.84em', letterSpacing: '0.06em' }}>
          {titleBar.slogan.trim()}
        </span>
      )}
    </div>
  );
}

export function SkillBarsGrid({
  bars,
  primary,
  dark = false,
  compact = false,
}: {
  bars?: SkillBarItem[];
  primary: string;
  dark?: boolean;
  compact?: boolean;
}): React.ReactElement | null {
  const valid = (bars ?? []).filter((b) => b.name.trim().length > 0);
  if (valid.length === 0) return null;

  return (
    <div
      className={cn(
        'mt-1.5 grid gap-x-5 gap-y-1.5',
        compact ? 'grid-cols-1' : 'grid-cols-2'
      )}
    >
      {valid.map((bar) => {
        const clamped = Math.max(10, Math.min(100, Math.round(bar.level)));
        return (
          <div key={bar.id} className="min-w-0">
            <div className="mb-0.5 flex items-baseline justify-between gap-2" style={{ fontSize: '0.88em' }}>
              <span className={cn('truncate font-medium', dark ? 'text-white/95' : 'text-[#1e293b]')}>
                {bar.name}
              </span>
              {bar.showPercent !== false && (
                <span
                  className={cn('shrink-0 tabular-nums', dark ? 'text-white/75' : 'text-[#64748b]')}
                  style={{ fontSize: '0.88em' }}
                >
                  {clamped}%
                </span>
              )}
            </div>
            <div
              className="h-1.5 w-full overflow-hidden rounded-full"
              style={{
                backgroundColor: dark ? 'rgba(255,255,255,0.2)' : hexToRgba(primary, 0.14),
              }}
            >
              <div
                className="h-full rounded-full"
                style={{
                  width: `${clamped}%`,
                  backgroundColor: dark ? '#ffffff' : primary,
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CoverLetterSheet({
  version,
  interactive = false,
  onClick,
}: {
  version: ResumeVersion;
  interactive?: boolean;
  onClick?: () => void;
}): React.ReactElement | null {
  const { coverLetter, basics, themeConfig } = version;
  if (!coverLetter?.enabled) return null;

  const primary = normalizeHex(themeConfig.primaryColor);
  const isEn = themeConfig.locale === 'en';
  const paragraphs = coverLetter.content
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <article
      onClick={interactive && onClick ? onClick : undefined}
      className={cn(
        'resume-paper cover-letter-page flex flex-col justify-between text-[#2c333d]',
        getFontClassName(themeConfig),
        interactive && 'cursor-pointer'
      )}
      style={getPaperStyle(version, true)}
    >
      <div>
        {/* Formal Cover Letter Header */}
        <header
          className="mb-7 flex items-end justify-between pb-4"
          style={{ borderBottom: `2px solid ${primary}` }}
        >
          <div>
            <h1
              className="font-bold tracking-[0.12em]"
              style={{ fontSize: '1.8em', color: primary }}
            >
              {coverLetter.title.trim() || (isEn ? 'COVER LETTER' : '自 荐 信')}
            </h1>
            {version.targetCompany && (
              <p className="mt-1 text-[#64748b]" style={{ fontSize: '0.92em' }}>
                {isEn ? 'Application for ' : '应聘目标：'}
                {version.targetCompany}
                {version.targetRole ? ` · ${version.targetRole}` : ''}
              </p>
            )}
          </div>
          <div className="text-right text-[#475569]" style={{ fontSize: '0.88em', lineHeight: 1.55 }}>
            <div className="font-bold text-[#111827]">{basics.name}</div>
            <div>{basics.phone}</div>
            <div>{basics.email}</div>
          </div>
        </header>

        {/* Salutation */}
        {coverLetter.salutation.trim() && (
          <p className="mb-4 font-semibold text-[#111827]" style={{ fontSize: '1.04em' }}>
            {coverLetter.salutation}
          </p>
        )}

        {/* Body Paragraphs */}
        <div className="space-y-3.5 text-[#334155]" style={{ fontSize: '1.02em', lineHeight: 1.8 }}>
          {paragraphs.map((para, idx) => (
            <p key={idx} className={cn(!isEn && 'indent-[2em]')}>
              <MarkdownText text={para} strongClassName="font-semibold text-[#0f172a]" />
            </p>
          ))}
          {paragraphs.length === 0 && (
            <p className="italic text-slate-400">
              请在顶部「自荐信」弹窗中编写正文内容，或一键套用内置专业自荐信模板。
            </p>
          )}
        </div>

        {/* Sign-off */}
        {coverLetter.signOff.trim() && (
          <div
            className="mt-10 whitespace-pre-line text-right font-medium text-[#111827]"
            style={{ fontSize: '1.02em', lineHeight: 1.8 }}
          >
            {coverLetter.signOff}
          </div>
        )}
      </div>

      {/* Subtle Bottom Accent Bar */}
      <div
        className="mt-8 h-1 w-full rounded-full opacity-25"
        style={{ backgroundColor: primary }}
      />
    </article>
  );
}
