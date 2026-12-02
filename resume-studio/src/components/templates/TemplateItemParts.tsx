'use client';

import React from 'react';
import { Github, Globe, Mail, MapPin, Phone } from 'lucide-react';
import { MarkdownText } from '@/lib/markdown';
import { cn, hexToRgba } from '@/lib/utils';
import type { EntryHeaderLayout, ResumeBasics, ResumeItem } from '@/types/resume';
import { SkillBarsGrid } from './SharedParts';
import { cleanDisplayUrl, getAvatarRadiusClass, shouldRenderAvatar } from './templateUtils';

export interface ContactDisplayItem {
  key: string;
  icon: React.ReactElement;
  label: string;
  value: string;
}

export function buildContactItems(basics: ResumeBasics, isEn: boolean): ContactDisplayItem[] {
  const list: ContactDisplayItem[] = [];
  if (basics.phone.trim()) {
    list.push({
      key: 'phone',
      icon: <Phone className="resume-contact-icon h-[0.9em] w-[0.9em]" />,
      label: isEn ? 'Tel' : '电话',
      value: basics.phone.trim(),
    });
  }
  if (basics.email.trim()) {
    list.push({
      key: 'email',
      icon: <Mail className="resume-contact-icon h-[0.9em] w-[0.9em]" />,
      label: isEn ? 'Email' : '邮箱',
      value: basics.email.trim(),
    });
  }
  if (basics.location.trim()) {
    list.push({
      key: 'loc',
      icon: <MapPin className="resume-contact-icon h-[0.9em] w-[0.9em]" />,
      label: isEn ? 'City' : '城市',
      value: basics.location.trim(),
    });
  }
  if (basics.website?.trim()) {
    list.push({
      key: 'web',
      icon: <Globe className="resume-contact-icon h-[0.9em] w-[0.9em]" />,
      label: isEn ? 'Web' : '主页',
      value: cleanDisplayUrl(basics.website.trim()),
    });
  }
  if (basics.github?.trim()) {
    list.push({
      key: 'gh',
      icon: <Github className="resume-contact-icon h-[0.9em] w-[0.9em]" />,
      label: 'GitHub',
      value: cleanDisplayUrl(basics.github.trim()),
    });
  }
  return list;
}

interface AdaptiveAvatarBoxProps {
  basics: ResumeBasics;
  forceCircle?: boolean;
  widthMm?: number;
  heightMm?: number;
  borderColor?: string;
  className?: string;
}

