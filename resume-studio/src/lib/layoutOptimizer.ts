import { getTemplateMeta } from '@/components/templates/templateCatalog';
import type { EntryHeaderLayout, FontPreset, ResumeVersion, TemplateId, ThemeConfig } from '@/types/resume';

export type OptimizationMode =
  | 'smart-auto'
  | 'smart-one-page'
  | 'smart-two-page'
  | 'hierarchy-polish';

export interface LayoutDomMetrics {
  pageHeightPx: number;
  paperWidthPx: number;
  renderedHeightPx: number;
  naturalContentHeightPx: number;
  fillRatio: number;
  pageCount: number;
  overflowPx: number;
  horizontalOverflowPx: number;
  elementOverlapCount: number;
  straddlingItemCount: number;
  straddlingPushPx: number;
  orphanHeadingCount: number;
  h1FontSizePx: number;
  h2FontSizePx: number;
  bodyFontSizePx: number;
  headingContrastRatio: number;
  sectionContrastRatio: number;
  isTwoColumn: boolean;
  sidebarHeightPx: number;
  mainHeightPx: number;
  columnImbalanceRatio: number;
}

export interface LayoutDimensionScore {
  key: 'pageFill' | 'hierarchy' | 'whitespace' | 'readability' | 'integrity' | 'harmony';
  label: string;
  score: number;
  maxScore: number;
  status: 'excellent' | 'good' | 'warn';
  detail: string;
}

export interface LayoutEvaluation {
  totalScore: number;
  grade: 'S' | 'A+' | 'A' | 'B' | 'C';
  dimensions: LayoutDimensionScore[];
  issues: string[];
  strengths: string[];
}

export interface OptimizationResult {
  mode: OptimizationMode;
  targetPages: 1 | 2;
  applied: boolean;
  warningNote?: string;
  recommendedAlternative?: OptimizationMode;
  beforeTheme: ThemeConfig;
  afterTheme: ThemeConfig;
  beforeMetrics: LayoutDomMetrics;
  afterMetrics: LayoutDomMetrics;
  beforeScore: LayoutEvaluation;
  afterScore: LayoutEvaluation;
  iterations: number;
  summary: string;
  actionsTaken: string[];
}

interface LadderProfile {
  fontSize: number;
  lineHeight: number;
  pagePadding: number;
  sectionGap: number;
  itemGap: number;
  letterSpacing: number;
}

const FALLBACK_A4_WIDTH_PX = (210 / 25.4) * 96; // 793.7px
const FALLBACK_A4_HEIGHT_PX = (297 / 25.4) * 96; // 1122.52px
const OVERFLOW_EPSILON_PX = 3;

const THREE_COL_TEMPLATES = new Set<TemplateId>([
  'academic',
  'formal-badge',
  'capsule-banner',
  'dual-header',
  'slashed-flag',
  'wall-street',
  'top-accent-clean',
  'diagonal-banner',
  'banner-split',
  'icon-spine',
  'table-grid',
  'framed-artistic',
]);

const SERIF_FRIENDLY_TEMPLATES = new Set<TemplateId>([
  'academic',
  'wall-street',
  'table-grid',
  'framed-artistic',
]);

/**
 * 25 publication-grade typographic profiles ordered strictly from most airy (idx 0)
 * to most compact (idx 24). Every profile enforces Gestalt proximity (sectionGap >= 1.38 * itemGap),
 * Harvard/WonderCV print-safe margins, and crisp legibility floors.
 */
function buildTypographicLadder(isDoubleColumn: boolean): LadderProfile[] {
  const maxPad = isDoubleColumn ? 16 : 21;
  const minPad = isDoubleColumn ? 8 : 9;

  const raw: Array<[number, number, number, number, number, number]> = [
    // [fontSize, lineHeight, padRatio(0..1), sectionGap, itemGap, letterSpacing]
    [14.0, 1.66, 1.0, 24, 14, 0.2],
    [14.0, 1.62, 0.94, 22, 13, 0.15],
    [13.5, 1.62, 0.9, 22, 13, 0.1],
    [13.5, 1.58, 0.85, 20, 12, 0.1],
    [13.5, 1.54, 0.8, 19, 11, 0],
    [13.0, 1.56, 0.78, 19, 11, 0],
    [13.0, 1.52, 0.72, 18, 10, 0],
    [13.0, 1.48, 0.66, 17, 10, 0],
    [13.0, 1.45, 0.6, 16, 9, 0],
    [12.5, 1.5, 0.58, 16, 9, 0],
    [12.5, 1.46, 0.52, 15, 9, 0],
    [12.5, 1.44, 0.46, 14, 8, 0], // Golden Standard Baseline (idx 11)
    [12.5, 1.4, 0.4, 13, 8, 0],
    [12.5, 1.36, 0.34, 12, 7, 0],
    [12.0, 1.42, 0.36, 13, 7, 0],
    [12.0, 1.38, 0.3, 12, 7, 0],
    [12.0, 1.34, 0.25, 11, 6, 0],
    [12.0, 1.31, 0.2, 10, 6, 0],
    [12.0, 1.28, 0.16, 9, 5, 0],
    [11.5, 1.34, 0.18, 10, 6, 0],
    [11.5, 1.3, 0.12, 9, 5, 0],
    [11.5, 1.27, 0.08, 8, 5, 0],
    [11.5, 1.24, 0.04, 8, 4, 0],
    [11.0, 1.26, 0.04, 7, 4, 0],
    [11.0, 1.22, 0.0, 7, 4, 0],
  ];

  return raw.map(([fontSize, lineHeight, padRatio, sectionGap, itemGap, letterSpacing]) => ({
    fontSize,
    lineHeight,
    pagePadding: Math.round(minPad + (maxPad - minPad) * padRatio),
    sectionGap,
    itemGap,
    letterSpacing,
  }));
}

function getPaperRoot(container: HTMLElement): HTMLElement {
  if (container.classList.contains('resume-paper')) return container;
  return container.querySelector<HTMLElement>('.resume-paper') ?? container;
}

