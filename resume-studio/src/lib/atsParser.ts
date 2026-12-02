import { buildResumePlainText } from '@/lib/exportUtils';
import { stripInlineFormatting } from '@/lib/markdown';
import type { ResumeVersion, TemplateId } from '@/types/resume';

export interface AtsDiagnostic {
  id: string;
  level: 'pass' | 'warn' | 'risk';
  title: string;
  detail: string;
}

export interface AtsParsedSection {
  title: string;
  mappedStandardCategory: string;
  entries: Array<{
    organization: string;
    role: string;
    dateRange: string;
    location: string;
    dateStandardized: boolean;
    bulletCount: number;
  }>;
}

export interface AtsParseReport {
  score: number;
  grade: '优秀 (ATS 友好)' | '良好 (轻微注意)' | '建议优化';
  layoutRisk: 'low' | 'medium';
  layoutNote: string;
  parsedContact: {
    name: string;
    phone: string;
    email: string;
    location: string;
    links: string[];
  };
  sections: AtsParsedSection[];
  topKeywords: Array<{ word: string; count: number }>;
  totalChars: number;
  bulletCount: number;
  diagnostics: AtsDiagnostic[];
  linearTextStream: string;
}

const SIDEBAR_TEMPLATES = new Set<TemplateId>([
  'two-column',
  'clash-executive',
  'deep-icon-sidebar',
  'right-sidebar',
  'folded-ribbon',
  'chevron-sidebar',
  'notched-sidebar',
]);

const STANDARD_SECTION_MAP: Record<string, string> = {
  education: 'Education / 教育背景',
  experience: 'Work Experience / 工作与实习经历',
  project: 'Projects & Research / 项目与科研经历',
  skills: 'Skills / 专业技能',
  custom: 'Additional / 成果与自定义模块',
};

function isStandardDateRange(raw: string): boolean {
  const s = raw.trim();
  if (!s) return true; // optional date
  return /\b(19|20)\d{2}([.\-/年](0?[1-9]|1[0-2]))?/.test(s);
}

const TOKEN_STOP = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'in',
  'of',
  'to',
  'on',
  'at',
  'by',
  'as',
  'is',
  'are',
  'using',
  'based',
  'based',
  'http',
  'https',
  'www',
  'com',
  'org',
  'edu',
  'cn',
]);