export function AdaptiveAvatarBox({
  basics,
  forceCircle = false,
  widthMm = 23.5,
  heightMm = 30.5,
  borderColor,
  className,
}: AdaptiveAvatarBoxProps): React.ReactElement | null {
  if (!shouldRenderAvatar(basics) || !basics.avatar) return null;

  const isCircle = forceCircle || basics.avatarShape === 'circle';
  const radiusClass = forceCircle ? 'rounded-full' : getAvatarRadiusClass(basics.avatarShape);
  const w = isCircle ? `${Math.round((widthMm + 2) * 10) / 10}mm` : `${widthMm}mm`;
  const h = isCircle ? `${Math.round((widthMm + 2) * 10) / 10}mm` : `${heightMm}mm`;

  return (
    <div
      className={cn('shrink-0 overflow-hidden bg-slate-100 shadow-xs', radiusClass, className)}
      style={{
        width: w,
        height: h,
        border: borderColor ? `1.5px solid ${borderColor}` : '1px solid #d5dbe3',
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        data-resume-avatar="true"
        src={basics.avatar}
        alt={`${basics.name || '个人'}证件照`}
        className="h-full w-full object-cover object-top"
      />
    </div>
  );
}

interface StandardItemRowProps {
  item: ResumeItem;
  primary: string;
  isEn: boolean;
  showItemTags: boolean;
  entryLayout?: EntryHeaderLayout;
  tagStyle?: 'inline' | 'pill';
  monochrome?: boolean;
  accentOrg?: boolean;
  hideDateInHeader?: boolean;
  compactSkillBars?: boolean;
}

export function StandardItemRow({
  item,
  primary,
  isEn,
  showItemTags,
  entryLayout = 'two-col',
  tagStyle = 'inline',
  monochrome = false,
  accentOrg = false,
  hideDateInHeader = false,
  compactSkillBars = false,
}: StandardItemRowProps): React.ReactElement {
  const nonEmptyBullets = item.description.filter((line) => line.trim().length > 0);
  const tags = showItemTags ? (item.tags ?? []).filter((t) => t.trim().length > 0) : [];
  const hasHeader = Boolean(
    item.title.trim() || item.subtitle?.trim() || item.dateRange.trim() || item.location?.trim()
  );

  return (
    <div className="resume-item min-w-0">
      {hasHeader &&
        (entryLayout === 'three-col' && !hideDateInHeader ? (
          <div
            className="grid grid-cols-[minmax(76px,auto)_minmax(0,1fr)_minmax(0,auto)] items-baseline gap-x-3"
            style={{ fontSize: '0.98em' }}
          >
            <span
              className="font-medium whitespace-nowrap text-[#64748b] tabular-nums"
              style={{ fontSize: '0.88em' }}
            >
              {item.dateRange}
            </span>
            <h3
              className="min-w-0 font-bold [overflow-wrap:anywhere]"
              style={{ color: accentOrg && !monochrome ? primary : '#0f172a' }}
            >
              {item.subtitle || item.title}
              {item.location ? (
                <span className="font-normal text-[#64748b]" style={{ fontSize: '0.88em' }}>
                  {' · '}
                  {item.location}
                </span>
              ) : null}
            </h3>
            {item.subtitle && item.title ? (
              <span
                className="min-w-0 max-w-[200px] text-right font-semibold [overflow-wrap:anywhere]"
                style={{ color: monochrome ? '#1f2937' : primary, fontSize: '0.93em' }}
              >
                {item.title}
              </span>
            ) : (
              <span />
            )}
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h3
                className="font-bold [overflow-wrap:anywhere]"
                style={{
                  fontSize: '1.03em',
                  color: accentOrg && !monochrome ? primary : '#0f172a',
                }}
              >
                {item.subtitle ? (
                  <>
                    <span>{item.subtitle}</span>
                    {item.title && (
                      <span
                        className="font-medium text-[#334155]"
                        style={{ fontSize: '0.94em' }}
                      >
                        {' · '}
                        {item.title}
                      </span>
                    )}
                  </>
                ) : (
                  item.title
                )}
              </h3>
            </div>
            {!hideDateInHeader && (item.dateRange || item.location) && (
              <div
                className="max-w-[44%] shrink-0 text-right text-[#64748b] tabular-nums [overflow-wrap:anywhere]"
                style={{ fontSize: '0.86em' }}
              >
                <span className="whitespace-nowrap">{item.dateRange}</span>
                {item.location && (
                  <span className="text-[#94a3b8]">
                    {item.dateRange ? ' | ' : ''}
                    {item.location}
                  </span>
                )}
              </div>
            )}
          </div>
        ))}

      <SkillBarsGrid
        bars={item.skillBars}
        primary={monochrome ? '#1f2937' : primary}
        compact={compactSkillBars}
      />

      {nonEmptyBullets.length > 0 && (
        <ul
          className="mt-1 space-y-0.5 pl-[1.1em] text-[#334155]"
          style={{ fontSize: '0.94em', listStyleType: 'disc' }}
        >
          {nonEmptyBullets.map((line, idx) => (
            <li key={idx} className="pl-0.5 [overflow-wrap:anywhere] marker:text-slate-400">
              <MarkdownText text={line} strongClassName="font-semibold text-[#0f172a]" />
            </li>
          ))}
        </ul>
      )}

      {tags.length > 0 &&
        (tagStyle === 'pill' ? (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {tags.map((tag, idx) => (
              <span
                key={`${tag}-${idx}`}
                className="rounded px-1.5 py-0.5 font-medium"
                style={{
                  fontSize: '0.78em',
                  backgroundColor: monochrome ? '#f1f5f9' : hexToRgba(primary, 0.09),
                  color: monochrome ? '#334155' : primary,
                }}
              >
                {tag}
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-1 text-[#64748b]" style={{ fontSize: '0.82em' }}>
            <span className="font-medium text-[#475569]">{isEn ? 'Keywords: ' : '关键词：'}</span>
            {tags.join(' · ')}
          </p>
        ))}
    </div>
  );
}
