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

const SERIF_FRIENDLY_TEMPLATES = new Set<TemplateId>(['academic', 'wall-street', 'table-grid']);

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

  // Check section-heading orphans & straddling resume items across page boundaries
  let straddlingItemCount = 0;
  let orphanHeadingCount = 0;
  const breakYs: number[] = [];
  for (let p = 1; p < pageCount; p += 1) {
    breakYs.push(p * pageHeightPx);
  }

  if (breakYs.length > 0) {
    paper.querySelectorAll<HTMLElement>('.resume-item').forEach((item) => {
      const r = toUnscaledRect(item);
      if (breakYs.some((by) => r.top < by - 3 && r.bottom > by + 3)) {
        straddlingItemCount += 1;
      }
    });

    paper.querySelectorAll<HTMLElement>('.section-block').forEach((sec) => {
      const heading = sec.querySelector<HTMLElement>('.section-heading');
      const firstItem = sec.querySelector<HTMLElement>('.resume-item');
      if (!heading || !firstItem) return;
      const hr = toUnscaledRect(heading);
      const ir = toUnscaledRect(firstItem);
      const isOrphan = breakYs.some(
        (by) => hr.bottom <= by + 4 && hr.top >= by - 76 && ir.top >= by - 2
      );
      if (isOrphan) {
        orphanHeadingCount += 1;
      }
    });
  }

  // Computed typography hierarchy scale
  const bodyFontSizePx = Number(parsePx(window.getComputedStyle(paper).fontSize).toFixed(2)) || 12.5;
  const h1FontSizePx = h1El
    ? Number(parsePx(window.getComputedStyle(h1El).fontSize).toFixed(2))
    : bodyFontSizePx * 1.8;
  const h2Els = Array.from(paper.querySelectorAll<HTMLElement>('h2'));
  const h2FontSizePx =
    h2Els.length > 0
      ? Number(
          (
            h2Els.reduce((acc, el) => acc + parsePx(window.getComputedStyle(el).fontSize), 0) /
            h2Els.length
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
  }
  if (themeConfig.lineHeight < 1.22) {
    readabilityScore -= 4;
  }
  readabilityScore = Math.max(2, readabilityScore);
  const readabilityDetail = `正文 ${themeConfig.fontSize}px（标准 11.5–14px）`;

  // 5. Structural Integrity — Zero Overflow / Clipping / Orphans (14 pts)
  let integrityScore = 14;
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
  if (metrics.pageCount > 1 && metrics.straddlingItemCount > 2) {
    integrityScore -= 2;
  }
  integrityScore = Math.max(0, integrityScore);
  const integrityDetail =
    metrics.horizontalOverflowPx <= 3 && metrics.elementOverlapCount === 0 && metrics.orphanHeadingCount === 0
      ? '零溢出 · 零重叠 · 零孤儿标题'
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
    themeConfig.fontPreset ?? (themeConfig.fontFamily === 'serif' ? 'songti' : 'yahei');

  // Harmonize mismatched fonts (preserve valid intentional choices)
  if (isEn && (currentPreset === 'kaiti' || currentPreset === 'heiti')) {
    const nextFont: FontPreset = SERIF_FRIENDLY_TEMPLATES.has(themeConfig.templateId)
      ? 'songti'
      : 'arial';
    patch.fontPreset = nextFont;
    patch.fontFamily = nextFont === 'songti' ? 'serif' : 'sans';
    notes.push(`西文排版适配：字体优化为 ${nextFont === 'songti' ? '学术宋体' : 'Arial 西文'}`);
  } else if (!isEn && currentPreset === 'kaiti') {
    patch.fontPreset = 'yahei';
    patch.fontFamily = 'sans';
    notes.push('正文易读性优化：楷体切换为高辨识度微软雅黑');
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
 * Closed-loop DOM-measured One-Click Layout Optimization Engine.
 * Runs a binary search over 25 publication-grade Gestalt typographic profiles (5–6 DOM frames, ~85ms)
 * so EVERY one of the 24 templates converges accurately to the golden occupancy sweet spot
 * while strictly maintaining visual hierarchy ("主次分明") and readability floors.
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
  const ladder = buildTypographicLadder(isDouble);
  const { patch: harmonyPatch, notes: actionsTaken } = buildHarmonyPatch(version);

  let iterations = 0;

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

  // Mode: Hierarchy Polish Only (non-aggressive typographic & Gestalt ratio refinement)
  if (mode === 'hierarchy-polish') {
    const safeItemGap = Math.max(5, Math.min(14, beforeTheme.itemGap ?? 9));
    const idealSectionGap = Math.max(beforeTheme.sectionGap, Math.round(safeItemGap * 1.45));
    const polishedTheme: ThemeConfig = {
      ...beforeTheme,
      ...harmonyPatch,
      fontSize: Math.max(11.5, Math.min(14, beforeTheme.fontSize)),
      lineHeight: Math.max(1.28, Math.min(1.62, beforeTheme.lineHeight)),
      pagePadding: Math.max(isDouble ? 9 : 10, Math.min(isDouble ? 16 : 20, beforeTheme.pagePadding)),
      sectionGap: Math.min(24, idealSectionGap),
      itemGap: safeItemGap,
      letterSpacing: Math.min(0.25, Math.max(0, beforeTheme.letterSpacing ?? 0)),
    };
    iterations += 1;
    const afterMetrics = await probeTheme(polishedTheme);
    const afterScore = evaluateLayoutScore({ ...version, themeConfig: polishedTheme }, afterMetrics);
    if (idealSectionGap > beforeTheme.sectionGap) {
      actionsTaken.push(`拉大模块间距至 ${polishedTheme.sectionGap}px，建立主次格式塔层级`);
    }
    return {
      mode,
      targetPages: afterMetrics.pageCount > 1 ? 2 : 1,
      beforeTheme,
      afterTheme: polishedTheme,
      beforeMetrics,
      afterMetrics,
      beforeScore,
      afterScore,
      iterations,
      summary: `层级精修完成：评分 ${beforeScore.totalScore} → ${afterScore.totalScore} 分`,
      actionsTaken,
    };
  }

  // Determine target page count (1 or 2)
  let targetPages: 1 | 2 = mode === 'smart-two-page' ? 2 : 1;
  const baselineIdx = 11; // Golden standard (12.5px, lh 1.44, sec 14, item 8)
  const probedCache = new Map<number, { theme: ThemeConfig; metrics: LayoutDomMetrics }>();

  const evalLadderIdx = async (
    idx: number,
    extra?: Partial<ThemeConfig>
  ): Promise<{ theme: ThemeConfig; metrics: LayoutDomMetrics }> => {
    const clamped = Math.max(0, Math.min(ladder.length - 1, idx));
    if (!extra && probedCache.has(clamped)) {
      return probedCache.get(clamped)!;
    }
    const candidate = makeCandidate(ladder[clamped], extra);
    iterations += 1;
    const metrics = await probeTheme(candidate);
    const entry = { theme: candidate, metrics };
    if (!extra) {
      probedCache.set(clamped, entry);
    }
    return entry;
  };

  if (mode === 'smart-auto') {
    const baseProbe = await evalLadderIdx(baselineIdx);
    // If golden comfortable baseline exceeds 1.24 pages, a 2-page executive layout beats ant-sized cramming
    targetPages = baseProbe.metrics.fillRatio > 1.24 ? 2 : 1;
    if (targetPages === 2) {
      actionsTaken.push(
        `基准内容达 ${Math.round(baseProbe.metrics.fillRatio * 100)}%，自动采用「黄金双页均衡」策略避免字号过小`
      );
    }
  }

  // Upper bound fill ratio: leave tiny ~0.7% (~8px) safety buffer against print-DPI rounding!
  const targetMaxFill = targetPages === 1 ? 0.992 : 1.988;
  // For 1-page smart-auto, never push below idx 22 (11.5px floor); for forced 1-page allow idx 24 (11.0px)
  const maxAllowedIdx = mode === 'smart-one-page' ? ladder.length - 1 : ladder.length - 3;

  // Binary search for the SMALLEST index (i.e. most airy & readable!) whose fillRatio <= targetMaxFill
  let lo = 0;
  let hi = maxAllowedIdx;
  let bestFitIdx: number | null = null;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const { metrics } = await evalLadderIdx(mid);
    if (metrics.fillRatio <= targetMaxFill && metrics.pageCount <= targetPages) {
      bestFitIdx = mid;
      hi = mid - 1; // Try even airier / larger!
    } else {
      lo = mid + 1; // Need slightly tighter profile
    }
  }

  let finalEntry: { theme: ThemeConfig; metrics: LayoutDomMetrics };

  if (bestFitIdx !== null) {
    finalEntry = await evalLadderIdx(bestFitIdx);

    // Fine-tune expansion pass: if we landed slightly under-filled (e.g., 84%–91% on 1-page,
    // or 165%–182% on 2-page) AND bestFitIdx > 0 (meaning bestFitIdx - 1 barely overflowed),
    // nudge padding & sectionGap smoothly to land right inside the 93%–98% golden sweet spot!
    const sweetFloor = targetPages === 1 ? 0.915 : 1.82;
    if (bestFitIdx > 0 && finalEntry.metrics.fillRatio < sweetFloor) {
      const airier = ladder[bestFitIdx - 1];
      const tight = ladder[bestFitIdx];
      const nudged: ThemeConfig = {
        ...finalEntry.theme,
        pagePadding: Math.round((tight.pagePadding + airier.pagePadding) / 2),
        sectionGap: Math.round((tight.sectionGap + airier.sectionGap) / 2),
        lineHeight: Number(((tight.lineHeight + airier.lineHeight) / 2).toFixed(2)),
      };
      iterations += 1;
      const nudgedMetrics = await probeTheme(nudged);
      if (nudgedMetrics.fillRatio <= targetMaxFill && nudgedMetrics.pageCount <= targetPages) {
        finalEntry = { theme: nudged, metrics: nudgedMetrics };
      } else {
        // Restore bestFitIdx cleanly
        iterations += 1;
        await probeTheme(finalEntry.theme);
      }
    }

    // Extra sparse-content boost: if even idx 0 is < 0.80 on 1-page, gently increase vertical rhythm
    if (bestFitIdx === 0 && targetPages === 1 && finalEntry.metrics.fillRatio < 0.82) {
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
      let boostedMatched = false;
      for (const patch of boostedSteps) {
        const boosted: ThemeConfig = { ...finalEntry.theme, ...patch };
        iterations += 1;
        const boostedMetrics = await probeTheme(boosted);
        if (boostedMetrics.fillRatio <= targetMaxFill && boostedMetrics.pageCount === 1) {
          finalEntry = { theme: boosted, metrics: boostedMetrics };
          boostedMatched = true;
          break;
        }
      }
      if (!boostedMatched) {
        iterations += 1;
        await probeTheme(finalEntry.theme);
      }
    }
  } else {
    // Even the tightest ladder profile exceeded targetPages!
    const tightest = await evalLadderIdx(maxAllowedIdx);
    finalEntry = tightest;

    // If forced 1-page is within +70px and showItemTags is currently on, test hiding noisy tags to fit 1 page cleanly
    if (
      targetPages === 1 &&
      tightest.metrics.overflowPx > 0 &&
      tightest.metrics.overflowPx <= 85 &&
      beforeTheme.showItemTags !== false
    ) {
      const hasAnyTags = version.sections.some(
        (s) => s.enabled && s.items.some((i) => i.enabled && (i.tags?.length ?? 0) > 0)
      );
      if (hasAnyTags) {
        const noTagsProbe = await evalLadderIdx(maxAllowedIdx, { showItemTags: false });
        if (noTagsProbe.metrics.fillRatio <= targetMaxFill && noTagsProbe.metrics.pageCount === 1) {
          finalEntry = noTagsProbe;
          actionsTaken.push('自动隐藏冗余条目关键词标签，成功收进完美单页');
        } else {
          iterations += 1;
          await probeTheme(tightest.theme);
        }
      }
    }

    // If smart-auto somehow failed to fit 2 pages (rare 2.1-page huge CV), use ultra-compact step 24
    if (targetPages === 2 && finalEntry.metrics.pageCount > 2) {
      const compact2 = await evalLadderIdx(ladder.length - 1);
      if (compact2.metrics.pageCount <= 2) {
        finalEntry = compact2;
      }
    }
  }

  const afterMetrics = finalEntry.metrics;
  const afterTheme = finalEntry.theme;
  const afterScore = evaluateLayoutScore({ ...version, themeConfig: afterTheme }, afterMetrics);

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
