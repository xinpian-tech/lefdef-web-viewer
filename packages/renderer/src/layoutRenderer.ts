// SPDX-License-Identifier: MIT

import {
  bboxIntersects,
  createDefaultLayerStyle,
  hexToRgbaCss,
  pointToSegmentDistance,
  transformMacroPoint,
  transformMacroRect,
} from '@lefdef/core';
import type {
  BBox,
  DrcViolation,
  LayerStyle,
  Measurement,
} from '@lefdef/core';
import {
  fitToBounds,
  getViewWorldBBox,
  screenToWorld,
  worldToScreen,
  zoomAtScreenPoint,
} from './camera';
import { computeRulerMetrics, formatMicrons } from './measurement';
import { getComponentPinWorldCenter } from './sceneBuilder';
import type {
  CameraState,
  HitResult,
  RenderOptions,
  RendererStats,
  RenderScene,
  SceneComponent,
  SceneDefPin,
  SceneHitItem,
  SceneMacroPlacement,
  ScenePath,
  ScenePolygon,
  SceneRect,
  SceneSegment,
} from './types';

export interface LayoutRendererCallbacks {
  onStats?: (stats: RendererStats) => void;
  onCameraChange?: (cam: CameraState) => void;
}

const HIT_PRIORITY: Record<SceneHitItem['kind'], number> = {
  defPin: 100,
  via: 90,
  segment: 80,
  routeRect: 75,
  lefPin: 70,
  lefObs: 60,
  component: 50,
  macro: 45,
  blockage: 30,
  region: 20,
};

function toSet(input: ReadonlySet<string> | readonly string[] | undefined): ReadonlySet<string> | null {
  if (!input) return null;
  if (Array.isArray(input)) {
    return input.length > 0 ? new Set(input) : null;
  }
  const set = input as ReadonlySet<string>;
  return set.size > 0 ? set : null;
}

interface LabelBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Pan-invariant, exact-AABB label collision index anchored to scene bounds
 * `(scene.bounds.minX, scene.bounds.maxY)` scaled by `zoom`. Because coordinates depend only on
 * world position and zoom (never on camera center or viewport dimensions), panning never changes
 * which labels win collision checks.
 */
class WorldLabelCollisionIndex {
  private readonly bucketSize = 64;
  private readonly buckets = new Map<number | string, LabelBox[]>();
  private readonly originWx: number;
  private readonly originWy: number;
  private readonly zoom: number;

  constructor(originWx: number, originWy: number, zoom: number) {
    this.originWx = originWx;
    this.originWy = originWy;
    this.zoom = zoom;
  }

  private bucketKey(bx: number, by: number): number | string {
    const OFFSET = 0x2000000;
    if (bx >= -OFFSET && bx < OFFSET && by >= -OFFSET && by < OFFSET) {
      return (bx + OFFSET) * 0x4000000 + (by + OFFSET);
    }
    return `${bx},${by}`;
  }

  /**
   * Attempt to reserve a screen-space rectangle relative to a world anchor `(wx, wy)`.
   */
  tryClaimAtWorld(
    wx: number,
    wy: number,
    relMinX: number,
    relMinY: number,
    relMaxX: number,
    relMaxY: number,
    pad = 1,
  ): boolean {
    const px = (wx - this.originWx) * this.zoom;
    const py = (this.originWy - wy) * this.zoom;
    const minX = px + relMinX - pad;
    const minY = py + relMinY - pad;
    const maxX = px + relMaxX + pad;
    const maxY = py + relMaxY + pad;

    if (
      !Number.isFinite(minX) ||
      !Number.isFinite(minY) ||
      !Number.isFinite(maxX) ||
      !Number.isFinite(maxY)
    ) {
      return false;
    }

    const bx0 = Math.floor(minX / this.bucketSize);
    const bx1 = Math.floor(maxX / this.bucketSize);
    const by0 = Math.floor(minY / this.bucketSize);
    const by1 = Math.floor(maxY / this.bucketSize);

    // Guard against pathological giant boxes from extreme parameters
    if ((bx1 - bx0 + 1) * (by1 - by0 + 1) > 256) {
      return false;
    }

    for (let bx = bx0; bx <= bx1; bx++) {
      for (let by = by0; by <= by1; by++) {
        const list = this.buckets.get(this.bucketKey(bx, by));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const b = list[i];
          if (minX < b.maxX && maxX > b.minX && minY < b.maxY && maxY > b.minY) {
            return false;
          }
        }
      }
    }

    const box: LabelBox = { minX, minY, maxX, maxY };
    for (let bx = bx0; bx <= bx1; bx++) {
      for (let by = by0; by <= by1; by++) {
        const key = this.bucketKey(bx, by);
        let list = this.buckets.get(key);
        if (!list) {
          list = [];
          this.buckets.set(key, list);
        }
        list.push(box);
      }
    }
    return true;
  }
}

export class LayoutRenderer {
  private canvas: HTMLCanvasElement | null = null;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private scene: RenderScene | null = null;
  private options: RenderOptions = {};
  private camera: CameraState = { centerX: 0, centerY: 0, zoom: 10 };
  private dpr = 1;
  private dirty = false;
  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private callbacks: LayoutRendererCallbacks;
  private hatchCache = new Map<string, CanvasPattern | null>();
  private textWidthCache = new Map<string, number>();
  private lastStatsNotify = 0;

  constructor(callbacks: LayoutRendererCallbacks = {}) {
    this.callbacks = callbacks;
    if (typeof window !== 'undefined' && typeof window.devicePixelRatio === 'number') {
      this.dpr = Math.max(1, Math.min(4, window.devicePixelRatio));
    }
  }

  setCallbacks(callbacks: LayoutRendererCallbacks): void {
    this.callbacks = callbacks;
  }

