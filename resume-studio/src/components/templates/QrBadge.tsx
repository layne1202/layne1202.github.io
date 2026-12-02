'use client';

import React, { useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { GripVertical } from 'lucide-react';
import { normalizeHex } from '@/lib/utils';
import { useResumeStore } from '@/stores/useResumeStore';
import type { QrCodePosition, QrPositionPreset, ResumeVersion } from '@/types/resume';

interface QrBadgeProps {
  version: ResumeVersion;
  interactive?: boolean;
  onClick?: () => void;
}

type QrKind = 'home' | 'wechat';

type CornerPreset = Exclude<QrPositionPreset, 'custom'>;

function buildQrSvgPath(url: string): { size: number; pathData: string } | null {
  try {
    const qr = QRCode.create(url, { errorCorrectionLevel: 'M' });
    const modules = qr.modules;
    const size = modules.size;
    const data = modules.data;
    const parts: string[] = [];

    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        if (data[row * size + col]) {
          parts.push(`M${col},${row}h1v1h-1z`);
        }
      }
    }
    return { size, pathData: parts.join('') };
  } catch {
    return null;
  }
}

function roundMm(val: number): number {
  return Math.round(val * 10) / 10;
}

function getCornerStyle(
  preset: CornerPreset,
  padMm: number
): React.CSSProperties {
  const sideMm = Math.max(8, Math.min(18, Math.round(padMm * 0.85)));
  const topMm = Math.max(6, Math.min(14, Math.round(padMm * 0.62)));
  const bottomMm = Math.max(5, Math.min(11, Math.round(padMm * 0.45)));

  switch (preset) {
    case 'top-right':
      return { top: `${topMm}mm`, right: `${sideMm}mm` };
    case 'top-left':
      return { top: `${topMm}mm`, left: `${sideMm}mm` };
    case 'bottom-left':
      return { bottom: `${bottomMm}mm`, left: `${sideMm}mm` };
    case 'bottom-right':
    default:
      return { bottom: `${bottomMm}mm`, right: `${sideMm}mm` };
  }
}

interface DraggableQrCardProps {
  kind: QrKind;
  paperWidthMm: number;
  interactive: boolean;
  position: QrCodePosition;
  containerStyle?: React.CSSProperties;
  borderColor: string;
  compact: boolean;
  showLabel: boolean;
  showBorder: boolean;
  isWechat: boolean;
  caption: string;
  subCaption: string;
  captionColor: string;
  qrSvg?: { size: number; pathData: string; fill: string } | null;
  qrImgSrc?: string;
  testId: string;
  onClick?: () => void;
  onCommitPosition: (next: QrCodePosition) => void;
}

