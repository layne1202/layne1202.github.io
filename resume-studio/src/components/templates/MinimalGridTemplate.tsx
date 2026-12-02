'use client';

import React from 'react';
import { MarkdownText } from '@/lib/markdown';
import { cn, hexToRgba, normalizeHex } from '@/lib/utils';
import { ResumeTitleRibbon, SkillBarsGrid } from './SharedParts';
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

/**
 * MinimalGrid Template (国企 / 研究所 / 学术条理风):
 * Crisp left-aligned structured 2-column info grid + right ID portrait +
 * full-width soft-tinted section bars with solid left accent.
 */
export function MinimalGridTemplate({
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

  const infoGridCells: string[] = [
    basics.phone.trim() ? `${isEn ? 'Tel: ' : '电话：'}${basics.phone.trim()}` : '',
    basics.email.trim() ? `${isEn ? 'Email: ' : '邮箱：'}${basics.email.trim()}` : '',
    basics.location.trim() ? `${isEn ? 'City: ' : '城市：'}${basics.location.trim()}` : '',
    ...buildExtendedBasicsMeta(basics, isEn),
    basics.website?.trim()
      ? `${isEn ? 'Web: ' : '主页：'}${cleanDisplayUrl(basics.website.trim())}`
      : '',
    basics.github?.trim() ? `GitHub: ${cleanDisplayUrl(basics.github.trim())}` : '',
  ].filter(Boolean);

  return (
    <article
      className={cn('resume-paper text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      <ResumeTitleRibbon titleBar={version.titleBar} primary={primary} padMm={padMm} />

      <div style={{ padding: `${padMm}mm` }}>
        {/* Left-Aligned Structured Grid Header + Adaptive Right Portrait */}
        <header
          data-resume-target="basics"
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn(
            'flex items-start justify-between gap-5 pb-3 transition-colors',
            interactive && 'cursor-pointer hover:bg-slate-50/70'
          )}
          style={{ borderBottom: `2px solid ${primary}` }}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1
                className="font-bold tracking-[0.06em] text-[#111827]"
                style={{ fontSize: '1.9em', lineHeight: 1.2 }}
              >
                {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
              </h1>
              {basics.label && (
                <span className="font-medium" style={{ fontSize: '0.98em', color: primary }}>
                  {basics.label}
                </span>
              )}
            </div>

            {infoGridCells.length > 0 && (
              <div
                className="mt-2.5 grid grid-cols-2 gap-x-5 gap-y-1 text-[#475569]"
                style={{ fontSize: '0.9em', lineHeight: 1.45 }}
              >
                {infoGridCells.map((cell, idx) => (
                  <div key={idx} className="min-w-0 break-words">
                    {cell}
                  </div>
                ))}
              </div>
            )}

            {basics.summary && (
              <p className="mt-2.5 text-[#334155]" style={{ fontSize: '0.94em' }}>
                <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
              </p>
            )}
          </div>

          {hasAvatar && basics.avatar && (
            <div
              className={cn(
                'shrink-0 overflow-hidden border border-slate-300 bg-slate-50',
                avatarRadius
              )}
              style={{
                width: isCircleAvatar ? '27mm' : '25mm',
                height: isCircleAvatar ? '27mm' : '32.5mm',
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
        </header>

        {/* Sections with Tinted Ribbon Header Bars */}
        <div
          className="flex flex-col"
          style={{
            marginTop: `${Math.max(10, themeConfig.sectionGap)}px`,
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
              {/* Full-Width Soft Tinted Section Title Bar */}
              <div
                className="section-heading mb-2.5 flex items-center px-2.5 py-1"
                style={{
                  backgroundColor: hexToRgba(primary, 0.08),
                  borderLeft: `4px solid ${primary}`,
                }}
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
                {section.items.map((item, itemIdx) => {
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
                      className={cn(
                        'resume-item px-1',
                        itemIdx > 0 && 'border-t border-slate-100 pt-2'
                      )}
                    >
                      {hasHeader && (
                        <div className="flex items-baseline justify-between gap-x-4">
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
                                style={{ fontSize: item.subtitle ? '0.97em' : '1.02em' }}
                              >
                                {item.subtitle ? ' ｜ ' : ''}
                                {item.title}
                              </span>
                            )}
                          </div>
                          {(item.dateRange || item.location) && (
                            <div
                              className="shrink-0 text-right tabular-nums text-[#64748b]"
                              style={{ fontSize: '0.9em' }}
                            >
                              {[item.dateRange, item.location].filter(Boolean).join(' · ')}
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
                              style={{ fontSize: '0.96em' }}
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
                            'mt-1 text-[#64748b]',
                            nonEmptyBullets.length > 0 && 'pl-4'
                          )}
                          style={{ fontSize: '0.86em' }}
                        >
                          <span className="font-medium text-[#475569]">
                            {isEn ? 'Keywords: ' : '关键词：'}
                          </span>
                          <span>{tags.join(' · ')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
