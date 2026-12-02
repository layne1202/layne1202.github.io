import { buildResumeMarkdown } from '@/lib/exportUtils';
import { stripInlineFormatting } from '@/lib/markdown';
import { createRedactedResumeVersion } from '@/lib/writingCopilot';
import type { ResumeVersion } from '@/types/resume';

export interface LocalInterviewQuestion {
  id: string;
  category: 'research' | 'metrics' | 'tech' | 'behavioral';
  categoryLabel: string;
  sourceTitle: string;
  question: string;
  answerHint: string;
}

export type PromptPackId =
  | 'interview-deep-dive'
  | 'jd-tailoring'
  | 'academic-en'
  | 'condense-1p';

export interface PromptPackMeta {
  id: PromptPackId;
  title: string;
  badge: string;
  description: string;
}

export const PROMPT_PACKS: ReadonlyArray<PromptPackMeta> = [
  {
    id: 'interview-deep-dive',
    title: '高压技术 / 学术深挖模拟面试官',
    badge: '面试首选',
    description: '结合您的简历细节与目标 JD，生成 12 道逐层追问的硬核面试题与高分 STAR 回答框架',
  },
  {
    id: 'jd-tailoring',
    title: '对齐目标 JD · 零造假精准改写',
    badge: '定向投递',
    description: '只重排关键词与动词表达，严禁虚构经历，逐条输出改写前/后对照表',
  },
  {
    id: 'academic-en',
    title: '学术英文 CV 地道润色 (Nature / IEEE)',
    badge: '海外/科研',
    description: '消除中式英语直译，强化主动学术动词、研究贡献与方法学精准表述',
  },
  {
    id: 'condense-1p',
    title: '一页纸极限精炼（保含金量删冗余）',
    badge: '控页降噪',
    description: '保留所有核心量化数字、论文与技术关键词，将超长句压缩 25%–35%',
  },
];

export interface ByokProviderPreset {
  id: 'deepseek' | 'openai' | 'gemini' | 'custom';
  label: string;
  baseUrl: string;
  defaultModel: string;
  placeholder: string;
}

export const BYOK_PRESETS: ReadonlyArray<ByokProviderPreset> = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    placeholder: 'sk-...',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    placeholder: 'sk-proj-...',
  },
  {
    id: 'gemini',
    label: 'Gemini (OpenAI 兼容)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    placeholder: 'AIza...',
  },
  {
    id: 'custom',
    label: '自定义 OpenAI 兼容网关',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    placeholder: '输入您的 API Key',
  },
];

export interface ByokConfig {
  provider: ByokProviderPreset['id'];
  baseUrl: string;
  model: string;
  apiKey: string;
}

export const BYOK_STORAGE_KEY = 'resume-studio-byok-config';

