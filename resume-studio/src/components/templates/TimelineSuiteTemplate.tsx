'use client';

import React from 'react';
import { MarkdownText } from '@/lib/markdown';
import { cn, hexToRgba, normalizeHex } from '@/lib/utils';
import { SectionIcon } from './SectionIcon';
import { ResumeTitleRibbon } from './SharedParts';
import { AdaptiveAvatarBox, buildContactItems, StandardItemRow } from './TemplateItemParts';
import {
  buildExtendedBasicsMeta,
  getFontClassName,
  getPaperStyle,
  getVisibleSections,
  shouldRenderAvatar,
  type ResumeTemplateProps,
} from './templateUtils';

export type TimelineSuiteVariant = 'diamond-timeline' | 'boxed-timeline' | 'icon-spine';

interface TimelineSuiteTemplateProps extends ResumeTemplateProps {
  variant: TimelineSuiteVariant;
}

/**
 * Vertical Timeline & Split-Axis Suite (3 iconic YCResume timeline archetypes):
 * - diamond-timeline (YC idx 16 / 120): Left 128px gutter (section labels + dates) + vertical spine with rounded-square & 45° diamond nodes
 * - boxed-timeline (YC idx 29 / 121): Left portrait header + thick vertical spine + double-ring circular icons + outlined boxed gutter labels
 * - icon-spine (YC idx 32 / 131 & 39 / 126): Compact continuous left spine + solid circular section badges + small dot nodes
 */
