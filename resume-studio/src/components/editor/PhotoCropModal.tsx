'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { Button, Modal } from '@/components/ui/primitives';
import { cn } from '@/lib/utils';
import type { AvatarShape } from '@/types/resume';

interface PhotoCropModalProps {
  open: boolean;
  sourceUrl: string | null;
  shape: AvatarShape;
  versionCount?: number;
  defaultSyncAll?: boolean;
  onClose: () => void;
  onConfirm: (croppedDataUrl: string, syncAllVersions: boolean) => void;
}

const PREVIEW_W = 220;
const PREVIEW_H_RECT = 286; // 1-inch ID ratio (25mm x 32.5mm)
const EXPORT_W_RECT = 300;
const EXPORT_H_RECT = 390;
const EXPORT_CIRCLE_SIZE = 360;

const BG_OPTIONS: ReadonlyArray<{ label: string; value: string }> = [
  { label: '纯白', value: '#FFFFFF' },
  { label: '柔灰', value: '#EDF2F7' },
  { label: '浅蓝底', value: '#DBEAFE' },
  { label: '深蓝底', value: '#1E3A8A' },
];

export function PhotoCropModal({
  open,
  sourceUrl,
  shape,
  versionCount = 1,
  defaultSyncAll = true,
  onClose,
  onConfirm,
}: PhotoCropModalProps): React.ReactElement {
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [dragging, setDragging] = useState<boolean>(false);
  const [syncAllVersions, setSyncAllVersions] = useState<boolean>(defaultSyncAll);

  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const previewH = shape === 'circle' ? PREVIEW_W : PREVIEW_H_RECT;
  const exportW = shape === 'circle' ? EXPORT_CIRCLE_SIZE : EXPORT_W_RECT;
  const exportH = shape === 'circle' ? EXPORT_CIRCLE_SIZE : EXPORT_H_RECT;

  useEffect(() => {
    if (!open || !sourceUrl) {
      setImageEl(null);
      return;
    }
    setSyncAllVersions(defaultSyncAll);
    const img = new Image();
    img.onload = () => {
      setImageEl(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = sourceUrl;
  }, [open, sourceUrl, defaultSyncAll]);

  const drawToCanvas = useCallback(
    (ctx: CanvasRenderingContext2D, width: number, height: number, img: HTMLImageElement) => {
      ctx.fillStyle = bgColor;
      ctx.fillRect(0, 0, width, height);

      const scaleCover = Math.max(width / img.width, height / img.height);
      const drawW = img.width * scaleCover * zoom;
      const drawH = img.height * scaleCover * zoom;

      const scaleFactor = width / PREVIEW_W;
      const cx = (width - drawW) / 2 + offset.x * scaleFactor;
      const cy = (height - drawH) / 2 + offset.y * scaleFactor;

      ctx.drawImage(img, cx, cy, drawW, drawH);
    },
    [bgColor, offset.x, offset.y, zoom]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageEl) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    drawToCanvas(ctx, PREVIEW_W, previewH, imageEl);
  }, [drawToCanvas, imageEl, previewH]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset({
      x: Math.max(-180, Math.min(180, dragStartRef.current.startX + dx)),
      y: Math.max(-200, Math.min(200, dragStartRef.current.startY + dy)),
    });
  };

  const handlePointerUp = (): void => {
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleConfirm = (): void => {
    if (!imageEl) return;
    const outCanvas = document.createElement('canvas');
    outCanvas.width = exportW;
    outCanvas.height = exportH;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    drawToCanvas(ctx, exportW, exportH, imageEl);
    const dataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
    onConfirm(dataUrl, syncAllVersions);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="调整与裁剪个人证件照"
      description={
        shape === 'circle'
          ? '所见即所得 1:1 圆形裁切，拖拽调整人像居中位置，滚轮或滑块缩放'
          : '所见即所得标准一寸裁切，拖拽调整人像居中位置，滚轮或滑块缩放'
      }
      maxWidthClassName="max-w-md"
    >
      <div className="flex flex-col items-center gap-4 text-xs">
        {/* Interactive WYSIWYG Canvas Viewport */}
        <div className="relative flex flex-col items-center">
          <div
            className={cn(
              'relative overflow-hidden border-2 border-[#0071E3]/75 bg-[#F5F5F7] shadow-lg select-none',
              shape === 'circle'
                ? 'rounded-full'
                : shape === 'rounded'
                  ? 'rounded-2xl'
                  : 'rounded-[4px]'
            )}
            style={{
              width: PREVIEW_W,
              height: previewH,
            }}
          >
            <canvas
              ref={canvasRef}
              width={PREVIEW_W}
              height={previewH}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onWheel={(e) => {
                e.preventDefault();
                setZoom((z) =>
                  Number(Math.min(2.6, Math.max(0.8, z - e.deltaY * 0.0012)).toFixed(2))
                );
              }}
              className={cn(
                'block h-full w-full touch-none',
                dragging ? 'cursor-grabbing' : 'cursor-grab'
              )}
            />
            {/* Subtle Rule-of-Thirds Portrait Guide */}
            <div className="pointer-events-none absolute inset-0 border border-white/40">
              <div className="absolute top-1/3 right-0 left-0 border-t border-dashed border-white/55" />
              <div className="absolute top-0 bottom-0 left-1/2 border-l border-dashed border-white/55" />
            </div>
          </div>
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-[#6E6E73]">
            <Move className="h-3 w-3 text-[#0071E3]" />
            <span>按住拖拽构图，滚轮或下方滑块缩放</span>
          </p>
        </div>

        {/* Zoom Slider & Background Swatches */}
        <div className="w-full space-y-2.5 rounded-2xl border border-black/[0.07] bg-[#F5F5F7]/85 p-3.5">
          <div className="flex items-center gap-2.5">
            <ZoomOut className="h-3.5 w-3.5 text-[#86868B]" />
            <input
              type="range"
              min={0.8}
              max={2.6}
              step={0.04}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="mac-slider flex-1 cursor-pointer"
            />
            <ZoomIn className="h-3.5 w-3.5 text-[#86868B]" />
            <span className="w-10 text-right font-mono text-[11px] font-semibold text-[#1D1D1F]">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <div className="space-y-1.5 pt-1">
            <span className="block text-[11px] text-[#6E6E73]">填充底色（透明图/留边适用）</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {BG_OPTIONS.map((bg) => (
                <button
                  key={bg.value}
                  type="button"
                  onClick={() => setBgColor(bg.value)}
                  className={cn(
                    'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-all',
                    bgColor === bg.value
                      ? 'border-[#0071E3] bg-[#0071E3]/[0.1] text-[#0071E3]'
                      : 'border-black/[0.09] bg-white text-[#424245] hover:border-black/[0.18]'
                  )}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: bg.value }}
                  />
                  <span>{bg.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Cross-Version Sync Toggle (Checked by default so 1 upload updates all versions) */}
        {versionCount > 1 && (
          <label className="flex w-full cursor-pointer items-start gap-2.5 rounded-xl border border-[#0071E3]/20 bg-[#0071E3]/[0.05] px-3 py-2.5 select-none transition-colors hover:bg-[#0071E3]/[0.08]">
            <input
              type="checkbox"
              data-testid="checkbox-crop-sync-all"
              checked={syncAllVersions}
              onChange={(e) => setSyncAllVersions(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer rounded accent-[#0071E3]"
            />
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-[#1D1D1F]">
                同步更新至全部 {versionCount} 个投递版本与履历池
              </div>
              <div className="mt-0.5 text-[10px] leading-snug text-[#6E6E73]">
                一次上传全版本通用；已单独关闭「展示照片」的无照/英文版本会保留隐藏状态
              </div>
            </div>
          </label>
        )}

        {/* Footer Actions */}
        <div className="flex w-full items-center justify-between">
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
          >
            <RotateCcw className="h-3 w-3" />
            复位位置
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={onClose}>
              取消
            </Button>
            <Button variant="primary" size="sm" disabled={!imageEl} onClick={handleConfirm}>
              {versionCount > 1 && syncAllVersions ? '确认并同步全版' : '确认应用照片'}
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
