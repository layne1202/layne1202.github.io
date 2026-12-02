'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Cpu,
  MessageSquareQuote,
  Sparkles,
  Target,
} from 'lucide-react';
import { Button, Drawer } from '@/components/ui/primitives';
import { simulateAtsParse } from '@/lib/atsParser';
import { cn } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type { ResumeVersion } from '@/types/resume';

interface JdMatchDrawerProps {
  open: boolean;
  version: ResumeVersion;
  onClose: () => void;
  onSaveToTracker?: (seed: { jdText: string; matchScore: number }) => void;
  onOpenAiPrep?: (jdText: string) => void;
  onNotify?: (message: string) => void;
}

const DOMAIN_ZH_KEYWORDS: ReadonlyArray<string> = [
  // 科研院所 / 大气海洋 / 地学 / 高校
  '大气科学',
  '海洋科学',
  '数值模拟',
  '数值预报',
  '卫星遥感',
  '资料同化',
  '气候变化',
  '海洋碳汇',
  '碳汇',
  '溶解氧',
  '时空建模',
  '物理约束',
  '集合预报',
  '气象业务',
  '地理信息',
  '超算',
  '科研项目',
  '基金申请',
  '博士后',
  '助理研究员',
  '副研究员',
  '科研',
  '论文',
  '第一作者',
  '国家奖学金',
  '发明专利',
  // 气候金融 / 量化 / 投研
  '气候金融',
  '新能源',
  '电力负荷',
  '量化研究',
  '量化策略',
  '多因子',
  '因子挖掘',
  '商品期货',
  '期货',
  '回测',
  '高频',
  '订单簿',
  '微结构',
  '统计套利',
  '组合优化',
  '风险控制',
  '滑点',
  '换手率',
  '夏普比率',
  '期货从业',
  '投研',
  // 算法 / 数据 / 全栈
  '机器学习',
  '深度学习',
  '时间序列',
  '特征工程',
  '不确定性量化',
  '交叉验证',
  '数据挖掘',
  '数据清洗',
  '全栈',
  '前端',
  '后端',
  '性能优化',
  '虚拟滚动',
  '分布式',
  '数据库',
  '知识图谱',
  '混合检索',
  '大模型',
  '可视化',
  '数学建模',
  '英语六级',
  '算法',
];

const ENGLISH_STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'that',
  'this',
  'have',
  'will',
  'your',
  'work',
  'team',
  'role',
  'using',
  'years',
  'strong',
  'good',
  'ability',
  'experience',
  'skills',
  'preferred',
  'required',
  'plus',
  'etc',
]);

const SAMPLE_INSTITUTE_JD = `岗位职责（科研院所 / 博士后 / 助理研究员）：
1. 开展大气科学、海洋科学或地球系统数值模拟与资料同化研究，聚焦气候变化、海洋碳汇与极端天气机制分析；
2. 熟练使用 Python（PyTorch / xarray / Dask）、Linux 超算及 NetCDF / CMIP6 / WRF 等地学数据与模式工具；
3. 具备多源卫星遥感时空建模或物理约束深度学习经验，以第一作者发表 SCI 论文或具备国家自然科学基金申请经验者优先；
4. 能够独立推进科研项目并配合气象业务/预报系统算法落地。`;

const SAMPLE_QUANT_JD = `岗位职责（量化 / 气候金融投研）：
1. 负责商品期货、新能源与气候金融方向多因子挖掘、电力负荷/气温指数建模与回测验证；
2. 熟练使用 Python（NumPy / Pandas / Polars / LightGBM / PyTorch），熟悉 C++ 或 Cython 加速回测引擎；
3. 具备时间序列建模、特征工程、组合优化与滑点/换手率风险控制经验；
4. 具备扎实数学统计功底，熟悉 Linux 与 SQL，拥有期货从业资格或顶级竞赛/论文成果优先。`;

const SAMPLE_FULLSTACK_JD = `岗位职责（AI 算法与全栈工程）：
1. 负责 AI 数据分析平台与可视化工作台的前后端研发，精通 TypeScript / React / Next.js / Tailwind CSS；
2. 熟悉 Python / FastAPI / PostgreSQL / Docker，有 RAG 混合检索与大模型应用落地经验；
3. 关注前端性能优化（虚拟滚动、WebWorker）、严格类型校验（Zod）与高可维护架构设计；
4. 具备良好的工程规范与团队协作能力。`;

