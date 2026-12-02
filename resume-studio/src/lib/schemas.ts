import { z } from 'zod';
import {
  ALL_TEMPLATE_IDS,
  type FullWorkspaceExportPayload,
  type MasterLibrary,
  type ResumeVersion,
  type SingleVersionExportPayload,
} from '@/types/resume';

export const ResumeSectionTypeSchema = z.enum([
  'education',
  'experience',
  'project',
  'skills',
  'custom',
]);

export const TemplateIdSchema = z.enum(ALL_TEMPLATE_IDS);

export const FontFamilySchema = z.enum(['serif', 'sans']);

export const FontPresetSchema = z.enum([
  'yahei',
  'songti',
  'heiti',
  'kaiti',
  'pingfang',
  'arial',
]);

export const ResumeLocaleSchema = z.enum(['zh', 'en']);

export const PaperSizeSchema = z.enum(['a4', 'letter']);

export const EntryHeaderLayoutSchema = z.enum(['two-col', 'three-col']);

export const AvatarShapeSchema = z.enum(['rect', 'rounded', 'circle']);

export const QrPositionPresetSchema = z.enum([
  'top-right',
  'top-left',
  'bottom-right',
  'bottom-left',
  'custom',
]);

export const QrCodePositionSchema = z.object({
  preset: QrPositionPresetSchema,
  xMm: z.number().min(0).max(220).optional(),
  yMm: z.number().min(0).max(1200).optional(),
  compact: z.boolean().optional(),
  showLabel: z.boolean().optional(),
  showBorder: z.boolean().optional(),
});

export const CustomBasicFieldSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  value: z.string(),
});

export const SkillBarItemSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  level: z.number().min(10).max(100),
  showPercent: z.boolean().optional(),
});

export const CoverLetterConfigSchema = z.object({
  enabled: z.boolean(),
  title: z.string(),
  salutation: z.string(),
  content: z.string(),
  signOff: z.string(),
});

export const ResumeTitleBarConfigSchema = z.object({
  enabled: z.boolean(),
  title: z.string(),
  slogan: z.string().optional(),
});

export const ResumeItemSchema = z.object({
  id: z.string().min(1, '条目 ID 不能为空'),
  title: z.string(),
  subtitle: z.string().optional(),
  dateRange: z.string(),
  location: z.string().optional(),
  description: z.array(z.string()),
  tags: z.array(z.string()).optional(),
  skillBars: z.array(SkillBarItemSchema).optional(),
  enabled: z.boolean(),
  masterItemId: z.string().optional(),
});

export const ResumeSectionSchema = z.object({
  id: z.string().min(1, '模块 ID 不能为空'),
  type: ResumeSectionTypeSchema,
  title: z.string().min(1, '模块标题不能为空'),
  enabled: z.boolean(),
  items: z.array(ResumeItemSchema),
});

export const ThemeConfigSchema = z.object({
  templateId: TemplateIdSchema,
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, '主题色必须为 6 位 HEX 色值，例如 #0F3D73'),
  fontFamily: FontFamilySchema,
  fontPreset: FontPresetSchema.optional(),
  fontSize: z.number().min(10).max(18),
  lineHeight: z.number().min(1.1).max(2.1),
  letterSpacing: z.number().min(0).max(2).optional(),
  itemGap: z.number().min(3).max(24).optional(),
  pagePadding: z.number().min(6).max(32),
  sectionGap: z.number().min(4).max(40),
  locale: ResumeLocaleSchema.optional(),
  paperSize: PaperSizeSchema.optional(),
  showPageNumbers: z.boolean().optional(),
  showContactIcons: z.boolean().optional(),
  entryLayout: EntryHeaderLayoutSchema.optional(),
  showItemTags: z.boolean().optional(),
});

export const ResumeBasicsSchema = z.object({
  name: z.string(),
  label: z.string(),
  email: z.string(),
  phone: z.string(),
  location: z.string(),
  website: z.string().optional(),
  github: z.string().optional(),
  summary: z.string().optional(),
  avatar: z.string().optional(),
  showAvatar: z.boolean().optional(),
  avatarShape: AvatarShapeSchema.optional(),
  birthMonth: z.string().optional(),
  birthAsAge: z.boolean().optional(),
  gender: z.string().optional(),
  workYears: z.string().optional(),
  politicalStatus: z.string().optional(),
  expectedSalary: z.string().optional(),
  availability: z.string().optional(),
  customFields: z.array(CustomBasicFieldSchema).optional(),
  showQrCode: z.boolean().optional(),
  qrCodeUrl: z.string().optional(),
  qrCodeLabel: z.string().optional(),
  qrCodePosition: QrCodePositionSchema.optional(),
  showWechatQr: z.boolean().optional(),
  wechatQrPayload: z.string().optional(),
  wechatQrImage: z.string().optional(),
  wechatQrRenderMode: z.enum(['vector', 'image']).optional(),
  wechatQrLabel: z.string().optional(),
  wechatQrSubLabel: z.string().optional(),
  wechatQrPosition: QrCodePositionSchema.optional(),
});