function DraggableQrCard({
  kind,
  paperWidthMm,
  interactive,
  position,
  containerStyle,
  borderColor,
  compact,
  showLabel,
  showBorder,
  isWechat,
  caption,
  subCaption,
  captionColor,
  qrSvg,
  qrImgSrc,
  testId,
  onClick,
  onCommitPosition,
}: DraggableQrCardProps): React.ReactElement {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [dragState, setDragState] = useState<{
    xMm: number;
    yMm: number;
    dxMm: number;
    dyMm: number;
  } | null>(null);

  const isDragging = dragState !== null;
  const isCustom = position.preset === 'custom' && typeof position.xMm === 'number' && typeof position.yMm === 'number';

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!interactive || event.button !== 0) return;
    const cardEl = cardRef.current;
    if (!cardEl) return;

    const stageEl =
      cardEl.closest<HTMLElement>('[data-resume-paper-stage="true"]') ??
      cardEl.parentElement;
    if (!stageEl) return;

    const stageRect = stageEl.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    if (stageRect.width < 100) return;

    // Paper physical width (210mm A4 or 215.9mm US Letter) regardless of CSS zoom scale
    const mmPerPx = paperWidthMm / stageRect.width;
    const stageHeightMm = stageRect.height * mmPerPx;
    const cardWidthMm = cardRect.width * mmPerPx;
    const cardHeightMm = cardRect.height * mmPerPx;

    const initialXMm = (cardRect.left - stageRect.left) * mmPerPx;
    const initialYMm = (cardRect.top - stageRect.top) * mmPerPx;
    const startClientX = event.clientX;
    const startClientY = event.clientY;

    let movedEnough = false;
    let latestXMm = initialXMm;
    let latestYMm = initialYMm;

    event.stopPropagation();

    const handleMove = (e: PointerEvent): void => {
      const dxPx = e.clientX - startClientX;
      const dyPx = e.clientY - startClientY;
      if (!movedEnough && Math.hypot(dxPx, dyPx) < 4) return;
      movedEnough = true;

      const maxX = Math.max(4, paperWidthMm - cardWidthMm - 3);
      const maxY = Math.max(4, stageHeightMm - cardHeightMm - 3);
      latestXMm = roundMm(Math.max(3, Math.min(maxX, initialXMm + dxPx * mmPerPx)));
      latestYMm = roundMm(Math.max(3, Math.min(maxY, initialYMm + dyPx * mmPerPx)));
      setDragState({
        xMm: latestXMm,
        yMm: latestYMm,
        dxMm: roundMm(latestXMm - initialXMm),
        dyMm: roundMm(latestYMm - initialYMm),
      });
    };

    const handleUp = (): void => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      setDragState(null);

      if (movedEnough) {
        onCommitPosition({
          ...position,
          preset: 'custom',
          xMm: latestXMm,
          yMm: latestYMm,
        });
      } else {
        onClick?.();
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
  };

  const baseStyle: React.CSSProperties = isCustom
    ? {
        position: 'absolute',
        left: `${position.xMm}mm`,
        top: `${position.yMm}mm`,
        zIndex: 12,
        ...(showBorder ? { borderColor } : {}),
      }
    : {
        ...containerStyle,
        ...(showBorder ? { borderColor } : {}),
      };

  const resolvedStyle: React.CSSProperties = isDragging
    ? {
        ...baseStyle,
        transform: `translate(${dragState.dxMm}mm, ${dragState.dyMm}mm)`,
        zIndex: 35,
        ...(showBorder ? { borderColor: '#0071E3' } : {}),
      }
    : baseStyle;

  const qrSize = !showLabel ? 46 : compact ? 42 : 38;

  const qrGraphic = qrSvg ? (
    <svg
      width={qrSize}
      height={qrSize}
      viewBox={`-1 -1 ${qrSvg.size + 2} ${qrSvg.size + 2}`}
      shapeRendering="crispEdges"
      aria-label={isWechat ? 'WeChat contact QR code' : `QR code for ${subCaption}`}
      className="shrink-0 rounded-[2px] bg-white"
    >
      <path d={qrSvg.pathData} fill={qrSvg.fill} />
    </svg>
  ) : qrImgSrc ? (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={qrImgSrc}
      alt="微信联系二维码"
      data-resume-qr-img="true"
      style={{ width: `${qrSize}px`, height: `${qrSize}px` }}
      className="shrink-0 rounded-[2px] bg-white object-contain"
    />
  ) : null;

  const frameClass = showBorder
    ? 'rounded-lg border bg-white/95 shadow-[0_1px_4px_rgba(15,23,42,0.06)]'
    : 'rounded-[3px] bg-white/95';

  const layoutPaddingClass = !showLabel
    ? showBorder
      ? 'flex items-center justify-center p-1.5'
      : 'flex items-center justify-center p-0.5'
    : compact
      ? 'flex flex-col items-center gap-0.5 px-1.5 py-1.5 text-center'
      : 'flex items-center gap-2 px-2 py-1.5';

  return (
    <div
      ref={cardRef}
      data-resume-qr="true"
      data-qr-kind={kind}
      data-qr-show-label={showLabel ? 'true' : 'false'}
      data-qr-show-border={showBorder ? 'true' : 'false'}
      data-testid={testId}
      onPointerDown={handlePointerDown}
      title={
        interactive
          ? '按住可自由拖拽调整位置；单击打开设置面板修改位置、标题或边框'
          : undefined
      }
      style={resolvedStyle}
      className={`group pointer-events-auto relative select-none ${frameClass} ${layoutPaddingClass} ${
        interactive
          ? isDragging
            ? 'cursor-grabbing ring-2 ring-[#0071E3]/35 shadow-lg'
            : 'cursor-grab transition-shadow hover:ring-2 hover:ring-[#0071E3]/25'
          : ''
      }`}
    >
      {/* Interactive Hover / Drag Coordinate Pill (excluded from PNG & PDF print) */}
      {interactive && (
        <div
          data-exclude-from-png="true"
          className={`no-print pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[9px] font-medium text-white shadow-xs transition-opacity ${
            isDragging
              ? 'bg-[#0071E3] opacity-100'
              : 'bg-[#1D1D1F]/80 opacity-0 group-hover:opacity-100'
          }`}
        >
          {isDragging ? (
            <span className="font-mono">
              {dragState.xMm}mm, {dragState.yMm}mm
            </span>
          ) : (
            <span className="inline-flex items-center gap-0.5">
              <GripVertical className="h-2.5 w-2.5" />
              按住拖拽
            </span>
          )}
        </div>
      )}

      {!showLabel ? (
        qrGraphic
      ) : compact ? (
        <>
          {qrGraphic}
          <p
            className="max-w-[64px] truncate text-[7.5px] leading-tight font-semibold"
            style={{ color: captionColor }}
          >
            {isWechat && (
              <span
                className="mr-0.5 inline-block h-1 w-1 rounded-full align-middle"
                style={{ backgroundColor: '#07C160' }}
              />
            )}
            {caption}
          </p>
        </>
      ) : (
        <>
          <div className="max-w-[122px] text-right leading-tight">
            <p
              className="inline-flex items-center justify-end gap-1 text-[8.5px] font-semibold"
              style={{ color: captionColor }}
            >
              {isWechat && (
                <span
                  className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: '#07C160' }}
                />
              )}
              <span className="truncate">{caption}</span>
            </p>
            <p className="mt-0.5 truncate font-mono text-[7.5px] text-slate-500">
              {subCaption}
            </p>
          </div>
          {qrGraphic}
        </>
      )}
    </div>
  );
}

