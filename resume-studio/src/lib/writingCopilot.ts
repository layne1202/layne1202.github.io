import { stripInlineFormatting } from '@/lib/markdown';
import type { RedactOptions, ResumeVersion } from '@/types/resume';

export interface BulletQualityReport {
  charCount: number;
  hasQuantMetric: boolean;
  weakVerbMatch: string | null;
  lengthStatus: 'empty' | 'short' | 'ideal' | 'long';
}

export interface ActionVerbCategory {
  id: string;
  label: string;
  verbs: ReadonlyArray<string>;
}

export const ACTION_VERB_CATEGORIES: ReadonlyArray<ActionVerbCategory> = [
  {
    id: 'research',
    label: '科研 · 学术',
    verbs: [
      '主导构建',
      '提出并验证',
      '融合多源数据重建',
      '揭示关键机制',
      '独立完成实验与论文撰写',
      '以第一作者发表',
      'Pioneered',
      'Formulated',
      'Validated',
    ],
  },
  {
    id: 'quant',
    label: '量化 · 投研',
    verbs: [
      '挖掘并回测',
      '构建因子定价模型',
      '量化评估风险与收益',
      '搭建自动化投研管线',
      '深度跟踪并研判',
      'Backtested',
      'Quantified',
      'Modeled',
    ],
  },
  {
    id: 'algo',
    label: '算法 · 数据',
    verbs: [
      '端到端设计并训练',
      '重构特征工程流水线',
      '引入时空注意力机制',
      '实现高精度反演',
      '显著降低预测误差',
      'Architected',
      'Engineered',
      'Accelerated',
    ],
  },
  {
    id: 'impact',
    label: '量化成果句式',
    verbs: [
      '，使预测 RMSE 降低 **X%**',
      '，样本外 R² 提升至 **0.XX**',
      '，将数据处理耗时缩短 **X%**',
      '，支撑 **X+** 维度自动化评估',
      '，获评 **Top X%** / 优秀成果',
    ],
  },
];

const QUANT_METRIC_REGEX =
  /(\d+(\.\d+)?\s*(%|％|倍|x|X|万|亿|k|K|ms|秒|小时|天|篇|项|个|名|分|年|°|TB|PB|GB)|Top\s*\d+|前\s*\d+|GPA\s*[\d.]+|R²|R2|RMSE|MAE|AUC|Sharpe|IF\s*=?\s*[\d.]+|CET-[46]|IELTS|TOEFL|一等奖|二等奖|三等奖|国奖|国家奖学金|冠军|亚军|金奖|银奖|\d+\/\d+)/i;

const WEAK_VERB_REGEX =
  /^(?:主要)?(负责了?|参与了?|协助了?|帮忙|做了|完成了|学习了|了解|熟悉使用|Responsible for|Helped with|Worked on|Assisted in)/i;

export function analyzeBulletQuality(raw: string): BulletQualityReport {
  const plain = stripInlineFormatting(raw).trim();
  if (!plain) {
    return {
      charCount: 0,
      hasQuantMetric: false,
      weakVerbMatch: null,
      lengthStatus: 'empty',
    };
  }

  const charCount = plain.length;
  const hasQuantMetric = QUANT_METRIC_REGEX.test(plain);
  const weakMatch = plain.match(WEAK_VERB_REGEX);
  const weakVerbMatch = weakMatch ? weakMatch[1] : null;

  const isMostlyAscii = /^[\x00-\x7F\s]+$/.test(plain);
  const lengthStatus: BulletQualityReport['lengthStatus'] = isMostlyAscii
    ? charCount < 45
      ? 'short'
      : charCount > 175
        ? 'long'
        : 'ideal'
    : charCount < 16
      ? 'short'
      : charCount > 98
        ? 'long'
        : 'ideal';

  return {
    charCount,
    hasQuantMetric,
    weakVerbMatch,
    lengthStatus,
  };
}

/**
 * Automatically wraps high-signal quantitative numbers & benchmarks in **bold**
 * while strictly leaving existing **bold** spans, inline code, and markdown links untouched.
 */