function extractTopKeywords(text: string): Array<{ word: string; count: number }> {
  const counts = new Map<string, { display: string; count: number }>();

  // Latin tech/domain tokens
  const eng = text.match(/[A-Za-z][A-Za-z0-9+#.-]{2,20}/g) ?? [];
  for (const raw of eng) {
    const cleaned = raw.replace(/^[.-]+|[.-]+$/g, '');
    if (cleaned.length < 2) continue;
    const lower = cleaned.toLowerCase();
    if (TOKEN_STOP.has(lower) || /^\d+$/.test(lower)) continue;
    const prev = counts.get(lower);
    if (prev) prev.count += 1;
    else counts.set(lower, { display: cleaned, count: 1 });
  }

  // Common 2-4 char Chinese domain phrases
  const zhPhrases = [
    '机器学习',
    '深度学习',
    '数值模拟',
    '卫星遥感',
    '气候变化',
    '海洋碳汇',
    '大气科学',
    '海洋科学',
    '时间序列',
    '特征工程',
    '量化研究',
    '多因子',
    '全栈开发',
    '性能优化',
    '数据分析',
    '第一作者',
    '发明专利',
    '科研项目',
    '国家奖学金',
    '资料同化',
    '物理约束',
    '神经网络',
    '分布式',
    '数据库',
    '大模型',
  ];
  for (const phrase of zhPhrases) {
    let idx = text.indexOf(phrase);
    let c = 0;
    while (idx >= 0) {
      c += 1;
      idx = text.indexOf(phrase, idx + phrase.length);
    }
    if (c > 0) {
      counts.set(phrase, { display: phrase, count: c });
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 14)
    .map((x) => ({ word: x.display, count: x.count }));
}

export function simulateAtsParse(version: ResumeVersion): AtsParseReport {
  const { basics, themeConfig, sections } = version;
  const diagnostics: AtsDiagnostic[] = [];
  let score = 100;

  // 1. Layout parseability check
  const isSidebar = SIDEBAR_TEMPLATES.has(themeConfig.templateId);
  const isTableGrid = themeConfig.templateId === 'table-grid';
  const layoutRisk: 'low' | 'medium' = isSidebar || isTableGrid ? 'medium' : 'low';
  let layoutNote = '标准单栏线性阅读流，Workday / Greenhouse / 北森 / Moka 均能 100% 顺序无错位解析。';

  if (isSidebar) {
    score -= 8;
    layoutNote =
      '当前为双栏侧边栏模板：现代 ATS（Moka / 飞书 / Greenhouse）可正常解析，但极少数老旧网申系统可能出现左右栏文本穿插；投递严格机筛大厂时可一键切换单栏模板导出 PDF。';
    diagnostics.push({
      id: 'layout',
      level: 'warn',
      title: '双栏侧边栏 ATS 提示',
      detail: layoutNote,
    });
  } else if (isTableGrid) {
    score -= 6;
    layoutNote =
      '当前为传统表格框线模板：适合国内科研院所/国企人工审阅与打印，部分海外老式 ATS 解析表格嵌套时可能将列标题拆行。';
    diagnostics.push({
      id: 'layout',
      level: 'warn',
      title: '表格网格布局提示',
      detail: layoutNote,
    });
  } else {
    diagnostics.push({
      id: 'layout',
      level: 'pass',
      title: '单栏线性文档结构（ATS 最优）',
      detail: layoutNote,
    });
  }

  // 2. Contact extraction
  const hasPhone = /\d{7,}/.test(basics.phone.replace(/\D/g, ''));
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(basics.email.trim());
  const hasName = basics.name.trim().length > 0;
  if (!hasName || !hasPhone || !hasEmail) {
    score -= 14;
    diagnostics.push({
      id: 'contact',
      level: 'risk',
      title: '头部联系方式提取不完整',
      detail: `ATS 未完整识别：${[!hasName && '姓名', !hasPhone && '规范电话', !hasEmail && '标准邮箱'].filter(Boolean).join('、')}。建议在「基本信息」补全标准文本格式。`,
    });
  } else {
    diagnostics.push({
      id: 'contact',
      level: 'pass',
      title: '核心联络字段 100% 结构化命中',
      detail: '姓名、电话与邮箱均为可选中纯矢量文字（非图片），北森 / Workday 可秒级自动填表。',
    });
  }

  // 3. Parse sections & dates
  const visibleSections = sections
    .filter((s) => s.enabled)
    .map((s) => ({ ...s, items: s.items.filter((i) => i.enabled) }))
    .filter((s) => s.items.length > 0);

  let totalBullets = 0;
  let nonStdDates = 0;
  const parsedSections: AtsParsedSection[] = visibleSections.map((sec) => {
    const entries = sec.items.map((item) => {
      const cleanBullets = item.description.map((b) => stripInlineFormatting(b).trim()).filter(Boolean);
      totalBullets += cleanBullets.length;
      const dateOk = isStandardDateRange(item.dateRange);
      if (!dateOk) nonStdDates += 1;
      return {
        organization: item.title.trim() || '（未填主标题）',
        role: (item.subtitle ?? '').trim(),
        dateRange: item.dateRange.trim(),
        location: (item.location ?? '').trim(),
        dateStandardized: dateOk,
        bulletCount: cleanBullets.length,
      };
    });
    return {
      title: sec.title,
      mappedStandardCategory: STANDARD_SECTION_MAP[sec.type] ?? sec.type,
      entries,
    };
  });

  if (nonStdDates > 0) {
    score -= Math.min(12, nonStdDates * 4);
    diagnostics.push({
      id: 'dates',
      level: 'warn',
      title: `${nonStdDates} 处时间段缺少标准年份`,
      detail: '建议使用「2024.09 - 2026.06」或「2024 - 至今」格式，便于 ATS 自动计算学习与工作年限。',
    });
  } else {
    diagnostics.push({
      id: 'dates',
      level: 'pass',
      title: '时间轴格式规范一致',
      detail: '所有可见经历的时间范围均可被 ATS 正则正确解析起止年份。',
    });
  }

  // 4. Plain text linear stream & char density
  const linearTextStream = buildResumePlainText(version);
  const totalChars = linearTextStream.replace(/\s+/g, '').length;

  if (totalChars < 240) {
    score -= 15;
    diagnostics.push({
      id: 'density',
      level: 'warn',
      title: '文本信息密度偏低',
      detail: `当前可解析有效字符共 ${totalChars} 字，可能触发机筛关键词不足。`,
    });
  } else {
    diagnostics.push({
      id: 'density',
      level: 'pass',
      title: `可机读矢量文本完整（${totalChars} 字符 · ${totalBullets} 条分点）`,
      detail: '本工具导出 PDF 为真实矢量字体流，杜绝扫描图片型 PDF 导致 ATS 读成空白页的风险。',
    });
  }

  // 5. Special symbols / emoji risk check
  const hasDecorativeEmoji = /[\u{1F300}-\u{1FAFF}]/u.test(linearTextStream);
  if (hasDecorativeEmoji) {
    score -= 6;
    diagnostics.push({
      id: 'emoji',
      level: 'warn',
      title: '检测到 Emoji 特殊符号',
      detail: '部分传统网申系统会将 Emoji 解析为乱码方块，建议在正式简历正文中改用纯文字。',
    });
  }

  const clampedScore = Math.max(45, Math.min(100, score));
  const grade: AtsParseReport['grade'] =
    clampedScore >= 90 ? '优秀 (ATS 友好)' : clampedScore >= 78 ? '良好 (轻微注意)' : '建议优化';

  return {
    score: clampedScore,
    grade,
    layoutRisk,
    layoutNote,
    parsedContact: {
      name: basics.name.trim(),
      phone: basics.phone.trim(),
      email: basics.email.trim(),
      location: basics.location.trim(),
      links: [basics.website?.trim(), basics.github?.trim()].filter((x): x is string => Boolean(x)),
    },
    sections: parsedSections,
    topKeywords: extractTopKeywords(linearTextStream),
    totalChars,
    bulletCount: totalBullets,
    diagnostics,
    linearTextStream,
  };
}
