'use client';

import React from 'react';
import { MarkdownText } from '@/lib/markdown';
import { cn, normalizeHex } from '@/lib/utils';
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

export function AcademicTemplate({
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
  const entryLayout = themeConfig.entryLayout ?? 'two-col';
  const showItemTags = themeConfig.showItemTags !== false;
  const itemGap = themeConfig.itemGap ?? 9;
  const padMm = themeConfig.pagePadding;

  const primaryContactRow: string[] = [
    basics.phone.trim(),
    basics.email.trim(),
    basics.location.trim(),
  ].filter(Boolean);

  const secondaryMetaRow: string[] = [
    ...buildExtendedBasicsMeta(basics, isEn),
    basics.website?.trim() ? cleanDisplayUrl(basics.website.trim()) : '',
    basics.github?.trim() ? cleanDisplayUrl(basics.github.trim()) : '',
  ].filter(Boolean);

  return (
    <article
      className={cn('resume-paper text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      <ResumeTitleRibbon titleBar={version.titleBar} primary={primary} padMm={padMm} />
      <div style={{ padding: `${padMm}mm` }}>
      {/* Classic Header with Adaptive Right-Side ID Photo Slot */}
      <header
        data-resume-target="basics"
        onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
        className={cn(
          'relative rounded transition-colors',
          interactive && 'cursor-pointer hover:bg-slate-50/70'
        )}
      >
        <div
          className="flex flex-col justify-center text-center transition-[padding] duration-150"
          style={{
            minHeight: hasAvatar ? (isCircleAvatar ? '29mm' : '33.5mm') : undefined,
            paddingRight: hasAvatar ? '31mm' : '0px',
          }}
        >
          <h1
            className="font-bold tracking-[0.06em] text-[#111827]"
            style={{ fontSize: '1.85em', lineHeight: 1.25 }}
          >
            {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
          </h1>

          {basics.label && (
            <p
              className="mt-1.5 font-medium"
              style={{ fontSize: '1.0em', color: primary }}
            >
              {basics.label}
            </p>
          )}

          {primaryContactRow.length > 0 && (
            <div
              className="mt-2 flex flex-wrap items-center justify-center gap-y-0.5 text-[#475569]"
              style={{ fontSize: '0.94em', lineHeight: 1.45 }}
            >
              {primaryContactRow.map((val, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'px-2.5 [overflow-wrap:anywhere]',
                    idx === 0 && 'pl-0',
                    idx === primaryContactRow.length - 1
                      ? 'pr-0'
                      : 'border-r border-slate-300'
                  )}
                >
                  {val}
                </span>
              ))}
            </div>
          )}

          {secondaryMetaRow.length > 0 && (
            <div
              className="mt-1 flex flex-wrap items-center justify-center gap-y-0.5 text-[#64748b]"
              style={{ fontSize: '0.9em', lineHeight: 1.45 }}
            >
              {secondaryMetaRow.map((val, idx) => (
                <span
                  key={idx}
                  className={cn(
                    'px-2.5 [overflow-wrap:anywhere]',
                    idx === 0 && 'pl-0',
                    idx === secondaryMetaRow.length - 1
                      ? 'pr-0'
                      : 'border-r border-slate-300'
                  )}
                >
                  {val}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Adaptive 1-Inch ID Portrait Photo */}
        {hasAvatar && basics.avatar && (
          <div
            className={cn(
              'absolute top-0 right-0 overflow-hidden border border-slate-200 bg-slate-50 shadow-2xs',
              avatarRadius
            )}
            style={{
              width: isCircleAvatar ? '28mm' : '25.5mm',
              height: isCircleAvatar ? '28mm' : '33mm',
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

        {basics.summary && (
          <div
            className="mt-2.5 border-t border-slate-200/90 pt-2 text-left text-[#334155]"
            style={{ fontSize: '0.95em' }}
          >
            <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
          </div>
        )}
      </header>

      {/* Sections */}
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
            onClick={interactive && onSectionClick ? () => onSectionClick(section.id) : undefined}
            className={cn(
              'section-block rounded transition-colors',
              section.items.length <= 1 && 'section-block-compact',
              interactive && 'cursor-pointer hover:bg-slate-50/70'
            )}
          >
            {/* Classic YCResume-Inspired Section Header: Crisp Bold Title + 1.25px Rule */}
            <div
              className="section-heading mb-2 pb-1"
              style={{ borderBottom: `1.25px solid ${primary}` }}
            >
              <h2
                className={cn('font-bold tracking-[0.04em]', isEn && 'uppercase tracking-[0.06em]')}
                style={{ fontSize: '1.16em', color: primary, lineHeight: 1.22 }}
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
                const useThreeCol =
                  entryLayout === 'three-col' &&
                  Boolean(item.dateRange.trim()) &&
                  Boolean(item.subtitle?.trim()) &&
                  Boolean(item.title.trim());

                return (
                  <div key={item.id} className="resume-item">
                    {/* Entry Header Row: Two-Col (right-pinned date) OR Classic YCResume Three-Col */}
                    {hasHeader &&
                      (useThreeCol ? (
                        <div className="grid grid-cols-[minmax(108px,auto)_minmax(0,1fr)_minmax(0,auto)] items-baseline gap-x-3">
                          <div
                            className="tabular-nums font-medium whitespace-nowrap text-[#475569]"
                            style={{ fontSize: '0.92em' }}
                          >
                            {item.dateRange}
                          </div>
                          <div
                            className="min-w-0 text-center font-bold text-[#0f172a] [overflow-wrap:anywhere]"
                            style={{ fontSize: '1.02em' }}
                          >
                            {item.subtitle}
                          </div>
                          <div
                            className="min-w-0 max-w-[200px] text-right font-semibold text-[#1e293b] [overflow-wrap:anywhere]"
                            style={{ fontSize: '0.96em' }}
                          >
                            {item.title}
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-baseline justify-between gap-x-4">
                          <div className="min-w-0 flex-1">
                            {item.subtitle && (
                              <span
                                className="font-bold text-[#111827]"
                                style={{ fontSize: '1.03em' }}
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
                                style={{ fontSize: item.subtitle ? '0.98em' : '1.03em' }}
                              >
                                {item.subtitle ? ' · ' : ''}
                                {item.title}
                              </span>
                            )}
                          </div>

                          {(item.dateRange || item.location) && (
                            <div
                              className="shrink-0 text-right tabular-nums text-[#64748b]"
                              style={{ fontSize: '0.92em' }}
                            >
                              {item.dateRange && <span>{item.dateRange}</span>}
                              {item.dateRange && item.location && (
                                <span className="mx-1.5 text-slate-300">|</span>
                              )}
                              {item.location && <span>{item.location}</span>}
                            </div>
                          )}
                        </div>
                      ))}

                    {/* Optional Skill Proficiency Bars */}
                    <SkillBarsGrid bars={item.skillBars} primary={primary} />

                    {/* Bullets */}
                    {nonEmptyBullets.length > 0 && (
                      <ul
                        className={cn(
                          'space-y-0.5 pl-4 text-[#334155]',
                          hasHeader && 'mt-1'
                        )}
                      >
                        {nonEmptyBullets.map((line, bIdx) => (
                          <li
                            key={bIdx}
                            className="list-disc marker:text-[#94a3b8]"
                            style={{ fontSize: '0.98em' }}
                          >
                            <MarkdownText
                              text={line}
                              strongClassName="font-semibold text-[#0f172a]"
                            />
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Restrained Inline Keywords (Localized & Optional) */}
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
