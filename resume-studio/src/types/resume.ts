export type ResumeSectionType = 'education' | 'experience' | 'project' | 'skills' | 'custom';

export const ALL_TEMPLATE_IDS = [
  // 经典通用 & 学术科研 (7)
  'academic',
  'minimal-grid',
  'formal-badge',
  'capsule-banner',
  'dual-header',
  'slashed-flag',
  'wall-street',
  // 顶部色块 & 横幅商务 (4)
  'modern',
  'diagonal-banner',
  'banner-split',
  'top-accent-clean',
  // 深色 / 撞色侧栏 (4)
  'executive',
  'clash-executive',
  'deep-icon-sidebar',
  'right-sidebar',
  // 浅灰 / 飘带侧栏 (4)
  'two-column',
  'folded-ribbon',
  'chevron-sidebar',
  'notched-sidebar',
  // 纵轴时间线 (3)
  'diamond-timeline',
  'boxed-timeline',
  'icon-spine',
  // 国企表格 & 典雅创意 (2)
  'table-grid',
  'framed-artistic',
] as const;

export type TemplateId = (typeof ALL_TEMPLATE_IDS)[number];

export type FontFamily = 'serif' | 'sans';

export type FontPreset = 'yahei' | 'songti' | 'heiti' | 'kaiti' | 'pingfang' | 'arial';

export type ResumeLocale = 'zh' | 'en';

export type PaperSize = 'a4' | 'letter';

export type ExportFilenamePattern = 'name-role' | 'name-title-date' | 'title-only';

export interface RedactOptions {
  maskName: boolean;
  maskContact: boolean;
  blurMedia: boolean;
}

export type EntryHeaderLayout = 'two-col' | 'three-col';

export type AvatarShape = 'rect' | 'rounded' | 'circle';

export type QrPositionPreset =
  | 'top-right'
  | 'top-left'
  | 'bottom-right'
  | 'bottom-left'
  | 'custom';

export interface QrCodePosition {
  preset: QrPositionPreset;
  /** X coordinate in mm from A4 paper left edge (used when preset === 'custom') */
  xMm?: number;
  /** Y coordinate in mm from A4 paper top edge (used when preset === 'custom') */
  yMm?: number;
  /** Compact vertical micro-badge (ideal for tight header corners) vs horizontal card */
  compact?: boolean;
  /** Whether to show caption text alongside/underneath the QR code (defaults to false: QR only) */
  showLabel?: boolean;
  /** Whether to show card border & subtle frame around the QR code (defaults to false: borderless) */
  showBorder?: boolean;
}

export interface CustomBasicField {
  id: string;
  label: string;
  value: string;
}

export interface SkillBarItem {
  id: string;
  name: string;
  level: number; // 20 - 100
  showPercent?: boolean;
}

export interface CoverLetterConfig {
  enabled: boolean;
  title: string;
  salutation: string;
  content: string;
  signOff: string;
}

export interface ResumeTitleBarConfig {
  enabled: boolean;
  title: string;
  slogan?: string;
}

export interface ResumeItem {
  id: string;
  title: string; // 职位 / 学位 / 项目名
  subtitle?: string; // 公司 / 院校 / 课题组
  dateRange: string; // 如 "2024.09 - 至今"
  location?: string;
  description: string[]; // STAR 法则分点描述，支持 **加粗** / *斜体* / __下划线__ / 链接
  tags?: string[]; // 核心技术栈 / 关键词
  skillBars?: SkillBarItem[]; // 可选：技能熟练度可视化进度条（技能模块专用）
  enabled: boolean; // 当前版本是否展示
  masterItemId?: string; // 可选：来源全局履历库条目 ID（内容完全解耦）
}

export interface ResumeSection {
  id: string;
  type: ResumeSectionType;
  title: string;
  enabled: boolean;
  items: ResumeItem[];
}

export interface ThemeConfig {
  templateId: TemplateId;
  primaryColor: string;
  fontFamily: FontFamily;
  fontPreset?: FontPreset; // 6 套精细中英字体预设（仿英才）
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number; // 字间距 px（0 - 1.5）
  itemGap?: number; // 条目间距 px（6 - 20）
  pagePadding: number; // 单位 mm
  sectionGap: number; // 单位 px
  locale?: ResumeLocale; // 'zh' | 'en' 双语排版语言
  paperSize?: PaperSize; // 'a4' (210×297mm) | 'letter' (215.9×279.4mm)
  showPageNumbers?: boolean; // 多页简历（≥2 页）自动显示页码 1 / 2
  showContactIcons?: boolean; // 是否显示联系方式小图标（学术纯文本风可关闭）
  entryLayout?: EntryHeaderLayout; // 'two-col' | 'three-col'
  showItemTags?: boolean; // 全局开关：是否渲染条目底部的关键词/技术栈标签
}

