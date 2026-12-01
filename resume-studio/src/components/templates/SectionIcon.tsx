'use client';

import React from 'react';
import {
  Award,
  BookOpen,
  Briefcase,
  FolderKanban,
  GraduationCap,
  Layers,
  Sparkles,
  UserCheck,
  Users,
  Wrench,
} from 'lucide-react';
import type { ResumeSectionType } from '@/types/resume';

interface SectionIconProps {
  type: ResumeSectionType;
  title?: string;
  className?: string;
}

export function SectionIcon({
  type,
  title = '',
  className = 'h-[0.95em] w-[0.95em]',
}: SectionIconProps): React.ReactElement {
  const lower = title.toLowerCase();

  if (
    /荣誉|奖项|竞赛|证书|获奖|award|honor|certif/.test(lower)
  ) {
    return <Award className={className} />;
  }
  if (/论文|发表|科研|学术|著作|publication|paper|research/.test(lower)) {
    return <BookOpen className={className} />;
  }
  if (/校园|社团|活动|志愿|组织|campus|activity|leader/.test(lower)) {
    return <Users className={className} />;
  }
  if (/自我评价|个人总结|简介|summary|profile|about/.test(lower)) {
    return <UserCheck className={className} />;
  }
  if (/兴趣|爱好|特长|hobby|interest/.test(lower)) {
    return <Sparkles className={className} />;
  }

  switch (type) {
    case 'education':
      return <GraduationCap className={className} />;
    case 'experience':
      return <Briefcase className={className} />;
    case 'project':
      return <FolderKanban className={className} />;
    case 'skills':
      return <Wrench className={className} />;
    case 'custom':
    default:
      return <Layers className={className} />;
  }
}
