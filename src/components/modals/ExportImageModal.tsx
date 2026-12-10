// SPDX-License-Identifier: MIT

import React, { useState } from 'react';
import {
  exportCanvasToPngBlob,
  type PngBackground,
  type PngScale,
  type PngScope,
} from '@lefdef/exporters';
import { fitToBounds } from '@lefdef/renderer';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DocumentSheet } from '@/components/ui/dialog';
import { FormColonLabel } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useViewerStore } from '@/store/useViewerStore';
import { downloadBlob, stripExtension } from '@/utils/download';

/**
 * Document-Modal Sheet (HIG pp. 151-157, 179-181):
 * Emerges borderless beneath the unified toolbar, colon-aligned form with 8px gutter,
 * 20px sheet padding, 21px circular Help (?) bottom-left, Cancel + Aqua CTA bottom-right.
 */
export const ExportImageModal: React.FC = () => {
  const {
    showExportImageModal,
    setShowExportImageModal,
    rendererRef,
    scene,
    mode,
    defFile,
    lefFiles,
    canvasTheme,
    setToast,
    setAlertDialog,
    sheetContainerRef,
  } = useViewerStore();

  const [scale, setScale] = useState<PngScale>(2);
  const [scope, setScope] = useState<PngScope>('full');
  const [background, setBackground] = useState<PngBackground>(
    canvasTheme === 'light' ? 'light' : 'dark',
  );
  const [includeScaleBar, setIncludeScaleBar] = useState(true);
  const [busy, setBusy] = useState(false);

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
          ? '#10151e'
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
      setShowExportImageModal(false);
      setAlertDialog({
        title: 'Unable to export PNG image.',
        description: `${err instanceof Error ? err.message : String(err)} Try choosing a lower resolution scale or check available browser canvas memory.`,
        actionLabel: 'Done',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DocumentSheet
      open={showExportImageModal}
      onOpenChange={setShowExportImageModal}
      container={sheetContainerRef.current}
      testId="export-image-modal"
      className="w-[440px]"
    >
      <div className="space-y-4">
        <div className="text-[13px] font-bold text-[rgba(0,0,0,0.85)]">Export PNG Image</div>

        {/* Colon-Aligned Form (HIG pp. 51-53, 177) */}
        <div className="osx-form-grid">
          <FormColonLabel>Resolution scale:</FormColonLabel>
          <RadioGroup
            value={String(scale)}
            onValueChange={(v) => setScale(Number(v) as PngScale)}
            aria-label="Resolution scale"
          >
            {([1, 2, 4] as PngScale[]).map((s) => (
              <label key={s} className="inline-flex items-center gap-1.5 text-[13px] tabular-nums">
                <RadioGroupItem value={String(s)} />
                <span>{s}x</span>
              </label>
            ))}
          </RadioGroup>

          <FormColonLabel>Export region:</FormColonLabel>
          <RadioGroup
            value={scope}
            onValueChange={(v) => setScope(v as PngScope)}
            aria-label="Export region"
          >
            <label className="inline-flex items-center gap-1.5 text-[13px]">
              <RadioGroupItem value="full" />
              <span>Full bounds</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-[13px]">
              <RadioGroupItem value="viewport" />
              <span>Current view</span>
            </label>
          </RadioGroup>

          <FormColonLabel>Background:</FormColonLabel>
          <Select value={background} onValueChange={(v) => setBackground(v as PngBackground)}>
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="dark">Dark Silicon (#10151E)</SelectItem>
              <SelectItem value="light">Light Paper (#FFFFFF)</SelectItem>
              <SelectItem value="transparent">Transparent</SelectItem>
            </SelectContent>
          </Select>

          <FormColonLabel>Options:</FormColonLabel>
          <label className="inline-flex items-center gap-1.5 text-[13px]">
            <Checkbox
              checked={includeScaleBar}
              onCheckedChange={(v) => setIncludeScaleBar(Boolean(v))}
            />
            <span>Include micron scale bar</span>
          </label>
        </div>

        {/* Bottom Footer Row: ? Help left, Cancel + Aqua Action right (HIG pp. 156-157, 189) */}
        <div className="pt-2 flex items-center justify-between">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="help" size="help" aria-label="Help for exporting PNG images">
                ?
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-64 text-[11px] leading-[15px]">
              Higher scale factors render crisp HiDPI PNG screenshots directly from vector layout
              geometry in your browser.
            </PopoverContent>
          </Popover>

          <div className="flex items-center gap-[12px]">
            <Button
              variant="secondary"
              size="regular"
              onClick={() => setShowExportImageModal(false)}
            >
              Cancel
            </Button>
            <Button
              variant="default"
              size="regular"
              data-testid="png-export-confirm-btn"
              disabled={busy}
              onClick={() => void handleExportPng()}
            >
              {busy ? 'Exporting…' : 'Export PNG'}
            </Button>
          </div>
        </div>
      </div>
    </DocumentSheet>
  );
};
