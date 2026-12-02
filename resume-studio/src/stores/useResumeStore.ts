'use client';

import { arrayMove } from '@dnd-kit/sortable';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { INITIAL_MASTER_LIBRARY, INITIAL_RESUME_VERSIONS } from '@/data/mockData';
import { createId, deepClone } from '@/lib/utils';
import { autoBoldBulletMetrics } from '@/lib/writingCopilot';
import {
  DEFAULT_THEME_CONFIG,
  SECTION_TYPE_META,
  type CoverLetterConfig,
  type FullWorkspaceExportPayload,
  type JobApplicationRecord,
  type MasterLibrary,
  type MasterLibraryItem,
  type ResumeBasics,
  type ResumeItem,
  type ResumeSection,
  type ResumeSectionType,
  type ResumeSnapshot,
  type ResumeTitleBarConfig,
  type ResumeVersion,
  type ThemeConfig,
} from '@/types/resume';

interface HistorySnapshot {
  masterLibrary: MasterLibrary;
  versions: ResumeVersion[];
  activeVersionId: string;
  snapshots: ResumeSnapshot[];
  applications: JobApplicationRecord[];
}

const MAX_HISTORY_LENGTH = 40;
const COALESCE_WINDOW_MS = 700;
const MAX_CLOUD_SNAPSHOTS = 25;
const MAX_APPLICATIONS = 120;
const SHARED_AVATAR_REF = '__MASTER_SHARED_AVATAR__';
const SHARED_WECHAT_QR_REF = '__MASTER_SHARED_WECHAT_QR__';

interface ResumeStoreState {
  // Persisted domain data
  masterLibrary: MasterLibrary;
  versions: ResumeVersion[];
  activeVersionId: string;
  snapshots: ResumeSnapshot[];
  applications: JobApplicationRecord[];
  lastSavedAt: string;

  // Ephemeral UI & History state (not persisted)
  hasHydrated: boolean;
  cloudRevision: number;
  focusedSectionId: string | null;
  past: HistorySnapshot[];
  future: HistorySnapshot[];
  lastHistoryKey: string | null;
  lastHistoryTimestamp: number;

  // Hydration & UI coordination
  setHasHydrated: (hydrated: boolean) => void;
  setFocusedSectionId: (sectionId: string | null) => void;

  // Undo / Redo
  undo: () => boolean;
  redo: () => boolean;

  // Version CRUD & switching
  setActiveVersion: (versionId: string) => void;
  createVersionFromMaster: (params: {
    title: string;
    targetCompany?: string;
    targetRole?: string;
    templateId?: ThemeConfig['templateId'];
  }) => string;
  createBlankVersion: (params: {
    title: string;
    targetCompany?: string;
    targetRole?: string;
  }) => string;
  duplicateVersion: (versionId: string, newTitle?: string) => string | null;
  updateVersionMeta: (
    versionId: string,
    patch: Partial<Pick<ResumeVersion, 'title' | 'targetCompany' | 'targetRole'>>
  ) => void;
  deleteVersion: (versionId: string) => boolean;

  // Active version basics & theme
  updateBasics: (patch: Partial<ResumeBasics>) => void;
  applyAvatarToAllVersions: (
    avatarDataUrl: string,
    options?: { syncAll?: boolean; avatarShape?: ResumeBasics['avatarShape'] }
  ) => number;
  applyWechatQrToAllVersions: (
    qr: {
      wechatQrPayload?: string;
      wechatQrImage?: string;
      wechatQrRenderMode: 'vector' | 'image';
      wechatQrLabel?: string;
      wechatQrSubLabel?: string;
      wechatQrPosition?: ResumeBasics['wechatQrPosition'];
    },
    options?: { syncAll?: boolean }
  ) => number;
  syncBasicsFromMaster: () => void;
  pushBasicsToMaster: () => void;
  updateThemeConfig: (patch: Partial<ThemeConfig>) => void;
  previewThemePatch: (patch: Partial<ThemeConfig>) => void;
  commitThemeOptimization: (originalTheme: ThemeConfig, finalTheme: ThemeConfig) => void;
  resetThemeConfig: () => void;
  applyLocaleSectionTitles: (locale: 'zh' | 'en') => void;
  updateTitleBar: (patch: Partial<ResumeTitleBarConfig>) => void;
  updateCoverLetter: (patch: Partial<CoverLetterConfig>) => void;

  // Section operations (active version)
  addSection: (type: ResumeSectionType, customTitle?: string) => string;
  updateSectionTitle: (sectionId: string, title: string) => void;
  toggleSectionEnabled: (sectionId: string) => void;
  deleteSection: (sectionId: string) => void;
  reorderSections: (activeId: string, overId: string) => void;
  moveSectionByOffset: (sectionId: string, delta: -1 | 1) => void;

  // Item operations (active version)
  addItem: (sectionId: string) => string;
  updateItem: (sectionId: string, itemId: string, patch: Partial<Omit<ResumeItem, 'id'>>) => void;
  toggleItemEnabled: (sectionId: string, itemId: string) => void;
  duplicateItem: (sectionId: string, itemId: string) => void;
  deleteItem: (sectionId: string, itemId: string) => void;
  reorderItems: (sectionId: string, activeId: string, overId: string) => void;

  // Bullet operations (active version)
  addBullet: (sectionId: string, itemId: string, initialText?: string) => void;
  updateBullet: (sectionId: string, itemId: string, bulletIndex: number, text: string) => void;
  removeBullet: (sectionId: string, itemId: string, bulletIndex: number) => void;
  moveBullet: (sectionId: string, itemId: string, fromIndex: number, toIndex: number) => void;
  autoBoldAllMetricsInActiveVersion: () => number;

  // Master Library operations
  updateMasterBasics: (patch: Partial<ResumeBasics>) => void;
  addMasterItem: (
    category: ResumeSectionType,
    item?: Partial<Omit<MasterLibraryItem, 'id' | 'category' | 'updatedAt'>>
  ) => string;
  updateMasterItem: (
    masterItemId: string,
    patch: Partial<Omit<MasterLibraryItem, 'id'>>
  ) => void;
  deleteMasterItem: (masterItemId: string) => void;
  pullMasterItemToVersion: (masterItemId: string, targetSectionId?: string) => string | null;
  pullMasterItemsToVersion: (masterItemIds: string[]) => number;
  pushVersionItemToMaster: (
    sectionId: string,
    itemId: string,
    mode: 'create' | 'update-linked'
  ) => string | null;
  syncAllActiveItemsToMaster: () => { added: number; updated: number };

  // Cloud Named Snapshots & Cross-Version Merge
  createSnapshot: (label: string, versionId?: string) => string | null;
  restoreSnapshot: (snapshotId: string) => boolean;
  deleteSnapshot: (snapshotId: string) => void;
  mergeItemAcrossVersions: (
    sourceVersionId: string,
    sourceSectionId: string,
    sourceItemId: string,
    targetVersionId: string
  ) => boolean;

