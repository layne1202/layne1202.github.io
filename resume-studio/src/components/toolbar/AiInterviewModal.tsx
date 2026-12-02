'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  KeyRound,
  Loader2,
  MessageSquareQuote,
  Play,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/primitives';
import {
  buildPromptPack,
  BYOK_PRESETS,
  clearByokConfig,
  generateLocalInterviewQuestions,
  loadByokConfig,
  PROMPT_PACKS,
  runByokChatCompletion,
  saveByokConfig,
  type ByokConfig,
  type PromptPackId,
} from '@/lib/aiCopilot';
import { cn } from '@/lib/utils';
import type { ResumeVersion } from '@/types/resume';

interface AiInterviewModalProps {
  open: boolean;
  onClose: () => void;
  version: ResumeVersion;
  initialJdText?: string;
  onNotify?: (message: string) => void;
}

type ModalTab = 'local-questions' | 'prompt-packs' | 'byok-live';

export function AiInterviewModal({
  open,
  onClose,
  version,
  initialJdText = '',
  onNotify,
}: AiInterviewModalProps): React.ReactElement | null {
  const [tab, setTab] = useState<ModalTab>('local-questions');
  const [jdText, setJdText] = useState<string>(initialJdText);
  const [selectedPack, setSelectedPack] = useState<PromptPackId>('interview-deep-dive');
  const [redactBeforeAi, setRedactBeforeAi] = useState<boolean>(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // BYOK state (local-only in browser localStorage)
  const [byok, setByok] = useState<ByokConfig>(() => loadByokConfig());
  const [runningAi, setRunningAi] = useState<boolean>(false);
  const [aiOutput, setAiOutput] = useState<string>('');
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    if (open && initialJdText) {
      setJdText(initialJdText);
    }
  }, [open, initialJdText]);

  const localQuestions = useMemo(
    () => (open ? generateLocalInterviewQuestions(version, jdText) : []),
    [open, version, jdText]
  );

  const activePrompt = useMemo(
    () => (open ? buildPromptPack(selectedPack, version, jdText, redactBeforeAi) : null),
    [open, selectedPack, version, jdText, redactBeforeAi]
  );

  if (!open) return null;

  const copyToClipboard = async (key: string, text: string, label: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onNotify?.(`已复制「${label}」`);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      onNotify?.('剪贴板受限，请手动选中复制');
    }
  };

  const handleSaveByok = (next: ByokConfig): void => {
    setByok(next);
    saveByokConfig(next);
  };

  const handleRunByok = async (): Promise<void> => {
    if (!activePrompt) return;
    setRunningAi(true);
    setAiError(null);
    saveByokConfig(byok);
    try {
      const output = await runByokChatCompletion(
        byok,
        activePrompt.systemPrompt,
        activePrompt.userPrompt
      );
      setAiOutput(output);
      onNotify?.('AI 深度分析已生成');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : '调用模型接口失败');
    } finally {
      setRunningAi(false);
    }
  };

  const categoryColor: Record<string, string> = {
    research: 'bg-[#5E5CE6]/12 text-[#4338CA]',
    metrics: 'bg-[#0071E3]/12 text-[#0071E3]',
    tech: 'bg-[#10B981]/12 text-[#047857]',
    behavioral: 'bg-[#FF9F0A]/15 text-[#B25000]',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/32 p-3 backdrop-blur-[6px] sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="智能面试深挖题与外部 AI 协同工作台"
        data-testid="ai-interview-modal"
        className="animate-mac-pop flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-[22px] border border-black/[0.08] bg-white shadow-[0_32px_90px_-24px_rgba(15,23,42,0.42)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FBFBFD] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#5E5CE6] to-[#0071E3] text-white shadow-xs">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                智能面试深挖 & AI 协同工作台
              </h2>
              <p className="text-[11px] text-[#86868B]">
                零成本本地题库 + 脱敏高精度提示词包 + 可选自带 API Key（Key 仅存本地浏览器，永不上传云端）
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭 AI 面试弹窗"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#86868B] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="border-b border-black/[0.06] bg-white px-5 py-2.5">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.05] p-1">
            {(
              [
                {
                  id: 'local-questions',
                  label: `简历定制深挖题 (${localQuestions.length})`,
                  icon: MessageSquareQuote,
                },
                { id: 'prompt-packs', label: '零成本 AI 提示词包', icon: Copy },
                { id: 'byok-live', label: '自带 Key 实时调用', icon: KeyRound },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all',
                    active
                      ? 'bg-white text-[#0071E3] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="workbench-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          {/* Shared Optional JD Context Box */}
          <div className="rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#515154]">
                目标岗位 JD 上下文（选填，填后自动融入深挖题与 AI 提示词）
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-[#0071E3] select-none">
                <input
                  type="checkbox"
                  checked={redactBeforeAi}
                  onChange={(e) => setRedactBeforeAi(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#0071E3]"
                />
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>发给外部 AI 前自动脱敏手机/邮箱</span>
              </label>
            </div>
            <textarea
              rows={2}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="可选：粘贴目标课题组 / 公司 JD，让面试题与改写建议更具针对性..."
              className="w-full rounded-xl border border-black/[0.08] bg-white px-2.5 py-1.5 text-xs text-[#1D1D1F] placeholder:text-[#AEAEB2] focus:border-[#0071E3] focus:outline-none"
            />
          </div>

          {tab === 'local-questions' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-[11.5px] text-[#6E6E73]">
                  已基于「<strong className="text-[#1D1D1F]">{version.title}</strong>」中的论文、量化成果与核心项目实时生成：
                </p>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    const text = localQuestions
                      .map(
                        (q, i) =>
                          `${i + 1}. [${q.categoryLabel} · ${q.sourceTitle}]\n问题：${q.question}\n思路：${q.answerHint}`
                      )
                      .join('\n\n');
                    void copyToClipboard('all-local-q', text, '全部面试深挖题与思路');
                  }}
                >
                  {copiedKey === 'all-local-q' ? (
                    <Check className="h-3 w-3 text-[#248A3D]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  复制全部题单
                </Button>
              </div>

              {localQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  data-testid={`local-question-${idx}`}
                  className="rounded-2xl border border-black/[0.08] bg-white p-3.5 transition-colors hover:border-black/[0.15]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-[#0071E3]">
                        Q{idx + 1}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                          categoryColor[q.category]
                        )}
                      >
                        {q.categoryLabel}
                      </span>
                      <span className="max-w-[240px] truncate text-[10.5px] text-[#86868B]">
                        来源：{q.sourceTitle}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyToClipboard(q.id, `${q.question}\n回答要点：${q.answerHint}`, `第 ${idx + 1} 题`)
                      }
                      className="cursor-pointer rounded-md p-1 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                      title="复制此题"
                    >
                      {copiedKey === q.id ? (
                        <Check className="h-3.5 w-3.5 text-[#248A3D]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                  <p className="mt-2 text-[12.5px] leading-relaxed font-medium text-[#1D1D1F]">
                    {q.question}
                  </p>
                  <p className="mt-2 rounded-xl bg-[#F5F5F7] px-3 py-2 text-[11px] leading-relaxed text-[#515154]">
                    <strong className="text-[#1D1D1F]">高分应答锚点：</strong>
                    {q.answerHint}
                  </p>
                </div>
              ))}
            </div>
          )}

          {tab === 'prompt-packs' && activePrompt && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {PROMPT_PACKS.map((pack) => {
                  const active = selectedPack === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => setSelectedPack(pack.id)}
                      className={cn(
                        'flex cursor-pointer flex-col items-start gap-1 rounded-2xl border p-3 text-left transition-all',
                        active
                          ? 'border-[#0071E3] bg-[#0071E3]/[0.05] ring-1 ring-[#0071E3]/20'
                          : 'border-black/[0.08] bg-white hover:border-black/[0.16]'
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="font-semibold text-[#1D1D1F]">{pack.title}</span>
                        <span className="rounded-full bg-[#0071E3]/10 px-2 py-0.5 text-[10px] font-medium text-[#0071E3]">
                          {pack.badge}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-[#6E6E73]">{pack.description}</p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1D1D1F]">
                    已封装的完整提示词（含当前简历 Markdown{redactBeforeAi ? ' · 已隐私脱敏' : ''}）
                  </span>
                  <Button
                    variant="primary"
                    size="xs"
                    data-testid="btn-copy-prompt-pack"
                    onClick={() =>
                      void copyToClipboard(
                        'pack-full',
                        activePrompt.combined,
                        PROMPT_PACKS.find((p) => p.id === selectedPack)?.title || 'AI 提示词包'
                      )
                    }
                  >
                    {copiedKey === 'pack-full' ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    一键复制粘贴至 DeepSeek / ChatGPT / Claude
                  </Button>
                </div>
                <pre className="workbench-scroll max-h-60 overflow-y-auto whitespace-pre-wrap rounded-xl border border-black/[0.06] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#424245]">
                  {activePrompt.combined}
                </pre>
              </div>
            </div>
          )}

          {tab === 'byok-live' && (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-[#0071E3]/20 bg-[#0071E3]/[0.04] p-3 text-[11px] leading-relaxed text-[#005BB5]">
                <strong>安全隐私承诺：</strong>API Key 仅保存在当前浏览器的{' '}
                <code className="rounded bg-white/80 px-1">localStorage</code>，由浏览器直接请求您指定的模型接口，绝不经过或存储于站点服务器与云端工作区。
              </div>

              {/* Provider Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                {BYOK_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      handleSaveByok({
                        ...byok,
                        provider: preset.id,
                        baseUrl: preset.baseUrl,
                        model: preset.defaultModel,
                      })
                    }
                    className={cn(
                      'cursor-pointer rounded-full px-3 py-1 text-[11px] font-medium transition-colors',
                      byok.provider === preset.id
                        ? 'bg-[#0071E3] text-white'
                        : 'bg-black/[0.05] text-[#515154] hover:bg-black/[0.1]'
                    )}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                    OpenAI 兼容接口 Base URL
                  </span>
                  <input
                    value={byok.baseUrl}
                    onChange={(e) => handleSaveByok({ ...byok, baseUrl: e.target.value })}
                    className="h-8.5 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                    模型名称 (Model)
                  </span>
                  <input
                    value={byok.model}
                    onChange={(e) => handleSaveByok({ ...byok, model: e.target.value })}
                    className="h-8.5 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex items-end gap-2">
                <label className="block flex-1">
                  <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                    个人 API Key（仅存本机）
                  </span>
                  <input
                    type="password"
                    autoComplete="off"
                    value={byok.apiKey}
                    onChange={(e) => handleSaveByok({ ...byok, apiKey: e.target.value })}
                    placeholder={
                      BYOK_PRESETS.find((p) => p.id === byok.provider)?.placeholder ?? 'sk-...'
                    }
                    className="h-8.5 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </label>
                {byok.apiKey && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      clearByokConfig();
                      setByok({ ...byok, apiKey: '' });
                      onNotify?.('已清除本机保存的 API Key');
                    }}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#D70015]" />
                    清除 Key
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.07] bg-[#FBFBFD] p-3">
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-[#0071E3]" />
                  <select
                    value={selectedPack}
                    onChange={(e) => setSelectedPack(e.target.value as PromptPackId)}
                    className="h-8 rounded-lg border border-black/[0.1] bg-white px-2 text-xs text-[#1D1D1F]"
                  >
                    {PROMPT_PACKS.map((p) => (
                      <option key={p.id} value={p.id}>
                        任务：{p.title}
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  variant="primary"
                  size="xs"
                  disabled={runningAi || !byok.apiKey.trim()}
                  onClick={() => void handleRunByok()}
                >
                  {runningAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  {runningAi ? '模型深度分析中…' : '立即运行 AI 分析'}
                </Button>
              </div>

              {aiError && (
                <div className="rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-3.5 py-2.5 text-xs text-[#D70015]">
                  {aiError}
                </div>
              )}

              {aiOutput && (
                <div className="space-y-2 rounded-2xl border border-[#34C759]/25 bg-[#FBFBFD] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#1D1D1F]">AI 生成结果</span>
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => void copyToClipboard('ai-out', aiOutput, 'AI 分析结果')}
                    >
                      {copiedKey === 'ai-out' ? (
                        <Check className="h-3 w-3 text-[#248A3D]" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      复制全文
                    </Button>
                  </div>
                  <pre className="workbench-scroll max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl bg-white p-3 font-sans text-xs leading-relaxed text-[#1D1D1F]">
                    {aiOutput}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