  attach(canvas: HTMLCanvasElement, minimapCanvas?: HTMLCanvasElement | null): () => void {
    this.detach();
    this.canvas = canvas;
    this.minimapCanvas = minimapCanvas ?? null;

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.markDirty();
      });
      this.resizeObserver.observe(canvas);
      if (minimapCanvas) {
        this.resizeObserver.observe(minimapCanvas);
      }
    }

    this.markDirty();
    return () => this.detach();
  }

  private detach(): void {
    if (this.rafId !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    this.canvas = null;
    this.minimapCanvas = null;
  }

  setScene(scene: RenderScene | null): void {
    this.scene = scene;
    this.hatchCache.clear();
    if (scene) {
      this.fitToView();
    } else {
      this.markDirty();
    }
  }

  getScene(): RenderScene | null {
    return this.scene;
  }

  setRenderOptions(opts: RenderOptions): void {
    this.options = opts;
    this.markDirty();
  }

  getRenderOptions(): RenderOptions {
    return this.options;
  }

  setDpr(dpr: number): void {
    const clamped = Math.max(1, Math.min(4, dpr));
    if (clamped !== this.dpr) {
      this.dpr = clamped;
      this.markDirty();
    }
  }

  getCamera(): CameraState {
    return { ...this.camera };
  }

  setCamera(cam: CameraState): void {
    if (
      cam.centerX === this.camera.centerX &&
      cam.centerY === this.camera.centerY &&
      cam.zoom === this.camera.zoom
    ) {
      return;
    }
    this.camera = { ...cam };
    this.markDirty();
    this.callbacks.onCameraChange?.({ ...this.camera });
  }

  private getViewportCssSize(): { width: number; height: number } {
    if (!this.canvas) return { width: 800, height: 600 };
    const w = this.canvas.clientWidth || this.canvas.width / this.dpr || 800;
    const h = this.canvas.clientHeight || this.canvas.height / this.dpr || 600;
    return { width: Math.max(1, w), height: Math.max(1, h) };
  }

  fitToView(marginRatio = 0.9): void {
    if (!this.scene) return;
    const { width, height } = this.getViewportCssSize();
    const bounds = this.scene.dieBBox ?? this.scene.bounds;
    this.setCamera(fitToBounds(bounds, width, height, marginRatio));
  }

  zoomIn(factor = 1.25): void {
    const { width, height } = this.getViewportCssSize();
    this.setCamera(zoomAtScreenPoint(this.camera, width * 0.5, height * 0.5, factor, width, height));
  }

  zoomOut(factor = 1 / 1.25): void {
    const { width, height } = this.getViewportCssSize();
    this.setCamera(zoomAtScreenPoint(this.camera, width * 0.5, height * 0.5, factor, width, height));
  }

  focusBBox(bbox: BBox, marginRatio = 0.75): void {
    const { width, height } = this.getViewportCssSize();
    this.setCamera(fitToBounds(bbox, width, height, marginRatio));
  }

  screenToWorld(sx: number, sy: number): [number, number] {
    const { width, height } = this.getViewportCssSize();
    return screenToWorld(sx, sy, this.camera, width, height);
  }

  worldToScreen(wx: number, wy: number): [number, number] {
    const { width, height } = this.getViewportCssSize();
    return worldToScreen(wx, wy, this.camera, width, height);
  }

  markDirty(): void {
    this.dirty = true;
    this.scheduleFrame();
  }

  private isAnimating(): boolean {
    if (this.scene && this.scene.missingMacroCount > 0) return true;
    if (this.options.selectedDrcId !== null && this.options.selectedDrcId !== undefined) return true;
    return false;
  }

  private scheduleFrame(): void {
    if (!this.canvas || this.rafId !== null || typeof requestAnimationFrame === 'undefined') {
      return;
    }
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (nowMs: number): void => {
    this.rafId = null;
    if (!this.canvas) return;
    const animating = this.isAnimating();
    if (!this.dirty && !animating) {
      return;
    }
    this.dirty = false;
    this.renderLiveFrame(nowMs);
    if (animating || this.dirty) {
      this.scheduleFrame();
    }
  };

  forceRender(): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.dirty = false;
    this.renderLiveFrame(now);
  }

  private renderLiveFrame(nowMs: number): void {
    if (!this.canvas) return;
    const { width, height } = this.getViewportCssSize();
    const targetW = Math.max(1, Math.round(width * this.dpr));
    const targetH = Math.max(1, Math.round(height * this.dpr));
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    const stats = this.renderInternal(ctx, width, height, this.camera, this.options, nowMs);
    ctx.restore();

    if (this.minimapCanvas) {
      this.renderMinimap();
    }

    if (this.callbacks.onStats) {
      if (nowMs - this.lastStatsNotify >= 80 || !this.isAnimating()) {
        this.lastStatsNotify = nowMs;
        this.callbacks.onStats(stats);
      }
    }
  }

  /**
   * Render to an arbitrary 2D context (e.g. offscreen 1x/2x/4x PNG export).
   */
  renderToContext(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    customCamera?: CameraState,
    overrideOpts?: RenderOptions,
  ): RendererStats {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return this.renderInternal(
      ctx,
      width,
      height,
      customCamera ?? this.camera,
      overrideOpts ?? this.options,
      now,
    );
  }

  hitTest(screenX: number, screenY: number): HitResult | null {
    if (!this.scene) return null;
    const [wx, wy] = this.screenToWorld(screenX, screenY);
    const tol = 6 / Math.max(this.camera.zoom, 1e-6);
    const candidates = this.scene.spatialGrid.queryPoint(wx, wy, tol);
    if (candidates.length === 0) return null;

    let bestItem: SceneHitItem | null = null;
    let bestScore = -Infinity;

    for (let i = 0; i < candidates.length; i++) {
      const item = candidates[i];
      if (!this.isHitCandidateMatch(item, wx, wy, tol)) continue;

      const area = Math.max(
        1e-9,
        (item.bbox.maxX - item.bbox.minX) * (item.bbox.maxY - item.bbox.minY),
      );
      const priority = HIT_PRIORITY[item.kind] ?? 10;
      const score = priority * 1000 - Math.log10(area + 1e-6);
      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
      }
    }

    if (!bestItem) return null;
    return this.toHitResult(bestItem);
  }

  private isHitCandidateMatch(item: SceneHitItem, wx: number, wy: number, tol: number): boolean {
    if (item.kind === 'segment') {
      const dist = pointToSegmentDistance(wx, wy, item.x1, item.y1, item.x2, item.y2);
      return dist <= item.width * 0.5 + tol;
    }
    const b = item.bbox;
    return wx >= b.minX - tol && wx <= b.maxX + tol && wy >= b.minY - tol && wy <= b.maxY + tol;
  }

  private toHitResult(item: SceneHitItem): HitResult {
    switch (item.kind) {
      case 'macro':
        return {
          kind: 'macro',
          name: item.name,
          macroName: item.macroName,
          bbox: item.bbox,
          item,
        };
      case 'lefPin':
        return {
          kind: 'lefPin',
          name: item.name,
          macroName: item.macroName,
          layer: item.layerKey,
          bbox: item.bbox,
          item,
        };
      case 'lefObs':
        return {
          kind: 'lefObs',
          name: 'OBS',
          macroName: item.macroName,
          layer: item.layerKey,
          bbox: item.bbox,
          item,
        };
      case 'component':
        return {
          kind: 'component',
          name: item.name,
          macroName: item.macroName,
          bbox: item.bbox,
          item,
        };
      case 'defPin':
        return {
          kind: 'defPin',
          name: item.name,
          netName: item.netName,
          layer: item.layerKey,
          bbox: item.bbox,
          item,
        };
      case 'segment':
        return {
          kind: 'segment',
          name: item.netName || 'wire',
          netName: item.netName,
          layer: item.layerKey,
          bbox: item.bbox,
          item,
        };
      case 'routeRect':
        return {
          kind: 'routeRect',
          name: item.netName || 'patch',
          netName: item.netName,
          layer: item.layerKey,
          bbox: item.bbox,
          item,
        };
      case 'via':
        return {
          kind: 'via',
          name: item.viaName,
          netName: item.netName,
          layer: item.layerKey,
          bbox: item.bbox,
          item,
        };
      case 'blockage':
        return {
          kind: 'blockage',
          name: item.blockageKind === 'PLACEMENT' ? 'PLACEMENT_BLOCKAGE' : `${item.layer ?? ''} BLOCKAGE`,
          layer: item.layer,
          bbox: item.bbox,
          item,
        };
      case 'region':
        return {
          kind: 'region',
          name: item.name,
          bbox: item.bbox,
          item,
        };
    }
  }

  private resolveLayerStyle(
    scene: RenderScene,
    opts: RenderOptions,
    layerKey: string,
    cache: Map<string, LayerStyle>,
  ): LayerStyle {
    let style = cache.get(layerKey);
    if (style) return style;
    style =
      opts.layerStyles?.[layerKey] ??
      scene.defaultLayerStyles[layerKey] ??
      createDefaultLayerStyle(layerKey, opts.preset ?? 'auto');
    cache.set(layerKey, style);
    return style;
  }

  private getHatchPattern(ctx: CanvasRenderingContext2D, colorCss: string): CanvasPattern | null {
    const cached = this.hatchCache.get(colorCss);
    if (cached !== undefined) return cached;
    if (typeof document === 'undefined') {
      this.hatchCache.set(colorCss, null);
      return null;
    }
    const tile = document.createElement('canvas');
    tile.width = 8;
    tile.height = 8;
    const tctx = tile.getContext('2d');
    if (!tctx) {
      this.hatchCache.set(colorCss, null);
      return null;
    }
    tctx.strokeStyle = colorCss;
    tctx.lineWidth = 1.2;
    tctx.beginPath();
    tctx.moveTo(0, 8);
    tctx.lineTo(8, 0);
    tctx.moveTo(-4, 4);
    tctx.lineTo(4, -4);
    tctx.moveTo(4, 12);
    tctx.lineTo(12, 4);
    tctx.stroke();
    const pattern = ctx.createPattern(tile, 'repeat');
    this.hatchCache.set(colorCss, pattern);
    return pattern;
  }

  private renderInternal(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    cam: CameraState,
    opts: RenderOptions,
    nowMs: number,
  ): RendererStats {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const bgColor = opts.backgroundColor ?? '#090d16';
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, viewW, viewH);

    const scene = this.scene;
    if (!scene) {
      return { lastFrameMs: 0, visiblePrimitives: 0, zoom: cam.zoom, lodTier: 2 };
    }

    const viewBBox = getViewWorldBBox(cam, viewW, viewH);
    const styleCache = new Map<string, LayerStyle>();
    const zoom = cam.zoom;
    let visiblePrimitives = 0;

    // 1. Background Coordinate Grid
    if (opts.showGrid !== false) {
      this.drawBackgroundGrid(ctx, viewW, viewH, cam, viewBBox);
    }

    // 2. DEF Structural Background Layers
    if (scene.mode === 'def') {
      if (opts.showGCellGrid) {
        this.drawGCellGrids(ctx, scene, viewW, viewH, cam, viewBBox);
      }
      if (opts.showTracks) {
        this.drawTracks(ctx, scene, viewW, viewH, cam, viewBBox);
      }
      if (opts.showRows !== false) {
        visiblePrimitives += this.drawRows(ctx, scene, viewW, viewH, cam, viewBBox);
      }
      if (opts.showRegions !== false) {
        visiblePrimitives += this.drawRegions(ctx, scene, viewW, viewH, cam, viewBBox);
      }
      if (opts.showBlockages !== false) {
        visiblePrimitives += this.drawBlockages(ctx, scene, viewW, viewH, cam, viewBBox);
      }
      if (opts.showDieArea !== false) {
        this.drawDieArea(ctx, scene, viewW, viewH, cam);
      }
    }

    // 3. Spatial Frustum Query
    const visibleMacros: SceneMacroPlacement[] = [];
    const seenMacroIdx = new Set<number>();
    const visibleComponents: SceneComponent[] = [];
    const seenCompIdx = new Set<number>();
    const visibleDefPins: SceneDefPin[] = [];
    const seenPinIdx = new Set<number>();

    const rectBatches = new Map<string, SceneRect[]>();
    const polyBatches = new Map<string, ScenePolygon[]>();
    const pathBatches = new Map<string, ScenePath[]>();
    const segmentBatches = new Map<string, SceneSegment[]>();

    const pushRect = (r: SceneRect): void => {
      let arr = rectBatches.get(r.layerKey);
      if (!arr) {
        arr = [];
        rectBatches.set(r.layerKey, arr);
      }
      arr.push(r);
    };
    const pushPoly = (p: ScenePolygon): void => {
      let arr = polyBatches.get(p.layerKey);
      if (!arr) {
        arr = [];
        polyBatches.set(p.layerKey, arr);
      }
      arr.push(p);
    };
    const pushPath = (p: ScenePath): void => {
      let arr = pathBatches.get(p.layerKey);
      if (!arr) {
        arr = [];
        pathBatches.set(p.layerKey, arr);
      }
      arr.push(p);
    };
    const pushSegment = (s: SceneSegment): void => {
      let arr = segmentBatches.get(s.layerKey);
      if (!arr) {
        arr = [];
        segmentBatches.set(s.layerKey, arr);
      }
      arr.push(s);
    };

    const showRoutes = opts.showRoutes !== false;
    const showSpecial = opts.showSpecialNets !== false;
    const showVias = opts.showVias !== false;
    const showPins = opts.showPins !== false;
    const showObs = opts.showObs !== false;
    const showComponents = opts.showComponents !== false;

    scene.spatialGrid.queryBBoxForEach(viewBBox, (item) => {
      switch (item.kind) {
        case 'macro':
          if (!seenMacroIdx.has(item.placementIndex)) {
            seenMacroIdx.add(item.placementIndex);
            visibleMacros.push(scene.macroPlacements[item.placementIndex]);
          }
          break;
        case 'component':
          if (showComponents && !seenCompIdx.has(item.componentIndex)) {
            seenCompIdx.add(item.componentIndex);
            visibleComponents.push(scene.components[item.componentIndex]);
          }
          break;
        case 'defPin':
          if (showPins && !seenPinIdx.has(item.pinIndex)) {
            seenPinIdx.add(item.pinIndex);
            const pin = scene.defPins[item.pinIndex];
            visibleDefPins.push(pin);
            for (let i = 0; i < pin.rects.length; i++) pushRect(pin.rects[i]);
            for (let i = 0; i < pin.polygons.length; i++) pushPoly(pin.polygons[i]);
          }
          break;
        case 'segment':
          if ((item.isSpecial && showSpecial) || (!item.isSpecial && showRoutes)) {
            pushSegment(scene.segments[item.segmentIndex]);
          }
          break;
        case 'routeRect':
          if ((item.isSpecial && showSpecial) || (!item.isSpecial && showRoutes)) {
            pushRect(scene.routeRects[item.rectIndex]);
          }
          break;
        case 'via':
          if (showVias) {
            pushRect(scene.viaRects[item.rectIndex]);
          }
          break;
        default:
          break;
      }
    });

    if (showSpecial && scene.specialPolygons.length > 0) {
      for (let i = 0; i < scene.specialPolygons.length; i++) {
        const sp = scene.specialPolygons[i];
        if (bboxIntersects(sp.bbox, viewBBox)) {
          pushPoly(sp);
        }
      }
    }

    // Determine dominant LOD tier and gather 3-tier macro/component geometry
    let maxScreenEntity = 0;
    const outlineStyle = this.resolveLayerStyle(scene, opts, 'OUTLINE', styleCache);
    const labelStyle = this.resolveLayerStyle(scene, opts, 'LABEL', styleCache);

    const selectedComps = toSet(opts.selectedComponents);
    const selectedMacros = toSet(opts.selectedMacros);
    const selectedPins = toSet(opts.selectedPins);
    const selectedNets = toSet(opts.selectedNets);

    // 4A. LEF Macro Gallery Placements (3-tier LOD)
    const tier1MacroRects: BBox[] = [];
    const tier23MacroRects: SceneMacroPlacement[] = [];

    for (let i = 0; i < visibleMacros.length; i++) {
      const mp = visibleMacros[i];
      const sw = (mp.bbox.maxX - mp.bbox.minX) * zoom;
      const sh = (mp.bbox.maxY - mp.bbox.minY) * zoom;
      const maxDim = Math.max(sw, sh);
      if (maxDim > maxScreenEntity) maxScreenEntity = maxDim;

      if (maxDim < 4) {
        tier1MacroRects.push(mp.bbox);
      } else {
        tier23MacroRects.push(mp);
        if (maxDim >= 28) {
          if (showPins) {
            for (let r = 0; r < mp.pinRects.length; r++) pushRect(mp.pinRects[r]);
            for (let p = 0; p < mp.pinPolygons.length; p++) pushPoly(mp.pinPolygons[p]);
            for (let pa = 0; pa < mp.pinPaths.length; pa++) pushPath(mp.pinPaths[pa]);
          }
          if (showObs) {
            for (let r = 0; r < mp.obsRects.length; r++) pushRect(mp.obsRects[r]);
            for (let p = 0; p < mp.obsPolygons.length; p++) pushPoly(mp.obsPolygons[p]);
          }
        }
      }
    }

    // 4B. DEF Placed Components (3-tier LOD + on-the-fly Tier 3 transform)
    const tier1CompRects: BBox[] = [];
    const tier23CompRects: SceneComponent[] = [];
    const missingComps: SceneComponent[] = [];

    for (let i = 0; i < visibleComponents.length; i++) {
      const comp = visibleComponents[i];
      const sw = (comp.bbox.maxX - comp.bbox.minX) * zoom;
      const sh = (comp.bbox.maxY - comp.bbox.minY) * zoom;
      const maxDim = Math.max(sw, sh);
      if (maxDim > maxScreenEntity) maxScreenEntity = maxDim;

      if (comp.isMissing) {
        missingComps.push(comp);
        continue;
      }

      if (maxDim < 4) {
        tier1CompRects.push(comp.bbox);
      } else {
        tier23CompRects.push(comp);
        if (maxDim >= 28 && comp.template) {
          const tpl = comp.template;
          const mSize: [number, number] = [tpl.sizeX, tpl.sizeY];
          const pos: [number, number] = [comp.x, comp.y];
          if (showPins) {
            for (let pi = 0; pi < tpl.pins.length; pi++) {
              const pin = tpl.pins[pi];
              for (let r = 0; r < pin.rects.length; r++) {
                const lr = pin.rects[r];
                pushRect({
                  layerKey: lr.layerKey,
                  bbox: transformMacroRect(lr.bbox.minX, lr.bbox.minY, lr.bbox.maxX, lr.bbox.maxY, pos, comp.orientation, mSize),
                  pinName: pin.name,
                });
              }
              for (let p = 0; p < pin.polygons.length; p++) {
                const lp = pin.polygons[p];
                const outer = lp.outer.map((pt) => transformMacroPoint(pt, pos, comp.orientation, mSize));
                const holes = lp.holes.map((h) => h.map((pt) => transformMacroPoint(pt, pos, comp.orientation, mSize)));
                pushPoly({
                  layerKey: lp.layerKey,
                  outer,
                  holes,
                  bbox: comp.bbox,
                  pinName: pin.name,
                });
              }
              for (let pa = 0; pa < pin.paths.length; pa++) {
                const lpa = pin.paths[pa];
                pushPath({
                  layerKey: lpa.layerKey,
                  width: lpa.width,
                  points: lpa.points.map((pt) => transformMacroPoint(pt, pos, comp.orientation, mSize)),
                  bbox: comp.bbox,
                  pinName: pin.name,
                });
              }
            }
          }
          if (showObs) {
            for (let r = 0; r < tpl.obsRects.length; r++) {
              const lr = tpl.obsRects[r];
              pushRect({
                layerKey: lr.layerKey,
                bbox: transformMacroRect(lr.bbox.minX, lr.bbox.minY, lr.bbox.maxX, lr.bbox.maxY, pos, comp.orientation, mSize),
              });
            }
            for (let p = 0; p < tpl.obsPolygons.length; p++) {
              const lp = tpl.obsPolygons[p];
              const outer = lp.outer.map((pt) => transformMacroPoint(pt, pos, comp.orientation, mSize));
              const holes = lp.holes.map((h) => h.map((pt) => transformMacroPoint(pt, pos, comp.orientation, mSize)));
              pushPoly({
                layerKey: lp.layerKey,
                outer,
                holes,
                bbox: comp.bbox,
              });
            }
          }
        }
      }
    }

    const lodTier: 1 | 2 | 3 = maxScreenEntity < 4 ? 1 : maxScreenEntity < 28 ? 2 : 3;

    // 5. Render Cell Outlines (Tier 1 batched, Tier 2/3 outlines + selection)
    if (outlineStyle.visible) {
      if (tier1CompRects.length > 0 || tier1MacroRects.length > 0) {
        ctx.fillStyle = hexToRgbaCss(outlineStyle.color, 0.25);
        ctx.beginPath();
        for (let i = 0; i < tier1CompRects.length; i++) {
          this.addWorldRectToPath(ctx, tier1CompRects[i], cam, viewW, viewH, 0.75);
        }
        for (let i = 0; i < tier1MacroRects.length; i++) {
          this.addWorldRectToPath(ctx, tier1MacroRects[i], cam, viewW, viewH, 0.75);
        }
        ctx.fill();
        visiblePrimitives += tier1CompRects.length + tier1MacroRects.length;
      }

      if (tier23CompRects.length > 0) {
        ctx.fillStyle = hexToRgbaCss(outlineStyle.color, 0.08);
        ctx.strokeStyle = hexToRgbaCss(outlineStyle.color, Math.min(1, outlineStyle.opacity));
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < tier23CompRects.length; i++) {
          this.addWorldRectToPath(ctx, tier23CompRects[i].bbox, cam, viewW, viewH, 0.5);
        }
        ctx.fill();
        ctx.stroke();
        visiblePrimitives += tier23CompRects.length;
      }

      if (tier23MacroRects.length > 0) {
        ctx.fillStyle = hexToRgbaCss(outlineStyle.color, 0.06);
        ctx.strokeStyle = hexToRgbaCss(outlineStyle.color, Math.min(1, outlineStyle.opacity));
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (let i = 0; i < tier23MacroRects.length; i++) {
          this.addWorldRectToPath(ctx, tier23MacroRects[i].bbox, cam, viewW, viewH, 0.5);
        }
        ctx.fill();
        ctx.stroke();
        visiblePrimitives += tier23MacroRects.length;
      }
    }

    // Missing macros blinking alert
    if (missingComps.length > 0) {
      const pulse = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(nowMs * 0.008));
      ctx.fillStyle = `rgba(239, 68, 68, ${(pulse * 0.45).toFixed(3)})`;
      ctx.strokeStyle = `rgba(248, 113, 113, ${pulse.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < missingComps.length; i++) {
        this.addWorldRectToPath(ctx, missingComps[i].bbox, cam, viewW, viewH, 2);
      }
      ctx.fill();
      ctx.stroke();
      visiblePrimitives += missingComps.length;
    }

    // 6. Z-Ordered Layer Style Batch Rendering (Rects, Segments, Polygons, Paths)
    const activeLayerKeys = new Set<string>();
    for (const k of rectBatches.keys()) activeLayerKeys.add(k);
    for (const k of polyBatches.keys()) activeLayerKeys.add(k);
    for (const k of pathBatches.keys()) activeLayerKeys.add(k);
    for (const k of segmentBatches.keys()) activeLayerKeys.add(k);

    const sortedLayerKeys = [...activeLayerKeys].sort((a, b) => {
      const sa = this.resolveLayerStyle(scene, opts, a, styleCache);
      const sb = this.resolveLayerStyle(scene, opts, b, styleCache);
      return sa.zOrder - sb.zOrder;
    });

    for (let li = 0; li < sortedLayerKeys.length; li++) {
      const layerKey = sortedLayerKeys[li];
      const style = this.resolveLayerStyle(scene, opts, layerKey, styleCache);
      if (!style.visible) continue;
      if (style.purpose === 'OBS' && !showObs) continue;

      const fillCss = hexToRgbaCss(style.color, style.opacity);
      const strokeCss = hexToRgbaCss(style.color, Math.min(1, style.opacity + 0.18));
      const isObs = style.purpose === 'OBS';

      // Batched Rectangles
      const rects = rectBatches.get(layerKey);
      if (rects && rects.length > 0) {
        visiblePrimitives += rects.length;
        ctx.save();
        if (isObs && style.fillMode === 'outline') {
          ctx.setLineDash([4, 3]);
        }
        ctx.beginPath();
        for (let i = 0; i < rects.length; i++) {
          this.addWorldRectToPath(ctx, rects[i].bbox, cam, viewW, viewH, 0.5);
        }
        if (style.fillMode === 'solid') {
          ctx.fillStyle = fillCss;
          ctx.fill();
        } else if (style.fillMode === 'hatched') {
          const pat = this.getHatchPattern(ctx, fillCss);
          ctx.fillStyle = pat ?? hexToRgbaCss(style.color, style.opacity * 0.35);
          ctx.fill();
          ctx.strokeStyle = strokeCss;
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          ctx.strokeStyle = strokeCss;
          ctx.lineWidth = 1.1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Batched Segments (grouped by quantized screen stroke width)
      const segs = segmentBatches.get(layerKey);
      if (segs && segs.length > 0) {
        visiblePrimitives += segs.length;
        ctx.save();
        ctx.strokeStyle = fillCss;
        ctx.lineCap = 'square';
        ctx.lineJoin = 'miter';
        const byWidth = new Map<number, SceneSegment[]>();
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          const pxW = Math.max(1, Math.round(s.width * zoom * 4) / 4);
          let bucket = byWidth.get(pxW);
          if (!bucket) {
            bucket = [];
            byWidth.set(pxW, bucket);
          }
          bucket.push(s);
        }
        for (const [pxW, bucket] of byWidth.entries()) {
          ctx.lineWidth = pxW;
          ctx.beginPath();
          for (let i = 0; i < bucket.length; i++) {
            const s = bucket[i];
            const [sx1, sy1] = worldToScreen(s.x1, s.y1, cam, viewW, viewH);
            const [sx2, sy2] = worldToScreen(s.x2, s.y2, cam, viewW, viewH);
            ctx.moveTo(sx1, sy1);
            ctx.lineTo(sx2, sy2);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Batched Polygons (using evenodd when holes exist)
      const polys = polyBatches.get(layerKey);
      if (polys && polys.length > 0) {
        visiblePrimitives += polys.length;
        ctx.save();
        if (isObs && style.fillMode === 'outline') {
          ctx.setLineDash([4, 3]);
        }
        const simplePolys: ScenePolygon[] = [];
        const holePolys: ScenePolygon[] = [];
        for (let i = 0; i < polys.length; i++) {
          if (polys[i].holes.length > 0) holePolys.push(polys[i]);
          else simplePolys.push(polys[i]);
        }

        if (simplePolys.length > 0) {
          ctx.beginPath();
          for (let i = 0; i < simplePolys.length; i++) {
            this.traceRing(ctx, simplePolys[i].outer, cam, viewW, viewH);
          }
          this.paintPolygonPath(ctx, style, fillCss, strokeCss, 'nonzero');
        }

        for (let i = 0; i < holePolys.length; i++) {
          const hp = holePolys[i];
          ctx.beginPath();
          this.traceRing(ctx, hp.outer, cam, viewW, viewH);
          for (let h = 0; h < hp.holes.length; h++) {
            this.traceRing(ctx, hp.holes[h], cam, viewW, viewH);
          }
          this.paintPolygonPath(ctx, style, fillCss, strokeCss, 'evenodd');
        }
        ctx.restore();
      }

      // Batched LEF Pin Paths
      const paths = pathBatches.get(layerKey);
      if (paths && paths.length > 0) {
        visiblePrimitives += paths.length;
        ctx.save();
        ctx.strokeStyle = fillCss;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 0; i < paths.length; i++) {
          const pa = paths[i];
          if (pa.points.length < 2) continue;
          ctx.lineWidth = Math.max(1, pa.width * zoom);
          ctx.beginPath();
          const [sx0, sy0] = worldToScreen(pa.points[0][0], pa.points[0][1], cam, viewW, viewH);
          ctx.moveTo(sx0, sy0);
          for (let k = 1; k < pa.points.length; k++) {
            const [sxk, syk] = worldToScreen(pa.points[k][0], pa.points[k][1], cam, viewW, viewH);
            ctx.lineTo(sxk, syk);
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 7. Selection Highlights (Components, Macros, Pins, Nets)
    this.drawSelectionHighlights(
      ctx,
      scene,
      cam,
      viewW,
      viewH,
      selectedComps,
      selectedMacros,
      selectedPins,
      selectedNets,
      rectBatches,
      segmentBatches,
    );

    // 8. Ratsnest Flightlines for Selected Nets
    if (opts.showFlightlines !== false && selectedNets && scene.mode === 'def') {
      this.drawFlightlines(ctx, scene, selectedNets, cam, viewW, viewH);
    }

    // 9. Pan-Invariant Labels with Exact Collision Culling + Area Fitting
    if (opts.showLabels !== false && labelStyle.visible) {
      this.renderLabels(
        ctx,
        scene,
        cam,
        viewW,
        viewH,
        viewBBox,
        opts,
        labelStyle,
        selectedComps,
        selectedMacros,
        selectedPins,
      );
    }

    // 10. DRC Violations
    if (opts.showDrc !== false && opts.drcViolations && opts.drcViolations.length > 0) {
      this.drawDrcViolations(
        ctx,
        opts.drcViolations,
        opts.selectedDrcId ?? null,
        viewBBox,
        cam,
        viewW,
        viewH,
        nowMs,
      );
    }

    // 11. Measurements & Active Measurement
    if (opts.showMeasurements !== false) {
      if (opts.measurements) {
        for (let i = 0; i < opts.measurements.length; i++) {
          const m = opts.measurements[i];
          if (m.visible) {
            this.drawMeasurement(ctx, m, scene.dbuPerMicron, cam, viewW, viewH, false);
          }
        }
      }
      if (opts.activeMeasurement) {
        this.drawMeasurement(ctx, opts.activeMeasurement, scene.dbuPerMicron, cam, viewW, viewH, true);
      }
    }

    // 12. Hover, RubberBandBox, ActiveSnap
    if (opts.hoverItem) {
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      this.addWorldRectToPath(ctx, opts.hoverItem.bbox, cam, viewW, viewH, 2);
      ctx.stroke();
      ctx.restore();
    }

    if (opts.rubberBandBox) {
      ctx.save();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      const [sx1, sy1] = worldToScreen(opts.rubberBandBox.minX, opts.rubberBandBox.maxY, cam, viewW, viewH);
      const [sx2, sy2] = worldToScreen(opts.rubberBandBox.maxX, opts.rubberBandBox.minY, cam, viewW, viewH);
      const rx = Math.min(sx1, sx2);
      const ry = Math.min(sy1, sy2);
      const rw = Math.abs(sx2 - sx1);
      const rh = Math.abs(sy2 - sy1);
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
    }

    if (opts.activeSnap && opts.activeSnap.snapped) {
      this.drawActiveSnapMarker(ctx, opts.activeSnap, cam, viewW, viewH);
    }

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      lastFrameMs: Math.max(0, t1 - t0),
      visiblePrimitives,
      zoom,
      lodTier,
    };
  }

  private addWorldRectToPath(
    ctx: CanvasRenderingContext2D,
    b: BBox,
    cam: CameraState,
    viewW: number,
    viewH: number,
    minPx = 0.5,
  ): void {
    const [sx1, sy1] = worldToScreen(b.minX, b.maxY, cam, viewW, viewH);
    const [sx2, sy2] = worldToScreen(b.maxX, b.minY, cam, viewW, viewH);
    const w = Math.max(minPx, sx2 - sx1);
    const h = Math.max(minPx, sy2 - sy1);
    ctx.rect(sx1, sy1, w, h);
  }

  private traceRing(
    ctx: CanvasRenderingContext2D,
    ring: ReadonlyArray<readonly [number, number]>,
    cam: CameraState,
    viewW: number,
    viewH: number,
  ): void {
    if (ring.length < 3) return;
    const [sx0, sy0] = worldToScreen(ring[0][0], ring[0][1], cam, viewW, viewH);
    ctx.moveTo(sx0, sy0);
    for (let i = 1; i < ring.length; i++) {
      const [sx, sy] = worldToScreen(ring[i][0], ring[i][1], cam, viewW, viewH);
      ctx.lineTo(sx, sy);
    }
    ctx.closePath();
  }

  private paintPolygonPath(
    ctx: CanvasRenderingContext2D,
    style: LayerStyle,
    fillCss: string,
    strokeCss: string,
    fillRule: CanvasFillRule,
  ): void {
    if (style.fillMode === 'solid') {
      ctx.fillStyle = fillCss;
      ctx.fill(fillRule);
    } else if (style.fillMode === 'hatched') {
      const pat = this.getHatchPattern(ctx, fillCss);
      ctx.fillStyle = pat ?? hexToRgbaCss(style.color, style.opacity * 0.35);
      ctx.fill(fillRule);
      ctx.strokeStyle = strokeCss;
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      ctx.strokeStyle = strokeCss;
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  }

  private drawBackgroundGrid(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    cam: CameraState,
    viewBBox: BBox,
  ): void {
    const targetPx = 64;
    const rawStep = targetPx / Math.max(cam.zoom, 1e-6);
    const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / pow10;
    const step = (norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10) * pow10;

    const startX = Math.floor(viewBBox.minX / step) * step;
    const startY = Math.floor(viewBBox.minY / step) * step;

    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    let guard = 0;
    for (let x = startX; x <= viewBBox.maxX && guard < 200; x += step, guard++) {
      const [sx] = worldToScreen(x, 0, cam, viewW, viewH);
      const rx = Math.round(sx) + 0.5;
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, viewH);
    }
    guard = 0;
    for (let y = startY; y <= viewBBox.maxY && guard < 200; y += step, guard++) {
      const [, sy] = worldToScreen(0, y, cam, viewW, viewH);
      const ry = Math.round(sy) + 0.5;
      ctx.moveTo(0, ry);
      ctx.lineTo(viewW, ry);
    }
    ctx.stroke();

    // Origin axes
    const [ox, oy] = worldToScreen(0, 0, cam, viewW, viewH);
    if (ox >= -2 && ox <= viewW + 2) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.beginPath();
      ctx.moveTo(ox, 0);
      ctx.lineTo(ox, viewH);
      ctx.stroke();
    }
    if (oy >= -2 && oy <= viewH + 2) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.beginPath();
      ctx.moveTo(0, oy);
      ctx.lineTo(viewW, oy);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawDieArea(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    viewW: number,
    viewH: number,
    cam: CameraState,
  ): void {
    const pts = scene.dieAreaPoints;
    if (pts.length === 0) return;

    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    if (pts.length === 2) {
      const b: BBox = {
        minX: Math.min(pts[0][0], pts[1][0]),
        minY: Math.min(pts[0][1], pts[1][1]),
        maxX: Math.max(pts[0][0], pts[1][0]),
        maxY: Math.max(pts[0][1], pts[1][1]),
      };
      this.addWorldRectToPath(ctx, b, cam, viewW, viewH, 1);
    } else {
      this.traceRing(ctx, pts, cam, viewW, viewH);
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawRows(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    viewW: number,
    viewH: number,
    cam: CameraState,
    viewBBox: BBox,
  ): number {
    if (scene.rows.length === 0) return 0;
    let count = 0;
    ctx.save();
    ctx.strokeStyle = 'rgba(71, 85, 105, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < scene.rows.length; i++) {
      const row = scene.rows[i];
      if (!bboxIntersects(row.bbox, viewBBox)) continue;
      count++;
      this.addWorldRectToPath(ctx, row.bbox, cam, viewW, viewH, 0.5);
      // Draw individual site ticks when zoomed in closely
      const sitePx = row.siteWidth * cam.zoom;
      if (sitePx >= 8 && row.numX > 1 && row.stepX > 0) {
        const minI = Math.max(1, Math.floor((viewBBox.minX - row.x) / row.stepX));
        const maxI = Math.min(row.numX - 1, Math.ceil((viewBBox.maxX - row.x) / row.stepX));
        const [, syTop] = worldToScreen(0, row.y + row.height, cam, viewW, viewH);
        const [, syBot] = worldToScreen(0, row.y, cam, viewW, viewH);
        for (let k = minI; k <= maxI; k++) {
          const [sx] = worldToScreen(row.x + k * row.stepX, 0, cam, viewW, viewH);
          ctx.moveTo(sx, syTop);
          ctx.lineTo(sx, syBot);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
    return count;
  }

  private drawTracks(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    viewW: number,
    viewH: number,
    cam: CameraState,
    viewBBox: BBox,
  ): void {
    if (scene.tracks.length === 0) return;
    const bounds = scene.dieBBox ?? scene.bounds;
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < scene.tracks.length; i++) {
      const t = scene.tracks[i];
      if (t.step <= 0 || t.step * cam.zoom < 3) continue;
      if (t.direction === 'X') {
        const minK = Math.max(0, Math.floor((viewBBox.minX - t.offset) / t.step));
        const maxK = Math.min(t.num - 1, Math.ceil((viewBBox.maxX - t.offset) / t.step));
        const [, sy1] = worldToScreen(0, Math.max(viewBBox.minY, bounds.minY), cam, viewW, viewH);
        const [, sy2] = worldToScreen(0, Math.min(viewBBox.maxY, bounds.maxY), cam, viewW, viewH);
        for (let k = minK; k <= maxK; k++) {
          const [sx] = worldToScreen(t.offset + k * t.step, 0, cam, viewW, viewH);
          ctx.moveTo(sx, sy1);
          ctx.lineTo(sx, sy2);
        }
      } else {
        const minK = Math.max(0, Math.floor((viewBBox.minY - t.offset) / t.step));
        const maxK = Math.min(t.num - 1, Math.ceil((viewBBox.maxY - t.offset) / t.step));
        const [sx1] = worldToScreen(Math.max(viewBBox.minX, bounds.minX), 0, cam, viewW, viewH);
        const [sx2] = worldToScreen(Math.min(viewBBox.maxX, bounds.maxX), 0, cam, viewW, viewH);
        for (let k = minK; k <= maxK; k++) {
          const [, sy] = worldToScreen(0, t.offset + k * t.step, cam, viewW, viewH);
          ctx.moveTo(sx1, sy);
          ctx.lineTo(sx2, sy);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawGCellGrids(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    viewW: number,
    viewH: number,
    cam: CameraState,
    viewBBox: BBox,
  ): void {
    if (scene.gCellGrids.length === 0) return;
    const bounds = scene.dieBBox ?? scene.bounds;
    ctx.save();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.setLineDash([2, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < scene.gCellGrids.length; i++) {
      const g = scene.gCellGrids[i];
      if (g.step <= 0 || g.step * cam.zoom < 4) continue;
      if (g.direction === 'X') {
        const minK = Math.max(0, Math.floor((viewBBox.minX - g.offset) / g.step));
        const maxK = Math.min(g.count - 1, Math.ceil((viewBBox.maxX - g.offset) / g.step));
        const [, sy1] = worldToScreen(0, Math.max(viewBBox.minY, bounds.minY), cam, viewW, viewH);
        const [, sy2] = worldToScreen(0, Math.min(viewBBox.maxY, bounds.maxY), cam, viewW, viewH);
        for (let k = minK; k <= maxK; k++) {
          const [sx] = worldToScreen(g.offset + k * g.step, 0, cam, viewW, viewH);
          ctx.moveTo(sx, sy1);
          ctx.lineTo(sx, sy2);
        }
      } else {
        const minK = Math.max(0, Math.floor((viewBBox.minY - g.offset) / g.step));
        const maxK = Math.min(g.count - 1, Math.ceil((viewBBox.maxY - g.offset) / g.step));
        const [sx1] = worldToScreen(Math.max(viewBBox.minX, bounds.minX), 0, cam, viewW, viewH);
        const [sx2] = worldToScreen(Math.min(viewBBox.maxX, bounds.maxX), 0, cam, viewW, viewH);
        for (let k = minK; k <= maxK; k++) {
          const [, sy] = worldToScreen(0, g.offset + k * g.step, cam, viewW, viewH);
          ctx.moveTo(sx1, sy);
          ctx.lineTo(sx2, sy);
        }
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  private drawRegions(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    viewW: number,
    viewH: number,
    cam: CameraState,
    viewBBox: BBox,
  ): number {
    if (scene.regions.length === 0) return 0;
    let count = 0;
    ctx.save();
    ctx.fillStyle = 'rgba(168, 85, 247, 0.08)';
    ctx.strokeStyle = 'rgba(168, 85, 247, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let i = 0; i < scene.regions.length; i++) {
      const reg = scene.regions[i];
      if (!bboxIntersects(reg.bbox, viewBBox)) continue;
      count++;
      for (const r of reg.rects) {
        this.addWorldRectToPath(ctx, r, cam, viewW, viewH, 1);
      }
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return count;
  }

  private drawBlockages(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    viewW: number,
    viewH: number,
    cam: CameraState,
    viewBBox: BBox,
  ): number {
    if (scene.blockages.length === 0) return 0;
    let count = 0;
    ctx.save();
    const fillCss = 'rgba(249, 115, 22, 0.22)';
    const pat = this.getHatchPattern(ctx, fillCss);
    ctx.fillStyle = pat ?? fillCss;
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.75)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    for (let i = 0; i < scene.blockages.length; i++) {
      const blk = scene.blockages[i];
      if (!bboxIntersects(blk.bbox, viewBBox)) continue;
      count++;
      for (const r of blk.rects) {
        this.addWorldRectToPath(ctx, r, cam, viewW, viewH, 1);
      }
      for (const p of blk.polygons) {
        this.traceRing(ctx, p, cam, viewW, viewH);
      }
    }
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return count;
  }

  private drawSelectionHighlights(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    cam: CameraState,
    viewW: number,
    viewH: number,
    selectedComps: ReadonlySet<string> | null,
    selectedMacros: ReadonlySet<string> | null,
    selectedPins: ReadonlySet<string> | null,
    selectedNets: ReadonlySet<string> | null,
    rectBatches: Map<string, SceneRect[]>,
    segmentBatches: Map<string, SceneSegment[]>,
  ): void {
    if (!selectedComps && !selectedMacros && !selectedPins && !selectedNets) return;
    ctx.save();

    if (selectedComps) {
      ctx.strokeStyle = '#fde047';
      ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const name of selectedComps) {
        const comp = scene.componentByName.get(name);
        if (comp && comp.placementType !== 'UNPLACED') {
          this.addWorldRectToPath(ctx, comp.bbox, cam, viewW, viewH, 2);
        }
      }
      ctx.fill();
      ctx.stroke();
    }

    if (selectedMacros) {
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (const mp of scene.macroPlacements) {
        if (selectedMacros.has(mp.name)) {
          this.addWorldRectToPath(ctx, mp.bbox, cam, viewW, viewH, 2);
        }
      }
      ctx.stroke();
    }

    if (selectedPins) {
      ctx.strokeStyle = '#f472b6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const pin of scene.defPins) {
        if (selectedPins.has(pin.name)) {
          this.addWorldRectToPath(ctx, pin.bbox, cam, viewW, viewH, 3);
        }
      }
      ctx.stroke();
    }

    if (selectedNets) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const segs of segmentBatches.values()) {
        for (let i = 0; i < segs.length; i++) {
          const s = segs[i];
          if (s.netName && selectedNets.has(s.netName)) {
            const [sx1, sy1] = worldToScreen(s.x1, s.y1, cam, viewW, viewH);
            const [sx2, sy2] = worldToScreen(s.x2, s.y2, cam, viewW, viewH);
            ctx.moveTo(sx1, sy1);
            ctx.lineTo(sx2, sy2);
          }
        }
      }
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.beginPath();
      for (const rects of rectBatches.values()) {
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (r.netName && selectedNets.has(r.netName)) {
            this.addWorldRectToPath(ctx, r.bbox, cam, viewW, viewH, 2);
          }
        }
      }
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawFlightlines(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    selectedNets: ReadonlySet<string>,
    cam: CameraState,
    viewW: number,
    viewH: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.fillStyle = '#22d3ee';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);

    for (const netName of selectedNets) {
      const net = scene.nets.get(netName);
      const pts: Array<[number, number]> = [];

      const netPins = scene.defPinsByNet.get(netName);
      if (netPins) {
        for (const p of netPins) pts.push(p.center);
      }

      if (net) {
        for (const conn of net.connections) {
          if (conn.isPin) {
            const dp = scene.defPins.find((p) => p.name === conn.pin || p.name === conn.instance);
            if (dp) pts.push(dp.center);
          } else {
            const comp = scene.componentByName.get(conn.instance);
            if (comp) {
              const pt = getComponentPinWorldCenter(comp, conn.pin) ?? [
                (comp.bbox.minX + comp.bbox.maxX) * 0.5,
                (comp.bbox.minY + comp.bbox.maxY) * 0.5,
              ];
              pts.push(pt);
            }
          }
        }
      }

      if (pts.length < 2) continue;

      // Star / hub flightlines from centroid (or first pin)
      const [hubX, hubY] = worldToScreen(pts[0][0], pts[0][1], cam, viewW, viewH);
      ctx.beginPath();
      for (let i = 1; i < pts.length; i++) {
        const [sx, sy] = worldToScreen(pts[i][0], pts[i][1], cam, viewW, viewH);
        ctx.moveTo(hubX, hubY);
        ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      for (let i = 0; i < pts.length; i++) {
        const [sx, sy] = worldToScreen(pts[i][0], pts[i][1], cam, viewW, viewH);
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private measureLabelWidth(
    ctx: CanvasRenderingContext2D,
    font: string,
    fallbackCharWidth: number,
    text: string,
  ): number {
    const key = `${font}\n${text}`;
    const cached = this.textWidthCache.get(key);
    if (cached !== undefined) return cached;
    if (this.textWidthCache.size > 8192) {
      this.textWidthCache.clear();
    }
    ctx.font = font;
    const measured = ctx.measureText(text)?.width ?? 0;
    const width = measured > 0 ? measured : text.length * fallbackCharWidth;
    this.textWidthCache.set(key, width);
    return width;
  }

  private fitTextMiddleEllipsis(
    ctx: CanvasRenderingContext2D,
    font: string,
    fallbackCharWidth: number,
    text: string,
    maxWidthPx: number,
  ): { text: string; width: number } | null {
    const fullW = this.measureLabelWidth(ctx, font, fallbackCharWidth, text);
    if (fullW <= maxWidthPx) {
      return { text, width: fullW };
    }
    if (text.length <= 4) {
      return null;
    }

    let lo = 4;
    let hi = text.length - 1;
    let best: { text: string; width: number } | null = null;
    while (lo <= hi) {
      const keep = (lo + hi) >> 1;
      const head = Math.ceil(keep * 0.5);
      const tail = keep - head;
      const cand = tail > 0 ? `${text.slice(0, head)}…${text.slice(-tail)}` : `${text.slice(0, head)}…`;
      const w = this.measureLabelWidth(ctx, font, fallbackCharWidth, cand);
      if (w <= maxWidthPx) {
        best = { text: cand, width: w };
        lo = keep + 1;
      } else {
        hi = keep - 1;
      }
    }
    return best;
  }

  private isScreenBoxVisible(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    viewW: number,
    viewH: number,
  ): boolean {
    return maxX >= -2 && minX <= viewW + 2 && maxY >= -2 && minY <= viewH + 2;
  }

  private renderLabels(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    cam: CameraState,
    viewW: number,
    viewH: number,
    viewBBox: BBox,
    opts: RenderOptions,
    labelStyle: LayerStyle,
    selectedComps: ReadonlySet<string> | null,
    selectedMacros: ReadonlySet<string> | null,
    selectedPins: ReadonlySet<string> | null,
  ): void {
    const showPinLabels = opts.showPinLabels ?? true;
    const showCompLabels = opts.showComponentLabels ?? true;
    const zoom = cam.zoom;
    const collision = new WorldLabelCollisionIndex(scene.bounds.minX, scene.bounds.maxY, zoom);
    const guardMarginWorld = 200 / Math.max(zoom, 1e-6);

    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(9, 13, 22, 0.9)';

    // Pass 1: DEF Top-Level I/O Pins
    if (scene.mode === 'def' && opts.showPins !== false && showPinLabels && scene.defPins.length > 0) {
      let pinList: readonly SceneDefPin[];
      if (scene.defPins.length <= 4096) {
        if (!selectedPins) {
          pinList = scene.defPins;
        } else {
          const selectedList: SceneDefPin[] = [];
          const unselectedList: SceneDefPin[] = [];
          for (let i = 0; i < scene.defPins.length; i++) {
            const p = scene.defPins[i];
            if (selectedPins.has(p.name)) selectedList.push(p);
            else unselectedList.push(p);
          }
          pinList = selectedList.length > 0 ? [...selectedList, ...unselectedList] : scene.defPins;
        }
      } else {
        const seen = new Set<number>();
        const pinIndices: number[] = [];
        const expandedBBox: BBox = {
          minX: viewBBox.minX - guardMarginWorld,
          minY: viewBBox.minY - guardMarginWorld,
          maxX: viewBBox.maxX + guardMarginWorld,
          maxY: viewBBox.maxY + guardMarginWorld,
        };
        scene.spatialGrid.queryBBoxForEach(expandedBBox, (item) => {
          if (item.kind === 'defPin' && !seen.has(item.pinIndex)) {
            seen.add(item.pinIndex);
            pinIndices.push(item.pinIndex);
          }
        });
        pinIndices.sort((a, b) => a - b);
        if (!selectedPins) {
          pinList = pinIndices.map((idx) => scene.defPins[idx]);
        } else {
          const selectedList: SceneDefPin[] = [];
          const unselectedList: SceneDefPin[] = [];
          for (let i = 0; i < pinIndices.length; i++) {
            const p = scene.defPins[pinIndices[i]];
            if (selectedPins.has(p.name)) selectedList.push(p);
            else unselectedList.push(p);
          }
          pinList = selectedList.length > 0 ? [...selectedList, ...unselectedList] : unselectedList;
        }
      }

      this.drawDefPinLabels(ctx, scene, pinList, cam, viewW, viewH, collision, labelStyle.color);
    }

    // Pass 2: LEF Macro Titles (Priority 2A) then Internal LEF Pin Labels (Priority 2B)
    if (scene.mode === 'lef' && scene.macroPlacements.length > 0) {
      let macroList: SceneMacroPlacement[];
      if (scene.macroPlacements.length <= 2048) {
        macroList = [...scene.macroPlacements];
      } else {
        const seen = new Set<number>();
        macroList = [];
        const expandedBBox: BBox = {
          minX: viewBBox.minX - guardMarginWorld,
          minY: viewBBox.minY - guardMarginWorld,
          maxX: viewBBox.maxX + guardMarginWorld,
          maxY: viewBBox.maxY + guardMarginWorld,
        };
        scene.spatialGrid.queryBBoxForEach(expandedBBox, (item) => {
          if (item.kind === 'macro' && !seen.has(item.placementIndex)) {
            seen.add(item.placementIndex);
            macroList.push(scene.macroPlacements[item.placementIndex]);
          }
        });
      }

      macroList.sort((a, b) => {
        const sa = selectedMacros?.has(a.name) ? 0 : 1;
        const sb = selectedMacros?.has(b.name) ? 0 : 1;
        if (sa !== sb) return sa - sb;
        return a.id - b.id;
      });

      const isSingleMacro = scene.macroPlacements.length === 1;

      if (showCompLabels) {
        const titleFont = '600 12px ui-sans-serif, system-ui, sans-serif';
        const textH = 13;
        const titleOffset = 6;
        ctx.font = titleFont;
        ctx.fillStyle = labelStyle.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';

        for (let i = 0; i < macroList.length; i++) {
          const mp = macroList[i];
          const isSelected = Boolean(selectedMacros?.has(mp.name));
          const sw = (mp.bbox.maxX - mp.bbox.minX) * zoom;
          const sh = (mp.bbox.maxY - mp.bbox.minY) * zoom;
          const maxDim = Math.max(sw, sh);
          const alpha = isSelected
            ? maxDim >= 12
              ? 1
              : 0
            : Math.max(0, Math.min(1, (maxDim - 18) / 8));
          if (alpha <= 0.02) continue;

          const wx = mp.labelPos[0];
          const wy = mp.labelPos[1];
          const fullW = this.measureLabelWidth(ctx, titleFont, 7.0, mp.name);
          const maxTitleW = isSelected || isSingleMacro ? Infinity : Math.max(sw * 1.6, 84);

          let chosenText: string | null = null;
          let chosenW = fullW;

          if (fullW <= maxTitleW) {
            if (
              collision.tryClaimAtWorld(
                wx,
                wy,
                -fullW * 0.5,
                -titleOffset - textH,
                fullW * 0.5,
                -titleOffset,
                1,
              )
            ) {
              chosenText = mp.name;
            }
          }

          if (!chosenText && (sw >= 34 || fullW > maxTitleW)) {
            const fitMaxW = isSingleMacro ? Math.max(sw, 84) : Math.max(34, sw + 8);
            const fitted = this.fitTextMiddleEllipsis(ctx, titleFont, 7.0, mp.name, fitMaxW);
            if (
              fitted &&
              collision.tryClaimAtWorld(
                wx,
                wy,
                -fitted.width * 0.5,
                -titleOffset - textH,
                fitted.width * 0.5,
                -titleOffset,
                1,
              )
            ) {
              chosenText = fitted.text;
              chosenW = fitted.width;
            }
          }

          if (!chosenText) continue;

          const [sx, sy] = worldToScreen(wx, wy, cam, viewW, viewH);
          const drawY = sy - titleOffset;
          if (!this.isScreenBoxVisible(sx - chosenW * 0.5, drawY - textH, sx + chosenW * 0.5, drawY, viewW, viewH)) {
            continue;
          }
          ctx.globalAlpha = alpha;
          ctx.strokeText(chosenText, sx, drawY);
          ctx.fillText(chosenText, sx, drawY);
        }
        ctx.globalAlpha = 1;
      }

      if (opts.showPins !== false && showPinLabels) {
        const pinFont = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        const minMacroDim = isSingleMacro ? 30 : 60;
        const textH = 11;
        ctx.font = pinFont;
        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        for (let i = 0; i < macroList.length; i++) {
          const mp = macroList[i];
          const isSelected = Boolean(selectedMacros?.has(mp.name));
          const sw = (mp.bbox.maxX - mp.bbox.minX) * zoom;
          const sh = (mp.bbox.maxY - mp.bbox.minY) * zoom;
          const maxDim = Math.max(sw, sh);
          const macroAlpha = isSelected
            ? maxDim >= 24
              ? 1
              : 0
            : Math.max(0, Math.min(1, (maxDim - minMacroDim) / 10));
          if (macroAlpha <= 0.02) continue;

          for (let pi = 0; pi < mp.template.pins.length; pi++) {
            const pin = mp.template.pins[pi];
            if (!pin.center) continue;
            let pinSw = 0;
            let pinSh = 0;
            if (pin.bounds) {
              pinSw = (pin.bounds.maxX - pin.bounds.minX) * zoom;
              pinSh = (pin.bounds.maxY - pin.bounds.minY) * zoom;
              if (Math.max(pinSw, pinSh) < 12) continue;
            }

            const wx = pin.center[0] + mp.offsetX;
            const wy = pin.center[1] + mp.offsetY;
            const fullW = this.measureLabelWidth(ctx, pinFont, 6.0, pin.name);
            const rotateVertical =
              pin.bounds !== null &&
              pinSh > pinSw * 1.5 &&
              fullW > pinSw + 6 &&
              fullW <= pinSh + 10;

            const halfW = rotateVertical ? textH * 0.5 : fullW * 0.5;
            const halfH = rotateVertical ? fullW * 0.5 : textH * 0.5;
            if (!collision.tryClaimAtWorld(wx, wy, -halfW, -halfH, halfW, halfH, 1)) {
              continue;
            }

            const [sx, sy] = worldToScreen(wx, wy, cam, viewW, viewH);
            if (!this.isScreenBoxVisible(sx - halfW, sy - halfH, sx + halfW, sy + halfH, viewW, viewH)) {
              continue;
            }

            ctx.globalAlpha = macroAlpha;
            if (rotateVertical) {
              ctx.save();
              ctx.translate(sx, sy);
              ctx.rotate(-Math.PI * 0.5);
              ctx.strokeText(pin.name, 0, 0);
              ctx.fillText(pin.name, 0, 0);
              ctx.restore();
            } else {
              ctx.strokeText(pin.name, sx, sy);
              ctx.fillText(pin.name, sx, sy);
            }
          }
        }
        ctx.globalAlpha = 1;
      }
    }

    // Pass 3: DEF Placed Component Instance Labels
    if (scene.mode === 'def' && opts.showComponents !== false && showCompLabels && scene.components.length > 0) {
      const compCandidates: SceneComponent[] = [];
      const evalCompCandidate = (comp: SceneComponent): void => {
        if (comp.isMissing || comp.placementType === 'UNPLACED') return;
        const isSel = Boolean(selectedComps?.has(comp.name));
        const sw = (comp.bbox.maxX - comp.bbox.minX) * zoom;
        const sh = (comp.bbox.maxY - comp.bbox.minY) * zoom;
        const maxDim = Math.max(sw, sh);
        const minDim = Math.min(sw, sh);
        if (isSel ? maxDim >= 12 : maxDim >= 24 && minDim >= 7) {
          compCandidates.push(comp);
        }
      };

      if (scene.components.length <= 2048) {
        for (let i = 0; i < scene.components.length; i++) {
          evalCompCandidate(scene.components[i]);
        }
      } else {
        const seen = new Set<number>();
        const expandedBBox: BBox = {
          minX: viewBBox.minX - guardMarginWorld,
          minY: viewBBox.minY - guardMarginWorld,
          maxX: viewBBox.maxX + guardMarginWorld,
          maxY: viewBBox.maxY + guardMarginWorld,
        };
        scene.spatialGrid.queryBBoxForEach(expandedBBox, (item) => {
          if (item.kind === 'component' && !seen.has(item.componentIndex)) {
            seen.add(item.componentIndex);
            evalCompCandidate(scene.components[item.componentIndex]);
          }
        });
      }

      if (compCandidates.length > 1) {
        compCandidates.sort((a, b) => {
          const sa = selectedComps?.has(a.name) ? 0 : 1;
          const sb = selectedComps?.has(b.name) ? 0 : 1;
          if (sa !== sb) return sa - sb;
          const areaA = (a.bbox.maxX - a.bbox.minX) * (a.bbox.maxY - a.bbox.minY);
          const areaB = (b.bbox.maxX - b.bbox.minX) * (b.bbox.maxY - b.bbox.minY);
          const qa = Math.round(areaA * 16);
          const qb = Math.round(areaB * 16);
          if (qa !== qb) return qb - qa;
          return a.id - b.id;
        });
      }

      const font10 = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      const font9 = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = labelStyle.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < compCandidates.length; i++) {
        const comp = compCandidates[i];
        const isSelected = Boolean(selectedComps?.has(comp.name));
        const sw = (comp.bbox.maxX - comp.bbox.minX) * zoom;
        const sh = (comp.bbox.maxY - comp.bbox.minY) * zoom;
        const maxDim = Math.max(sw, sh);
        const minDim = Math.min(sw, sh);

        const alpha = isSelected
          ? maxDim >= 12
            ? 1
            : 0
          : Math.min(1, (maxDim - 24) / 6) * Math.min(1, (minDim - 7) / 4);
        if (alpha <= 0.02) continue;

        const wx = (comp.bbox.minX + comp.bbox.maxX) * 0.5;
        const wy = (comp.bbox.minY + comp.bbox.maxY) * 0.5;
        const maxAllowedW = isSelected ? Infinity : Math.max(sw - 4, Math.min(sw * 4.0, 96));

        let chosenFont = font10;
        let chosenText: string | null = null;
        let chosenW = 0;
        let chosenH = 11;

        if (maxDim >= 42) {
          const w10 = this.measureLabelWidth(ctx, font10, 6.0, comp.name);
          if (
            w10 <= maxAllowedW &&
            collision.tryClaimAtWorld(wx, wy, -w10 * 0.5, -5.5, w10 * 0.5, 5.5, 1)
          ) {
            chosenFont = font10;
            chosenText = comp.name;
            chosenW = w10;
            chosenH = 11;
          }
        }

        if (!chosenText) {
          const w9 = this.measureLabelWidth(ctx, font9, 5.4, comp.name);
          if (
            w9 <= maxAllowedW &&
            collision.tryClaimAtWorld(wx, wy, -w9 * 0.5, -5, w9 * 0.5, 5, 1)
          ) {
            chosenFont = font9;
            chosenText = comp.name;
            chosenW = w9;
            chosenH = 10;
          }
        }

        if (!chosenText && sw >= 28 && sh >= 10) {
          const fitted = this.fitTextMiddleEllipsis(ctx, font9, 5.4, comp.name, Math.max(24, sw - 4));
          if (
            fitted &&
            collision.tryClaimAtWorld(wx, wy, -fitted.width * 0.5, -5, fitted.width * 0.5, 5, 1)
          ) {
            chosenFont = font9;
            chosenText = fitted.text;
            chosenW = fitted.width;
            chosenH = 10;
          }
        }

        if (!chosenText) continue;

        const [sx, sy] = worldToScreen(wx, wy, cam, viewW, viewH);
        if (!this.isScreenBoxVisible(sx - chosenW * 0.5, sy - chosenH * 0.5, sx + chosenW * 0.5, sy + chosenH * 0.5, viewW, viewH)) {
          continue;
        }

        ctx.globalAlpha = alpha;
        ctx.font = chosenFont;
        ctx.strokeText(chosenText, sx, sy);
        ctx.fillText(chosenText, sx, sy);
      }
      ctx.globalAlpha = 1;
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  private drawDefPinLabels(
    ctx: CanvasRenderingContext2D,
    scene: RenderScene,
    pins: readonly SceneDefPin[],
    cam: CameraState,
    viewW: number,
    viewH: number,
    collision: WorldLabelCollisionIndex,
    color: string,
  ): void {
    if (pins.length === 0) return;
    const die = scene.dieBBox;
    const edgeTol = die
      ? Math.max(0.5, Math.min(die.maxX - die.minX, die.maxY - die.minY) * 0.05)
      : 0;

    const font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const textH = 11;
    const offset = 6;
    const pad = 0.75;

    ctx.save();
    ctx.font = font;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(9, 13, 22, 0.9)';
    ctx.fillStyle = color;

    for (let i = 0; i < pins.length; i++) {
      const pin = pins[i];
      const [cx, cy] = pin.center;
      const [sx, sy] = worldToScreen(cx, cy, cam, viewW, viewH);
      const text = pin.name;
      const textW = this.measureLabelWidth(ctx, font, 6.4, text);

      if (die) {
        const dLeft = Math.abs(cx - die.minX);
        const dRight = Math.abs(die.maxX - cx);
        const dBottom = Math.abs(cy - die.minY);
        const dTop = Math.abs(die.maxY - cy);
        const minEdge = Math.min(dLeft, dRight, dBottom, dTop);

        if (minEdge <= edgeTol) {
          if (minEdge === dLeft) {
            if (!collision.tryClaimAtWorld(cx, cy, -offset - textW, -textH * 0.5, -offset, textH * 0.5, pad)) {
              continue;
            }
            if (!this.isScreenBoxVisible(sx - offset - textW, sy - textH * 0.5, sx - offset, sy + textH * 0.5, viewW, viewH)) {
              continue;
            }
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.strokeText(text, sx - offset, sy);
            ctx.fillText(text, sx - offset, sy);
            continue;
          }
          if (minEdge === dRight) {
            if (!collision.tryClaimAtWorld(cx, cy, offset, -textH * 0.5, offset + textW, textH * 0.5, pad)) {
              continue;
            }
            if (!this.isScreenBoxVisible(sx + offset, sy - textH * 0.5, sx + offset + textW, sy + textH * 0.5, viewW, viewH)) {
              continue;
            }
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.strokeText(text, sx + offset, sy);
            ctx.fillText(text, sx + offset, sy);
            continue;
          }
          if (minEdge === dTop) {
            if (!collision.tryClaimAtWorld(cx, cy, -textH * 0.5, -offset - textW, textH * 0.5, -offset, pad)) {
              continue;
            }
            if (!this.isScreenBoxVisible(sx - textH * 0.5, sy - offset - textW, sx + textH * 0.5, sy - offset, viewW, viewH)) {
              continue;
            }
            ctx.save();
            ctx.translate(sx, sy - offset);
            ctx.rotate(-Math.PI * 0.5);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.strokeText(text, 0, 0);
            ctx.fillText(text, 0, 0);
            ctx.restore();
            continue;
          }
          if (minEdge === dBottom) {
            if (!collision.tryClaimAtWorld(cx, cy, -textH * 0.5, offset, textH * 0.5, offset + textW, pad)) {
              continue;
            }
            if (!this.isScreenBoxVisible(sx - textH * 0.5, sy + offset, sx + textH * 0.5, sy + offset + textW, viewW, viewH)) {
              continue;
            }
            ctx.save();
            ctx.translate(sx, sy + offset);
            ctx.rotate(-Math.PI * 0.5);
            ctx.textAlign = 'right';
            ctx.textBaseline = 'middle';
            ctx.strokeText(text, 0, 0);
            ctx.fillText(text, 0, 0);
            ctx.restore();
            continue;
          }
        }
      }

      if (!collision.tryClaimAtWorld(cx, cy, -textW * 0.5, -textH * 0.5, textW * 0.5, textH * 0.5, pad)) {
        continue;
      }
      if (!this.isScreenBoxVisible(sx - textW * 0.5, sy - textH * 0.5, sx + textW * 0.5, sy + textH * 0.5, viewW, viewH)) {
        continue;
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText(text, sx, sy);
      ctx.fillText(text, sx, sy);
    }

    ctx.restore();
  }

  private drawDrcViolations(
    ctx: CanvasRenderingContext2D,
    violations: readonly DrcViolation[],
    selectedDrcId: string | null,
    viewBBox: BBox,
    cam: CameraState,
    viewW: number,
    viewH: number,
    nowMs: number,
  ): void {
    ctx.save();
    for (let i = 0; i < violations.length; i++) {
      const v = violations[i];
      if (!bboxIntersects(v.bbox, viewBBox)) continue;
      const isSelected = v.id === selectedDrcId;
      const baseColor = v.severity === 'error' ? '239, 68, 68' : '245, 158, 11';
      const pulse = isSelected ? 0.55 + 0.45 * Math.sin(nowMs * 0.01) : 0.8;

      ctx.fillStyle = `rgba(${baseColor}, ${(isSelected ? 0.3 : 0.16).toFixed(3)})`;
      ctx.strokeStyle = `rgba(${baseColor}, ${pulse.toFixed(3)})`;
      ctx.lineWidth = isSelected ? 2.5 : 1.5;

      const [sx1, sy1] = worldToScreen(v.bbox.minX, v.bbox.maxY, cam, viewW, viewH);
      const [sx2, sy2] = worldToScreen(v.bbox.maxX, v.bbox.minY, cam, viewW, viewH);
      const rw = Math.max(4, sx2 - sx1);
      const rh = Math.max(4, sy2 - sy1);
      ctx.fillRect(sx1, sy1, rw, rh);
      ctx.strokeRect(sx1, sy1, rw, rh);

      if (isSelected) {
        const cx = sx1 + rw * 0.5;
        const cy = sy1 + rh * 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(10, Math.max(rw, rh) * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawMeasurement(
    ctx: CanvasRenderingContext2D,
    m: Measurement,
    dbuPerMicron: number,
    cam: CameraState,
    viewW: number,
    viewH: number,
    isActive: boolean,
  ): void {
    const [sx1, sy1] = worldToScreen(m.start[0], m.start[1], cam, viewW, viewH);
    const [sx2, sy2] = worldToScreen(m.end[0], m.end[1], cam, viewW, viewH);
    const metrics = computeRulerMetrics(m, dbuPerMicron);

    ctx.save();
    const accent = isActive ? '#38bdf8' : '#facc15';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.75;

    if (m.kind === 'area') {
      const rx = Math.min(sx1, sx2);
      const ry = Math.min(sy1, sy2);
      const rw = Math.abs(sx2 - sx1);
      const rh = Math.abs(sy2 - sy1);
      ctx.fillStyle = isActive ? 'rgba(56, 189, 248, 0.14)' : 'rgba(250, 204, 21, 0.12)';
      ctx.setLineDash([5, 4]);
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);
    } else {
      ctx.beginPath();
      ctx.moveTo(sx1, sy1);
      ctx.lineTo(sx2, sy2);
      ctx.stroke();
    }

    // Endpoint crosshairs
    for (const [px, py] of [
      [sx1, sy1],
      [sx2, sy2],
    ]) {
      ctx.beginPath();
      ctx.moveTo(px - 5, py);
      ctx.lineTo(px + 5, py);
      ctx.moveTo(px, py - 5);
      ctx.lineTo(px, py + 5);
      ctx.stroke();
    }

    // Badge
    const labelText =
      m.kind === 'area'
        ? `${formatMicrons(metrics.dx)} × ${formatMicrons(metrics.dy)} (${metrics.area.toFixed(3)} µm²)`
        : `${formatMicrons(metrics.euclidean)} (Δx ${formatMicrons(metrics.dx)}, Δy ${formatMicrons(metrics.dy)})`;

    ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const tw = ctx.measureText(labelText).width || labelText.length * 6.5;
    const mx = (sx1 + sx2) * 0.5;
    const my = (sy1 + sy2) * 0.5 - 12;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fillRect(mx - tw * 0.5 - 6, my - 9, tw + 12, 18);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1;
    ctx.strokeRect(mx - tw * 0.5 - 6, my - 9, tw + 12, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, mx, my);

    ctx.restore();
  }

  private drawActiveSnapMarker(
    ctx: CanvasRenderingContext2D,
    snap: NonNullable<RenderOptions['activeSnap']>,
    cam: CameraState,
    viewW: number,
    viewH: number,
  ): void {
    const [sx, sy] = worldToScreen(snap.point[0], snap.point[1], cam, viewW, viewH);
    ctx.save();
    ctx.strokeStyle = '#4ade80';
    ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
    ctx.lineWidth = 1.75;

    if (snap.kind === 'pinCenter') {
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sx - 8, sy);
      ctx.lineTo(sx + 8, sy);
      ctx.moveTo(sx, sy - 8);
      ctx.lineTo(sx, sy + 8);
      ctx.stroke();
    } else if (snap.kind === 'vertex') {
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx + 6, sy);
      ctx.lineTo(sx, sy + 6);
      ctx.lineTo(sx - 6, sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(sx - 4, sy - 4, 8, 8);
      ctx.strokeRect(sx - 4, sy - 4, 8, 8);
    }

    ctx.restore();
  }

  private renderMinimap(): void {
    const mini = this.minimapCanvas;
    const scene = this.scene;
    if (!mini || !scene) return;
    const w = mini.clientWidth || mini.width || 160;
    const h = mini.clientHeight || mini.height || 120;
    const targetW = Math.max(1, Math.round(w * this.dpr));
    const targetH = Math.max(1, Math.round(h * this.dpr));
    if (mini.width !== targetW || mini.height !== targetH) {
      mini.width = targetW;
      mini.height = targetH;
    }
    const ctx = mini.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const bounds = scene.dieBBox ?? scene.bounds;
    const miniCam = fitToBounds(bounds, w, h, 0.85);

    // Draw die / scene bounds
    ctx.strokeStyle = scene.mode === 'def' ? '#ef4444' : '#64748b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    this.addWorldRectToPath(ctx, bounds, miniCam, w, h, 1);
    ctx.stroke();

    // Draw sampled macro/component density overview
    ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
    ctx.beginPath();
    if (scene.mode === 'lef') {
      for (let i = 0; i < scene.macroPlacements.length; i++) {
        this.addWorldRectToPath(ctx, scene.macroPlacements[i].bbox, miniCam, w, h, 1);
      }
    } else {
      const comps = scene.components;
      const step = Math.max(1, Math.floor(comps.length / 2500));
      for (let i = 0; i < comps.length; i += step) {
        if (comps[i].placementType === 'UNPLACED') continue;
        this.addWorldRectToPath(ctx, comps[i].bbox, miniCam, w, h, 1);
      }
    }
    ctx.fill();

    // Current main viewport indicator
    const mainSize = this.getViewportCssSize();
    const viewWorld = getViewWorldBBox(this.camera, mainSize.width, mainSize.height);
    const [vx1, vy1] = worldToScreen(viewWorld.minX, viewWorld.maxY, miniCam, w, h);
    const [vx2, vy2] = worldToScreen(viewWorld.maxX, viewWorld.minY, miniCam, w, h);
    ctx.strokeStyle = '#38bdf8';
    ctx.fillStyle = 'rgba(56, 189, 248, 0.12)';
    ctx.lineWidth = 1.5;
    const rw = Math.max(4, vx2 - vx1);
    const rh = Math.max(4, vy2 - vy1);
    ctx.fillRect(vx1, vy1, rw, rh);
    ctx.strokeRect(vx1, vy1, rw, rh);

    ctx.restore();
  }
}
