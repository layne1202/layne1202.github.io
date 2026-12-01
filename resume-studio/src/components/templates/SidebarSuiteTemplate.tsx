'use client';

import React from 'react';
import { MarkdownText } from '@/lib/markdown';
import { cn, darkenHex, getClashAccentHex, hexToRgba, normalizeHex } from '@/lib/utils';
import { SectionIcon } from './SectionIcon';
import { SkillBarsGrid } from './SharedParts';
import { AdaptiveAvatarBox, buildContactItems, StandardItemRow } from './TemplateItemParts';
import {
  buildExtendedBasicsMeta,
  getFontClassName,
  getPaperStyle,
  getVisibleSections,
  partitionTwoColumnSections,
  shouldRenderAvatar,
  type ResumeTemplateProps,
  type VisibleSection,
} from './templateUtils';

export type SidebarSuiteVariant =
  | 'clash-executive'
  | 'deep-icon-sidebar'
  | 'right-sidebar'
  | 'folded-ribbon'
  | 'chevron-sidebar'
  | 'notched-sidebar';

interface SidebarSuiteTemplateProps extends ResumeTemplateProps {
  variant: SidebarSuiteVariant;
}

/**
 * Sidebar Two-Column Suite (6 iconic sidebar archetypes):
 * - clash-executive (YC idx 10 / 142): Dark slate/primary sidebar + skewed color-clash right ribbon headers
 * - deep-icon-sidebar (YC idx 1 / 115): Dark 29% sidebar with circular contact icons + big right name & circular icon headers
 * - right-sidebar: Left 68% main content + Right 32% soft-tinted sidebar
 * - folded-ribbon (YC idx 19 / 141): Light-grey 32% sidebar + 3D folded-flag ribbon headers protruding across gutter
 * - chevron-sidebar (YC idx 18 / 108): Circular photo + chevron-cutout sidebar banners + split left-date/right-detail rows
 * - notched-sidebar (YC idx 33 / 111): Top notched "PERSONAL RESUME" bar + light-grey boxed sidebar + circular icon spine
 */
