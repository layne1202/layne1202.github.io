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

  // 2. WeChat Contact QR (either reconstructed vector SVG from decoded payload OR cropped crisp image)
  const wantWechat = Boolean(
    basics.showWechatQr && (basics.wechatQrPayload || basics.wechatQrImage)
  );
  const useWechatVector = Boolean(
    wantWechat &&
      basics.wechatQrPayload &&
      basics.wechatQrRenderMode !== 'image'
  );
  const wechatVectorData = useMemo(
    () => (useWechatVector && basics.wechatQrPayload ? buildQrSvgPath(basics.wechatQrPayload) : null),
    [useWechatVector, basics.wechatQrPayload]
  );
  const hasWechatBadge = Boolean(
    wantWechat && (wechatVectorData || basics.wechatQrImage)
  );

  if (!homeQrData && !hasWechatBadge) return null;

  const homeCaption =
    basics.qrCodeLabel?.trim() || (isEn ? 'Portfolio / Publications' : '扫码查阅在线主页与论文');
  const homeShortHost = normalizedHomeUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '');

  const wechatCaption =
    basics.wechatQrLabel?.trim() || (isEn ? 'WeChat Contact' : '微信扫码联系');
  const wechatSub =
    basics.wechatQrSubLabel?.trim() || (isEn ? 'Scan to connect' : 'HR / 导师扫码添加');

  const rightMm = Math.max(8, Math.min(18, Math.round(themeConfig.pagePadding * 0.85)));
  const bottomMm = Math.max(5, Math.min(11, Math.round(themeConfig.pagePadding * 0.45)));

  return (
    <div
      data-resume-qr="true"
      data-testid="resume-qr-badge"
      style={{
        right: `${rightMm}mm`,
        bottom: `${bottomMm}mm`,
      }}
      className="pointer-events-auto absolute z-10 flex items-center gap-2"
    >
      {/* Badge A: Homepage / ORCID Vector QR */}
      {homeQrData && (
        <div
          data-testid="resume-home-qr-card"
          onClick={interactive ? onClick : undefined}
          title={interactive ? '点击编辑个人主页 / ORCID 矢量二维码' : undefined}
          style={{ borderColor: `${primary}33` }}
          className={`flex items-center gap-2 rounded-lg border bg-white/95 px-2 py-1.5 shadow-[0_1px_4px_rgba(15,23,42,0.06)] ${
            interactive ? 'cursor-pointer transition-opacity hover:opacity-90' : ''
          }`}
        >
          <div className="max-w-[126px] text-right leading-tight">
            <p className="text-[8.5px] font-semibold" style={{ color: primary }}>
              {homeCaption}
            </p>
            <p className="mt-0.5 truncate font-mono text-[7.5px] text-slate-500">
              {homeShortHost}
            </p>
          </div>
          <svg
            width="38"
            height="38"
            viewBox={`-1 -1 ${homeQrData.size + 2} ${homeQrData.size + 2}`}
            shapeRendering="crispEdges"
            aria-label={`QR code for ${homeShortHost}`}
            className="shrink-0 rounded-[2px] bg-white"
          >
            <path d={homeQrData.pathData} fill={primary} />
          </svg>
        </div>
      )}

      {/* Badge B: WeChat Contact QR (Vector or Cropped Image) */}
      {hasWechatBadge && (
        <div
          data-testid="resume-wechat-qr-card"
          onClick={interactive ? onClick : undefined}
          title={interactive ? '点击更换或调整微信联系二维码' : undefined}
          style={{ borderColor: 'rgba(7, 193, 96, 0.34)' }}
          className={`flex items-center gap-2 rounded-lg border bg-white/95 px-2 py-1.5 shadow-[0_1px_4px_rgba(15,23,42,0.06)] ${
            interactive ? 'cursor-pointer transition-opacity hover:opacity-90' : ''
          }`}
        >
          <div className="max-w-[116px] text-right leading-tight">
            <p className="inline-flex items-center justify-end gap-1 text-[8.5px] font-semibold text-[#069E4E]">
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: '#07C160' }}
              />
              <span className="truncate">{wechatCaption}</span>
            </p>
            <p className="mt-0.5 truncate text-[7.5px] text-slate-500">
              {wechatSub}
            </p>
          </div>
          {wechatVectorData ? (
            <svg
              width="38"
              height="38"
              viewBox={`-1 -1 ${wechatVectorData.size + 2} ${wechatVectorData.size + 2}`}
              shapeRendering="crispEdges"
              aria-label="WeChat contact QR code"
              className="shrink-0 rounded-[2px] bg-white"
            >
              <path d={wechatVectorData.pathData} fill="#111827" />
            </svg>
          ) : basics.wechatQrImage ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={basics.wechatQrImage}
              alt="微信联系二维码"
              data-resume-qr-img="true"
              className="h-[38px] w-[38px] shrink-0 rounded-[2px] bg-white object-contain"
            />
          ) : null}
        </div>
      )}
    </div>
  );
}
