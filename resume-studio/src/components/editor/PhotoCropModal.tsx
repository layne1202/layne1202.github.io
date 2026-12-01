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
  onClose: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const PREVIEW_W = 220;
const PREVIEW_H = 286; // 1-inch ID ratio (25mm x 32.5mm)
const EXPORT_W = 300;
const EXPORT_H = 390;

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
  onClose,
  onConfirm,
}: PhotoCropModalProps): React.ReactElement {
  const [imageEl, setImageEl] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [dragging, setDragging] = useState<boolean>(false);

  const dragStartRef = useRef<{ pointerX: number; pointerY: number; startX: number; startY: number } | null>(
    null
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !sourceUrl) {
      setImageEl(null);
      return;
    }
    const img = new Image();
    img.onload = () => {
      setImageEl(img);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = sourceUrl;
  }, [open, sourceUrl]);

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
    drawToCanvas(ctx, PREVIEW_W, PREVIEW_H, imageEl);
  }, [drawToCanvas, imageEl]);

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
    outCanvas.width = EXPORT_W;
    outCanvas.height = EXPORT_H;
    const ctx = outCanvas.getContext('2d');
    if (!ctx) return;
    drawToCanvas(ctx, EXPORT_W, EXPORT_H, imageEl);
    const dataUrl = outCanvas.toDataURL('image/jpeg', 0.9);
    onConfirm(dataUrl);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="调整与裁剪个人证件照"
      description="拖拽画面调整人像居中位置，滚动或滑动缩放；导出时自动压缩为高清一寸照"
      maxWidthClassName="max-w-md"
    >
      <div className="flex flex-col items-center gap-4 text-xs">
        {/* Interactive Canvas Viewport */}
        <div className="relative flex flex-col items-center">
          <div
            className={cn(
              'relative overflow-hidden border-2 border-blue-500/70 bg-slate-100 shadow-lg select-none',
              shape === 'circle'
                ? 'rounded-full'
                : shape === 'rounded'
                  ? 'rounded-xl'
                  : 'rounded-[3px]'
            )}
            style={{
              width: shape === 'circle' ? PREVIEW_W : PREVIEW_W,
              height: shape === 'circle' ? PREVIEW_W : PREVIEW_H,
            }}
          >
            <canvas
              ref={canvasRef}
              width={PREVIEW_W}
              height={PREVIEW_H}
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
                'block h-full w-full touch-none object-cover',
                dragging ? 'cursor-grabbing' : 'cursor-grab'
              )}
            />
            {/* Subtle Rule-of-Thirds Portrait Guide */}
            <div className="pointer-events-none absolute inset-0 border border-white/40">
              <div className="absolute top-1/3 right-0 left-0 border-t border-dashed border-white/50" />
              <div className="absolute top-0 bottom-0 left-1/2 border-l border-dashed border-white/50" />
            </div>
          </div>
          <p className="mt-2 inline-flex items-center gap-1 text-[11px] text-slate-500">
            <Move className="h-3 w-3 text-blue-600" />
            <span>按住拖拽构图，滚轮或下方滑块缩放</span>
          </p>
        </div>

        {/* Zoom Slider */}
        <div className="w-full space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-200/70">
          <div className="flex items-center gap-2">
            <ZoomOut className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="range"
              min={0.8}
              max={2.6}
              step={0.04}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 cursor-pointer accent-blue-600"
            />
            <ZoomIn className="h-3.5 w-3.5 text-slate-400" />
            <span className="w-10 text-right font-mono text-[11px] font-semibold text-slate-700">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          {/* Background Color Swatches (useful for transparent PNG / edge padding) */}
          <div className="space-y-1.5 pt-1">
            <span className="block text-[11px] text-slate-500">填充底色（透明图/留边适用）</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {BG_OPTIONS.map((bg) => (
                <button
                  key={bg.value}
                  type="button"
                  onClick={() => setBgColor(bg.value)}
                  className={cn(
                    'flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-all',
                    bgColor === bg.value
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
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
            <Button variant="secondary" size="sm" disabled={!imageEl} onClick={handleConfirm}>
              确认应用照片
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
