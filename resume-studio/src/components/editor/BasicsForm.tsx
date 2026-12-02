'use client';

import React, { useRef, useState } from 'react';
import {
  Bold,
  Check,
  ChevronDown,
  ChevronUp,
  Crop,
  Download,
  ImagePlus,
  MessageCircle,
  Plus,
  QrCode,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { PhotoCropModal } from '@/components/editor/PhotoCropModal';
import { WechatQrImportModal } from '@/components/editor/WechatQrImportModal';
import { Button } from '@/components/ui/primitives';
import { formatBirthDisplay } from '@/lib/exportUtils';
import { DEFAULT_DEMO_AVATAR } from '@/lib/imageUtils';
import { cn, createId } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type {
  AvatarShape,
  CustomBasicField,
  QrCodePosition,
  QrPositionPreset,
  ResumeBasics,
} from '@/types/resume';

const QR_POSITION_OPTIONS: ReadonlyArray<{
  id: Exclude<QrPositionPreset, 'custom'>;
  label: string;
}> = [
  { id: 'top-right', label: '开头右上' },
  { id: 'top-left', label: '开头左上' },
  { id: 'bottom-right', label: '页脚右下' },
  { id: 'bottom-left', label: '页脚左下' },
];

interface BasicsFormProps {
  basics: ResumeBasics;
  compact?: boolean;
  onNotify?: (message: string) => void;
}

const AVATAR_SHAPES: ReadonlyArray<{ value: AvatarShape; label: string }> = [
  { value: 'rect', label: '标准一寸' },
  { value: 'rounded', label: '微圆角' },
  { value: 'circle', label: '圆形' },
];

export function BasicsForm({
  basics,
  compact = false,
  onNotify,
}: BasicsFormProps): React.ReactElement {
  const updateBasics = useResumeStore((s) => s.updateBasics);
  const applyAvatarToAllVersions = useResumeStore((s) => s.applyAvatarToAllVersions);
  const applyWechatQrToAllVersions = useResumeStore((s) => s.applyWechatQrToAllVersions);
  const syncBasicsFromMaster = useResumeStore((s) => s.syncBasicsFromMaster);
  const pushBasicsToMaster = useResumeStore((s) => s.pushBasicsToMaster);
  const versions = useResumeStore((s) => s.versions);
  const masterAvatar = useResumeStore((s) => s.masterLibrary.basics.avatar);
  const masterWechatPayload = useResumeStore((s) => s.masterLibrary.basics.wechatQrPayload);
  const masterWechatImage = useResumeStore((s) => s.masterLibrary.basics.wechatQrImage);

  const [showMore, setShowMore] = useState<boolean>(false);
  const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);
  const [cropIsObjectUrl, setCropIsObjectUrl] = useState<boolean>(false);
  const [wechatQrModalOpen, setWechatQrModalOpen] = useState<boolean>(false);
  const [newFieldLabel, setNewFieldLabel] = useState<string>('');
  const [newFieldValue, setNewFieldValue] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const summaryRef = useRef<HTMLTextAreaElement | null>(null);

  const showAvatar = Boolean(basics.showAvatar && basics.avatar);
  const currentShape: AvatarShape = basics.avatarShape ?? 'rect';
  const customFields = basics.customFields ?? [];
  const hasRealAvatar = Boolean(basics.avatar && basics.avatar !== DEFAULT_DEMO_AVATAR);
  const hasWechatQr = Boolean(basics.wechatQrPayload || basics.wechatQrImage);

  // Detect if any other version or masterLibrary still uses a different/missing photo
  const outOfSyncCount = hasRealAvatar
    ? versions.filter((v) => v.basics.avatar !== basics.avatar).length +
      (masterAvatar !== basics.avatar ? 1 : 0)
    : 0;

  const wechatOutOfSyncCount = hasWechatQr
    ? versions.filter(
        (v) =>
          v.basics.wechatQrPayload !== basics.wechatQrPayload ||
          v.basics.wechatQrImage !== basics.wechatQrImage
      ).length +
      (masterWechatPayload !== basics.wechatQrPayload ||
      masterWechatImage !== basics.wechatQrImage
        ? 1
        : 0)
    : 0;

  const findSharedWechatQr = (): {
    wechatQrPayload?: string;
    wechatQrImage?: string;
    wechatQrRenderMode: 'vector' | 'image';
    wechatQrLabel?: string;
    wechatQrSubLabel?: string;
  } | null => {
    if (masterWechatPayload || masterWechatImage) {
      return {
        wechatQrPayload: masterWechatPayload,
        wechatQrImage: masterWechatImage,
        wechatQrRenderMode: masterWechatPayload ? 'vector' : 'image',
      };
    }
    const donor = versions.find((v) => Boolean(v.basics.wechatQrPayload || v.basics.wechatQrImage));
    if (!donor) return null;
    return {
      wechatQrPayload: donor.basics.wechatQrPayload,
      wechatQrImage: donor.basics.wechatQrImage,
      wechatQrRenderMode:
        donor.basics.wechatQrRenderMode ?? (donor.basics.wechatQrPayload ? 'vector' : 'image'),
      wechatQrLabel: donor.basics.wechatQrLabel,
      wechatQrSubLabel: donor.basics.wechatQrSubLabel,
    };
  };

  const findSharedAvatar = (): string | null => {
    if (masterAvatar && masterAvatar !== DEFAULT_DEMO_AVATAR) return masterAvatar;
    const donor = versions.find(
      (v) => Boolean(v.basics.avatar) && v.basics.avatar !== DEFAULT_DEMO_AVATAR
    );
    return donor?.basics.avatar ?? null;
  };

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

  const handleCropConfirm = (croppedDataUrl: string, syncAllVersions: boolean): void => {
    const count = applyAvatarToAllVersions(croppedDataUrl, {
      syncAll: syncAllVersions,
      avatarShape: currentShape,
    });
    closeCropModal();
    if (syncAllVersions && count > 1) {
      onNotify?.(`个人证件照已更新并同步至全部 ${count} 个简历版本与履历池`);
    } else if (syncAllVersions) {
      onNotify?.('个人证件照已应用并存入全局共享履历池（后续新建版本自动通用）');
    } else {
      onNotify?.('个人证件照已裁剪并仅应用于当前版本');
    }
  };

  const handleSyncExistingPhotoToAll = (): void => {
    if (!basics.avatar) return;
    const count = applyAvatarToAllVersions(basics.avatar, {
      syncAll: true,
      avatarShape: currentShape,
    });
    onNotify?.(`已将当前证件照同步更新至全部 ${count} 个简历版本与履历池`);
  };

  const handleToggleShowAvatar = (checked: boolean): void => {
    if (checked && !basics.avatar) {
      const shared = findSharedAvatar();
      if (shared) {
        updateBasics({ avatar: shared, showAvatar: true });
        onNotify?.('已自动复用全局共享证件照，无需重复上传');
        return;
      }
      updateBasics({ avatar: DEFAULT_DEMO_AVATAR, showAvatar: true });
      onNotify?.('已开启照片展示（点击「上传照片」替换为本人证件照）');
      return;
    }
    updateBasics({ showAvatar: checked });
  };

  const handleRemovePhoto = (): void => {
    updateBasics({ avatar: undefined, showAvatar: false });
    onNotify?.('已清除当前版本照片（其他版本不受影响，再次勾选「展示照片」可恢复共享照）');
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

  const renderQrPositionControls = (
    pos: QrCodePosition | undefined,
    onChange: (next: QrCodePosition) => void,
    accentClass: string,
    testIdPrefix: string
  ): React.ReactElement => {
    const current: QrCodePosition = pos ?? { preset: 'bottom-right' };
    const showLabel = Boolean(current.showLabel);
    const showBorder = Boolean(current.showBorder);
    return (
      <div className="space-y-1.5 rounded-lg border border-black/[0.06] bg-[#FBFBFD] p-2">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-[10.5px] font-medium text-[#515154]">
            展示位置与外观（也可在画布上按住二维码自由拖拽）
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            {current.preset === 'custom' &&
              typeof current.xMm === 'number' &&
              typeof current.yMm === 'number' && (
                <span
                  data-testid={`${testIdPrefix}-custom-coords`}
                  className="rounded-full bg-[#0071E3]/10 px-2 py-0.5 font-mono text-[10px] font-medium text-[#0071E3]"
                >
                  自由位置 {current.xMm}mm, {current.yMm}mm
                </span>
              )}
            <label className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-medium text-[#424245] select-none">
              <input
                type="checkbox"
                data-testid={`${testIdPrefix}-toggle-label`}
                checked={showLabel}
                onChange={(e) => onChange({ ...current, showLabel: e.target.checked })}
                className="h-3 w-3 cursor-pointer rounded accent-[#0071E3]"
              />
              <span>引导标题</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1 text-[10.5px] font-medium text-[#424245] select-none">
              <input
                type="checkbox"
                data-testid={`${testIdPrefix}-toggle-border`}
                checked={showBorder}
                onChange={(e) => onChange({ ...current, showBorder: e.target.checked })}
                className="h-3 w-3 cursor-pointer rounded accent-[#0071E3]"
              />
              <span>显示边框</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {QR_POSITION_OPTIONS.map((opt) => {
              const active = current.preset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`${testIdPrefix}-pos-${opt.id}`}
                  onClick={() =>
                    onChange({
                      preset: opt.id,
                      compact: current.compact,
                      showLabel: current.showLabel,
                      showBorder: current.showBorder,
                    })
                  }
                  className={cn(
                    'cursor-pointer rounded-md px-2 py-1 text-[10.5px] font-medium transition-all',
                    active
                      ? accentClass
                      : 'bg-white text-[#515154] ring-1 ring-black/[0.08] hover:bg-black/[0.04]'
                  )}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {showLabel ? (
            <div className="inline-flex rounded-md bg-black/[0.05] p-0.5 text-[10px]">
              <button
                type="button"
                data-testid={`${testIdPrefix}-style-card`}
                onClick={() => onChange({ ...current, compact: false })}
                className={cn(
                  'cursor-pointer rounded px-1.5 py-0.5 font-medium transition-all',
                  !current.compact
                    ? 'bg-white text-[#1D1D1F] shadow-2xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                )}
              >
                横向名片
              </button>
              <button
                type="button"
                data-testid={`${testIdPrefix}-style-compact`}
                onClick={() => onChange({ ...current, compact: true })}
                className={cn(
                  'cursor-pointer rounded px-1.5 py-0.5 font-medium transition-all',
                  current.compact
                    ? 'bg-white text-[#1D1D1F] shadow-2xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                )}
              >
                紧凑竖排
              </button>
            </div>
          ) : (
            <span className="rounded-md bg-black/[0.04] px-2 py-0.5 text-[10px] text-[#6E6E73]">
              {showBorder ? '无字带框方码' : '极简纯二维码'}
            </span>
          )}
        </div>
      </div>
    );
  };

  const inputClass =
    'h-9 w-full rounded-[9px] border border-black/[0.08] bg-black/[0.03] px-3 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all duration-150 hover:bg-black/[0.045] focus:border-[#0071E3] focus:bg-white focus:outline-none focus:ring-[3px] focus:ring-[#0071E3]/15';

  const secondaryInputClass =
    'h-8 w-full rounded-lg border border-black/[0.08] bg-white px-2.5 text-xs text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:outline-none focus:ring-[3px] focus:ring-[#0071E3]/15';

  return (
    <div className="space-y-4">
      {/* Row 1: Primary Calm Grid (4-col in bottom drawer, 2-col in split-screen inspector) */}
      <div
        className={cn(
          'grid grid-cols-1 gap-x-3.5 gap-y-3 sm:grid-cols-2',
          !compact && 'lg:grid-cols-4'
        )}
      >
        <label className={cn('block', compact && 'order-1')}>
          <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">您的姓名</span>
          <input
            value={basics.name}
            onChange={(e) => updateBasics({ name: e.target.value })}
            placeholder="如：林致远"
            className={inputClass}
          />
        </label>

        <label className={cn('block', compact ? 'order-3 sm:col-span-2' : 'lg:col-span-2')}>
          <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
            求职意向 / 个人定位抬头
          </span>
          <input
            value={basics.label}
            onChange={(e) => updateBasics({ label: e.target.value })}
            placeholder="如：求职意向：量化研究员（商品 CTA 方向）"
            className={inputClass}
          />
        </label>

        <label className={cn('block', compact && 'order-2')}>
          <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">所在城市</span>
          <input
            value={basics.location}
            onChange={(e) => updateBasics({ location: e.target.value })}
            placeholder="如：上海"
            className={inputClass}
          />
        </label>

        <label className={cn('block', compact && 'order-4')}>
          <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">联系电话</span>
          <input
            value={basics.phone}
            onChange={(e) => updateBasics({ phone: e.target.value })}
            placeholder="138-0013-8000"
            className={inputClass}
          />
        </label>

        <label className={cn('block', compact && 'order-5')}>
          <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">电子邮箱</span>
          <input
            type="email"
            value={basics.email}
            onChange={(e) => updateBasics({ email: e.target.value })}
            placeholder="name@example.edu.cn"
            className={inputClass}
          />
        </label>

        {/* Personal Portrait Photo Control Block */}
        <div className={cn(compact ? 'order-6 sm:col-span-2' : 'lg:col-span-2')}>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="block text-[11px] font-medium text-[#6E6E73]">
              个人证件照（一次上传，全版本通用同步）
            </span>
            {hasRealAvatar && versions.length > 1 && outOfSyncCount === 0 && (
              <span
                data-testid="badge-avatar-synced"
                className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#1D7A36]"
              >
                <Check className="h-3 w-3" />
                全版已同步
              </span>
            )}
          </div>
          <div className="flex min-h-9 flex-wrap items-center gap-2 rounded-[9px] border border-black/[0.08] bg-black/[0.03] px-2.5 py-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhotoUpload}
              className="hidden"
            />

            {/* Mini Thumbnail */}
            {basics.avatar && (
              <div className="h-7 w-5.5 shrink-0 overflow-hidden rounded-[4px] border border-black/[0.1] bg-white shadow-2xs">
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
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[#0071E3] px-2.5 py-1 text-[11px] font-medium text-white shadow-2xs transition-all hover:bg-[#0077ED] active:scale-[0.98]"
              title="上传或更换证件照（默认自动同步至全部投递版本）"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              <span>{basics.avatar ? '更换照片' : '上传照片'}</span>
            </button>

            {basics.avatar && showAvatar && (
              <button
                type="button"
                onClick={handleReopenCrop}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-black/[0.08] bg-white px-2 py-1 text-[11px] font-medium text-[#424245] transition-colors hover:bg-black/[0.03] hover:text-[#1D1D1F]"
                title="拖拽缩放裁剪人像位置与底色"
              >
                <Crop className="h-3 w-3" />
                <span>裁剪</span>
              </button>
            )}

            {hasRealAvatar && outOfSyncCount > 0 && (
              <button
                type="button"
                data-testid="btn-sync-avatar-all"
                onClick={handleSyncExistingPhotoToAll}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#0071E3]/25 bg-[#0071E3]/[0.08] px-2 py-1 text-[11px] font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/[0.15]"
                title="将当前版本的证件照一键同步更新至全部其他投递版本与履历池"
              >
                <RefreshCw className="h-3 w-3" />
                <span>同步全版</span>
              </button>
            )}

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-[#424245] select-none">
              <input
                type="checkbox"
                checked={showAvatar}
                onChange={(e) => handleToggleShowAvatar(e.target.checked)}
                className="h-3.5 w-3.5 cursor-pointer rounded accent-[#0071E3]"
              />
              <span>展示照片</span>
            </label>

            {showAvatar && (
              <div className="flex items-center rounded-[8px] bg-black/[0.06] p-0.5">
                {AVATAR_SHAPES.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updateBasics({ avatarShape: opt.value })}
                    className={cn(
                      'cursor-pointer rounded-[6px] px-2 py-0.5 text-[10px] font-medium transition-all duration-150',
                      currentShape === opt.value
                        ? 'bg-white font-semibold text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.12)]'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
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
                className="ml-auto cursor-pointer rounded-md p-1 text-[#86868B] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                title="仅移除当前版本照片（如需仅隐藏请取消勾选「展示照片」）"
                aria-label="移除当前版本照片"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Progressive Disclosure Bar + Master Library Sync */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5">
        <button
          type="button"
          data-testid="btn-toggle-more-basics"
          onClick={() => setShowMore((v) => !v)}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-0.5 text-xs font-medium text-[#0071E3] transition-colors hover:bg-[#0071E3]/[0.08]"
        >
          <span>{showMore ? '收起更多信息' : '展开更多信息（个人简介 / 微信二维码 / 主页 / 自定义信息）'}</span>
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
        <div className="animate-mac-pop space-y-3.5 rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/85 p-4">
          {/* Domestic Recruitment High-Frequency Fields */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div className="sm:col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-[11px] font-medium text-[#6E6E73]">
                  出生年月{basics.birthMonth && basics.birthAsAge ? `（显示：${formatBirthDisplay(basics, false)}）` : ''}
                </span>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#0071E3] select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(basics.birthAsAge)}
                    onChange={(e) => updateBasics({ birthAsAge: e.target.checked })}
                    className="h-3 w-3 cursor-pointer accent-[#0071E3]"
                  />
                  <span>转年龄</span>
                </label>
              </div>
              <input
                type="month"
                value={basics.birthMonth ?? ''}
                onChange={(e) => updateBasics({ birthMonth: e.target.value })}
                className={secondaryInputClass}
              />
            </div>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">性别</span>
              <select
                value={basics.gender ?? ''}
                onChange={(e) => updateBasics({ gender: e.target.value })}
                className={secondaryInputClass}
              >
                <option value="">不填</option>
                <option value="男">男</option>
                <option value="女">女</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">工作年限</span>
              <select
                value={basics.workYears ?? ''}
                onChange={(e) => updateBasics({ workYears: e.target.value })}
                className={secondaryInputClass}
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
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">政治面貌</span>
              <select
                value={basics.politicalStatus ?? ''}
                onChange={(e) => updateBasics({ politicalStatus: e.target.value })}
                className={secondaryInputClass}
              >
                <option value="">不填</option>
                <option value="中共党员">中共党员</option>
                <option value="中共预备党员">中共预备党员</option>
                <option value="共青团员">共青团员</option>
                <option value="群众">群众</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">到岗时间</span>
              <select
                value={basics.availability ?? ''}
                onChange={(e) => updateBasics({ availability: e.target.value })}
                className={secondaryInputClass}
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
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                期望薪资（选填）
              </span>
              <input
                value={basics.expectedSalary ?? ''}
                onChange={(e) => updateBasics({ expectedSalary: e.target.value })}
                placeholder="如：面议 / 25k-35k"
                className={secondaryInputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                个人主页（选填）
              </span>
              <input
                value={basics.website ?? ''}
                onChange={(e) => updateBasics({ website: e.target.value })}
                placeholder="https://your-site.dev"
                className={secondaryInputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#6E6E73]">
                GitHub / 学术主页（选填）
              </span>
              <input
                value={basics.github ?? ''}
                onChange={(e) => updateBasics({ github: e.target.value })}
                placeholder="github.com/username"
                className={secondaryInputClass}
              />
            </label>
          </div>

          {/* Custom Key-Value Fields */}
          <div className="space-y-2">
            <span className="block text-[11px] font-medium text-[#6E6E73]">
              自定义头部信息（如：到岗时间、英语水平、政治面貌、学历亮点）
            </span>
            {customFields.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {customFields.map((field) => (
                  <div
                    key={field.id}
                    className="flex items-center gap-1 rounded-lg border border-black/[0.08] bg-white px-2.5 py-1 text-xs shadow-2xs"
                  >
                    <input
                      value={field.label}
                      onChange={(e) =>
                        handleUpdateCustomField(field.id, { label: e.target.value })
                      }
                      placeholder="名称"
                      className="w-16 bg-transparent font-medium text-[#6E6E73] focus:outline-none"
                    />
                    <span className="text-black/20">:</span>
                    <input
                      value={field.value}
                      onChange={(e) =>
                        handleUpdateCustomField(field.id, { value: e.target.value })
                      }
                      placeholder="内容"
                      className="w-24 bg-transparent text-[#1D1D1F] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(field.id)}
                      className="cursor-pointer rounded p-0.5 text-[#86868B] hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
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
                className="h-8 w-36 rounded-lg border border-black/[0.08] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
              />
              <span className="text-[#86868B]">:</span>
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
                className="h-8 w-44 rounded-lg border border-black/[0.08] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
              />
              <Button
                variant="outline"
                size="xs"
                disabled={!newFieldValue.trim()}
                onClick={handleAddCustomField}
                className="bg-white"
              >
                <Plus className="h-3 w-3 text-[#0071E3]" />
                添加自定义信息
              </Button>
            </div>
          </div>

          {/* Paper-Edition Vector SVG QR Code Widget */}
          <div className="space-y-2.5 rounded-xl border border-black/[0.07] bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <QrCode className="h-3.5 w-3.5 text-[#0071E3]" />
                <span className="text-[11.5px] font-semibold text-[#1D1D1F]">
                  纸质版主页 / ORCID 矢量二维码微件
                </span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#0071E3] select-none">
                <input
                  type="checkbox"
                  data-testid="toggle-qr-code"
                  checked={Boolean(basics.showQrCode)}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    const fallbackUrl =
                      basics.qrCodeUrl?.trim() ||
                      basics.website?.trim() ||
                      basics.github?.trim() ||
                      'https://zhenguowang.dpdns.org';
                    updateBasics({
                      showQrCode: enabled,
                      ...(enabled && !basics.qrCodeUrl ? { qrCodeUrl: fallbackUrl } : {}),
                    });
                  }}
                  className="h-3.5 w-3.5 cursor-pointer rounded accent-[#0071E3]"
                />
                <span>{basics.showQrCode ? '已在纸面启用矢量码' : '显示主页二维码'}</span>
              </label>
            </div>
            <p className="text-[10.5px] text-[#86868B]">
              离线纯 SVG 矢量生成，自动同步当前模板主题色，线下打印/面试官扫码直达您的学术主页或作品集（不增加页高、不引发跨页）。
            </p>
            {basics.showQrCode && (
              <div className="space-y-2 pt-0.5">
                <div
                  className={cn(
                    'grid grid-cols-1 gap-2',
                    basics.qrCodePosition?.showLabel && 'sm:grid-cols-2'
                  )}
                >
                  <label className="block">
                    <span className="mb-1 block text-[10.5px] font-medium text-[#6E6E73]">
                      扫码跳转链接 (URL)
                    </span>
                    <input
                      data-testid="input-qr-url"
                      value={basics.qrCodeUrl ?? ''}
                      onChange={(e) => updateBasics({ qrCodeUrl: e.target.value })}
                      placeholder="https://zhenguowang.dpdns.org 或 ORCID 链接"
                      className={secondaryInputClass}
                    />
                  </label>
                  {basics.qrCodePosition?.showLabel && (
                    <label className="block">
                      <span className="mb-1 block text-[10.5px] font-medium text-[#6E6E73]">
                        引导说明文字（短文案）
                      </span>
                      <input
                        data-testid="input-qr-label"
                        value={basics.qrCodeLabel ?? ''}
                        onChange={(e) => updateBasics({ qrCodeLabel: e.target.value })}
                        placeholder="扫码查阅在线主页与论文"
                        className={secondaryInputClass}
                      />
                    </label>
                  )}
                </div>
                {renderQrPositionControls(
                  basics.qrCodePosition,
                  (next) => updateBasics({ qrCodePosition: next }),
                  'bg-[#0071E3] text-white shadow-2xs',
                  'home-qr'
                )}
              </div>
            )}
          </div>

          {/* WeChat Contact QR Code Widget (Auto-Decode Vector / Cropped Image + Cross-Version Sync) */}
          <div className="space-y-2.5 rounded-xl border border-[#07C160]/25 bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <MessageCircle className="h-3.5 w-3.5 text-[#07C160]" />
                <span className="text-[11.5px] font-semibold text-[#1D1D1F]">
                  微信联系二维码（HR 扫码加微信 · 全版本通用同步）
                </span>
                {hasWechatQr && versions.length > 1 && wechatOutOfSyncCount === 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#1D7A36]">
                    <Check className="h-3 w-3" />
                    全版已同步
                  </span>
                )}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#07C160] select-none">
                <input
                  type="checkbox"
                  data-testid="toggle-wechat-qr"
                  checked={Boolean(basics.showWechatQr && hasWechatQr)}
                  onChange={(e) => {
                    const enabled = e.target.checked;
                    if (enabled && !hasWechatQr) {
                      const shared = findSharedWechatQr();
                      if (shared) {
                        updateBasics({ ...shared, showWechatQr: true });
                        onNotify?.('已自动复用全局共享微信二维码，无需重复导入');
                        return;
                      }
                      setWechatQrModalOpen(true);
                      return;
                    }
                    updateBasics({ showWechatQr: enabled });
                  }}
                  className="h-3.5 w-3.5 cursor-pointer rounded accent-[#07C160]"
                />
                <span>
                  {basics.showWechatQr && hasWechatQr ? '已在纸面显示微信码' : '显示微信二维码'}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {basics.wechatQrImage && (
                <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-black/[0.08] bg-white p-0.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={basics.wechatQrImage}
                    alt="已导入微信二维码"
                    className={cn(
                      'h-full w-full object-contain',
                      !basics.showWechatQr && 'opacity-40 grayscale'
                    )}
                  />
                </div>
              )}

              <button
                type="button"
                data-testid="btn-open-wechat-qr-import"
                onClick={() => setWechatQrModalOpen(true)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#07C160] px-2.5 py-1.5 text-[11px] font-medium text-white shadow-2xs transition-all hover:bg-[#06AD56] active:scale-[0.98]"
              >
                <QrCode className="h-3.5 w-3.5" />
                <span>{hasWechatQr ? '更换 / 调整微信二维码' : '导入微信二维码图片'}</span>
              </button>

              {hasWechatQr && basics.wechatQrPayload && basics.wechatQrImage && (
                <div className="inline-flex rounded-lg bg-black/[0.05] p-0.5 text-[10.5px]">
                  <button
                    type="button"
                    onClick={() => updateBasics({ wechatQrRenderMode: 'vector' })}
                    className={cn(
                      'cursor-pointer rounded-md px-2 py-0.5 font-medium transition-all',
                      basics.wechatQrRenderMode !== 'image'
                        ? 'bg-white text-[#07C160] shadow-2xs'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    矢量清晰版
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBasics({ wechatQrRenderMode: 'image' })}
                    className={cn(
                      'cursor-pointer rounded-md px-2 py-0.5 font-medium transition-all',
                      basics.wechatQrRenderMode === 'image'
                        ? 'bg-white text-[#1D1D1F] shadow-2xs'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    裁剪原图版
                  </button>
                </div>
              )}

              {hasWechatQr && wechatOutOfSyncCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const count = applyWechatQrToAllVersions(
                      {
                        wechatQrPayload: basics.wechatQrPayload,
                        wechatQrImage: basics.wechatQrImage,
                        wechatQrRenderMode:
                          basics.wechatQrRenderMode ??
                          (basics.wechatQrPayload ? 'vector' : 'image'),
                        wechatQrLabel: basics.wechatQrLabel,
                        wechatQrSubLabel: basics.wechatQrSubLabel,
                      },
                      { syncAll: true }
                    );
                    onNotify?.(`已将微信二维码同步至全部 ${count} 个简历版本与履历池`);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-[#07C160]/30 bg-[#07C160]/[0.08] px-2 py-1 text-[11px] font-medium text-[#069E4E] hover:bg-[#07C160]/[0.15]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>同步全版</span>
                </button>
              )}

              {hasWechatQr && (
                <button
                  type="button"
                  onClick={() => {
                    updateBasics({
                      showWechatQr: false,
                      wechatQrPayload: undefined,
                      wechatQrImage: undefined,
                    });
                    onNotify?.('已清除当前版本微信二维码（其他版本不受影响）');
                  }}
                  className="ml-auto cursor-pointer rounded-md p-1 text-[#86868B] transition-colors hover:bg-[#FF3B30]/10 hover:text-[#D70015]"
                  title="移除当前版本微信二维码"
                  aria-label="移除当前版本微信二维码"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <p className="text-[10.5px] text-[#86868B]">
              支持直接上传手机微信「我的二维码」整张保存图或 Ctrl+V 粘贴截图，自动裁掉周围白边；可与个人主页二维码同时并排展示。
            </p>

            {basics.showWechatQr && hasWechatQr && (
              <div className="space-y-2 pt-0.5">
                {basics.wechatQrPosition?.showLabel && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-1 block text-[10.5px] font-medium text-[#6E6E73]">
                        引导主标题
                      </span>
                      <input
                        data-testid="input-wechat-qr-label"
                        value={basics.wechatQrLabel ?? ''}
                        onChange={(e) => updateBasics({ wechatQrLabel: e.target.value })}
                        placeholder="微信扫码联系"
                        className={secondaryInputClass}
                      />
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[10.5px] font-medium text-[#6E6E73]">
                        副标题 / 微信号备注（选填）
                      </span>
                      <input
                        data-testid="input-wechat-qr-sublabel"
                        value={basics.wechatQrSubLabel ?? ''}
                        onChange={(e) => updateBasics({ wechatQrSubLabel: e.target.value })}
                        placeholder="HR / 导师扫码添加"
                        className={secondaryInputClass}
                      />
                    </label>
                  </div>
                )}
                {renderQrPositionControls(
                  basics.wechatQrPosition,
                  (next) => updateBasics({ wechatQrPosition: next }),
                  'bg-[#07C160] text-white shadow-2xs',
                  'wechat-qr'
                )}
              </div>
            )}
          </div>

          {/* Personal Summary */}
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#6E6E73]">
                个人定位简介（选填，留空则不占用简历篇幅；选中文字按 ⌘B / Ctrl+B 加粗）
              </span>
              <button
                type="button"
                onClick={handleBoldSummary}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-black/[0.08] bg-white px-2 py-0.5 text-[11px] font-medium text-[#424245] hover:bg-black/[0.03] hover:text-[#1D1D1F]"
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
              className="w-full resize-y rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs leading-relaxed text-[#1D1D1F] placeholder:text-[#86868B] transition-all focus:border-[#0071E3] focus:ring-[3px] focus:ring-[#0071E3]/15 focus:outline-none"
            />
          </div>
        </div>
      )}
      {/* Interactive Portrait Crop Modal */}
      <PhotoCropModal
        open={cropSourceUrl !== null}
        sourceUrl={cropSourceUrl}
        shape={currentShape}
        versionCount={versions.length}
        defaultSyncAll
        onClose={closeCropModal}
        onConfirm={handleCropConfirm}
      />

      {/* WeChat QR Code Import & Smart Auto-Crop / Vectorize Modal */}
      <WechatQrImportModal
        open={wechatQrModalOpen}
        versionCount={versions.length}
        defaultPositionPreset={showAvatar ? 'bottom-right' : 'top-right'}
        initialLabel={basics.wechatQrLabel || '微信扫码联系'}
        initialSubLabel={basics.wechatQrSubLabel || ''}
        onClose={() => setWechatQrModalOpen(false)}
        onConfirm={({
          wechatQrPayload,
          wechatQrImage,
          wechatQrRenderMode,
          wechatQrLabel,
          wechatQrSubLabel,
          wechatQrPosition,
          syncAllVersions,
        }) => {
          const count = applyWechatQrToAllVersions(
            {
              wechatQrPayload,
              wechatQrImage,
              wechatQrRenderMode,
              wechatQrLabel,
              wechatQrSubLabel,
              wechatQrPosition,
            },
            { syncAll: syncAllVersions }
          );
          if (syncAllVersions && count > 1) {
            onNotify?.(`微信二维码已导入并同步至全部 ${count} 个投递版本（可在画布上直接拖拽微调位置）`);
          } else if (syncAllVersions) {
            onNotify?.('微信二维码已导入并存入全局履历池（可在画布上按住二维码自由拖拽）');
          } else {
            onNotify?.('微信二维码已导入并应用于当前版本（可在画布上按住自由拖拽）');
          }
        }}
      />
    </div>
  );
}
