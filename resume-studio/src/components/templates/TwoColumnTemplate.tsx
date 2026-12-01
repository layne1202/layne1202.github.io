'use client';

import React from 'react';
import { Github, Globe, Mail, MapPin, Phone } from 'lucide-react';
import { MarkdownText } from '@/lib/markdown';
import { cn, hexToRgba, normalizeHex } from '@/lib/utils';
import { SkillBarsGrid } from './SharedParts';
import {
  buildExtendedBasicsMeta,
  cleanDisplayUrl,
  getAvatarRadiusClass,
  getFontClassName,
  getPaperStyle,
  getVisibleSections,
  shouldRenderAvatar,
  type ResumeTemplateProps,
  type VisibleSection,
} from './templateUtils';

const SIDEBAR_SECTION_TYPES = new Set(['education', 'skills', 'custom']);

export function TwoColumnTemplate({
  version,
  interactive = false,
  onBasicsClick,
  onSectionClick,
}: ResumeTemplateProps): React.ReactElement {
  const { basics, themeConfig } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const visibleSections = getVisibleSections(version);
  const hasAvatar = shouldRenderAvatar(basics);
  const isCircleAvatar = basics.avatarShape === 'circle';
  const avatarRadius = getAvatarRadiusClass(basics.avatarShape);
  const isEn = themeConfig.locale === 'en';
  const showItemTags = themeConfig.showItemTags !== false;
  const itemGap = themeConfig.itemGap ?? 9;

  const sidebarSections: VisibleSection[] = [];
  const mainSections: VisibleSection[] = [];

  visibleSections.forEach((sec) => {
    if (SIDEBAR_SECTION_TYPES.has(sec.type)) {
      sidebarSections.push(sec);
    } else {
      mainSections.push(sec);
    }
  });

  // Smart column balancing when user has no experience/project sections:
  // keep skills compact in the 30% sidebar and promote education/custom sections to 70% main
  if (mainSections.length === 0 && sidebarSections.length > 1) {
    const keptInSidebar: VisibleSection[] = [];
    for (const sec of sidebarSections) {
      if (sec.type === 'skills' && keptInSidebar.length < 2) {
        keptInSidebar.push(sec);
      } else {
        mainSections.push(sec);
      }
    }
    if (keptInSidebar.length === 0 && mainSections.length > 1) {
      const fallbackSide = mainSections.pop();
      if (fallbackSide) keptInSidebar.push(fallbackSide);
    }
    sidebarSections.length = 0;
    sidebarSections.push(...keptInSidebar);
  }

  const padMm = themeConfig.pagePadding;
  // Clamp sidebar horizontal padding so high pagePadding (24-30mm) never crushes the 30% column
  const sidePadH = Math.min(9, Math.max(5.5, Math.round(padMm * 0.5)));
  const mainPadH = Math.min(18, Math.max(9, Math.round(padMm * 0.85)));

  const rawContacts: Array<{ key: string; icon: React.ReactNode; value: string } | null> = [
    basics.phone ? { key: 'phone', icon: <Phone className="h-[0.95em] w-[0.95em]" />, value: basics.phone } : null,
    basics.email ? { key: 'email', icon: <Mail className="h-[0.95em] w-[0.95em]" />, value: basics.email } : null,
    basics.location ? { key: 'loc', icon: <MapPin className="h-[0.95em] w-[0.95em]" />, value: basics.location } : null,
    basics.website
      ? { key: 'web', icon: <Globe className="h-[0.95em] w-[0.95em]" />, value: cleanDisplayUrl(basics.website) }
      : null,
    basics.github
      ? { key: 'gh', icon: <Github className="h-[0.95em] w-[0.95em]" />, value: cleanDisplayUrl(basics.github) }
      : null,
  ];
  const contactItems = rawContacts.filter(
    (entry): entry is { key: string; icon: React.ReactNode; value: string } => entry !== null
  );

  const extendedMeta = buildExtendedBasicsMeta(basics, isEn);

  return (
    <article
      className={cn(
        'resume-paper grid grid-cols-[30%_70%] text-[#2c333d]',
        getFontClassName(themeConfig)
      )}
      style={getPaperStyle(version, false)}
    >
      {/* Left 30% Compact Sidebar */}
      <aside
        className="flex min-w-0 flex-col border-r"
        style={{
          backgroundColor: hexToRgba(primary, 0.055),
          borderColor: hexToRgba(primary, 0.16),
          borderTop: `4px solid ${primary}`,
          paddingTop: `${Math.max(8, Math.round(padMm * 0.72))}mm`,
          paddingBottom: `${padMm}mm`,
          paddingLeft: `${sidePadH}mm`,
          paddingRight: `${sidePadH}mm`,
          gap: `${Math.max(10, themeConfig.sectionGap)}px`,
        }}
      >
        {/* Identity + Adaptive Centered Portrait */}
        <div
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn(
            'rounded transition-colors',
            interactive && 'cursor-pointer hover:bg-white/45'
          )}
        >
          {hasAvatar && basics.avatar && (
            <div className="mb-3 flex justify-center">
              <div
                className={cn(
                  'overflow-hidden border-2 border-white bg-white shadow-sm',
                  avatarRadius
                )}
                style={{
                  width: isCircleAvatar ? '27mm' : '24mm',
                  height: isCircleAvatar ? '27mm' : '31mm',
                  boxShadow: `0 2px 8px ${hexToRgba(primary, 0.16)}`,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={basics.avatar}
                  alt={`${basics.name || '个人'}证件照`}
                  className="h-full w-full object-cover object-top"
                />
              </div>
            </div>
          )}

          <div className={cn(hasAvatar && 'text-center')}>
            <h1
              className="font-bold tracking-[0.04em] text-[#111827]"
              style={{ fontSize: '1.75em', lineHeight: 1.2 }}
            >
              {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
            </h1>
            {basics.label && (
              <p
                className="mt-1 font-medium"
                style={{ fontSize: '0.88em', color: primary, lineHeight: 1.38 }}
              >
                {basics.label}
              </p>
            )}
            <div
              className={cn('mt-2 h-[2px] w-10 rounded-full', hasAvatar && 'mx-auto')}
              style={{ backgroundColor: primary }}
            />
          </div>
        </div>

        {/* Contact Stack (Safe anywhere-wrap for long emails/URLs) */}
        {(contactItems.length > 0 || extendedMeta.length > 0) && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'section-block section-block-compact min-w-0 space-y-1.5',
              interactive && 'cursor-pointer'
            )}
            style={{ fontSize: '0.8em' }}
          >
            <h2
              className="section-heading font-bold uppercase tracking-wider"
              style={{ fontSize: '0.96em', color: primary }}
            >
              {isEn ? 'Contact' : '联系方式'}
            </h2>
            <div className="space-y-1.5 text-[#334155]">
              {contactItems.map((entry) => (
                <div key={entry.key} className="flex min-w-0 items-start gap-1.5 leading-snug">
                  <span className="mt-0.5 shrink-0" style={{ color: primary }}>
                    {entry.icon}
                  </span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{entry.value}</span>
                </div>
              ))}
              {extendedMeta.map((text, idx) => (
                <div key={idx} className="min-w-0 [overflow-wrap:anywhere] text-[#475569]">
                  {text}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Sidebar Sections */}
        {sidebarSections.map((section) => (
          <section
            key={section.id}
            onClick={
              interactive && onSectionClick ? () => onSectionClick(section.id) : undefined
            }
            className={cn(
              'section-block min-w-0 rounded transition-colors',
              section.items.length <= 1 && 'section-block-compact',
              interactive && 'cursor-pointer hover:bg-white/50'
            )}
          >
            <h2
              className={cn(
                'section-heading mb-2 border-b pb-1 font-bold tracking-[0.03em]',
                isEn && 'uppercase tracking-[0.05em]'
              )}
              style={{
                fontSize: '0.98em',
                color: primary,
                borderColor: hexToRgba(primary, 0.25),
              }}
            >
              {section.title}
            </h2>

            <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
              {section.items.map((item) => {
                const nonEmptyBullets = item.description.filter(
                  (line) => line.trim().length > 0
                );
                const tags = showItemTags
                  ? (item.tags ?? []).filter((t) => t.trim().length > 0)
                  : [];

                return (
                  <div key={item.id} className="resume-item min-w-0">
                    {item.title && (
                      <h3
                        className="font-bold text-[#111827]"
                        style={{ fontSize: '0.94em', lineHeight: 1.3 }}
                      >
                        {item.title}
                      </h3>
                    )}
                    {item.subtitle && (
                      <p className="text-[#475569]" style={{ fontSize: '0.86em' }}>
                        {item.subtitle}
                      </p>
                    )}
                    {(item.dateRange || item.location) && (
                      <p
                        className="mt-0.5 tabular-nums text-[#64748b]"
                        style={{ fontSize: '0.8em' }}
                      >
                        {item.dateRange}
                        {item.dateRange && item.location ? ' · ' : ''}
                        {item.location}
                      </p>
                    )}

                    <SkillBarsGrid bars={item.skillBars} primary={primary} compact />

                    {nonEmptyBullets.length > 0 && (
                      <ul
                        className={cn(
                          'space-y-0.5 text-[#334155]',
                          (item.title || item.subtitle || item.dateRange) && 'mt-1'
                        )}
                        style={{ fontSize: '0.86em' }}
                      >
                        {nonEmptyBullets.map((line, bIdx) => (
                          <li key={bIdx} className="leading-snug [overflow-wrap:anywhere]">
                            <MarkdownText
                              text={line}
                              strongClassName="font-semibold text-[#0f172a]"
                            />
                          </li>
                        ))}
                      </ul>
                    )}

                    {tags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {tags.map((tag, tIdx) => (
                          <span
                            key={`${tag}-${tIdx}`}
                            className="rounded px-1.5 py-0.5 font-medium"
                            style={{
                              fontSize: '0.75em',
                              backgroundColor: '#ffffff',
                              color: primary,
                              border: `1px solid ${hexToRgba(primary, 0.24)}`,
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </aside>

      {/* Right 70% Main Column */}
      <main
        className="flex min-w-0 flex-col bg-white"
        style={{
          borderTop: `4px solid ${hexToRgba(primary, 0.22)}`,
          paddingTop: `${Math.max(8, Math.round(padMm * 0.72))}mm`,
          paddingBottom: `${padMm}mm`,
          paddingLeft: `${mainPadH}mm`,
          paddingRight: `${mainPadH}mm`,
          gap: `${themeConfig.sectionGap}px`,
        }}
      >
        {/* Executive Summary at top of Main Column */}
        {basics.summary && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'section-block section-block-compact rounded-md px-3 py-2 text-[#334155]',
              interactive && 'cursor-pointer'
            )}
            style={{
              backgroundColor: hexToRgba(primary, 0.045),
              borderLeft: `3px solid ${primary}`,
              fontSize: '0.94em',
            }}
          >
            <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
          </div>
        )}

        {mainSections.map((section) => (
          <section
            key={section.id}
            onClick={
              interactive && onSectionClick ? () => onSectionClick(section.id) : undefined
            }
            className={cn(
              'section-block rounded transition-colors',
              section.items.length <= 1 && 'section-block-compact',
              interactive && 'cursor-pointer hover:bg-slate-50/70'
            )}
          >
            <div className="section-heading mb-2 flex items-center gap-2">
              <h2
                className={cn(
                  'shrink-0 font-bold tracking-[0.03em]',
                  isEn && 'uppercase tracking-[0.05em]'
                )}
                style={{ fontSize: '1.08em', color: primary }}
              >
                {section.title}
              </h2>
              <div
                className="h-[1.5px] flex-1"
                style={{ backgroundColor: hexToRgba(primary, 0.22) }}
              />
            </div>

            <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
              {section.items.map((item) => {
                const nonEmptyBullets = item.description.filter(
                  (line) => line.trim().length > 0
                );
                const tags = showItemTags
                  ? (item.tags ?? []).filter((t) => t.trim().length > 0)
                  : [];
                const hasHeader = Boolean(
                  item.title.trim() ||
                    item.subtitle?.trim() ||
                    item.dateRange.trim() ||
                    item.location?.trim()
                );

                return (
                  <div
                    key={item.id}
                    className="resume-item relative pl-3.5"
                    style={{ borderLeft: `2px solid ${hexToRgba(primary, 0.22)}` }}
                  >
                    <span
                      className="absolute top-[0.46em] -left-[calc(0.28em+1px)] h-[0.56em] w-[0.56em] rounded-full ring-2 ring-white"
                      style={{ backgroundColor: primary }}
                    />

                    {hasHeader && (
                      <div className="flex items-baseline justify-between gap-x-3">
                        <div className="min-w-0 flex-1">
                          {item.title && (
                            <h3
                              className="font-bold text-[#111827]"
                              style={{ fontSize: '1.01em' }}
                            >
                              {item.title}
                            </h3>
                          )}
                          {item.subtitle && (
                            <p
                              className="font-medium text-[#475569]"
                              style={{ fontSize: '0.9em' }}
                            >
                              {item.subtitle}
                            </p>
                          )}
                        </div>

                        {(item.dateRange || item.location) && (
                          <div
                            className="shrink-0 text-right tabular-nums text-[#64748b]"
                            style={{ fontSize: '0.84em' }}
                          >
                            {item.dateRange && <div>{item.dateRange}</div>}
                            {item.location && (
                              <div className="text-[#94a3b8]" style={{ fontSize: '0.92em' }}>
                                {item.location}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <SkillBarsGrid bars={item.skillBars} primary={primary} />

                    {nonEmptyBullets.length > 0 && (
                      <ul
                        className={cn(
                          'space-y-0.5 pl-3.5 text-[#334155]',
                          hasHeader && 'mt-1'
                        )}
                      >
                        {nonEmptyBullets.map((line, bIdx) => (
                          <li
                            key={bIdx}
                            className="list-disc marker:text-[#94a3b8]"
                            style={{ fontSize: '0.94em' }}
                          >
                            <MarkdownText
                              text={line}
                              strongClassName="font-semibold text-[#0f172a]"
                            />
                          </li>
                        ))}
                      </ul>
                    )}

                    {tags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {tags.map((tag, tIdx) => (
                          <span
                            key={`${tag}-${tIdx}`}
                            className="rounded px-1.5 py-0.5 font-medium"
                            style={{
                              fontSize: '0.76em',
                              backgroundColor: hexToRgba(primary, 0.075),
                              color: primary,
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        {visibleSections.length === 0 && (
          <div className="rounded-lg border border-dashed border-slate-300 p-10 text-center text-slate-400">
            {isEn
              ? 'No visible sections yet. Enable a module or add items in the bottom editor.'
              : '当前版本尚未开启任何模块，请在下方编辑区开启模块开关或添加经历。'}
          </div>
        )}
      </main>
    </article>
  );
}
