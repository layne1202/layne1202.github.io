'use client';

import React from 'react';
import { MarkdownText } from '@/lib/markdown';
import { formatBirthDisplay } from '@/lib/exportUtils';
import { cn, hexToRgba, normalizeHex } from '@/lib/utils';
import { ResumeTitleRibbon } from './SharedParts';
import { AdaptiveAvatarBox, buildContactItems, StandardItemRow } from './TemplateItemParts';
import {
  buildExtendedBasicsMeta,
  cleanDisplayUrl,
  getFontClassName,
  getPaperStyle,
  getVisibleSections,
  shouldRenderAvatar,
  stripRoleLabelPrefix,
  type ResumeTemplateProps,
} from './templateUtils';

export type FormalSuiteVariant = 'table-grid' | 'framed-artistic';

interface FormalSuiteTemplateProps extends ResumeTemplateProps {
  variant: FormalSuiteVariant;
}

/**
 * Formal Table & Artistic Frame Suite (2 iconic specialized archetypes):
 * - table-grid (YC idx 35 / 101): Traditional Chinese SOE / Civil Service / Academic bordered <table> layout with rowspan photo
 * - framed-artistic (YC idx 11 / 117 + 31 / 129): Geometric full-page frame with top/bottom trapezoids + pure inline SVG soft watercolor header wash
 */
