'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardPaste,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  QrCode,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { Button } from '@/components/ui/primitives';
import {
  processUploadedWechatQr,
  renderAdjustedWechatQr,
  type ProcessedWechatQrResult,
} from '@/lib/qrImageUtils';
import { cn } from '@/lib/utils';
import type { QrCodePosition, QrPositionPreset } from '@/types/resume';

interface WechatQrImportModalProps {
  open: boolean;
  versionCount: number;
  defaultPositionPreset?: Exclude<QrPositionPreset, 'custom'>;
  initialLabel?: string;
  initialSubLabel?: string;
  onClose: () => void;
  onConfirm: (result: {
    wechatQrPayload?: string;
    wechatQrImage: string;
    wechatQrRenderMode: 'vector' | 'image';
    wechatQrLabel: string;
    wechatQrSubLabel: string;
    wechatQrPosition: QrCodePosition;
    syncAllVersions: boolean;
  }) => void;
}

const MODAL_POSITION_PRESETS: ReadonlyArray<{
  id: Exclude<QrPositionPreset, 'custom'>;
  label: string;
}> = [
  { id: 'top-right', label: '开头右上角' },
  { id: 'top-left', label: '开头左上角' },
  { id: 'bottom-right', label: '页脚右下角' },
  { id: 'bottom-left', label: '页脚左下角' },
];

function buildPreviewVectorSvg(payload: string): { size: number; pathData: string } | null {
  try {
    const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size;
    const data = qr.modules.data;
    const parts: string[] = [];
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (data[r * size + c]) parts.push(`M${c},${r}h1v1h-1z`);
      }
    }
    return { size, pathData: parts.join('') };
  } catch {
    return null;
  }
}

