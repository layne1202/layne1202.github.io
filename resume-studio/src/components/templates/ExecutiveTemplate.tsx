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
  partitionTwoColumnSections,
  shouldRenderAvatar,
  type ResumeTemplateProps,
} from './templateUtils';

/**
 * Executive Dark-Sidebar Template (Inspired by YCResume's #1 most popular dark-left-column archetype):
 * Left 31% rich primary-colored executive sidebar with crisp white text + adaptive portrait;
 * Right 69% pure white structured experience & project main column.
 */
export function ExecutiveTemplate({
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

  const { sidebarSections, mainSections } = partitionTwoColumnSections(visibleSections, {
    baseSidebarWeight: 7.5 + (hasAvatar ? 3.5 : 0),
    preferEducationInSidebar: true,
    preferCustomInSidebar: false,
  });

  const padMm = themeConfig.pagePadding;
  const sidePadH = Math.min(9, Math.max(5.5, Math.round(padMm * 0.52)));
  const mainPadH = Math.min(18, Math.max(9.5, Math.round(padMm * 0.88)));

  const rawContacts: Array<{ key: string; icon: React.ReactNode; value: string } | null> = [
    basics.phone ? { key: 'phone', icon: <Phone className="resume-contact-icon h-[0.95em] w-[0.95em]" />, value: basics.phone } : null,
    basics.email ? { key: 'email', icon: <Mail className="resume-contact-icon h-[0.95em] w-[0.95em]" />, value: basics.email } : null,
    basics.location ? { key: 'loc', icon: <MapPin className="resume-contact-icon h-[0.95em] w-[0.95em]" />, value: basics.location } : null,
    basics.website
      ? { key: 'web', icon: <Globe className="resume-contact-icon h-[0.95em] w-[0.95em]" />, value: cleanDisplayUrl(basics.website) }
      : null,
    basics.github
      ? { key: 'gh', icon: <Github className="resume-contact-icon h-[0.95em] w-[0.95em]" />, value: cleanDisplayUrl(basics.github) }
      : null,
  ];
  const contactItems = rawContacts.filter(
    (entry): entry is { key: string; icon: React.ReactNode; value: string } => entry !== null
  );

  const extendedMeta = buildExtendedBasicsMeta(basics, isEn);

  return (
    <article
      className={cn(
        'resume-paper grid grid-cols-[minmax(0,31fr)_minmax(0,69fr)] text-[#2c333d]',
        getFontClassName(themeConfig)
      )}
      style={getPaperStyle(version, false)}
    >
      {/* Left 31% Deep Primary Executive Sidebar */}
      <aside
        className="flex min-w-0 flex-col text-white"
        style={{
          backgroundColor: primary,
          paddingTop: `${Math.max(8, Math.round(padMm * 0.92))}mm`,
          paddingBottom: `${padMm}mm`,
          paddingLeft: `${sidePadH}mm`,
          paddingRight: `${sidePadH}mm`,
          gap: `${Math.max(10, themeConfig.sectionGap)}px`,
        }}
      >
        {/* Identity + Adaptive White-Framed Portrait */}
        <div
          data-resume-target="basics"
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn('rounded transition-opacity', interactive && 'cursor-pointer hover:opacity-95')}
        >
          {hasAvatar && basics.avatar && (
            <div className="mb-3.5 flex justify-center">
              <div
                className={cn(
                  'overflow-hidden border-2 border-white/85 bg-white/10 shadow-md',
                  avatarRadius
                )}
                style={{
                  width: isCircleAvatar ? '27mm' : '24.5mm',
                  height: isCircleAvatar ? '27mm' : '31.5mm',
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
            </div>
          )}

          <div className={cn(hasAvatar && 'text-center')}>
            <h1
              className="font-bold tracking-[0.06em] text-white"
              style={{ fontSize: '1.82em', lineHeight: 1.2 }}
            >
              {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
            </h1>
            {basics.label && (
              <p
                className="mt-1.5 font-normal text-white/85"
                style={{ fontSize: '0.88em', lineHeight: 1.4 }}
              >
                {basics.label}
              </p>
            )}
          </div>
        </div>

        {/* Contact & Personal Meta */}
        {(contactItems.length > 0 || extendedMeta.length > 0) && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'section-block section-block-compact min-w-0 space-y-1.5',
              interactive && 'cursor-pointer'
            )}
            style={{ fontSize: '0.82em' }}
          >
            <h2
              className="section-heading border-b border-white/25 pb-1 font-bold uppercase tracking-wider text-white"
              style={{ fontSize: '0.96em' }}
            >
              {isEn ? 'Contact' : '个人信息'}
            </h2>
            <div className="space-y-1.5 text-white/90">
              {contactItems.map((entry) => (
                <div key={entry.key} className="flex min-w-0 items-start gap-1.5 leading-snug">
                  <span className="mt-0.5 shrink-0 opacity-80">{entry.icon}</span>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{entry.value}</span>
                </div>
              ))}
              {extendedMeta.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {extendedMeta.map((text, idx) => (
                    <span
                      key={idx}
                      className="rounded bg-white/14 px-1.5 py-0.5 text-white/92"
                      style={{ fontSize: '0.92em' }}
                    >
                      {text}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Sidebar Sections (Education / Skills) */}
        {sidebarSections.map((section) => (
          <section
            key={section.id}
            data-resume-target={section.id}
            onClick={
              interactive && onSectionClick ? () => onSectionClick(section.id) : undefined
            }
            className={cn(
              'section-block min-w-0 rounded transition-opacity',
              section.items.length <= 1 && 'section-block-compact',
              interactive && 'cursor-pointer hover:opacity-95'
            )}
          >
            <h2
              className={cn(
                'section-heading mb-2 border-b border-white/25 pb-1 font-bold tracking-[0.04em] text-white',
                isEn && 'uppercase tracking-[0.06em]'
              )}
              style={{ fontSize: '1.0em' }}
            >
              {section.title}
            </h2>

            <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
              {section.items.map((item) => {
                const nonEmptyBullets = item.description.filter((line) => line.trim().length > 0);
                const tags = showItemTags
                  ? (item.tags ?? []).filter((t) => t.trim().length > 0)
                  : [];

                return (
                  <div key={item.id} className="resume-item min-w-0">
                    {item.subtitle && (
                      <h3 className="font-bold text-white" style={{ fontSize: '0.94em' }}>
                        {item.subtitle}
                      </h3>
                    )}
                    {item.title && (
                      <p
                        className={cn(item.subtitle ? 'text-white/85' : 'font-bold text-white')}
                        style={{ fontSize: '0.88em' }}
                      >
                        {item.title}
                      </p>
                    )}
                    {(item.dateRange || item.location) && (
                      <p className="mt-0.5 tabular-nums text-white/68" style={{ fontSize: '0.8em' }}>
                        {[item.dateRange, item.location].filter(Boolean).join(' · ')}
                      </p>
                    )}

                    <SkillBarsGrid bars={item.skillBars} primary={primary} dark compact />

                    {nonEmptyBullets.length > 0 && (
                      <ul
                        className={cn(
                          'space-y-0.5 text-white/88',
                          (item.title || item.subtitle || item.dateRange) && 'mt-1'
                        )}
                        style={{ fontSize: '0.85em' }}
                      >
                        {nonEmptyBullets.map((line, bIdx) => (
                          <li key={bIdx} className="leading-snug [overflow-wrap:anywhere]">
                            <MarkdownText text={line} strongClassName="font-semibold text-white" />
                          </li>
                        ))}
                      </ul>
                    )}

                    {tags.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {tags.map((tag, tIdx) => (
                          <span
                            key={`${tag}-${tIdx}`}
                            className="rounded bg-white/15 px-1.5 py-0.5 text-white/95"
                            style={{ fontSize: '0.75em' }}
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

      {/* Right 69% Crisp White Main Column */}
      <main
        className="flex min-w-0 flex-col bg-white"
        style={{
          paddingTop: `${Math.max(8, Math.round(padMm * 0.92))}mm`,
          paddingBottom: `${padMm}mm`,
          paddingLeft: `${mainPadH}mm`,
          paddingRight: `${mainPadH}mm`,
          gap: `${themeConfig.sectionGap}px`,
        }}
      >
        {version.titleBar?.enabled && (
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-2">
            <span
              className="font-bold tracking-[0.12em]"
              style={{ fontSize: '1.1em', color: primary }}
            >
              {version.titleBar.title || '个人简历'}
            </span>
            {version.titleBar.slogan?.trim() && (
              <span className="text-slate-400" style={{ fontSize: '0.82em' }}>
                {version.titleBar.slogan.trim()}
              </span>
            )}
          </div>
        )}

        {basics.summary && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'section-block section-block-compact rounded-r-md px-3 py-2 text-[#334155]',
              interactive && 'cursor-pointer'
            )}
            style={{
              backgroundColor: hexToRgba(primary, 0.05),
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
            data-resume-target={section.id}
            onClick={
              interactive && onSectionClick ? () => onSectionClick(section.id) : undefined
            }
            className={cn(
              'section-block rounded transition-colors',
              section.items.length <= 1 && 'section-block-compact',
              interactive && 'cursor-pointer hover:bg-slate-50/70'
            )}
          >
            <div
              className="section-heading mb-2 flex items-center justify-between pb-1"
              style={{ borderBottom: `1.5px solid ${primary}` }}
            >
              <h2
                className={cn(
                  'font-bold tracking-[0.04em]',
                  isEn && 'uppercase tracking-[0.06em]'
                )}
                style={{ fontSize: '1.12em', color: primary }}
              >
                {section.title}
              </h2>
            </div>

            <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
              {section.items.map((item) => {
                const nonEmptyBullets = item.description.filter((line) => line.trim().length > 0);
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
                  <div key={item.id} className="resume-item">
                    {hasHeader && (
                      <div className="flex items-baseline justify-between gap-x-3">
                        <div className="min-w-0 flex-1">
                          {item.subtitle && (
                            <span
                              className="font-bold text-[#111827]"
                              style={{ fontSize: '1.02em' }}
                            >
                              {item.subtitle}
                            </span>
                          )}
                          {item.title && (
                            <span
                              className={cn(
                                item.subtitle
                                  ? 'font-medium text-[#334155]'
                                  : 'font-bold text-[#111827]'
                              )}
                              style={{ fontSize: item.subtitle ? '0.96em' : '1.02em' }}
                            >
                              {item.subtitle ? ' · ' : ''}
                              {item.title}
                            </span>
                          )}
                        </div>
                        {(item.dateRange || item.location) && (
                          <div
                            className="shrink-0 text-right tabular-nums text-[#64748b]"
                            style={{ fontSize: '0.86em' }}
                          >
                            {[item.dateRange, item.location].filter(Boolean).join(' | ')}
                          </div>
                        )}
                      </div>
                    )}

                    <SkillBarsGrid bars={item.skillBars} primary={primary} />

                    {nonEmptyBullets.length > 0 && (
                      <ul
                        className={cn('space-y-0.5 pl-4 text-[#334155]', hasHeader && 'mt-1')}
                      >
                        {nonEmptyBullets.map((line, bIdx) => (
                          <li
                            key={bIdx}
                            className="list-disc marker:text-[#94a3b8]"
                            style={{ fontSize: '0.95em' }}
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
                      <div
                        className={cn(
                          'mt-1.5 flex flex-wrap gap-1',
                          nonEmptyBullets.length > 0 && 'pl-4'
                        )}
                      >
                        {tags.map((tag, tIdx) => (
                          <span
                            key={`${tag}-${tIdx}`}
                            className="rounded px-1.5 py-0.5 font-medium"
                            style={{
                              fontSize: '0.76em',
                              backgroundColor: hexToRgba(primary, 0.08),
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
      </main>
    </article>
  );
}
