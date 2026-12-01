'use client';

import React from 'react';
import { MarkdownText } from '@/lib/markdown';
import { cn, darkenHex, hexToRgba, normalizeHex } from '@/lib/utils';
import { SectionIcon } from './SectionIcon';
import { ResumeTitleRibbon } from './SharedParts';
import { AdaptiveAvatarBox, buildContactItems, StandardItemRow } from './TemplateItemParts';
import {
  buildExtendedBasicsMeta,
  getFontClassName,
  getPaperStyle,
  getVisibleSections,
  shouldRenderAvatar,
  stripRoleLabelPrefix,
  type ResumeTemplateProps,
  type VisibleSection,
} from './templateUtils';

export type ClassicSuiteVariant =
  | 'formal-badge'
  | 'capsule-banner'
  | 'dual-header'
  | 'slashed-flag'
  | 'wall-street'
  | 'top-accent-clean';

interface ClassicSuiteTemplateProps extends ResumeTemplateProps {
  variant: ClassicSuiteVariant;
}

/**
 * Classic Single-Column Suite (6 iconic single-column archetypes):
 * - formal-badge (YC idx 5 / 123): Left portrait + top-right "| 个人简历 |" badge + grey bar with accent block
 * - capsule-banner (YC idx 3 / 105): Rounded navy top capsule + pill section headers over divider rule
 * - dual-header (YC idx 2 / 104): "个人简历 | Personal Resume" dual-tone primary+gold split bar
 * - slashed-flag (YC idx 30 / 106): Top-left dark RESUME badge + left guide rail + 3D folded slashed flag headers
 * - wall-street (WSO / Quant / IB): Ultra-clean high-density monochrome double-rule academic/finance layout
 * - top-accent-clean (YC idx 8 / 119 + 20 / 116): Slim top accent bar + vertical-divider split info header
 */
