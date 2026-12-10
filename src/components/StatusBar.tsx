// SPDX-License-Identifier: MIT

import React from 'react';
import type { RendererStats } from '@lefdef/renderer';
import { useViewerStore } from '@/store/useViewerStore';

export interface StatusBarProps {
  cursorWorld: [number, number] | null;
  stats: RendererStats;
}

/**
 * OS X Yosemite Bottom Status Bar (22px height, 11px Small Helvetica Neue + Menlo tabular-nums).
 */
export const StatusBar: React.FC<StatusBarProps> = ({ cursorWorld, stats }) => {
  const { scene, tool, snapOptions, mode, drcViolations, measurements } = useViewerStore();
  const dbu = scene.dbuPerMicron || 1000;

  const toolHints: Record<string, string> = {
    select: 'Drag to pan · Scroll to zoom · Click to inspect · Press F to fit',
    'zoom-box': 'Drag rectangle to zoom · Press Esc to cancel',
    ruler: 'Click two points to measure · Hold Shift to lock axis · Press Esc to cancel',
    area: 'Click two corners to measure area · Press Esc to cancel',
  };

  return (
    <footer className="osx-statusbar shrink-0 px-3 flex items-center justify-between text-[11px] leading-[22px] text-[rgba(0,0,0,0.72)] select-none tabular-nums">
      <div className="flex items-center gap-4 min-w-0">
        <span className="font-medium text-[rgba(0,0,0,0.85)] flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#0A64FF]" />
          {mode === 'def' ? `DEF: ${scene.designName || 'untitled'}` : 'LEF Gallery'}
        </span>

        {cursorWorld ? (
          <span
            data-testid="status-coords"
            className="font-mono text-[10px] text-[rgba(0,0,0,0.85)]"
          >
            X: {cursorWorld[0].toFixed(3)} um ({Math.round(cursorWorld[0] * dbu)}) &nbsp; Y:{' '}
            {cursorWorld[1].toFixed(3)} um ({Math.round(cursorWorld[1] * dbu)})
          </span>
        ) : (
          <span className="font-mono text-[10px] text-[rgba(0,0,0,0.45)]">X: — &nbsp; Y: —</span>
        )}

        <span className="hidden md:inline font-mono text-[10px] text-[rgba(0,0,0,0.62)]">
          Zoom: {stats.zoom.toFixed(2)} px/um
        </span>

        <span className="hidden lg:inline font-mono text-[10px] text-[rgba(0,0,0,0.52)]">
          LOD T{stats.lodTier} · {stats.visiblePrimitives.toLocaleString()} prims ·{' '}
          {stats.lastFrameMs.toFixed(1)} ms
        </span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        {snapOptions.enabled && (
          <span className="font-mono text-[10px] text-[#0A64FF] hidden sm:inline">
            SNAP{snapOptions.ortho ? '+ORTHO' : ''}
          </span>
        )}
        {drcViolations.length > 0 && (
          <span className="font-mono text-[10px] font-semibold text-[#D93025]">
            DRC: {drcViolations.length}
          </span>
        )}
        {measurements.length > 0 && (
          <span className="font-mono text-[10px] text-[rgba(0,0,0,0.72)]">
            Rulers: {measurements.length}
          </span>
        )}
        <span className="hidden xl:inline text-[11px] text-[rgba(0,0,0,0.52)]">
          {toolHints[tool]}
        </span>
      </div>
    </footer>
  );
};