export function FormalSuiteTemplate({
  version,
  variant,
  interactive = false,
  onBasicsClick,
  onSectionClick,
}: FormalSuiteTemplateProps): React.ReactElement {
  const { basics, themeConfig } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const visibleSections = getVisibleSections(version);
  const padMm = themeConfig.pagePadding;
  const hasAvatar = shouldRenderAvatar(basics);
  const isEn = themeConfig.locale === 'en';
  const showItemTags = themeConfig.showItemTags !== false;
  const itemGap = themeConfig.itemGap ?? 9;

  // 1. Traditional Bordered Table Grid (国企 / 事业编 / 研究生复试表格式简历)
  if (variant === 'table-grid') {
    const birthText = formatBirthDisplay(basics, isEn);
    const kvPairs: Array<{ label: string; value: string }> = [
      { label: isEn ? 'Name' : '姓 名', value: basics.name || '—' },
      { label: isEn ? 'Target' : '求职意向', value: stripRoleLabelPrefix(basics.label) || '—' },
      ...(birthText ? [{ label: isEn ? 'Age / DOB' : '年 龄', value: birthText }] : []),
      ...(basics.gender?.trim()
        ? [{ label: isEn ? 'Gender' : '性 别', value: basics.gender.trim() }]
        : []),
      ...(basics.politicalStatus?.trim()
        ? [{ label: isEn ? 'Politics' : '政治面貌', value: basics.politicalStatus.trim() }]
        : []),
      ...(basics.workYears?.trim()
        ? [{ label: isEn ? 'Experience' : '工作年限', value: basics.workYears.trim() }]
        : []),
      ...(basics.location.trim()
        ? [{ label: isEn ? 'City' : '现居城市', value: basics.location.trim() }]
        : []),
      ...(basics.phone.trim()
        ? [{ label: isEn ? 'Phone' : '联系电话', value: basics.phone.trim() }]
        : []),
      ...(basics.email.trim()
        ? [{ label: isEn ? 'Email' : '联系邮箱', value: basics.email.trim() }]
        : []),
      ...(basics.availability?.trim()
        ? [{ label: isEn ? 'Avail.' : '到岗时间', value: basics.availability.trim() }]
        : []),
      ...(basics.expectedSalary?.trim()
        ? [{ label: isEn ? 'Salary' : '期望薪资', value: basics.expectedSalary.trim() }]
        : []),
      ...(basics.website?.trim()
        ? [{ label: isEn ? 'Website' : '个人主页', value: cleanDisplayUrl(basics.website.trim()) }]
        : []),
      ...(basics.github?.trim()
        ? [{ label: 'GitHub', value: cleanDisplayUrl(basics.github.trim()) }]
        : []),
      ...(basics.customFields ?? [])
        .filter((f) => f.value.trim())
        .map((f) => ({ label: f.label.trim() || '备注', value: f.value.trim() })),
    ];

    // Group kvPairs into rows of 2 pairs (4 cells)
    const tableRows: Array<[typeof kvPairs[number], typeof kvPairs[number] | null]> = [];
    for (let i = 0; i < kvPairs.length; i += 2) {
      tableRows.push([kvPairs[i], kvPairs[i + 1] ?? null]);
    }
    const minRows = Math.max(tableRows.length, hasAvatar ? 3 : 2);
    while (tableRows.length < minRows) {
      tableRows.push([{ label: '', value: '' }, null]);
    }

    const labelCellBg = hexToRgba(primary, 0.065);
    const borderCol = '#cbd5e1';
    const infoCellPadY = Math.max(4, Math.round(itemGap * 0.72));
    const headingMarginBottom = Math.max(8, Math.round(themeConfig.sectionGap * 0.9));

    return (
      <article
        className={cn('resume-paper text-[#2c333d]', getFontClassName(themeConfig))}
        style={getPaperStyle(version, false)}
      >
        <ResumeTitleRibbon titleBar={version.titleBar} primary={primary} padMm={padMm} />

        <div style={{ padding: `${padMm}mm` }}>
          {/* Centered Formal Document Heading */}
          <h1
            data-resume-target="basics"
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'text-center font-bold tracking-[0.28em]',
              interactive && 'cursor-pointer'
            )}
            style={{
              fontSize: '1.95em',
              color: primary,
              marginBottom: `${headingMarginBottom}px`,
            }}
          >
            {isEn ? 'CURRICULUM VITAE' : '个人简历'}
          </h1>

          {/* Bordered Basic Info Table */}
          <table
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn('w-full border-collapse', interactive && 'cursor-pointer')}
            style={{ fontSize: '0.9em', border: `1px solid ${borderCol}` }}
          >
            <tbody>
              {tableRows.map(([left, right], rowIdx) => (
                <tr key={rowIdx}>
                  <th
                    className="w-[15%] px-2.5 text-center font-semibold text-[#475569]"
                    style={{
                      backgroundColor: labelCellBg,
                      border: `1px solid ${borderCol}`,
                      paddingTop: `${infoCellPadY}px`,
                      paddingBottom: `${infoCellPadY}px`,
                    }}
                  >
                    {left.label}
                  </th>
                  <td
                    className="px-3 text-[#111827] [overflow-wrap:anywhere]"
                    style={{
                      width: hasAvatar ? '27%' : '35%',
                      border: `1px solid ${borderCol}`,
                      paddingTop: `${infoCellPadY}px`,
                      paddingBottom: `${infoCellPadY}px`,
                    }}
                  >
                    {left.value}
                  </td>
                  <th
                    className="w-[15%] px-2.5 text-center font-semibold text-[#475569]"
                    style={{
                      backgroundColor: labelCellBg,
                      border: `1px solid ${borderCol}`,
                      paddingTop: `${infoCellPadY}px`,
                      paddingBottom: `${infoCellPadY}px`,
                    }}
                  >
                    {right?.label ?? ''}
                  </th>
                  <td
                    className="px-3 text-[#111827] [overflow-wrap:anywhere]"
                    style={{
                      width: hasAvatar ? '27%' : '35%',
                      border: `1px solid ${borderCol}`,
                      paddingTop: `${infoCellPadY}px`,
                      paddingBottom: `${infoCellPadY}px`,
                    }}
                  >
                    {right?.value ?? ''}
                  </td>
                  {hasAvatar && rowIdx === 0 && (
                    <td
                      rowSpan={tableRows.length}
                      className="w-[16%] p-1.5 text-center align-middle"
                      style={{ border: `1px solid ${borderCol}`, backgroundColor: '#ffffff' }}
                    >
                      <div className="flex justify-center">
                        <AdaptiveAvatarBox basics={basics} widthMm={23} heightMm={30} />
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {/* Summary Row (Inside Table Frame) */}
          {basics.summary?.trim() && (
            <div
              onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
              className={cn(
                'grid grid-cols-[minmax(0,15fr)_minmax(0,85fr)] border-x border-b',
                interactive && 'cursor-pointer'
              )}
              style={{ borderColor: borderCol, fontSize: '0.92em' }}
            >
              <div
                className="flex items-center justify-center border-r px-2.5 py-2.5 font-bold"
                style={{
                  borderColor: borderCol,
                  backgroundColor: labelCellBg,
                  color: primary,
                }}
              >
                {isEn ? 'Profile' : '个人简介'}
              </div>
              <div className="min-w-0 px-3.5 py-2.5 text-[#334155]">
                <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
              </div>
            </div>
          )}

          {/* Structured Bordered Section Rows */}
          <div className="border-x" style={{ borderColor: borderCol }}>
            {visibleSections.map((section) => {
              const cellPadY = Math.max(5, Math.round(themeConfig.sectionGap * 0.65));
              return (
                <section
                  key={section.id}
                  data-resume-target={section.id}
                  onClick={
                    interactive && onSectionClick ? () => onSectionClick(section.id) : undefined
                  }
                  className={cn(
                    'section-block grid grid-cols-[minmax(0,15fr)_minmax(0,85fr)] border-b transition-colors',
                    section.items.length <= 1 && 'section-block-compact',
                    interactive && 'cursor-pointer hover:bg-slate-50/40'
                  )}
                  style={{ borderColor: borderCol }}
                >
                  <div
                    className="section-heading flex min-w-0 items-center justify-center border-r px-2 text-center font-bold tracking-[0.04em] [overflow-wrap:anywhere]"
                    style={{
                      borderColor: borderCol,
                      backgroundColor: labelCellBg,
                      color: primary,
                      fontSize: '1.0em',
                      paddingTop: `${cellPadY}px`,
                      paddingBottom: `${cellPadY}px`,
                    }}
                  >
                    {section.title}
                  </div>

                  <div
                    className="min-w-0 divide-y divide-dashed divide-slate-200 px-3.5"
                    style={{
                      paddingTop: `${cellPadY}px`,
                      paddingBottom: `${cellPadY}px`,
                    }}
                  >
                    {section.items.map((item, idx) => (
                      <div
                        key={item.id}
                        style={{
                          paddingTop: idx === 0 ? 0 : `${Math.max(4, Math.round(itemGap * 0.72))}px`,
                          paddingBottom:
                            idx === section.items.length - 1
                              ? 0
                              : `${Math.max(4, Math.round(itemGap * 0.72))}px`,
                        }}
                      >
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
              );
            })}
          </div>
        </div>
      </article>
    );
  }

  // 2. Framed Artistic (画框雅韵风: Outer geometric frame + top/bottom trapezoid notches + soft inline SVG wash)
  const contactItems = buildContactItems(basics, isEn);

  const extendedMeta = buildExtendedBasicsMeta(basics, isEn);
  const frameMarginMm = Math.max(6, Math.round(padMm * 0.42));
  const innerPadMm = Math.max(7, Math.round(padMm * 0.65));

  return (
    <article
      className={cn('resume-paper relative flex flex-col text-[#2c333d]', getFontClassName(themeConfig))}
      style={getPaperStyle(version, false)}
    >
      <ResumeTitleRibbon titleBar={version.titleBar} primary={primary} padMm={padMm} />

      <div className="flex flex-1 flex-col" style={{ padding: `${frameMarginMm}mm` }}>
        {/* Crisp Outer Geometric Page Frame */}
        <div
          className="relative flex-1 overflow-hidden border-[1.5px]"
          style={{
            borderColor: hexToRgba(primary, 0.45),
            padding: `${innerPadMm}mm`,
          }}
        >
          {/* Top Centered Trapezoid Ornament */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-0 left-1/2 h-[10px] w-[140px] -translate-x-1/2"
            style={{
              backgroundColor: primary,
              clipPath: 'polygon(0 0, 100% 0, 90% 100%, 10% 100%)',
            }}
          />

          {/* Bottom Centered Trapezoid Ornament */}
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 left-1/2 h-[10px] w-[140px] -translate-x-1/2"
            style={{
              backgroundColor: primary,
              clipPath: 'polygon(10% 0, 90% 0, 100% 100%, 0 100%)',
            }}
          />

          {/* Pure Inline SVG Soft Geometric / Watercolor Header Wash (100% offline & print-safe) */}
          <svg
            aria-hidden
            viewBox="0 0 600 180"
            className="pointer-events-none absolute top-0 right-0 h-[145px] w-[360px] opacity-80"
          >
            <circle cx="490" cy="45" r="105" fill={hexToRgba(primary, 0.08)} />
            <circle cx="405" cy="20" r="68" fill={hexToRgba(primary, 0.055)} />
            <circle cx="555" cy="110" r="56" fill={hexToRgba('#C89B54', 0.1)} />
            <path
              d="M320 0 Q430 75 600 45 L600 0 Z"
              fill={hexToRgba(primary, 0.045)}
            />
          </svg>

          {/* Header Content */}
          <header
            data-resume-target="basics"
            onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
            className={cn(
              'relative z-10 flex items-start justify-between gap-5 pt-2 pb-4',
              interactive && 'cursor-pointer'
            )}
            style={{ borderBottom: `1px solid ${hexToRgba(primary, 0.25)}` }}
          >
            <div className="min-w-0 flex-1">
              <div className="mb-1 inline-block border-b pb-0.5 text-[0.76em] font-semibold tracking-[0.24em] uppercase" style={{ color: primary, borderColor: hexToRgba(primary, 0.4) }}>
                {isEn ? 'CURRICULUM VITAE' : '个人履历 · RESUME'}
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h1
                  className="font-bold tracking-[0.1em] text-[#111827]"
                  style={{ fontSize: '1.98em', lineHeight: 1.2 }}
                >
                  {basics.name || (isEn ? 'Your Name' : '未填写姓名')}
                </h1>
                {basics.label && (
                  <span className="font-medium" style={{ fontSize: '0.96em', color: primary }}>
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

            {hasAvatar && (
              <AdaptiveAvatarBox
                basics={basics}
                widthMm={23.5}
                heightMm={30}
                borderColor={hexToRgba(primary, 0.55)}
              />
            )}
          </header>

          {basics.summary?.trim() && (
            <p
              onClick={interactive && onBasicsClick ? onBasicsClick : undefined}
              className={cn(
                'relative z-10 mt-3 text-[#334155]',
                interactive && 'cursor-pointer'
              )}
              style={{ fontSize: '0.94em' }}
            >
              <MarkdownText text={basics.summary} strongClassName="font-semibold text-[#0f172a]" />
            </p>
          )}

          {/* Sections with Skewed Minimalist Ribbon Tags */}
          <div
            className="relative z-10 mt-4 flex flex-col"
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
                  'section-block transition-colors',
                  section.items.length <= 1 && 'section-block-compact',
                  interactive && 'cursor-pointer hover:bg-slate-50/40'
                )}
              >
                <div className="section-heading mb-2.5 flex items-center gap-2.5">
                  <h2
                    className={cn(
                      'inline-block px-3.5 py-0.5 font-bold tracking-[0.06em] text-white',
                      isEn && 'uppercase'
                    )}
                    style={{
                      backgroundColor: primary,
                      fontSize: '0.96em',
                      clipPath: 'polygon(6px 0, 100% 0, calc(100% - 6px) 100%, 0 100%)',
                    }}
                  >
                    {section.title}
                  </h2>
                  <div
                    className="h-[1px] flex-1"
                    style={{ backgroundColor: hexToRgba(primary, 0.25) }}
                  />
                </div>

                <div className="section-items flex flex-col" style={{ gap: `${itemGap}px` }}>
                  {section.items.map((item) => (
                    <StandardItemRow
                      key={item.id}
                      item={item}
                      primary={primary}
                      isEn={isEn}
                      showItemTags={showItemTags}
                      entryLayout={themeConfig.entryLayout ?? 'two-col'}
                      tagStyle="pill"
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </div>
    </article>
  );
}
