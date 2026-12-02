import type { ResumeItem, ResumeSection, ResumeVersion } from '@/types/resume';

export interface DiffChunk {
  kind: 'equal' | 'add' | 'del';
  text: string;
}

export interface FieldDiff {
  field: string;
  label: string;
  left: string;
  right: string;
}

export interface ItemDiff {
  key: string;
  status: 'same' | 'added' | 'removed' | 'modified';
  title: string;
  subtitle?: string;
  leftSectionId?: string;
  rightSectionId?: string;
  leftItem?: ResumeItem;
  rightItem?: ResumeItem;
  bulletDiffs: Array<{
    status: 'same' | 'added' | 'removed' | 'modified';
    leftText?: string;
    rightText?: string;
    chunks?: DiffChunk[];
  }>;
}

export interface SectionDiff {
  key: string;
  type: ResumeSection['type'];
  title: string;
  status: 'same' | 'added' | 'removed' | 'modified';
  leftSection?: ResumeSection;
  rightSection?: ResumeSection;
  items: ItemDiff[];
}

export interface VersionDiffReport {
  basicsDiffs: FieldDiff[];
  themeDiffs: FieldDiff[];
  sectionDiffs: SectionDiff[];
  stats: {
    addedItems: number;
    removedItems: number;
    modifiedItems: number;
    sameItems: number;
  };
}

function tokenizeText(input: string): string[] {
  // Split into CJK characters, English/number words, or punctuation/spaces for crisp Chinese + English diff
  return input.match(/[\u4e00-\u9fff]|[A-Za-z0-9_.-]+|\s+|[^\s\u4e00-\u9fffA-Za-z0-9_.-]/g) ?? [];
}

export function computeInlineDiff(left: string, right: string): DiffChunk[] {
  if (left === right) {
    return left ? [{ kind: 'equal', text: left }] : [];
  }

  const a = tokenizeText(left);
  const b = tokenizeText(right);
  const m = a.length;
  const n = b.length;

  // Guard very long lines so UI never lags
  if (m * n > 90000) {
    return [
      ...(left ? [{ kind: 'del' as const, text: left }] : []),
      ...(right ? [{ kind: 'add' as const, text: right }] : []),
    ];
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const raw: DiffChunk[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ kind: 'equal', text: a[i] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ kind: 'del', text: a[i] });
      i += 1;
    } else {
      raw.push({ kind: 'add', text: b[j] });
      j += 1;
    }
  }
  while (i < m) {
    raw.push({ kind: 'del', text: a[i] });
    i += 1;
  }
  while (j < n) {
    raw.push({ kind: 'add', text: b[j] });
    j += 1;
  }

  // Coalesce adjacent chunks of the same kind
  const merged: DiffChunk[] = [];
  for (const chunk of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.kind === chunk.kind) {
      prev.text += chunk.text;
    } else {
      merged.push({ ...chunk });
    }
  }
  return merged;
}

function itemMatchKey(item: ResumeItem, fallbackIdx: number): string {
  if (item.masterItemId) return `m:${item.masterItemId}`;
  const title = item.title.trim().toLowerCase();
  const sub = (item.subtitle ?? '').trim().toLowerCase();
  if (title || sub) return `t:${title}::${sub}`;
  return `idx:${fallbackIdx}`;
}

function sectionMatchKey(sec: ResumeSection, fallbackIdx: number): string {
  const title = sec.title.trim().toLowerCase();
  return `${sec.type}::${title || fallbackIdx}`;
}

function compareBullets(
  leftBullets: string[],
  rightBullets: string[]
): ItemDiff['bulletDiffs'] {
  const maxLen = Math.max(leftBullets.length, rightBullets.length);
  const result: ItemDiff['bulletDiffs'] = [];

  for (let i = 0; i < maxLen; i += 1) {
    const l = leftBullets[i];
    const r = rightBullets[i];
    if (l === undefined && r !== undefined) {
      result.push({ status: 'added', rightText: r });
    } else if (r === undefined && l !== undefined) {
      result.push({ status: 'removed', leftText: l });
    } else if (l === r) {
      result.push({ status: 'same', leftText: l, rightText: r });
    } else {
      result.push({
        status: 'modified',
        leftText: l,
        rightText: r,
        chunks: computeInlineDiff(l ?? '', r ?? ''),
      });
    }
  }
  return result;
}

