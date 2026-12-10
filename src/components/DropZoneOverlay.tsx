// SPDX-License-Identifier: MIT

import React, { useEffect, useRef, useState } from 'react';
import { FileUp, Layers } from 'lucide-react';
import { useViewerStore } from '../store/useViewerStore';

export const DropZoneOverlay: React.FC = () => {
  const { ingestBrowserFiles } = useViewerStore();
  const [dragging, setDragging] = useState(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current += 1;
      if (e.dataTransfer?.types.includes('Files')) {
        setDragging(true);
      }
    };

    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'copy';
      }
    };

    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setDragging(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragging(false);
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        void ingestBrowserFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [ingestBrowserFiles]);

  if (!dragging) return null;

  return (
    <div
      data-testid="dropzone-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm border-2 border-dashed border-cyan-400 m-3 rounded-2xl pointer-events-none"
    >
      <div className="flex flex-col items-center gap-3 text-center px-8 py-7 rounded-2xl bg-slate-900/95 border border-cyan-500/40 shadow-2xl">
        <div className="w-14 h-14 rounded-2xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300">
          <FileUp className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-semibold text-slate-100">Drop EDA Files to Load</h2>
        <p className="text-xs text-slate-400 max-w-md">
          Release to parse off-main-thread in your browser (zero server upload).
        </p>
        <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[11px] font-mono text-cyan-300">
          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">.lef / .tlef</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">.def</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700">.lyp / .tf / .layermap</span>
          <span className="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 flex items-center gap-1">
            <Layers className="w-3 h-3" />
            .rpt / .lyrdb / .drc.json
          </span>
        </div>
      </div>
    </div>
  );
};