function extractJdKeywords(jdText: string): string[] {
  const found = new Map<string, string>();

  const engMatches = jdText.match(/[A-Za-z][A-Za-z0-9+#.-]{1,22}/g) ?? [];
  for (const raw of engMatches) {
    const cleaned = raw.replace(/^[.-]+|[.-]+$/g, '');
    if (cleaned.length < 2) continue;
    const lower = cleaned.toLowerCase();
    if (ENGLISH_STOPWORDS.has(lower)) continue;
    if (!found.has(lower)) {
      found.set(lower, cleaned);
    }
  }

  for (const kw of DOMAIN_ZH_KEYWORDS) {
    if (jdText.includes(kw) && !found.has(kw)) {
      found.set(kw, kw);
    }
  }

  return Array.from(found.values()).slice(0, 32);
}

function buildResumeSearchCorpus(version: ResumeVersion): string {
  const parts: string[] = [
    version.basics.name,
    version.basics.label,
    version.basics.summary ?? '',
    ...(version.basics.customFields ?? []).map((f) => `${f.label} ${f.value}`),
  ];

  for (const sec of version.sections) {
    if (!sec.enabled) continue;
    parts.push(sec.title);
    for (const item of sec.items) {
      if (!item.enabled) continue;
      parts.push(item.title, item.subtitle ?? '', ...(item.tags ?? []), ...item.description);
    }
  }

  return parts.join(' ').toLowerCase();
}

interface HealthCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn';
  detail: string;
}

function evaluateResumeHealth(version: ResumeVersion): HealthCheckItem[] {
  const checks: HealthCheckItem[] = [];

  const hasCoreContact = Boolean(
    version.basics.name.trim() && version.basics.phone.trim() && version.basics.email.trim()
  );
  checks.push({
    id: 'contact',
    label: '核心联系方式完整度',
    status: hasCoreContact ? 'pass' : 'warn',
    detail: hasCoreContact
      ? '姓名、电话与电子邮箱均已完整填写'
      : '建议补全姓名、联系电话与电子邮箱，便于评审或 HR 随时联系',
  });

  const activeBullets: string[] = [];
  for (const sec of version.sections) {
    if (!sec.enabled) continue;
    for (const item of sec.items) {
      if (!item.enabled) continue;
      for (const line of item.description) {
        if (line.trim().length > 0) activeBullets.push(line.trim());
      }
    }
  }

  const quantifiedCount = activeBullets.filter((b) =>
    /(\d+(\.\d+)?\s*(%|％|倍|万|亿|ms|秒|天|篇|项|个|名|分|TB|GB|°)|Top\s*\d+|GPA|R²|RMSE|IF=|一等奖|二等奖|国奖|银牌|金牌|\d+\/\d+)/i.test(
      b
    )
  ).length;
  const quantRatio =
    activeBullets.length > 0 ? Math.round((quantifiedCount / activeBullets.length) * 100) : 0;
  checks.push({
    id: 'quant',
    label: 'STAR 量化成果密度',
    status: quantRatio >= 50 ? 'pass' : 'warn',
    detail:
      activeBullets.length === 0
        ? '当前暂无可见经历分点'
        : `${quantifiedCount}/${activeBullets.length} 条分点包含量化指标（${quantRatio}%），${
            quantRatio >= 50 ? '说服力优秀' : '建议补充更多百分比、误差降幅、论文分区或排名数据'
          }`,
  });

  const boldCount = activeBullets.filter((b) => /\*\*[^*]+\*\*/.test(b)).length;
  checks.push({
    id: 'bold',
    label: '重点加粗视觉锚点',
    status: boldCount >= Math.max(2, Math.floor(activeBullets.length * 0.35)) ? 'pass' : 'warn',
    detail:
      boldCount > 0
        ? `已有 ${boldCount} 条分点使用 **加粗** 突出核心指标，利于 6 秒快速扫读`
        : '建议用 ⌘B / Ctrl+B 加粗核心技术栈与量化成果，或点击下方一键自动标粗',
  });

  const overlyLongCount = activeBullets.filter((b) => b.replace(/\*\*/g, '').length > 102).length;
  checks.push({
    id: 'concise',
    label: '单条描述精炼度',
    status: overlyLongCount === 0 ? 'pass' : 'warn',
    detail:
      overlyLongCount === 0
        ? '全部分点长度均控制在 1–2 行黄金阅读区间内'
        : `有 ${overlyLongCount} 条分点超过 102 字，建议拆分为两条或精简修饰词`,
  });

  const showingAvatar = Boolean(version.basics.showAvatar && version.basics.avatar);
  checks.push({
    id: 'photo',
    label: '个人证件照适配状态',
    status: 'pass',
    detail: showingAvatar
      ? '已开启个人证件照展示（如投递海外/外企岗需无照简历，可在「基本信息」一键隐藏）'
      : '当前为无照片极简模式，抬头已自动居中铺满无留白',
  });

  return checks;
}

export function JdMatchDrawer({
  open,
  version,
  onClose,
  onSaveToTracker,
  onOpenAiPrep,
  onNotify,
}: JdMatchDrawerProps): React.ReactElement {
  const autoBoldAllMetricsInActiveVersion = useResumeStore(
    (s) => s.autoBoldAllMetricsInActiveVersion
  );

  const [jdText, setJdText] = useState<string>('');
  const [tab, setTab] = useState<'jd' | 'ats' | 'health'>('jd');

  const corpus = useMemo(() => buildResumeSearchCorpus(version), [version]);
  const healthChecks = useMemo(() => evaluateResumeHealth(version), [version]);
  const atsReport = useMemo(() => (open ? simulateAtsParse(version) : null), [open, version]);

  const jdAnalysis = useMemo(() => {
    const keywords = extractJdKeywords(jdText);
    if (keywords.length === 0) {
      return { keywords: [], matched: [] as string[], missing: [] as string[], score: 0 };
    }
    const matched: string[] = [];
    const missing: string[] = [];
    for (const kw of keywords) {
      if (corpus.includes(kw.toLowerCase())) {
        matched.push(kw);
      } else {
        missing.push(kw);
      }
    }
    const score = Math.round((matched.length / keywords.length) * 100);
    return { keywords, matched, missing, score };
  }, [jdText, corpus]);

  const handleCopyKeyword = async (kw: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(kw);
      onNotify?.(`已复制关键词「${kw}」，可粘贴到经历分点或技能标签中`);
    } catch {
      onNotify?.(`关键词：${kw}`);
    }
  };

  const handleAutoBoldAll = (): void => {
    const count = autoBoldAllMetricsInActiveVersion();
    if (count > 0) {
      onNotify?.(`已自动标粗全简历 ${count} 处量化指标与关键成果`);
    } else {
      onNotify?.('未发现新的未加粗量化指标，可在编辑区选中重点词按 ⌘B 手动加粗');
    }
  };

  const passCount = healthChecks.filter((c) => c.status === 'pass').length;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      side="right"
      widthClassName="max-w-lg"
      title="岗位 JD 匹配与简历体检"
      description={`实时诊断「${version.title}」（仅统计当前开启展示的模块与条目，纯本地计算）`}
    >
      <div className="space-y-4 p-5 text-xs">
        {/* Apple Segmented Control (3-Tab: JD Match | ATS Parser | Health Audit) */}
        <div className="grid grid-cols-3 gap-0.5 rounded-[11px] bg-black/[0.055] p-1">
          <button
            type="button"
            data-testid="tab-jd-match"
            onClick={() => setTab('jd')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1 rounded-[8px] py-1.5 text-[11.5px] font-medium transition-all duration-150',
              tab === 'jd'
                ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            )}
          >
            <Target className="h-3.5 w-3.5 text-[#0071E3]" />
            <span>JD 匹配</span>
          </button>
          <button
            type="button"
            data-testid="tab-ats-parser"
            onClick={() => setTab('ats')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1 rounded-[8px] py-1.5 text-[11.5px] font-medium transition-all duration-150',
              tab === 'ats'
                ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            )}
          >
            <Cpu className="h-3.5 w-3.5 text-[#5E5CE6]" />
            <span>ATS 机筛透视</span>
          </button>
          <button
            type="button"
            data-testid="tab-resume-health"
            onClick={() => setTab('health')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1 rounded-[8px] py-1.5 text-[11.5px] font-medium transition-all duration-150',
              tab === 'health'
                ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            )}
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-[#248A3D]" />
            <span>体检 ({passCount}/{healthChecks.length})</span>
          </button>
        </div>

        {tab === 'jd' ? (
          <div className="space-y-4">
            {/* Quick Sample JD Chips */}
            <div className="space-y-1.5">
              <span className="block font-semibold text-[#1D1D1F]">粘贴目标岗位描述 (JD)</span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setJdText(SAMPLE_INSTITUTE_JD)}
                  className="cursor-pointer rounded-full border border-[#5E5CE6]/25 bg-[#5E5CE6]/[0.08] px-2.5 py-0.5 text-[10.5px] font-medium text-[#4338CA] transition-colors hover:bg-[#5E5CE6]/[0.15]"
                >
                  试一试：科研院所 / 博士后 JD
                </button>
                <button
                  type="button"
                  onClick={() => setJdText(SAMPLE_QUANT_JD)}
                  className="cursor-pointer rounded-full border border-[#0071E3]/25 bg-[#0071E3]/[0.08] px-2.5 py-0.5 text-[10.5px] font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/[0.15]"
                >
                  量化 / 气候金融 JD
                </button>
                <button
                  type="button"
                  onClick={() => setJdText(SAMPLE_FULLSTACK_JD)}
                  className="cursor-pointer rounded-full border border-[#34C759]/30 bg-[#34C759]/[0.09] px-2.5 py-0.5 text-[10.5px] font-medium text-[#1D7A36] transition-colors hover:bg-[#34C759]/[0.16]"
                >
                  AI 全栈 JD
                </button>
              </div>
            </div>

            <textarea
              rows={5}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="将目标单位或公司的岗位要求（任职资格 / 科研方向 / 技能要求）粘贴到这里，立即诊断关键词命中率..."
              className="w-full rounded-2xl border border-black/[0.09] bg-black/[0.025] p-3 text-xs leading-relaxed text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
            />

            {jdAnalysis.keywords.length > 0 ? (
              <div className="space-y-4">
                {/* Score Banner */}
                <div className="flex items-center justify-between rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/85 p-3.5">
                  <div>
                    <p className="text-[11px] font-medium text-[#6E6E73]">当前版本 JD 关键词匹配率</p>
                    <p className="mt-0.5 font-mono text-lg font-bold text-[#1D1D1F]">
                      {jdAnalysis.score}%{' '}
                      <span className="font-sans text-xs font-normal text-[#6E6E73]">
                        （命中 {jdAnalysis.matched.length} / {jdAnalysis.keywords.length} 个核心词）
                      </span>
                    </p>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-semibold',
                      jdAnalysis.score >= 70
                        ? 'bg-[#34C759]/15 text-[#1D7A36]'
                        : jdAnalysis.score >= 45
                          ? 'bg-[#0071E3]/12 text-[#0071E3]'
                          : 'bg-[#FF9F0A]/15 text-[#9A4200]'
                    )}
                  >
                    {jdAnalysis.score >= 70
                      ? '高度契合'
                      : jdAnalysis.score >= 45
                        ? '可针对性优化'
                        : '建议补充关键词'}
                  </span>
                </div>

                {/* Matched Keywords */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 font-semibold text-[#1D7A36]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#248A3D]" />
                    已命中关键词 ({jdAnalysis.matched.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {jdAnalysis.matched.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full border border-[#34C759]/30 bg-[#34C759]/[0.08] px-2.5 py-0.5 text-[11px] font-medium text-[#1D7A36]"
                      >
                        {kw}
                      </span>
                    ))}
                    {jdAnalysis.matched.length === 0 && (
                      <span className="text-[11px] text-[#86868B]">暂未命中 JD 中的关键词</span>
                    )}
                  </div>
                </div>

                {/* Missing Keywords (Clickable to Copy) */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 font-semibold text-[#9A4200]">
                    <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                    建议补充或开启的关键词 ({jdAnalysis.missing.length})
                    <span className="text-[10px] font-normal text-[#86868B]">（点击即可复制）</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {jdAnalysis.missing.map((kw) => (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => void handleCopyKeyword(kw)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#FF9F0A]/35 bg-[#FF9F0A]/[0.09] px-2.5 py-0.5 text-[11px] font-medium text-[#9A4200] transition-colors hover:bg-[#FF9F0A]/[0.18]"
                      >
                        <span>{kw}</span>
                        <Copy className="h-2.5 w-2.5 opacity-60" />
                      </button>
                    ))}
                    {jdAnalysis.missing.length === 0 && (
                      <span className="text-[11px] text-[#248A3D]">
                        太棒了！JD 提取的核心技能词已全部覆盖。
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-black/[0.1] bg-black/[0.015] py-8 text-center text-[#86868B]">
                <Target className="mx-auto mb-2 h-6 w-6 opacity-45" />
                <p className="text-xs font-medium text-[#515154]">粘贴任意科研院所 / 公司招聘 JD 开始分析</p>
                <p className="mt-1 text-[11px]">支持大气海洋、气候金融、量化与研发全领域中英文关键词对比</p>
              </div>
            )}

            {jdText && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {onSaveToTracker && (
                    <Button
                      variant="primary"
                      size="xs"
                      data-testid="btn-jd-save-tracker"
                      onClick={() => {
                        onSaveToTracker({ jdText, matchScore: jdAnalysis.score });
                        onClose();
                      }}
                    >
                      <Briefcase className="h-3.5 w-3.5" />
                      记入投递看板
                    </Button>
                  )}
                  {onOpenAiPrep && (
                    <Button
                      variant="outline"
                      size="xs"
                      data-testid="btn-jd-ai-interview"
                      onClick={() => {
                        onOpenAiPrep(jdText);
                        onClose();
                      }}
                    >
                      <MessageSquareQuote className="h-3.5 w-3.5 text-[#5E5CE6]" />
                      生成面试深挖题
                    </Button>
                  )}
                </div>
                <Button variant="ghost" size="xs" onClick={() => setJdText('')}>
                  清空 JD 文本
                </Button>
              </div>
            )}
          </div>
        ) : tab === 'ats' && atsReport ? (
          <div className="space-y-4" data-testid="ats-parser-view">
            {/* ATS Parseability Score Card */}
            <div className="flex items-center justify-between rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/85 p-3.5">
              <div>
                <p className="text-[11px] font-medium text-[#6E6E73]">
                  ATS 机筛可解析度评分（模拟北森 / Moka / Workday）
                </p>
                <p className="mt-0.5 font-mono text-xl font-bold text-[#1D1D1F]">
                  {atsReport.score}
                  <span className="text-xs font-normal text-[#86868B]"> / 100</span>
                </p>
              </div>
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-[11px] font-semibold',
                  atsReport.score >= 90
                    ? 'bg-[#34C759]/15 text-[#1D7A36]'
                    : atsReport.score >= 78
                      ? 'bg-[#0071E3]/12 text-[#0071E3]'
                      : 'bg-[#FF9F0A]/15 text-[#9A4200]'
                )}
              >
                {atsReport.grade}
              </span>
            </div>

            {/* Diagnostic Rules */}
            <div className="space-y-2">
              {atsReport.diagnostics.map((d) => (
                <div
                  key={d.id}
                  className={cn(
                    'flex items-start gap-2 rounded-2xl border p-3',
                    d.level === 'pass'
                      ? 'border-[#34C759]/25 bg-[#34C759]/[0.05]'
                      : d.level === 'warn'
                        ? 'border-[#FF9F0A]/30 bg-[#FF9F0A]/[0.07]'
                        : 'border-[#FF3B30]/30 bg-[#FF3B30]/[0.06]'
                  )}
                >
                  {d.level === 'pass' ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#248A3D]" />
                  ) : (
                    <AlertTriangle
                      className={cn(
                        'mt-0.5 h-3.5 w-3.5 shrink-0',
                        d.level === 'risk' ? 'text-[#D70015]' : 'text-[#D97706]'
                      )}
                    />
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1D1D1F]">{d.title}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#515154]">{d.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Structured Field Extraction Preview */}
            <div className="space-y-2 rounded-2xl border border-black/[0.08] bg-white p-3.5">
              <p className="font-semibold text-[#1D1D1F]">ATS 提取出的结构化候选人档案</p>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#FBFBFD] p-2.5 text-[11px]">
                <div>
                  <span className="text-[#86868B]">姓名：</span>
                  <strong className="text-[#1D1D1F]">{atsReport.parsedContact.name || '未识别'}</strong>
                </div>
                <div>
                  <span className="text-[#86868B]">城市：</span>
                  <strong className="text-[#1D1D1F]">{atsReport.parsedContact.location || '未填'}</strong>
                </div>
                <div className="truncate">
                  <span className="text-[#86868B]">电话：</span>
                  <strong className="font-mono text-[#1D1D1F]">{atsReport.parsedContact.phone || '缺失'}</strong>
                </div>
                <div className="truncate">
                  <span className="text-[#86868B]">邮箱：</span>
                  <strong className="font-mono text-[#1D1D1F]">{atsReport.parsedContact.email || '缺失'}</strong>
                </div>
              </div>

              <div className="space-y-1.5 pt-1">
                {atsReport.sections.map((sec) => (
                  <div key={sec.title} className="rounded-xl border border-black/[0.06] px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-semibold text-[#1D1D1F]">{sec.title}</span>
                      <span className="rounded bg-[#5E5CE6]/10 px-1.5 py-0.5 text-[10px] font-medium text-[#4338CA]">
                        映射 → {sec.mappedStandardCategory}
                      </span>
                    </div>
                    <p className="mt-1 text-[10.5px] text-[#6E6E73]">
                      识别 {sec.entries.length} 条记录 ·{' '}
                      {sec.entries.map((e) => e.organization).slice(0, 3).join(' / ')}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Extracted Keywords */}
            {atsReport.topKeywords.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-[#1D1D1F]">ATS 词频索引（高频检索词 Top 14）</p>
                <div className="flex flex-wrap gap-1.5">
                  {atsReport.topKeywords.map((kw) => (
                    <span
                      key={kw.word}
                      className="rounded-full border border-black/[0.08] bg-[#F5F5F7] px-2.5 py-0.5 text-[10.5px] font-medium text-[#424245]"
                    >
                      {kw.word} <span className="font-mono text-[#86868B]">×{kw.count}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Linear Raw Text Stream */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-[#1D1D1F]">ATS 线性原始文本流（机器人真实所见）</p>
                <Button
                  variant="ghost"
                  size="xs"
                  onClick={() => void handleCopyKeyword(atsReport.linearTextStream)}
                >
                  <Copy className="h-3 w-3" />
                  复制纯文本流
                </Button>
              </div>
              <pre className="workbench-scroll max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-black/[0.08] bg-[#1D1D1F] p-3 font-mono text-[10.5px] leading-relaxed text-[#E5E7EB]">
                {atsReport.linearTextStream}
              </pre>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {healthChecks.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'flex items-start gap-2.5 rounded-2xl border p-3.5',
                  item.status === 'pass'
                    ? 'border-[#34C759]/25 bg-[#34C759]/[0.06]'
                    : 'border-[#FF9F0A]/35 bg-[#FF9F0A]/[0.08]'
                )}
              >
                {item.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#248A3D]" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-[#1D1D1F]">{item.label}</p>
                    {item.id === 'bold' && item.status === 'warn' && (
                      <button
                        type="button"
                        onClick={handleAutoBoldAll}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#5E5CE6] px-2 py-0.5 text-[10.5px] font-semibold text-white shadow-2xs transition-opacity hover:opacity-90"
                      >
                        <Sparkles className="h-3 w-3" />
                        <span>一键全篇标粗数据</span>
                      </button>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#515154]">
                    {item.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Drawer>
  );
}