export function autoBoldBulletMetrics(raw: string): { next: string; boldedCount: number } {
  if (!raw.trim()) return { next: raw, boldedCount: 0 };

  // Split into protected tokens (existing **bold**, `code`, [label](url)) and plain segments
  const tokenRegex = /(\*\*[^*]+?\*\*|`[^`]+?`|\[[^\]]+\]\([^)]+\))/g;
  const segments = raw.split(tokenRegex);

  const metricHighlightRegex =
    /(?:(?:Top\s*\d+(?:\.\d+)?%?|GPA\s*\d+(?:\.\d+)?(?:\/\d+(?:\.\d+)?)?|R²\s*(?:=|提升|达到)?\s*\d*(?:\.\d+)?%?|IF\s*=\s*\d+(?:\.\d+)?|CET-[46]\s*\(?\d+\)?|IELTS\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:%|％|倍|x|万\+?|亿\+?|ms|TB|PB|GB)|\d+\/\d+))/gi;

  let boldedCount = 0;

  const transformed = segments.map((seg, idx) => {
    // Odd indices are protected capture matches
    if (idx % 2 === 1) return seg;

    return seg.replace(metricHighlightRegex, (match) => {
      const cleaned = match.trim();
      if (!cleaned) return match;
      boldedCount += 1;
      return `**${cleaned}**`;
    });
  });

  return {
    next: transformed.join(''),
    boldedCount,
  };
}

function redactName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  if (/[\u4e00-\u9fa5]/.test(trimmed)) {
    const chars = Array.from(trimmed);
    if (chars.length <= 1) return '*';
    return `${chars[0]}${' *'.repeat(chars.length - 1)}`;
  }
  const words = trimmed.split(/\s+/);
  return words.map((w) => (w.length <= 1 ? '*' : `${w[0]}***`)).join(' ');
}

function redactPhone(phone: string): string {
  const trimmed = phone.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 7) {
    return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
  }
  return '***-****-****';
}

function redactEmail(email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return '';
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '***@example.com';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

const SENSITIVE_CUSTOM_LABEL_REGEX = /(微信|wechat|qq|籍贯|住址|地址|身份证|学号|导师|出生|生日|年龄)/i;

export const DEFAULT_REDACT_OPTIONS: RedactOptions = {
  maskName: true,
  maskContact: true,
  blurMedia: true,
};

/**
 * Pure non-mutating view projection for safe screen-sharing, mentor review, or public screenshots.
 * Never mutates the underlying Zustand store or Cloudflare D1 data.
 */
export function createRedactedResumeVersion(
  version: ResumeVersion,
  options: RedactOptions = DEFAULT_REDACT_OPTIONS
): ResumeVersion {
  const { basics } = version;
  const maskName = options.maskName;
  const maskContact = options.maskContact;
  const blurMedia = options.blurMedia;

  return {
    ...version,
    basics: {
      ...basics,
      name: maskName ? redactName(basics.name) : basics.name,
      phone: maskContact ? redactPhone(basics.phone) : basics.phone,
      email: maskContact ? redactEmail(basics.email) : basics.email,
      birthMonth: maskContact && basics.birthMonth ? '199*-**' : basics.birthMonth,
      website: maskContact && basics.website ? 'portfolio.example.org' : basics.website,
      github: maskContact && basics.github ? 'github.com/candidate' : basics.github,
      qrCodeUrl:
        (maskContact || blurMedia) && basics.qrCodeUrl
          ? 'https://portfolio.example.org'
          : basics.qrCodeUrl,
      wechatQrPayload:
        (maskContact || blurMedia) && basics.wechatQrPayload
          ? 'https://example.org/wechat-redacted'
          : basics.wechatQrPayload,
      wechatQrSubLabel:
        maskContact && basics.wechatQrSubLabel ? '***' : basics.wechatQrSubLabel,
      customFields: maskContact
        ? (basics.customFields ?? []).map((cf) =>
            SENSITIVE_CUSTOM_LABEL_REGEX.test(cf.label)
              ? { ...cf, value: '***' }
              : cf
          )
        : basics.customFields,
    },
  };
}
