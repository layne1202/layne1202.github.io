import type { MasterLibrary, ResumeVersion } from '@/types/resume';

const NOW = '2026-12-01T00:00:00.000Z';

/**
 * Clean, PII-free starter workspace used only before cloud hydration or when starting blank.
 * Real personal resume versions & ID portrait are stored privately in authenticated Cloudflare D1.
 */
export const INITIAL_MASTER_LIBRARY: MasterLibrary = {
  updatedAt: NOW,
  basics: {
    name: '',
    label: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    github: '',
    avatar: '',
    showAvatar: false,
    avatarShape: 'rect',
    customFields: [],
    summary: '',
  },
  items: [],
};

export const INITIAL_RESUME_VERSIONS: ResumeVersion[] = [
  {
    id: 'ver-blank-starter',
    title: '新建个人简历',
    targetCompany: '',
    targetRole: '',
    updatedAt: NOW,
    themeConfig: {
      templateId: 'minimal-grid',
      primaryColor: '#0F4C81',
      fontFamily: 'sans',
      fontPreset: 'yahei',
      fontSize: 12.5,
      lineHeight: 1.44,
      letterSpacing: 0,
      itemGap: 6,
      pagePadding: 13,
      sectionGap: 11,
      locale: 'zh',
      entryLayout: 'two-col',
      showItemTags: false,
    },
    basics: {
      name: '',
      label: '',
      email: '',
      phone: '',
      location: '',
      website: '',
      github: '',
      avatar: '',
      showAvatar: false,
      avatarShape: 'rect',
      customFields: [],
      summary: '',
    },
    sections: [
      {
        id: 'sec_starter_edu',
        type: 'education',
        title: '教育背景',
        enabled: true,
        items: [],
      },
      {
        id: 'sec_starter_exp',
        type: 'experience',
        title: '实习与工作经历',
        enabled: true,
        items: [],
      },
      {
        id: 'sec_starter_proj',
        type: 'project',
        title: '科研与项目经历',
        enabled: true,
        items: [],
      },
      {
        id: 'sec_starter_skills',
        type: 'skills',
        title: '专业技能',
        enabled: true,
        items: [],
      },
    ],
  },
];