export function loadByokConfig(): ByokConfig {
  const fallback: ByokConfig = {
    provider: 'deepseek',
    baseUrl: BYOK_PRESETS[0].baseUrl,
    model: BYOK_PRESETS[0].defaultModel,
    apiKey: '',
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(BYOK_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<ByokConfig>;
    return {
      provider: parsed.provider ?? fallback.provider,
      baseUrl: parsed.baseUrl || fallback.baseUrl,
      model: parsed.model || fallback.model,
      apiKey: parsed.apiKey || '',
    };
  } catch {
    return fallback;
  }
}

export function saveByokConfig(config: ByokConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(BYOK_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore quota errors
  }
}

export function clearByokConfig(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(BYOK_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Pure local rule-based interview deep-dive question generator (zero API cost, instant).
 * Parses the user's actual visible papers, quantified bullets, projects, and skills.
 */
export function generateLocalInterviewQuestions(
  version: ResumeVersion,
  jdText = ''
): LocalInterviewQuestion[] {
  const questions: LocalInterviewQuestion[] = [];
  let seq = 0;

  const pushQ = (
    category: LocalInterviewQuestion['category'],
    categoryLabel: string,
    sourceTitle: string,
    question: string,
    answerHint: string
  ): void => {
    seq += 1;
    questions.push({
      id: `lq_${seq}`,
      category,
      categoryLabel,
      sourceTitle,
      question,
      answerHint,
    });
  };

  const visibleSections = version.sections
    .filter((s) => s.enabled)
    .map((s) => ({ ...s, items: s.items.filter((i) => i.enabled) }))
    .filter((s) => s.items.length > 0);

  for (const sec of visibleSections) {
    for (const item of sec.items) {
      const title = item.title.trim() || sec.title;
      const bullets = item.description.map((b) => stripInlineFormatting(b).trim()).filter(Boolean);

      // 1. Publication / Paper / Patent deep-dive
      const paperLine = bullets.find((b) =>
        /(10\.\d{4,9}\/|DOI|论文|第一作者|SCI|JCR|专利|Dataset|Zenodo|Nature|Science|JGR|ESSD|IEEE|NeurIPS|ICML)/i.test(
          b
        )
      );
      if (paperLine && questions.filter((q) => q.category === 'research').length < 4) {
        const snippet = paperLine.length > 72 ? `${paperLine.slice(0, 72)}…` : paperLine;
        pushQ(
          'research',
          '科研 / 论文深挖',
          title,
          `围绕「${snippet}」这项成果，请问最核心的科学问题或方法学瓶颈是什么？与已有主流 Baseline 相比，你的关键创新点以及实验消融验证是如何设计的？`,
          '建议按「痛点缺陷 → 核心假设/方法改进 → 消融实验对比 → 物理/业务可解释性与局限性」四步作答，控制在 2 分钟内。'
        );
      }

      // 2. Quantified metric challenge
      const metricLine = bullets.find((b) =>
        /(\d+(\.\d+)?\s*(%|％|倍|ms|TB|GB|万|亿)|R²|RMSE|夏普|提升|降低|加速|精度)/i.test(b)
      );
      if (metricLine && questions.filter((q) => q.category === 'metrics').length < 4) {
        const metricMatch = metricLine.match(
          /((?:提升|降低|加速|达|至|R²|RMSE|夏普|误差)[^\s，。；,;]{0,16}\d+(?:\.\d+)?(?:\s*(?:%|％|倍|ms|秒|TB|GB))?|\d+(?:\.\d+)?\s*(?:%|％|倍|ms))/i
        );
        const metricHighlight = metricMatch ? metricMatch[0] : '量化指标';
        pushQ(
          'metrics',
          '量化成果追问',
          title,
          `在「${title}」中你提到「${metricHighlight}」，这个指标的评估基准（Baseline）和数据划分策略是什么？如何排除数据泄漏或过拟合，如果换到极端分布外（OOD）场景效果会如何变化？`,
          '准备具体的数据集规模、交叉验证方式（如时空留一/滚动窗口）、对照组数值以及你亲手排查过的一个反直觉 Case。'
        );
      }

      // 3. Project / Engineering architecture deep-dive
      if (
        (sec.type === 'project' || sec.type === 'experience') &&
        bullets.length > 0 &&
        questions.filter((q) => q.category === 'tech').length < 3
      ) {
        const techHits =
          `${title} ${item.subtitle ?? ''} ${bullets.join(' ')}`.match(
            /\b(PyTorch|Python|xarray|Dask|NetCDF|WRF|CMIP6|LightGBM|XGBoost|React|Next\.js|TypeScript|C\+\+|Docker|SQL|Linux|CUDA|RAG|Transformer)\b/gi
          ) ?? [];
        const uniqueTech = Array.from(new Set(techHits)).slice(0, 3);
        const techStr = uniqueTech.length > 0 ? uniqueTech.join(' / ') : '核心技术方案';
        pushQ(
          'tech',
          '技术原理与取舍',
          title,
          `在「${title}」项目落地过程中使用到了 ${techStr}：当时为什么选择这套技术/模型架构而不是更轻量的替代方案？遇到过最棘手的性能瓶颈或线上/计算 Bug 是怎么定位并解决的？`,
          '重点突出你的个人独立贡献比例（区别于团队工作），讲清一个具体的 Trade-off（精度 vs 速度 / 内存 vs 并行度）。'
        );
      }
    }
  }

  // 4. JD-specific or role-fit behavioral questions
  const trimmedJd = jdText.trim();
  if (trimmedJd.length > 20) {
    const jdKeywords = (trimmedJd.match(/[A-Za-z][A-Za-z0-9+#.-]{2,18}/g) ?? []).slice(0, 4);
    pushQ(
      'behavioral',
      '目标 JD 契合追问',
      '目标岗位匹配',
      `目标 JD 重点强调了 ${jdKeywords.length > 0 ? jdKeywords.join('、') : '核心岗位能力'}，结合你的过往研究与工程经历，入职后前 90 天你会如何快速切入并产出可验证的阶段性成果？`,
      '把过往最相关的 1 个项目迁移到目标团队业务场景中，讲出「第 1 个月熟悉数据与管线 → 第 2–3 个月复现并优化核心指标」的具体路线。'
    );
  }

  pushQ(
    'behavioral',
    '学术/职业动机与抗压',
    version.basics.label || version.title,
    `请用 90 秒做一次结构化自我介绍，并说明为什么现阶段选择「${version.targetRole || version.basics.label || '该方向'}」而非其他相邻赛道？`,
    '采用「核心标签（教育+主线方向）→ 2 个最硬核代表作（带数据）→ 与目标单位/岗位高度契合的动机」三段式，避免流水账。'
  );

  pushQ(
    'behavioral',
    '逆境与科研排错',
    '综合素养',
    '请分享一次实验结果长期不收敛、审稿人提出尖锐质疑，或项目临近截止突发重大问题的经历：你当时是如何重新设计实验或协调资源破局的？',
    '面试官考察的是排错方法论与情绪稳定性，重点讲清「假设排查清单 → 关键转折发现 → 后续沉淀的防复发机制」。'
  );

  return questions;
}

export function buildPromptPack(
  packId: PromptPackId,
  version: ResumeVersion,
  jdText: string,
  redact: boolean
): { systemPrompt: string; userPrompt: string; combined: string } {
  const safeVersion = redact ? createRedactedResumeVersion(version) : version;
  const resumeMd = buildResumeMarkdown(safeVersion);
  const cleanJd = jdText.trim();

  let systemPrompt = '';
  let taskInstruction = '';

  if (packId === 'interview-deep-dive') {
    systemPrompt =
      '你是一位拥有 12 年经验的顶尖科研院所评审专家与一线算法/投研面试官。请严格基于候选人提供的真实简历与目标 JD，提出尖锐、具体、层层递进的深挖问题，并给出结构化高分作答要点。';
    taskInstruction = `请基于以下候选人简历${cleanJd ? '及目标岗位 JD' : ''}，输出：
1. **3 道核心成果/论文硬核深挖题**（针对具体方法学、消融验证、物理/业务合理性追问）；
2. **4 道量化数据与技术细节压力测试题**（追问 Baseline、边界条件、性能瓶颈与 Bug 排查）；
3. **3 道岗位契合度与行为面试题**（考察科研转化、跨团队协作与抗压复盘）；
4. **2 个简历中可能引发面试官质疑的潜在薄弱点**及提前化解话术。
每道题请附带简明 STAR 回答要点。`;
  } else if (packId === 'jd-tailoring') {
    systemPrompt =
      '你是一位严苛的招聘经理兼 ATS 简历优化顾问。红线原则：绝对禁止编造不存在的经历、数字或技能，只能通过精准动词、STAR 结构重组与关键词对齐提升匹配度。';
    taskInstruction = `请将我的简历与目标岗位 JD 进行逐项对标，输出：
1. **核心缺口诊断**：JD 中高频要求但简历表述不够显性的 5–8 个关键词；
2. **逐条改写对照表（原文 → 建议改写 → 改动理由）**：挑选最值得优化的 6–8 条 bullet，保持事实完全真实，单条控制在 1–2 行并用 **加粗** 突出量化结果；
3. **模块排序建议**：针对此岗位最合理的模块先后顺序与抬头定位一句话。`;
  } else if (packId === 'academic-en') {
    systemPrompt =
      'You are a native English-speaking academic editor and faculty search committee reviewer (Nature / AGU / IEEE / NeurIPS standard). Polish the resume into crisp, idiomatic, action-verb-led Academic CV English without fabricating any facts.';
    taskInstruction = `Please translate / polish the following resume into publication-grade Academic / Research CV English:
1. Replace weak phrasing ("responsible for", "participated in") with strong domain verbs ("Architected", "Reconstructed", "Quantified", "Spearheaded", "Validated").
2. Keep every metric, journal name, DOI, and technical acronym 100% accurate.
3. Preserve Markdown **bold** on metrics/key methods and *italic* on journal names so I can paste directly back into Resume Studio.`;
  } else {
    systemPrompt =
      '你是一位顶级排版与简历精炼编辑，擅长在不损失任何核心量化成果、论文与关键技术词的前提下，将冗余表达压缩为高密度一页纸简历。';
    taskInstruction = `请帮我将以下简历正文精炼压缩约 25%–35%，以便舒适排入单页或紧凑双页 A4：
1. 严禁删减关键数字、期刊名称、专利号与核心技术栈；
2. 删除空泛修饰词（如“深入研究了”“极大地提升了”“积极参与并负责”），直接以强动作词开头；
3. 按原模块结构输出精炼后的 Markdown 列表，方便我逐条复制替换。`;
  }

  const userPrompt = [
    taskInstruction,
    '',
    '---',
    '### 我的简历内容 (Markdown)',
    resumeMd,
    ...(cleanJd ? ['', '---', '### 目标岗位 JD', cleanJd] : []),
  ].join('\n');

  const combined = `${systemPrompt}\n\n${userPrompt}`;
  return { systemPrompt, userPrompt, combined };
}

export async function runByokChatCompletion(
  config: ByokConfig,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  const baseUrl = config.baseUrl.trim().replace(/\/+$/, '');
  const apiKey = config.apiKey.trim();
  const model = config.model.trim();

  if (!baseUrl || !apiKey || !model) {
    throw new Error('请先完整填写 API Base URL、模型名称与个人 API Key');
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });

  if (!res.ok) {
    const errBody = await res.text().catch(() => '');
    throw new Error(`API 请求失败 (${res.status})：${errBody.slice(0, 180) || res.statusText}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('模型返回内容为空，请检查模型名称与配额');
  }
  return content;
}
