'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Sparkles,
  Target,
} from 'lucide-react';
import { Button, Drawer } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { ResumeVersion } from '@/types/resume';

interface JdMatchDrawerProps {
  open: boolean;
  version: ResumeVersion;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

const DOMAIN_ZH_KEYWORDS: ReadonlyArray<string> = [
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
  '机器学习',
  '深度学习',
  '时间序列',
  '特征工程',
  '时空建模',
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
  '科研',
  '论文',
  '第一作者',
  '国家奖学金',
  '数学建模',
  '英语六级',
  '期货从业',
  '投研',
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

const SAMPLE_QUANT_JD = `岗位职责：
1. 负责商品期货 CTA 策略研发，开展量价、期限结构与订单簿微结构多因子挖掘与回测验证；
2. 熟练使用 Python（NumPy / Pandas / Polars / LightGBM / PyTorch），熟悉 C++ 或 Cython 加速回测引擎；
3. 具备时间序列建模、特征工程、组合优化（CVXPY）与滑点/换手率风控经验；
4. 具备扎实数学统计功底，熟悉 Linux 与 SQL，拥有期货从业资格或顶级竞赛/论文成果优先。`;

const SAMPLE_FULLSTACK_JD = `岗位职责：
1. 负责 AI 数据分析平台与可视化工作台的前后端研发，精通 TypeScript / React / Next.js / Tailwind CSS；
2. 熟悉 Python / FastAPI / PostgreSQL / Docker，有 RAG 混合检索与大模型应用落地经验；
3. 关注前端性能优化（虚拟滚动、WebWorker）、严格类型校验（Zod）与高可维护架构设计；
4. 具备良好的工程规范与团队协作能力。`;

function extractJdKeywords(jdText: string): string[] {
  const found = new Map<string, string>(); // normalized lower -> display

  // 1. Technical / English tokens (including C++, Next.js, CI/CD, CET-6, etc.)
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

  // 2. Curated Chinese professional/domain keywords present in JD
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

  // 1. Contact completeness
  const hasCoreContact = Boolean(
    version.basics.name.trim() && version.basics.phone.trim() && version.basics.email.trim()
  );
  checks.push({
    id: 'contact',
    label: '核心联系方式完整度',
    status: hasCoreContact ? 'pass' : 'warn',
    detail: hasCoreContact
      ? '姓名、电话与电子邮箱均已完整填写'
      : '建议补全姓名、联系电话与电子邮箱，便于 HR 随时邀约',
  });

  // Collect active bullets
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

  // 2. Quantified STAR metrics ratio
  const quantifiedCount = activeBullets.filter((b) =>
    /(\d+(\.\d+)?\s*(%|％|倍|万|亿|ms|秒|天|篇|项|个|名|分)|Top\s*\d+|GPA|IF=|一等奖|二等奖|银牌|金牌)/i.test(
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
            quantRatio >= 50 ? '说服力优秀' : '建议补充更多百分比、耗时/规模或排名数据'
          }`,
  });

  // 3. Visual bold anchors
  const boldCount = activeBullets.filter((b) => /\*\*[^*]+\*\*/.test(b)).length;
  checks.push({
    id: 'bold',
    label: '重点加粗视觉锚点',
    status: boldCount >= Math.max(2, Math.floor(activeBullets.length * 0.35)) ? 'pass' : 'warn',
    detail:
      boldCount > 0
        ? `已有 ${boldCount} 条分点使用 **加粗** 突出核心指标，利于 HR 5 秒快速扫读`
        : '建议用 Ctrl+B 加粗最关键的技术栈与量化结果，强化第一眼记忆点',
  });

  // 4. Concise bullet length check
  const overlyLongCount = activeBullets.filter((b) => b.replace(/\*\*/g, '').length > 98).length;
  checks.push({
    id: 'concise',
    label: '单条描述精炼度',
    status: overlyLongCount === 0 ? 'pass' : 'warn',
    detail:
      overlyLongCount === 0
        ? '全部分点长度均控制在 1–2 行黄金阅读区间内'
        : `有 ${overlyLongCount} 条分点超过 98 字，建议拆分为两条或精简修饰词`,
  });

  // 5. Photo status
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
  onNotify,
}: JdMatchDrawerProps): React.ReactElement {
  const [jdText, setJdText] = useState<string>('');
  const [tab, setTab] = useState<'jd' | 'health'>('jd');

  const corpus = useMemo(() => buildResumeSearchCorpus(version), [version]);
  const healthChecks = useMemo(() => evaluateResumeHealth(version), [version]);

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
        {/* Sub-Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('jd')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition-all',
              tab === 'jd'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <Target className="h-3.5 w-3.5" />
            JD 关键词匹配
          </button>
          <button
            type="button"
            onClick={() => setTab('health')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition-all',
              tab === 'health'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            专业度体检 ({passCount}/{healthChecks.length})
          </button>
        </div>

        {tab === 'jd' ? (
          <div className="space-y-4">
            {/* Quick Sample Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">粘贴目标岗位描述 (JD)</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setJdText(SAMPLE_QUANT_JD)}
                  className="cursor-pointer rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-700 hover:bg-blue-100"
                >
                  试一试：量化岗 JD
                </button>
                <button
                  type="button"
                  onClick={() => setJdText(SAMPLE_FULLSTACK_JD)}
                  className="cursor-pointer rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 hover:bg-emerald-100"
                >
                  试一试：AI 全栈 JD
                </button>
              </div>
            </div>

            <textarea
              rows={5}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="将目标公司的岗位要求（任职资格 / 技能要求）粘贴到这里，立即诊断当前版本的关键词命中率..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />

            {jdAnalysis.keywords.length > 0 ? (
              <div className="space-y-4">
                {/* Score Banner */}
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500">当前版本 JD 关键词匹配率</p>
                    <p className="mt-0.5 text-lg font-bold text-slate-950">
                      {jdAnalysis.score}%{' '}
                      <span className="text-xs font-normal text-slate-500">
                        （命中 {jdAnalysis.matched.length} / {jdAnalysis.keywords.length} 个核心词）
                      </span>
                    </p>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-1 text-[11px] font-semibold',
                      jdAnalysis.score >= 70
                        ? 'bg-emerald-100 text-emerald-800'
                        : jdAnalysis.score >= 45
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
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
                  <p className="mb-2 flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    已命中关键词 ({jdAnalysis.matched.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {jdAnalysis.matched.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800"
                      >
                        {kw}
                      </span>
                    ))}
                    {jdAnalysis.matched.length === 0 && (
                      <span className="text-[11px] text-slate-400">暂未命中 JD 中的关键词</span>
                    )}
                  </div>
                </div>

                {/* Missing Keywords (Clickable to Copy) */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 font-semibold text-amber-800">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                    建议补充或开启的关键词 ({jdAnalysis.missing.length})
                    <span className="font-normal text-[10px] text-slate-400">（点击可复制）</span>
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {jdAnalysis.missing.map((kw) => (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => void handleCopyKeyword(kw)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-900 transition-colors hover:bg-amber-100"
                      >
                        <span>{kw}</span>
                        <Copy className="h-2.5 w-2.5 opacity-60" />
                      </button>
                    ))}
                    {jdAnalysis.missing.length === 0 && (
                      <span className="text-[11px] text-emerald-600">
                        太棒了！JD 提取的核心技能词已全部覆盖。
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-8 text-center text-slate-400">
                <Target className="mx-auto mb-2 h-6 w-6 opacity-45" />
                <p className="text-xs font-medium text-slate-500">粘贴任意公司招聘 JD 开始分析</p>
                <p className="mt-1 text-[11px]">支持中英文混合技能词提取与实时对比</p>
              </div>
            )}

            {jdText && (
              <div className="flex justify-end">
                <Button variant="ghost" size="xs" onClick={() => setJdText('')}>
                  清空 JD 文本
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {healthChecks.map((item) => (
              <div
                key={item.id}
                className={cn(
                  'flex items-start gap-2.5 rounded-xl border p-3',
                  item.status === 'pass'
                    ? 'border-emerald-200/80 bg-emerald-50/40'
                    : 'border-amber-200 bg-amber-50/60'
                )}
              >
                {item.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                )}
                <div>
                  <p className="font-semibold text-slate-900">{item.label}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-slate-600">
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
