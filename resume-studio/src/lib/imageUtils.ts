/**
 * Crisp neutral studio ID-portrait SVG placeholder used in demo resumes
 * until the user uploads their own portrait photo (or toggles photo off).
 */
export const DEFAULT_DEMO_AVATAR =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 310" fill="none">
      <rect width="240" height="310" fill="#EDF2F7"/>
      <circle cx="120" cy="112" r="46" fill="#CBD5E1"/>
      <path d="M44 276C48 220 78 188 120 188C162 188 192 220 196 276V310H44V276Z" fill="#94A3B8"/>
      <path d="M96 190L120 222L144 190" stroke="#F8FAFC" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="120" y="294" text-anchor="middle" fill="#475569" font-family="sans-serif" font-size="14" font-weight="600">证件照示例</text>
    </svg>`
  );

export interface CompressedPhotoResult {
  dataUrl: string;
  width: number;
  height: number;
}

const TARGET_WIDTH = 300;
const TARGET_HEIGHT = 390; // Classic ~1-inch ID portrait ratio (25mm x 32.5mm)
const MAX_SOURCE_BYTES = 15 * 1024 * 1024; // 15MB source guard

/**
 * Center-crops and compresses an uploaded portrait photo into a crisp ~20KB JPEG Data URL
 * suitable for LocalStorage persistence and high-DPI A4 PDF printing.
 */
export function compressPortraitFile(file: File): Promise<CompressedPhotoResult> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('请选择有效的图片文件（JPG / PNG / WebP）'));
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      reject(new Error('图片体积过大（超过 15MB），请更换较小的照片'));
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = TARGET_WIDTH;
        canvas.height = TARGET_HEIGHT;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('浏览器画布初始化失败'));
          return;
        }

        // Clean light background for transparent PNG portraits
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, TARGET_WIDTH, TARGET_HEIGHT);

        // Cover-fit with slight upper-center bias so faces/heads are never clipped
        const targetRatio = TARGET_WIDTH / TARGET_HEIGHT;
        const srcRatio = img.width / img.height;

        let cropW = img.width;
        let cropH = img.height;
        let sx = 0;
        let sy = 0;

        if (srcRatio > targetRatio) {
          cropW = img.height * targetRatio;
          sx = (img.width - cropW) / 2;
        } else {
          cropH = img.width / targetRatio;
          sy = Math.max(0, (img.height - cropH) * 0.25);
        }

        ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, TARGET_WIDTH, TARGET_HEIGHT);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
        URL.revokeObjectURL(objectUrl);
        resolve({ dataUrl, width: TARGET_WIDTH, height: TARGET_HEIGHT });
      } catch {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('图片压缩处理失败，请重试'));
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('图片读取失败，请确认文件未损坏'));
    };

    img.src = objectUrl;
  });
}
