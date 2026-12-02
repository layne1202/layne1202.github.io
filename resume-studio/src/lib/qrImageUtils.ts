import jsQR from 'jsqr';

export interface ProcessedWechatQrResult {
  payload?: string;
  croppedDataUrl: string;
  originalDataUrl: string;
  autoDetectedBox: boolean;
  detectedBounds?: { x: number; y: number; size: number };
  imageWidth: number;
  imageHeight: number;
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('无法读取该图片，请确认是有效的 PNG / JPG / WebP 截图'));
    img.src = url;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('读取图片数据失败'));
    };
    reader.onerror = () => reject(new Error('读取图片文件失败'));
    reader.readAsDataURL(file);
  });
}

function scanCanvasForQr(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): ReturnType<typeof jsQR> {
  const imgData = ctx.getImageData(0, 0, width, height);
  return jsQR(imgData.data, width, height, { inversionAttempts: 'attemptBoth' });
}

export function renderSquareQrCrop(
  img: HTMLImageElement,
  crop: { x: number; y: number; size: number },
  outputPx = 240
): string {
  const canvas = document.createElement('canvas');
  canvas.width = outputPx;
  canvas.height = outputPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Pure white quiet zone backing guarantees fast HR mobile camera focus
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outputPx, outputPx);

  const quietPad = Math.round(outputPx * 0.04);
  const drawSize = outputPx - quietPad * 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  ctx.drawImage(
    img,
    crop.x,
    crop.y,
    crop.size,
    crop.size,
    quietPad,
    quietPad,
    drawSize,
    drawSize
  );

  // Prefer crisp WebP (very small ~10-16KB); fallback to PNG if browser doesn't encode WebP
  const webp = canvas.toDataURL('image/webp', 0.9);
  if (webp.startsWith('data:image/webp') && webp.length < 48000) {
    return webp;
  }
  return canvas.toDataURL('image/png');
}

/**
 * Processes an uploaded WeChat QR screenshot (either a full mobile WeChat card or a tight square QR).
 * 1. Scans full image + center band with jsQR to auto-decode the payload (e.g. https://u.wechat.com/...)
 *    AND locate exact QR corner coordinates.
 * 2. Automatically crops out mobile headers/avatar/footer text into a crisp 240x240 square image.
 */
export async function processUploadedWechatQr(file: File): Promise<ProcessedWechatQrResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('请选择有效的图片文件（PNG / JPG / WebP）');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('图片体积超过 15MB，请选择更小的二维码截图');
  }

  const originalDataUrl = await fileToDataUrl(file);
  const img = await loadImageFromUrl(originalDataUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;

  // Downscale probe canvas up to 1100px max side for fast, accurate jsQR scanning
  const maxDim = 1100;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const sw = Math.max(1, Math.round(iw * scale));
  const sh = Math.max(1, Math.round(ih * scale));

  const probe = document.createElement('canvas');
  probe.width = sw;
  probe.height = sh;
  const pCtx = probe.getContext('2d', { willReadFrequently: true });

  let payload: string | undefined;
  let detectedBounds: { x: number; y: number; size: number } | undefined;

  if (pCtx) {
    pCtx.fillStyle = '#ffffff';
    pCtx.fillRect(0, 0, sw, sh);
    pCtx.drawImage(img, 0, 0, sw, sh);

    const detected = scanCanvasForQr(pCtx, sw, sh);
    if (detected && detected.data) {
      payload = detected.data.trim();
      const loc = detected.location;
      const xs = [
        loc.topLeftCorner.x,
        loc.topRightCorner.x,
        loc.bottomRightCorner.x,
        loc.bottomLeftCorner.x,
      ];
      const ys = [
        loc.topLeftCorner.y,
        loc.topRightCorner.y,
        loc.bottomRightCorner.y,
        loc.bottomLeftCorner.y,
      ];
      const minX = Math.min(...xs) / scale;
      const maxX = Math.max(...xs) / scale;
      const minY = Math.min(...ys) / scale;
      const maxY = Math.max(...ys) / scale;
      const boxW = maxX - minX;
      const boxH = maxY - minY;
      const side = Math.max(boxW, boxH);
      // Add subtle 5% quiet-zone margin around detected finder patterns
      const pad = side * 0.05;
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const finalSide = Math.min(Math.min(iw, ih), side + pad * 2);
      const cropX = Math.max(0, Math.min(iw - finalSide, cx - finalSide / 2));
      const cropY = Math.max(0, Math.min(ih - finalSide, cy - finalSide / 2));
      detectedBounds = { x: cropX, y: cropY, size: finalSide };
    }
  }

  // Fallback crop if QR wasn't decoded (e.g., heavily stylized artistic QR): centered square
  const fallbackSide = Math.min(iw, ih) * (ih > iw * 1.25 ? 0.72 : 0.94);
  const fallbackCrop = {
    x: (iw - fallbackSide) / 2,
    y: (ih - fallbackSide) / 2,
    size: fallbackSide,
  };

  const cropToUse = detectedBounds ?? fallbackCrop;
  const croppedDataUrl = renderSquareQrCrop(img, cropToUse, 240);

  return {
    payload,
    croppedDataUrl,
    originalDataUrl,
    autoDetectedBox: Boolean(detectedBounds),
    detectedBounds: cropToUse,
    imageWidth: iw,
    imageHeight: ih,
  };
}

export async function renderAdjustedWechatQr(
  originalDataUrl: string,
  zoom: number,
  offsetXRatio: number,
  offsetYRatio: number
): Promise<string> {
  const img = await loadImageFromUrl(originalDataUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const baseSide = Math.min(iw, ih);
  const side = Math.max(40, baseSide / Math.max(1, Math.min(3.5, zoom)));
  const maxShiftX = Math.max(0, (iw - side) / 2);
  const maxShiftY = Math.max(0, (ih - side) / 2);
  const cx = iw / 2 + offsetXRatio * maxShiftX;
  const cy = ih / 2 + offsetYRatio * maxShiftY;
  const x = Math.max(0, Math.min(iw - side, cx - side / 2));
  const y = Math.max(0, Math.min(ih - side, cy - side / 2));
  return renderSquareQrCrop(img, { x, y, size: side }, 240);
}
