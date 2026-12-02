'use client';

import React, { useMemo, useState } from 'react';
import { BookOpenCheck, Check, Copy, FileText, Sparkles } from 'lucide-react';
import { Button, Modal, Switch } from '@/components/ui/primitives';
import { stripInlineFormatting } from '@/lib/markdown';
import { cn } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type { ResumeVersion } from '@/types/resume';

interface CoverLetterModalProps {
  open: boolean;
  version: ResumeVersion;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

type CoverPresetKind = 'institute' | 'quant' | 'tech' | 'english';

function getTopEducationSchool(version: ResumeVersion): string | null {
  const eduSec = version.sections.find((s) => s.type === 'education' && s.enabled);
  const topEdu = eduSec?.items.find((i) => i.enabled && i.title.trim());
  if (!topEdu) return null;
  const candidate = topEdu.title.split(/[·|｜\s-]/)[0]?.trim() || '';
  if (/(大学|学院|研究院|科学|University|Institute|College|School)/i.test(candidate)) {
    return candidate;
  }
  return null;
}

function buildTemplateLetter(
  kind: CoverPresetKind,
  version: ResumeVersion
): { title: string; salutation: string; content: string; signOff: string } {
  const name = version.basics.name.trim() || '申请人';
  const company = version.targetCompany?.trim() || (kind === 'english' ? 'the Search Committee' : '贵单位');
  const role = version.targetRole?.trim() || (kind === 'english' ? 'Postdoctoral / Research Position' : '目标岗位');
  const school = getTopEducationSchool(version);
  const introIdentity = school ? `我是来自${school}的${name}` : `我是${name}`;

  if (kind === 'institute') {
    return {
      title: '自荐信 · 科研院所申请',
      salutation: `尊敬的${company}评审专家与招聘老师：`,
      content: `您好！${introIdentity}，非常荣幸向${company}申请**${role}**。攻读学位期间，我围绕多源数据融合、数值模拟与物理约束机器学习开展了系统研究，以第一作者在 **SCI 一区 TOP 期刊**发表论文并获得发明专利，具备扎实的数理基础、独立课题设计与高性能计算工程能力。\n\n在参与国家级重点科研项目及业务实践期间，我主导构建了高分辨率三维时空重建框架与自动化质控评测管线，兼具严谨的学术创新力与面向国家/行业需求的技术落地经验。我十分仰慕贵单位在相关领域的深厚积淀与科研平台，期盼能加入团队持续产出高质量学术与应用成果。\n\n随信附上我的详细个人履历，衷心感谢您在百忙之中拨冗审阅，期待有机会与您进一步汇报交流！`,
      signOff: `此致\n敬礼！\n${name}`,
    };
  }

  if (kind === 'english') {
    const enName = /^[A-Za-z\s.-]+$/.test(name) ? name : 'Applicant';
    return {
      title: 'Cover Letter',
      salutation: `Dear ${company},`,
      content: `I am writing to express my strong interest in the **${role}** position. Building on rigorous doctoral training in quantitative modeling, spatio-temporal data assimilation, and physics-informed machine learning, I have published first-author work in **top-tier peer-reviewed journals** and developed reproducible high-performance computing pipelines for large-scale scientific datasets.\n\nAcross both academic grants and applied research collaborations, I have consistently bridged theoretical rigor with scalable implementation—improving out-of-sample predictive accuracy while reducing end-to-end processing latency. I deeply admire your group's impactful contributions and would welcome the opportunity to contribute my research skills and collaborative spirit to your ongoing initiatives.\n\nThank you very much for considering my application. My curriculum vitae is attached for your review, and I look forward to the possibility of discussing my background further.`,
      signOff: `Sincerely,\n${enName}`,
    };
  }

  if (kind === 'tech') {
    return {
      title: '自荐信',
      salutation: `尊敬的${company}招聘负责人：`,
      content: `您好！我是${name}，十分关注${company}的**${role}**招聘机会。我具备扎实的算法建模功底与**全栈工程落地能力**，熟练掌握 Python / PyTorch 与现代 Web 数据平台工程实践，注重代码质量与系统性能。\n\n在过往科研与项目实践中，我坚持以量化指标为导向推动模型精度与流水线效率双提升，能够快速拆解复杂问题并高质量交付。我非常认同${company}的工程师文化与技术追求，希望能尽快融入团队贡献价值。\n\n随信附上我的个人简历，期待您的面试邀约，感谢审阅！`,
      signOff: `此致\n敬礼！\n${name}`,
    };
  }

  return {
    title: '自荐信',
    salutation: `尊敬的${company}招聘负责人：`,
    content: `您好！我是${name}，非常期待应聘${company}的**${role}**。我兼具扎实数理统计背景与**多因子量化建模 / 行业深度研究**实践经验，熟练使用 Python、机器学习与大规模时序数据分析工具。\n\n过往研究中，我独立搭建了自动化数据处理、因子验证与风险评估流程，在严谨控制过拟合与回撤的前提下显著提升策略与研判表现。我对投研与量化分析充满长期热情，期盼能依托${company}的专业平台持续深耕。\n\n随信附上个人简历，感谢您在百忙之中拨冗阅读，期待您的回复！`,
    signOff: `此致\n敬礼！\n${name}`,
  };
}

export function CoverLetterModal({
  open,
  version,
  onClose,
  onNotify,
}: CoverLetterModalProps): React.ReactElement {
  const updateTitleBar = useResumeStore((s) => s.updateTitleBar);
  const updateCoverLetter = useResumeStore((s) => s.updateCoverLetter);

  const [tab, setTab] = useState<'cover-letter' | 'title-bar'>('cover-letter');
  const [copied, setCopied] = useState<boolean>(false);

  const titleBar = version.titleBar ?? {
    enabled: false,
    title: '个人简历',
    slogan: 'PERSONAL RESUME',
  };

  const coverLetter = version.coverLetter ?? {
    enabled: false,
    title: '自荐信',
    salutation: `尊敬的${version.targetCompany?.trim() || '贵单位'}招聘负责人：`,
    content: '',
    signOff: `此致\n敬礼！\n${version.basics.name || '申请人'}`,
  };

  const charCount = useMemo(
    () => stripInlineFormatting(coverLetter.content).replace(/\s+/g, '').length,
    [coverLetter.content]
  );

  const handleApplyPreset = (kind: CoverPresetKind, label: string): void => {
    const preset = buildTemplateLetter(kind, version);
    updateCoverLetter({
      enabled: true,
      ...preset,
    });
    onNotify?.(`已套用「${label}」并开启自荐信页`);
  };

  const handleCopyPlainLetter = async (): Promise<void> => {
    const plainBody = [
      coverLetter.salutation.trim(),
      stripInlineFormatting(coverLetter.content).trim(),
      coverLetter.signOff.trim(),
    ]
      .filter(Boolean)
      .join('\n\n');
    if (!plainBody) {
      onNotify?.('请先填写自荐信正文后再复制');
      return;
    }
    try {
      await navigator.clipboard.writeText(plainBody);
      setCopied(true);
      onNotify?.('已复制自荐信纯文本（已去除 Markdown 符号，可直接粘贴至邮件正文）');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify?.('剪贴板访问受限，请手动选择复制');
    }
  };

  const inputClass =
    'h-9 w-full rounded-[9px] border border-black/[0.09] bg-black/[0.025] px-3 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="简历标题条与自荐信设置（当前版本独立保存）"
      description="按投递版本独立配置顶部标题条与 A4 独立自荐信首页；导出 PDF / Word 时自动智能分页"
      maxWidthClassName="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {/* Apple Segmented Control */}
        <div className="grid grid-cols-2 gap-0.5 rounded-[11px] bg-black/[0.055] p-1">
          <button
            type="button"
            onClick={() => setTab('cover-letter')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 font-medium transition-all duration-150',
              tab === 'cover-letter'
                ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            )}
          >
            <BookOpenCheck className="h-3.5 w-3.5 text-[#0071E3]" />
            <span>自荐信（独立 A4 页）</span>
            {coverLetter.enabled && <span className="h-2 w-2 rounded-full bg-[#34C759]" />}
          </button>
          <button
            type="button"
            onClick={() => setTab('title-bar')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1.5 rounded-[8px] py-1.5 font-medium transition-all duration-150',
              tab === 'title-bar'
                ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.12)]'
                : 'text-[#6E6E73] hover:text-[#1D1D1F]'
            )}
          >
            <FileText className="h-3.5 w-3.5 text-[#5E5CE6]" />
            <span>简历顶部标题条 / Slogan</span>
            {titleBar.enabled && <span className="h-2 w-2 rounded-full bg-[#34C759]" />}
          </button>
        </div>

        {tab === 'cover-letter' ? (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/85 px-4 py-3">
              <div>
                <p className="font-semibold text-[#1D1D1F]">开启独立 A4 自荐信页</p>
                <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                  开启后将渲染在简历正文上方，导出 PDF / Word 时自动分页置于第 1 页
                </p>
              </div>
              <Switch
                checked={coverLetter.enabled}
                onCheckedChange={(checked) => {
                  if (checked && !coverLetter.content.trim()) {
                    const preset = buildTemplateLetter('institute', version);
                    updateCoverLetter({ enabled: true, ...preset });
                  } else {
                    updateCoverLetter({ enabled: checked });
                  }
                }}
                ariaLabel="切换是否开启自荐信"
                size="md"
              />
            </div>

            {/* 4 Curated Scene Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6E73]">
                <Sparkles className="h-3 w-3 text-[#0071E3]" />
                一键套用场景模板：
              </span>
              {(
                [
                  { id: 'institute', label: '科研院所 / 博士后', accent: 'border-[#5E5CE6]/25 bg-[#5E5CE6]/[0.08] text-[#4338CA] hover:bg-[#5E5CE6]/[0.15]' },
                  { id: 'quant', label: '量化 / 气候金融', accent: 'border-[#0071E3]/25 bg-[#0071E3]/[0.08] text-[#0071E3] hover:bg-[#0071E3]/[0.15]' },
                  { id: 'tech', label: '算法 / 科技研发', accent: 'border-[#34C759]/30 bg-[#34C759]/[0.09] text-[#1D7A36] hover:bg-[#34C759]/[0.16]' },
                  { id: 'english', label: 'English Cover Letter', accent: 'border-black/[0.1] bg-black/[0.04] text-[#1D1D1F] hover:bg-black/[0.08]' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleApplyPreset(p.id, p.label)}
                  className={cn(
                    'cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors',
                    p.accent
                  )}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">信件标题</span>
                <input
                  value={coverLetter.title}
                  onChange={(e) => updateCoverLetter({ title: e.target.value })}
                  placeholder="自荐信 / Cover Letter"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">收件称呼</span>
                <input
                  value={coverLetter.salutation}
                  onChange={(e) => updateCoverLetter({ salutation: e.target.value })}
                  placeholder="尊敬的评审专家 / 招聘负责人："
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block">
              <div className="mb-1 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-[#6E6E73]">
                  自荐信正文（空行分段，支持 **重点加粗**）
                </span>
                <span className="font-mono text-[10.5px] text-[#86868B]">
                  约 {charCount} 字{charCount > 480 ? '（建议控制在 350–450 字单页最佳）' : ''}
                </span>
              </div>
              <textarea
                rows={7}
                value={coverLetter.content}
                onChange={(e) => updateCoverLetter({ content: e.target.value })}
                placeholder="结合目标单位与岗位需求，用 2–3 段清晰阐述核心研究/项目成果与岗位匹配度..."
                className="w-full resize-y rounded-xl border border-black/[0.09] bg-black/[0.025] p-3 text-xs leading-relaxed text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">结尾落款</span>
              <textarea
                rows={3}
                value={coverLetter.signOff}
                onChange={(e) => updateCoverLetter({ signOff: e.target.value })}
                placeholder={`此致\n敬礼！\n${version.basics.name || '申请人'}`}
                className="w-full rounded-xl border border-black/[0.09] bg-black/[0.025] p-2.5 text-xs leading-relaxed text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:bg-white focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/85 px-4 py-3">
              <div>
                <p className="font-semibold text-[#1D1D1F]">开启简历顶部装饰标题条</p>
                <p className="mt-0.5 text-[11px] text-[#6E6E73]">
                  在简历页首展示主题色主标题与 Slogan（自动随当前主题色联动）
                </p>
              </div>
              <Switch
                checked={titleBar.enabled}
                onCheckedChange={(checked) => updateTitleBar({ enabled: checked })}
                ariaLabel="切换简历顶部标题条"
                size="md"
              />
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">简历主标题</span>
              <input
                value={titleBar.title}
                onChange={(e) => updateTitleBar({ title: e.target.value })}
                placeholder="如：个人简历 / CURRICULUM VITAE"
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                右侧副标题 / Slogan（选填）
              </span>
              <input
                value={titleBar.slogan ?? ''}
                onChange={(e) => updateTitleBar({ slogan: e.target.value })}
                placeholder="如：PERSONAL RESUME · 科研探索与工程落地"
                className={inputClass}
              />
            </label>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-3">
          {tab === 'cover-letter' ? (
            <Button variant="outline" size="xs" onClick={() => void handleCopyPlainLetter()}>
              {copied ? <Check className="h-3 w-3 text-[#248A3D]" /> : <Copy className="h-3 w-3" />}
              {copied ? '已复制纯文本' : '一键复制自荐信全文（发邮件用）'}
            </Button>
          ) : (
            <span className="text-[11px] text-[#86868B]">修改即时生效，无需手动保存</span>
          )}
          <Button variant="primary" size="sm" onClick={onClose}>
            完成并返回预览
          </Button>
        </div>
      </div>
    </Modal>
  );
}
