import type { TemplateId } from '@/types/resume';

export type TemplateCategory =
  | 'all'
  | 'classic'
  | 'banner'
  | 'sidebar-dark'
  | 'sidebar-light'
  | 'timeline'
  | 'formal';

export interface TemplateMetadata {
  id: TemplateId;
  name: string;
  enName: string;
  category: Exclude<TemplateCategory, 'all'>;
  layout: 'single' | 'double';
  recommendedColor: string;
  badge?: '热门' | '推荐' | '经典' | '国企' | '创意' | '投行';
  tags: string[];
  description: string;
}

export const TEMPLATE_CATEGORIES: ReadonlyArray<{
  id: TemplateCategory;
  label: string;
}> = [
  { id: 'all', label: '全部模板' },
  { id: 'classic', label: '经典单栏' },
  { id: 'banner', label: '横幅商务' },
  { id: 'sidebar-dark', label: '深色侧栏' },
  { id: 'sidebar-light', label: '浅灰双栏' },
  { id: 'timeline', label: '纵轴时间线' },
  { id: 'formal', label: '表格 / 创意' },
];

export const TEMPLATE_CATALOG: ReadonlyArray<TemplateMetadata> = [
  // 1. 经典单栏 (7)
  {
    id: 'academic',
    name: '经典学术风',
    enName: 'Academic',
    category: 'classic',
    layout: 'single',
    recommendedColor: '#0F4C81',
    badge: '经典',
    tags: ['科研/申博', '量化投研', '信息密'],
    description: '居中抬头 + 右侧自适应证件照 + 极简底线，支持两栏/三栏经历行切换。',
  },
  {
    id: 'formal-badge',
    name: '尊享名片风',
    enName: 'Formal Badge',
    category: 'classic',
    layout: 'single',
    recommendedColor: '#254665',
    badge: '热门',
    tags: ['校招通用', '大厂/金融', '高辨识'],
    description: '左侧证件照 + 右上角「个人简历」铭牌 + 灰底色块双线标题，英才同款人气版式。',
  },
  {
    id: 'minimal-grid',
    name: '色条网格风',
    enName: 'Minimal Grid',
    category: 'classic',
    layout: 'single',
    recommendedColor: '#1E6091',
    badge: '推荐',
    tags: ['条理清晰', '技术研发', '稳重大气'],
    description: '左对齐两列结构化信息表头 + 浅色全宽左色条标题，阅读动线极顺畅。',
  },
  {
    id: 'capsule-banner',
    name: '胶囊铭牌风',
    enName: 'Capsule Banner',
    category: 'classic',
    layout: 'single',
    recommendedColor: '#1D4ED8',
    tags: ['互联网', '产品/运营', '现代清爽'],
    description: '顶部圆弧「个人简历」渐变铭牌 + 胶囊圆角模块标题，层次利落不沉闷。',
  },
  {
    id: 'dual-header',
    name: '双色金线风',
    enName: 'Dual Accent',
    category: 'classic',
    layout: 'single',
    recommendedColor: '#2B5B84',
    tags: ['商务管理', '咨询/管培', '精致典雅'],
    description: '中英文分栏页眉配主色+暖金双色分割线，模块采用精致底部短色块修饰。',
  },
  {
    id: 'slashed-flag',
    name: '斜切折角风',
    enName: 'Slashed Flag',
    category: 'classic',
    layout: 'single',
    recommendedColor: '#1E3A5F',
    tags: ['工程技术', '结构感强', '精干专业'],
    description: '左上角 RESUME 徽标 + 左侧引导细线 + 右侧斜切双刀折角立体旗标标题。',
  },
  {
    id: 'wall-street',
    name: '华尔街极简',
    enName: 'Wall Street',
    category: 'classic',
    layout: 'single',
    recommendedColor: '#111827',
    badge: '投行',
    tags: ['投行/量化', '英文极简', '超高密度'],
    description: '纯正 WSO / 华尔街单页高密风，双细线大号模块标与利落留白，中英皆宜。',
  },

  // 2. 横幅商务 (4)
  {
    id: 'modern',
    name: '现代商务风',
    enName: 'Modern Banner',
    category: 'banner',
    layout: 'single',
    recommendedColor: '#0F4C81',
    badge: '推荐',
    tags: ['全行业通用', '视觉焦点', '高档清爽'],
    description: '顶部通栏主题色名片横幅 + 柔和左色条与技能胶囊，一眼抓取核心履历。',
  },
  {
    id: 'diagonal-banner',
    name: '斜切色块风',
    enName: 'Diagonal Banner',
    category: 'banner',
    layout: 'single',
    recommendedColor: '#3978A3',
    badge: '热门',
    tags: ['互联网', '应届校招', '动感现代'],
    description: '通栏斜切底边彩色名片头 + 圆形图标徽章标题，兼顾设计感与严谨排版。',
  },
  {
    id: 'banner-split',
    name: '横幅分栏风',
    enName: 'Banner Split',
    category: 'banner',
    layout: 'double',
    recommendedColor: '#1E40AF',
    tags: ['高管/资深', '外企/咨询', '20/80 分栏'],
    description: '深色全宽顶栏名片 + 下方左 20% 模块名 / 右 80% 经历内容的极简瑞士网格。',
  },
  {
    id: 'top-accent-clean',
    name: '极简顶条风',
    enName: 'Top Accent',
    category: 'banner',
    layout: 'single',
    recommendedColor: '#0F766E',
    tags: ['干净留白', '数据分析', '外企风'],
    description: '纤细通栏 PERSONAL RESUME 顶条 + 姓名与联系方式竖线分栏，极简通透。',
  },

  // 3. 深色侧栏 (4)
  {
    id: 'executive',
    name: '深色左栏风',
    enName: 'Executive',
    category: 'sidebar-dark',
    layout: 'double',
    recommendedColor: '#0F4C81',
    badge: '热门',
    tags: ['金融/咨询', '高定商务', '31/69 比例'],
    description: '左 31% 主题色通高深色侧栏配反白文字与白框证件照，右 69% 洁白经历主栏。',
  },
  {
    id: 'clash-executive',
    name: '撞色精英风',
    enName: 'Clash Executive',
    category: 'sidebar-dark',
    layout: 'double',
    recommendedColor: '#334155',
    badge: '创意',
    tags: ['产品/设计', '撞色吸睛', '现代摩登'],
    description: '沉稳深灰/深蓝左栏 + 右栏斜切撞色飘带标题，兼具专业度与视觉记忆点。',
  },
  {
    id: 'deep-icon-sidebar',
    name: '圆标深蓝栏',
    enName: 'Deep Icon Sidebar',
    category: 'sidebar-dark',
    layout: 'double',
    recommendedColor: '#1E3A5F',
    tags: ['全栈/研发', '图标索引', '层次分明'],
    description: '29% 深色圆标联系侧栏 + 右主栏大号圆形图标模块标，扫码式快速定位经历。',
  },
  {
    id: 'right-sidebar',
    name: '现代右栏风',
    enName: 'Right Sidebar',
    category: 'sidebar-dark',
    layout: 'double',
    recommendedColor: '#1E6091',
    tags: ['首屏聚焦', '资深研发', '左主右辅'],
    description: '将核心经历置于 HR 第一视线的左 68% 主栏，右 32% 柔色侧栏承载照片与技能。',
  },

  // 4. 浅灰双栏 (4)
  {
    id: 'two-column',
    name: '紧凑双栏风',
    enName: 'Two Column',
    category: 'sidebar-light',
    layout: 'double',
    recommendedColor: '#0F4C81',
    badge: '经典',
    tags: ['多经历一页', '高信息量', '省墨打印'],
    description: '浅色 30/70 黄金比例紧凑双栏，打印友好不费墨，单页轻松容纳丰富经历。',
  },
  {
    id: 'folded-ribbon',
    name: '立体折带风',
    enName: 'Folded Ribbon',
    category: 'sidebar-light',
    layout: 'double',
    recommendedColor: '#2B5B84',
    badge: '热门',
    tags: ['校招爆款', '3D 飘带', '精致立体'],
    description: '浅灰左栏配跨栏 3D 立体折角燕尾飘带标题，英才最受欢迎的高级双栏版式。',
  },
  {
    id: 'chevron-sidebar',
    name: '圆照燕尾栏',
    enName: 'Chevron Sidebar',
    category: 'sidebar-light',
    layout: 'double',
    recommendedColor: '#0E7490',
    tags: ['清新亲和', '圆形头像', '左右分列'],
    description: '左栏圆形头像框 + 燕尾剪影侧栏条，右栏采用左侧时间机构 / 右侧职责分列。',
  },
  {
    id: 'notched-sidebar',
    name: '顶框浅灰栏',
    enName: 'Notched Sidebar',
    category: 'sidebar-light',
    layout: 'double',
    recommendedColor: '#3978A3',
    tags: ['严谨大方', '硕博/工程', '框线美学'],
    description: '顶部镂空 PERSONAL RESUME 色带 + 浅灰框线侧栏 + 右侧圆形图标纵线。',
  },

  // 5. 纵轴时间线 (3)
  {
    id: 'diamond-timeline',
    name: '菱形时间轴',
    enName: 'Diamond Timeline',
    category: 'timeline',
    layout: 'double',
    recommendedColor: '#3978A3',
    badge: '推荐',
    tags: ['成长脉络', '左侧时间槽', '极简精致'],
    description: '左侧独立时间与模块槽 + 贯穿主轴的圆角方标与 45° 菱形节点，履历一目了然。',
  },
  {
    id: 'boxed-timeline',
    name: '双环框轴风',
    enName: 'Boxed Timeline',
    category: 'timeline',
    layout: 'double',
    recommendedColor: '#0F4C81',
    tags: ['大气稳重', '图标主轴', '左照布局'],
    description: '左上角证件照 + 左侧描边方框模块标 + 双环圆形图标纵轴，仪式感十足。',
  },
  {
    id: 'icon-spine',
    name: '圆标纵轴风',
    enName: 'Icon Spine',
    category: 'timeline',
    layout: 'single',
    recommendedColor: '#1E6091',
    tags: ['高密度轴线', '研发/科研', '清晰连贯'],
    description: '紧贴左侧的连续纤细主轴线 + 实心圆形模块徽章与圆点节点，空间利用率极高。',
  },

  // 6. 表格 / 创意 (2)
  {
    id: 'table-grid',
    name: '国企表格式',
    enName: 'Table Grid',
    category: 'formal',
    layout: 'single',
    recommendedColor: '#1E40AF',
    badge: '国企',
    tags: ['国企/央企', '公务员/事业编', '保研复试'],
    description: '正统「个人简历」表头 + 全边框标准基础信息表（含跨行证件照）+ 左侧淡蓝模块格。',
  },
  {
    id: 'framed-artistic',
    name: '画框雅韵风',
    enName: 'Framed Artistic',
    category: 'formal',
    layout: 'single',
    recommendedColor: '#4338CA',
    badge: '创意',
    tags: ['设计/文科', '外框几何', '清雅质感'],
    description: '全页精致极细外框配顶底梯形徽饰 + 纯矢量柔彩几何晕染页眉，雅致而不失专业。',
  },
];

export const TEMPLATE_META_MAP: Record<TemplateId, TemplateMetadata> = Object.fromEntries(
  TEMPLATE_CATALOG.map((meta) => [meta.id, meta])
) as Record<TemplateId, TemplateMetadata>;

export function getTemplateMeta(id: TemplateId): TemplateMetadata {
  return TEMPLATE_META_MAP[id] ?? TEMPLATE_CATALOG[0];
}
