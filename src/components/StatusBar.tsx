// SPDX-License-Identifier: MIT

import React from 'react';
import type { RendererStats } from '@lefdef/renderer';
import { useViewerStore } from '../store/useViewerStore';

export interface StatusBarProps {
  cursorWorld: [number, number] | null;
  stats: RendererStats;
}

export const StatusBar: React.FC<StatusBarProps> = ({ cursorWorld, stats }) => {
  const { scene, tool, snapOptions, mode, drcViolations, measurements } = useViewerStore();
  const dbu = scene.dbuPerMicron || 1000;

  const toolHints: Record<string, string> = {
    select: 'Drag: Pan • Wheel: Zoom • Click: Inspect • F: Fit',
    'zoom-box': 'Drag rectangle to zoom • Esc: Cancel',
    ruler: 'Click 2 points to measure • Shift: Ortho lock • Esc: Cancel',
    area: 'Click 2 corners to measure area • Esc: Cancel',
  };

  return (
    <footer className="h-7 shrink-0 bg-slate-900 border-t border-slate-800 px-3 flex items-center justify-between text-[11px] font-mono text-slate-400 select-none">
      <div className="flex items-center gap-4 min-w-0">
        <span className="text-slate-200 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
          {mode === 'def' ? `DEF: ${scene.designName || 'Untitled'}` : 'LEF Gallery'}
        </span>

        {cursorWorld ? (
          <span data-testid="status-coords" className="text-cyan-300">
            X: {cursorWorld[0].toFixed(3)} um ({Math.round(cursorWorld[0] * dbu)}) &nbsp; Y:{' '}
            {cursorWorld[1].toFixed(3)} um ({Math.round(cursorWorld[1] * dbu)})
          </span>
        ) : (
          <span className="text-slate-500">X: — &nbsp; Y: —</span>
        )}

        <span className="hidden md:inline text-slate-400">
          Zoom: {stats.zoom.toFixed(2)} px/um
        </span>

        <span className="hidden lg:inline text-slate-500">
          LOD T{stats.lodTier} • {stats.visiblePrimitives.toLocaleString()} prims •{' '}
          {stats.lastFrameMs.toFixed(1)} ms
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {snapOptions.enabled && (
          <span className="text-emerald-400/90 hidden sm:inline">
            SNAP{snapOptions.ortho ? '+ORTHO' : ''}
          </span>
        )}
        {drcViolations.length > 0 && (
          <span className="text-rose-400">DRC: {drcViolations.length}</span>
        )}
        {measurements.length > 0 && (
          <span className="text-amber-300">Rulers: {measurements.length}</span>
        )}
        <span className="hidden xl:inline text-slate-500">{toolHints[tool]}</span>
      </div>
    </footer>
  );
};
