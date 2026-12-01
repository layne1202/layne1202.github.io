'use client';

import React, { useRef, useState } from 'react';
import {
  Bold,
  ChevronDown,
  ChevronUp,
  Crop,
  Download,
  ImagePlus,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PhotoCropModal } from '@/components/editor/PhotoCropModal';
import { Button } from '@/components/ui/primitives';
import { formatBirthDisplay } from '@/lib/exportUtils';
import { DEFAULT_DEMO_AVATAR } from '@/lib/imageUtils';
import { cn, createId } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type { AvatarShape, CustomBasicField, ResumeBasics } from '@/types/resume';

interface BasicsFormProps {
  basics: ResumeBasics;
  onNotify?: (message: string) => void;
}

const AVATAR_SHAPES: ReadonlyArray<{ value: AvatarShape; label: string }> = [
  { value: 'rect', label: '标准一寸' },
  { value: 'rounded', label: '微圆角' },
  { value: 'circle', label: '圆形' },
];

export function BasicsForm({ basics, onNotify }: BasicsFormProps): React.ReactElement {
  const updateBasics = useResumeStore((s) => s.updateBasics);
  const syncBasicsFromMaster = useResumeStore((s) => s.syncBasicsFromMaster);
  const pushBasicsToMaster = useResumeStore((s) => s.pushBasicsToMaster);

  const [showMore, setShowMore] = useState<boolean>(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropIsObjectUrl, setCropIsObjectUrl] = useState<boolean>(false);
  const [newFieldLabel, setNewFieldLabel] = useState<string>('');
  const [newFieldValue, setNewFieldValue] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const summaryRef = useRef<HTMLTextAreaElement | null>(null);

  const showAvatar = Boolean(basics.showAvatar && basics.avatar);
  const currentShape: AvatarShape = basics.avatarShape ?? 'rect';
  const customFields = basics.customFields ?? [];

  const closeCropModal = (): void => {
    if (cropIsObjectUrl && cropSourceUrl) {
      URL.revokeObjectURL(cropSourceUrl);
    }
    setCropSourceUrl(null);
    setCropIsObjectUrl(false);
  };

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify?.('请选择有效的图片文件（JPG / PNG / WebP）');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onNotify?.('图片体积超过 15MB，请选择更小的照片');
      return;
    }
    const objUrl = URL.createObjectURL(file);
    setCropSourceUrl(objUrl);
    setCropIsObjectUrl(true);
  };

  const handleReopenCrop = (): void => {
    if (!basics.avatar) return;
    setCropSourceUrl(basics.avatar);
    setCropIsObjectUrl(false);
  };

  const handleCropConfirm = (croppedDataUrl: string): void => {
    updateBasics({ avatar: croppedDataUrl, showAvatar: true });
    closeCropModal();
    onNotify?.('个人证件照已裁剪压缩并实时应用');
  };

  const handleToggleShowAvatar = (checked: boolean): void => {
    if (checked && !basics.avatar) {
      updateBasics({ avatar: DEFAULT_DEMO_AVATAR, showAvatar: true });
      onNotify?.('已开启照片展示（点击「上传照片」替换为本人证件照）');
      return;
    }
    updateBasics({ showAvatar: checked });
  };

  const handleRemovePhoto = (): void => {
    updateBasics({ avatar: undefined, showAvatar: false });
    onNotify?.('已移除个人照片，抬头布局已自动居中自适应');
  };

  const handleAddCustomField = (): void => {
    const label = newFieldLabel.trim();
    const value = newFieldValue.trim();
    if (!value) return;
    const next: CustomBasicField[] = [
      ...customFields,
      { id: createId('cf'), label, value },
    ];
    updateBasics({ customFields: next });
    setNewFieldLabel('');
    setNewFieldValue('');
  };

  const handleUpdateCustomField = (
    id: string,
    patch: Partial<Pick<CustomBasicField, 'label' | 'value'>>
  ): void => {
    const next = customFields.map((f) => (f.id === id ? { ...f, ...patch } : f));
    updateBasics({ customFields: next });
  };

  const handleRemoveCustomField = (id: string): void => {
    updateBasics({ customFields: customFields.filter((f) => f.id !== id) });
  };

  const handleBoldSummary = (): void => {
    const el = summaryRef.current;
    const current = basics.summary ?? '';
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;

    let next: string;
    let nextSelStart: number;
    let nextSelEnd: number;

    if (start === end) {
      const placeholder = '核心优势';
      next = `${current.slice(0, start)}**${placeholder}**${current.slice(end)}`;
      nextSelStart = start + 2;
      nextSelEnd = start + 2 + placeholder.length;
    } else {
      const selected = current.slice(start, end);
      const isAlreadyBold =
        selected.startsWith('**') && selected.endsWith('**') && selected.length >= 4;
      const wrapped = isAlreadyBold ? selected.slice(2, -2) : `**${selected}**`;
      next = `${current.slice(0, start)}${wrapped}${current.slice(end)}`;
      nextSelStart = start;
      nextSelEnd = start + wrapped.length;
    }

    updateBasics({ summary: next });
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextSelStart, nextSelEnd);
    });
  };

  const inputClass =
    'h-9 w-full rounded-lg border border-transparent bg-slate-100/85 px-3 text-xs text-slate-900 placeholder:text-slate-400 transition-all hover:bg-slate-100 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/15';

  return (
    <div className="space-y-4">
      {/* Row 1: Primary 4-Column Calm Grid (YCResume style) */}
      <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">您的姓名</span>
          <input
            value={basics.name}
            onChange={(e) => updateBasics({ name: e.target.value })}
            placeholder="如：林致远"
            className={inputClass}
          />
        </label>

        <label className="block lg:col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">
            求职意向 / 个人定位抬头
          </span>
          <input
            value={basics.label}
            onChange={(e) => updateBasics({ label: e.target.value })}
            placeholder="如：求职意向：量化研究员（商品 CTA 方向）"
            className={inputClass}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">所在城市</span>
          <input
            value={basics.location}
            onChange={(e) => updateBasics({ location: e.target.value })}
            placeholder="如：上海"
            className={inputClass}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">联系电话</span>
          <input
            value={basics.phone}
            onChange={(e) => updateBasics({ phone: e.target.value })}
            placeholder="138-0013-8000"
            className={inputClass}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">电子邮箱</span>
          <input
            type="email"
            value={basics.email}
            onChange={(e) => updateBasics({ email: e.target.value })}
            placeholder="name@example.edu.cn"
            className={inputClass}
          />
        </label>

        {/* Personal Portrait Photo Control Block */}
        <div className="lg:col-span-2">
          <span className="mb-1 block text-[11px] font-medium text-slate-500">
            个人证件照（自适应有无照片排版）
          </span>
          <div className="flex flex-wrap items-center gap-2.5 rounded-lg bg-slate-100/80 px-3 py-1.5 min-h-9">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoUpload}
              className="hidden"
            />

            {/* Mini Thumbnail */}
            {basics.avatar && (
              <div className="h-7 w-5.5 shrink-0 overflow-hidden rounded-xs border border-slate-200 bg-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={basics.avatar}
                  alt="照片预览"
                  className={cn(
                    'h-full w-full object-cover object-top',
                    !showAvatar && 'opacity-40 grayscale'
                  )}
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white transition-colors hover:bg-blue-700"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{basics.avatar ? '更换照片' : '上传照片'}</span>
            </button>

            {basics.avatar && showAvatar && (
              <button
                type="button"
                onClick={handleReopenCrop}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                title="拖拽缩放裁剪人像位置与底色"
              >
                <Crop className="h-3 w-3" />
                <span>裁剪</span>
              </button>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-700 select-none">
              <input
                type="checkbox"
                checked={showAvatar}
                onChange={(e) => handleToggleShowAvatar(e.target.checked)}
                className="h-3.5 w-3.5 cursor-pointer rounded accent-blue-600"
              />
              <span>展示照片</span>
            </label>

            {showAvatar && (
              <div className="flex items-center rounded-md bg-white/90 p-0.5 ring-1 ring-slate-200/80">
                {AVATAR_SHAPES.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateBasics({ avatarShape: opt.value })}
                    className={cn(
                      'cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors',
                      currentShape === opt.value
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-500 hover:text-slate-900'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            {basics.avatar && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="ml-auto cursor-pointer rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                title="移除照片"
                aria-label="移除照片"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Progressive Disclosure Bar + Master Library Sync */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
        <button
          type="button"
          onClick={() => setShowMore((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700"
        >
          <span>{showMore ? '收起更多信息' : '展开更多信息（个人简介 / 主页 / 自定义信息）'}</span>
          {showMore ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              syncBasicsFromMaster();
              onNotify?.('已从全局履历池同步标准个人信息');
            }}
          >
            <Download className="h-3 w-3" />
            从履历池拉取
          </Button>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              pushBasicsToMaster();
              onNotify?.('已将当前个人信息存入全局履历池');
            }}
          >
            <Upload className="h-3 w-3" />
            存回履历池
          </Button>
        </div>
      </div>

      {/* Expanded Secondary Basic Info */}
      {showMore && (
        <div className="space-y-3.5 rounded-xl bg-slate-50/80 p-3.5 ring-1 ring-slate-200/70">
          {/* Domestic Recruitment High-Frequency Fields (YCResume parity: birth-to-age, gender, work years, political status, salary, availability) */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-500">
                  出生年月{basics.birthMonth && basics.birthAsAge ? `（显示：${formatBirthDisplay(basics, false)}）` : ''}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-blue-600 select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(basics.birthAsAge)}
                    onChange={(e) => updateBasics({ birthAsAge: e.target.checked })}
                    className="h-3 w-3 cursor-pointer accent-blue-600"
                  />
                  <span>转年龄</span>
                </label>
              </div>
              <input
                type="month"
                value={basics.birthMonth ?? ''}
                onChange={(e) => updateBasics({ birthMonth: e.target.value })}
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">性别</span>
              <select
                value={basics.gender ?? ''}
                onChange={(e) => updateBasics({ gender: e.target.value })}
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">不填</option>
                <option value="男">男</option>
                <option value="女">女</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">工作年限</span>
              <select
                value={basics.workYears ?? ''}
                onChange={(e) => updateBasics({ workYears: e.target.value })}
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">不填</option>
                <option value="应届生">应届生</option>
                <option value="在读实习">在读实习</option>
                <option value="1年经验">1年经验</option>
                <option value="2年经验">2年经验</option>
                <option value="3年经验">3年经验</option>
                <option value="5年以上">5年以上</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">政治面貌</span>
              <select
                value={basics.politicalStatus ?? ''}
                onChange={(e) => updateBasics({ politicalStatus: e.target.value })}
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">不填</option>
                <option value="中共党员">中共党员</option>
                <option value="中共预备党员">中共预备党员</option>
                <option value="共青团员">共青团员</option>
                <option value="群众">群众</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">到岗时间</span>
              <select
                value={basics.availability ?? ''}
                onChange={(e) => updateBasics({ availability: e.target.value })}
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              >
                <option value="">不填</option>
                <option value="随时到岗">随时到岗</option>
                <option value="一周内到岗">一周内到岗</option>
                <option value="一个月内到岗">一个月内到岗</option>
                <option value="到岗时间面议">到岗时间面议</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                期望薪资（选填）
              </span>
              <input
                value={basics.expectedSalary ?? ''}
                onChange={(e) => updateBasics({ expectedSalary: e.target.value })}
                placeholder="如：面议 / 25k-35k"
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                个人主页（选填）
              </span>
              <input
                value={basics.website ?? ''}
                onChange={(e) => updateBasics({ website: e.target.value })}
                placeholder="https://your-site.dev"
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-slate-500">
                GitHub / 学术主页（选填）
              </span>
              <input
                value={basics.github ?? ''}
                onChange={(e) => updateBasics({ github: e.target.value })}
                placeholder="github.com/username"
                className="h-8 w-full rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
            </label>
          </div>

          {/* Custom Key-Value Fields (inspired by YCResume) */}
          <div className="space-y-2">
            <span className="block text-[11px] font-medium text-slate-500">
              自定义头部信息（如：到岗时间、英语水平、政治面貌、学历亮点）
            </span>
            {customFields.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {customFields.map((field) => (
                  <div
                    key={field.id}
                    className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    <input
                      value={field.label}
                      onChange={(e) =>
                        handleUpdateCustomField(field.id, { label: e.target.value })
                      }
                      placeholder="名称"
                      className="w-16 bg-transparent font-medium text-slate-600 focus:outline-none"
                    />
                    <span className="text-slate-300">:</span>
                    <input
                      value={field.value}
                      onChange={(e) =>
                        handleUpdateCustomField(field.id, { value: e.target.value })
                      }
                      placeholder="内容"
                      className="w-24 bg-transparent text-slate-900 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(field.id)}
                      className="cursor-pointer rounded p-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      aria-label="删除自定义信息"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <input
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                placeholder="信息名称（如：政治面貌）"
                className="h-8 w-36 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <span className="text-slate-400">:</span>
              <input
                value={newFieldValue}
                onChange={(e) => setNewFieldValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomField();
                  }
                }}
                placeholder="信息内容（如：中共党员）"
                className="h-8 w-44 rounded-md border border-slate-200 bg-white px-2.5 text-xs text-slate-900 focus:border-blue-500 focus:outline-none"
              />
              <Button
                variant="outline"
                size="xs"
                disabled={!newFieldValue.trim()}
                onClick={handleAddCustomField}
                className="bg-white"
              >
                <Plus className="h-3 w-3 text-blue-600" />
                添加自定义信息
              </Button>
            </div>
          </div>

          {/* Personal Summary */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500">
                个人定位简介（选填，留空则不占用简历篇幅；选中文字按 Ctrl+B 加粗）
              </span>
              <button
                type="button"
                onClick={handleBoldSummary}
                className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              >
                <Bold className="h-3 w-3" />
                <span>加粗选中</span>
              </button>
            </div>
            <textarea
              ref={summaryRef}
              rows={2}
              value={basics.summary ?? ''}
              onChange={(e) => updateBasics({ summary: e.target.value })}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
                  e.preventDefault();
                  handleBoldSummary();
                }
              }}
              placeholder="2 句话精准提炼核心优势与目标岗位匹配度..."
              className="w-full resize-y rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
            />
          </div>
        </div>
      )}
      {/* Interactive Portrait Crop Modal */}
      <PhotoCropModal
        open={cropSourceUrl !== null}
        sourceUrl={cropSourceUrl}
        shape={currentShape}
        onClose={closeCropModal}
        onConfirm={handleCropConfirm}
      />
    </div>
  );
}
