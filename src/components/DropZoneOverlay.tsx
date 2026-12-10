// SPDX-License-Identifier: MIT

import React, { useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/icons/AppIcon';
import { Badge } from '@/components/ui/badge';
import { useViewerStore } from '@/store/useViewerStore';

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
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/22 pointer-events-none"
    >
      <div className="osx-frosted-surface osx-drop-ring rounded-[6px] px-8 py-6 flex flex-col items-center gap-2.5 text-center border-2 border-[#0A64FF]" data-drop-active="true">
        <AppIcon size={64} />
        <h2 className="text-[13px] font-bold text-[rgba(0,0,0,0.85)]">
          Drop Layout or Technology Files to Load
        </h2>
        <p className="text-[11px] text-[rgba(0,0,0,0.65)] max-w-sm">
          Release files to parse locally in a background worker without server upload.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-1 pt-0.5">
          {['.lef / .tlef', '.def', '.lyp / .tf / .layermap', '.rpt / .lyrdb'].map((ext) => (
            <Badge key={ext} variant="accent" className="font-mono">
              {ext}
            </Badge>
          ))}
        </div>
      </div>
    </div>
  );
};