  // Job Application Tracker CRM
  addApplication: (record: Omit<JobApplicationRecord, 'id' | 'updatedAt'>) => string;
  updateApplication: (id: string, patch: Partial<Omit<JobApplicationRecord, 'id'>>) => void;
  deleteApplication: (id: string) => void;

  // Academic Publication Batch Import
  importPublicationBullets: (params: {
    targetSectionId: string | 'new-custom';
    sectionTitle?: string;
    itemTitle: string;
    subtitle?: string;
    dateRange: string;
    bullets: string[];
    tags?: string[];
  }) => string;

  // JSON Import / Cloud Sync / Session Reset
  importSingleVersion: (version: ResumeVersion) => string;
  importFullWorkspace: (payload: FullWorkspaceExportPayload) => void;
  hydrateFromCloud: (payload: {
    masterLibrary: MasterLibrary;
    versions: ResumeVersion[];
    activeVersionId: string;
    snapshots?: ResumeSnapshot[];
    applications?: JobApplicationRecord[];
    updatedAt?: string;
  }) => void;
  clearPrivateSession: () => void;
  resetToDemoData: () => void;
}

function nowIso(): string {
  return new Date().toISOString();
}

function dehydrateVersionForSnapshot(
  version: ResumeVersion,
  masterAvatar?: string,
  masterWechatQrImage?: string
): ResumeVersion {
  const cloned = deepClone(version);
  if (
    cloned.basics.avatar &&
    masterAvatar &&
    cloned.basics.avatar === masterAvatar
  ) {
    cloned.basics.avatar = SHARED_AVATAR_REF;
  }
  if (
    cloned.basics.wechatQrImage &&
    masterWechatQrImage &&
    cloned.basics.wechatQrImage === masterWechatQrImage
  ) {
    cloned.basics.wechatQrImage = SHARED_WECHAT_QR_REF;
  }
  return cloned;
}

export function hydrateSnapshotVersion(
  snapshotVersion: ResumeVersion,
  masterAvatar?: string,
  masterWechatQrImage?: string
): ResumeVersion {
  const cloned = deepClone(snapshotVersion);
  if (cloned.basics.avatar === SHARED_AVATAR_REF) {
    cloned.basics.avatar = masterAvatar || '';
  }
  if (cloned.basics.wechatQrImage === SHARED_WECHAT_QR_REF) {
    cloned.basics.wechatQrImage = masterWechatQrImage || '';
  }
  return cloned;
}

function captureSnapshot(state: ResumeStoreState): HistorySnapshot {
  return deepClone({
    masterLibrary: state.masterLibrary,
    versions: state.versions,
    activeVersionId: state.activeVersionId,
    snapshots: state.snapshots,
    applications: state.applications,
  });
}

function nextHistoryFields(
  state: ResumeStoreState,
  coalesceKey: string | null = null
): Pick<
  ResumeStoreState,
  'past' | 'future' | 'lastHistoryKey' | 'lastHistoryTimestamp' | 'lastSavedAt' | 'cloudRevision'
> {
  const nowMs = Date.now();
  const shouldCoalesce =
    coalesceKey !== null &&
    state.lastHistoryKey === coalesceKey &&
    nowMs - state.lastHistoryTimestamp < COALESCE_WINDOW_MS;

  if (shouldCoalesce) {
    return {
      past: state.past,
      future: [],
      lastHistoryKey: coalesceKey,
      lastHistoryTimestamp: nowMs,
      lastSavedAt: nowIso(),
      cloudRevision: state.cloudRevision + 1,
    };
  }

  const nextPast = [...state.past, captureSnapshot(state)];
  if (nextPast.length > MAX_HISTORY_LENGTH) {
    nextPast.shift();
  }

  return {
    past: nextPast,
    future: [],
    lastHistoryKey: coalesceKey,
    lastHistoryTimestamp: nowMs,
    lastSavedAt: nowIso(),
    cloudRevision: state.cloudRevision + 1,
  };
}

function updateActiveVersionInList(
  versions: ResumeVersion[],
  activeVersionId: string,
  updater: (version: ResumeVersion) => ResumeVersion
): ResumeVersion[] {
  const timestamp = nowIso();
  return versions.map((v) =>
    v.id === activeVersionId
      ? {
          ...updater(v),
          updatedAt: timestamp,
        }
      : v
  );
}

function cloneMasterToResumeItem(masterItem: MasterLibraryItem): ResumeItem {
  const cloned = deepClone(masterItem);
  return {
    id: createId('item'),
    masterItemId: cloned.id,
    title: cloned.title,
    subtitle: cloned.subtitle,
    dateRange: cloned.dateRange,
    location: cloned.location,
    description: [...cloned.description],
    tags: cloned.tags ? [...cloned.tags] : [],
    skillBars: cloned.skillBars ? deepClone(cloned.skillBars) : undefined,
    enabled: true,
  };
}

function buildSectionsFromMaster(master: MasterLibrary): ResumeSection[] {
  const order: ResumeSectionType[] = ['education', 'experience', 'project', 'skills', 'custom'];
  const sections: ResumeSection[] = [];

  for (const type of order) {
    const matched = master.items.filter((item) => item.category === type);
    if (matched.length === 0) continue;
    sections.push({
      id: createId('sec'),
      type,
      title: SECTION_TYPE_META[type].defaultTitle,
      enabled: true,
      items: matched.map((m) => cloneMasterToResumeItem(m)),
    });
  }

  return sections;
}

function rekeyImportedVersion(version: ResumeVersion): ResumeVersion {
  const cloned = deepClone(version);
  return {
    ...cloned,
    id: createId('ver'),
    updatedAt: nowIso(),
    sections: cloned.sections.map((sec) => ({
      ...sec,
      id: createId('sec'),
      items: sec.items.map((item) => ({
        ...item,
        id: createId('item'),
      })),
    })),
  };
}

