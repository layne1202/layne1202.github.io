import type { CSSProperties } from 'react';
import { formatBirthDisplay } from '@/lib/exportUtils';
import { normalizeHex } from '@/lib/utils';
import type {
  AvatarShape,
  ResumeBasics,
  ResumeSection,
  ResumeVersion,
  ThemeConfig,
} from '@/types/resume';

export interface ResumeTemplateProps {
  version: ResumeVersion;
  interactive?: boolean;
  activeSectionId?: string | null;
  onBasicsClick?: () => void;
  onSectionClick?: (sectionId: string) => void;
}

export interface VisibleSection extends ResumeSection {
  items: ResumeSection['items'];
}

function hasRenderableItemContent(item: ResumeSection['items'][number]): boolean {
  return Boolean(
    item.title.trim() ||
      item.subtitle?.trim() ||
      item.dateRange.trim() ||
      item.location?.trim() ||
      item.description.some((line) => line.trim().length > 0) ||
      (item.tags ?? []).some((tag) => tag.trim().length > 0) ||
      (item.skillBars ?? []).some((bar) => bar.name.trim().length > 0)
  );
}

export function getVisibleSections(version: ResumeVersion): VisibleSection[] {
  return version.sections
    .filter((section) => section.enabled)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => item.enabled && hasRenderableItemContent(item)),
    }))
    .filter((section) => section.items.length > 0);
}

export function shouldRenderAvatar(basics: ResumeBasics): boolean {
  return Boolean(basics.showAvatar && basics.avatar && basics.avatar.trim().length > 0);
}

export function getAvatarRadiusClass(shape?: AvatarShape): string {
  switch (shape) {
    case 'circle':
      return 'rounded-full';
    case 'rounded':
      return 'rounded-lg';
    case 'rect':
    default:
      return 'rounded-[2px]';
  }
}

export function getPaperStyle(version: ResumeVersion, includePadding = true): CSSProperties {
  const { fontSize, lineHeight, letterSpacing, pagePadding, primaryColor } = version.themeConfig;
  const safeColor = normalizeHex(primaryColor);
  return {
    fontSize: `${fontSize}px`,
    lineHeight,
    letterSpacing: letterSpacing && letterSpacing > 0 ? `${letterSpacing}px` : undefined,
    padding: includePadding ? `${pagePadding}mm` : undefined,
    ['--resume-primary' as string]: safeColor,
  };
}

export function getFontClassName(themeConfig: ThemeConfig): string {
  if (themeConfig.fontPreset) {
    return `resume-font-${themeConfig.fontPreset}`;
  }
  return themeConfig.fontFamily === 'serif' ? 'resume-font-serif' : 'resume-font-sans';
}

export function cleanDisplayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
}

/**
 * Strips leading "求职意向：" / "Target:" prefix when a template already renders a dedicated label.
 */
export function stripRoleLabelPrefix(label: string): string {
  return label.replace(/^(?:求职意向|应聘岗位|Target Role|Target)\s*[:：]\s*/i, '').trim();
}

export function buildExtendedBasicsMeta(basics: ResumeBasics, isEn: boolean): string[] {
  const colon = isEn ? ': ' : '：';
  const list: string[] = [];

  const birth = formatBirthDisplay(basics, isEn);
  if (birth) list.push(birth);
  if (basics.gender?.trim()) list.push(basics.gender.trim());
  if (basics.workYears?.trim()) list.push(basics.workYears.trim());
  if (basics.politicalStatus?.trim()) list.push(basics.politicalStatus.trim());
  if (basics.expectedSalary?.trim()) {
    list.push(`${isEn ? 'Salary' : '期望薪资'}${colon}${basics.expectedSalary.trim()}`);
  }
  if (basics.availability?.trim()) list.push(basics.availability.trim());

  for (const field of basics.customFields ?? []) {
    if (!field.value.trim()) continue;
    list.push(
      field.label.trim() ? `${field.label.trim()}${colon}${field.value.trim()}` : field.value.trim()
    );
  }

  return list;
}

function estimateSectionWeight(section: VisibleSection): number {
  let weight = 2.4; // section heading + spacing
  for (const item of section.items) {
    weight += 1.8;
    const bullets = item.description.filter((l) => l.trim().length > 0);
    for (const line of bullets) {
      weight += Math.max(1.1, line.length / 46);
    }
    weight += (item.skillBars?.length ?? 0) * 1.35;
    weight += Math.min(2.5, (item.tags?.length ?? 0) * 0.25);
  }
  return weight;
}

/**
 * Dynamically partitions sections across Sidebar (30%) vs Main (70%) in two-column templates.
 * Enforces "主次分明" (Experience & Projects always command the primary 70% spotlight;
 * Skills stay in the sidebar; Education & Custom balance left/right column heights automatically).
 */
export function partitionTwoColumnSections(
  visibleSections: VisibleSection[],
  options?: {
    baseSidebarWeight?: number;
    preferEducationInSidebar?: boolean;
    preferCustomInSidebar?: boolean;
  }
): {
  sidebarSections: VisibleSection[];
  mainSections: VisibleSection[];
} {
  const baseSide = options?.baseSidebarWeight ?? 7.5;
  const sideScale = 2.1; // narrow 30% column wraps ~2.1x taller than 70% main

  const sidebarSections: VisibleSection[] = [];
  const mainSections: VisibleSection[] = [];
  const flexSections: VisibleSection[] = [];

  for (const sec of visibleSections) {
    if (sec.type === 'experience' || sec.type === 'project') {
      mainSections.push(sec);
    } else if (sec.type === 'skills') {
      sidebarSections.push(sec);
    } else {
      flexSections.push(sec);
    }
  }

  // If user has no experience/project sections at all, keep skills in sidebar and promote flex to main first
  if (mainSections.length === 0 && flexSections.length > 0) {
    const firstFlex = flexSections.shift();
    if (firstFlex) mainSections.push(firstFlex);
  }

  let sideLoad = baseSide + sidebarSections.reduce((s, sec) => s + estimateSectionWeight(sec) * sideScale, 0);
  let mainLoad = mainSections.reduce((s, sec) => s + estimateSectionWeight(sec), 0);

  for (const sec of flexSections) {
    const w = estimateSectionWeight(sec);
    const diffIfSide = Math.abs(sideLoad + w * sideScale - mainLoad);
    const diffIfMain = Math.abs(sideLoad - (mainLoad + w));

    // Apply gentle bias toward template's default preference only when difference is close
    const prefersSide =
      (sec.type === 'education' && options?.preferEducationInSidebar) ||
      (sec.type === 'custom' && options?.preferCustomInSidebar);
    const bias = prefersSide ? -1.8 : 1.2;

    if (diffIfSide + bias <= diffIfMain) {
      sidebarSections.push(sec);
      sideLoad += w * sideScale;
    } else {
      mainSections.push(sec);
      mainLoad += w;
    }
  }

  if (mainSections.length === 0 && sidebarSections.length > 1) {
    const moved = sidebarSections.shift();
    if (moved) mainSections.push(moved);
  }

  return { sidebarSections, mainSections };
}
