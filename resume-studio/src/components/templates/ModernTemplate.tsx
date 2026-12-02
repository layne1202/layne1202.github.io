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
} from './templateUtils';

export function ModernTemplate({
  version,
  interactive = false,
  onBasicsClick,
  onSectionClick,
}: ResumeTemplateProps): React.ReactElement {
  const { basics, themeConfig } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const visibleSections = getVisibleSections(version);
  const padMm = themeConfig.pagePadding;
  const hasAvatar = shouldRenderAvatar(basics);
  const isCircleAvatar = basics.avatarShape === 'circle';
  const avatarRadius = getAvatarRadiusClass(basics.avatarShape);
  const isEn = themeConfig.locale === 'en';
  const showItemTags = themeConfig.showItemTags !== false;
  const itemGap = themeConfig.itemGap ?? 9;

  const rawContacts: Array<{ key: string; icon: React.ReactNode; value: string } | null> = [
    basics.phone ? { key: 'phone', icon: <Phone className="resume-contact-icon h-[0.9em] w-[0.9em]" />, value: basics.phone } : null,
    basics.email ? { key: 'email', icon: <Mail className="resume-contact-icon h-[0.9em] w-[0.9em]" />, value: basics.email } : null,
    basics.location ? { key: 'loc', icon: <MapPin className="resume-contact-icon h-[0.9em] w-[0.9em]" />, value: basics.location } : null,
    basics.website
      ? { key: 'web', icon: <Globe className="resume-contact-icon h-[0.9em] w-[0.9em]" />, value: cleanDisplayUrl(basics.website) }
      : null,
    basics.github
      ? { key: 'gh', icon: <Github className="resume-contact-icon h-[0.9em] w-[0.9em]" />, value: cleanDisplayUrl(basics.github) }
      : null,
  ];
  const contactItems = rawContacts.filter(
    (entry): entry is { key: string; icon: React.ReactNode; value: string } => entry !== null
  );

  const customMeta = buildExtendedBasicsMeta(basics, isEn);

  return (
    <article
      className={cn('resume-paper text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      {/* Modern Color-Block Top Banner with Adaptive Portrait Photo */}
      <header
        data-resume-target="basics"
        onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
        className={cn('text-white transition-opacity', interactive && 'cursor-pointer hover:opacity-98')}
        style={{
          backgroundColor: primary,
          paddingTop: `${Math.max(7, Math.round(padMm * 0.62))}mm`,
          paddingBottom: `${Math.max(6.5, Math.round(padMm * 0.56))}mm`,
          paddingLeft: `${padMm}mm`,
          paddingRight: `${padMm}mm`,
        }}
      >
        <div className="flex items-center justify-between gap-5">
          <div className="min-w-0 flex-1">
            <h1
              className="font-bold tracking-[0.05em] text-white"
              style={{ fontSize: '1.95em', lineHeight: 1.18 }}
            >
              {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
            </h1>
            {basics.label && (
              <p className="mt-1 font-medium text-white/90" style={{ fontSize: '0.98em' }}>
                {basics.label}
              </p>
            )}

            {contactItems.length > 0 && (
              <div
                className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/20 pt-2 text-white/92"
                style={{ fontSize: '0.88em' }}
              >
                {contactItems.map((entry) => (
                  <span key={entry.key} className="inline-flex items-center gap-1.5">
                    <span className="opacity-80">{entry.icon}</span>
                    <span>{entry.value}</span>
                  </span>
                ))}
              </div>
            )}

            {customMeta.length > 0 && (
              <div
                className="mt-1 flex flex-wrap items-center gap-y-0.5 text-white/82"
                style={{ fontSize: '0.84em' }}
              >
                {customMeta.map((text, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span className="mx-2 text-white/35">·</span>}
                    <span>{text}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {/* Adaptive Right-Side Portrait */}
          {hasAvatar && basics.avatar && (
            <div
              className={cn(
                'shrink-0 overflow-hidden border-2 border-white/85 bg-white/10 shadow-md',
                avatarRadius
              )}
              style={{
                width: isCircleAvatar ? '25mm' : '23mm',
                height: isCircleAvatar ? '25mm' : '29.5mm',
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
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <div
        style={{
          paddingTop: `${Math.max(7, Math.round(padMm * 0.6))}mm`,
          paddingBottom: `${padMm}mm`,
          paddingLeft: `${padMm}mm`,
          paddingRight: `${padMm}mm`,
        }}
      >
        {/* Executive Summary Callout */}
        {basics.summary && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'mb-3 rounded-r-md px-3 py-2 text-[#334155]',
              interactive && 'cursor-pointer'
            )}
            style={{
              backgroundColor: hexToRgba(primary, 0.055),
              borderLeft: `3.5px solid ${primary}`,
              fontSize: '0.94em',
            }}
          >
            <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
          </div>
        )}

        <div
          className="flex flex-col"
          style={{
            gap: `${themeConfig.sectionGap}px`,
          }}
        >
          {visibleSections.map((section) => (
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
              {/* Modern Accent-Bar Section Header */}
              <div className="section-heading mb-2 flex items-center gap-2.5">
                <span
                  className="h-[1.1em] w-1 shrink-0 rounded-full"
                  style={{ backgroundColor: primary }}
                />
                <h2
                  className={cn(
                    'shrink-0 font-bold tracking-[0.03em]',
                    isEn && 'uppercase tracking-[0.05em]'
                  )}
                  style={{ fontSize: '1.12em', color: primary }}
                >
                  {section.title}
                </h2>
                <div
                  className="h-[1px] flex-1"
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
                    <div key={item.id} className="resume-item">
                      {hasHeader && (
                        <div className="flex items-baseline justify-between gap-x-3">
                          <div className="min-w-0 flex-1">
                            {item.title && (
                              <span
                                className="font-bold text-[#111827]"
                                style={{ fontSize: '1.02em' }}
                              >
                                {item.title}
                              </span>
                            )}
                            {item.subtitle && (
                              <span
                                className="font-medium"
                                style={{ fontSize: '0.94em', color: primary }}
                              >
                                {item.title ? ' · ' : ''}
                                {item.subtitle}
                              </span>
                            )}
                          </div>

                          {(item.dateRange || item.location) && (
                            <div
                              className="flex shrink-0 items-center gap-1.5 text-right tabular-nums"
                              style={{ fontSize: '0.85em' }}
                            >
                              {item.location && (
                                <span className="text-[#64748b]">{item.location}</span>
                              )}
                              {item.dateRange && (
                                <span
                                  className="rounded px-1.5 py-0.5 font-medium whitespace-nowrap"
                                  style={{
                                    backgroundColor: hexToRgba(primary, 0.08),
                                    color: primary,
                                  }}
                                >
                                  {item.dateRange}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <SkillBarsGrid bars={item.skillBars} primary={primary} />

                      {nonEmptyBullets.length > 0 && (
                        <ul className={cn('space-y-0.5 text-[#334155]', hasHeader && 'mt-1.5')}>
                          {nonEmptyBullets.map((line, bIdx) => (
                            <li
                              key={bIdx}
                              className="flex items-start gap-2"
                              style={{ fontSize: '0.96em' }}
                            >
                              <span
                                className="mt-[0.58em] h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: hexToRgba(primary, 0.72) }}
                              />
                              <MarkdownText
                                text={line}
                                className="flex-1"
                                strongClassName="font-semibold text-[#0f172a]"
                              />
                            </li>
                          ))}
                        </ul>
                      )}

                      {tags.length > 0 && (
                        <div
                          className={cn(
                            'mt-1.5 flex flex-wrap items-center gap-1.5',
                            nonEmptyBullets.length > 0 && 'pl-3.5'
                          )}
                        >
                          {tags.map((tag, tIdx) => (
                            <span
                              key={`${tag}-${tIdx}`}
                              className="rounded px-1.5 py-0.5 font-medium"
                              style={{
                                fontSize: '0.78em',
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
        </div>
      </div>
    </article>
  );
}
