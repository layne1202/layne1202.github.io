'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { ResumeAuthGate } from '@/components/auth/ResumeAuthGate';
import {
  ApplicationTrackerDrawer,
  type ApplicationDraftSeed,
} from '@/components/editor/ApplicationTrackerDrawer';
import {
  BottomEditorDrawer,
  type ActiveEditorTab,
} from '@/components/editor/BottomEditorDrawer';
import { JdMatchDrawer } from '@/components/editor/JdMatchDrawer';
import { MasterLibraryDrawer } from '@/components/editor/MasterLibraryDrawer';
import { PublicationImportModal } from '@/components/editor/PublicationImportModal';
import { VersionDrawer } from '@/components/editor/VersionDrawer';
import {
  Canvas,
  type CanvasFocusRequest,
  type DeskTheme,
  type WorkspaceLayoutMode,
} from '@/components/preview/Canvas';
import { PrintContainer } from '@/components/preview/PrintContainer';
import { SharedResumeViewer } from '@/components/preview/SharedResumeViewer';
import { AiInterviewModal } from '@/components/toolbar/AiInterviewModal';
import { CommandPaletteModal } from '@/components/toolbar/CommandPaletteModal';
import { CoverLetterModal } from '@/components/toolbar/CoverLetterModal';
import { ShareLinkModal } from '@/components/toolbar/ShareLinkModal';
import {
  TopStyleBar,
  type CloudSyncStatus,
  type ExportModalTrigger,
} from '@/components/toolbar/TopStyleBar';
import { useResumePrint } from '@/hooks/useResumePrint';
import {
  exportResumeAsMarkdown,
  loadExportFilenamePattern,
  saveExportFilenamePattern,
} from '@/lib/exportUtils';
import { exportResumeAsLatex, exportResumeAsRenderCvYaml } from '@/lib/latexExport';
import {
  broadcastSsoEvent,
  checkAuthHealth,
  consumeGoogleAuthError,
  fetchCloudWorkspace,
  logoutPrivateVault,
  saveCloudWorkspace,
  subscribeSsoEvents,
} from '@/lib/resumeCloudApi';
import { measureLiveLayoutState, runLiveLayoutOptimization } from '@/lib/liveLayoutRunner';
import type { OptimizationMode } from '@/lib/layoutOptimizer';
import { createRedactedResumeVersion, DEFAULT_REDACT_OPTIONS } from '@/lib/writingCopilot';
import { selectActiveVersion, useResumeStore } from '@/stores/useResumeStore';
import type {
  ExportFilenamePattern,
  MasterLibrary,
  RedactOptions,
  ResumeSectionType,
  ResumeVersion,
} from '@/types/resume';

type AuthStage = 'checking' | 'locked' | 'loading-cloud' | 'ready';

const DESK_THEME_STORAGE_KEY = 'resume-studio-desk-theme';
const LAYOUT_MODE_STORAGE_KEY = 'resume-studio-layout-mode';
const REDACT_OPTIONS_STORAGE_KEY = 'resume-studio-redact-options';
const AUTO_SCROLL_STORAGE_KEY = 'resume-studio-auto-scroll';

