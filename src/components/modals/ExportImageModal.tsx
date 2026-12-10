// SPDX-License-Identifier: MIT

import React, { useState } from 'react';
import { Download, X } from 'lucide-react';
import {
  exportCanvasToPngBlob,
  type PngBackground,
  type PngScale,
  type PngScope,
} from '@lefdef/exporters';
import { fitToBounds } from '@lefdef/renderer';
import { useViewerStore } from '../../store/useViewerStore';
import { downloadBlob, stripExtension } from '../../utils/download';

export const ExportImageModal: React.FC = () => {
  const {
    showExportImageModal,
    setShowExportImageModal,
    rendererRef,
    scene,
    mode,
    defFile,
    lefFiles,
    setToast,
  } = useViewerStore();

  const [scale, setScale] = useState<PngScale>(2);
  const [scope, setScope] = useState<PngScope>('full');
  const [background, setBackground] = useState<PngBackground>('dark');
  const [includeScaleBar, setIncludeScaleBar] = useState(true);
  const [busy, setBusy] = useState(false);

  if (!showExportImageModal) return null;

  const handleExportPng = async () => {
    const renderer = rendererRef.current;
    if (!renderer) return;
    setBusy(true);
    try {
      const width = 1400;
      const height = 900;
      const bounds = scene.dieBBox ?? scene.bounds;
      const customCam =
        scope === 'full' ? fitToBounds(bounds, width, height, 0.92) : renderer.getCamera();
      const worldWidthMicrons = width / customCam.zoom;

      const bgCss =
        background === 'dark'
          ? '#020617'
          : background === 'light'
            ? '#ffffff'
            : 'transparent';

      const blob = await exportCanvasToPngBlob({
        width,
        height,
        scale,
        scope,
        background,
        includeScaleBar,
        worldWidthMicrons,
        draw: (ctx, w, h) => {
          renderer.renderToContext(ctx as CanvasRenderingContext2D, w, h, customCam, {
            ...renderer.getRenderOptions(),
            backgroundColor: bgCss,
          });
        },
      });

      const base =
        mode === 'def' && defFile
          ? stripExtension(defFile.name)
          : lefFiles[0]
            ? stripExtension(lefFiles[0].name)
            : 'layout';
      downloadBlob(blob, `${base}_${scale}x.png`);
      setShowExportImageModal(false);
      setToast({ kind: 'success', message: `Exported ${base}_${scale}x.png` });
    } catch (err) {
      setToast({
        kind: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      data-testid="export-image-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden text-xs">
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Export High-DPI PNG Image</h2>
          <button
            type="button"
            onClick={() => setShowExportImageModal(false)}
            className="p-1 rounded-md hover:bg-slate-800 text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-slate-300">Resolution Scale</span>
            <div className="flex gap-1">
              {([1, 2, 4] as PngScale[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setScale(s)}
                  className={`px-3 py-1 rounded-md font-mono cursor-pointer border ${
                    scale === s
                      ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-semibold'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">Export Scope</span>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as PngScope)}
              className="bg-slate-950 border border-slate-700 rounded-md px-2.5 py-1 text-slate-200"
            >
              <option value="full">Full Design Bounds</option>
              <option value="viewport">Current Camera View</option>
            </select>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-slate-300">Background</span>
            <select
              value={background}
              onChange={(e) => setBackground(e.target.value as PngBackground)}
              className="bg-slate-950 border border-slate-700 rounded-md px-2.5 py-1 text-slate-200"
            >
              <option value="dark">Dark (#020617)</option>
              <option value="light">Light (#ffffff)</option>
              <option value="transparent">Transparent</option>
            </select>
          </div>

          <label className="flex items-center justify-between cursor-pointer pt-1">
            <span className="text-slate-300">Include Micron Scale Bar</span>
            <input
              type="checkbox"
              checked={includeScaleBar}
              onChange={(e) => setIncludeScaleBar(e.target.checked)}
              className="accent-cyan-400"
            />
          </label>
        </div>

        <div className="px-4 py-3 border-t border-slate-800 flex justify-end gap-2 bg-slate-950/60">
          <button
            type="button"
            onClick={() => setShowExportImageModal(false)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="png-export-confirm-btn"
            disabled={busy}
            onClick={() => void handleExportPng()}
            className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {busy ? 'Rendering...' : 'Download PNG'}
          </button>
        </div>
      </div>
    </div>
  );
};
