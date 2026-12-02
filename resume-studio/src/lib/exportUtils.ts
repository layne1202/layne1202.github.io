import { stripInlineFormatting } from '@/lib/markdown';
import { normalizeHex, safeFileSlug, todayStamp } from '@/lib/utils';
import type { ExportFilenamePattern, ResumeBasics, ResumeVersion } from '@/types/resume';

export const EXPORT_FILENAME_PATTERN_KEY = 'resume-studio-filename-pattern';

export function loadExportFilenamePattern(): ExportFilenamePattern {
  if (typeof window === 'undefined') return 'name-title-date';
  try {
    const raw = window.localStorage.getItem(EXPORT_FILENAME_PATTERN_KEY);
    if (raw === 'name-role' || raw === 'name-title-date' || raw === 'title-only') {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return 'name-title-date';
}

export function saveExportFilenamePattern(pattern: ExportFilenamePattern): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EXPORT_FILENAME_PATTERN_KEY, pattern);
  } catch {
    // ignore storage errors
  }
}

/**
 * Unified filename base builder honored across PDF Print (document.title),
 * Word (.doc), Offline HTML, HD PNG, LaTeX (.tex), RenderCV (.yaml), Markdown, and ATS TXT.
 */
export function buildExportFilenameBase(
  version: ResumeVersion,
  explicitPattern?: ExportFilenamePattern
): string {
  const pattern = explicitPattern ?? loadExportFilenamePattern();
  const nameSlug = safeFileSlug(version.basics.name.trim() || '简历');
  const titleSlug = safeFileSlug(version.title.trim() || '默认版本');
  const rawRole =
    version.targetRole?.trim() ||
    version.basics.label
      .replace(/^(?:求职意向|应聘岗位|Target Role|Target)\s*[:：]\s*/i, '')
      .trim() ||
    version.title.trim() ||
    '简历';
  const roleSlug = safeFileSlug(rawRole);

  if (pattern === 'name-role') {
    return `${nameSlug}-${roleSlug}`;
  }
  if (pattern === 'title-only') {
    return titleSlug;
  }
  return `${nameSlug}-${titleSlug}-${todayStamp()}`;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inlineMarkdownToHtml(raw: string): string {
  const escaped = escapeHtml(raw);
  return escaped
    .replace(/\*\*\*([^*]+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    .replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+?)__/g, '<u>$1</u>')
    .replace(/\*([^*\s][^*]*?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+?)`/g, '<code style="background:#f1f5f9;padding:1px 4px;border-radius:3px;">$1</code>')
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" style="color:#1d4ed8;text-decoration:underline;">$1</a>'
    );
}

export function formatBirthDisplay(basics: ResumeBasics, isEn: boolean): string {
  const raw = basics.birthMonth?.trim();
  if (!raw) return '';
  if (!basics.birthAsAge) return raw;
  const match = raw.match(/^(\d{4})-(\d{1,2})/);
  if (!match) return raw;
  const birthYear = Number(match[1]);
  const birthMonth = Number(match[2]);
  const now = new Date();
  let age = now.getFullYear() - birthYear;
  if (now.getMonth() + 1 < birthMonth) {
    age -= 1;
  }
  if (age < 10 || age > 99) return raw;
  return isEn ? `${age} yrs` : `${age}岁`;
}

function buildInlineResumeDocumentHtml(version: ResumeVersion, forWord: boolean): string {
  const { basics, themeConfig, coverLetter, titleBar } = version;
  const primary = normalizeHex(themeConfig.primaryColor);
  const isEn = themeConfig.locale === 'en';
  const colon = isEn ? ': ' : '：';
  const showAvatar = Boolean(basics.showAvatar && basics.avatar);
  const showTags = themeConfig.showItemTags !== false;

  const fontStack =
    themeConfig.fontPreset === 'songti' || themeConfig.fontFamily === 'serif'
      ? '"Songti SC","SimSun",Georgia,serif'
      : themeConfig.fontPreset === 'kaiti'
        ? '"KaiTi","STKaiti",Georgia,serif'
        : themeConfig.fontPreset === 'arial'
          ? 'Arial,"Microsoft YaHei",sans-serif'
          : '"Microsoft YaHei","PingFang SC",Arial,sans-serif';

  const visibleSections = version.sections
    .filter((s) => s.enabled)
    .map((s) => ({
      ...s,
      items: s.items.filter(
        (i) =>
          i.enabled &&
          Boolean(
            i.title.trim() ||
              i.subtitle?.trim() ||
              i.description.some((d) => d.trim()) ||
              (i.tags ?? []).some((t) => t.trim()) ||
              (i.skillBars ?? []).length > 0
          )
      ),
    }))
    .filter((s) => s.items.length > 0);

  const metaParts: string[] = [
    formatBirthDisplay(basics, isEn),
    basics.gender?.trim() ?? '',
    basics.workYears?.trim() ?? '',
    basics.politicalStatus?.trim() ?? '',
    basics.expectedSalary?.trim()
      ? `${isEn ? 'Expected' : '期望薪资'}${colon}${basics.expectedSalary.trim()}`
      : '',
    basics.availability?.trim() ?? '',
    ...(basics.customFields ?? [])
      .filter((f) => f.value.trim())
      .map((f) => (f.label.trim() ? `${f.label.trim()}${colon}${f.value.trim()}` : f.value.trim())),
  ].filter(Boolean);

  const contacts: string[] = [
    basics.phone.trim(),
    basics.email.trim(),
    basics.location.trim(),
    basics.website?.trim() ? basics.website.trim().replace(/^https?:\/\//i, '') : '',
    basics.github?.trim() ? basics.github.trim().replace(/^https?:\/\//i, '') : '',
  ].filter(Boolean);

  const coverLetterHtml =
    coverLetter?.enabled && coverLetter.content.trim()
      ? `<div style="page-break-after:always;padding:${themeConfig.pagePadding}mm;box-sizing:border-box;">
          <h1 style="margin:0 0 18px;font-size:20px;color:${primary};border-bottom:2px solid ${primary};padding-bottom:8px;">
            ${escapeHtml(coverLetter.title || (isEn ? 'Cover Letter' : '自荐信'))}
          </h1>
          <p style="margin:0 0 12px;font-weight:700;color:#111827;">${escapeHtml(coverLetter.salutation)}</p>
          ${coverLetter.content
            .split(/\n+/)
            .filter((p) => p.trim())
            .map(
              (p) =>
                `<p style="margin:0 0 10px;text-indent:${isEn ? '0' : '2em'};line-height:1.75;color:#334155;">${inlineMarkdownToHtml(
                  p.trim()
                )}</p>`
            )
            .join('')}
          <div style="margin-top:24px;text-align:right;white-space:pre-line;line-height:1.7;color:#111827;font-weight:600;">${escapeHtml(
            coverLetter.signOff
          )}</div>
        </div>`
      : '';

  const titleBarHtml = titleBar?.enabled
    ? `<div style="background:${primary};color:#ffffff;padding:8px ${themeConfig.pagePadding}mm;font-size:12px;">
         <strong style="letter-spacing:2px;font-size:14px;">${escapeHtml(titleBar.title || '个人简历')}</strong>
         ${
           titleBar.slogan?.trim()
             ? `<span style="margin-left:12px;opacity:0.85;">${escapeHtml(titleBar.slogan.trim())}</span>`
             : ''
         }
       </div>`
    : '';

  const sectionsHtml = visibleSections
    .map((sec) => {
      const itemsHtml = sec.items
        .map((item) => {
          const bullets = item.description.filter((d) => d.trim());
          const tags = showTags ? (item.tags ?? []).filter((t) => t.trim()) : [];
          const bars = item.skillBars ?? [];

          return `<div style="margin-bottom:${themeConfig.itemGap ?? 9}px;page-break-inside:avoid;">
            ${
              item.title || item.subtitle || item.dateRange || item.location
                ? `<table style="width:100%;border-collapse:collapse;margin-bottom:3px;">
                    <tr>
                      <td style="padding:0;font-weight:700;color:#111827;">
                        ${escapeHtml(item.subtitle || '')}${
                          item.subtitle && item.title ? ' · ' : ''
                        }<span style="font-weight:${item.subtitle ? '500' : '700'};color:#334155;">${escapeHtml(
                          item.title || ''
                        )}</span>
                      </td>
                      <td style="padding:0;text-align:right;white-space:nowrap;color:#64748b;font-size:0.9em;">
                        ${escapeHtml(
                          [item.dateRange, item.location].filter(Boolean).join(' | ')
                        )}
                      </td>
                    </tr>
                  </table>`
                : ''
            }
            ${
              bars.length > 0
                ? `<div style="margin:4px 0 6px;">${bars
                    .map(
                      (b) =>
                        `<span style="display:inline-block;margin:2px 8px 2px 0;padding:2px 8px;border:1px solid ${primary}44;border-radius:4px;font-size:0.86em;color:${primary};">
                          ${escapeHtml(b.name)}${b.showPercent !== false ? ` (${b.level}%)` : ''}
                        </span>`
                    )
                    .join('')}</div>`
                : ''
            }
            ${
              bullets.length > 0
                ? `<ul style="margin:3px 0 0 18px;padding:0;color:#334155;">
                    ${bullets
                      .map(
                        (line) =>
                          `<li style="margin:2px 0;">${inlineMarkdownToHtml(line)}</li>`
                      )
                      .join('')}
                  </ul>`
                : ''
            }
            ${
              tags.length > 0
                ? `<div style="margin-top:4px;padding-left:${bullets.length > 0 ? '18px' : '0'};font-size:0.86em;color:#64748b;">
                    <strong>${isEn ? 'Keywords: ' : '关键词：'}</strong>${escapeHtml(tags.join(' · '))}
                  </div>`
                : ''
            }
          </div>`;
        })
        .join('');

      return `<div style="margin-top:${themeConfig.sectionGap}px;">
        <h2 style="margin:0 0 8px;padding-bottom:4px;font-size:1.15em;color:${primary};border-bottom:1.5px solid ${primary};">
          ${escapeHtml(sec.title)}
        </h2>
        ${itemsHtml}
      </div>`;
    })
    .join('');

  const htmlAttrs = forWord
    ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"'
    : 'lang="zh-CN"';
  const isLetter = themeConfig.paperSize === 'letter';
  const pageWidthMm = isLetter ? '215.9mm' : '210mm';
  const pageHeightMm = isLetter ? '279.4mm' : '297mm';

  return `<!DOCTYPE html>
<html ${htmlAttrs}>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(basics.name || '个人简历')} - ${escapeHtml(version.title)}</title>
  <style>
    @page { size: ${isLetter ? 'letter' : 'A4'} portrait; margin: 12mm 0 0 0; }
    @page :first { margin-top: 0; }
    body {
      margin: 0;
      padding: 0;
      background: ${forWord ? '#ffffff' : '#e2e8f0'};
      font-family: ${fontStack};
      font-size: ${themeConfig.fontSize}px;
      line-height: ${themeConfig.lineHeight};
      letter-spacing: ${themeConfig.letterSpacing ?? 0}px;
      color: #2c333d;
    }
    .sheet {
      width: ${pageWidthMm};
      min-height: ${pageHeightMm};
      margin: ${forWord ? '0' : '20px auto'};
      background: #ffffff;
      box-shadow: ${forWord ? 'none' : '0 10px 30px rgba(0,0,0,0.12)'};
      box-sizing: border-box;
    }
    @media print {
      body { background: #ffffff !important; }
      .sheet { margin: 0 !important; box-shadow: none !important; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    ${coverLetterHtml}
    ${titleBarHtml}
    <div style="padding:${themeConfig.pagePadding}mm;">
      <table style="width:100%;border-collapse:collapse;margin-bottom:8px;">
        <tr>
          <td style="vertical-align:middle;text-align:${showAvatar ? 'left' : 'center'};padding-right:${
            showAvatar ? '16px' : '0'
          };">
            <h1 style="margin:0;font-size:1.85em;color:#111827;letter-spacing:1.5px;">${escapeHtml(
              basics.name || '未填写姓名'
            )}</h1>
            ${
              basics.label
                ? `<p style="margin:5px 0 0;color:${primary};font-weight:600;">${escapeHtml(
                    basics.label
                  )}</p>`
                : ''
            }
            ${
              contacts.length > 0
                ? `<p style="margin:6px 0 0;color:#475569;font-size:0.92em;">${escapeHtml(
                    contacts.join('  |  ')
                  )}</p>`
                : ''
            }
            ${
              metaParts.length > 0
                ? `<p style="margin:4px 0 0;color:#64748b;font-size:0.88em;">${escapeHtml(
                    metaParts.join('  |  ')
                  )}</p>`
                : ''
            }
          </td>
          ${
            showAvatar && basics.avatar
              ? `<td style="width:96px;vertical-align:top;text-align:right;">
                   <img src="${basics.avatar}" width="92" height="120" style="width:92px;height:120px;object-fit:cover;border:1px solid #cbd5e1;" alt="portrait" />
                 </td>`
              : ''
          }
        </tr>
      </table>
      ${
        basics.summary?.trim()
          ? `<div style="border-top:1px solid #e2e8f0;padding-top:8px;margin-top:6px;color:#334155;">${inlineMarkdownToHtml(
              basics.summary.trim()
            )}</div>`
          : ''
      }
      ${sectionsHtml}
    </div>
  </div>
</body>
</html>`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportResumeAsWordDoc(version: ResumeVersion): string {
  const html = buildInlineResumeDocumentHtml(version, true);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const filename = `${buildExportFilenameBase(version)}.doc`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export function exportResumeAsOfflineHtml(version: ResumeVersion): string {
  const html = buildInlineResumeDocumentHtml(version, false);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const filename = `${buildExportFilenameBase(version)}.html`;
  triggerBlobDownload(blob, filename);
  return filename;
}

function getExportVisibleSections(version: ResumeVersion) {
  return version.sections
    .filter((s) => s.enabled)
    .map((s) => ({
      ...s,
      items: s.items.filter(
        (i) =>
          i.enabled &&
          Boolean(
            i.title.trim() ||
              i.subtitle?.trim() ||
              i.description.some((d) => d.trim()) ||
              (i.tags ?? []).some((t) => t.trim()) ||
              (i.skillBars ?? []).length > 0
          )
      ),
    }))
    .filter((s) => s.items.length > 0);
}

/**
 * Generates crisp GitHub-Flavored Markdown ideal for Notion, Obsidian, GitHub, or LLM interview prep.
 */
export function buildResumeMarkdown(version: ResumeVersion): string {
  const { basics, themeConfig } = version;
  const isEn = themeConfig.locale === 'en';
  const lines: string[] = [];

  lines.push(`# ${basics.name.trim() || (isEn ? 'Resume' : '个人简历')}`);
  if (basics.label.trim()) {
    lines.push(`> ${basics.label.trim()}`);
  }

  const contactParts = [
    basics.phone.trim(),
    basics.email.trim(),
    basics.location.trim(),
    basics.website?.trim() ?? '',
    basics.github?.trim() ?? '',
  ].filter(Boolean);
  if (contactParts.length > 0) {
    lines.push('', contactParts.join(' | '));
  }

  const extraMeta = [
    formatBirthDisplay(basics, isEn),
    basics.gender?.trim() ?? '',
    basics.workYears?.trim() ?? '',
    basics.politicalStatus?.trim() ?? '',
    basics.availability?.trim() ?? '',
    ...(basics.customFields ?? [])
      .filter((f) => f.value.trim())
      .map((f) => (f.label.trim() ? `${f.label.trim()}：${f.value.trim()}` : f.value.trim())),
  ].filter(Boolean);
  if (extraMeta.length > 0) {
    lines.push(extraMeta.join(' · '));
  }

  if (basics.summary?.trim()) {
    lines.push('', `## ${isEn ? 'Summary' : '个人简介'}`, '', basics.summary.trim());
  }

  for (const sec of getExportVisibleSections(version)) {
    lines.push('', `## ${sec.title}`);
    for (const item of sec.items) {
      const headingParts = [item.subtitle?.trim(), item.title.trim()].filter(Boolean);
      const timeLoc = [item.dateRange.trim(), item.location?.trim()].filter(Boolean).join(' · ');
      if (headingParts.length > 0 || timeLoc) {
        lines.push(
          '',
          `### ${headingParts.join(' — ') || sec.title}${timeLoc ? ` (${timeLoc})` : ''}`
        );
      }
      const bullets = item.description.filter((d) => d.trim().length > 0);
      for (const b of bullets) {
        lines.push(`- ${b.trim()}`);
      }
      const tags = (item.tags ?? []).filter((t) => t.trim().length > 0);
      if (themeConfig.showItemTags !== false && tags.length > 0) {
        lines.push(`- **${isEn ? 'Keywords' : '关键词'}**：${tags.join(' / ')}`);
      }
    }
  }

  return `${lines.join('\n').trim()}\n`;
}

/**
 * Generates clean, Markdown-free ATS Plain Text ready to paste into any online job portal.
 */
export function buildResumePlainText(version: ResumeVersion): string {
  const { basics, themeConfig } = version;
  const isEn = themeConfig.locale === 'en';
  const blocks: string[] = [];

  const headerLines = [
    basics.name.trim(),
    basics.label.trim(),
    [basics.phone.trim(), basics.email.trim(), basics.location.trim()].filter(Boolean).join(' | '),
    [basics.website?.trim(), basics.github?.trim()].filter(Boolean).join(' | '),
  ].filter(Boolean);
  if (headerLines.length > 0) blocks.push(headerLines.join('\n'));

  if (basics.summary?.trim()) {
    blocks.push(
      `${isEn ? 'SUMMARY' : '【个人简介】'}\n${stripInlineFormatting(basics.summary.trim())}`
    );
  }

  for (const sec of getExportVisibleSections(version)) {
    const secLines: string[] = [`【${sec.title}】`];
    for (const item of sec.items) {
      const top = [item.subtitle?.trim(), item.title.trim()].filter(Boolean).join(' · ');
      const meta = [item.dateRange.trim(), item.location?.trim()].filter(Boolean).join(' | ');
      if (top || meta) {
        secLines.push([top, meta].filter(Boolean).join('  '));
      }
      for (const line of item.description) {
        const clean = stripInlineFormatting(line).trim();
        if (clean) secLines.push(`• ${clean}`);
      }
    }
    blocks.push(secLines.join('\n'));
  }

  return blocks.join('\n\n');
}

export function exportResumeAsMarkdown(version: ResumeVersion): string {
  const md = buildResumeMarkdown(version);
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const filename = `${buildExportFilenameBase(version)}.md`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export function exportResumeAsPlainText(version: ResumeVersion): string {
  const txt = buildResumePlainText(version);
  const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
  const filename = `${buildExportFilenameBase(version)}_ATS.txt`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export interface ApplicationCopyBlock {
  id: string;
  sectionTitle: string;
  itemTitle: string;
  dateRange?: string;
  cleanText: string;
}

/**
 * Splits the active resume into clean, Markdown-free blocks tailored for Chinese/global
 * online application forms (Beisen / Moka / University HR portals).
 */
export function buildApplicationCopyBlocks(version: ResumeVersion): ApplicationCopyBlock[] {
  const { basics } = version;
  const blocks: ApplicationCopyBlock[] = [];

  const basicLines = [
    basics.name.trim() ? `姓名：${basics.name.trim()}` : '',
    basics.label.trim() ? `意向：${basics.label.trim()}` : '',
    basics.phone.trim() ? `电话：${basics.phone.trim()}` : '',
    basics.email.trim() ? `邮箱：${basics.email.trim()}` : '',
    basics.location.trim() ? `城市：${basics.location.trim()}` : '',
    basics.website?.trim() ? `主页：${basics.website.trim()}` : '',
    basics.github?.trim() ? `GitHub：${basics.github.trim()}` : '',
    basics.summary?.trim() ? `个人简介：${stripInlineFormatting(basics.summary.trim())}` : '',
  ].filter(Boolean);

  if (basicLines.length > 0) {
    blocks.push({
      id: 'copy-basics',
      sectionTitle: '基本信息',
      itemTitle: basics.name.trim() || '个人信息摘要',
      cleanText: basicLines.join('\n'),
    });
  }

  for (const sec of getExportVisibleSections(version)) {
    for (const item of sec.items) {
      const heading = [item.subtitle?.trim(), item.title.trim()].filter(Boolean).join(' · ');
      const bullets = item.description
        .map((line) => stripInlineFormatting(line).trim())
        .filter(Boolean)
        .map((line, i) => `${i + 1}. ${line}`);
      const tags = (item.tags ?? []).filter((t) => t.trim().length > 0);
      const bodyParts = [
        bullets.join('\n'),
        tags.length > 0 ? `核心关键词：${tags.join('、')}` : '',
      ].filter(Boolean);

      blocks.push({
        id: `copy-${sec.id}-${item.id}`,
        sectionTitle: sec.title,
        itemTitle: heading || sec.title,
        dateRange: item.dateRange.trim() || undefined,
        cleanText: bodyParts.join('\n') || heading,
      });
    }
  }

  return blocks;
}
