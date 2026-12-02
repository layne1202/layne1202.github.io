'use client';

import React, { useMemo } from 'react';
import QRCode from 'qrcode';
import { normalizeHex } from '@/lib/utils';
import type { ResumeVersion } from '@/types/resume';

interface QrBadgeProps {
  version: ResumeVersion;
  interactive?: boolean;
  onClick?: () => void;
}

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

export function ResumeQrBadge({
  version,
  interactive = false,
  onClick,
}: QrBadgeProps): React.ReactElement | null {
  const { basics, themeConfig } = version;
  const rawUrl = (basics.qrCodeUrl || basics.website || basics.github || '').trim();

  const normalizedUrl = useMemo(() => {
    if (!rawUrl) return '';
    return /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  }, [rawUrl]);

  const qrData = useMemo(
    () => (basics.showQrCode && normalizedUrl ? buildQrSvgPath(normalizedUrl) : null),
    [basics.showQrCode, normalizedUrl]
  );

  if (!basics.showQrCode || !qrData) return null;

  const primary = normalizeHex(themeConfig.primaryColor);
  const isEn = themeConfig.locale === 'en';
  const caption =
    basics.qrCodeLabel?.trim() || (isEn ? 'Portfolio / Publications' : '扫码查阅在线主页与论文');
  const shortHost = normalizedUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '');

  const rightMm = Math.max(8, Math.min(18, Math.round(themeConfig.pagePadding * 0.85)));
  const bottomMm = Math.max(5, Math.min(11, Math.round(themeConfig.pagePadding * 0.45)));

  return (
    <div
      data-resume-qr="true"
      data-testid="resume-qr-badge"
      onClick={interactive ? onClick : undefined}
      title={interactive ? '点击编辑纸质版矢量二维码链接与说明' : undefined}
      style={{
        right: `${rightMm}mm`,
        bottom: `${bottomMm}mm`,
        borderColor: `${primary}33`,
      }}
      className={`pointer-events-auto absolute z-10 flex items-center gap-2 rounded-lg border bg-white/95 px-2 py-1.5 shadow-[0_1px_4px_rgba(15,23,42,0.06)] ${
        interactive ? 'cursor-pointer transition-opacity hover:opacity-90' : ''
      }`}
    >
      <div className="max-w-[140px] text-right leading-tight">
        <p className="text-[8.5px] font-semibold" style={{ color: primary }}>
          {caption}
        </p>
        <p className="mt-0.5 truncate font-mono text-[7.5px] text-slate-500">
          {shortHost}
        </p>
      </div>
      <svg
        width="38"
        height="38"
        viewBox={`-1 -1 ${qrData.size + 2} ${qrData.size + 2}`}
        shapeRendering="crispEdges"
        aria-label={`QR code for ${shortHost}`}
        className="shrink-0 rounded-[2px] bg-white"
      >
        <path d={qrData.pathData} fill={primary} />
      </svg>
    </div>
  );
}
