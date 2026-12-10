// SPDX-License-Identifier: MIT

import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { RendererStats } from '@lefdef/renderer';
import { CommandPalette } from '@/components/CommandPalette';
import { DropZoneOverlay } from '@/components/DropZoneOverlay';
import { EmptyStateHero } from '@/components/EmptyStateHero';
import { LayoutCanvas } from '@/components/LayoutCanvas';
import { LeftSidebar } from '@/components/LeftSidebar';
import { RecentTabsBar } from '@/components/RecentTabsBar';
import { RightSidebar } from '@/components/RightSidebar';
import { StatusBar } from '@/components/StatusBar';
import { TopToolbar } from '@/components/TopToolbar';
import { AboutAndAlertModals } from '@/components/modals/AboutAndAlertModals';
import { DetailsModal } from '@/components/modals/DetailsModal';
import { ExportImageModal } from '@/components/modals/ExportImageModal';
import { PreferencesModal } from '@/components/modals/PreferencesModal';
import { VoltageConfigModal } from '@/components/modals/VoltageConfigModal';
import { Progress } from '@/components/ui/progress';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useCommandRegistry } from '@/commands/useCommandRegistry';
import { ViewerProvider, useViewerStore } from '@/store/useViewerStore';

const StudioShell: React.FC = () => {
  const {
    lefFiles,
    defFile,
    loading,
    toast,
    setToast,
    leftSidebarOpen,
    rightSidebarOpen,
    setLeftSidebarOpen,
    setRightSidebarOpen,
  } = useViewerStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cursorWorld, setCursorWorld] = useState<[number, number] | null>(null);
  const [stats, setStats] = useState<RendererStats>({
    lastFrameMs: 0,
    visiblePrimitives: 0,
    zoom: 1,
    lodTier: 3,
  });

  useCommandRegistry(() => fileInputRef.current?.click());

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast, setToast]);

  const hasContent = lefFiles.length > 0 || defFile !== null;

  return (
    <TooltipProvider delayDuration={800}>
      <div className="hig-webapp">
        <TopToolbar fileInputRef={fileInputRef} />
        <RecentTabsBar />

        {/* Background Worker Progress Scope Bar */}
        {loading && (
          <div className="osx-scopebar shrink-0 px-3 flex items-center justify-between gap-4 text-[11px] text-[rgba(0,0,0,0.82)]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-medium truncate">{loading.stage}</span>
              <span className="font-mono text-[10px] text-[rgba(0,0,0,0.55)] truncate">
                {loading.fileName}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Progress value={Math.max(5, Math.min(100, loading.percent))} className="w-32" />
              <span className="font-mono text-[10px] tabular-nums w-8 text-right">
                {Math.round(loading.percent)}%
              </span>
            </div>
          </div>
        )}

        {/* Main Workspace: Left Navigator + Document Stage + Right Inspector */}
        <div className="flex-1 flex min-h-0 relative">
          {hasContent && <LeftSidebar />}

          {hasContent && (leftSidebarOpen || rightSidebarOpen) && (
            <div
              aria-hidden="true"
              onClick={() => {
                setLeftSidebarOpen(false);
                setRightSidebarOpen(false);
              }}
              className="md:hidden absolute inset-0 bg-black/25 z-20"
            />
          )}

          <main className="flex-1 min-w-0 h-full relative overflow-hidden">
            {hasContent ? (
              <LayoutCanvas onCursorWorldChange={setCursorWorld} onStatsChange={setStats} />
            ) : (
              <EmptyStateHero />
            )}

            {toast && (
              <div
                data-testid="toast-banner"
                role="status"
                className="osx-frosted-surface absolute top-3 right-3 z-40 max-w-sm rounded-[5px] px-3 py-2 flex items-start gap-2 text-[12px] text-[rgba(0,0,0,0.85)]"
              >
                {toast.kind === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-[#D93025] shrink-0 mt-0.5" />
                ) : toast.kind === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#27C93F] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-[#0A64FF] shrink-0 mt-0.5" />
                )}
                <div className="flex-1 whitespace-pre-wrap leading-snug">{toast.message}</div>
                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => setToast(null)}
                  className="p-0.5 text-[rgba(0,0,0,0.45)] hover:text-black cursor-default"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </main>

          {hasContent && <RightSidebar />}
        </div>

        <StatusBar cursorWorld={cursorWorld} stats={stats} />

        {/* Web Dialogs, Command Palette & Drag-Drop Overlay */}
        <CommandPalette onOpenFiles={() => fileInputRef.current?.click()} />
        <ExportImageModal />
        <VoltageConfigModal />
        <PreferencesModal />
        <DetailsModal />
        <AboutAndAlertModals />
        <DropZoneOverlay />
      </div>
    </TooltipProvider>
  );
};

export const App: React.FC = () => {
  return (
    <ViewerProvider>
      <StudioShell />
    </ViewerProvider>
  );
};

export default App;
