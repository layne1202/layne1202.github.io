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