export function SidebarSuiteTemplate({
  version,
  variant,
  interactive = false,
  onBasicsClick,
  onSectionClick,
}: SidebarSuiteTemplateProps): React.ReactElement {
  const { basics, themeConfig } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const darkShade = darkenHex(primary, 0.34);
  const clashAccent = getClashAccentHex(primary);
  const visibleSections = getVisibleSections(version);
  const hasAvatar = shouldRenderAvatar(basics);
  const isEn = themeConfig.locale === 'en';
  const showItemTags = themeConfig.showItemTags !== false;
  const itemGap = themeConfig.itemGap ?? 9;
  const padMm = themeConfig.pagePadding;

  const isDarkSidebar = variant === 'clash-executive' || variant === 'deep-icon-sidebar';
  const isRightSidebar = variant === 'right-sidebar';
  const putNameInMain = variant === 'deep-icon-sidebar' || variant === 'right-sidebar';

  const { sidebarSections, mainSections } = partitionTwoColumnSections(visibleSections, {
    baseSidebarWeight: (putNameInMain ? 4.5 : 7.5) + (hasAvatar ? 3.5 : 0),
    preferEducationInSidebar: variant === 'right-sidebar' || variant === 'deep-icon-sidebar',
    preferCustomInSidebar: variant !== 'right-sidebar',
  });

  const sidePadH = Math.min(8.5, Math.max(5.5, Math.round(padMm * 0.5)));
  const mainPadH = Math.min(16, Math.max(9.5, Math.round(padMm * 0.85)));

  const contactItems = buildContactItems(basics, isEn);

  const extendedMeta = buildExtendedBasicsMeta(basics, isEn);

  const renderSidebarHeading = (title: string): React.ReactElement => {
    if (variant === 'clash-executive') {
      return (
        <h2
          className="section-heading mb-2 border-y border-white/35 py-1 text-center font-bold tracking-[0.12em] text-white"
          style={{ fontSize: '0.94em' }}
        >
          {title}
        </h2>
      );
    }
    if (variant === 'deep-icon-sidebar') {
      return (
        <h2
          className="section-heading mb-2 border-b border-white/25 pb-1 font-bold tracking-[0.06em] text-white"
          style={{ fontSize: '0.96em' }}
        >
          {title}
        </h2>
      );
    }
    if (variant === 'chevron-sidebar') {
      return (
        <div
          className="section-heading relative mb-2.5 py-1 text-center font-bold tracking-[0.1em] text-white"
          style={{
            backgroundColor: primary,
            fontSize: '0.92em',
            clipPath: 'polygon(0 0, 100% 0, 95% 50%, 100% 100%, 0 100%, 5% 50%)',
          }}
        >
          {title}
        </div>
      );
    }
    if (variant === 'notched-sidebar') {
      return (
        <h2
          className="section-heading mb-2.5 border-[1.5px] py-1 text-center font-bold tracking-[0.1em]"
          style={{
            borderColor: primary,
            color: primary,
            fontSize: '0.93em',
          }}
        >
          {title}
        </h2>
      );
    }
    // folded-ribbon & right-sidebar
    return (
      <h2
        className="section-heading mb-2 flex items-center gap-1.5 border-b pb-1 font-bold tracking-[0.05em]"
        style={{
          color: primary,
          borderColor: hexToRgba(primary, 0.28),
          fontSize: '0.96em',
        }}
      >
        <span className="h-3 w-1 rounded-full" style={{ backgroundColor: primary }} />
        <span>{title}</span>
      </h2>
    );
  };

  const renderMainHeading = (section: VisibleSection): React.ReactElement => {
    // 1. Clash Executive: Skewed dual-color clash ribbon
    if (variant === 'clash-executive') {
      return (
        <div
          className="section-heading mb-2.5 flex items-end"
          style={{ borderBottom: `3px solid ${clashAccent}` }}
        >
          <div className="inline-flex items-stretch">
            <h2
              className={cn(
                'inline-flex items-center gap-1.5 px-4 py-1 font-bold tracking-[0.08em] text-white',
                isEn && 'uppercase'
              )}
              style={{
                backgroundColor: primary,
                fontSize: '0.98em',
                clipPath: 'polygon(0 0, calc(100% - 10px) 0, 100% 100%, 0 100%)',
              }}
            >
              <span>{section.title}</span>
            </h2>
            <span
              aria-hidden
              className="-ml-1.5 w-2.5 skew-x-[18deg]"
              style={{ backgroundColor: clashAccent }}
            />
          </div>
        </div>
      );
    }

    // 2. Folded Ribbon (YC idx 19 / 141): 3D folded flag protruding across left sidebar seam!
    if (variant === 'folded-ribbon') {
      return (
        <div className="section-heading relative mb-3 -ml-[26px]">
          {/* 3D shadow fold triangle underneath left protrusion */}
          <span
            aria-hidden
            className="absolute -bottom-[8px] left-0 h-0 w-0"
            style={{
              borderTop: `8px solid ${darkShade}`,
              borderLeft: '14px solid transparent',
            }}
          />
          <h2
            className={cn(
              'inline-flex items-center gap-2 py-1 pr-7 pl-4 font-bold tracking-[0.06em] text-white shadow-xs',
              isEn && 'uppercase'
            )}
            style={{
              backgroundColor: primary,
              fontSize: '0.98em',
              clipPath:
                'polygon(0 0, 100% 0, calc(100% - 10px) 50%, 100% 100%, 0 100%)',
            }}
          >
            <SectionIcon type={section.type} title={section.title} className="h-3.5 w-3.5" />
            <span>{section.title}</span>
          </h2>
        </div>
      );
    }

    // 3. Deep Icon Sidebar & Notched Sidebar: Circular icon badge + full underline
    if (variant === 'deep-icon-sidebar' || variant === 'notched-sidebar') {
      return (
        <div
          className="section-heading mb-2.5 flex items-center gap-2 pb-1"
          style={{ borderBottom: `1.5px solid ${hexToRgba(primary, 0.35)}` }}
        >
          <span
            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: primary }}
          >
            <SectionIcon type={section.type} title={section.title} className="h-3.5 w-3.5" />
          </span>
          <h2
            className={cn('font-bold tracking-[0.05em]', isEn && 'uppercase')}
            style={{ fontSize: '1.05em', color: primary }}
          >
            {section.title}
          </h2>
        </div>
      );
    }

    // 4. Chevron Sidebar: Circular icon + clean underline
    if (variant === 'chevron-sidebar') {
      return (
        <div
          className="section-heading mb-2.5 flex items-center gap-2 pb-1"
          style={{ borderBottom: `1px solid ${hexToRgba(primary, 0.32)}` }}
        >
          <span
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white"
            style={{ backgroundColor: primary }}
          >
            <SectionIcon type={section.type} title={section.title} className="h-3 w-3" />
          </span>
          <h2
            className={cn('font-bold tracking-[0.05em]', isEn && 'uppercase')}
            style={{ fontSize: '1.03em', color: primary }}
          >
            {section.title}
          </h2>
        </div>
      );
    }

    // 5. Right Sidebar: Crisp left accent pill bar
    return (
      <div
        className="section-heading mb-2.5 flex items-center gap-2 pb-1"
        style={{ borderBottom: `1.5px solid ${hexToRgba(primary, 0.25)}` }}
      >
        <span className="h-4 w-1 rounded-full" style={{ backgroundColor: primary }} />
        <h2
          className={cn('font-bold tracking-[0.05em]', isEn && 'uppercase')}
          style={{ fontSize: '1.05em', color: primary }}
        >
          {section.title}
        </h2>
      </div>
    );
  };

  const sidebarBg = isDarkSidebar
    ? primary
    : variant === 'chevron-sidebar'
      ? '#ffffff'
      : variant === 'right-sidebar'
        ? hexToRgba(primary, 0.055)
        : '#f2f4f7';

  const sidebarNode = (
    <aside
      className={cn(
        'flex min-w-0 flex-col',
        isDarkSidebar ? 'text-white' : 'text-[#334155]',
        variant === 'chevron-sidebar' && 'border-r border-slate-200',
        variant === 'right-sidebar' && 'border-l border-slate-200'
      )}
      style={{
        backgroundColor: sidebarBg,
        paddingTop: `${Math.max(8, Math.round(padMm * 0.9))}mm`,
        paddingBottom: `${padMm}mm`,
        paddingLeft: `${sidePadH}mm`,
        paddingRight: `${sidePadH}mm`,
        gap: `${Math.max(10, themeConfig.sectionGap)}px`,
      }}
    >
      {/* Photo & Identity (when not in main pane) */}
      <div
        data-resume-target={!putNameInMain ? 'basics' : undefined}
        onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
        className={cn(interactive && 'cursor-pointer')}
      >
        {hasAvatar && (
          <div className="mb-3 flex justify-center">
            <AdaptiveAvatarBox
              basics={basics}
              forceCircle={variant === 'chevron-sidebar'}
              widthMm={variant === 'chevron-sidebar' ? 27 : 24.5}
              heightMm={31}
              borderColor={
                isDarkSidebar
                  ? 'rgba(255,255,255,0.88)'
                  : variant === 'chevron-sidebar'
                    ? primary
                    : '#cbd5e1'
              }
            />
          </div>
        )}

        {!putNameInMain && (
          <div className="text-center">
            <h1
              className={cn(
                'font-bold tracking-[0.08em]',
                isDarkSidebar ? 'text-white' : 'text-[#111827]'
              )}
              style={{
                fontSize: '1.78em',
                lineHeight: 1.2,
                color: !isDarkSidebar && variant === 'notched-sidebar' ? primary : undefined,
              }}
            >
              {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
            </h1>
            {basics.label && (
              <p
                className={cn('mt-1.5', isDarkSidebar ? 'text-white/85' : 'text-[#475569]')}
                style={{ fontSize: '0.86em', lineHeight: 1.4 }}
              >
                {basics.label}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Contact Block */}
      {(contactItems.length > 0 || extendedMeta.length > 0) && (
        <div
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn(
            'section-block section-block-compact min-w-0',
            interactive && 'cursor-pointer'
          )}
          style={{ fontSize: '0.83em' }}
        >
          {renderSidebarHeading(isEn ? 'Contact' : '个人信息')}
          <div className={cn('space-y-1.5', isDarkSidebar ? 'text-white/90' : 'text-[#334155]')}>
            {contactItems.map((entry) => (
              <div key={entry.key} className="flex min-w-0 items-start gap-1.5 leading-snug">
                <span
                  className={cn(
                    'mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                    variant === 'deep-icon-sidebar'
                      ? 'bg-white/20 text-white'
                      : isDarkSidebar
                        ? 'text-white/85'
                        : 'text-white'
                  )}
                  style={
                    !isDarkSidebar
                      ? { backgroundColor: primary }
                      : undefined
                  }
                >
                  {entry.icon}
                </span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{entry.value}</span>
              </div>
            ))}

            {extendedMeta.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-1">
                {extendedMeta.map((text, idx) => (
                  <span
                    key={idx}
                    className={cn(
                      'rounded px-1.5 py-0.5',
                      isDarkSidebar ? 'bg-white/14 text-white/92' : 'bg-white text-[#475569]'
                    )}
                    style={
                      !isDarkSidebar
                        ? {
                            border: `1px solid ${hexToRgba(primary, 0.2)}`,
                            fontSize: '0.92em',
                          }
                        : { fontSize: '0.92em' }
                    }
                  >
                    {text}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sidebar Sections */}
      {sidebarSections.map((section) => (
        <section
          key={section.id}
          data-resume-target={section.id}
          onClick={interactive && onSectionClick ? () => onSectionClick(section.id) : undefined}
          className={cn(
            'section-block min-w-0',
            section.items.length <= 1 && 'section-block-compact',
            interactive && 'cursor-pointer'
          )}
        >
          {renderSidebarHeading(section.title)}

          <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
            {section.items.map((item) => {
              const bullets = item.description.filter((line) => line.trim().length > 0);
              const tags = showItemTags
                ? (item.tags ?? []).filter((t) => t.trim().length > 0)
                : [];
              return (
                <div key={item.id} className="resume-item min-w-0" style={{ fontSize: '0.86em' }}>
                  {(item.subtitle || item.title) && (
                    <h3
                      className={cn(
                        'font-bold leading-snug',
                        isDarkSidebar ? 'text-white' : 'text-[#111827]'
                      )}
                    >
                      {item.subtitle || item.title}
                    </h3>
                  )}
                  {item.subtitle && item.title && (
                    <div
                      className={cn(isDarkSidebar ? 'text-white/85' : 'text-[#475569]')}
                      style={{ fontSize: '0.93em' }}
                    >
                      {item.title}
                    </div>
                  )}
                  {item.dateRange && (
                    <div
                      className={cn(
                        'mt-0.5 tabular-nums',
                        isDarkSidebar ? 'text-white/65' : 'text-[#64748b]'
                      )}
                      style={{ fontSize: '0.88em' }}
                    >
                      {item.dateRange}
                    </div>
                  )}

                  <SkillBarsGrid
                    bars={item.skillBars}
                    primary={primary}
                    dark={isDarkSidebar}
                    compact
                  />

                  {bullets.length > 0 && (
                    <ul
                      className={cn(
                        'mt-1 space-y-0.5',
                        isDarkSidebar ? 'text-white/88' : 'text-[#334155]'
                      )}
                    >
                      {bullets.map((line, idx) => (
                        <li key={idx} className="leading-snug">
                          <MarkdownText
                            text={line}
                            strongClassName={
                              isDarkSidebar ? 'font-semibold text-white' : 'font-semibold text-[#0f172a]'
                            }
                          />
                        </li>
                      ))}
                    </ul>
                  )}

                  {tags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {tags.map((tag, idx) => (
                        <span
                          key={`${tag}-${idx}`}
                          className={cn(
                            'rounded px-1.5 py-0.5 font-medium',
                            isDarkSidebar ? 'bg-white/15 text-white' : 'bg-white text-[#334155]'
                          )}
                          style={
                            !isDarkSidebar
                              ? {
                                  fontSize: '0.84em',
                                  border: `1px solid ${hexToRgba(primary, 0.25)}`,
                                  color: primary,
                                }
                              : { fontSize: '0.84em' }
                          }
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
  );

  const mainNode = (
    <main
      className="flex min-w-0 flex-col bg-white"
      style={{
        paddingTop: `${Math.max(8, Math.round(padMm * 0.9))}mm`,
        paddingBottom: `${padMm}mm`,
        paddingLeft: `${mainPadH}mm`,
        paddingRight: `${mainPadH}mm`,
        gap: `${themeConfig.sectionGap}px`,
      }}
    >
      {/* Large Identity Header in Main Pane for DeepIconSidebar & RightSidebar */}
      {putNameInMain && (
        <header
          data-resume-target="basics"
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn('pb-2.5', interactive && 'cursor-pointer')}
          style={{ borderBottom: `2px solid ${primary}` }}
        >
          <h1
            className="font-bold tracking-[0.06em]"
            style={{ fontSize: '2.05em', color: primary, lineHeight: 1.15 }}
          >
            {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
          </h1>
          {basics.label && (
            <p className="mt-1 font-medium text-[#475569]" style={{ fontSize: '0.98em' }}>
              {basics.label}
            </p>
          )}
        </header>
      )}

      {basics.summary?.trim() && (
        <div
          onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
          className={cn(
            'rounded-r px-3 py-2 text-[#334155]',
            interactive && 'cursor-pointer'
          )}
          style={{
            fontSize: '0.92em',
            backgroundColor: hexToRgba(primary, 0.05),
            borderLeft: `2.5px solid ${variant === 'clash-executive' ? clashAccent : primary}`,
          }}
        >
          <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
        </div>
      )}

      {mainSections.map((section) => (
        <section
          key={section.id}
          data-resume-target={section.id}
          onClick={interactive && onSectionClick ? () => onSectionClick(section.id) : undefined}
          className={cn(
            'section-block min-w-0',
            section.items.length <= 1 && 'section-block-compact',
            interactive && 'cursor-pointer'
          )}
        >
          {renderMainHeading(section)}

          <div
            className={cn(
              'section-items flex flex-col',
              variant === 'notched-sidebar' && 'ml-3 border-l pl-3.5'
            )}
            style={{
              gap: `${itemGap}px`,
              borderColor: variant === 'notched-sidebar' ? hexToRgba(primary, 0.3) : undefined,
            }}
          >
            {section.items.map((item) => {
              // Chevron Sidebar special split-row layout (left 30% date+role, right 70% org+bullets)
              if (variant === 'chevron-sidebar') {
                const bullets = item.description.filter((l) => l.trim().length > 0);
                const tags = showItemTags
                  ? (item.tags ?? []).filter((t) => t.trim().length > 0)
                  : [];
                return (
                  <div
                    key={item.id}
                    className="resume-item grid grid-cols-[minmax(0,31.5fr)_minmax(0,68.5fr)] gap-3"
                  >
                    <div className="min-w-0 pr-1">
                      {item.dateRange && (
                        <div
                          className="font-semibold text-[#111827] tabular-nums"
                          style={{ fontSize: '0.83em' }}
                        >
                          {item.dateRange}
                        </div>
                      )}
                      {item.title && (
                        <div
                          className="mt-0.5 font-medium"
                          style={{ fontSize: '0.88em', color: primary }}
                        >
                          {item.title}
                        </div>
                      )}
                      {item.location && (
                        <div className="mt-0.5 text-[#64748b]" style={{ fontSize: '0.82em' }}>
                          {item.location}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      {item.subtitle && (
                        <h3 className="font-bold text-[#111827]" style={{ fontSize: '0.97em' }}>
                          {item.subtitle}
                        </h3>
                      )}
                      <SkillBarsGrid bars={item.skillBars} primary={primary} />
                      {bullets.length > 0 && (
                        <ul
                          className="mt-1 space-y-0.5 pl-[1.05em] text-[#334155]"
                          style={{ fontSize: '0.92em', listStyleType: 'disc' }}
                        >
                          {bullets.map((line, idx) => (
                            <li key={idx} className="marker:text-slate-400">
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
                          {tags.map((tag, idx) => (
                            <span
                              key={`${tag}-${idx}`}
                              className="rounded px-1.5 py-0.5 font-medium"
                              style={{
                                fontSize: '0.78em',
                                backgroundColor: hexToRgba(primary, 0.09),
                                color: primary,
                              }}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <StandardItemRow
                  key={item.id}
                  item={item}
                  primary={primary}
                  isEn={isEn}
                  showItemTags={showItemTags}
                  entryLayout="two-col"
                  tagStyle="pill"
                  accentOrg={variant === 'folded-ribbon' || variant === 'notched-sidebar'}
                />
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );

  return (
    <article
      className={cn('resume-paper flex flex-col text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      {/* Top Notched "PERSONAL RESUME" Bar for NotchedSidebar */}
      {variant === 'notched-sidebar' && (
        <div
          className="flex items-center justify-between px-6 py-1.5"
          style={{ backgroundColor: primary }}
        >
          <div className="h-1.5 w-16 rounded-full bg-white/35" />
          <span
            className="bg-white px-5 py-0.5 font-bold tracking-[0.18em]"
            style={{ color: primary, fontSize: '0.95em' }}
          >
            {isEn ? 'PERSONAL RESUME' : 'PERSONAL RESUME'}
          </span>
          <div className="h-1.5 w-16 rounded-full bg-white/35" />
        </div>
      )}

      <div
        className={cn(
          'grid flex-1',
          isRightSidebar
            ? 'grid-cols-[minmax(0,68fr)_minmax(0,32fr)]'
            : variant === 'deep-icon-sidebar'
              ? 'grid-cols-[minmax(0,29fr)_minmax(0,71fr)]'
              : variant === 'folded-ribbon'
                ? 'grid-cols-[minmax(0,32fr)_minmax(0,68fr)]'
                : 'grid-cols-[minmax(0,30.5fr)_minmax(0,69.5fr)]'
        )}
      >
        {isRightSidebar ? (
          <>
            {mainNode}
            {sidebarNode}
          </>
        ) : (
          <>
            {sidebarNode}
            {mainNode}
          </>
        )}
      </div>
    </article>
  );
}
