'use client';

import React from 'react';
import { AcademicTemplate } from '@/components/templates/AcademicTemplate';
import { BannerSuiteTemplate } from '@/components/templates/BannerSuiteTemplate';
import { ClassicSuiteTemplate } from '@/components/templates/ClassicSuiteTemplate';
import { ExecutiveTemplate } from '@/components/templates/ExecutiveTemplate';
import { FormalSuiteTemplate } from '@/components/templates/FormalSuiteTemplate';
import { MinimalGridTemplate } from '@/components/templates/MinimalGridTemplate';
import { ModernTemplate } from '@/components/templates/ModernTemplate';
import { ResumeQrBadge } from '@/components/templates/QrBadge';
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

  let templateNode: React.ReactElement;

  switch (version.themeConfig.templateId) {
    // Existing 5 core templates
    case 'modern':
      templateNode = <ModernTemplate {...commonProps} />;
      break;
    case 'two-column':
      templateNode = <TwoColumnTemplate {...commonProps} />;
      break;
    case 'executive':
      templateNode = <ExecutiveTemplate {...commonProps} />;
      break;
    case 'minimal-grid':
      templateNode = <MinimalGridTemplate {...commonProps} />;
      break;

    // Classic Single-Column Suite (6 new)
    case 'formal-badge':
      templateNode = <ClassicSuiteTemplate {...commonProps} variant="formal-badge" />;
      break;
    case 'capsule-banner':
      templateNode = <ClassicSuiteTemplate {...commonProps} variant="capsule-banner" />;
      break;
    case 'dual-header':
      templateNode = <ClassicSuiteTemplate {...commonProps} variant="dual-header" />;
      break;
    case 'slashed-flag':
      templateNode = <ClassicSuiteTemplate {...commonProps} variant="slashed-flag" />;
      break;
    case 'wall-street':
      templateNode = <ClassicSuiteTemplate {...commonProps} variant="wall-street" />;
      break;
    case 'top-accent-clean':
      templateNode = <ClassicSuiteTemplate {...commonProps} variant="top-accent-clean" />;
      break;

    // Banner Suite (2 new)
    case 'diagonal-banner':
      templateNode = <BannerSuiteTemplate {...commonProps} variant="diagonal-banner" />;
      break;
    case 'banner-split':
      templateNode = <BannerSuiteTemplate {...commonProps} variant="banner-split" />;
      break;

    // Sidebar Suite (6 new)
    case 'clash-executive':
      templateNode = <SidebarSuiteTemplate {...commonProps} variant="clash-executive" />;
      break;
    case 'deep-icon-sidebar':
      templateNode = <SidebarSuiteTemplate {...commonProps} variant="deep-icon-sidebar" />;
      break;
    case 'right-sidebar':
      templateNode = <SidebarSuiteTemplate {...commonProps} variant="right-sidebar" />;
      break;
    case 'folded-ribbon':
      templateNode = <SidebarSuiteTemplate {...commonProps} variant="folded-ribbon" />;
      break;
    case 'chevron-sidebar':
      templateNode = <SidebarSuiteTemplate {...commonProps} variant="chevron-sidebar" />;
      break;
    case 'notched-sidebar':
      templateNode = <SidebarSuiteTemplate {...commonProps} variant="notched-sidebar" />;
      break;

    // Timeline Suite (3 new)
    case 'diamond-timeline':
      templateNode = <TimelineSuiteTemplate {...commonProps} variant="diamond-timeline" />;
      break;
    case 'boxed-timeline':
      templateNode = <TimelineSuiteTemplate {...commonProps} variant="boxed-timeline" />;
      break;
    case 'icon-spine':
      templateNode = <TimelineSuiteTemplate {...commonProps} variant="icon-spine" />;
      break;

    // Formal Table & Artistic Frame Suite (2 new)
    case 'table-grid':
      templateNode = <FormalSuiteTemplate {...commonProps} variant="table-grid" />;
      break;
    case 'framed-artistic':
      templateNode = <FormalSuiteTemplate {...commonProps} variant="framed-artistic" />;
      break;

    case 'academic':
    default:
      templateNode = <AcademicTemplate {...commonProps} />;
      break;
  }

  const paperSize = version.themeConfig.paperSize ?? 'a4';
  const hideContactIcons = version.themeConfig.showContactIcons === false;

  return (
    <div
      data-paper-size={paperSize}
      className={`relative${hideContactIcons ? ' hide-contact-icons' : ''}`}
    >
      {templateNode}
      <ResumeQrBadge
        version={version}
        interactive={interactive}
        onClick={onBasicsClick}
      />
    </div>
  );
}