export const useResumeStore = create<ResumeStoreState>()(
  persist(
    (set, get) => ({
      masterLibrary: deepClone(INITIAL_MASTER_LIBRARY),
      versions: deepClone(INITIAL_RESUME_VERSIONS),
      activeVersionId: INITIAL_RESUME_VERSIONS[0].id,
      snapshots: [],
      applications: [],
      lastSavedAt: INITIAL_RESUME_VERSIONS[0].updatedAt,

      hasHydrated: false,
      cloudRevision: 0,
      focusedSectionId: null,
      past: [],
      future: [],
      lastHistoryKey: null,
      lastHistoryTimestamp: 0,

      setHasHydrated: (hydrated) => set({ hasHydrated: hydrated }),
      setFocusedSectionId: (sectionId) => set({ focusedSectionId: sectionId }),

      undo: () => {
        const state = get();
        if (state.past.length === 0) return false;
        const previous = state.past[state.past.length - 1];
        const current = captureSnapshot(state);
        const nextPast = state.past.slice(0, -1);
        const nextFuture = [current, ...state.future].slice(0, MAX_HISTORY_LENGTH);
        set({
          masterLibrary: deepClone(previous.masterLibrary),
          versions: deepClone(previous.versions),
          activeVersionId: previous.activeVersionId,
          snapshots: deepClone(previous.snapshots),
          applications: deepClone(previous.applications),
          past: nextPast,
          future: nextFuture,
          lastHistoryKey: null,
          lastHistoryTimestamp: 0,
          lastSavedAt: nowIso(),
          cloudRevision: state.cloudRevision + 1,
        });
        return true;
      },

      redo: () => {
        const state = get();
        if (state.future.length === 0) return false;
        const next = state.future[0];
        const current = captureSnapshot(state);
        const nextPast = [...state.past, current].slice(-MAX_HISTORY_LENGTH);
        const nextFuture = state.future.slice(1);
        set({
          masterLibrary: deepClone(next.masterLibrary),
          versions: deepClone(next.versions),
          activeVersionId: next.activeVersionId,
          snapshots: deepClone(next.snapshots),
          applications: deepClone(next.applications),
          past: nextPast,
          future: nextFuture,
          lastHistoryKey: null,
          lastHistoryTimestamp: 0,
          lastSavedAt: nowIso(),
          cloudRevision: state.cloudRevision + 1,
        });
        return true;
      },

      setActiveVersion: (versionId) => {
        const state = get();
        const exists = state.versions.some((v) => v.id === versionId);
        if (exists && versionId !== state.activeVersionId) {
          set({
            activeVersionId: versionId,
            focusedSectionId: null,
            lastSavedAt: nowIso(),
            cloudRevision: state.cloudRevision + 1,
          });
        }
      },

      createVersionFromMaster: ({ title, targetCompany, targetRole, templateId }) => {
        const stateNow = get();
        const master = stateNow.masterLibrary;
        const inheritedBasics = deepClone(master.basics);
        if (!inheritedBasics.avatar) {
          const donor = stateNow.versions.find((v) => Boolean(v.basics.avatar));
          if (donor?.basics.avatar) {
            inheritedBasics.avatar = donor.basics.avatar;
            inheritedBasics.showAvatar = true;
            inheritedBasics.avatarShape = donor.basics.avatarShape ?? 'rect';
          }
        }
        const newId = createId('ver');
        const newVersion: ResumeVersion = {
          id: newId,
          title: title.trim() || '新建投递版本',
          targetCompany: targetCompany?.trim() || undefined,
          targetRole: targetRole?.trim() || undefined,
          updatedAt: nowIso(),
          themeConfig: {
            ...DEFAULT_THEME_CONFIG,
            templateId: templateId ?? DEFAULT_THEME_CONFIG.templateId,
          },
          basics: inheritedBasics,
          sections: buildSectionsFromMaster(master),
        };
        set((state) => ({
          ...nextHistoryFields(state),
          versions: [newVersion, ...state.versions],
          activeVersionId: newId,
          focusedSectionId: null,
        }));
        return newId;
      },

      createBlankVersion: ({ title, targetCompany, targetRole }) => {
        const stateNow = get();
        const master = stateNow.masterLibrary;
        const inheritedBasics = deepClone(master.basics);
        if (!inheritedBasics.avatar) {
          const donor = stateNow.versions.find((v) => Boolean(v.basics.avatar));
          if (donor?.basics.avatar) {
            inheritedBasics.avatar = donor.basics.avatar;
            inheritedBasics.showAvatar = true;
            inheritedBasics.avatarShape = donor.basics.avatarShape ?? 'rect';
          }
        }
        const newId = createId('ver');
        const newVersion: ResumeVersion = {
          id: newId,
          title: title.trim() || '空白简历版本',
          targetCompany: targetCompany?.trim() || undefined,
          targetRole: targetRole?.trim() || undefined,
          updatedAt: nowIso(),
          themeConfig: { ...DEFAULT_THEME_CONFIG },
          basics: inheritedBasics,
          sections: [
            {
              id: createId('sec'),
              type: 'education',
              title: '教育背景',
              enabled: true,
              items: [],
            },
            {
              id: createId('sec'),
              type: 'experience',
              title: '实习与工作经历',
              enabled: true,
              items: [],
            },
            {
              id: createId('sec'),
              type: 'skills',
              title: '专业技能',
              enabled: true,
              items: [],
            },
          ],
        };
        set((state) => ({
          ...nextHistoryFields(state),
          versions: [newVersion, ...state.versions],
          activeVersionId: newId,
          focusedSectionId: null,
        }));
        return newId;
      },

      duplicateVersion: (versionId, newTitle) => {
        const source = get().versions.find((v) => v.id === versionId);
        if (!source) return null;
        const copy = rekeyImportedVersion(source);
        copy.title = newTitle?.trim() || `${source.title} (副本)`;
        set((state) => ({
          ...nextHistoryFields(state),
          versions: [copy, ...state.versions],
          activeVersionId: copy.id,
          focusedSectionId: null,
        }));
        return copy.id;
      },

      updateVersionMeta: (versionId, patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(state, `ver-meta:${versionId}:${Object.keys(safePatch).join(',')}`),
          versions: state.versions.map((v) =>
            v.id === versionId
              ? {
                  ...v,
                  ...safePatch,
                  updatedAt: nowIso(),
                }
              : v
          ),
        }));
      },

      deleteVersion: (versionId) => {
        const current = get().versions;
        if (current.length <= 1) return false;
        const nextVersions = current.filter((v) => v.id !== versionId);
        const nextActiveId =
          get().activeVersionId === versionId ? nextVersions[0].id : get().activeVersionId;
        set((state) => ({
          ...nextHistoryFields(state),
          versions: nextVersions,
          activeVersionId: nextActiveId,
          focusedSectionId: null,
        }));
        return true;
      },

      updateBasics: (patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(
            state,
            `basics:${state.activeVersionId}:${Object.keys(safePatch).join(',')}`
          ),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            basics: { ...v.basics, ...safePatch },
          })),
        }));
      },

      applyAvatarToAllVersions: (avatarDataUrl, options) => {
        const syncAll = options?.syncAll !== false;
        const shapeOverride = options?.avatarShape;
        const stateNow = get();

        if (!syncAll) {
          set((state) => ({
            ...nextHistoryFields(state),
            versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
              ...v,
              basics: {
                ...v.basics,
                avatar: avatarDataUrl,
                showAvatar: true,
                ...(shapeOverride ? { avatarShape: shapeOverride } : {}),
              },
            })),
          }));
          return 1;
        }

        const stamp = nowIso();
        const totalVersions = stateNow.versions.length;

        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: {
            ...state.masterLibrary,
            basics: {
              ...state.masterLibrary.basics,
              avatar: avatarDataUrl,
              showAvatar: true,
              avatarShape: shapeOverride ?? state.masterLibrary.basics.avatarShape ?? 'rect',
            },
            updatedAt: stamp,
          },
          versions: state.versions.map((v) => {
            const isActive = v.id === state.activeVersionId;
            // Respect versions where the user explicitly hid an existing portrait (e.g., overseas/EN CV)
            const hadExplicitlyHiddenAvatar = Boolean(v.basics.avatar) && v.basics.showAvatar === false;
            const nextShowAvatar = isActive
              ? true
              : hadExplicitlyHiddenAvatar
                ? false
                : v.basics.showAvatar || v.themeConfig.locale !== 'en';
            return {
              ...v,
              updatedAt: stamp,
              basics: {
                ...v.basics,
                avatar: avatarDataUrl,
                showAvatar: nextShowAvatar,
                ...(isActive && shapeOverride ? { avatarShape: shapeOverride } : {}),
              },
            };
          }),
        }));

        return totalVersions;
      },

      applyWechatQrToAllVersions: (qr, options) => {
        const syncAll = options?.syncAll !== false;
        const stateNow = get();

        const patchFields = {
          wechatQrPayload: qr.wechatQrPayload,
          wechatQrImage: qr.wechatQrImage,
          wechatQrRenderMode: qr.wechatQrRenderMode,
          ...(qr.wechatQrLabel !== undefined ? { wechatQrLabel: qr.wechatQrLabel } : {}),
          ...(qr.wechatQrSubLabel !== undefined ? { wechatQrSubLabel: qr.wechatQrSubLabel } : {}),
          ...(qr.wechatQrPosition !== undefined
            ? { wechatQrPosition: deepClone(qr.wechatQrPosition) }
            : {}),
        };

        if (!syncAll) {
          set((state) => ({
            ...nextHistoryFields(state),
            versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
              ...v,
              basics: {
                ...v.basics,
                ...patchFields,
                showWechatQr: true,
              },
            })),
          }));
          return 1;
        }

        const stamp = nowIso();
        const totalVersions = stateNow.versions.length;

        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: {
            ...state.masterLibrary,
            basics: {
              ...state.masterLibrary.basics,
              ...patchFields,
              showWechatQr: true,
            },
            updatedAt: stamp,
          },
          versions: state.versions.map((v) => {
            const isActive = v.id === state.activeVersionId;
            const hadExistingQr = Boolean(v.basics.wechatQrPayload || v.basics.wechatQrImage);
            const hadExplicitlyHidden = hadExistingQr && v.basics.showWechatQr === false;
            const nextShow = isActive
              ? true
              : hadExplicitlyHidden
                ? false
                : v.basics.showWechatQr || v.themeConfig.locale !== 'en';
            return {
              ...v,
              updatedAt: stamp,
              basics: {
                ...v.basics,
                ...patchFields,
                showWechatQr: nextShow,
              },
            };
          }),
        }));

        return totalVersions;
      },

      syncBasicsFromMaster: () => {
        const masterBasics = deepClone(get().masterLibrary.basics);
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            basics: masterBasics,
          })),
        }));
      },

      pushBasicsToMaster: () => {
        const active = get().versions.find((v) => v.id === get().activeVersionId);
        if (!active) return;
        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: {
            ...state.masterLibrary,
            basics: deepClone(active.basics),
            updatedAt: nowIso(),
          },
        }));
      },

      updateThemeConfig: (patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(
            state,
            `theme:${state.activeVersionId}:${Object.keys(safePatch).join(',')}`
          ),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            themeConfig: { ...v.themeConfig, ...safePatch },
          })),
        }));
      },

      previewThemePatch: (patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          versions: state.versions.map((v) =>
            v.id === state.activeVersionId
              ? { ...v, themeConfig: { ...v.themeConfig, ...safePatch } }
              : v
          ),
        }));
      },

      commitThemeOptimization: (originalTheme, finalTheme) => {
        const safeOriginal = deepClone(originalTheme);
        const safeFinal = deepClone(finalTheme);
        set((state) => {
          const originalSnapshot: HistorySnapshot = deepClone({
            masterLibrary: state.masterLibrary,
            versions: state.versions.map((v) =>
              v.id === state.activeVersionId ? { ...v, themeConfig: safeOriginal } : v
            ),
            activeVersionId: state.activeVersionId,
            snapshots: state.snapshots,
            applications: state.applications,
          });
          const nextPast = [...state.past, originalSnapshot];
          if (nextPast.length > MAX_HISTORY_LENGTH) {
            nextPast.shift();
          }
          return {
            past: nextPast,
            future: [],
            lastHistoryKey: null,
            lastHistoryTimestamp: 0,
            lastSavedAt: nowIso(),
            cloudRevision: state.cloudRevision + 1,
            versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
              ...v,
              themeConfig: safeFinal,
            })),
          };
        });
      },

      resetThemeConfig: () => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            themeConfig: {
              ...v.themeConfig,
              fontSize: DEFAULT_THEME_CONFIG.fontSize,
              lineHeight: DEFAULT_THEME_CONFIG.lineHeight,
              letterSpacing: DEFAULT_THEME_CONFIG.letterSpacing,
              itemGap: DEFAULT_THEME_CONFIG.itemGap,
              pagePadding: DEFAULT_THEME_CONFIG.pagePadding,
              sectionGap: DEFAULT_THEME_CONFIG.sectionGap,
            },
          })),
        }));
      },

      updateTitleBar: (patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(state, `titlebar:${state.activeVersionId}`),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            titleBar: {
              enabled: v.titleBar?.enabled ?? false,
              title: v.titleBar?.title ?? '个人简历',
              slogan: v.titleBar?.slogan ?? 'PERSONAL RESUME',
              ...safePatch,
            },
          })),
        }));
      },

      updateCoverLetter: (patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(
            state,
            `cover-letter:${state.activeVersionId}:${Object.keys(safePatch).join(',')}`
          ),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            coverLetter: {
              enabled: v.coverLetter?.enabled ?? false,
              title: v.coverLetter?.title ?? '自荐信',
              salutation: v.coverLetter?.salutation ?? '尊敬的招聘负责人：',
              content: v.coverLetter?.content ?? '',
              signOff: v.coverLetter?.signOff ?? `此致\n敬礼！\n${v.basics.name || '求职者'}`,
              ...safePatch,
            },
          })),
        }));
      },

      applyLocaleSectionTitles: (locale) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            themeConfig: {
              ...v.themeConfig,
              locale,
            },
            sections: v.sections.map((sec) => ({
              ...sec,
              title:
                locale === 'en'
                  ? SECTION_TYPE_META[sec.type].englishTitle
                  : SECTION_TYPE_META[sec.type].defaultTitle,
            })),
          })),
        }));
      },

      addSection: (type, customTitle) => {
        const newSectionId = createId('sec');
        const newSection: ResumeSection = {
          id: newSectionId,
          type,
          title: customTitle?.trim() || SECTION_TYPE_META[type].defaultTitle,
          enabled: true,
          items: [
            {
              id: createId('item'),
              title: '',
              subtitle: '',
              dateRange: '',
              location: '',
              description: [''],
              tags: [],
              enabled: true,
            },
          ],
        };
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: [...v.sections, newSection],
          })),
          focusedSectionId: newSectionId,
        }));
        return newSectionId;
      },

      updateSectionTitle: (sectionId, title) => {
        set((state) => ({
          ...nextHistoryFields(state, `sec-title:${sectionId}`),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) => (s.id === sectionId ? { ...s, title } : s)),
          })),
        }));
      },

      toggleSectionEnabled: (sectionId) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId ? { ...s, enabled: !s.enabled } : s
            ),
          })),
        }));
      },

      deleteSection: (sectionId) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.filter((s) => s.id !== sectionId),
          })),
          focusedSectionId: state.focusedSectionId === sectionId ? null : state.focusedSectionId,
        }));
      },

      reorderSections: (activeId, overId) => {
        if (activeId === overId) return;
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => {
            const oldIndex = v.sections.findIndex((s) => s.id === activeId);
            const newIndex = v.sections.findIndex((s) => s.id === overId);
            if (oldIndex < 0 || newIndex < 0) return v;
            return {
              ...v,
              sections: arrayMove(v.sections, oldIndex, newIndex),
            };
          }),
        }));
      },

      moveSectionByOffset: (sectionId, delta) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => {
            const idx = v.sections.findIndex((s) => s.id === sectionId);
            const nextIdx = idx + delta;
            if (idx < 0 || nextIdx < 0 || nextIdx >= v.sections.length) return v;
            return {
              ...v,
              sections: arrayMove(v.sections, idx, nextIdx),
            };
          }),
        }));
      },

      addItem: (sectionId) => {
        const newItemId = createId('item');
        const newItem: ResumeItem = {
          id: newItemId,
          title: '',
          subtitle: '',
          dateRange: '',
          location: '',
          description: [''],
          tags: [],
          enabled: true,
        };
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId ? { ...s, items: [...s.items, newItem] } : s
            ),
          })),
        }));
        return newItemId;
      },

      updateItem: (sectionId, itemId, patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(
            state,
            `item:${sectionId}:${itemId}:${Object.keys(safePatch).join(',')}`
          ),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    items: s.items.map((item) =>
                      item.id === itemId ? { ...item, ...safePatch } : item
                    ),
                  }
                : s
            ),
          })),
        }));
      },

      toggleItemEnabled: (sectionId, itemId) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    items: s.items.map((item) =>
                      item.id === itemId ? { ...item, enabled: !item.enabled } : item
                    ),
                  }
                : s
            ),
          })),
        }));
      },

      duplicateItem: (sectionId, itemId) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) => {
              if (s.id !== sectionId) return s;
              const idx = s.items.findIndex((i) => i.id === itemId);
              if (idx < 0) return s;
              const copy = deepClone(s.items[idx]);
              copy.id = createId('item');
              copy.title = copy.title ? `${copy.title} (副本)` : '新建条目 (副本)';
              const nextItems = [...s.items];
              nextItems.splice(idx + 1, 0, copy);
              return { ...s, items: nextItems };
            }),
          })),
        }));
      },

      deleteItem: (sectionId, itemId) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? { ...s, items: s.items.filter((item) => item.id !== itemId) }
                : s
            ),
          })),
        }));
      },

      reorderItems: (sectionId, activeId, overId) => {
        if (activeId === overId) return;
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) => {
              if (s.id !== sectionId) return s;
              const oldIndex = s.items.findIndex((item) => item.id === activeId);
              const newIndex = s.items.findIndex((item) => item.id === overId);
              if (oldIndex < 0 || newIndex < 0) return s;
              return {
                ...s,
                items: arrayMove(s.items, oldIndex, newIndex),
              };
            }),
          })),
        }));
      },

      addBullet: (sectionId, itemId, initialText = '') => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    items: s.items.map((item) =>
                      item.id === itemId
                        ? { ...item, description: [...item.description, initialText] }
                        : item
                    ),
                  }
                : s
            ),
          })),
        }));
      },

      updateBullet: (sectionId, itemId, bulletIndex, text) => {
        set((state) => ({
          ...nextHistoryFields(state, `bullet:${sectionId}:${itemId}:${bulletIndex}`),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    items: s.items.map((item) => {
                      if (item.id !== itemId) return item;
                      const next = [...item.description];
                      next[bulletIndex] = text;
                      return { ...item, description: next };
                    }),
                  }
                : s
            ),
          })),
        }));
      },

      removeBullet: (sectionId, itemId, bulletIndex) => {
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    items: s.items.map((item) => {
                      if (item.id !== itemId) return item;
                      const next = item.description.filter((_, idx) => idx !== bulletIndex);
                      return { ...item, description: next };
                    }),
                  }
                : s
            ),
          })),
        }));
      },

      moveBullet: (sectionId, itemId, fromIndex, toIndex) => {
        if (fromIndex === toIndex) return;
        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    items: s.items.map((item) => {
                      if (item.id !== itemId) return item;
                      if (
                        fromIndex < 0 ||
                        toIndex < 0 ||
                        fromIndex >= item.description.length ||
                        toIndex >= item.description.length
                      ) {
                        return item;
                      }
                      return {
                        ...item,
                        description: arrayMove(item.description, fromIndex, toIndex),
                      };
                    }),
                  }
                : s
            ),
          })),
        }));
      },

      autoBoldAllMetricsInActiveVersion: () => {
        const active = get().versions.find((v) => v.id === get().activeVersionId);
        if (!active) return 0;

        let totalBolded = 0;
        const nextSections = active.sections.map((sec) => {
          if (!sec.enabled) return sec;
          return {
            ...sec,
            items: sec.items.map((item) => {
              if (!item.enabled) return item;
              const nextDesc = item.description.map((line) => {
                const { next, boldedCount } = autoBoldBulletMetrics(line);
                totalBolded += boldedCount;
                return next;
              });
              return { ...item, description: nextDesc };
            }),
          };
        });

        if (totalBolded === 0) return 0;

        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: nextSections,
          })),
        }));

        return totalBolded;
      },

      updateMasterBasics: (patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(state, `master-basics:${Object.keys(safePatch).join(',')}`),
          masterLibrary: {
            ...state.masterLibrary,
            basics: { ...state.masterLibrary.basics, ...safePatch },
            updatedAt: nowIso(),
          },
        }));
      },

      addMasterItem: (category, partial) => {
        const safePartial = partial ? deepClone(partial) : undefined;
        const newId = createId('m');
        const newMasterItem: MasterLibraryItem = {
          id: newId,
          category,
          title: safePartial?.title ?? '新建履历条目',
          subtitle: safePartial?.subtitle ?? '',
          dateRange: safePartial?.dateRange ?? '',
          location: safePartial?.location ?? '',
          description: safePartial?.description ? [...safePartial.description] : [''],
          tags: safePartial?.tags ? [...safePartial.tags] : [],
          enabled: true,
          updatedAt: nowIso(),
          note: safePartial?.note,
        };
        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: {
            ...state.masterLibrary,
            items: [newMasterItem, ...state.masterLibrary.items],
            updatedAt: nowIso(),
          },
        }));
        return newId;
      },

      updateMasterItem: (masterItemId, patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: {
            ...state.masterLibrary,
            items: state.masterLibrary.items.map((item) =>
              item.id === masterItemId
                ? {
                    ...item,
                    ...safePatch,
                    updatedAt: nowIso(),
                  }
                : item
            ),
            updatedAt: nowIso(),
          },
        }));
      },

      deleteMasterItem: (masterItemId) => {
        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: {
            ...state.masterLibrary,
            items: state.masterLibrary.items.filter((item) => item.id !== masterItemId),
            updatedAt: nowIso(),
          },
        }));
      },

      pullMasterItemToVersion: (masterItemId, targetSectionId) => {
        const masterItem = get().masterLibrary.items.find((i) => i.id === masterItemId);
        if (!masterItem) return null;

        const clonedItem = cloneMasterToResumeItem(masterItem);
        let destinationSectionId = targetSectionId;

        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => {
            const target = destinationSectionId
              ? v.sections.find((s) => s.id === destinationSectionId)
              : v.sections.find((s) => s.type === masterItem.category);

            if (target) {
              destinationSectionId = target.id;
              return {
                ...v,
                sections: v.sections.map((s) =>
                  s.id === target.id ? { ...s, enabled: true, items: [...s.items, clonedItem] } : s
                ),
              };
            }

            const newSecId = createId('sec');
            destinationSectionId = newSecId;
            return {
              ...v,
              sections: [
                ...v.sections,
                {
                  id: newSecId,
                  type: masterItem.category,
                  title: SECTION_TYPE_META[masterItem.category].defaultTitle,
                  enabled: true,
                  items: [clonedItem],
                },
              ],
            };
          }),
          focusedSectionId: destinationSectionId ?? null,
        }));

        return clonedItem.id;
      },

      pullMasterItemsToVersion: (masterItemIds) => {
        const uniqueIds = Array.from(new Set(masterItemIds));
        const masterLookup = new Map(get().masterLibrary.items.map((m) => [m.id, m]));
        const itemsToImport = uniqueIds
          .map((id) => masterLookup.get(id))
          .filter((item): item is MasterLibraryItem => item !== undefined);

        if (itemsToImport.length === 0) return 0;

        let lastDestSectionId: string | null = null;

        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => {
            const nextSections = deepClone(v.sections);

            for (const masterItem of itemsToImport) {
              const clonedItem = cloneMasterToResumeItem(masterItem);
              const existingSection = nextSections.find((s) => s.type === masterItem.category);
              if (existingSection) {
                existingSection.enabled = true;
                existingSection.items.push(clonedItem);
                lastDestSectionId = existingSection.id;
              } else {
                const newSecId = createId('sec');
                nextSections.push({
                  id: newSecId,
                  type: masterItem.category,
                  title: SECTION_TYPE_META[masterItem.category].defaultTitle,
                  enabled: true,
                  items: [clonedItem],
                });
                lastDestSectionId = newSecId;
              }
            }

            return {
              ...v,
              sections: nextSections,
            };
          }),
          focusedSectionId: lastDestSectionId,
        }));

        return itemsToImport.length;
      },

      pushVersionItemToMaster: (sectionId, itemId, mode) => {
        const active = get().versions.find((v) => v.id === get().activeVersionId);
        if (!active) return null;
        const section = active.sections.find((s) => s.id === sectionId);
        if (!section) return null;
        const item = section.items.find((i) => i.id === itemId);
        if (!item) return null;

        const clonedItem = deepClone(item);
        const existingLinked =
          mode === 'update-linked' && clonedItem.masterItemId
            ? get().masterLibrary.items.find((m) => m.id === clonedItem.masterItemId)
            : undefined;

        if (existingLinked) {
          set((state) => ({
            ...nextHistoryFields(state),
            masterLibrary: {
              ...state.masterLibrary,
              items: state.masterLibrary.items.map((m) =>
                m.id === existingLinked.id
                  ? {
                      ...m,
                      category: section.type,
                      title: clonedItem.title,
                      subtitle: clonedItem.subtitle,
                      dateRange: clonedItem.dateRange,
                      location: clonedItem.location,
                      description: [...clonedItem.description],
                      tags: clonedItem.tags ? [...clonedItem.tags] : [],
                      updatedAt: nowIso(),
                    }
                  : m
              ),
              updatedAt: nowIso(),
            },
          }));
          return existingLinked.id;
        }

        const newMasterId = createId('m');
        const newMasterRecord: MasterLibraryItem = {
          id: newMasterId,
          category: section.type,
          title: clonedItem.title || '未命名经历',
          subtitle: clonedItem.subtitle,
          dateRange: clonedItem.dateRange,
          location: clonedItem.location,
          description: [...clonedItem.description],
          tags: clonedItem.tags ? [...clonedItem.tags] : [],
          enabled: true,
          updatedAt: nowIso(),
          note: `沉淀自「${active.title}」`,
        };

        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: {
            ...state.masterLibrary,
            items: [newMasterRecord, ...state.masterLibrary.items],
            updatedAt: nowIso(),
          },
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
            ...v,
            sections: v.sections.map((s) =>
              s.id === sectionId
                ? {
                    ...s,
                    items: s.items.map((i) =>
                      i.id === itemId ? { ...i, masterItemId: newMasterId } : i
                    ),
                  }
                : s
            ),
          })),
        }));

        return newMasterId;
      },

      syncAllActiveItemsToMaster: () => {
        const stateNow = get();
        const active = stateNow.versions.find((v) => v.id === stateNow.activeVersionId);
        if (!active) return { added: 0, updated: 0 };

        const existingMaster = deepClone(stateNow.masterLibrary.items);
        const masterById = new Map(existingMaster.map((m) => [m.id, m]));
        const makeSignature = (cat: ResumeSectionType, title: string, subtitle?: string, dateRange?: string): string =>
          `${cat}::${title.trim().toLowerCase()}::${(subtitle ?? '').trim().toLowerCase()}::${dateRange?.trim().toLowerCase() ?? ''}`;
        const masterBySig = new Map(
          existingMaster.map((m) => [makeSignature(m.category, m.title, m.subtitle, m.dateRange), m])
        );

        let added = 0;
        let updated = 0;
        const stamp = nowIso();
        const itemMasterLinkMap = new Map<string, string>();

        for (const sec of active.sections) {
          for (const item of sec.items) {
            const hasContent = Boolean(
              item.title.trim() ||
                item.subtitle?.trim() ||
                item.description.some((line) => line.trim().length > 0)
            );
            if (!hasContent) continue;

            const sig = makeSignature(sec.type, item.title, item.subtitle, item.dateRange);
            const matched =
              (item.masterItemId ? masterById.get(item.masterItemId) : undefined) ??
              masterBySig.get(sig);

            if (matched) {
              matched.category = sec.type;
              matched.title = item.title || matched.title;
              matched.subtitle = item.subtitle;
              matched.dateRange = item.dateRange;
              matched.location = item.location;
              matched.description = [...item.description];
              matched.tags = item.tags ? [...item.tags] : [];
              matched.skillBars = item.skillBars ? deepClone(item.skillBars) : undefined;
              matched.updatedAt = stamp;
              itemMasterLinkMap.set(item.id, matched.id);
              updated += 1;
            } else {
              const newId = createId('m');
              const created: MasterLibraryItem = {
                id: newId,
                category: sec.type,
                title: item.title || '未命名经历',
                subtitle: item.subtitle,
                dateRange: item.dateRange,
                location: item.location,
                description: [...item.description],
                tags: item.tags ? [...item.tags] : [],
                skillBars: item.skillBars ? deepClone(item.skillBars) : undefined,
                enabled: true,
                updatedAt: stamp,
                note: `批量归档自「${active.title}」`,
              };
              existingMaster.unshift(created);
              masterById.set(newId, created);
              masterBySig.set(sig, created);
              itemMasterLinkMap.set(item.id, newId);
              added += 1;
            }
          }
        }

        if (added === 0 && updated === 0) return { added: 0, updated: 0 };

        set((state) => {
          const shouldSyncBasics = !state.masterLibrary.basics.name.trim() && Boolean(active.basics.name.trim());
          return {
            ...nextHistoryFields(state),
            masterLibrary: {
              ...state.masterLibrary,
              basics: shouldSyncBasics ? deepClone(active.basics) : state.masterLibrary.basics,
              items: existingMaster,
              updatedAt: stamp,
            },
            versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => ({
              ...v,
              sections: v.sections.map((s) => ({
                ...s,
                items: s.items.map((it) => {
                  const linkedId = itemMasterLinkMap.get(it.id);
                  return linkedId && it.masterItemId !== linkedId
                    ? { ...it, masterItemId: linkedId }
                    : it;
                }),
              })),
            })),
          };
        });

        return { added, updated };
      },

      createSnapshot: (label, versionId) => {
        const stateNow = get();
        const targetId = versionId ?? stateNow.activeVersionId;
        const source = stateNow.versions.find((v) => v.id === targetId);
        if (!source) return null;

        const snapId = createId('snap');
        const createdAt = nowIso();
        const snapshot: ResumeSnapshot = {
          id: snapId,
          label: label.trim() || `${source.title} · 快照`,
          versionId: source.id,
          versionTitle: source.title,
          createdAt,
          version: dehydrateVersionForSnapshot(
            source,
            stateNow.masterLibrary.basics.avatar,
            stateNow.masterLibrary.basics.wechatQrImage
          ),
        };

        set((state) => ({
          ...nextHistoryFields(state),
          snapshots: [snapshot, ...state.snapshots].slice(0, MAX_CLOUD_SNAPSHOTS),
        }));
        return snapId;
      },

      restoreSnapshot: (snapshotId) => {
        const stateNow = get();
        const snap = stateNow.snapshots.find((s) => s.id === snapshotId);
        if (!snap) return false;

        const hydratedVersion = hydrateSnapshotVersion(
          snap.version,
          stateNow.masterLibrary.basics.avatar,
          stateNow.masterLibrary.basics.wechatQrImage
        );
        hydratedVersion.updatedAt = nowIso();

        const existingTarget = stateNow.versions.some((v) => v.id === snap.versionId);

        if (existingTarget) {
          hydratedVersion.id = snap.versionId;
          set((state) => ({
            ...nextHistoryFields(state),
            versions: state.versions.map((v) =>
              v.id === snap.versionId ? hydratedVersion : v
            ),
            activeVersionId: snap.versionId,
            focusedSectionId: null,
          }));
        } else {
          const restoredCopy = rekeyImportedVersion(hydratedVersion);
          restoredCopy.title = `${snap.versionTitle} (快照恢复)`;
          set((state) => ({
            ...nextHistoryFields(state),
            versions: [restoredCopy, ...state.versions],
            activeVersionId: restoredCopy.id,
            focusedSectionId: null,
          }));
        }
        return true;
      },

      deleteSnapshot: (snapshotId) => {
        set((state) => ({
          ...nextHistoryFields(state),
          snapshots: state.snapshots.filter((s) => s.id !== snapshotId),
        }));
      },

      mergeItemAcrossVersions: (
        sourceVersionId,
        sourceSectionId,
        sourceItemId,
        targetVersionId
      ) => {
        if (sourceVersionId === targetVersionId) return false;
        const stateNow = get();
        const sourceVer = stateNow.versions.find((v) => v.id === sourceVersionId);
        const targetVer = stateNow.versions.find((v) => v.id === targetVersionId);
        if (!sourceVer || !targetVer) return false;

        const sourceSec = sourceVer.sections.find((s) => s.id === sourceSectionId);
        const sourceItem = sourceSec?.items.find((i) => i.id === sourceItemId);
        if (!sourceSec || !sourceItem) return false;

        const copiedItem: ResumeItem = {
          ...deepClone(sourceItem),
          id: createId('item'),
          enabled: true,
        };

        set((state) => ({
          ...nextHistoryFields(state),
          versions: state.versions.map((v) => {
            if (v.id !== targetVersionId) return v;
            const nextSections = deepClone(v.sections);
            const matchedSection =
              nextSections.find(
                (s) =>
                  s.type === sourceSec.type &&
                  s.title.trim().toLowerCase() === sourceSec.title.trim().toLowerCase()
              ) ?? nextSections.find((s) => s.type === sourceSec.type);

            if (matchedSection) {
              matchedSection.enabled = true;
              const existingIdx = matchedSection.items.findIndex(
                (it) =>
                  it.title.trim().toLowerCase() === sourceItem.title.trim().toLowerCase() &&
                  (it.subtitle ?? '').trim().toLowerCase() ===
                    (sourceItem.subtitle ?? '').trim().toLowerCase()
              );
              if (existingIdx >= 0) {
                matchedSection.items[existingIdx] = {
                  ...copiedItem,
                  id: matchedSection.items[existingIdx].id,
                };
              } else {
                matchedSection.items.push(copiedItem);
              }
            } else {
              nextSections.push({
                id: createId('sec'),
                type: sourceSec.type,
                title: sourceSec.title,
                enabled: true,
                items: [copiedItem],
              });
            }

            return {
              ...v,
              updatedAt: nowIso(),
              sections: nextSections,
            };
          }),
        }));

        return true;
      },

      addApplication: (record) => {
        const newId = createId('app');
        const created: JobApplicationRecord = {
          ...deepClone(record),
          id: newId,
          updatedAt: nowIso(),
        };
        set((state) => ({
          ...nextHistoryFields(state),
          applications: [created, ...state.applications].slice(0, MAX_APPLICATIONS),
        }));
        return newId;
      },

      updateApplication: (id, patch) => {
        const safePatch = deepClone(patch);
        set((state) => ({
          ...nextHistoryFields(state, `app:${id}:${Object.keys(safePatch).join(',')}`),
          applications: state.applications.map((a) =>
            a.id === id ? { ...a, ...safePatch, updatedAt: nowIso() } : a
          ),
        }));
      },

      deleteApplication: (id) => {
        set((state) => ({
          ...nextHistoryFields(state),
          applications: state.applications.filter((a) => a.id !== id),
        }));
      },

      importPublicationBullets: ({
        targetSectionId,
        sectionTitle,
        itemTitle,
        subtitle,
        dateRange,
        bullets,
        tags,
      }) => {
        const cleanBullets = bullets.map((b) => b.trim()).filter(Boolean);
        const newItemId = createId('item');
        const newItem: ResumeItem = {
          id: newItemId,
          title: itemTitle.trim() || '代表性学术论文与科研成果',
          subtitle: subtitle?.trim() || '',
          dateRange: dateRange.trim() || '',
          location: '',
          description: cleanBullets.length > 0 ? cleanBullets : [''],
          tags: tags ?? [],
          enabled: true,
        };

        let destinationSectionId = targetSectionId;

        set((state) => ({
          ...nextHistoryFields(state),
          versions: updateActiveVersionInList(state.versions, state.activeVersionId, (v) => {
            if (targetSectionId !== 'new-custom') {
              const existing = v.sections.find((s) => s.id === targetSectionId);
              if (existing) {
                destinationSectionId = existing.id;
                return {
                  ...v,
                  sections: v.sections.map((s) =>
                    s.id === existing.id
                      ? { ...s, enabled: true, items: [...s.items, newItem] }
                      : s
                  ),
                };
              }
            }

            const newSecId = createId('sec');
            destinationSectionId = newSecId;
            return {
              ...v,
              sections: [
                ...v.sections,
                {
                  id: newSecId,
                  type: 'custom',
                  title:
                    sectionTitle?.trim() ||
                    (v.themeConfig.locale === 'en' ? 'Publications & Research' : '学术论文与科研成果'),
                  enabled: true,
                  items: [newItem],
                },
              ],
            };
          }),
          focusedSectionId: destinationSectionId === 'new-custom' ? null : destinationSectionId,
        }));

        return destinationSectionId;
      },

      importSingleVersion: (version) => {
        const rekeyed = rekeyImportedVersion(version);
        set((state) => ({
          ...nextHistoryFields(state),
          versions: [rekeyed, ...state.versions],
          activeVersionId: rekeyed.id,
          focusedSectionId: null,
        }));
        return rekeyed.id;
      },

      importFullWorkspace: (payload) => {
        const clonedMaster = deepClone(payload.masterLibrary);
        const clonedVersions = deepClone(payload.versions);
        const clonedSnapshots = Array.isArray(payload.snapshots)
          ? deepClone(payload.snapshots).slice(0, MAX_CLOUD_SNAPSHOTS)
          : [];
        const clonedApplications = Array.isArray(payload.applications)
          ? deepClone(payload.applications).slice(0, MAX_APPLICATIONS)
          : [];
        const validActiveId = clonedVersions.some((v) => v.id === payload.activeVersionId)
          ? payload.activeVersionId
          : clonedVersions[0].id;

        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: clonedMaster,
          versions: clonedVersions,
          activeVersionId: validActiveId,
          snapshots: clonedSnapshots,
          applications: clonedApplications,
          focusedSectionId: null,
        }));
      },

      hydrateFromCloud: (payload) => {
        const clonedMaster = deepClone(payload.masterLibrary);
        const clonedVersions = deepClone(payload.versions);
        if (clonedVersions.length === 0) return;
        const validActiveId = clonedVersions.some((v) => v.id === payload.activeVersionId)
          ? payload.activeVersionId
          : clonedVersions[0].id;

        set({
          masterLibrary: clonedMaster,
          versions: clonedVersions,
          activeVersionId: validActiveId,
          snapshots: Array.isArray(payload.snapshots)
            ? deepClone(payload.snapshots).slice(0, MAX_CLOUD_SNAPSHOTS)
            : [],
          applications: Array.isArray(payload.applications)
            ? deepClone(payload.applications).slice(0, MAX_APPLICATIONS)
            : [],
          focusedSectionId: null,
          past: [],
          future: [],
          lastHistoryKey: null,
          lastHistoryTimestamp: 0,
          lastSavedAt: payload.updatedAt || nowIso(),
          cloudRevision: 0,
        });
      },

      clearPrivateSession: () => {
        const blankVersions = deepClone(INITIAL_RESUME_VERSIONS);
        set({
          masterLibrary: deepClone(INITIAL_MASTER_LIBRARY),
          versions: blankVersions,
          activeVersionId: blankVersions[0].id,
          snapshots: [],
          applications: [],
          focusedSectionId: null,
          past: [],
          future: [],
          lastHistoryKey: null,
          lastHistoryTimestamp: 0,
          lastSavedAt: nowIso(),
          cloudRevision: 0,
        });
        try {
          localStorage.removeItem('resume-studio-storage-v1');
        } catch {
          // ignore storage cleanup errors
        }
      },

      resetToDemoData: () => {
        const freshVersions = deepClone(INITIAL_RESUME_VERSIONS);
        set((state) => ({
          ...nextHistoryFields(state),
          masterLibrary: deepClone(INITIAL_MASTER_LIBRARY),
          versions: freshVersions,
          activeVersionId: freshVersions[0].id,
          snapshots: [],
          applications: [],
          focusedSectionId: null,
        }));
      },
    }),
    {
      name: 'resume-studio-storage-v1',
      version: 6,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState: unknown, persistedVersion: number) => {
        if (typeof persistedState === 'object' && persistedState !== null) {
          const stateRecord = persistedState as Partial<{
            masterLibrary: MasterLibrary;
            versions: ResumeVersion[];
            activeVersionId: string;
            snapshots: ResumeSnapshot[];
            applications: JobApplicationRecord[];
            lastSavedAt: string;
          }>;
          if (
            persistedVersion < 5 &&
            stateRecord.masterLibrary?.basics?.email === 'zhiyuan.lin@example.edu.cn'
          ) {
            const freshVersions = deepClone(INITIAL_RESUME_VERSIONS);
            return {
              masterLibrary: deepClone(INITIAL_MASTER_LIBRARY),
              versions: freshVersions,
              activeVersionId: freshVersions[0].id,
              snapshots: [],
              applications: [],
              lastSavedAt: nowIso(),
            };
          }
          return {
            ...stateRecord,
            snapshots: Array.isArray(stateRecord.snapshots) ? stateRecord.snapshots : [],
            applications: Array.isArray(stateRecord.applications) ? stateRecord.applications : [],
          } as ResumeStoreState;
        }
        return persistedState as ResumeStoreState;
      },
      partialize: (state) => ({
        masterLibrary: state.masterLibrary,
        versions: state.versions,
        activeVersionId: state.activeVersionId,
        snapshots: state.snapshots,
        applications: state.applications,
        lastSavedAt: state.lastSavedAt,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

export function selectActiveVersion(state: ResumeStoreState): ResumeVersion {
  return (
    state.versions.find((v) => v.id === state.activeVersionId) ?? state.versions[0]
  );
}
