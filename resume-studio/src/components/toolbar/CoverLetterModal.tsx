'use client';

import React, { useState } from 'react';
import { BookOpenCheck, FileText, Sparkles } from 'lucide-react';
import { Button, Modal, Switch } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type { ResumeVersion } from '@/types/resume';

interface CoverLetterModalProps {
  open: boolean;
  version: ResumeVersion;
  onClose: () => void;
  onNotify?: (message: string) => void;
}

function buildTemplateLetter(
  kind: 'quant' | 'research' | 'tech',
  version: ResumeVersion
): { title: string; salutation: string; content: string; signOff: string } {
  const name = version.basics.name.trim() || '申请人';
  const company = version.targetCompany?.trim() || '贵司';
  const role = version.targetRole?.trim() || '目标岗位';

  if (kind === 'research') {
    return {
      title: '自荐信 · 科研申请',
      salutation: `尊敬的${company}招生与评审老师：`,
      content: `您好！我是${name}，非常荣幸向${company}申请**${role}**。硕士期间我长期聚焦大规模时空机器学习与不确定性量化研究，以第一作者在 **SCI 一区 Top 期刊**发表论文，具备扎实的数理推导、实验设计与可复现科研工程能力。\n\n在过往课题实践中，我独立主导了多源观测数据融合与物理先验约束集成模型开发，并搭建了课题组 Linux GPU 自动化评测流水线。我非常仰慕贵课题组在前沿交叉领域的学术积淀，期待能加入团队持续产出高水平研究成果。\n\n随信附上我的详细学术履历，衷心感谢您在百忙之中审阅，期待有机会与您进一步交流！`,
      signOff: `此致\n敬礼！\n${name}`,
    };
  }

  if (kind === 'tech') {
    return {
      title: '自荐信',
      salutation: `尊敬的${company}招聘负责人：`,
      content: `您好！我是${name}，十分关注${company}的**${role}**招聘机会。我具备扎实的数据科学背景与**全栈工程落地能力**，熟练掌握 TypeScript / React / Next.js 与 Python / FastAPI 技术栈，并有 RAG 混合检索与高交互数据平台重构经验。\n\n在过往实习与开源项目中，我注重以业务指标为导向推进性能优化与工程质量提升，曾将核心工作台首屏渲染耗时降低 **58%**、检索问答准确率提升至 **91%**。我非常认同${company}的工程师文化与产品追求，希望能快速融入团队贡献价值。\n\n随信附上我的个人简历，随时期待您的面试邀约，感谢审阅！`,
      signOff: `此致\n敬礼！\n${name}`,
    };
  }

  return {
    title: '自荐信',
    salutation: `尊敬的${company}招聘负责人：`,
    content: `您好！我是${name}，非常期待应聘${company}的**${role}**。我拥有数学本科与数据科学硕士复合背景，具备头部机构 **CTA 多因子研究**与**高频数据回测工程**实战经验。\n\n过往研究中，我熟练运用 Python / Polars / Cython 与 LightGBM 构建因子挖掘与动态加权组合框架，显著提升策略样本外夏普比率并严控换手成本与回撤风险。我对二级市场与量化投研充满长期热情，期盼能依托${company}的专业平台持续深耕。\n\n随信附上个人简历，感谢您在百忙之中拨冗阅读，期待您的回复！`,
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

  const titleBar = version.titleBar ?? {
    enabled: false,
    title: '个人简历',
    slogan: 'PERSONAL RESUME',
  };

  const coverLetter = version.coverLetter ?? {
    enabled: false,
    title: '自荐信',
    salutation: `尊敬的${version.targetCompany?.trim() || '贵司'}招聘负责人：`,
    content: '',
    signOff: `此致\n敬礼！\n${version.basics.name || '求职者'}`,
  };

  const handleApplyPreset = (kind: 'quant' | 'research' | 'tech', label: string): void => {
    const preset = buildTemplateLetter(kind, version);
    updateCoverLetter({
      enabled: true,
      ...preset,
    });
    onNotify?.(`已套用「${label}」并开启自荐信页`);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="简历标题条与自荐信设置（当前版本独立保存）"
      description="仿英才「标题/封面」与「自荐信」功能，免登录免费使用；开启自荐信后将在打印 PDF 时自动作为独立首页"
      maxWidthClassName="max-w-2xl"
    >
      <div className="space-y-4 text-xs">
        {/* Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setTab('cover-letter')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition-all',
              tab === 'cover-letter'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <BookOpenCheck className="h-3.5 w-3.5" />
            <span>自荐信（独立 A4 页）</span>
            {coverLetter.enabled && (
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab('title-bar')}
            className={cn(
              'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 font-semibold transition-all',
              tab === 'title-bar'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            )}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>简历顶部标题条 / Slogan</span>
            {titleBar.enabled && <span className="h-2 w-2 rounded-full bg-emerald-500" />}
          </button>
        </div>

        {tab === 'cover-letter' ? (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
              <div>
                <p className="font-semibold text-slate-900">开启独立 A4 自荐信页</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  开启后将渲染在简历正文上方，导出 PDF / Word 时自动分页置于第 1 页
                </p>
              </div>
              <Switch
                checked={coverLetter.enabled}
                onCheckedChange={(checked) => {
                  if (checked && !coverLetter.content.trim()) {
                    const preset = buildTemplateLetter('quant', version);
                    updateCoverLetter({ enabled: true, ...preset });
                  } else {
                    updateCoverLetter({ enabled: checked });
                  }
                }}
                ariaLabel="切换是否开启自荐信"
                size="md"
              />
            </div>

            {/* One-Click Cover Letter Templates */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Sparkles className="h-3 w-3 text-blue-600" />
                一键套用模板：
              </span>
              <button
                type="button"
                onClick={() => handleApplyPreset('quant', '量化 / 金融投研自荐信')}
                className="cursor-pointer rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-100"
              >
                量化 / 金融投研
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset('research', '高校科研 / 申博自荐信')}
                className="cursor-pointer rounded-full border border-purple-200 bg-purple-50 px-2.5 py-0.5 text-[11px] font-medium text-purple-700 hover:bg-purple-100"
              >
                高校科研 / 申博
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset('tech', '科技大厂 / 研发自荐信')}
                className="cursor-pointer rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-100"
              >
                科技大厂 / 研发
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">信件标题</span>
                <input
                  value={coverLetter.title}
                  onChange={(e) => updateCoverLetter({ title: e.target.value })}
                  placeholder="自荐信 / Cover Letter"
                  className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-slate-500">收件称呼</span>
                <input
                  value={coverLetter.salutation}
                  onChange={(e) => updateCoverLetter({ salutation: e.target.value })}
                  placeholder="尊敬的招聘负责人："
                  className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                自荐信正文（空行分段，支持 **重点加粗**）
              </span>
              <textarea
                rows={7}
                value={coverLetter.content}
                onChange={(e) => updateCoverLetter({ content: e.target.value })}
                placeholder="结合目标公司与岗位需求，用 2–3 段清晰阐述核心匹配优势..."
                className="w-full resize-y rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">结尾落款</span>
              <textarea
                rows={3}
                value={coverLetter.signOff}
                onChange={(e) => updateCoverLetter({ signOff: e.target.value })}
                placeholder={'此致\n敬礼！\n林致远'}
                className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs leading-relaxed text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
              <div>
                <p className="font-semibold text-slate-900">开启简历顶部装饰标题条</p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  在经典学术 / 色条网格 / 高定深栏模板顶部展示主题色主标题与 Slogan（随皮肤色自动联动）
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
              <span className="mb-1 block text-[11px] font-medium text-slate-500">简历主标题</span>
              <input
                value={titleBar.title}
                onChange={(e) => updateTitleBar({ title: e.target.value })}
                placeholder="如：个人简历 / CURRICULUM VITAE"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                右侧副标题 / Slogan（选填）
              </span>
              <input
                value={titleBar.slogan ?? ''}
                onChange={(e) => updateTitleBar({ slogan: e.target.value })}
                placeholder="如：PERSONAL RESUME · 数据驱动，量化未来"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>
          </div>
        )}

        <div className="flex justify-end border-t border-slate-100 pt-3">
          <Button variant="secondary" size="sm" onClick={onClose}>
            完成并返回预览
          </Button>
        </div>
      </div>
    </Modal>
  );
}
