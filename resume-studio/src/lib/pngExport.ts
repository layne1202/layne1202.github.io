import { toCanvas } from 'html-to-image';
import { buildExportFilenameBase } from '@/lib/exportUtils';
import type { ResumeVersion } from '@/types/resume';

const A4_ASPECT_RATIO = 297 / 210; // 1.4142857
const LETTER_ASPECT_RATIO = 279.4 / 215.9; // 1.2941176

function triggerCanvasDownload(canvas: HTMLCanvasElement, filename: string): void {
  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

async function captureResumeCanvas(pixelRatio = 2.5): Promise<HTMLCanvasElement> {
  if (typeof document === 'undefined') {
    throw new Error('仅支持在浏览器环境中导出高清图片');
  }

  const stage = document.querySelector<HTMLElement>('[data-resume-paper-stage="true"]');
  if (!stage) {
    throw new Error('未找到简历画布元素，请确保简历预览已加载');
  }

  // Ensure web fonts have settled before rasterizing
  if ('fonts' in document && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  // Note: stage itself has NO scale transform (its parent wrapper does).
  // Capture stage at its unscaled layout box (offsetWidth x offsetHeight) at Retina pixelRatio.
  const width = Math.max(1, Math.round(stage.offsetWidth));
  const height = Math.max(1, Math.round(stage.scrollHeight || stage.offsetHeight));

  const canvas = await toCanvas(stage, {
    width,
    height,
    pixelRatio,
    backgroundColor: '#ffffff',
    cacheBust: true,
    filter: (node) => {
      if (!(node instanceof HTMLElement)) return true;
      if (node.dataset.excludeFromPng === 'true') return false;
      return true;
    },
  });

  return canvas;
}

export async function exportResumeAsLongPng(
  version: ResumeVersion,
  options?: { pixelRatio?: number }
): Promise<{ filename: string; width: number; height: number }> {
  const ratio = options?.pixelRatio ?? 2.5;
  const canvas = await captureResumeCanvas(ratio);
  const base = buildExportFilenameBase(version);
  const filename = `${base}_HD.png`;
  triggerCanvasDownload(canvas, filename);
  return { filename, width: canvas.width, height: canvas.height };
}

export async function exportResumeAsPagedPngs(
  version: ResumeVersion,
  options?: { pixelRatio?: number }
): Promise<{ filenames: string[]; pageCount: number }> {
  const ratio = options?.pixelRatio ?? 2.5;
  const fullCanvas = await captureResumeCanvas(ratio);
  const isLetter = version.themeConfig.paperSize === 'letter';
  const aspectRatio = isLetter ? LETTER_ASPECT_RATIO : A4_ASPECT_RATIO;

  const pageWidthPx = fullCanvas.width;
  const pageHeightPx = Math.round(pageWidthPx * aspectRatio);
  const totalHeight = fullCanvas.height;

  // Treat tiny < 18px spillover as single page to prevent near-empty tail image
  const rawPages = totalHeight / pageHeightPx;
  const pageCount =
    rawPages <= 1.02 ? 1 : Math.max(1, Math.ceil((totalHeight - Math.round(18 * ratio)) / pageHeightPx));

  const base = buildExportFilenameBase(version);
  const filenames: string[] = [];

  for (let p = 0; p < pageCount; p += 1) {
    const sy = p * pageHeightPx;
    const sliceH = Math.min(pageHeightPx, Math.max(1, totalHeight - sy));

    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = pageWidthPx;
    pageCanvas.height = pageHeightPx;
    const ctx = pageCanvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageWidthPx, pageHeightPx);
    ctx.drawImage(fullCanvas, 0, sy, pageWidthPx, sliceH, 0, 0, pageWidthPx, sliceH);

    const filename =
      pageCount === 1
        ? `${base}_${isLetter ? 'Letter' : 'A4'}.png`
        : `${base}_P${p + 1}.png`;
    triggerCanvasDownload(pageCanvas, filename);
    filenames.push(filename);

    // Gentle delay between multi-page browser downloads so Chromium doesn't throttle them
    if (p < pageCount - 1) {
      await new Promise((r) => window.setTimeout(r, 220));
    }
  }

  return { filenames, pageCount };
}
