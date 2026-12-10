// SPDX-License-Identifier: MIT

import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, Loader2, X } from 'lucide-react';
import type { RendererStats } from '@lefdef/renderer';
import { DropZoneOverlay } from './components/DropZoneOverlay';
import { EmptyStateHero } from './components/EmptyStateHero';
import { LayoutCanvas } from './components/LayoutCanvas';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { StatusBar } from './components/StatusBar';
import { TopToolbar } from './components/TopToolbar';
import { DetailsModal } from './components/modals/DetailsModal';
import { ExportImageModal } from './components/modals/ExportImageModal';
import { VoltageConfigModal } from './components/modals/VoltageConfigModal';
import { ViewerProvider, useViewerStore } from './store/useViewerStore';

const StudioShell: React.FC = () => {
  const { lefFiles, defFile, loading, toast, setToast } = useViewerStore();
  const [cursorWorld, setCursorWorld] = useState<[number, number] | null>(null);
  const [stats, setStats] = useState<RendererStats>({
    lastFrameMs: 0,
    visiblePrimitives: 0,
    zoom: 1,
    lodTier: 3,
  });

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast, setToast]);

  const hasContent = lefFiles.length > 0 || defFile !== null;

  return (
    <div className="h-screen w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden">
      <TopToolbar />

      {/* Async Worker Progress Bar */}
      {loading && (
        <div className="h-7 shrink-0 bg-cyan-950/60 border-b border-cyan-500/30 px-3 flex items-center justify-between text-xs text-cyan-200">
          <div className="flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
            <span className="font-medium">{loading.stage}</span>
            <span className="font-mono text-cyan-300/80">{loading.fileName}</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-32 h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all duration-150"
                style={{ width: `${Math.max(5, Math.min(100, loading.percent))}%` }}
              />
            </div>
            <span className="font-mono text-[11px]">{Math.round(loading.percent)}%</span>
          </div>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex min-h-0 relative">
        {hasContent && <LeftSidebar />}

        <main className="flex-1 min-w-0 h-full relative">
          {hasContent ? (
            <LayoutCanvas onCursorWorldChange={setCursorWorld} onStatsChange={setStats} />
          ) : (
            <EmptyStateHero />
          )}

          {/* Toast Notification */}
          {toast && (
            <div
              data-testid="toast-banner"
              className={`absolute top-3 right-3 z-40 max-w-sm rounded-xl border px-3 py-2 shadow-2xl flex items-start gap-2 text-xs ${
                toast.kind === 'error'
                  ? 'bg-rose-950/95 border-rose-500/50 text-rose-200'
                  : toast.kind === 'success'
                    ? 'bg-emerald-950/95 border-emerald-500/50 text-emerald-200'
                    : 'bg-slate-900/95 border-cyan-500/40 text-cyan-200'
              }`}
            >
              {toast.kind === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              ) : toast.kind === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
              )}
              <div className="flex-1 whitespace-pre-wrap leading-snug">{toast.message}</div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </main>

        {hasContent && <RightSidebar />}
      </div>

      <StatusBar cursorWorld={cursorWorld} stats={stats} />
      <DropZoneOverlay />
      <VoltageConfigModal />
      <ExportImageModal />
      <DetailsModal />
    </div>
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
