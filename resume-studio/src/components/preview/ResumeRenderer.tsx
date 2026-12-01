'use client';

import React from 'react';
import { AcademicTemplate } from '@/components/templates/AcademicTemplate';
import { BannerSuiteTemplate } from '@/components/templates/BannerSuiteTemplate';
import { ClassicSuiteTemplate } from '@/components/templates/ClassicSuiteTemplate';
import { ExecutiveTemplate } from '@/components/templates/ExecutiveTemplate';
import { FormalSuiteTemplate } from '@/components/templates/FormalSuiteTemplate';
import { MinimalGridTemplate } from '@/components/templates/MinimalGridTemplate';
import { ModernTemplate } from '@/components/templates/ModernTemplate';
import { SidebarSuiteTemplate } from '@/components/templates/SidebarSuiteTemplate';
import { TimelineSuiteTemplate } from '@/components/templates/TimelineSuiteTemplate';
import { TwoColumnTemplate } from '@/components/templates/TwoColumnTemplate';
import type { ResumeVersion } from '@/types/resume';

interface ResumeRendererProps {
  version: ResumeVersion;
  interactive?: boolean;
  activeSectionId?: string | null;
  onBasicsClick?: () => void;
  onSectionClick?: (sectionId: string) => void;
}

export function ResumeRenderer({
  version,
  interactive = false,
  activeSectionId,
  onBasicsClick,
  onSectionClick,
}: ResumeRendererProps): React.ReactElement {
  const commonProps = {
    version,
    interactive,
    activeSectionId,
    onBasicsClick,
    onSectionClick,
  };

  switch (version.themeConfig.templateId) {
    // Existing 5 core templates
    case 'modern':
      return <ModernTemplate {...commonProps} />;
    case 'two-column':
      return <TwoColumnTemplate {...commonProps} />;
    case 'executive':
      return <ExecutiveTemplate {...commonProps} />;
    case 'minimal-grid':
      return <MinimalGridTemplate {...commonProps} />;

    // Classic Single-Column Suite (6 new)
    case 'formal-badge':
      return <ClassicSuiteTemplate {...commonProps} variant="formal-badge" />;
    case 'capsule-banner':
      return <ClassicSuiteTemplate {...commonProps} variant="capsule-banner" />;
    case 'dual-header':
      return <ClassicSuiteTemplate {...commonProps} variant="dual-header" />;
    case 'slashed-flag':
      return <ClassicSuiteTemplate {...commonProps} variant="slashed-flag" />;
    case 'wall-street':
      return <ClassicSuiteTemplate {...commonProps} variant="wall-street" />;
    case 'top-accent-clean':
      return <ClassicSuiteTemplate {...commonProps} variant="top-accent-clean" />;

    // Banner Suite (2 new)
    case 'diagonal-banner':
      return <BannerSuiteTemplate {...commonProps} variant="diagonal-banner" />;
    case 'banner-split':
      return <BannerSuiteTemplate {...commonProps} variant="banner-split" />;

    // Sidebar Suite (6 new)
    case 'clash-executive':
      return <SidebarSuiteTemplate {...commonProps} variant="clash-executive" />;
    case 'deep-icon-sidebar':
      return <SidebarSuiteTemplate {...commonProps} variant="deep-icon-sidebar" />;
    case 'right-sidebar':
      return <SidebarSuiteTemplate {...commonProps} variant="right-sidebar" />;
    case 'folded-ribbon':
      return <SidebarSuiteTemplate {...commonProps} variant="folded-ribbon" />;
    case 'chevron-sidebar':
      return <SidebarSuiteTemplate {...commonProps} variant="chevron-sidebar" />;
    case 'notched-sidebar':
      return <SidebarSuiteTemplate {...commonProps} variant="notched-sidebar" />;

    // Timeline Suite (3 new)
    case 'diamond-timeline':
      return <TimelineSuiteTemplate {...commonProps} variant="diamond-timeline" />;
    case 'boxed-timeline':
      return <TimelineSuiteTemplate {...commonProps} variant="boxed-timeline" />;
    case 'icon-spine':
      return <TimelineSuiteTemplate {...commonProps} variant="icon-spine" />;

    // Formal Table & Artistic Frame Suite (2 new)
    case 'table-grid':
      return <FormalSuiteTemplate {...commonProps} variant="table-grid" />;
    case 'framed-artistic':
      return <FormalSuiteTemplate {...commonProps} variant="framed-artistic" />;

    case 'academic':
    default:
      return <AcademicTemplate {...commonProps} />;
  }
}