export default function ResumeStudioPage(): React.ReactElement {
  const activeVersion = useResumeStore(selectActiveVersion);
  const versions = useResumeStore((s) => s.versions);
  const setActiveVersion = useResumeStore((s) => s.setActiveVersion);
  const lastSavedAt = useResumeStore((s) => s.lastSavedAt);
  const cloudRevision = useResumeStore((s) => s.cloudRevision);
  const undo = useResumeStore((s) => s.undo);
  const redo = useResumeStore((s) => s.redo);
  const hasHydrated = useResumeStore((s) => s.hasHydrated);
  const hydrateFromCloud = useResumeStore((s) => s.hydrateFromCloud);
  const clearPrivateSession = useResumeStore((s) => s.clearPrivateSession);

  const { triggerPrint } = useResumePrint();

  const [mounted, setMounted] = useState<boolean>(false);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [authStage, setAuthStage] = useState<AuthStage>('checking');
  const [apiUnreachable, setApiUnreachable] = useState<boolean>(false);
  const [googleQuickLoginEnabled, setGoogleQuickLoginEnabled] = useState<boolean>(false);
  const [gateError, setGateError] = useState<string>('');
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('offline');

  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveEditorTab>('basics');
  const [canvasFocusRequest, setCanvasFocusRequest] = useState<CanvasFocusRequest | null>(null);
  const focusSeqRef = useRef<number>(0);

  const [deskTheme, setDeskTheme] = useState<DeskTheme>('light');
  const [layoutMode, setLayoutMode] = useState<WorkspaceLayoutMode>('bottom');
  const [isDesktopWide, setIsDesktopWide] = useState<boolean>(false);
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [redactOptions, setRedactOptions] = useState<RedactOptions>(DEFAULT_REDACT_OPTIONS);
  const [scanMode, setScanMode] = useState<boolean>(false);
  const [showPageGuides, setShowPageGuides] = useState<boolean>(true);
  const [autoScrollToSection, setAutoScrollToSection] = useState<boolean>(true);
  const [filenamePattern, setFilenamePattern] = useState<ExportFilenamePattern>('name-title-date');
  const [manualSyncing, setManualSyncing] = useState<boolean>(false);

  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);
  const [externalTemplateOpenSeq, setExternalTemplateOpenSeq] = useState<number>(0);
  const [externalIoModalSeq, setExternalIoModalSeq] = useState<number>(0);
  const [exportModalTrigger, setExportModalTrigger] = useState<ExportModalTrigger | null>(null);

  const [versionDrawerOpen, setVersionDrawerOpen] = useState<boolean>(false);
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [jdMatchOpen, setJdMatchOpen] = useState<boolean>(false);
  const [coverLetterOpen, setCoverLetterOpen] = useState<boolean>(false);
  const [libraryCategory, setLibraryCategory] = useState<ResumeSectionType | 'all'>('all');

  const [pubImportOpen, setPubImportOpen] = useState<boolean>(false);
  const [pubImportSectionId, setPubImportSectionId] = useState<string | undefined>(undefined);
  const [trackerOpen, setTrackerOpen] = useState<boolean>(false);
  const [trackerDraftSeed, setTrackerDraftSeed] = useState<ApplicationDraftSeed | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState<boolean>(false);
  const [aiInitialJd, setAiInitialJd] = useState<string>('');
  const [shareModalOpen, setShareModalOpen] = useState<boolean>(false);

  const [savePulse, setSavePulse] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const cloudEnabledRef = useRef<boolean>(false);
  const lastSyncedRevisionRef = useRef<number>(0);
  const syncTimerRef = useRef<number | null>(null);

  const previewVersion = useMemo(
    () => (privacyMode ? createRedactedResumeVersion(activeVersion, redactOptions) : activeVersion),
    [activeVersion, privacyMode, redactOptions]
  );

  const effectiveLayoutMode: WorkspaceLayoutMode =
    isDesktopWide && layoutMode === 'split' ? 'split' : 'bottom';

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;
    try {
      const shareParam = new URLSearchParams(window.location.search).get('share')?.trim() || '';
      if (shareParam) {
        setShareToken(shareParam);
        return;
      }
    } catch {
      // ignore URL parse error
    }
    if (window.innerWidth < 768) {
      setDrawerOpen(false);
    }
    const updateWidth = (): void => {
      setIsDesktopWide(window.innerWidth >= 1024);
    };
    updateWidth();
    window.addEventListener('resize', updateWidth);

    try {
      const savedDesk = window.localStorage.getItem(DESK_THEME_STORAGE_KEY);
      if (savedDesk === 'dark' || savedDesk === 'light') {
        setDeskTheme(savedDesk);
      }
      const savedLayout = window.localStorage.getItem(LAYOUT_MODE_STORAGE_KEY);
      if (savedLayout === 'split' || savedLayout === 'bottom') {
        setLayoutMode(savedLayout);
      }
      const savedRedact = window.localStorage.getItem(REDACT_OPTIONS_STORAGE_KEY);
      if (savedRedact) {
        const parsed = JSON.parse(savedRedact) as Partial<RedactOptions>;
        setRedactOptions({
          maskName: typeof parsed.maskName === 'boolean' ? parsed.maskName : true,
          maskContact: typeof parsed.maskContact === 'boolean' ? parsed.maskContact : true,
          blurMedia: typeof parsed.blurMedia === 'boolean' ? parsed.blurMedia : true,
        });
      }
      const savedAutoScroll = window.localStorage.getItem(AUTO_SCROLL_STORAGE_KEY);
      if (savedAutoScroll === '0' || savedAutoScroll === 'false') {
        setAutoScrollToSection(false);
      }
      setFilenamePattern(loadExportFilenamePattern());
    } catch {
      // ignore storage errors
    }

    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  // Localhost-only E2E layout benchmark bridge (zero production exposure)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const host = window.location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1') return;

    const benchApi = {
      enterOffline: (): void => {
        cloudEnabledRef.current = false;
        setCloudSyncStatus('offline');
        setAuthStage('ready');
      },
      loadVersion: (version: ResumeVersion, masterLibrary?: MasterLibrary): void => {
        const master: MasterLibrary = masterLibrary ?? {
          basics: version.basics,
          items: [],
          updatedAt: version.updatedAt,
        };
        useResumeStore.getState().hydrateFromCloud({
          masterLibrary: master,
          versions: [version],
          activeVersionId: version.id,
          updatedAt: version.updatedAt,
        });
      },
      measure: () => measureLiveLayoutState(),
      optimize: (mode: OptimizationMode) =>
        runLiveLayoutOptimization(mode, { commitToHistory: false }),
      getActiveVersion: () => selectActiveVersion(useResumeStore.getState()),
      getStoreState: () => {
        const s = useResumeStore.getState();
        return {
          versionsCount: s.versions.length,
          snapshotsCount: s.snapshots.length,
          applicationsCount: s.applications.length,
          activeVersionId: s.activeVersionId,
        };
      },
    };

    (window as unknown as Record<string, unknown>).__RESUME_BENCHMARK__ = benchApi;
    return () => {
      delete (window as unknown as Record<string, unknown>).__RESUME_BENCHMARK__;
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  const loadCloudAndEnter = useCallback(async () => {
    setAuthStage('loading-cloud');
    const res = await fetchCloudWorkspace();

    if (res.status === 401) {
      cloudEnabledRef.current = false;
      setCloudSyncStatus('offline');
      setAuthStage('locked');
      return;
    }

    if (res.ok && res.data?.workspace && res.data.workspace.versions.length > 0) {
      const ws = res.data.workspace;
      const stamp = ws.updatedAt || res.data.updatedAt || new Date().toISOString();
      lastSyncedRevisionRef.current = 0;
      hydrateFromCloud({
        masterLibrary: ws.masterLibrary,
        versions: ws.versions,
        activeVersionId: ws.activeVersionId,
        snapshots: ws.snapshots,
        applications: ws.applications,
        updatedAt: stamp,
      });
      cloudEnabledRef.current = true;
      setCloudSyncStatus('synced');
      setAuthStage('ready');
      return;
    }

    // Authenticated, but D1 has no workspace saved yet — preserve current local state and enable sync
    const current = useResumeStore.getState();
    lastSyncedRevisionRef.current = current.cloudRevision;
    cloudEnabledRef.current = true;
    setCloudSyncStatus(res.ok ? 'synced' : 'error');
    setAuthStage('ready');
  }, [hydrateFromCloud]);

  // Zero-flash parallel auth boot matching /, /journal/, & /stats/
  useEffect(() => {
    if (!mounted || !hasHydrated || shareToken) return;
    let cancelled = false;

    const oauthErr = consumeGoogleAuthError();
    if (oauthErr) {
      setGateError(oauthErr);
    }

    const boot = async (): Promise<void> => {
      const health = await checkAuthHealth();
      if (cancelled) return;

      setApiUnreachable(health.unreachable);
      setGoogleQuickLoginEnabled(health.googleQuickLoginEnabled);
      if (health.authenticated) {
        setGateError('');
        await loadCloudAndEnter();
        return;
      }

      cloudEnabledRef.current = false;
      setCloudSyncStatus('offline');
      setAuthStage('locked');
    };

    void boot();
    return () => {
      cancelled = true;
    };
  }, [mounted, hasHydrated, shareToken, loadCloudAndEnter]);

  // Cross-tab SSO sync: logout in any other tab locks & wipes local state; login auto-unlocks
  useEffect(() => {
    if (!mounted) return;
    return subscribeSsoEvents({
      onLogout: () => {
        if (syncTimerRef.current !== null) {
          window.clearTimeout(syncTimerRef.current);
        }
        cloudEnabledRef.current = false;
        lastSyncedRevisionRef.current = 0;
        clearPrivateSession();
        setCloudSyncStatus('offline');
        setGateError('已在其他空间退出登录，简历工坊已同步锁定。');
        setAuthStage('locked');
        void checkAuthHealth().then((h) => setGoogleQuickLoginEnabled(h.googleQuickLoginEnabled));
      },
      onLogin: () => {
        if (authStage === 'ready' || authStage === 'loading-cloud') return;
        void checkAuthHealth().then((h) => {
          setGoogleQuickLoginEnabled(h.googleQuickLoginEnabled);
          if (h.authenticated) {
            setGateError('');
            void loadCloudAndEnter();
          }
        });
      },
    });
  }, [mounted, authStage, clearPrivateSession, loadCloudAndEnter]);

  // Debounced cloud auto-sync to Cloudflare D1 on any user edit or version switch
  useEffect(() => {
    if (authStage !== 'ready' || !cloudEnabledRef.current) return;
    if (cloudRevision <= lastSyncedRevisionRef.current) return;

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    setCloudSyncStatus('syncing');
    syncTimerRef.current = window.setTimeout(async () => {
      const state = useResumeStore.getState();
      const sentRevision = state.cloudRevision;
      const res = await saveCloudWorkspace({
        schemaVersion: 1,
        masterLibrary: state.masterLibrary,
        versions: state.versions,
        activeVersionId: state.activeVersionId,
        snapshots: state.snapshots,
        applications: state.applications,
        updatedAt: state.lastSavedAt,
      });

      if (res.status === 401) {
        cloudEnabledRef.current = false;
        setCloudSyncStatus('offline');
        setAuthStage('locked');
        showToast('登录会话已过期，请重新验证身份');
        return;
      }

      if (res.ok) {
        lastSyncedRevisionRef.current = Math.max(lastSyncedRevisionRef.current, sentRevision);
        if (useResumeStore.getState().cloudRevision <= lastSyncedRevisionRef.current) {
          setCloudSyncStatus('synced');
        }
      } else {
        setCloudSyncStatus('error');
      }
    }, 700);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [authStage, cloudRevision, showToast]);

  // Keep activeTab valid whenever switching resume versions
  useEffect(() => {
    if (activeTab === 'basics') return;
    const stillExists = activeVersion.sections.some((s) => s.id === activeTab);
    if (!stillExists) {
      setActiveTab('basics');
    }
  }, [activeVersion.id, activeVersion.sections, activeTab]);

  // Gentle auto-save indicator pulse
  useEffect(() => {
    if (!mounted || !hasHydrated || authStage !== 'ready') return;
    setSavePulse(true);
    const id = window.setTimeout(() => setSavePulse(false), 650);
    return () => window.clearTimeout(id);
  }, [lastSavedAt, mounted, hasHydrated, authStage]);

  const applyDeskTheme = useCallback((next: DeskTheme) => {
    setDeskTheme(next);
    try {
      window.localStorage.setItem(DESK_THEME_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleDeskTheme = useCallback(() => {
    setDeskTheme((prev) => {
      const next: DeskTheme = prev === 'light' ? 'dark' : 'light';
      try {
        window.localStorage.setItem(DESK_THEME_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const applyLayoutMode = useCallback(
    (next: WorkspaceLayoutMode) => {
      if (next === 'split' && typeof window !== 'undefined' && window.innerWidth < 1024) {
        showToast('左右分屏写作模式请在宽度 ≥ 1024px 的桌面端使用');
        return;
      }
      setLayoutMode(next);
      try {
        window.localStorage.setItem(LAYOUT_MODE_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      showToast(
        next === 'split'
          ? '已切换为左右分屏模式（左侧简历 · 右侧输入面板，可拖拽中间分隔线调宽）'
          : '已切换为上下分屏模式'
      );
      setDrawerOpen(true);
    },
    [showToast]
  );

  const toggleLayoutMode = useCallback(() => {
    applyLayoutMode(layoutMode === 'split' ? 'bottom' : 'split');
  }, [applyLayoutMode, layoutMode]);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyMode((prev) => {
      const next = !prev;
      showToast(
        next
          ? '已开启隐私脱敏模式（仅预览与导出打码，原数据不受影响）'
          : '已关闭隐私脱敏模式，恢复真实简历视图'
      );
      return next;
    });
  }, [showToast]);

  const updateRedactOptions = useCallback((patch: Partial<RedactOptions>) => {
    setRedactOptions((prev) => {
      const next: RedactOptions = { ...prev, ...patch };
      try {
        window.localStorage.setItem(REDACT_OPTIONS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const toggleAutoScroll = useCallback(() => {
    setAutoScrollToSection((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(AUTO_SCROLL_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const applyFilenamePattern = useCallback(
    (pattern: ExportFilenamePattern) => {
      setFilenamePattern(pattern);
      saveExportFilenamePattern(pattern);
      showToast('已更新导出文件命名规则');
    },
    [showToast]
  );

  const handleManualCloudSync = useCallback(async () => {
    if (!cloudEnabledRef.current || manualSyncing) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    setManualSyncing(true);
    setCloudSyncStatus('syncing');
    const state = useResumeStore.getState();
    const sentRevision = state.cloudRevision;
    const res = await saveCloudWorkspace({
      schemaVersion: 1,
      masterLibrary: state.masterLibrary,
      versions: state.versions,
      activeVersionId: state.activeVersionId,
      snapshots: state.snapshots,
      applications: state.applications,
      updatedAt: state.lastSavedAt,
    });
    setManualSyncing(false);

    if (res.status === 401) {
      cloudEnabledRef.current = false;
      setCloudSyncStatus('offline');
      setAuthStage('locked');
      showToast('登录会话已过期，请重新验证身份');
      return;
    }
    if (res.ok) {
      lastSyncedRevisionRef.current = Math.max(lastSyncedRevisionRef.current, sentRevision);
      setCloudSyncStatus('synced');
      showToast('已立即同步最新简历数据至 Cloudflare D1 云端');
    } else {
      setCloudSyncStatus('error');
      showToast(res.error || '云端同步失败，本地修改已安全保留');
    }
  }, [manualSyncing, showToast]);

  // Global keyboard shortcuts (⌘K Spotlight, ⌘\ Split-Screen, ⌘E Toggle Editor, ⌘Z/⇧⌘Z Undo/Redo)
  useEffect(() => {
    if (authStage !== 'ready') return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      const isMod = event.ctrlKey || event.metaKey;
      if (!isMod) return;

      const key = event.key.toLowerCase();

      // ⌘K works even inside text inputs for instant Spotlight command search
      if (key === 'k' && !event.shiftKey) {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }

      // ⌘\ toggles Desktop Split-Screen Mode
      if (event.key === '\\' && !event.shiftKey) {
        event.preventDefault();
        toggleLayoutMode();
        return;
      }

      const target = event.target as HTMLElement | null;
      const isTextControl =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isTextControl) return;

      if (key === 'z' && !event.shiftKey) {
        if (undo()) {
          event.preventDefault();
          showToast('已撤销上一步操作');
        }
      } else if ((key === 'z' && event.shiftKey) || key === 'y') {
        if (redo()) {
          event.preventDefault();
          showToast('已重做操作');
        }
      } else if (key === 'e' && !event.shiftKey) {
        event.preventDefault();
        setDrawerOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authStage, undo, redo, showToast, toggleLayoutMode]);

  const handleLogout = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    cloudEnabledRef.current = false;
    lastSyncedRevisionRef.current = 0;
    await logoutPrivateVault();
    clearPrivateSession();
    broadcastSsoEvent('logout');
    setCloudSyncStatus('offline');
    setGateError('');
    setAuthStage('locked');
    void checkAuthHealth().then((h) => setGoogleQuickLoginEnabled(h.googleQuickLoginEnabled));
    showToast('已安全退出并锁定全部空间');
  }, [clearPrivateSession, showToast]);

  const handleEnterLocalOffline = useCallback(() => {
    cloudEnabledRef.current = false;
    setCloudSyncStatus('offline');
    setAuthStage('ready');
    showToast('已进入本地离线开发模式（未连接云端）');
  }, [showToast]);

  const handleOpenLibrary = useCallback((category?: ResumeSectionType) => {
    setLibraryCategory(category ?? 'all');
    setLibraryOpen(true);
  }, []);

  const triggerCanvasFocus = useCallback((targetId: ActiveEditorTab) => {
    focusSeqRef.current += 1;
    setCanvasFocusRequest({ targetId, seq: focusSeqRef.current });
  }, []);

  const handleSelectTab = useCallback(
    (tab: ActiveEditorTab) => {
      setActiveTab(tab);
      setDrawerOpen(true);
      if (autoScrollToSection) {
        triggerCanvasFocus(tab);
      }
    },
    [autoScrollToSection, triggerCanvasFocus]
  );

  const handleCanvasBasicsClick = useCallback(() => {
    setActiveTab('basics');
    if (!drawerOpen) {
      triggerCanvasFocus('basics');
    }
    setDrawerOpen(true);
  }, [drawerOpen, triggerCanvasFocus]);

  const handleCanvasSectionClick = useCallback(
    (sectionId: string) => {
      setActiveTab(sectionId);
      if (!drawerOpen) {
        triggerCanvasFocus(sectionId);
      }
      setDrawerOpen(true);
    },
    [drawerOpen, triggerCanvasFocus]
  );

  const handleStylePopoverOpen = useCallback(() => {
    if (effectiveLayoutMode === 'bottom') {
      setDrawerOpen(false);
    }
  }, [effectiveLayoutMode]);

  const handleSpotlightAutoOptimize = useCallback(async () => {
    const result = await runLiveLayoutOptimization('smart-auto');
    if (result) {
      showToast(result.summary);
    }
  }, [showToast]);

  const handleSpotlightTwoPageOptimize = useCallback(async () => {
    const result = await runLiveLayoutOptimization('smart-two-page');
    if (result) {
      showToast(result.summary);
    }
  }, [showToast]);

  const toggleScanMode = useCallback(() => {
    setScanMode((prev) => {
      const next = !prev;
      showToast(
        next
          ? '已开启 6 秒 HR 扫读热区模拟（检验标题、机构与加粗数据是否一眼抓眼球）'
          : '已退出 6 秒扫读模拟'
      );
      return next;
    });
  }, [showToast]);

  const handleOpenPublicationImport = useCallback((sectionId?: string) => {
    setPubImportSectionId(sectionId);
    setPubImportOpen(true);
  }, []);

  const handleSaveJdToTracker = useCallback(
    (seed: { jdText: string; matchScore: number }) => {
      setTrackerDraftSeed((prev) => ({
        company: activeVersion.targetCompany,
        role: activeVersion.targetRole,
        jdText: seed.jdText,
        matchScore: seed.matchScore,
        versionId: activeVersion.id,
        versionTitle: activeVersion.title,
        seq: (prev?.seq ?? 0) + 1,
      }));
      setTrackerOpen(true);
    },
    [activeVersion.id, activeVersion.targetCompany, activeVersion.targetRole, activeVersion.title]
  );

  const handleOpenAiWithJd = useCallback((jdText: string) => {
    setAiInitialJd(jdText);
    setAiModalOpen(true);
  }, []);

  // Public Read-Only Share Link Mode (`?share=<token>`) — completely isolated from private vault
  if (mounted && shareToken) {
    return <SharedResumeViewer token={shareToken} />;
  }

  // Calm macOS Sequoia Boot Veil (Zero login gate flash when session cookie is already valid)
  if (!mounted || !hasHydrated || authStage === 'checking' || authStage === 'loading-cloud') {
    return (
      <div className="flex h-[100dvh] w-screen flex-col items-center justify-center gap-3.5 bg-[#F5F5F7] text-[#1D1D1F]">
        <div className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-gradient-to-b from-[#1682F6] to-[#0071E3] text-white shadow-[0_8px_24px_-6px_rgba(0,113,227,0.45),inset_0_1px_0_rgba(255,255,255,0.28)]">
          <FileText className="h-5 w-5" strokeWidth={1.85} />
        </div>
        <div className="text-center">
          <p className="text-[15px] font-semibold tracking-[-0.015em] text-[#1D1D1F]">
            Resume Studio
          </p>
          <p className="mt-1 text-xs text-[#6E6E73]">
            {authStage === 'loading-cloud'
              ? '身份验证通过，正在加载私有云端履历库…'
              : '正在校验私密会话…'}
          </p>
        </div>
      </div>
    );
  }

  // Strictly Locked Gate — Zero resume DOM rendered while unauthenticated
  if (authStage === 'locked') {
    return (
      <ResumeAuthGate
        apiUnreachable={apiUnreachable}
        googleQuickLoginEnabled={googleQuickLoginEnabled}
        initialError={gateError}
        onAuthenticated={() => {
          setGateError('');
          broadcastSsoEvent('login');
          void loadCloudAndEnter();
        }}
        onEnterLocalOffline={handleEnterLocalOffline}
      />
    );
  }

  return (
    <>
      {/* Calm macOS Paper-First Workspace Shell (Hidden during @media print) */}
      <div className="no-print flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#E9ECF0] text-[#1D1D1F]">
        {/* 1. Clean Single-Row Top Toolbar with Floating Style Popovers */}
        <TopStyleBar
          activeVersion={activeVersion}
          exportVersion={previewVersion}
          privacyMode={privacyMode}
          redactOptions={redactOptions}
          scanMode={scanMode}
          layoutMode={effectiveLayoutMode}
          deskTheme={deskTheme}
          showPageGuides={showPageGuides}
          autoScrollToSection={autoScrollToSection}
          filenamePattern={filenamePattern}
          savePulse={savePulse}
          cloudSyncStatus={cloudSyncStatus}
          cloudConnected={cloudEnabledRef.current}
          manualSyncing={manualSyncing}
          externalTemplateOpenSeq={externalTemplateOpenSeq}
          externalIoModalSeq={externalIoModalSeq}
          exportModalTrigger={exportModalTrigger}
          onStylePopoverOpen={handleStylePopoverOpen}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onSetLayoutMode={applyLayoutMode}
          onSetDeskTheme={applyDeskTheme}
          onTogglePrivacyMode={togglePrivacyMode}
          onUpdateRedactOptions={updateRedactOptions}
          onToggleScanMode={toggleScanMode}
          onTogglePageGuides={() => setShowPageGuides((v) => !v)}
          onToggleAutoScroll={toggleAutoScroll}
          onSetFilenamePattern={applyFilenamePattern}
          onManualCloudSync={() => void handleManualCloudSync()}
          onOpenIoModal={() => setExternalIoModalSeq((n) => n + 1)}
          onOpenVersions={() => setVersionDrawerOpen(true)}
          onOpenLibrary={() => handleOpenLibrary()}
          onOpenJdMatch={() => setJdMatchOpen(true)}
          onOpenCoverLetter={() => setCoverLetterOpen(true)}
          onOpenTracker={() => setTrackerOpen(true)}
          onOpenAiInterview={() => setAiModalOpen(true)}
          onOpenShareLinks={() => setShareModalOpen(true)}
          onLogout={cloudEnabledRef.current ? handleLogout : undefined}
          onNotify={showToast}
        />

        {/* 2. Adaptive Workspace Stage: Bottom Drawer OR Desktop Split-Screen (Left Resume · Right Editor) */}
        {effectiveLayoutMode === 'split' ? (
          <div className="flex min-h-0 flex-1 flex-row overflow-hidden">
            <main className="min-h-0 min-w-0 flex-1 overflow-hidden">
              <Canvas
                version={previewVersion}
                focusRequest={canvasFocusRequest}
                deskTheme={deskTheme}
                onToggleDeskTheme={toggleDeskTheme}
                layoutMode={effectiveLayoutMode}
                onToggleLayoutMode={toggleLayoutMode}
                privacyMode={privacyMode}
                redactOptions={redactOptions}
                blurMedia={redactOptions.blurMedia}
                onTogglePrivacyMode={togglePrivacyMode}
                scanMode={scanMode}
                onToggleScanMode={toggleScanMode}
                showPageGuides={showPageGuides}
                onTogglePageGuides={() => setShowPageGuides((v) => !v)}
                onSelectBasics={handleCanvasBasicsClick}
                onSelectSection={handleCanvasSectionClick}
                onOpenCoverLetter={() => setCoverLetterOpen(true)}
                onNotify={showToast}
              />
            </main>
            <BottomEditorDrawer
              version={activeVersion}
              open={drawerOpen}
              layoutMode="split"
              activeTab={activeTab}
              onToggleOpen={() => setDrawerOpen((v) => !v)}
              onSelectTab={handleSelectTab}
              onOpenLibrary={handleOpenLibrary}
              onOpenPublicationImport={handleOpenPublicationImport}
              onNotify={showToast}
            />
          </div>
        ) : (
          <>
            <main className="min-h-0 flex-1 overflow-hidden">
              <Canvas
                version={previewVersion}
                focusRequest={canvasFocusRequest}
                deskTheme={deskTheme}
                onToggleDeskTheme={toggleDeskTheme}
                layoutMode={effectiveLayoutMode}
                onToggleLayoutMode={toggleLayoutMode}
                privacyMode={privacyMode}
                redactOptions={redactOptions}
                blurMedia={redactOptions.blurMedia}
                onTogglePrivacyMode={togglePrivacyMode}
                scanMode={scanMode}
                onToggleScanMode={toggleScanMode}
                showPageGuides={showPageGuides}
                onTogglePageGuides={() => setShowPageGuides((v) => !v)}
                onSelectBasics={handleCanvasBasicsClick}
                onSelectSection={handleCanvasSectionClick}
                onOpenCoverLetter={() => setCoverLetterOpen(true)}
                onNotify={showToast}
              />
            </main>

            <BottomEditorDrawer
              version={activeVersion}
              open={drawerOpen}
              layoutMode="bottom"
              activeTab={activeTab}
              onToggleOpen={() => setDrawerOpen((v) => !v)}
              onSelectTab={handleSelectTab}
              onOpenLibrary={handleOpenLibrary}
              onOpenPublicationImport={handleOpenPublicationImport}
              onNotify={showToast}
            />
          </>
        )}
      </div>

      {/* macOS Spotlight Command Palette (⌘K) */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        activeVersion={activeVersion}
        versions={versions}
        layoutMode={effectiveLayoutMode}
        deskTheme={deskTheme}
        privacyMode={privacyMode}
        scanMode={scanMode}
        drawerOpen={drawerOpen}
        onSelectTab={handleSelectTab}
        onSwitchVersion={(verId) => {
          setActiveVersion(verId);
          showToast('已切换投递版本');
        }}
        onToggleLayoutMode={toggleLayoutMode}
        onToggleDeskTheme={toggleDeskTheme}
        onTogglePrivacyMode={togglePrivacyMode}
        onToggleScanMode={toggleScanMode}
        onToggleDrawer={() => setDrawerOpen((v) => !v)}
        onRunAutoOptimize={() => void handleSpotlightAutoOptimize()}
        onRunTwoPageOptimize={() => void handleSpotlightTwoPageOptimize()}
        onOpenTemplates={() => setExternalTemplateOpenSeq((n) => n + 1)}
        onOpenVersions={() => setVersionDrawerOpen(true)}
        onOpenLibrary={() => handleOpenLibrary()}
        onOpenJdMatch={() => setJdMatchOpen(true)}
        onOpenCoverLetter={() => setCoverLetterOpen(true)}
        onOpenAppCopier={() =>
          setExportModalTrigger((prev) => ({ tab: 'copier', seq: (prev?.seq ?? 0) + 1 }))
        }
        onOpenPublicationImport={() => handleOpenPublicationImport()}
        onOpenTracker={() => setTrackerOpen(true)}
        onOpenAiInterview={() => setAiModalOpen(true)}
        onOpenShareLinks={() => setShareModalOpen(true)}
        onOpenIoModal={() => setExternalIoModalSeq((n) => n + 1)}
        onPrintPdf={() => triggerPrint(previewVersion)}
        onExportMarkdown={() => {
          const file = exportResumeAsMarkdown(previewVersion);
          showToast(`已导出 Markdown 简历：${file}`);
        }}
        onExportLatex={() => {
          const file = exportResumeAsLatex(previewVersion);
          showToast(`已导出 Overleaf / XeLaTeX 源码：${file}`);
        }}
        onExportRenderCv={() => {
          const file = exportResumeAsRenderCvYaml(previewVersion);
          showToast(`已导出 RenderCV YAML：${file}`);
        }}
      />

      {/* On-Demand Side Drawers & Modals */}
      <VersionDrawer
        open={versionDrawerOpen}
        onClose={() => setVersionDrawerOpen(false)}
        onNotify={showToast}
      />

      <MasterLibraryDrawer
        open={libraryOpen}
        onClose={() => setLibraryOpen(false)}
        initialCategory={libraryCategory}
        onNotify={showToast}
      />

      <JdMatchDrawer
        open={jdMatchOpen}
        onClose={() => setJdMatchOpen(false)}
        version={activeVersion}
        onSaveToTracker={handleSaveJdToTracker}
        onOpenAiPrep={handleOpenAiWithJd}
        onNotify={showToast}
      />

      <CoverLetterModal
        open={coverLetterOpen}
        onClose={() => setCoverLetterOpen(false)}
        version={activeVersion}
        onNotify={showToast}
      />

      <PublicationImportModal
        open={pubImportOpen}
        onClose={() => setPubImportOpen(false)}
        version={activeVersion}
        defaultSectionId={pubImportSectionId}
        onImportedSection={(secId) => {
          setActiveTab(secId);
          setDrawerOpen(true);
          triggerCanvasFocus(secId);
        }}
        onNotify={showToast}
      />

      <ApplicationTrackerDrawer
        open={trackerOpen}
        onClose={() => setTrackerOpen(false)}
        draftSeed={trackerDraftSeed}
        onJumpToVersion={(verId) => {
          setActiveVersion(verId);
          showToast('已切换至该投递绑定的简历版本');
        }}
        onOpenAiPrep={handleOpenAiWithJd}
        onNotify={showToast}
      />

      <AiInterviewModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        version={activeVersion}
        initialJdText={aiInitialJd}
        onNotify={showToast}
      />

      <ShareLinkModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        version={activeVersion}
        cloudConnected={cloudEnabledRef.current}
        onNotify={showToast}
      />

      {/* Dedicated Lossless Print Target (Visible ONLY under @media print) */}
      <PrintContainer
        version={previewVersion}
        privacyMode={privacyMode}
        blurMedia={redactOptions.blurMedia}
      />

      {/* Subtle macOS Floating HUD Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="studio-toast"
          className="no-print pointer-events-none fixed right-5 bottom-16 z-[60] max-w-[min(90vw,440px)]"
        >
          <div className="animate-mac-toast flex items-center gap-2 rounded-2xl bg-[#1D1D1F]/92 px-4 py-2 text-xs leading-snug font-medium text-white shadow-[0_12px_32px_-8px_rgba(0,0,0,0.38)] ring-1 ring-white/15 backdrop-blur-xl">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#34C759] shadow-[0_0_6px_rgba(52,199,89,0.75)]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </>
  );
}