export function WechatQrImportModal({
  open,
  versionCount,
  defaultPositionPreset = 'top-right',
  initialLabel = '微信扫码联系',
  initialSubLabel = '',
  onClose,
  onConfirm,
}: WechatQrImportModalProps): React.ReactElement | null {
  const [processing, setProcessing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessedWechatQrResult | null>(null);
  const [renderMode, setRenderMode] = useState<'vector' | 'image'>('vector');
  const [croppedPreview, setCroppedPreview] = useState<string>('');
  const [zoom, setZoom] = useState<number>(1.35);
  const [offsetX, setOffsetX] = useState<number>(0);
  const [offsetY, setOffsetY] = useState<number>(0);
  const [label, setLabel] = useState<string>(initialLabel);
  const [subLabel, setSubLabel] = useState<string>(initialSubLabel);
  const [posPreset, setPosPreset] =
    useState<Exclude<QrPositionPreset, 'custom'>>(defaultPositionPreset);
  const [compactStyle, setCompactStyle] = useState<boolean>(false);
  const [showLabel, setShowLabel] = useState<boolean>(false);
  const [showBorder, setShowBorder] = useState<boolean>(false);
  const [syncAll, setSyncAll] = useState<boolean>(true);
  const [dragActive, setDragActive] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setLabel(initialLabel || '微信扫码联系');
    setSubLabel(initialSubLabel || '');
    setPosPreset(defaultPositionPreset);
    setCompactStyle(defaultPositionPreset === 'top-right' || defaultPositionPreset === 'top-left');
    setShowLabel(false);
    setShowBorder(false);
    setSyncAll(true);
  }, [open, initialLabel, initialSubLabel, defaultPositionPreset]);

  const handleFile = async (file: File): Promise<void> => {
    setProcessing(true);
    setErrorMsg(null);
    try {
      const processed = await processUploadedWechatQr(file);
      setResult(processed);
      setCroppedPreview(processed.croppedDataUrl);
      setRenderMode(processed.payload ? 'vector' : 'image');
      setZoom(1.35);
      setOffsetX(0);
      setOffsetY(0);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '解析二维码图片失败，请重试');
    } finally {
      setProcessing(false);
    }
  };

  // Support Ctrl+V / ⌘V direct clipboard paste of WeChat QR screenshot
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent): void => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open]);

  const handleManualAdjust = async (
    nextZoom: number,
    nextX: number,
    nextY: number
  ): Promise<void> => {
    setZoom(nextZoom);
    setOffsetX(nextX);
    setOffsetY(nextY);
    if (!result?.originalDataUrl) return;
    try {
      const updated = await renderAdjustedWechatQr(result.originalDataUrl, nextZoom, nextX, nextY);
      setCroppedPreview(updated);
    } catch {
      // ignore adjustment error
    }
  };

  if (!open) return null;

  const vectorSvg =
    result?.payload && renderMode === 'vector' ? buildPreviewVectorSvg(result.payload) : null;

  const handleConfirm = (): void => {
    if (!result) return;
    onConfirm({
      wechatQrPayload: result.payload,
      wechatQrImage: croppedPreview || result.croppedDataUrl,
      wechatQrRenderMode: result.payload ? renderMode : 'image',
      wechatQrLabel: label.trim() || '微信扫码联系',
      wechatQrSubLabel: subLabel.trim(),
      wechatQrPosition: {
        preset: posPreset,
        compact: compactStyle,
        showLabel,
        showBorder,
      },
      syncAllVersions: syncAll,
    });
    setResult(null);
    onClose();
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
        aria-label="导入微信联系二维码"
        data-testid="wechat-qr-import-modal"
        className="animate-mac-pop flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-[22px] border border-black/[0.08] bg-white shadow-[0_32px_90px_-24px_rgba(15,23,42,0.42)]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#FBFBFD] px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#07C160]/12 text-[#07C160]">
              <MessageCircle className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
                导入微信二维码（HR 扫码直加好友）
              </h2>
              <p className="text-[11px] text-[#86868B]">
                直接上传手机微信保存的「我的二维码」整张卡片图或截图，自动智能识别裁边并压缩
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭微信二维码导入弹窗"
            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-[#86868B] transition-colors hover:bg-black/[0.06] hover:text-[#1D1D1F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="workbench-scroll min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-xs">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            data-testid="input-wechat-qr-file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void handleFile(f);
            }}
            className="hidden"
          />

          {/* Dropzone / Upload Area */}
          {!result ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void handleFile(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all',
                dragActive
                  ? 'border-[#07C160] bg-[#07C160]/[0.06]'
                  : 'border-black/[0.12] bg-[#FBFBFD] hover:border-[#07C160]/60 hover:bg-[#07C160]/[0.03]'
              )}
            >
              {processing ? (
                <>
                  <Loader2 className="h-7 w-7 animate-spin text-[#07C160]" />
                  <p className="mt-3 font-medium text-[#1D1D1F]">正在智能识别并自动裁切微信二维码…</p>
                </>
              ) : (
                <>
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#07C160]/12 text-[#07C160]">
                    <Upload className="h-5.5 w-5.5" />
                  </div>
                  <p className="mt-3 text-[13px] font-semibold text-[#1D1D1F]">
                    点击选择微信二维码图片，或拖拽到此区域
                  </p>
                  <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#6E6E73]">
                    <ClipboardPaste className="h-3.5 w-3.5 text-[#0071E3]" />
                    也支持电脑微信截图后直接按 <kbd className="rounded bg-black/[0.06] px-1 font-mono">Ctrl+V</kbd> / <kbd className="rounded bg-black/[0.06] px-1 font-mono">⌘V</kbd> 粘贴
                  </p>
                  <p className="mt-2 text-[10.5px] text-[#86868B]">
                    无需提前手动裁剪：自动定位名片中的二维码区域并剔除周围白边与昵称，纯本地处理不经任何第三方
                  </p>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Auto-Detection Status Banner */}
              <div
                className={cn(
                  'flex items-start justify-between gap-3 rounded-2xl border p-3',
                  result.payload
                    ? 'border-[#07C160]/30 bg-[#07C160]/[0.07] text-[#065F46]'
                    : 'border-[#0071E3]/25 bg-[#0071E3]/[0.05] text-[#005BB5]'
                )}
              >
                <div className="flex items-start gap-2">
                  {result.payload ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#07C160]" />
                  ) : (
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#0071E3]" />
                  )}
                  <div>
                    <p className="font-semibold">
                      {result.payload
                        ? '已自动识别微信名片二维码并精准去除外围白边'
                        : '已导入二维码图片（可使用下方滑块微调裁剪范围）'}
                    </p>
                    <p className="mt-0.5 text-[11px] opacity-85">
                      {result.payload
                        ? '默认采用「纯矢量 SVG 重建」，打印放大任意倍数均零锯齿且几乎不占云端体积；也可切换保留原图（含头像）。'
                        : '个性化/艺术样式二维码将直接以高清压缩方图嵌入，确保手机微信清晰扫码。'}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="xs"
                  onClick={() => fileInputRef.current?.click()}
                  className="shrink-0 bg-white"
                >
                  <RefreshCw className="h-3 w-3" />
                  重选图片
                </Button>
              </div>

              {/* Render Mode Selector (when payload is decoded) */}
              {result.payload && (
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.05] p-1">
                  <button
                    type="button"
                    data-testid="btn-wechat-mode-vector"
                    onClick={() => setRenderMode('vector')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all',
                      renderMode === 'vector'
                        ? 'bg-white text-[#07C160] shadow-xs'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    <span>纯矢量高清重建（推荐）</span>
                  </button>
                  <button
                    type="button"
                    data-testid="btn-wechat-mode-image"
                    onClick={() => setRenderMode('image')}
                    className={cn(
                      'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all',
                      renderMode === 'image'
                        ? 'bg-white text-[#1D1D1F] shadow-xs'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    )}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>自动裁剪原图（保留头像）</span>
                  </button>
                </div>
              )}

              {/* Live Badge Preview + Optional Label / Crop Adjuster */}
              <div className="grid grid-cols-1 gap-4 rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-4 sm:grid-cols-[auto_1fr] sm:items-center">
                {/* Preview Box */}
                <div className="flex flex-col items-center gap-2">
                  <div
                    className={cn(
                      'bg-white transition-all',
                      showBorder
                        ? 'rounded-xl border border-[#07C160]/35 shadow-xs'
                        : 'rounded-[4px]',
                      !showLabel
                        ? showBorder
                          ? 'p-2'
                          : 'p-1'
                        : compactStyle
                          ? 'flex flex-col items-center gap-1 px-2.5 py-2 text-center'
                          : 'flex items-center gap-2.5 px-3 py-2'
                    )}
                  >
                    {showLabel && !compactStyle && (
                      <div className="max-w-[120px] text-right leading-tight">
                        <p className="inline-flex items-center justify-end gap-1 text-[10px] font-semibold text-[#07C160]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#07C160]" />
                          <span>{label || '微信扫码联系'}</span>
                        </p>
                        <p className="mt-0.5 truncate text-[9px] text-[#6E6E73]">
                          {subLabel || 'HR / 导师扫码加微信'}
                        </p>
                      </div>
                    )}
                    {renderMode === 'vector' && vectorSvg ? (
                      <svg
                        width="60"
                        height="60"
                        viewBox={`-1 -1 ${vectorSvg.size + 2} ${vectorSvg.size + 2}`}
                        shapeRendering="crispEdges"
                        className="shrink-0 rounded-[3px] bg-white"
                      >
                        <path d={vectorSvg.pathData} fill="#111827" />
                      </svg>
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={croppedPreview}
                        alt="微信二维码预览"
                        className="h-[60px] w-[60px] shrink-0 rounded-[3px] bg-white object-contain"
                      />
                    )}
                    {showLabel && compactStyle && (
                      <p className="max-w-[78px] truncate text-[9px] font-semibold text-[#07C160]">
                        <span className="mr-0.5 inline-block h-1.5 w-1.5 rounded-full bg-[#07C160] align-middle" />
                        {label || '微信扫码联系'}
                      </p>
                    )}
                  </div>
                  <span className="text-[10px] text-[#86868B]">
                    实际纸面渲染效果（默认极简纯码 · 可试扫）
                  </span>
                </div>

                {/* Display Toggles + Optional Label & Crop Sliders */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-black/[0.06] bg-white px-3 py-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#1D1D1F] select-none">
                      <input
                        type="checkbox"
                        checked={showLabel}
                        onChange={(e) => setShowLabel(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#07C160]"
                      />
                      <span>显示引导标题</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#1D1D1F] select-none">
                      <input
                        type="checkbox"
                        checked={showBorder}
                        onChange={(e) => setShowBorder(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#07C160]"
                      />
                      <span>显示边框</span>
                    </label>
                    {showLabel && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-[#515154] select-none">
                        <input
                          type="checkbox"
                          checked={compactStyle}
                          onChange={(e) => setCompactStyle(e.target.checked)}
                          className="h-3.5 w-3.5 rounded accent-[#07C160]"
                        />
                        <span>紧凑竖排</span>
                      </label>
                    )}
                  </div>

                  {showLabel ? (
                    <>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-medium text-[#515154]">
                          引导主标题
                        </span>
                        <input
                          value={label}
                          onChange={(e) => setLabel(e.target.value)}
                          placeholder="微信扫码联系"
                          className="h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#07C160] focus:outline-none"
                        />
                      </label>
                      {!compactStyle && (
                        <label className="block">
                          <span className="mb-1 block text-[11px] font-medium text-[#515154]">
                            副标题 / 微信号备注（选填）
                          </span>
                          <input
                            value={subLabel}
                            onChange={(e) => setSubLabel(e.target.value)}
                            placeholder="如：扫码添加微信 / WeChat ID"
                            className="h-8 w-full rounded-lg border border-black/[0.1] bg-white px-2.5 text-xs text-[#1D1D1F] focus:border-[#07C160] focus:outline-none"
                          />
                        </label>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] leading-relaxed text-[#6E6E73]">
                      当前为<strong>极简纯二维码</strong>（无标题、无边框），直接融入简历空白处，视觉最干净；如需添加提示文字或外框，可随时勾选上方开关。
                    </p>
                  )}

                  {renderMode === 'image' && (
                    <div className="space-y-1.5 rounded-xl border border-black/[0.06] bg-white p-2.5">
                      <div className="flex items-center justify-between text-[10.5px] text-[#6E6E73]">
                        <span>裁剪缩放微调</span>
                        <span className="font-mono">{Math.round(zoom * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={3}
                        step={0.05}
                        value={zoom}
                        onChange={(e) =>
                          void handleManualAdjust(Number(e.target.value), offsetX, offsetY)
                        }
                        className="mac-slider w-full cursor-pointer"
                      />
                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        <label className="block text-[10px] text-[#86868B]">
                          水平偏移
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.05}
                            value={offsetX}
                            onChange={(e) =>
                              void handleManualAdjust(zoom, Number(e.target.value), offsetY)
                            }
                            className="mac-slider mt-1 w-full cursor-pointer"
                          />
                        </label>
                        <label className="block text-[10px] text-[#86868B]">
                          垂直偏移
                          <input
                            type="range"
                            min={-1}
                            max={1}
                            step={0.05}
                            value={offsetY}
                            onChange={(e) =>
                              void handleManualAdjust(zoom, offsetX, Number(e.target.value))
                            }
                            className="mac-slider mt-1 w-full cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Initial Placement Picker (Header Corners or Footer) */}
              <div className="space-y-2 rounded-xl border border-black/[0.07] bg-white p-3">
                <span className="block text-[11px] font-semibold text-[#1D1D1F]">
                  初始摆放位置（应用后可在简历纸面上直接按住拖拽到任意位置）
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {MODAL_POSITION_PRESETS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setPosPreset(opt.id);
                        setCompactStyle(opt.id === 'top-right' || opt.id === 'top-left');
                      }}
                      className={cn(
                        'cursor-pointer rounded-lg py-1.5 text-[11px] font-medium transition-all',
                        posPreset === opt.id
                          ? 'bg-[#07C160] text-white shadow-2xs'
                          : 'bg-[#F5F5F7] text-[#515154] hover:bg-black/[0.08]'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Cross-Version Shared Sync Toggle */}
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#0071E3]/20 bg-[#0071E3]/[0.04] px-3.5 py-2.5 select-none">
                <div>
                  <span className="font-semibold text-[#1D1D1F]">
                    同步更新至全部 {versionCount} 个简历版本与履历池
                  </span>
                  <p className="mt-0.5 text-[10.5px] text-[#6E6E73]">
                    一次导入、全版本通用（英文/海外简历默认保持隐藏，可按版本独立开关显示）
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={syncAll}
                  onChange={(e) => setSyncAll(e.target.checked)}
                  className="h-4 w-4 shrink-0 cursor-pointer rounded accent-[#0071E3]"
                />
              </label>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl border border-[#FF3B30]/25 bg-[#FF3B30]/[0.06] px-3.5 py-2 text-xs text-[#D70015]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-black/[0.06] bg-[#FBFBFD] px-5 py-3">
          <span className="text-[11px] text-[#86868B]">
            开启隐私脱敏模式时，微信二维码会自动打码隐藏
          </span>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              取消
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!result || processing}
              data-testid="btn-confirm-wechat-qr"
              onClick={handleConfirm}
            >
              <Check className="h-3.5 w-3.5" />
              应用微信二维码
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