export function ClassicSuiteTemplate({
  version,
  variant,
  interactive = false,
  onBasicsClick,
  onSectionClick,
}: ClassicSuiteTemplateProps): React.ReactElement {
  const { basics, themeConfig } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const darkShade = darkenHex(primary, 0.34);
  const visibleSections = getVisibleSections(version);
  const padMm = themeConfig.pagePadding;
  const hasAvatar = shouldRenderAvatar(basics);
  const isEn = themeConfig.locale === 'en';
  const showItemTags = themeConfig.showItemTags !== false;
  const entryLayout = themeConfig.entryLayout ?? 'two-col';
  const itemGap = themeConfig.itemGap ?? 9;
  const isMonochrome = variant === 'wall-street';

  const contactEntries = buildContactItems(basics, isEn);

  const extendedMeta = buildExtendedBasicsMeta(basics, isEn);

  const renderHeader = (): React.ReactElement => {
    const headerClickClass = cn(interactive && 'cursor-pointer hover:bg-slate-50/60 transition-colors');

    // 1. Formal Badge (YC default idx 5 / 123)
    if (variant === 'formal-badge') {
      return (
        <header data-resume-target="basics" onClick={interactive && onBasicsClick ? onBasicsClick : undefined} className={headerClickClass}>
          <div className="flex items-start justify-between gap-4 pb-3.5">
            {hasAvatar && (
              <AdaptiveAvatarBox basics={basics} widthMm={23} heightMm={29.5} borderColor="#cbd5e1" />
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h1
                    className="font-bold tracking-[0.08em] text-[#111827]"
                    style={{ fontSize: '1.9em', lineHeight: 1.2 }}
                  >
                    {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
                  </h1>
                  {basics.label && (
                    <p className="mt-1 font-medium text-[#475569]" style={{ fontSize: '0.96em' }}>
                      {isEn
                        ? stripRoleLabelPrefix(basics.label)
                        : `求职意向：${stripRoleLabelPrefix(basics.label)}`}
                    </p>
                  )}
                </div>

                {/* Iconic Top-Right "| 个人简历 |" Framed Badge */}
                <div
                  className="relative shrink-0 px-6 py-1.5 font-bold tracking-[0.18em] text-white"
                  style={{ backgroundColor: primary, fontSize: '0.92em' }}
                >
                  <span className="absolute top-1.5 bottom-1.5 left-2 w-[2px] bg-white/80" />
                  <span>{isEn ? 'RESUME' : '个人简历'}</span>
                  <span className="absolute top-1.5 right-2 bottom-1.5 w-[2px] bg-white/80" />
                </div>
              </div>

              <div
                className="mt-2.5 grid grid-cols-2 gap-x-5 gap-y-1 text-[#475569]"
                style={{ fontSize: '0.88em', lineHeight: 1.45 }}
              >
                {contactEntries.map((item) => (
                  <div key={item.key} className="flex min-w-0 items-center gap-1.5 break-words">
                    <span className="shrink-0" style={{ color: primary }}>
                      {item.icon}
                    </span>
                    <span className="min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
                {extendedMeta.map((text, idx) => (
                  <div key={idx} className="min-w-0 break-words text-[#475569]">
                    {text}
                  </div>
                ))}
              </div>
            </div>
          </div>
          {/* Thick Signature Divider */}
          <div className="h-[4px] w-full" style={{ backgroundColor: primary }} />
          <div className="mt-[2px] h-[1px] w-full bg-slate-200" />
        </header>
      );
    }

    // 2. Capsule Banner (YC idx 3 / 105)
    if (variant === 'capsule-banner') {
      return (
        <header data-resume-target="basics" onClick={interactive && onBasicsClick ? onBasicsClick : undefined} className={headerClickClass}>
          <div className="mb-3.5 flex items-center justify-between gap-4">
            <div
              className="inline-flex items-baseline gap-3 rounded-r-full py-2 pr-8 pl-5 text-white"
              style={{
                background: `linear-gradient(90deg, ${primary}, ${hexToRgba(primary, 0.84)})`,
              }}
            >
              <span className="font-bold tracking-[0.14em]" style={{ fontSize: '1.25em' }}>
                {isEn ? 'RESUME' : '个人简历'}
              </span>
              <span className="opacity-80" style={{ fontSize: '0.78em', letterSpacing: '0.1em' }}>
                PERSONAL RESUME
              </span>
            </div>
            <div
              className="h-[2px] flex-1 rounded-full"
              style={{ backgroundColor: hexToRgba(primary, 0.22) }}
            />
          </div>

          <div className="flex items-start justify-between gap-5 pb-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <h1
                  className="font-bold tracking-[0.06em]"
                  style={{ fontSize: '1.88em', color: primary, lineHeight: 1.2 }}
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
                className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1 text-[#475569]"
                style={{ fontSize: '0.88em' }}
              >
                {contactEntries.map((item) => (
                  <div key={item.key} className="flex min-w-0 items-center gap-1.5 break-words">
                    <span className="shrink-0" style={{ color: primary }}>
                      {item.icon}
                    </span>
                    <span className="min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
                {extendedMeta.map((text, idx) => (
                  <div key={idx} className="min-w-0 break-words">
                    {text}
                  </div>
                ))}
              </div>
            </div>

            {hasAvatar && (
              <AdaptiveAvatarBox basics={basics} widthMm={23} heightMm={29.5} borderColor={primary} />
            )}
          </div>
        </header>
      );
    }

    // 3. Dual Header (YC idx 2 / 104)
    if (variant === 'dual-header') {
      return (
        <header data-resume-target="basics" onClick={interactive && onBasicsClick ? onBasicsClick : undefined} className={headerClickClass}>
          <div className="flex items-baseline justify-between pb-2">
            <div className="flex items-baseline gap-2.5">
              <span
                className="font-bold tracking-[0.12em]"
                style={{ fontSize: '1.5em', color: primary }}
              >
                {isEn ? 'RESUME' : '个人简历'}
              </span>
              <span className="text-slate-300">|</span>
              <span
                className="font-medium tracking-[0.08em] text-[#64748b]"
                style={{ fontSize: '0.94em' }}
              >
                Personal Resume
              </span>
            </div>
            {basics.label && (
              <span className="font-medium text-[#475569]" style={{ fontSize: '0.88em' }}>
                {basics.label}
              </span>
            )}
          </div>
          {/* Dual-Tone Primary + Warm Gold Split Rule */}
          <div className="mb-3.5 flex h-[3px] w-full overflow-hidden rounded-full">
            <div className="w-[72%]" style={{ backgroundColor: primary }} />
            <div className="w-[28%] bg-[#C89B54]" />
          </div>

          <div className="flex items-start justify-between gap-5 pb-1">
            <div className="min-w-0 flex-1">
              <h1
                className="font-bold tracking-[0.06em] text-[#111827]"
                style={{ fontSize: '1.78em', lineHeight: 1.2 }}
              >
                {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
              </h1>
              <div
                className="mt-2 grid grid-cols-2 gap-x-5 gap-y-1 text-[#475569]"
                style={{ fontSize: '0.88em' }}
              >
                {contactEntries.map((item) => (
                  <div key={item.key} className="min-w-0 break-words">
                    <span className="font-medium text-[#64748b]">
                      {item.label}
                      {isEn ? ': ' : '：'}
                    </span>
                    {item.value}
                  </div>
                ))}
                {extendedMeta.map((text, idx) => (
                  <div key={idx} className="min-w-0 break-words">
                    {text}
                  </div>
                ))}
              </div>
            </div>
            {hasAvatar && <AdaptiveAvatarBox basics={basics} widthMm={23} heightMm={29.5} />}
          </div>
        </header>
      );
    }

    // 4. Slashed Flag (YC idx 30 / 106)
    if (variant === 'slashed-flag') {
      return (
        <header data-resume-target="basics" onClick={interactive && onBasicsClick ? onBasicsClick : undefined} className={headerClickClass}>
          <div className="mb-3 flex items-center gap-3">
            <span
              className="inline-block px-4 py-1 font-bold tracking-[0.22em] text-white"
              style={{ backgroundColor: primary, fontSize: '0.86em' }}
            >
              RESUME
            </span>
            <span
              className="font-medium tracking-[0.08em] text-[#64748b]"
              style={{ fontSize: '0.84em' }}
            >
              {isEn ? 'CURRICULUM VITAE' : '个人履历档案'}
            </span>
          </div>

          <div className="flex items-start justify-between gap-5 pb-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-3">
                <h1
                  className="font-bold tracking-[0.06em]"
                  style={{ fontSize: '1.92em', color: primary, lineHeight: 1.2 }}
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
                style={{ fontSize: '0.88em' }}
              >
                {contactEntries.map((item) => (
                  <div key={item.key} className="flex min-w-0 items-center gap-1.5 break-words">
                    <span
                      className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: primary }}
                    >
                      {item.icon}
                    </span>
                    <span className="min-w-0 break-words">{item.value}</span>
                  </div>
                ))}
                {extendedMeta.map((text, idx) => (
                  <div key={idx} className="min-w-0 break-words">
                    {text}
                  </div>
                ))}
              </div>
            </div>
            {hasAvatar && (
              <AdaptiveAvatarBox basics={basics} widthMm={23} heightMm={29.5} borderColor={primary} />
            )}
          </div>
        </header>
      );
    }

    // 5. Wall Street Monochrome (WSO / Quant / IB)
    if (variant === 'wall-street') {
      const flatLine = [
        ...contactEntries.map((c) => c.value),
        ...extendedMeta,
      ];
      return (
        <header
          data-resume-target="basics"
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn('pb-2.5', headerClickClass)}
          style={{ borderBottom: '2px solid #111827' }}
        >
          <div className="flex items-center justify-between gap-4">
            <div className={cn('min-w-0 flex-1', !hasAvatar && 'text-center')}>
              <h1
                className="font-bold tracking-[0.08em] text-[#09090b] uppercase"
                style={{ fontSize: '1.92em', lineHeight: 1.15 }}
              >
                {basics.name || (isEn ? 'YOUR NAME' : '未填写姓名')}
              </h1>
              {basics.label && (
                <p
                  className="mt-0.5 font-medium text-[#374151]"
                  style={{ fontSize: '0.94em' }}
                >
                  {basics.label}
                </p>
              )}
              {flatLine.length > 0 && (
                <div
                  className={cn(
                    'mt-1.5 flex flex-wrap items-center gap-y-0.5 text-[#374151]',
                    !hasAvatar && 'justify-center'
                  )}
                  style={{ fontSize: '0.86em' }}
                >
                  {flatLine.map((val, idx) => (
                    <React.Fragment key={idx}>
                      {idx > 0 && <span className="mx-1.5 text-slate-400">•</span>}
                      <span>{val}</span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>
            {hasAvatar && <AdaptiveAvatarBox basics={basics} widthMm={21} heightMm={27} />}
          </div>
        </header>
      );
    }

    // 6. Top Accent Clean (YC idx 8 / 119 + 20 / 116)
    return (
      <header data-resume-target="basics" onClick={interactive && onBasicsClick ? onBasicsClick : undefined} className={headerClickClass}>
        <div
          className="mb-4 flex items-center justify-between px-4 py-1.5 text-white"
          style={{ backgroundColor: primary }}
        >
          <span className="font-bold tracking-[0.2em]" style={{ fontSize: '0.82em' }}>
            PERSONAL RESUME
          </span>
          <span className="opacity-80" style={{ fontSize: '0.76em', letterSpacing: '0.12em' }}>
            {isEn ? 'CURRICULUM VITAE' : '个人履历'}
          </span>
        </div>

        <div
          className="flex items-center justify-between gap-5 pb-3"
          style={{ borderBottom: `1px solid ${hexToRgba(primary, 0.25)}` }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-x-5 gap-y-2">
            <div className="max-w-[38%] shrink-0 pr-4" style={{ borderRight: `2px solid ${primary}` }}>
              <h1
                className="font-bold tracking-[0.06em]"
                style={{ fontSize: '1.88em', color: primary, lineHeight: 1.15 }}
              >
                {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
              </h1>
              {basics.label && (
                <p className="mt-1 font-medium text-[#475569]" style={{ fontSize: '0.86em' }}>
                  {stripRoleLabelPrefix(basics.label)}
                </p>
              )}
            </div>

            <div
              className="flex min-w-0 flex-1 flex-wrap gap-x-4 gap-y-1 text-[#475569]"
              style={{ fontSize: '0.86em', lineHeight: 1.45 }}
            >
              {contactEntries.map((item) => (
                <div key={item.key} className="inline-flex max-w-full min-w-0 items-center gap-1.5">
                  <span className="shrink-0" style={{ color: primary }}>
                    {item.icon}
                  </span>
                  <span className="min-w-0 [overflow-wrap:anywhere]">{item.value}</span>
                </div>
              ))}
              {extendedMeta.map((text, idx) => (
                <span key={idx} className="min-w-0 [overflow-wrap:anywhere]">
                  {text}
                </span>
              ))}
            </div>
          </div>

          {hasAvatar && <AdaptiveAvatarBox basics={basics} widthMm={22.5} heightMm={29} />}
        </div>
      </header>
    );
  };

  const renderSectionHeading = (section: VisibleSection): React.ReactElement => {
    // 1. Formal Badge: Solid block inside #f0f0f0 bar with white left inner accent
    if (variant === 'formal-badge') {
      return (
        <div
          className="section-heading mb-2.5 flex items-center bg-[#f1f3f6]"
          style={{ borderBottom: `1px solid ${hexToRgba(primary, 0.2)}` }}
        >
          <h2
            className={cn(
              'relative inline-flex items-center gap-1.5 py-1 pr-5 pl-4 font-bold tracking-[0.06em] text-white',
              isEn && 'uppercase'
            )}
            style={{ backgroundColor: primary, fontSize: '1.0em' }}
          >
            <span className="absolute top-1 bottom-1 left-[3px] w-[3px] bg-white/85" />
            <span>{section.title}</span>
          </h2>
        </div>
      );
    }

    // 2. Capsule Banner: Solid pill sitting on horizontal rule
    if (variant === 'capsule-banner') {
      return (
        <div className="section-heading mb-2.5 flex items-center gap-2">
          <h2
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-0.5 font-bold tracking-[0.05em] text-white',
              isEn && 'uppercase'
            )}
            style={{ backgroundColor: primary, fontSize: '0.96em' }}
          >
            <SectionIcon type={section.type} title={section.title} className="h-[0.9em] w-[0.9em]" />
            <span>{section.title}</span>
          </h2>
          <div
            className="h-[1.5px] flex-1"
            style={{ backgroundColor: hexToRgba(primary, 0.25) }}
          />
        </div>
      );
    }

    // 3. Dual Header: Bold title with short primary bar over thin grey rule
    if (variant === 'dual-header') {
      return (
        <div className="section-heading mb-2.5 border-b border-slate-200 pb-1">
          <h2
            className={cn(
              'relative inline-flex items-center gap-1.5 pb-1 font-bold tracking-[0.05em]',
              isEn && 'uppercase'
            )}
            style={{ fontSize: '1.04em', color: primary }}
          >
            <span>{section.title}</span>
            <span
              className="absolute right-0 -bottom-[5px] left-0 h-[3px]"
              style={{ backgroundColor: primary }}
            />
          </h2>
        </div>
      );
    }

    // 4. Slashed Flag: 3D folded left ribbon + right diagonal slash cutout
    if (variant === 'slashed-flag') {
      return (
        <div
          className="section-heading relative mb-2.5 flex items-center"
          style={{ borderBottom: `1px solid ${hexToRgba(primary, 0.35)}` }}
        >
          <div className="relative -ml-3 inline-flex items-center">
            {/* Fold triangle underneath left overhang */}
            <span
              aria-hidden
              className="absolute -bottom-[6px] left-0 h-0 w-0"
              style={{
                borderTop: `6px solid ${darkShade}`,
                borderLeft: '12px solid transparent',
              }}
            />
            <h2
              className={cn(
                'relative inline-flex items-center gap-1.5 py-1 pr-6 pl-3.5 font-bold tracking-[0.05em] text-white',
                isEn && 'uppercase'
              )}
              style={{
                backgroundColor: primary,
                fontSize: '0.96em',
                clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 100%, 0 100%)',
              }}
            >
              <SectionIcon type={section.type} title={section.title} className="h-[0.9em] w-[0.9em]" />
              <span>{section.title}</span>
            </h2>
            {/* Parallel accent slash stripe */}
            <span
              aria-hidden
              className="-ml-1.5 h-6 w-2 skew-x-[22deg]"
              style={{ backgroundColor: hexToRgba(primary, 0.45) }}
            />
          </div>
        </div>
      );
    }

    // 5. Wall Street: Crisp double bottom hairline, ALL-CAPS bold ink
    if (variant === 'wall-street') {
      return (
        <h2
          className="section-heading mb-2 border-b-[1.5px] border-[#111827] pb-0.5 font-bold tracking-[0.08em] text-[#09090b] uppercase"
          style={{ fontSize: '1.02em' }}
        >
          {section.title}
        </h2>
      );
    }

    // 6. Top Accent Clean: Clean colored text + full thin rule + tiny square bullet
    return (
      <div
        className="section-heading mb-2.5 flex items-center gap-2 pb-1"
        style={{ borderBottom: `1.5px solid ${hexToRgba(primary, 0.25)}` }}
      >
        <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: primary }} />
        <h2
          className={cn('font-bold tracking-[0.05em]', isEn && 'uppercase')}
          style={{ fontSize: '1.04em', color: primary }}
        >
          {section.title}
        </h2>
      </div>
    );
  };

  return (
    <article
      className={cn('resume-paper text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      <ResumeTitleRibbon titleBar={version.titleBar} primary={primary} padMm={padMm} />

      <div
        style={{
          padding: `${padMm}mm`,
        }}
      >
        {renderHeader()}

        {basics.summary?.trim() && (
          <div
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'mt-3 text-[#334155]',
              variant === 'wall-street' ? 'italic' : 'rounded-r px-3 py-1.5',
              interactive && 'cursor-pointer'
            )}
            style={
              variant === 'wall-street'
                ? { fontSize: '0.94em' }
                : {
                    fontSize: '0.94em',
                    backgroundColor: hexToRgba(primary, 0.045),
                    borderLeft: `2.5px solid ${primary}`,
                  }
            }
          >
            <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
          </div>
        )}

        <div
          className={cn(
            'mt-3.5 flex flex-col',
            variant === 'slashed-flag' && 'border-l border-slate-200 pl-3'
          )}
          style={{ gap: `${themeConfig.sectionGap}px` }}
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
                interactive && 'cursor-pointer hover:bg-slate-50/50'
              )}
            >
              {renderSectionHeading(section)}

              <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
                {section.items.map((item) => (
                  <StandardItemRow
                    key={item.id}
                    item={item}
                    primary={primary}
                    isEn={isEn}
                    showItemTags={showItemTags}
                    entryLayout={entryLayout}
                    monochrome={isMonochrome}
                    tagStyle={variant === 'capsule-banner' || variant === 'dual-header' ? 'pill' : 'inline'}
                    accentOrg={variant === 'slashed-flag'}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </article>
  );
}