function compareItems(
  leftSection: ResumeSection | undefined,
  rightSection: ResumeSection | undefined
): ItemDiff[] {
  const leftItems = leftSection?.items ?? [];
  const rightItems = rightSection?.items ?? [];

  const rightMap = new Map<string, ResumeItem>();
  rightItems.forEach((item, idx) => {
    const key = itemMatchKey(item, idx);
    if (!rightMap.has(key)) rightMap.set(key, item);
  });

  const matchedRightKeys = new Set<string>();
  const diffs: ItemDiff[] = [];

  leftItems.forEach((lItem, idx) => {
    const key = itemMatchKey(lItem, idx);
    const rItem = rightMap.get(key);
    if (!rItem) {
      diffs.push({
        key: `${key}_l_${idx}`,
        status: 'removed',
        title: lItem.title || '未命名条目',
        subtitle: lItem.subtitle,
        leftSectionId: leftSection?.id,
        leftItem: lItem,
        bulletDiffs: lItem.description.map((line) => ({ status: 'removed', leftText: line })),
      });
      return;
    }

    matchedRightKeys.add(key);
    const bulletDiffs = compareBullets(lItem.description, rItem.description);
    const metaChanged =
      lItem.title !== rItem.title ||
      (lItem.subtitle ?? '') !== (rItem.subtitle ?? '') ||
      (lItem.dateRange ?? '') !== (rItem.dateRange ?? '') ||
      (lItem.location ?? '') !== (rItem.location ?? '') ||
      lItem.enabled !== rItem.enabled;
    const bulletsChanged = bulletDiffs.some((b) => b.status !== 'same');

    diffs.push({
      key,
      status: metaChanged || bulletsChanged ? 'modified' : 'same',
      title: rItem.title || lItem.title || '未命名条目',
      subtitle: rItem.subtitle || lItem.subtitle,
      leftSectionId: leftSection?.id,
      rightSectionId: rightSection?.id,
      leftItem: lItem,
      rightItem: rItem,
      bulletDiffs,
    });
  });

  rightItems.forEach((rItem, idx) => {
    const key = itemMatchKey(rItem, idx);
    if (matchedRightKeys.has(key)) return;
    diffs.push({
      key: `${key}_r_${idx}`,
      status: 'added',
      title: rItem.title || '未命名条目',
      subtitle: rItem.subtitle,
      rightSectionId: rightSection?.id,
      rightItem: rItem,
      bulletDiffs: rItem.description.map((line) => ({ status: 'added', rightText: line })),
    });
  });

  return diffs;
}

export function diffResumeVersions(
  left: ResumeVersion,
  right: ResumeVersion
): VersionDiffReport {
  const basicsFields: Array<{ key: keyof ResumeVersion['basics']; label: string }> = [
    { key: 'name', label: '姓名' },
    { key: 'label', label: '求职意向 / 头衔' },
    { key: 'phone', label: '电话' },
    { key: 'email', label: '邮箱' },
    { key: 'location', label: '所在地' },
    { key: 'website', label: '主页 / 链接' },
    { key: 'github', label: 'GitHub' },
    { key: 'summary', label: '个人简介' },
  ];

  const basicsDiffs: FieldDiff[] = [];
  for (const f of basicsFields) {
    const lv = String(left.basics[f.key] ?? '').trim();
    const rv = String(right.basics[f.key] ?? '').trim();
    if (lv !== rv) {
      basicsDiffs.push({ field: String(f.key), label: f.label, left: lv, right: rv });
    }
  }

  const themeChecks: Array<{ key: keyof ResumeVersion['themeConfig']; label: string }> = [
    { key: 'templateId', label: '模板' },
    { key: 'primaryColor', label: '主题色' },
    { key: 'fontFamily', label: '字体' },
    { key: 'fontSize', label: '字号 (px)' },
    { key: 'lineHeight', label: '行高' },
    { key: 'locale', label: '语言' },
  ];

  const themeDiffs: FieldDiff[] = [];
  for (const f of themeChecks) {
    const lv = String(left.themeConfig[f.key] ?? '');
    const rv = String(right.themeConfig[f.key] ?? '');
    if (lv !== rv) {
      themeDiffs.push({ field: String(f.key), label: f.label, left: lv, right: rv });
    }
  }

  const rightSecMap = new Map<string, ResumeSection>();
  right.sections.forEach((sec, idx) => {
    const key = sectionMatchKey(sec, idx);
    if (!rightSecMap.has(key)) rightSecMap.set(key, sec);
  });

  const matchedSecKeys = new Set<string>();
  const sectionDiffs: SectionDiff[] = [];

  left.sections.forEach((lSec, idx) => {
    const key = sectionMatchKey(lSec, idx);
    const rSec = rightSecMap.get(key);
    if (!rSec) {
      sectionDiffs.push({
        key: `${key}_l`,
        type: lSec.type,
        title: lSec.title,
        status: 'removed',
        leftSection: lSec,
        items: compareItems(lSec, undefined),
      });
      return;
    }

    matchedSecKeys.add(key);
    const items = compareItems(lSec, rSec);
    const hasDiff = lSec.enabled !== rSec.enabled || items.some((i) => i.status !== 'same');
    sectionDiffs.push({
      key,
      type: rSec.type,
      title: rSec.title,
      status: hasDiff ? 'modified' : 'same',
      leftSection: lSec,
      rightSection: rSec,
      items,
    });
  });

  right.sections.forEach((rSec, idx) => {
    const key = sectionMatchKey(rSec, idx);
    if (matchedSecKeys.has(key)) return;
    sectionDiffs.push({
      key: `${key}_r`,
      type: rSec.type,
      title: rSec.title,
      status: 'added',
      rightSection: rSec,
      items: compareItems(undefined, rSec),
    });
  });

  const stats = {
    addedItems: 0,
    removedItems: 0,
    modifiedItems: 0,
    sameItems: 0,
  };
  for (const sec of sectionDiffs) {
    for (const item of sec.items) {
      if (item.status === 'added') stats.addedItems += 1;
      else if (item.status === 'removed') stats.removedItems += 1;
      else if (item.status === 'modified') stats.modifiedItems += 1;
      else stats.sameItems += 1;
    }
  }

  return { basicsDiffs, themeDiffs, sectionDiffs, stats };
}