function parsePx(val: string | null | undefined): number {
  if (!val) return 0;
  const n = Number.parseFloat(val);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Measures true rendered A4 geometry directly from the live DOM, including:
 * - True natural content height (even when < 297mm, unaffected by .resume-paper min-height)
 * - Horizontal overflow & child spillover
 * - Header / row bounding-box collisions
 * - Orphan section headings & straddling items across virtual A4 page boundaries
 * - Computed typography scale ratios (h1/body, h2/body) and 2-column balance
 */
export function measureResumeDomMetrics(
  containerEl: HTMLElement,
  probePageHeightPx?: number
): LayoutDomMetrics {
  const paper = getPaperRoot(containerEl);
  const paperRect = paper.getBoundingClientRect();
  const paperWidthPx = paper.offsetWidth > 200 ? paper.offsetWidth : FALLBACK_A4_WIDTH_PX;
  const scale = paperWidthPx > 0 ? paperRect.width / paperWidthPx : 1;
  const safeScale = scale > 0.05 ? scale : 1;
  const pageHeightPx =
    probePageHeightPx && probePageHeightPx > 500
      ? probePageHeightPx
      : FALLBACK_A4_HEIGHT_PX;

  const renderedHeightPx = Math.max(paper.scrollHeight, paper.offsetHeight);

  const toUnscaledRect = (el: Element): { top: number; bottom: number; left: number; right: number; width: number; height: number } => {
    const r = el.getBoundingClientRect();
    return {
      top: (r.top - paperRect.top) / safeScale,
      bottom: (r.bottom - paperRect.top) / safeScale,
      left: (r.left - paperRect.left) / safeScale,
      right: (r.right - paperRect.left) / safeScale,
      width: r.width / safeScale,
      height: r.height / safeScale,
    };
  };

  // Measure true natural content height for 2-column vs single-column templates
  const asideEl = paper.querySelector<HTMLElement>('aside');
  const mainEl = paper.querySelector<HTMLElement>('main');
  const isTwoColumn = Boolean(asideEl && mainEl);

  const measureColumnNaturalHeight = (col: HTMLElement): number => {
    const cs = window.getComputedStyle(col);
    const padBottom = parsePx(cs.paddingBottom);
    const children = Array.from(col.children).filter((child) => {
      if (child.getAttribute('aria-hidden') === 'true') return false;
      const r = child.getBoundingClientRect();
      return r.height > 1 && r.width > 1;
    });
    if (children.length === 0) return padBottom;
    let maxBottom = 0;
    for (const child of children) {
      const b = toUnscaledRect(child).bottom;
      if (b > maxBottom) maxBottom = b;
    }
    return maxBottom + padBottom;
  };

  let sidebarHeightPx = 0;
  let mainHeightPx = 0;
  let columnImbalanceRatio = 0;
  let naturalContentHeightPx = 0;

  if (isTwoColumn && asideEl && mainEl) {
    sidebarHeightPx = Math.round(measureColumnNaturalHeight(asideEl));
    mainHeightPx = Math.round(measureColumnNaturalHeight(mainEl));
    naturalContentHeightPx = Math.max(sidebarHeightPx, mainHeightPx);
    const maxCol = Math.max(sidebarHeightPx, mainHeightPx, 1);
    columnImbalanceRatio = Number((Math.abs(sidebarHeightPx - mainHeightPx) / maxCol).toFixed(3));
  } else {
    // Single-column / timeline / table-grid / framed-artistic:
    // Measure max bottom of real semantic content nodes + effective bottom padding
    const semanticNodes = paper.querySelectorAll<HTMLElement>(
      'header, section, .section-block, .resume-item, table'
    );
    let maxBottom = 0;
    semanticNodes.forEach((node) => {
      if (node.getAttribute('aria-hidden') === 'true') return;
      const rect = toUnscaledRect(node);
      if (rect.height > 0.5 && rect.bottom > maxBottom) {
        maxBottom = rect.bottom;
      }
    });

    // Determine bottom padding from paper or its primary padded inner child
    let padBottom = parsePx(window.getComputedStyle(paper).paddingBottom);
    if (padBottom < 4) {
      const paddedKids = Array.from(paper.children).filter(
        (el): el is HTMLElement => el instanceof HTMLElement && el.tagName === 'DIV'
      );
      for (const kid of paddedKids) {
        const pb = parsePx(window.getComputedStyle(kid).paddingBottom);
        if (pb > padBottom) padBottom = pb;
        const grandKid = kid.firstElementChild;
        if (grandKid instanceof HTMLElement) {
          const gpb = parsePx(window.getComputedStyle(grandKid).paddingBottom);
          if (gpb > 4 && pb > 4) {
            padBottom = Math.max(padBottom, pb + gpb);
          }
        }
      }
    }

    naturalContentHeightPx = maxBottom > 0 ? Math.round(maxBottom + padBottom) : renderedHeightPx;
  }

  // If actual rendered DOM overflows A4 (e.g., frame or table border), reflect the higher value
  const effectiveDocHeightPx =
    renderedHeightPx > pageHeightPx + OVERFLOW_EPSILON_PX
      ? Math.max(naturalContentHeightPx, renderedHeightPx)
      : naturalContentHeightPx;

  const pageCount =
    effectiveDocHeightPx <= pageHeightPx + OVERFLOW_EPSILON_PX
      ? 1
      : Math.max(1, Math.ceil((effectiveDocHeightPx - OVERFLOW_EPSILON_PX) / pageHeightPx));

  const overflowPx = Math.max(0, Math.round(effectiveDocHeightPx - pageHeightPx));
  const fillRatio = Number((effectiveDocHeightPx / pageHeightPx).toFixed(4));

  // Horizontal overflow check (root scrollWidth + visible content leaf spillover)
  let horizontalOverflowPx = Math.max(0, Math.round(paper.scrollWidth - paper.clientWidth));
  const spillTargets = paper.querySelectorAll<HTMLElement>(
    'header, section, .resume-item, table, h1, h2, h3, li, td, th'
  );
  spillTargets.forEach((el) => {
    if (el.getAttribute('aria-hidden') === 'true') return;
    const rect = toUnscaledRect(el);
    const rightSpill = Math.round(rect.right - paperWidthPx);
    if (rightSpill > horizontalOverflowPx + 2) {
      horizontalOverflowPx = rightSpill;
    }
    if (el.scrollWidth > el.clientWidth + 3) {
      const style = window.getComputedStyle(el);
      if (style.overflowX !== 'hidden' && style.textOverflow !== 'ellipsis') {
        horizontalOverflowPx = Math.max(horizontalOverflowPx, Math.round(el.scrollWidth - el.clientWidth));
      }
    }
  });

  // Overlap detection: check avatar vs h1, and item header title vs right-aligned date
  let elementOverlapCount = 0;
  const boxesOverlap = (
    a: { top: number; bottom: number; left: number; right: number },
    b: { top: number; bottom: number; left: number; right: number }
  ): boolean => {
    const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return ox > 3 && oy > 3;
  };

  const h1El = paper.querySelector<HTMLElement>('h1');
  const avatarImg = paper.querySelector<HTMLImageElement>('img');
  if (h1El && avatarImg) {
    if (boxesOverlap(toUnscaledRect(h1El), toUnscaledRect(avatarImg))) {
      elementOverlapCount += 1;
    }
  }

  // Check section-heading orphans, straddling resume items, & estimated print-break push-down
  let straddlingItemCount = 0;
  let straddlingPushPx = 0;
  let orphanHeadingCount = 0;
  const breakYs: number[] = [];
  for (let p = 1; p < pageCount; p += 1) {
    breakYs.push(p * pageHeightPx);
  }

  if (breakYs.length > 0) {
    // Print CSS uses break-inside: avoid on .resume-item & .section-block-compact.
    // Whenever an item straddles a page boundary, Chrome pushes it onto the next page,
    // extending the final printed page by ~(breakY - item.top) + print margin overhead!
    const breakPushByPage = new Array<number>(breakYs.length).fill(0);

    paper.querySelectorAll<HTMLElement>('.resume-item, .section-block-compact').forEach((node) => {
      const r = toUnscaledRect(node);
      breakYs.forEach((by, bIdx) => {
        if (r.top < by - 3 && r.bottom > by + 3) {
          if (node.classList.contains('resume-item')) {
            straddlingItemCount += 1;
          }
          const push = Math.max(0, Math.round(by - r.top)) + 20;
          if (push > breakPushByPage[bIdx]) {
            breakPushByPage[bIdx] = push;
          }
        }
      });
    });

    paper.querySelectorAll<HTMLElement>('.section-block').forEach((sec) => {
      const secRect = toUnscaledRect(sec);
      const isGridSection = window.getComputedStyle(sec).display === 'grid';
      if (isGridSection) {
        // Chromium's print engine frequently treats a multi-column CSS Grid row (e.g., table-grid)
        // as an indivisible fragment, pushing the entire crossing row onto the next page.
        breakYs.forEach((by, bIdx) => {
          if (secRect.top < by - 3 && secRect.bottom > by + 3 && secRect.height < pageHeightPx * 0.75) {
            const push = Math.max(0, Math.round(by - secRect.top)) + 16;
            if (push > breakPushByPage[bIdx]) {
              breakPushByPage[bIdx] = push;
            }
          }
        });
      }

      const heading = sec.querySelector<HTMLElement>('.section-heading');
      const firstItem = sec.querySelector<HTMLElement>('.resume-item');
      if (!heading || !firstItem) return;
      const hr = toUnscaledRect(heading);
      const ir = toUnscaledRect(firstItem);
      // Skip side-by-side label columns (e.g., table-grid, banner-split) where heading sits beside item
      if (Math.abs(hr.top - ir.top) < 12) return;
      breakYs.forEach((by, bIdx) => {
        const isOrphan = hr.bottom <= by + 4 && hr.top >= by - 76 && ir.top >= by - 2;
        if (isOrphan) {
          orphanHeadingCount += 1;
          const push = Math.max(0, Math.round(by - hr.top)) + 20;
          if (push > breakPushByPage[bIdx]) {
            breakPushByPage[bIdx] = push;
          }
        }
      });
    });

    // Sum per-break pushes + @page { margin-top: 12mm } (~46px) on Page 2+ so PDF print never spills Page 3
    straddlingPushPx = breakPushByPage.reduce((sum, p) => sum + p, 0) + breakYs.length * 52;
  }

  // Computed typography hierarchy scale
  const bodyFontSizePx = Number(parsePx(window.getComputedStyle(paper).fontSize).toFixed(2)) || 12.5;
  const h1FontSizePx = h1El
    ? Number(parsePx(window.getComputedStyle(h1El).fontSize).toFixed(2))
    : bodyFontSizePx * 1.8;
  const h2Candidates = Array.from(paper.querySelectorAll<HTMLElement>('h2'));
  const headingNodes =
    h2Candidates.length > 0
      ? h2Candidates
      : Array.from(paper.querySelectorAll<HTMLElement>('.section-heading'));
  const h2FontSizePx =
    headingNodes.length > 0
      ? Number(
          (
            headingNodes.reduce((acc, el) => acc + parsePx(window.getComputedStyle(el).fontSize), 0) /
            headingNodes.length
          ).toFixed(2)
        )
      : bodyFontSizePx * 1.1;

  const headingContrastRatio = Number((h1FontSizePx / Math.max(bodyFontSizePx, 1)).toFixed(2));
  const sectionContrastRatio = Number((h2FontSizePx / Math.max(bodyFontSizePx, 1)).toFixed(2));

  return {
    pageHeightPx,
    paperWidthPx,
    renderedHeightPx,
    naturalContentHeightPx: effectiveDocHeightPx,
    fillRatio,
    pageCount,
    overflowPx,
    horizontalOverflowPx,
    elementOverlapCount,
    straddlingItemCount,
    straddlingPushPx,
    orphanHeadingCount,
    h1FontSizePx,
    h2FontSizePx,
    bodyFontSizePx,
    headingContrastRatio,
    sectionContrastRatio,
    isTwoColumn,
    sidebarHeightPx,
    mainHeightPx,
    columnImbalanceRatio,
  };
}

/**
 * 6-dimension professional resume layout evaluation (0–100 score),
 * grounded in Harvard OCS / Jake's Resume / WonderCV / YCResume scoring rubrics.
 */
export function evaluateLayoutScore(
  version: ResumeVersion,
  metrics: LayoutDomMetrics
): LayoutEvaluation {
  const { themeConfig } = version;
  const issues: string[] = [];
  const strengths: string[] = [];
  const meta = getTemplateMeta(themeConfig.templateId);
  const itemGap = themeConfig.itemGap ?? 9;

  // 1. Page Fill & Anti-Orphan-Tail (28 pts)
  let fillScore = 28;
  let fillDetail = '';
  const pct = Math.round(metrics.fillRatio * 100);
  if (metrics.pageCount === 1) {
    if (metrics.fillRatio >= 0.86 && metrics.fillRatio <= 1.003) {
      fillScore = 28;
      fillDetail = `黄金单页满版 (${pct}%)`;
      strengths.push(`单页填充率 ${pct}%，视觉饱满无溢尾`);
    } else if (metrics.fillRatio >= 0.76) {
      fillScore = 24;
      fillDetail = `单页适中 (${pct}%)，可微增留白呼吸感`;
    } else if (metrics.fillRatio >= 0.64) {
      fillScore = 19;
      fillDetail = `单页偏稀疏 (${pct}%)，页底留白偏多`;
      issues.push(`页底留白偏多（当前内容仅占单页 ${pct}%），建议自动放大行距与边距`);
    } else {
      fillScore = 14;
      fillDetail = `内容稀疏 (${pct}%)，建议适度扩充或放大版面`;
      issues.push(`当前内容仅占 A4 单页 ${pct}%，页底空旷`);
    }
  } else if (metrics.pageCount === 2) {
    if (metrics.fillRatio >= 1.72 && metrics.fillRatio <= 2.005) {
      fillScore = 27;
      fillDetail = `双页黄金均衡 (${pct}%)`;
      strengths.push(`双页版面均衡饱满 (${pct}%)`);
    } else if (metrics.fillRatio <= 1.24) {
      fillScore = 10;
      fillDetail = `尴尬单页溢尾 (+${metrics.overflowPx}px)`;
      issues.push(`超出单页 +${metrics.overflowPx}px 导致第 2 页仅剩少量溢尾，强烈建议一键压回单页`);
    } else if (metrics.fillRatio >= 1.48) {
      fillScore = 21;
      fillDetail = `双页较均衡 (${pct}%)`;
    } else {
      fillScore = 15;
      fillDetail = `第 2 页留白过多 (${pct}%)`;
      issues.push(`当前占 ${pct}%（第 2 页仅占 ${pct - 100}%），建议压成 1 页或扩展成饱满 2 页`);
    }
  } else {
    const tailPct = Math.round((metrics.fillRatio - (metrics.pageCount - 1)) * 100);
    fillScore = tailPct < 35 ? 11 : 18;
    fillDetail = `共 ${metrics.pageCount} 页 (${pct}%)`;
    issues.push(`简历达到 ${metrics.pageCount} 页（末页仅占 ${tailPct}%），建议优化页数控制`);
  }

  // 2. Visual Hierarchy — 主次分明 (20 pts)
  let hierarchyScore = 20;
  const gapRatio = themeConfig.sectionGap / Math.max(itemGap, 1);
  if (metrics.headingContrastRatio < 1.55) {
    hierarchyScore -= 5;
    issues.push(`姓名与正文字号比偏小 (${metrics.headingContrastRatio}×)，抬头辨识度不足`);
  }
  if (gapRatio < 1.22) {
    hierarchyScore -= 6;
    issues.push(`模块间距 (${themeConfig.sectionGap}px) 与条目间距 (${itemGap}px) 过于接近，主次层次不够拉开`);
  } else if (gapRatio < 1.35) {
    hierarchyScore -= 2;
  } else {
    strengths.push(`模块/条目间距比 ${gapRatio.toFixed(2)}×，结构主次分明`);
  }

  // Check bold metric/keyword emphasis in bullets
  const allBullets = version.sections
    .filter((s) => s.enabled)
    .flatMap((s) => s.items.filter((i) => i.enabled).flatMap((i) => i.description))
    .filter((line) => line.trim().length > 0);
  const boldBullets = allBullets.filter((line) => /\*\*[^*]+\*\*/.test(line));
  if (allBullets.length >= 4 && boldBullets.length === 0) {
    hierarchyScore -= 3;
    issues.push('正文要点缺少加粗重点词（可用 **关键词** 突出核心指标与成果）');
  }
  hierarchyScore = Math.max(6, hierarchyScore);
  const hierarchyDetail =
    gapRatio >= 1.35
      ? `标题比 ${metrics.headingContrastRatio}× · 间距比 ${gapRatio.toFixed(2)}×`
      : `间距比偏紧 (${gapRatio.toFixed(2)}×)`;

  // 3. Whitespace & Breathing Rhythm (16 pts)
  let whitespaceScore = 16;
  if (themeConfig.pagePadding < 9) {
    whitespaceScore -= 5;
    issues.push(`页边距仅 ${themeConfig.pagePadding}mm，打印存在切边风险`);
  } else if (themeConfig.pagePadding > 22) {
    whitespaceScore -= 4;
    issues.push(`页边距 ${themeConfig.pagePadding}mm 偏宽，挤压正文有效宽度`);
  }
  if (themeConfig.lineHeight < 1.26) {
    whitespaceScore -= 5;
    issues.push(`行高 ${themeConfig.lineHeight} 偏挤，易造成阅读压迫感`);
  } else if (themeConfig.lineHeight > 1.72) {
    whitespaceScore -= 3;
  }
  if ((themeConfig.letterSpacing ?? 0) > 0.6) {
    whitespaceScore -= 3;
    issues.push(`字间距 ${themeConfig.letterSpacing}px 过大，文字发散`);
  }
  whitespaceScore = Math.max(4, whitespaceScore);
  const whitespaceDetail = `边距 ${themeConfig.pagePadding}mm · 行高 ${themeConfig.lineHeight}`;

  // 4. Readability Floor (14 pts)
  let readabilityScore = 14;
  if (themeConfig.fontSize < 11.0) {
    readabilityScore -= 8;
    issues.push(`正文字号 ${themeConfig.fontSize}px 过小，HR 快速浏览费力`);
  } else if (themeConfig.fontSize < 11.5) {
    readabilityScore -= 3;
  } else if (themeConfig.fontSize > 15.0) {
    readabilityScore -= 4;
    issues.push(`正文字号 ${themeConfig.fontSize}px 偏大，显得幼稚且信息量偏低`);
  } else if (metrics.pageCount >= 2 && themeConfig.fontSize >= 14.0) {
    readabilityScore -= 3;
    issues.push(`双页简历正文字号 ${themeConfig.fontSize}px 偏大，建议收紧至 12–13.5px 更显专业干练`);
  }
  if (themeConfig.lineHeight < 1.22) {
    readabilityScore -= 4;
  }
  readabilityScore = Math.max(2, readabilityScore);
  const readabilityDetail = `正文 ${themeConfig.fontSize}px（标准 11.5–13.5px）`;

  // 5. Structural Integrity — Zero Overflow / Clipping / Orphans / Print-Safe Break (14 pts)
  let integrityScore = 14;
  const printOverflowRisk =
    metrics.pageCount === 2 &&
    metrics.naturalContentHeightPx + metrics.straddlingPushPx > metrics.pageHeightPx * 2.002;
  if (metrics.horizontalOverflowPx > 3) {
    integrityScore -= Math.min(8, Math.ceil(metrics.horizontalOverflowPx / 3));
    issues.push(`检测到水平溢出 +${metrics.horizontalOverflowPx}px（可能因超长英文/URL 或栅格间距引起）`);
  }
  if (metrics.elementOverlapCount > 0) {
    integrityScore -= 6;
    issues.push(`检测到 ${metrics.elementOverlapCount} 处元素重叠`);
  }
  if (metrics.orphanHeadingCount > 0) {
    integrityScore -= 4;
    issues.push(`检测到 ${metrics.orphanHeadingCount} 处孤儿模块标题落在页底`);
  }
  if (printOverflowRisk) {
    integrityScore -= 4;
    issues.push('第 1–2 页交界跨页保护可能导致打印 PDF 溢至第 3 页，建议一键优化预留缓冲');
  } else if (metrics.pageCount > 1 && metrics.straddlingItemCount > 2) {
    integrityScore -= 2;
  }
  integrityScore = Math.max(0, integrityScore);
  const integrityDetail =
    metrics.horizontalOverflowPx <= 3 &&
    metrics.elementOverlapCount === 0 &&
    metrics.orphanHeadingCount === 0 &&
    !printOverflowRisk
      ? '零溢出 · 零重叠 · 打印防溢安全'
      : printOverflowRisk
        ? '打印存在溢至下页风险'
        : `溢出 ${metrics.horizontalOverflowPx}px · 重叠 ${metrics.elementOverlapCount} · 孤儿 ${metrics.orphanHeadingCount}`;

  // 6. Template & Column Harmony (8 pts)
  let harmonyScore = 8;
  const isEn = themeConfig.locale === 'en';
  const preset = themeConfig.fontPreset ?? (themeConfig.fontFamily === 'serif' ? 'songti' : 'yahei');
  if (isEn && (preset === 'kaiti' || preset === 'heiti')) {
    harmonyScore -= 3;
    issues.push('英文简历建议切换为 Arial 或宋体西文栈，避免中文字体西文字符错距');
  }
  if (metrics.isTwoColumn && metrics.columnImbalanceRatio > 0.42 && metrics.pageCount > 1) {
    harmonyScore -= 3;
    issues.push(
      `双栏左右高度失衡 (${Math.round(metrics.columnImbalanceRatio * 100)}%)，建议微调栏内模块或换单栏模板`
    );
  } else if (metrics.isTwoColumn && metrics.columnImbalanceRatio > 0.55) {
    harmonyScore -= 2;
  }
  harmonyScore = Math.max(2, harmonyScore);
  const harmonyDetail = metrics.isTwoColumn
    ? `${meta.name} · 双栏差 ${Math.round(metrics.columnImbalanceRatio * 100)}%`
    : `${meta.name} · 单栏 ATS 友好`;

  const dimensions: LayoutDimensionScore[] = [
    {
      key: 'pageFill',
      label: '页面利用率',
      score: fillScore,
      maxScore: 28,
      status: fillScore >= 25 ? 'excellent' : fillScore >= 19 ? 'good' : 'warn',
      detail: fillDetail,
    },
    {
      key: 'hierarchy',
      label: '主次层级感',
      score: hierarchyScore,
      maxScore: 20,
      status: hierarchyScore >= 18 ? 'excellent' : hierarchyScore >= 14 ? 'good' : 'warn',
      detail: hierarchyDetail,
    },
    {
      key: 'whitespace',
      label: '呼吸与留白',
      score: whitespaceScore,
      maxScore: 16,
      status: whitespaceScore >= 14 ? 'excellent' : whitespaceScore >= 11 ? 'good' : 'warn',
      detail: whitespaceDetail,
    },
    {
      key: 'readability',
      label: '阅读舒适度',
      score: readabilityScore,
      maxScore: 14,
      status: readabilityScore >= 13 ? 'excellent' : readabilityScore >= 10 ? 'good' : 'warn',
      detail: readabilityDetail,
    },
    {
      key: 'integrity',
      label: '防溢出截断',
      score: integrityScore,
      maxScore: 14,
      status: integrityScore >= 13 ? 'excellent' : integrityScore >= 10 ? 'good' : 'warn',
      detail: integrityDetail,
    },
    {
      key: 'harmony',
      label: '版式协调度',
      score: harmonyScore,
      maxScore: 8,
      status: harmonyScore >= 7 ? 'excellent' : harmonyScore >= 5 ? 'good' : 'warn',
      detail: harmonyDetail,
    },
  ];

  const totalScore = Math.min(
    100,
    Math.max(0, dimensions.reduce((sum, d) => sum + d.score, 0))
  );

  const grade: LayoutEvaluation['grade'] =
    totalScore >= 94
      ? 'S'
      : totalScore >= 88
        ? 'A+'
        : totalScore >= 80
          ? 'A'
          : totalScore >= 70
            ? 'B'
            : 'C';

  return {
    totalScore,
    grade,
    dimensions,
    issues,
    strengths,
  };
}

/**
 * Computes smart typographic harmony defaults ("主次分明") for font pairing & entry header layout.
 */
function buildHarmonyPatch(version: ResumeVersion): {
  patch: Partial<ThemeConfig>;
  notes: string[];
} {
  const { themeConfig } = version;
  const meta = getTemplateMeta(themeConfig.templateId);
  const isEn = themeConfig.locale === 'en';
  const patch: Partial<ThemeConfig> = {};
  const notes: string[] = [];

  const currentPreset: FontPreset =
    themeConfig.fontPreset ?? (themeConfig.fontFamily === 'serif' ? 'songti' : 'pingfang');

  // Harmonize mismatched fonts (respect intentional pingfang / songti / yahei choices)
  if (isEn && (currentPreset === 'kaiti' || currentPreset === 'heiti')) {
    const nextFont: FontPreset = SERIF_FRIENDLY_TEMPLATES.has(themeConfig.templateId)
      ? 'songti'
      : 'arial';
    patch.fontPreset = nextFont;
    patch.fontFamily = nextFont === 'songti' ? 'serif' : 'sans';
    notes.push(
      `西文排版适配：切换为 ${nextFont === 'songti' ? '学术衬线 · 宋体' : '经典西文 · Arial'}`
    );
  } else if (!isEn && currentPreset === 'kaiti') {
    const nextFont: FontPreset = SERIF_FRIENDLY_TEMPLATES.has(themeConfig.templateId)
      ? 'songti'
      : 'pingfang';
    patch.fontPreset = nextFont;
    patch.fontFamily = nextFont === 'songti' ? 'serif' : 'sans';
    notes.push(
      `正文易读性优化：楷体切换为 ${nextFont === 'songti' ? '学术衬线 · 宋体' : '苹方 · 思源黑'}`
    );
  }

  // Decide optimal entry header column layout (prevent 3-col squishing on long titles or double-col)
  const visibleItems = version.sections
    .filter((s) => s.enabled)
    .flatMap((s) => s.items.filter((i) => i.enabled));
  const avgTitleLen =
    visibleItems.length > 0
      ? visibleItems.reduce((acc, i) => acc + i.title.trim().length, 0) / visibleItems.length
      : 0;

  const canUseThreeCol = THREE_COL_TEMPLATES.has(themeConfig.templateId) && meta.layout === 'single';
  const recommendedEntryLayout: EntryHeaderLayout =
    !canUseThreeCol || isEn || avgTitleLen > 14 ? 'two-col' : (themeConfig.entryLayout ?? 'two-col');

  if (recommendedEntryLayout !== (themeConfig.entryLayout ?? 'two-col')) {
    patch.entryLayout = recommendedEntryLayout;
    notes.push('经历表头切换为两栏自适应，避免长职位名挤压换行');
  }

  return { patch, notes };
}

/**
 * Closed-loop DOM-measured One-Click Layout Optimization Engine v2.0.
 * - Dual-target tournament in borderline zones (1.06–1.42 pages) instead of a blind 1.24 cliff
 * - Print-safe 2-page constraint accounting for CSS break-inside: avoid push-down (prevents 3rd-page PDF spills)
 * - Aesthetic ceiling on 2-page CVs (never stretches borderline resumes into giant 14px + 21mm margins)
 * - Physical-limit & zero-regression safety guards on every mode so optimization never worsens layout
 */
export async function optimizeResumeLayout(params: {
  version: ResumeVersion;
  mode: OptimizationMode;
  measureDom: () => LayoutDomMetrics;
  probeTheme: (nextTheme: ThemeConfig) => Promise<LayoutDomMetrics>;
}): Promise<OptimizationResult> {
  const { version, mode, measureDom, probeTheme } = params;
  const beforeTheme: ThemeConfig = { ...version.themeConfig };
  const beforeMetrics = measureDom();
  const beforeScore = evaluateLayoutScore(version, beforeMetrics);

  const meta = getTemplateMeta(beforeTheme.templateId);
  const isDouble = meta.layout === 'double';
  const isTableGrid = beforeTheme.templateId === 'table-grid';
  const ladder = buildTypographicLadder(isDouble);
  const { patch: harmonyPatch, notes: actionsTaken } = buildHarmonyPatch(version);

  let iterations = 0;

  type ProbedEntry = { theme: ThemeConfig; metrics: LayoutDomMetrics; score: LayoutEvaluation };

  const evaluateCandidate = (theme: ThemeConfig, metrics: LayoutDomMetrics): ProbedEntry => ({
    theme,
    metrics,
    score: evaluateLayoutScore({ ...version, themeConfig: theme }, metrics),
  });

  const makeCandidate = (profile: LadderProfile, extra?: Partial<ThemeConfig>): ThemeConfig => ({
    ...beforeTheme,
    ...harmonyPatch,
    fontSize: profile.fontSize,
    lineHeight: profile.lineHeight,
    pagePadding: profile.pagePadding,
    sectionGap: profile.sectionGap,
    itemGap: profile.itemGap,
    letterSpacing: profile.letterSpacing,
    ...extra,
  });

  const probedCache = new Map<number, ProbedEntry>();

  const evalLadderIdx = async (
    idx: number,
    extra?: Partial<ThemeConfig>
  ): Promise<ProbedEntry> => {
    const clamped = Math.max(0, Math.min(ladder.length - 1, idx));
    if (!extra && probedCache.has(clamped)) {
      return probedCache.get(clamped)!;
    }
    const candidate = makeCandidate(ladder[clamped], extra);
    iterations += 1;
    const metrics = await probeTheme(candidate);
    const entry = evaluateCandidate(candidate, metrics);
    if (!extra) {
      probedCache.set(clamped, entry);
    }
    return entry;
  };

  const probeCustom = async (theme: ThemeConfig): Promise<ProbedEntry> => {
    iterations += 1;
    const metrics = await probeTheme(theme);
    return evaluateCandidate(theme, metrics);
  };

  // Print-safe 2-page acceptance: accounts for CSS break-inside: avoid pushing straddling items onto Page 2
  const isTwoPagePrintSafe = (m: LayoutDomMetrics): boolean => {
    const extraGridBuffer = isTableGrid && m.straddlingItemCount > 0 ? 48 : 0;
    const estimatedPrintHeight = m.naturalContentHeightPx + m.straddlingPushPx + extraGridBuffer;
    return (
      m.pageCount <= 2 &&
      m.fillRatio <= 1.935 &&
      estimatedPrintHeight <= m.pageHeightPx * 1.975
    );
  };

  // Mode 1: Page-Count-Preserving Hierarchy Polish
  if (mode === 'hierarchy-polish') {
    const safeItemGap = Math.max(5, Math.min(13, beforeTheme.itemGap ?? 8));
    const desiredSectionGap = Math.min(24, Math.max(beforeTheme.sectionGap, Math.round(safeItemGap * 1.6)));
    let polishedTheme: ThemeConfig = {
      ...beforeTheme,
      ...harmonyPatch,
      fontSize: Math.max(11.5, Math.min(beforeMetrics.pageCount >= 2 ? 13.5 : 14, beforeTheme.fontSize)),
      lineHeight: Math.max(1.28, Math.min(beforeMetrics.pageCount >= 2 ? 1.56 : 1.62, beforeTheme.lineHeight)),
      pagePadding: Math.max(
        isDouble ? 9 : 10,
        Math.min(isDouble ? 16 : beforeMetrics.pageCount >= 2 ? 18 : 20, beforeTheme.pagePadding)
      ),
      sectionGap: desiredSectionGap,
      itemGap: safeItemGap,
      letterSpacing: Math.min(0.2, Math.max(0, beforeTheme.letterSpacing ?? 0)),
    };

    let polished = await probeCustom(polishedTheme);

    // Never allow hierarchy-polish to accidentally push a 1-page resume onto 2 pages!
    if (polished.metrics.pageCount > beforeMetrics.pageCount) {
      const tighterItemGap = Math.max(4, safeItemGap - 2);
      const balancedSectionGap = Math.max(
        beforeTheme.sectionGap,
        Math.min(desiredSectionGap, Math.round(tighterItemGap * 1.65))
      );
      polishedTheme = {
        ...polishedTheme,
        itemGap: tighterItemGap,
        sectionGap: balancedSectionGap,
        lineHeight: Math.max(1.26, Number((polishedTheme.lineHeight - 0.04).toFixed(2))),
      };
      polished = await probeCustom(polishedTheme);
    }

    const improvedOrPreserved =
      polished.metrics.pageCount <= beforeMetrics.pageCount &&
      polished.score.totalScore >= beforeScore.totalScore;
    const actuallyChanged =
      polished.theme.fontSize !== beforeTheme.fontSize ||
      polished.theme.lineHeight !== beforeTheme.lineHeight ||
      polished.theme.pagePadding !== beforeTheme.pagePadding ||
      polished.theme.sectionGap !== beforeTheme.sectionGap ||
      (polished.theme.itemGap ?? 9) !== (beforeTheme.itemGap ?? 9) ||
      polished.theme.fontPreset !== beforeTheme.fontPreset ||
      polished.theme.entryLayout !== beforeTheme.entryLayout;

    if (!improvedOrPreserved || !actuallyChanged) {
      iterations += 1;
      await probeTheme(beforeTheme);
      return {
        mode,
        targetPages: beforeMetrics.pageCount > 1 ? 2 : 1,
        applied: false,
        beforeTheme,
        afterTheme: beforeTheme,
        beforeMetrics,
        afterMetrics: beforeMetrics,
        beforeScore,
        afterScore: beforeScore,
        iterations,
        summary: `当前版式主次层级已处最优平衡（${beforeScore.totalScore} 分），无需改动`,
        actionsTaken: ['已检测字号比、模块/条目间距比与分页边界，当前参数已达最佳平衡'],
      };
    }

    if (polished.theme.sectionGap > beforeTheme.sectionGap) {
      actionsTaken.push(
        `拉开模块/条目间距至 ${polished.theme.sectionGap}/${polished.theme.itemGap}px，建立主次格式塔层级`
      );
    }
    return {
      mode,
      targetPages: polished.metrics.pageCount > 1 ? 2 : 1,
      applied: true,
      beforeTheme,
      afterTheme: polished.theme,
      beforeMetrics,
      afterMetrics: polished.metrics,
      beforeScore,
      afterScore: polished.score,
      iterations,
      summary: `层级精修完成：评分 ${beforeScore.totalScore} → ${polished.score.totalScore} 分`,
      actionsTaken,
    };
  }

  // Reusable Solver A: Best 1-Page Fit up to maxAllowedIdx
  const solveOnePage = async (
    maxAllowedIdx: number,
    allowEmergencyRescue: boolean
  ): Promise<{ entry: ProbedEntry; fitIndex: number | null; extraNotes: string[] }> => {
    const targetMaxFill = 0.990;
    const extraNotes: string[] = [];
    let lo = 0;
    let hi = maxAllowedIdx;
    let bestFitIdx: number | null = null;

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const probed = await evalLadderIdx(mid);
      if (probed.metrics.fillRatio <= targetMaxFill && probed.metrics.pageCount === 1) {
        bestFitIdx = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    if (bestFitIdx !== null) {
      let best = await evalLadderIdx(bestFitIdx);

      // Two-step fine-tune interpolation between bestFitIdx and bestFitIdx - 1 to land in 93–98%
      if (bestFitIdx > 0 && best.metrics.fillRatio < 0.925) {
        const airier = ladder[bestFitIdx - 1];
        const tight = ladder[bestFitIdx];
        for (const alpha of [0.65, 0.42]) {
          const nudgedTheme: ThemeConfig = {
            ...best.theme,
            pagePadding: Math.round(tight.pagePadding + (airier.pagePadding - tight.pagePadding) * alpha),
            sectionGap: Math.round(tight.sectionGap + (airier.sectionGap - tight.sectionGap) * alpha),
            itemGap: Math.round(tight.itemGap + (airier.itemGap - tight.itemGap) * alpha),
            lineHeight: Number(
              (tight.lineHeight + (airier.lineHeight - tight.lineHeight) * alpha).toFixed(2)
            ),
          };
          const nudged = await probeCustom(nudgedTheme);
          if (
            nudged.metrics.fillRatio <= targetMaxFill &&
            nudged.metrics.pageCount === 1 &&
            nudged.metrics.fillRatio > best.metrics.fillRatio
          ) {
            best = nudged;
            break;
          }
        }
      }

      // Extra sparse-content boost when even idx 0 is < 82%
      if (bestFitIdx === 0 && best.metrics.fillRatio < 0.82) {
        const boostedSteps: Array<Partial<ThemeConfig>> = [
          {
            fontSize: 14.5,
            pagePadding: isDouble ? 18 : 22,
            sectionGap: 28,
            itemGap: 16,
            lineHeight: 1.72,
          },
          {
            fontSize: 14.0,
            pagePadding: isDouble ? 17 : 22,
            sectionGap: 26,
            itemGap: 15,
            lineHeight: 1.7,
          },
        ];
        for (const patch of boostedSteps) {
          const boosted = await probeCustom({ ...best.theme, ...patch });
          if (boosted.metrics.fillRatio <= targetMaxFill && boosted.metrics.pageCount === 1) {
            best = boosted;
            break;
          }
        }
      }

      return { entry: best, fitIndex: bestFitIdx, extraNotes };
    }

    // Did not fit 1 page within ladder[0..maxAllowedIdx]
    let tightest = await evalLadderIdx(maxAllowedIdx);

    if (allowEmergencyRescue && tightest.metrics.overflowPx > 0 && tightest.metrics.overflowPx <= 85) {
      const hasAnyTags = version.sections.some(
        (s) => s.enabled && s.items.some((i) => i.enabled && (i.tags?.length ?? 0) > 0)
      );
      if (beforeTheme.showItemTags !== false && hasAnyTags) {
        const noTags = await evalLadderIdx(maxAllowedIdx, { showItemTags: false });
        if (noTags.metrics.fillRatio <= targetMaxFill && noTags.metrics.pageCount === 1) {
          extraNotes.push('自动隐藏冗余条目关键词标签，成功收进完美单页');
          return { entry: noTags, fitIndex: maxAllowedIdx, extraNotes };
        }
        if (noTags.metrics.fillRatio < tightest.metrics.fillRatio) {
          tightest = noTags;
        }
      }

      // Last-resort crisp compact rescue (still >= 11px, 8mm print-safe edge)
      if (tightest.metrics.overflowPx <= 62) {
        const rescue = await probeCustom({
          ...tightest.theme,
          pagePadding: 8,
          sectionGap: 6,
          itemGap: 4,
          lineHeight: 1.19,
        });
        if (rescue.metrics.fillRatio <= targetMaxFill && rescue.metrics.pageCount === 1) {
          extraNotes.push('启用紧凑单页边界微调（8mm 边距），成功压缩至单页无溢尾');
          return { entry: rescue, fitIndex: maxAllowedIdx, extraNotes };
        }
      }
    }

    return { entry: tightest, fitIndex: null, extraNotes };
  };

  // Reusable Solver B: Print-Safe & Anti-Bloat 2-Page Solver
  const solveTwoPage = async (): Promise<{ entry: ProbedEntry; fitIndex: number | null; extraNotes: string[] }> => {
    // Cap 2-page expansion at idx 4 (13.5px / lh 1.54 / pad 18mm) — never inflate to 14px + 21mm fake padding!
    const minTwoPageIdx = 4;
    const maxTwoPageIdx = ladder.length - 1;
    const extraNotes: string[] = [];

    let lo = minTwoPageIdx;
    let hi = maxTwoPageIdx;
    let bestFitIdx: number | null = null;

    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const probed = await evalLadderIdx(mid);
      if (isTwoPagePrintSafe(probed.metrics)) {
        bestFitIdx = mid;
        hi = mid - 1;
      } else {
        lo = mid + 1;
      }
    }

    if (bestFitIdx !== null) {
      let best = await evalLadderIdx(bestFitIdx);

      // Anti-orphan / print-clean comparison with immediate tighter neighbor
      if (bestFitIdx + 1 <= maxTwoPageIdx && (best.metrics.orphanHeadingCount > 0 || best.metrics.straddlingItemCount > 0)) {
        const alt = await evalLadderIdx(bestFitIdx + 1);
        if (
          isTwoPagePrintSafe(alt.metrics) &&
          alt.metrics.fillRatio >= 1.66 &&
          (alt.metrics.orphanHeadingCount < best.metrics.orphanHeadingCount ||
            (alt.score.totalScore > best.score.totalScore))
        ) {
          best = alt;
          bestFitIdx = bestFitIdx + 1;
        }
      }

      // Gentle fine-tune expansion toward 178–190% ONLY while staying strictly print-safe
      if (bestFitIdx > minTwoPageIdx && best.metrics.fillRatio < 1.80) {
        const airier = ladder[bestFitIdx - 1];
        const tight = ladder[bestFitIdx];
        const nudgedTheme: ThemeConfig = {
          ...best.theme,
          pagePadding: Math.round((tight.pagePadding + airier.pagePadding) / 2),
          sectionGap: Math.round((tight.sectionGap + airier.sectionGap) / 2),
          itemGap: Math.round((tight.itemGap + airier.itemGap) / 2),
          lineHeight: Number(((tight.lineHeight + airier.lineHeight) / 2).toFixed(2)),
        };
        const nudged = await probeCustom(nudgedTheme);
        if (
          isTwoPagePrintSafe(nudged.metrics) &&
          nudged.metrics.fillRatio > best.metrics.fillRatio &&
          nudged.score.totalScore >= best.score.totalScore
        ) {
          best = nudged;
        }
      }

      if (best.metrics.straddlingPushPx > 0) {
        extraNotes.push('已自动预留第 1–2 页打印防截断缓冲，避免导出 PDF 溢至第 3 页');
      }
      return { entry: best, fitIndex: bestFitIdx, extraNotes };
    }

    // Even tightest idx exceeded 2 pages (rare 2.3+ page ultra-dense CV)
    const tightest = await evalLadderIdx(maxTwoPageIdx);
    return { entry: tightest, fitIndex: null, extraNotes };
  };

  let targetPages: 1 | 2 = mode === 'smart-two-page' ? 2 : 1;
  let finalEntry: ProbedEntry;
  let applied = true;
  let warningNote: string | undefined;
  let recommendedAlternative: OptimizationMode | undefined;

  if (mode === 'smart-auto') {
    const baseProbe = await evalLadderIdx(11); // Golden Standard (12.5px / lh 1.44 / pad 14mm)

    if (baseProbe.metrics.fillRatio <= 1.06) {
      targetPages = 1;
      const oneRes = await solveOnePage(21, false);
      finalEntry = oneRes.entry;
      actionsTaken.push(...oneRes.extraNotes);
    } else if (baseProbe.metrics.fillRatio > 1.42) {
      targetPages = 2;
      const twoRes = await solveTwoPage();
      finalEntry = twoRes.entry;
      actionsTaken.push(
        `基准内容达 ${Math.round(baseProbe.metrics.fillRatio * 100)}%，自动采用打印安全「黄金双页均衡」`,
        ...twoRes.extraNotes
      );
    } else {
      // Borderline 1.06–1.42p (Classic 科研院所 / 硕博简历临界区):
      // Run Dual-Target Tournament comparing readable 1-page (>=11.5px) vs non-bloated 2-page (<=13.5px)!
      const oneRes = await solveOnePage(21, false);
      const twoRes = await solveTwoPage();

      const oneFitsCleanly =
        oneRes.fitIndex !== null &&
        oneRes.entry.metrics.pageCount === 1 &&
        oneRes.entry.theme.fontSize >= 11.5;

      const twoIsBalanced =
        twoRes.fitIndex !== null &&
        twoRes.entry.metrics.pageCount === 2 &&
        twoRes.entry.metrics.fillRatio >= 1.66;

      if (oneFitsCleanly && !twoIsBalanced) {
        targetPages = 1;
        finalEntry = oneRes.entry;
        actionsTaken.push('临界内容双策略博弈：精选高可读单页满版，避免第 2 页留白过多', ...oneRes.extraNotes);
      } else if (!oneFitsCleanly) {
        targetPages = 2;
        finalEntry = twoRes.entry;
        actionsTaken.push(
          '单页需压缩至 11.5px 以下影响阅读，已自动转为打印安全「黄金双页均衡」',
          ...twoRes.extraNotes
        );
      } else {
        // Both are valid! Prefer crisp 1-page if score >= 2-page or fontSize >= 12px; prefer lush 2-page if 1-page was squeezed to 11.5px and 2-page scores higher
        const preferTwo =
          oneRes.entry.theme.fontSize < 12.0 &&
          twoRes.entry.metrics.fillRatio >= 1.72 &&
          twoRes.entry.score.totalScore > oneRes.entry.score.totalScore;
        if (preferTwo) {
          targetPages = 2;
          finalEntry = twoRes.entry;
          actionsTaken.push('双页版面充盈且阅读更舒适，智能选用「黄金双页均衡」', ...twoRes.extraNotes);
        } else {
          targetPages = 1;
          finalEntry = oneRes.entry;
          actionsTaken.push('双策略博弈优选「黄金单页满版」，信息紧凑且零溢尾', ...oneRes.extraNotes);
        }
      }
    }

    // Zero-Regression Guard for smart-auto: never replace an already superior, print-safe layout
    const beforePrintSafe =
      beforeMetrics.pageCount === 1 || isTwoPagePrintSafe(beforeMetrics);
    if (
      beforeMetrics.pageCount === finalEntry.metrics.pageCount &&
      beforePrintSafe &&
      beforeMetrics.horizontalOverflowPx === 0 &&
      beforeScore.totalScore >= finalEntry.score.totalScore &&
      !(beforeMetrics.pageCount === 1 && beforeMetrics.fillRatio < 0.88 && finalEntry.metrics.fillRatio >= 0.90)
    ) {
      applied = false;
      finalEntry = evaluateCandidate(beforeTheme, beforeMetrics);
    }
  } else if (mode === 'smart-one-page') {
    targetPages = 1;
    const oneRes = await solveOnePage(ladder.length - 1, true);
    finalEntry = oneRes.entry;
    actionsTaken.push(...oneRes.extraNotes);

    // Physical-Limit Safety Guard: NEVER wreck a 1.5–2p CV into an 11px 1.14p (-19pt) disaster!
    if (finalEntry.metrics.pageCount > 1) {
      const pct = Math.round(finalEntry.metrics.fillRatio * 100);
      const estLines = Math.max(1, Math.ceil(finalEntry.metrics.overflowPx / 20));
      recommendedAlternative = 'smart-two-page';

      if (finalEntry.metrics.fillRatio > 1.075 || finalEntry.score.totalScore < beforeScore.totalScore - 6) {
        applied = false;
        warningNote = `当前内容量超单页物理极限（压至 11px 仍占 ${pct}%，约多出 ${estLines} 行）。为防止压坏排版已保留原版式，建议一键改用「黄金双页均衡」或隐藏 1 个次要模块。`;
        finalEntry = evaluateCandidate(beforeTheme, beforeMetrics);
      } else {
        warningNote = `已压缩至单页边缘（仅超出 +${finalEntry.metrics.overflowPx}px，约 ${estLines} 行），删减少量冗余表述即可完美收进单页，或改用「黄金双页均衡」。`;
      }
    }
  } else {
    // mode === 'smart-two-page'
    targetPages = 2;
    const twoRes = await solveTwoPage();
    finalEntry = twoRes.entry;
    actionsTaken.push(...twoRes.extraNotes);

    // Sparse-Content Guard: NEVER bloat a 0.75–1.0p resume into a half-empty 1.05–1.40p stub!
    if (finalEntry.metrics.fillRatio < 1.48) {
      const pct = Math.round(finalEntry.metrics.fillRatio * 100);
      applied = false;
      recommendedAlternative = 'smart-one-page';
      warningNote = `当前内容量精炼（舒适双页参数下仅占 ${pct}%），强行拆成两页会导致第 2 页大片留白。已保留原版式，建议改用「黄金单页满版」。`;
      finalEntry = evaluateCandidate(beforeTheme, beforeMetrics);
    }
  }

  // Ensure live DOM always matches the exact returned theme
  iterations += 1;
  const syncedMetrics = await probeTheme(finalEntry.theme);
  const afterTheme = finalEntry.theme;
  const afterMetrics = syncedMetrics;
  const afterScore = evaluateLayoutScore({ ...version, themeConfig: afterTheme }, afterMetrics);

  if (!applied) {
    return {
      mode,
      targetPages: afterMetrics.pageCount > 1 ? 2 : 1,
      applied: false,
      warningNote,
      recommendedAlternative,
      beforeTheme,
      afterTheme,
      beforeMetrics,
      afterMetrics,
      beforeScore,
      afterScore,
      iterations,
      summary: warningNote
        ? warningNote
        : `当前排版已处最佳状态（${afterScore.totalScore} 分），无需改动`,
      actionsTaken: warningNote ? [] : ['当前字号、页边距与填充率均已达到最优区间'],
    };
  }

  // Build crisp human-readable change log
  if (afterTheme.fontSize !== beforeTheme.fontSize) {
    actionsTaken.push(`字号 ${beforeTheme.fontSize}px → ${afterTheme.fontSize}px`);
  }
  if (afterTheme.lineHeight !== beforeTheme.lineHeight) {
    actionsTaken.push(`行高 ${beforeTheme.lineHeight} → ${afterTheme.lineHeight}`);
  }
  if (afterTheme.pagePadding !== beforeTheme.pagePadding) {
    actionsTaken.push(`页边距 ${beforeTheme.pagePadding}mm → ${afterTheme.pagePadding}mm`);
  }
  if (
    afterTheme.sectionGap !== beforeTheme.sectionGap ||
    (afterTheme.itemGap ?? 9) !== (beforeTheme.itemGap ?? 9)
  ) {
    actionsTaken.push(
      `模块/条目间距 ${beforeTheme.sectionGap}/${beforeTheme.itemGap ?? 9}px → ${afterTheme.sectionGap}/${afterTheme.itemGap ?? 9}px`
    );
  }

  const beforePct = Math.round(beforeMetrics.fillRatio * 100);
  const afterPct = Math.round(afterMetrics.fillRatio * 100);
  const scoreDelta = afterScore.totalScore - beforeScore.totalScore;
  const deltaText = scoreDelta >= 0 ? `+${scoreDelta}` : `${scoreDelta}`;
  const summary =
    afterMetrics.pageCount === 1
      ? `一键排版完成：单页填充 ${beforePct}% → ${afterPct}% · 评分 ${beforeScore.totalScore} → ${afterScore.totalScore} (${deltaText})`
      : `一键排版完成：${afterMetrics.pageCount} 页均衡 (${beforePct}% → ${afterPct}%) · 评分 ${beforeScore.totalScore} → ${afterScore.totalScore} (${deltaText})`;

  return {
    mode,
    targetPages,
    applied: true,
    warningNote,
    recommendedAlternative,
    beforeTheme,
    afterTheme,
    beforeMetrics,
    afterMetrics,
    beforeScore,
    afterScore,
    iterations,
    summary,
    actionsTaken,
  };
}
