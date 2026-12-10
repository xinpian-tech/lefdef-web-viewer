// SPDX-License-Identifier: MIT

export type PngScale = 1 | 2 | 4;
export type PngScope = 'viewport' | 'full';
export type PngBackground = 'dark' | 'light' | 'transparent';

export type PngCanvasContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface ExportCanvasLike {
  width: number;
  height: number;
  getContext(contextId: '2d'): PngCanvasContext | null;
  convertToBlob?: (options?: { type?: string; quality?: number }) => Promise<Blob>;
  toBlob?: (callback: (blob: Blob | null) => void, type?: string, quality?: number) => void;
}

export interface PngExportOptions {
  width: number;
  height: number;
  scale?: PngScale;
  scope?: PngScope;
  background?: PngBackground;
  includeScaleBar?: boolean;
  worldWidthMicrons?: number;
  draw: (ctx: PngCanvasContext, width: number, height: number) => void;
  canvasFactory?: (pixelWidth: number, pixelHeight: number) => ExportCanvasLike;
}

function createDefaultCanvas(pixelWidth: number, pixelHeight: number): ExportCanvasLike {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(pixelWidth, pixelHeight) as unknown as ExportCanvasLike;
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    return canvas as unknown as ExportCanvasLike;
  }
  throw new Error('Canvas PNG export requires OffscreenCanvas or DOM HTMLCanvasElement');
}

function pickScaleBarMicrons(worldWidthMicrons: number): number {
  const target = Math.max(0.05, worldWidthMicrons * 0.18);
  const exp = Math.floor(Math.log10(target));
  const base = 10 ** exp;
  const norm = target / base;
  if (norm >= 5) return 5 * base;
  if (norm >= 2) return 2 * base;
  return base;
}

function drawScaleBarOverlay(
  ctx: PngCanvasContext,
  width: number,
  height: number,
  worldWidthMicrons: number,
  background: PngBackground,
): void {
  const barMicrons = pickScaleBarMicrons(worldWidthMicrons);
  const barPx = Math.max(24, (barMicrons / worldWidthMicrons) * width);
  const margin = 18;
  const x0 = margin;
  const y0 = height - margin;
  const label =
    barMicrons >= 1000
      ? `${Number((barMicrons / 1000).toPrecision(6))} mm`
      : barMicrons >= 1
        ? `${Number(barMicrons.toPrecision(6))} um`
        : `${Number((barMicrons * 1000).toPrecision(6))} nm`;

  ctx.save();
  ctx.fillStyle = background === 'light' ? 'rgba(255,255,255,0.85)' : 'rgba(15,23,42,0.82)';
  ctx.fillRect(x0 - 8, y0 - 28, barPx + 16, 36);

  const fg = background === 'light' ? '#0f172a' : '#f8fafc';
  ctx.strokeStyle = fg;
  ctx.fillStyle = fg;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, y0 - 6);
  ctx.lineTo(x0, y0);
  ctx.lineTo(x0 + barPx, y0);
  ctx.lineTo(x0 + barPx, y0 - 6);
  ctx.stroke();

  ctx.font = '12px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(label, x0 + barPx * 0.5, y0 - 6);
  ctx.restore();
}

/**
 * Render a scene via callback onto a supersampled offscreen canvas and encode as a PNG `Blob`.
 */
export async function exportCanvasToPngBlob(options: PngExportOptions): Promise<Blob> {
  const {
    width,
    height,
    scale = 2,
    background = 'dark',
    includeScaleBar = false,
    worldWidthMicrons,
    draw,
    canvasFactory,
  } = options;

  const logicalW = Math.max(1, Math.round(width));
  const logicalH = Math.max(1, Math.round(height));
  const pixelW = logicalW * scale;
  const pixelH = logicalH * scale;

  const canvas = canvasFactory
    ? canvasFactory(pixelW, pixelH)
    : createDefaultCanvas(pixelW, pixelH);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to acquire 2D rendering context for PNG export');
  }

  ctx.save();
  ctx.scale(scale, scale);

  if (background === 'dark') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, logicalW, logicalH);
  } else if (background === 'light') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, logicalW, logicalH);
  } else {
    ctx.clearRect(0, 0, logicalW, logicalH);
  }

  draw(ctx, logicalW, logicalH);

  if (includeScaleBar && worldWidthMicrons && worldWidthMicrons > 0) {
    drawScaleBarOverlay(ctx, logicalW, logicalH, worldWidthMicrons, background);
  }

  ctx.restore();

  if (typeof canvas.convertToBlob === 'function') {
    return canvas.convertToBlob({ type: 'image/png' });
  }
  if (typeof canvas.toBlob === 'function') {
    return new Promise<Blob>((resolve, reject) => {
      canvas.toBlob!((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas.toBlob returned null'));
      }, 'image/png');
    });
  }

  throw new Error('Canvas does not support convertToBlob or toBlob');
}
