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

export type BannerSuiteVariant = 'diagonal-banner' | 'banner-split';

interface BannerSuiteTemplateProps extends ResumeTemplateProps {
  variant: BannerSuiteVariant;
}

/**
 * Top Full-Bleed Banner Suite (2 distinct high-impact archetypes):
 * - diagonal-banner (YC idx 4 / 112): Full-bleed colored top banner with crisp diagonal SVG white cut + circular icon badges
 * - banner-split (YC idx 27 / 137 & 38 / 102): Solid colored top banner + Swiss 20% / 80% left-label / right-content split body
 */
export function BannerSuiteTemplate({
  version,
  variant,
  interactive = false,
  onBasicsClick,
  onSectionClick,
}: BannerSuiteTemplateProps): React.ReactElement {
  const { basics, themeConfig } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const visibleSections = getVisibleSections(version);
  const padMm = themeConfig.pagePadding;
  const hasAvatar = shouldRenderAvatar(basics);
  const isEn = themeConfig.locale === 'en';
  const showItemTags = themeConfig.showItemTags !== false;
  const entryLayout = themeConfig.entryLayout ?? 'two-col';
  const itemGap = themeConfig.itemGap ?? 9;

  const contactItems = buildContactItems(basics, isEn);

  const extendedMeta = buildExtendedBasicsMeta(basics, isEn);
  const headerPadV = Math.max(8.5, Math.round(padMm * 0.62));

  return (
    <article
      className={cn('resume-paper text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      <ResumeTitleRibbon titleBar={version.titleBar} primary={primary} padMm={padMm} />

      {/* Full-Bleed Colored Banner Header */}
      <header
        data-resume-target="basics"
        onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
        className={cn('relative text-white', interactive && 'cursor-pointer')}
        style={{
          backgroundColor: primary,
          paddingTop: `${headerPadV}mm`,
          paddingBottom: variant === 'diagonal-banner' ? `${headerPadV + 4}mm` : `${headerPadV}mm`,
          paddingLeft: `${padMm}mm`,
          paddingRight: `${padMm}mm`,
        }}
      >
        <div className="relative z-10 flex items-center justify-between gap-5">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
              <h1
                className="font-bold tracking-[0.12em] text-white"
                style={{ fontSize: '2.0em', lineHeight: 1.2 }}
              >
                {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
              </h1>
              {basics.label && (
                <span className="font-normal text-white/90" style={{ fontSize: '0.96em' }}>
                  {basics.label}
                </span>
              )}
            </div>

            {variant === 'diagonal-banner' ? (
              <div
                className="mt-2.5 grid grid-cols-2 gap-x-5 gap-y-1.5 text-white/92"
                style={{ fontSize: '0.88em', lineHeight: 1.45 }}
              >
                {contactItems.map((entry) => (
                  <div key={entry.key} className="flex min-w-0 items-center gap-1.5 break-words">
                    <span className="shrink-0 opacity-85">{entry.icon}</span>
                    <span className="min-w-0 break-words">{entry.value}</span>
                  </div>
                ))}
                {extendedMeta.map((text, idx) => (
                  <div key={idx} className="min-w-0 break-words text-white/90">
                    {text}
                  </div>
                ))}
              </div>
            ) : (
              <div
                className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-white/90"
                style={{ fontSize: '0.88em', lineHeight: 1.5 }}
              >
                {[...contactItems.map((c) => c.value), ...extendedMeta].map((val, idx) => (
                  <React.Fragment key={idx}>
                    {idx > 0 && <span className="opacity-45">|</span>}
                    <span className="break-words">{val}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>

          {hasAvatar && (
            <AdaptiveAvatarBox
              basics={basics}
              widthMm={23.5}
              heightMm={30.5}
              borderColor="rgba(255,255,255,0.88)"
            />
          )}
        </div>

        {/* Crisp Vector Diagonal Cut (Print-Safe SVG Polygon) */}
        {variant === 'diagonal-banner' && (
          <svg
            aria-hidden
            viewBox="0 0 1000 38"
            preserveAspectRatio="none"
            className="pointer-events-none absolute right-0 bottom-0 left-0 h-[24px] w-full"
          >
            <polygon points="0,38 1000,0 1000,38" fill="#ffffff" />
          </svg>
        )}
      </header>

      {/* Main Content Area */}
      <div
        style={{
          paddingTop: `${Math.max(7, Math.round(padMm * 0.55))}mm`,
          paddingBottom: `${padMm}mm`,
          paddingLeft: `${padMm}mm`,
          paddingRight: `${padMm}mm`,
        }}
      >
        {basics.summary?.trim() && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'mb-4 rounded-md px-3.5 py-2 text-[#334155]',
              interactive && 'cursor-pointer'
            )}
            style={{
              fontSize: '0.94em',
              backgroundColor: hexToRgba(primary, 0.055),
              borderLeft: `3px solid ${primary}`,
            }}
          >
            <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
          </div>
        )}

        {variant === 'diagonal-banner' ? (
          <div className="flex flex-col" style={{ gap: `${themeConfig.sectionGap}px` }}>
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
                  interactive && 'cursor-pointer hover:bg-slate-50/50'
                )}
              >
                <div className="section-heading mb-2.5 flex items-center gap-2.5">
                  <span
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white shadow-xs"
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
                    style={{ fontSize: '1.06em', color: primary }}
                  >
                    {section.title}
                  </h2>
                  <div
                    className="h-[1px] flex-1"
                    style={{ backgroundColor: hexToRgba(primary, 0.24) }}
                  />
                </div>

                <div
                  className="section-items ml-3 flex flex-col border-l pl-4"
                  style={{
                    gap: `${itemGap}px`,
                    borderColor: hexToRgba(primary, 0.22),
                  }}
                >
                  {section.items.map((item) => (
                    <StandardItemRow
                      key={item.id}
                      item={item}
                      primary={primary}
                      isEn={isEn}
                      showItemTags={showItemTags}
                      entryLayout={entryLayout}
                      tagStyle="pill"
                      accentOrg
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          /* Banner Split: Swiss 20% / 80% Section Label & Content Rows */
          <div className="divide-y divide-slate-200">
            {visibleSections.map((section, idx) => (
              <section
                key={section.id}
                data-resume-target={section.id}
                onClick={
                  interactive && onSectionClick ? () => onSectionClick(section.id) : undefined
                }
                className={cn(
                  'section-block grid grid-cols-[minmax(0,20fr)_minmax(0,80fr)] gap-4 transition-colors',
                  section.items.length <= 1 && 'section-block-compact',
                  interactive && 'cursor-pointer hover:bg-slate-50/50'
                )}
                style={{
                  paddingTop: idx === 0 ? 0 : `${Math.max(5, Math.round(themeConfig.sectionGap * 0.68))}px`,
                  paddingBottom: `${Math.max(5, Math.round(themeConfig.sectionGap * 0.68))}px`,
                }}
              >
                <div className="section-heading min-w-0 pr-2">
                  <h2
                    className={cn('font-bold tracking-[0.04em]', isEn && 'uppercase')}
                    style={{ fontSize: '1.05em', color: primary, lineHeight: 1.35 }}
                  >
                    {section.title}
                  </h2>
                  <div
                    className="mt-1.5 h-[2.5px] w-7 rounded-full"
                    style={{ backgroundColor: primary }}
                  />
                </div>

                <div className="section-items flex min-w-0 flex-col" style={{ gap: `${itemGap}px` }}>
                  {section.items.map((item) => (
                    <StandardItemRow
                      key={item.id}
                      item={item}
                      primary={primary}
                      isEn={isEn}
                      showItemTags={showItemTags}
                      entryLayout={entryLayout}
                      tagStyle="inline"
                    />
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
