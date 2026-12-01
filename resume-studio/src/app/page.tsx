'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import {
  BottomEditorDrawer,
  type ActiveEditorTab,
} from '@/components/editor/BottomEditorDrawer';
import { JdMatchDrawer } from '@/components/editor/JdMatchDrawer';
import { MasterLibraryDrawer } from '@/components/editor/MasterLibraryDrawer';
import { VersionDrawer } from '@/components/editor/VersionDrawer';
import { Canvas } from '@/components/preview/Canvas';
import { PrintContainer } from '@/components/preview/PrintContainer';
import { CoverLetterModal } from '@/components/toolbar/CoverLetterModal';
import { TopStyleBar } from '@/components/toolbar/TopStyleBar';
import { selectActiveVersion, useResumeStore } from '@/stores/useResumeStore';
import type { ResumeSectionType } from '@/types/resume';

export default function ResumeStudioPage(): React.ReactElement {
  const activeVersion = useResumeStore(selectActiveVersion);
  const lastSavedAt = useResumeStore((s) => s.lastSavedAt);
  const undo = useResumeStore((s) => s.undo);
  const redo = useResumeStore((s) => s.redo);
  const hasHydrated = useResumeStore((s) => s.hasHydrated);

  const [mounted, setMounted] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveEditorTab>('basics');

  const [versionDrawerOpen, setVersionDrawerOpen] = useState<boolean>(false);
  const [libraryOpen, setLibraryOpen] = useState<boolean>(false);
  const [jdMatchOpen, setJdMatchOpen] = useState<boolean>(false);
  const [coverLetterOpen, setCoverLetterOpen] = useState<boolean>(false);
  const [libraryCategory, setLibraryCategory] = useState<ResumeSectionType | 'all'>('all');

  const [savePulse, setSavePulse] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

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
    if (!mounted || !hasHydrated) return;
    setSavePulse(true);
    const id = window.setTimeout(() => setSavePulse(false), 650);
    return () => window.clearTimeout(id);
  }, [lastSavedAt, mounted, hasHydrated]);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3000);
  }, []);

  // Global keyboard shortcuts for Undo / Redo when not editing inside an input
  useEffect(() => {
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
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo, showToast]);

  const handleOpenLibrary = useCallback((category?: ResumeSectionType) => {
    setLibraryCategory(category ?? 'all');
    setLibraryOpen(true);
  }, []);

  const handleSelectTab = useCallback((tab: ActiveEditorTab) => {
    setActiveTab(tab);
    setDrawerOpen(true);
  }, []);

  const handleCanvasBasicsClick = useCallback(() => {
    setActiveTab('basics');
    setDrawerOpen(true);
  }, []);

  const handleCanvasSectionClick = useCallback((sectionId: string) => {
    setActiveTab(sectionId);
    setDrawerOpen(true);
  }, []);

  // YCResume UX: opening spacing/font/skin popover auto-collapses the bottom editor
  // so the full A4 sheet responds unobstructed in real time
  const handleStylePopoverOpen = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  if (!mounted || !hasHydrated) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-600">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm">
          <FileText className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-slate-900">Resume Studio</p>
        <p className="text-xs text-slate-500">正在加载本地履历库与多版本数据...</p>
      </div>
    );
  }

  return (
    <>
      {/* Calm Paper-First Workspace Shell (Hidden during @media print) */}
      <div className="no-print flex h-screen w-screen flex-col overflow-hidden bg-[#2b3242] text-slate-900">
        {/* 1. Clean Single-Row Top Toolbar with Floating Style Popovers */}
        <TopStyleBar
          activeVersion={activeVersion}
          savePulse={savePulse}
          onStylePopoverOpen={handleStylePopoverOpen}
          onOpenVersions={() => setVersionDrawerOpen(true)}
          onOpenLibrary={() => handleOpenLibrary()}
          onOpenJdMatch={() => setJdMatchOpen(true)}
          onOpenCoverLetter={() => setCoverLetterOpen(true)}
          onNotify={showToast}
        />

        {/* 2. Unobstructed Hero A4 Preview Canvas */}
        <main className="min-h-0 flex-1 overflow-hidden">
          <Canvas
            version={activeVersion}
            onSelectBasics={handleCanvasBasicsClick}
            onSelectSection={handleCanvasSectionClick}
            onOpenCoverLetter={() => setCoverLetterOpen(true)}
          />
        </main>

        {/* 3. Collapsible Bottom Single-Module Editor Drawer */}
        <BottomEditorDrawer
          version={activeVersion}
          open={drawerOpen}
          activeTab={activeTab}
          onToggleOpen={() => setDrawerOpen((v) => !v)}
          onSelectTab={handleSelectTab}
          onOpenLibrary={handleOpenLibrary}
          onNotify={showToast}
        />

        {/* Slide-Over Drawers for Multi-Version & Global Master Library */}
        <VersionDrawer
          open={versionDrawerOpen}
          onClose={() => setVersionDrawerOpen(false)}
          onNotify={showToast}
        />

        <MasterLibraryDrawer
          open={libraryOpen}
          initialCategory={libraryCategory}
          onClose={() => setLibraryOpen(false)}
          onNotify={showToast}
        />

        <JdMatchDrawer
          open={jdMatchOpen}
          version={activeVersion}
          onClose={() => setJdMatchOpen(false)}
          onNotify={showToast}
        />

        <CoverLetterModal
          open={coverLetterOpen}
          version={activeVersion}
          onClose={() => setCoverLetterOpen(false)}
          onNotify={showToast}
        />

        {/* Subtle Floating Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-18 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full border border-slate-700 bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-2xl backdrop-blur-sm"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span>{toastMessage}</span>
          </div>
        )}
      </div>

      {/* Dedicated 1:1 Unscaled A4 Print Container */}
      <PrintContainer version={activeVersion} />
    </>
  );
}