export interface ResumeBasics {
  name: string;
  label: string;
  email: string;
  phone: string;
  location: string;
  website?: string;
  github?: string;
  summary?: string;
  avatar?: string; // Base64 Data URL（自动压缩至 ~20KB）
  showAvatar?: boolean; // 是否展示个人照片（关闭或无图时自动重排居中/铺满）
  avatarShape?: AvatarShape; // 'rect' 标准一寸 | 'rounded' 微圆角 | 'circle' 圆形
  // 国内求职高频基础信息（全部选填，留空自动隐藏不占位）
  birthMonth?: string; // 如 "2001-08"
  birthAsAge?: boolean; // 勾选后自动换算为 "25岁"
  gender?: string; // "男" | "女" | ""
  workYears?: string; // 如 "应届生" / "2年经验"
  politicalStatus?: string; // 如 "中共党员" / "共青团员"
  expectedSalary?: string; // 如 "面议" / "25k-35k"
  availability?: string; // 如 "随时到岗" / "一个月内到岗"
  customFields?: CustomBasicField[]; // 自定义附加信息
  // 可选：纸质简历个人主页 / ORCID 矢量二维码微件
  showQrCode?: boolean;
  qrCodeUrl?: string;
  qrCodeLabel?: string;
  qrCodePosition?: QrCodePosition;
  // 可选：微信联系二维码（支持自动解码重建矢量码或高清裁剪原图，一次上传全版本通用同步）
  showWechatQr?: boolean;
  wechatQrPayload?: string;
  wechatQrImage?: string;
  wechatQrRenderMode?: 'vector' | 'image';
  wechatQrLabel?: string;
  wechatQrSubLabel?: string;
  wechatQrPosition?: QrCodePosition;
}

export interface ResumeVersion {
  id: string;
  title: string;
  targetCompany?: string;
  targetRole?: string;
  updatedAt: string;
  themeConfig: ThemeConfig;
  basics: ResumeBasics;
  sections: ResumeSection[];
  titleBar?: ResumeTitleBarConfig; // 可选顶部装饰标题条（仿英才「标题/封面」）
  coverLetter?: CoverLetterConfig; // 可选独立 A4 自荐信（每个投递版本独立维护）
}

export interface ResumeSnapshot {
  id: string;
  versionId: string;
  versionTitle: string;
  label: string;
  createdAt: string;
  version: ResumeVersion;
}

export type ApplicationStatus =
  | 'wishlist'
  | 'applied'
  | 'screening'
  | 'interview'
  | 'offer'
  | 'archived';

export interface JobApplicationRecord {
  id: string;
  company: string;
  role: string;
  status: ApplicationStatus;
  versionId?: string;
  versionTitle?: string;
  appliedAt?: string;
  deadline?: string;
  location?: string;
  compensation?: string;
  jdText?: string;
  matchScore?: number;
  notes?: string;
  updatedAt: string;
}

export const APPLICATION_STATUS_META: Record<
  ApplicationStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  wishlist: {
    label: '待投递',
    badgeClass: 'bg-black/[0.06] text-[#515154]',
    dotClass: 'bg-[#86868B]',
  },
  applied: {
    label: '已投递',
    badgeClass: 'bg-[#0071E3]/12 text-[#0071E3]',
    dotClass: 'bg-[#0071E3]',
  },
  screening: {
    label: '笔试 / 初审',
    badgeClass: 'bg-[#5E5CE6]/12 text-[#4338CA]',
    dotClass: 'bg-[#5E5CE6]',
  },
  interview: {
    label: '面试中',
    badgeClass: 'bg-[#FF9F0A]/15 text-[#9A4200]',
    dotClass: 'bg-[#FF9F0A]',
  },
  offer: {
    label: '已获 Offer',
    badgeClass: 'bg-[#34C759]/15 text-[#1D7A36]',
    dotClass: 'bg-[#34C759]',
  },
  archived: {
    label: '已归档',
    badgeClass: 'bg-black/[0.04] text-[#86868B]',
    dotClass: 'bg-[#AEAEB2]',
  },
};

export interface MasterLibraryItem extends ResumeItem {
  category: ResumeSectionType;
  updatedAt: string;
  note?: string;
}

export interface MasterLibrary {
  basics: ResumeBasics;
  items: MasterLibraryItem[];
  updatedAt: string;
}

export interface SingleVersionExportPayload {
  schemaVersion: 1;
  kind: 'single-version';
  exportedAt: string;
  version: ResumeVersion;
}

export interface FullWorkspaceExportPayload {
  schemaVersion: 1;
  kind: 'full-workspace';
  exportedAt: string;
  masterLibrary: MasterLibrary;
  versions: ResumeVersion[];
  activeVersionId: string;
  snapshots?: ResumeSnapshot[];
  applications?: JobApplicationRecord[];
}