export function TimelineSuiteTemplate({
  version,
  variant,
  interactive = false,
  onBasicsClick,
  onSectionClick,
}: TimelineSuiteTemplateProps): React.ReactElement {
  const { basics, themeConfig } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const visibleSections = getVisibleSections(version);
  const padMm = themeConfig.pagePadding;
  const hasAvatar = shouldRenderAvatar(basics);
  const isEn = themeConfig.locale === 'en';
  const showItemTags = themeConfig.showItemTags !== false;
  const itemGap = themeConfig.itemGap ?? 9;

  const contactItems = buildContactItems(basics, isEn);

  const extendedMeta = buildExtendedBasicsMeta(basics, isEn);

  const isGutterTimeline = variant === 'diamond-timeline' || variant === 'boxed-timeline';

  return (
    <article
      className={cn('resume-paper text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      <ResumeTitleRibbon titleBar={version.titleBar} primary={primary} padMm={padMm} />

      <div style={{ padding: `${padMm}mm` }}>
        {/* Header */}
        <header
          data-resume-target="basics"
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn(
            'flex items-start justify-between gap-5 pb-3.5 transition-colors',
            interactive && 'cursor-pointer hover:bg-slate-50/60'
          )}
        >
          {variant === 'boxed-timeline' && hasAvatar && (
            <AdaptiveAvatarBox basics={basics} widthMm={24} heightMm={30.5} borderColor={primary} />
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h1
                className="font-bold tracking-[0.08em]"
                style={{ fontSize: '1.95em', color: primary, lineHeight: 1.2 }}
              >
                {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
              </h1>
              {basics.label && (
                <span className="font-medium text-[#475569]" style={{ fontSize: '0.96em' }}>
                  {basics.label}
                </span>
              )}
            </div>

            <div
              className="mt-2.5 grid grid-cols-2 gap-x-5 gap-y-1 text-[#475569]"
              style={{ fontSize: '0.88em', lineHeight: 1.45 }}
            >
              {contactItems.map((entry) => (
                <div key={entry.key} className="flex min-w-0 items-center gap-1.5 break-words">
                  <span className="shrink-0" style={{ color: primary }}>
                    {entry.icon}
                  </span>
                  <span className="min-w-0 break-words">{entry.value}</span>
                </div>
              ))}
              {extendedMeta.map((text, idx) => (
                <div key={idx} className="min-w-0 break-words">
                  {text}
                </div>
              ))}
            </div>
          </div>

          {variant !== 'boxed-timeline' && hasAvatar && (
            <AdaptiveAvatarBox basics={basics} widthMm={23.5} heightMm={30} borderColor={primary} />
          )}
        </header>

        {basics.summary?.trim() && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn('mb-4 rounded px-3 py-1.5 text-[#334155]', interactive && 'cursor-pointer')}
            style={{
              fontSize: '0.93em',
              backgroundColor: hexToRgba(primary, 0.05),
              borderLeft: `2.5px solid ${primary}`,
            }}
          >
            <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
          </div>
        )}

        {/* Body: Left-Gutter Split Spine vs Compact Left Icon Spine */}
        {isGutterTimeline ? (
          <div className="mt-2 flex flex-col" style={{ gap: `${themeConfig.sectionGap}px` }}>
            {visibleSections.map((section) => (
              <section
                key={section.id}
                data-resume-target={section.id}
                onClick={
                  interactive && onSectionClick ? () => onSectionClick(section.id) : undefined
                }
                className={cn(
                  'section-block relative grid grid-cols-[140px_minmax(0,1fr)] transition-colors',
                  section.items.length <= 1 && 'section-block-compact',
                  interactive && 'cursor-pointer hover:bg-slate-50/40'
                )}
              >
                {/* Section Header Row */}
                <div className="section-heading flex items-center justify-end pr-4">
                  {variant === 'boxed-timeline' ? (
                    <h2
                      className={cn(
                        'w-full border-[1.5px] px-2 py-0.5 text-center font-bold tracking-[0.04em]',
                        isEn && 'uppercase'
                      )}
                      style={{
                        borderColor: primary,
                        color: primary,
                        fontSize: '0.94em',
                      }}
                    >
                      {section.title}
                    </h2>
                  ) : (
                    <h2
                      className={cn('text-right font-bold tracking-[0.04em]', isEn && 'uppercase')}
                      style={{ color: primary, fontSize: '0.98em' }}
                    >
                      {section.title}
                    </h2>
                  )}
                </div>

                {/* Right Spine Anchor + Top Rule */}
                <div
                  className="section-heading relative flex items-center pb-2 pl-5"
                  style={{
                    borderLeft:
                      variant === 'boxed-timeline'
                        ? `2.5px solid ${primary}`
                        : `1.5px solid ${hexToRgba(primary, 0.55)}`,
                  }}
                >
                  {/* Spine Node on Section Title */}
                  {variant === 'boxed-timeline' ? (
                    <span
                      className="absolute top-0 -left-[15px] inline-flex h-[28px] w-[28px] items-center justify-center rounded-full border-[2.5px] border-white text-white shadow-xs"
                      style={{ backgroundColor: primary, boxShadow: `0 0 0 1.5px ${primary}` }}
                    >
                      <SectionIcon
                        type={section.type}
                        title={section.title}
                        className="h-3.5 w-3.5"
                      />
                    </span>
                  ) : (
                    <span
                      className="absolute top-[3px] -left-[7.5px] h-[14px] w-[14px] rounded-[3px]"
                      style={{ backgroundColor: primary }}
                    />
                  )}

                  <div
                    className="h-[1px] w-full"
                    style={{ backgroundColor: hexToRgba(primary, 0.35) }}
                  />
                </div>

                {/* Timeline Items */}
                {section.items.map((item, idx) => (
                  <React.Fragment key={item.id}>
                    {/* Left Gutter Date */}
                    <div
                      className="pt-0.5 pr-4 text-right text-[#64748b] tabular-nums break-keep"
                      style={{
                        fontSize: '0.82em',
                        paddingBottom: idx === section.items.length - 1 ? 0 : `${itemGap}px`,
                      }}
                    >
                      {variant === 'diamond-timeline' ? item.dateRange : ''}
                    </div>

                    {/* Right Spine Column + Content */}
                    <div
                      className="relative pl-5"
                      style={{
                        borderLeft:
                          variant === 'boxed-timeline'
                            ? `2.5px solid ${primary}`
                            : `1.5px solid ${hexToRgba(primary, 0.55)}`,
                        paddingBottom: idx === section.items.length - 1 ? 0 : `${itemGap}px`,
                      }}
                    >
                      {/* Diamond or Dot Node */}
                      {variant === 'diamond-timeline' ? (
                        <span
                          aria-hidden
                          className="absolute top-[5px] -left-[5px] h-[9px] w-[9px] rotate-45"
                          style={{ backgroundColor: primary }}
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="absolute top-[6px] -left-[5px] h-[8px] w-[8px] rounded-full border-2 border-white"
                          style={{ backgroundColor: primary }}
                        />
                      )}

                      <StandardItemRow
                        item={item}
                        primary={primary}
                        isEn={isEn}
                        showItemTags={showItemTags}
                        entryLayout="two-col"
                        hideDateInHeader={variant === 'diamond-timeline'}
                        accentOrg={variant === 'diamond-timeline'}
                        tagStyle="inline"
                      />
                    </div>
                  </React.Fragment>
                ))}
              </section>
            ))}
          </div>
        ) : (
          /* Compact Icon Spine (YC idx 32 / 131) */
          <div
            className="mt-2 ml-3.5 flex flex-col border-l-[2px] pl-6"
            style={{
              gap: `${themeConfig.sectionGap}px`,
              borderColor: hexToRgba(primary, 0.38),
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
                  'section-block relative transition-colors',
                  section.items.length <= 1 && 'section-block-compact',
                  interactive && 'cursor-pointer hover:bg-slate-50/40'
                )}
              >
                {/* Straddling Circular Section Badge */}
                <div
                  className="section-heading relative mb-2.5 flex items-center pb-1"
                  style={{ borderBottom: `1px solid ${hexToRgba(primary, 0.25)}` }}
                >
                  <span
                    className="absolute -left-[39px] inline-flex h-[26px] w-[26px] items-center justify-center rounded-full border-2 border-white text-white shadow-xs"
                    style={{ backgroundColor: primary }}
                  >
                    <SectionIcon
                      type={section.type}
                      title={section.title}
                      className="h-3.5 w-3.5"
                    />
                  </span>
                  <h2
                    className={cn('font-bold tracking-[0.05em]', isEn && 'uppercase')}
                    style={{ fontSize: '1.05em', color: primary }}
                  >
                    {section.title}
                  </h2>
                </div>

                <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
                  {section.items.map((item) => (
                    <div key={item.id} className="relative">
                      <span
                        aria-hidden
                        className="absolute top-[6px] -left-[29.5px] h-[9px] w-[9px] rounded-full border-2 border-white"
                        style={{ backgroundColor: primary }}
                      />
                      <StandardItemRow
                        item={item}
                        primary={primary}
                        isEn={isEn}
                        showItemTags={showItemTags}
                        entryLayout={themeConfig.entryLayout ?? 'two-col'}
                        tagStyle="inline"
                      />
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