export function ResumeQrBadge({
  version,
  interactive = false,
  onClick,
}: QrBadgeProps): React.ReactElement | null {
  const { basics, themeConfig } = version;
  const isEn = themeConfig.locale === 'en';
  const primary = normalizeHex(themeConfig.primaryColor);

  // 1. Homepage / ORCID Vector QR
  const rawHomeUrl = (basics.qrCodeUrl || basics.website || basics.github || '').trim();
  const normalizedHomeUrl = useMemo(() => {
    if (!rawHomeUrl) return '';
    return /^https?:\/\//i.test(rawHomeUrl) ? rawHomeUrl : `https://${rawHomeUrl}`;
  }, [rawHomeUrl]);

  const homeQrData = useMemo(
    () => (basics.showQrCode && normalizedHomeUrl ? buildQrSvgPath(normalizedHomeUrl) : null),
    [basics.showQrCode, normalizedHomeUrl]
  );

  // 2. WeChat Contact QR
  const wantWechat = Boolean(
    basics.showWechatQr && (basics.wechatQrPayload || basics.wechatQrImage)
  );
  const useWechatVector = Boolean(
    wantWechat && basics.wechatQrPayload && basics.wechatQrRenderMode !== 'image'
  );
  const wechatVectorData = useMemo(
    () =>
      useWechatVector && basics.wechatQrPayload
        ? buildQrSvgPath(basics.wechatQrPayload)
        : null,
    [useWechatVector, basics.wechatQrPayload]
  );
  const hasWechatBadge = Boolean(
    wantWechat && (wechatVectorData || basics.wechatQrImage)
  );

  if (!homeQrData && !hasWechatBadge) return null;

  const homePos: QrCodePosition = basics.qrCodePosition ?? { preset: 'bottom-right' };
  const wechatPos: QrCodePosition = basics.wechatQrPosition ?? { preset: 'bottom-right' };

  const homeCaption =
    basics.qrCodeLabel?.trim() || (isEn ? 'Portfolio / Publications' : '扫码查阅在线主页与论文');
  const homeShortHost = normalizedHomeUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '');

  const wechatCaption =
    basics.wechatQrLabel?.trim() || (isEn ? 'WeChat Contact' : '微信扫码联系');
  const wechatSub =
    basics.wechatQrSubLabel?.trim() || (isEn ? 'Scan to connect' : 'HR / 导师扫码添加');

  const commitHomePos = (next: QrCodePosition): void => {
    useResumeStore.getState().updateBasics({ qrCodePosition: next });
  };
  const commitWechatPos = (next: QrCodePosition): void => {
    useResumeStore.getState().updateBasics({ wechatQrPosition: next });
  };

  // Group both badges cleanly side-by-side when BOTH share the exact same corner preset
  const bothShareCorner =
    Boolean(homeQrData && hasWechatBadge) &&
    homePos.preset !== 'custom' &&
    homePos.preset === wechatPos.preset;

  const paperWidthMm = themeConfig.paperSize === 'letter' ? 215.9 : 210;

  const renderHomeCard = (standaloneStyle?: React.CSSProperties): React.ReactElement | null =>
    homeQrData ? (
      <DraggableQrCard
        kind="home"
        paperWidthMm={paperWidthMm}
        interactive={interactive}
        position={homePos}
        containerStyle={standaloneStyle}
        borderColor={`${primary}33`}
        compact={Boolean(homePos.compact)}
        showLabel={Boolean(homePos.showLabel)}
        showBorder={Boolean(homePos.showBorder)}
        isWechat={false}
        caption={homeCaption}
        subCaption={homeShortHost}
        captionColor={primary}
        qrSvg={{ ...homeQrData, fill: primary }}
        testId="resume-home-qr-card"
        onClick={onClick}
        onCommitPosition={commitHomePos}
      />
    ) : null;

  const renderWechatCard = (standaloneStyle?: React.CSSProperties): React.ReactElement | null =>
    hasWechatBadge ? (
      <DraggableQrCard
        kind="wechat"
        paperWidthMm={paperWidthMm}
        interactive={interactive}
        position={wechatPos}
        containerStyle={standaloneStyle}
        borderColor="rgba(7, 193, 96, 0.34)"
        compact={Boolean(wechatPos.compact)}
        showLabel={Boolean(wechatPos.showLabel)}
        showBorder={Boolean(wechatPos.showBorder)}
        isWechat
        caption={wechatCaption}
        subCaption={wechatSub}
        captionColor="#069E4E"
        qrSvg={wechatVectorData ? { ...wechatVectorData, fill: '#111827' } : null}
        qrImgSrc={!wechatVectorData ? basics.wechatQrImage : undefined}
        testId="resume-wechat-qr-card"
        onClick={onClick}
        onCommitPosition={commitWechatPos}
      />
    ) : null;

  if (bothShareCorner) {
    const sharedCorner = homePos.preset as CornerPreset;
    return (
      <div
        data-testid="resume-qr-badge"
        style={getCornerStyle(sharedCorner, themeConfig.pagePadding)}
        className="pointer-events-none absolute z-10 flex items-center gap-2"
      >
        {renderHomeCard()}
        {renderWechatCard()}
      </div>
    );
  }

  return (
    <div data-testid="resume-qr-badge" className="pointer-events-none absolute inset-0 z-10">
      {renderHomeCard(
        homePos.preset === 'custom'
          ? undefined
          : {
              position: 'absolute',
              ...getCornerStyle(homePos.preset, themeConfig.pagePadding),
            }
      )}
      {renderWechatCard(
        wechatPos.preset === 'custom'
          ? undefined
          : {
              position: 'absolute',
              ...getCornerStyle(wechatPos.preset, themeConfig.pagePadding),
            }
      )}
    </div>
  );
}