export type ResumeExportPayload = SingleVersionExportPayload | FullWorkspaceExportPayload;

export const FONT_PRESET_OPTIONS: ReadonlyArray<{
  value: FontPreset;
  label: string;
  familyFallback: FontFamily;
  className: string;
}> = [
  { value: 'pingfang', label: '苹方 · 思源黑', familyFallback: 'sans', className: 'resume-font-pingfang' },
  { value: 'yahei', label: '现代黑 · Inter', familyFallback: 'sans', className: 'resume-font-yahei' },
  { value: 'songti', label: '学术衬线 · 宋体', familyFallback: 'serif', className: 'resume-font-songti' },
  { value: 'heiti', label: '锐利无衬线', familyFallback: 'sans', className: 'resume-font-heiti' },
  { value: 'kaiti', label: '人文楷体', familyFallback: 'serif', className: 'resume-font-kaiti' },
  { value: 'arial', label: '国际西文 · Sans', familyFallback: 'sans', className: 'resume-font-arial' },
];

export const SECTION_TYPE_META: Record<
  ResumeSectionType,
  {
    label: string;
    defaultTitle: string;
    englishTitle: string;
    itemTitlePlaceholder: string;
    subtitlePlaceholder: string;
  }
> = {
  education: {
    label: '教育背景',
    defaultTitle: '教育背景',
    englishTitle: 'Education',
    itemTitlePlaceholder: '如：数据科学 · 理学硕士',
    subtitlePlaceholder: '如：复旦大学 · 大数据学院',
  },
  experience: {
    label: '实习 / 工作经历',
    defaultTitle: '实习与工作经历',
    englishTitle: 'Experience',
    itemTitlePlaceholder: '如：量化研究实习生 / 算法工程师',
    subtitlePlaceholder: '如：招商期货 · 量化研究院',
  },
  project: {
    label: '科研 / 项目经历',
    defaultTitle: '科研与项目经历',
    englishTitle: 'Projects',
    itemTitlePlaceholder: '如：高频订单簿特征提取与回测引擎',
    subtitlePlaceholder: '如：核心负责人 / 实验室重点课题',
  },
  skills: {
    label: '专业技能',
    defaultTitle: '专业技能与资质',
    englishTitle: 'Skills & Certifications',
    itemTitlePlaceholder: '如：量化建模与编程栈',
    subtitlePlaceholder: '如：核心专长 / 生产实践',
  },
  custom: {
    label: '自定义模块',
    defaultTitle: '学术成果与荣誉奖项',
    englishTitle: 'Publications & Honors',
    itemTitlePlaceholder: '如：一作论文 / 国家奖学金',
    subtitlePlaceholder: '如：期刊名称 / 颁奖机构',
  },
};

export const DEFAULT_THEME_CONFIG: ThemeConfig = {
  templateId: 'academic',
  primaryColor: '#284967',
  fontFamily: 'sans',
  fontPreset: 'yahei',
  fontSize: 12.5,
  lineHeight: 1.46,
  letterSpacing: 0,
  itemGap: 9,
  pagePadding: 13,
  sectionGap: 12,
  locale: 'zh',
  paperSize: 'a4',
  showPageNumbers: false,
  showContactIcons: true,
  entryLayout: 'two-col',
  showItemTags: true,
};

// Complete 16 curated YCResume skin presets + 2 signature academic accents (18 swatches = 6x3 grid)
export const COLOR_PRESETS: ReadonlyArray<{ name: string; hex: string }> = [
  { name: '极简炭黑', hex: '#333333' },
  { name: '商务石板', hex: '#545969' },
  { name: '英才藏青', hex: '#284967' },
  { name: '复旦蓝', hex: '#0F3D73' },
  { name: '灰蓝沉稳', hex: '#4E7282' },
  { name: '深邃海蓝', hex: '#3978A3' },
  { name: '职场正蓝', hex: '#1575BF' },
  { name: '湖水青蓝', hex: '#0E88AD' },
  { name: '清新天蓝', hex: '#5695C3' },
  { name: '科技亮蓝', hex: '#609EF3' },
  { name: '暖棕复古', hex: '#A08F75' },
  { name: '香槟金棕', hex: '#C19F67' },
  { name: '活力暖橙', hex: '#ED7D31' },
  { name: '金融墨绿', hex: '#0F766E' },
  { name: '自然森绿', hex: '#67A886' },
  { name: '生机草绿', hex: '#76BA31' },
  { name: '学术酒红', hex: '#881337' },
  { name: '典雅紫罗兰', hex: '#A05FCA' },
];

export { INITIAL_MASTER_LIBRARY, INITIAL_RESUME_VERSIONS } from '@/data/mockData';