export const ResumeVersionSchema = z.object({
  id: z.string().min(1, '版本 ID 不能为空'),
  title: z.string().min(1, '版本标题不能为空'),
  targetCompany: z.string().optional(),
  targetRole: z.string().optional(),
  updatedAt: z.string(),
  themeConfig: ThemeConfigSchema,
  basics: ResumeBasicsSchema,
  sections: z.array(ResumeSectionSchema),
  titleBar: ResumeTitleBarConfigSchema.optional(),
  coverLetter: CoverLetterConfigSchema.optional(),
});

export const ResumeSnapshotSchema = z.object({
  id: z.string().min(1),
  versionId: z.string().min(1),
  versionTitle: z.string(),
  label: z.string(),
  createdAt: z.string(),
  version: ResumeVersionSchema,
});

export const JobApplicationSchema = z.object({
  id: z.string().min(1),
  company: z.string(),
  role: z.string(),
  status: z.enum(['wishlist', 'applied', 'screening', 'interview', 'offer', 'archived']),
  versionId: z.string().optional(),
  versionTitle: z.string().optional(),
  appliedAt: z.string().optional(),
  deadline: z.string().optional(),
  location: z.string().optional(),
  compensation: z.string().optional(),
  jdText: z.string().optional(),
  matchScore: z.number().optional(),
  notes: z.string().optional(),
  updatedAt: z.string(),
});

export const MasterLibraryItemSchema = ResumeItemSchema.extend({
  category: ResumeSectionTypeSchema,
  updatedAt: z.string(),
  note: z.string().optional(),
});

export const MasterLibrarySchema = z.object({
  basics: ResumeBasicsSchema,
  items: z.array(MasterLibraryItemSchema),
  updatedAt: z.string(),
});

export const SingleVersionExportSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('single-version'),
  exportedAt: z.string(),
  version: ResumeVersionSchema,
});

export const FullWorkspaceExportSchema = z.object({
  schemaVersion: z.literal(1),
  kind: z.literal('full-workspace'),
  exportedAt: z.string(),
  masterLibrary: MasterLibrarySchema,
  versions: z.array(ResumeVersionSchema).min(1, '全库导出至少需要包含一个简历版本'),
  activeVersionId: z.string().min(1),
  snapshots: z.array(ResumeSnapshotSchema).optional(),
  applications: z.array(JobApplicationSchema).optional(),
});

export type ParsedImportResult =
  | {
      ok: true;
      mode: 'full-workspace';
      payload: FullWorkspaceExportPayload;
    }
  | {
      ok: true;
      mode: 'single-version';
      version: ResumeVersion;
    }
  | {
      ok: false;
      errors: string[];
    };

function formatZodErrors(error: z.ZodError): string[] {
  return error.issues.slice(0, 6).map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '根节点';
    return `${path}: ${issue.message}`;
  });
}

export function validateImportJson(raw: unknown): ParsedImportResult {
  if (typeof raw !== 'object' || raw === null) {
    return { ok: false, errors: ['JSON 根节点必须为对象。'] };
  }

  const record = raw as Record<string, unknown>;

  if (record.kind === 'full-workspace') {
    const parsed = FullWorkspaceExportSchema.safeParse(raw);
    if (parsed.success) {
      return { ok: true, mode: 'full-workspace', payload: parsed.data };
    }
    return { ok: false, errors: formatZodErrors(parsed.error) };
  }

  if (record.kind === 'single-version') {
    const parsed = SingleVersionExportSchema.safeParse(raw);
    if (parsed.success) {
      return { ok: true, mode: 'single-version', version: parsed.data.version };
    }
    return { ok: false, errors: formatZodErrors(parsed.error) };
  }

  const standalone = ResumeVersionSchema.safeParse(raw);
  if (standalone.success) {
    return { ok: true, mode: 'single-version', version: standalone.data };
  }

  return {
    ok: false,
    errors: [
      '无法识别的简历 JSON 结构，请确认导出自 Resume Studio 或符合 ResumeVersion Schema。',
      ...formatZodErrors(standalone.error),
    ],
  };
}

export function createSingleVersionExport(version: ResumeVersion): SingleVersionExportPayload {
  return {
    schemaVersion: 1,
    kind: 'single-version',
    exportedAt: new Date().toISOString(),
    version,
  };
}

export function createFullWorkspaceExport(
  masterLibrary: MasterLibrary,
  versions: ResumeVersion[],
  activeVersionId: string,
  extra?: {
    snapshots?: FullWorkspaceExportPayload['snapshots'];
    applications?: FullWorkspaceExportPayload['applications'];
  }
): FullWorkspaceExportPayload {
  return {
    schemaVersion: 1,
    kind: 'full-workspace',
    exportedAt: new Date().toISOString(),
    masterLibrary,
    versions,
    activeVersionId,
    ...(extra?.snapshots && extra.snapshots.length > 0 ? { snapshots: extra.snapshots } : {}),
    ...(extra?.applications && extra.applications.length > 0
      ? { applications: extra.applications }
      : {}),
  };
}
