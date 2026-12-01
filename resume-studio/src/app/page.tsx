'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { ResumeAuthGate } from '@/components/auth/ResumeAuthGate';
import {
  BottomEditorDrawer,
  type ActiveEditorTab,
} from '@/components/editor/BottomEditorDrawer';
import { JdMatchDrawer } from '@/components/editor/JdMatchDrawer';
import { MasterLibraryDrawer } from '@/components/editor/MasterLibraryDrawer';
import { VersionDrawer } from '@/components/editor/VersionDrawer';
import { Canvas, type CanvasFocusRequest } from '@/components/preview/Canvas';
import { PrintContainer } from '@/components/preview/PrintContainer';
import { CoverLetterModal } from '@/components/toolbar/CoverLetterModal';
import { TopStyleBar, type CloudSyncStatus } from '@/components/toolbar/TopStyleBar';
import {
  checkAuthHealth,
  fetchCloudWorkspace,
  logoutPrivateVault,
  saveCloudWorkspace,
} from '@/lib/resumeCloudApi';
import { measureLiveLayoutState, runLiveLayoutOptimization } from '@/lib/liveLayoutRunner';
import type { OptimizationMode } from '@/lib/layoutOptimizer';
import { selectActiveVersion, useResumeStore } from '@/stores/useResumeStore';
import type { MasterLibrary, ResumeSectionType, ResumeVersion } from '@/types/resume';

type AuthStage = 'checking' | 'locked' | 'loading-cloud' | 'ready';

export default function ResumeStudioPage(): React.ReactElement {
  const activeVersion = useResumeStore(selectActiveVersion);
  const lastSavedAt = useResumeStore((s) => s.lastSavedAt);
  const cloudRevision = useResumeStore((s) => s.cloudRevision);
  const undo = useResumeStore((s) => s.undo);
  const redo = useResumeStore((s) => s.redo);
  const hasHydrated = useResumeStore((s) => s.hasHydrated);
  const hydrateFromCloud = useResumeStore((s) => s.hydrateFromCloud);
  const clearPrivateSession = useResumeStore((s) => s.clearPrivateSession);

  const [mounted, setMounted] = useState<boolean>(false);
  const [authStage, setAuthStage] = useState<AuthStage>('checking');
  const [apiUnreachable, setApiUnreachable] = useState<boolean>(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('offline');

  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveEditorTab>('basics');
  const [canvasFocusRequest, setCanvasFocusRequest] = useState<CanvasFocusRequest | null>(null);
  const focusSeqRef = useRef<number>(0);

  const [versionDrawerOpen, setVersionDrawerOpen] = useState<boolean>(false);
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [jdMatchOpen, setJdMatchOpen] = useState<boolean>(false);
  const [coverLetterOpen, setCoverLetterOpen] = useState<boolean>(false);
  const [libraryCategory, setLibraryCategory] = useState<ResumeSectionType | 'all'>('all');

  const [savePulse, setSavePulse] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const cloudEnabledRef = useRef<boolean>(false);
  const lastSyncedRevisionRef = useRef<number>(0);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setDrawerOpen(false);
    }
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

  // Zero-flash parallel auth boot matching /journal/ & /stats/
  useEffect(() => {
    if (!mounted || !hasHydrated) return;
    let cancelled = false;

    const boot = async (): Promise<void> => {
      const health = await checkAuthHealth();
      if (cancelled) return;

      setApiUnreachable(health.unreachable);
      if (health.authenticated) {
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
  }, [mounted, hasHydrated, loadCloudAndEnter]);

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

  // Global keyboard shortcuts for Undo / Redo when authenticated
  useEffect(() => {
    if (authStage !== 'ready') return;
    const handleKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null;
      const isTextControl =
        target !== null &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isTextControl) return;

      const isMod = event.ctrlKey || event.metaKey;
      if (!isMod) return;

      const key = event.key.toLowerCase();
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
  }, [authStage, undo, redo, showToast]);

  const handleLogout = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    cloudEnabledRef.current = false;
    lastSyncedRevisionRef.current = 0;
    await logoutPrivateVault();
    clearPrivateSession();
    setCloudSyncStatus('offline');
    setAuthStage('locked');
    showToast('已安全退出私密会话并清理本机缓存');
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
      triggerCanvasFocus(tab);
    },
    [triggerCanvasFocus]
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
    setDrawerOpen(false);
  }, []);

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
        onAuthenticated={() => {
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
          savePulse={savePulse}
          cloudSyncStatus={cloudSyncStatus}
          onStylePopoverOpen={handleStylePopoverOpen}
          onOpenVersions={() => setVersionDrawerOpen(true)}
          onOpenLibrary={() => handleOpenLibrary()}
          onOpenJdMatch={() => setJdMatchOpen(true)}
          onOpenCoverLetter={() => setCoverLetterOpen(true)}
          onLogout={cloudEnabledRef.current ? handleLogout : undefined}
          onNotify={showToast}
        />

        {/* 2. Unobstructed Hero A4 Preview Canvas */}
        <main className="min-h-0 flex-1 overflow-hidden">
          <Canvas
            version={activeVersion}
            focusRequest={canvasFocusRequest}
            onSelectBasics={handleCanvasBasicsClick}
            onSelectSection={handleCanvasSectionClick}
            onOpenCoverLetter={() => setCoverLetterOpen(true)}
            onNotify={showToast}
          />
        </main>

        {/* 3. YCResume-Inspired Collapsible Bottom Module Editor */}
        <BottomEditorDrawer
          version={activeVersion}
          open={drawerOpen}
          activeTab={activeTab}
          onToggleOpen={() => setDrawerOpen((v) => !v)}
          onSelectTab={handleSelectTab}
          onOpenLibrary={handleOpenLibrary}
          onNotify={showToast}
        />
      </div>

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
        onNotify={showToast}
      />

      <CoverLetterModal
        open={coverLetterOpen}
        onClose={() => setCoverLetterOpen(false)}
        version={activeVersion}
        onNotify={showToast}
      />

      {/* Dedicated Lossless A4 Print Target (Visible ONLY under @media print) */}
      <PrintContainer version={activeVersion} />

      {/* Subtle macOS Floating HUD Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="no-print pointer-events-none fixed right-5 bottom-16 z-[60]"
        >
          <div className="animate-mac-toast flex items-center gap-2 rounded-full bg-[#1D1D1F]/90 px-4 py-2 text-xs font-medium text-white shadow-[0_12px_32px_-8px_rgba(0,0,0,0.38)] ring-1 ring-white/15 backdrop-blur-xl">
            <span className="h-1.5 w-1.5 rounded-full bg-[#34C759] shadow-[0_0_6px_rgba(52,199,89,0.75)]" />
            <span>{toastMessage}</span>
          </div>
        </div>
      )}
    </>
  );
}
