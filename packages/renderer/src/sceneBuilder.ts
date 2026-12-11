// SPDX-License-Identifier: MIT

import {
  chooseOptimalCellSize,
  createDefaultLayerStyle,
  FlatSpatialGrid,
  normalizeOrientation,
  pointInPolygon,
  transformMacroBBox,
  transformMacroPoint,
  transformPinLocalPoint,
  transformPinLocalRect,
  unionBBox,
} from '@lefdef/core';
import type {
  BBox,
  DefData,
  DefOrientation,
  DefPolygon,
  DefRect,
  DefRoute,
  DefVia,
  LayerStyle,
  LefData,
  LefMacro,
  LefPolygon,
  LefSite,
  LefViaDef,
  LoadedDefFile,
  LoadedLefFile,
  TechData,
  TechPresetName,
  ViewMode,
} from '@lefdef/core';
import type {
  MacroPinTemplate,
  MacroTemplate,
  RenderScene,
  SceneBlockage,
  SceneComponent,
  SceneDefPin,
  SceneGCellGrid,
  SceneHitItem,
  SceneMacroPlacement,
  SceneNet,
  ScenePath,
  ScenePolygon,
  SceneRect,
  SceneRegion,
  SceneRow,
  SceneSegment,
  SceneTrack,
  SnapCandidate,
} from './types';

export interface BuildSceneInput {
  lefFiles: ReadonlyArray<LoadedLefFile | LefData>;
  def?: LoadedDefFile | DefData | null;
  tech?: TechData | null;
  mode: ViewMode;
  selectedCells?: ReadonlySet<string> | readonly string[] | null;
  preset?: TechPresetName;
}

interface ResolvedViaRect {
  layer: string;
  xl: number;
  yl: number;
  xh: number;
  yh: number;
}

interface ResolvedViaTemplate {
  name: string;
  rects: ResolvedViaRect[];
}

function unwrapLef(item: LoadedLefFile | LefData): LefData {
  return 'data' in item ? item.data : item;
}

function unwrapDef(item: LoadedDefFile | DefData | null | undefined): DefData | null {
  if (!item) return null;
  return 'data' in item ? item.data : item;
}

function toSelectedSet(
  cells: ReadonlySet<string> | readonly string[] | null | undefined,
): ReadonlySet<string> | null {
  if (!cells) return null;
  if (Array.isArray(cells)) {
    return cells.length > 0 ? new Set(cells) : null;
  }
  const set = cells as ReadonlySet<string>;
  return set.size > 0 ? set : null;
}

function pointsBBox(points: ReadonlyArray<readonly [number, number]>): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const x = points[i][0];
    const y = points[i][1];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  return { minX, minY, maxX, maxY };
}

function signedPolygonArea(pts: ReadonlyArray<readonly [number, number]>): number {
  let area = 0;
  for (let i = 0, n = pts.length; i < n; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % n];
    area += x1 * y2 - x2 * y1;
  }
  return area * 0.5;
}

function bboxContainsBBox(outer: BBox, inner: BBox, eps = 1e-6): boolean {
  return (
    inner.minX >= outer.minX - eps &&
    inner.maxX <= outer.maxX + eps &&
    inner.minY >= outer.minY - eps &&
    inner.maxY <= outer.maxY + eps
  );
}

/**
 * Pair LEF polygons with holes by layer and containment (or opposite winding when unflagged).
 */
function pairPolygonsWithHoles(
  rawPolygons: readonly LefPolygon[],
  purpose: 'PIN' | 'OBS',
  pinName?: string,
): ScenePolygon[] {
  if (rawPolygons.length === 0) return [];

  const byLayer = new Map<string, LefPolygon[]>();
  for (let i = 0; i < rawPolygons.length; i++) {
    const p = rawPolygons[i];
    if (p.points.length < 3) continue;
    let list = byLayer.get(p.layer);
    if (!list) {
      list = [];
      byLayer.set(p.layer, list);
    }
    list.push(p);
  }

  const result: ScenePolygon[] = [];

  for (const [layer, polys] of byLayer.entries()) {
    const layerKey = `${layer}.${purpose}`;
    const solids: Array<{
      outer: Array<[number, number]>;
      holes: Array<Array<[number, number]>>;
      bbox: BBox;
      area: number;
      absArea: number;
    }> = [];
    const explicitHoles: Array<{ pts: Array<[number, number]>; bbox: BBox }> = [];

    for (let i = 0; i < polys.length; i++) {
      const poly = polys[i];
      const pts = poly.points.map(([x, y]) => [x, y] as [number, number]);
      const bbox = pointsBBox(pts);
      const area = signedPolygonArea(pts);
      if (poly.isHole) {
        explicitHoles.push({ pts, bbox });
      } else {
        solids.push({
          outer: pts,
          holes: [],
          bbox,
          area,
          absArea: Math.abs(area),
        });
      }
    }

    // If no explicit isHole flags exist, check if any polygon is strictly contained inside a larger
    // polygon of opposite winding on the same layer/port.
    if (explicitHoles.length === 0 && solids.length > 1) {
      solids.sort((a, b) => b.absArea - a.absArea);
      const keptSolids: typeof solids = [];
      for (let i = 0; i < solids.length; i++) {
        const cand = solids[i];
        let pairedAsHole = false;
        for (let j = keptSolids.length - 1; j >= 0; j--) {
          const host = keptSolids[j];
          const oppositeWinding = cand.area * host.area < 0;
          if (
            oppositeWinding &&
            bboxContainsBBox(host.bbox, cand.bbox) &&
            pointInPolygon(cand.outer[0], host.outer)
          ) {
            host.holes.push(cand.outer);
            pairedAsHole = true;
            break;
          }
        }
        if (!pairedAsHole) {
          keptSolids.push(cand);
        }
      }
      for (const s of keptSolids) {
        result.push({
          layerKey,
          outer: s.outer,
          holes: s.holes,
          bbox: s.bbox,
          pinName,
        });
      }
      continue;
    }

    // Pair explicit isHole polygons to smallest containing solid on same layer
    for (const hole of explicitHoles) {
      let bestHost: (typeof solids)[number] | null = null;
      for (const s of solids) {
        if (bboxContainsBBox(s.bbox, hole.bbox) && pointInPolygon(hole.pts[0], s.outer)) {
          if (!bestHost || s.absArea < bestHost.absArea) {
            bestHost = s;
          }
        }
      }
      if (!bestHost && solids.length > 0) {
        bestHost = solids[solids.length - 1];
      }
      if (bestHost) {
        bestHost.holes.push(hole.pts);
      }
    }

    for (const s of solids) {
      result.push({
        layerKey,
        outer: s.outer,
        holes: s.holes,
        bbox: s.bbox,
        pinName,
      });
    }
  }

  return result;
}

function buildMacroTemplate(macro: LefMacro): MacroTemplate {
  const pins: MacroPinTemplate[] = [];
  const pinMap = new Map<string, MacroPinTemplate>();

  for (const pin of macro.pins) {
    const rects: SceneRect[] = [];
    const polygons: ScenePolygon[] = [];
    const paths: ScenePath[] = [];
    let pinBounds: BBox | null = null;

    for (const port of pin.ports) {
      for (const r of port.rects) {
        const bbox: BBox = {
          minX: Math.min(r.xl, r.xh),
          minY: Math.min(r.yl, r.yh),
          maxX: Math.max(r.xl, r.xh),
          maxY: Math.max(r.yl, r.yh),
        };
        rects.push({
          layerKey: `${r.layer}.PIN`,
          bbox,
          pinName: pin.name,
        });
        pinBounds = unionBBox(pinBounds, bbox);
      }

      const paired = pairPolygonsWithHoles(port.polygons, 'PIN', pin.name);
      for (const poly of paired) {
        polygons.push(poly);
        pinBounds = unionBBox(pinBounds, poly.bbox);
      }

      for (const path of port.paths) {
        if (path.points.length === 0) continue;
        const pts = path.points.map(([x, y]) => [x, y] as [number, number]);
        const pb = pointsBBox(pts);
        const hw = Math.max(0, path.width * 0.5);
        const bbox: BBox = {
          minX: pb.minX - hw,
          minY: pb.minY - hw,
          maxX: pb.maxX + hw,
          maxY: pb.maxY + hw,
        };
        paths.push({
          layerKey: `${path.layer}.PIN`,
          width: path.width,
          points: pts,
          bbox,
          pinName: pin.name,
        });
        pinBounds = unionBBox(pinBounds, bbox);
      }
    }

    const center: [number, number] | null = pinBounds
      ? [(pinBounds.minX + pinBounds.maxX) * 0.5, (pinBounds.minY + pinBounds.maxY) * 0.5]
      : null;

    const pinTpl: MacroPinTemplate = {
      name: pin.name,
      direction: pin.direction,
      useType: pin.useType,
      shape: pin.shape,
      rects,
      polygons,
      paths,
      center,
      bounds: pinBounds,
    };
    pins.push(pinTpl);
    pinMap.set(pin.name, pinTpl);
  }

  const obsRects: SceneRect[] = [];
  const obsPolygons: ScenePolygon[] = [];
  for (const obs of macro.obs) {
    for (const r of obs.rects) {
      obsRects.push({
        layerKey: `${r.layer}.OBS`,
        bbox: {
          minX: Math.min(r.xl, r.xh),
          minY: Math.min(r.yl, r.yh),
          maxX: Math.max(r.xl, r.xh),
          maxY: Math.max(r.yl, r.yh),
        },
      });
    }
    const paired = pairPolygonsWithHoles(obs.polygons, 'OBS');
    for (const poly of paired) {
      obsPolygons.push(poly);
    }
  }

  return {
    name: macro.name,
    className: macro.class,
    sizeX: macro.sizeX,
    sizeY: macro.sizeY,
    pins,
    pinMap,
    obsRects,
    obsPolygons,
  };
}

function translateRect(rect: SceneRect, dx: number, dy: number): SceneRect {
  return {
    layerKey: rect.layerKey,
    bbox: {
      minX: rect.bbox.minX + dx,
      minY: rect.bbox.minY + dy,
      maxX: rect.bbox.maxX + dx,
      maxY: rect.bbox.maxY + dy,
    },
    label: rect.label,
    netName: rect.netName,
    pinName: rect.pinName,
  };
}

function translatePolygon(poly: ScenePolygon, dx: number, dy: number): ScenePolygon {
  return {
    layerKey: poly.layerKey,
    outer: poly.outer.map(([x, y]) => [x + dx, y + dy]),
    holes: poly.holes.map((hole) => hole.map(([x, y]) => [x + dx, y + dy])),
    bbox: {
      minX: poly.bbox.minX + dx,
      minY: poly.bbox.minY + dy,
      maxX: poly.bbox.maxX + dx,
      maxY: poly.bbox.maxY + dy,
    },
    label: poly.label,
    netName: poly.netName,
    pinName: poly.pinName,
  };
}

function translatePath(path: ScenePath, dx: number, dy: number): ScenePath {
  return {
    layerKey: path.layerKey,
    width: path.width,
    points: path.points.map(([x, y]) => [x + dx, y + dy]),
    bbox: {
      minX: path.bbox.minX + dx,
      minY: path.bbox.minY + dy,
      maxX: path.bbox.maxX + dx,
      maxY: path.bbox.maxY + dy,
    },
    pinName: path.pinName,
  };
}

function resolveLefVia(via: LefViaDef): ResolvedViaTemplate {
  const rects: ResolvedViaRect[] = via.rects.map((r) => ({
    layer: r.layer,
    xl: Math.min(r.xl, r.xh),
    yl: Math.min(r.yl, r.yh),
    xh: Math.max(r.xl, r.xh),
    yh: Math.max(r.yl, r.yh),
  }));
  for (const poly of via.polygons) {
    if (poly.isHole || poly.points.length < 3) continue;
    const b = pointsBBox(poly.points);
    rects.push({ layer: poly.layer, xl: b.minX, yl: b.minY, xh: b.maxX, yh: b.maxY });
  }
  return { name: via.name, rects };
}

function resolveDefVia(via: DefVia, invDbu: number): ResolvedViaTemplate {
  const rects: ResolvedViaRect[] = [];
  if (via.layers.length > 0) {
    for (const layer of via.layers) {
      for (const r of layer.rects) {
        rects.push({
          layer: r.layer || layer.layerName,
          xl: Math.min(r.xl, r.xh) * invDbu,
          yl: Math.min(r.yl, r.yh) * invDbu,
          xh: Math.max(r.xl, r.xh) * invDbu,
          yh: Math.max(r.yl, r.yh) * invDbu,
        });
      }
      for (const poly of layer.polygons) {
        if (poly.points.length < 3) continue;
        const b = pointsBBox(poly.points);
        rects.push({
          layer: poly.layer || layer.layerName,
          xl: b.minX * invDbu,
          yl: b.minY * invDbu,
          xh: b.maxX * invDbu,
          yh: b.maxY * invDbu,
        });
      }
    }
  } else if (via.layerNames && via.cutSize) {
    // Generated via parameters
    const [botLayer, cutLayer, topLayer] = via.layerNames;
    const cw = via.cutSize[0] * invDbu;
    const ch = via.cutSize[1] * invDbu;
    const cols = Math.max(1, via.rowCol?.[0] ?? 1);
    const rows = Math.max(1, via.rowCol?.[1] ?? 1);
    const spX = (via.cutSpacing?.[0] ?? 0) * invDbu;
    const spY = (via.cutSpacing?.[1] ?? 0) * invDbu;
    const ox = (via.origin?.[0] ?? 0) * invDbu;
    const oy = (via.origin?.[1] ?? 0) * invDbu;

    const totalCutW = cols * cw + Math.max(0, cols - 1) * spX;
    const totalCutH = rows * ch + Math.max(0, rows - 1) * spY;
    const startX = ox - totalCutW * 0.5;
    const startY = oy - totalCutH * 0.5;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const xl = startX + c * (cw + spX);
        const yl = startY + r * (ch + spY);
        rects.push({ layer: cutLayer, xl, yl, xh: xl + cw, yh: yl + ch });
      }
    }

    const encBX = (via.enclosure?.[0] ?? 0) * invDbu;
    const encBY = (via.enclosure?.[1] ?? 0) * invDbu;
    const encTX = (via.enclosure?.[2] ?? via.enclosure?.[0] ?? 0) * invDbu;
    const encTY = (via.enclosure?.[3] ?? via.enclosure?.[1] ?? 0) * invDbu;
    const botOffX = (via.offset?.[0] ?? 0) * invDbu;
    const botOffY = (via.offset?.[1] ?? 0) * invDbu;
    const topOffX = (via.offset?.[2] ?? 0) * invDbu;
    const topOffY = (via.offset?.[3] ?? 0) * invDbu;

    rects.push({
      layer: botLayer,
      xl: startX - encBX + botOffX,
      yl: startY - encBY + botOffY,
      xh: startX + totalCutW + encBX + botOffX,
      yh: startY + totalCutH + encBY + botOffY,
    });
    rects.push({
      layer: topLayer,
      xl: startX - encTX + topOffX,
      yl: startY - encTY + topOffY,
      xh: startX + totalCutW + encTX + topOffX,
      yh: startY + totalCutH + encTY + topOffY,
    });
  }

  return { name: via.name, rects };
}

function registerLayerKeys(
  target: Record<string, LayerStyle>,
  keys: Iterable<string>,
  preset: TechPresetName,
  tech?: TechData | null,
): void {
  for (const key of keys) {
    if (!target[key]) {
      target[key] = createDefaultLayerStyle(key, preset, tech);
    }
  }
}

function buildEmptyScene(mode: ViewMode, preset: TechPresetName, tech?: TechData | null): RenderScene {
  const defaultLayerStyles: Record<string, LayerStyle> = {};
  registerLayerKeys(defaultLayerStyles, ['OUTLINE', 'LABEL'], preset, tech);
  return {
    mode,
    dbuPerMicron: tech?.dbuPerMicron ?? 1000,
    designName: mode === 'lef' ? 'LEF Library' : 'DEF Design',
    bounds: { minX: 0, minY: 0, maxX: 10, maxY: 10 },
    dieAreaPoints: [],
    dieBBox: null,
    macroPlacements: [],
    components: [],
    componentByName: new Map(),
    missingMacroCount: 0,
    unplacedComponentCount: 0,
    defPins: [],
    defPinsByNet: new Map(),
    rows: [],
    tracks: [],
    gCellGrids: [],
    blockages: [],
    regions: [],
    segments: [],
    routeRects: [],
    viaRects: [],
    specialPolygons: [],
    nets: new Map(),
    defaultLayerStyles,
    spatialGrid: new FlatSpatialGrid<SceneHitItem>(20),
    snapGrid: new FlatSpatialGrid<SnapCandidate>(20),
  };
}

function buildLefScene(
  lefs: LefData[],
  selectedSet: ReadonlySet<string> | null,
  preset: TechPresetName,
  tech?: TechData | null,
): RenderScene {
  const macroMap = new Map<string, LefMacro>();
  let dbuPerMicron = tech?.dbuPerMicron ?? 1000;
  for (const lef of lefs) {
    if (lef.units?.databaseMicrons) {
      dbuPerMicron = lef.units.databaseMicrons;
    }
    for (const macro of lef.macros) {
      macroMap.set(macro.name, macro);
    }
  }

  const macros: LefMacro[] = [];
  for (const macro of macroMap.values()) {
    if (!selectedSet || selectedSet.has(macro.name)) {
      macros.push(macro);
    }
  }

  if (macros.length === 0) {
    return buildEmptyScene('lef', preset, tech);
  }

  const macroPlacements: SceneMacroPlacement[] = [];
  const layerKeys = new Set<string>(['OUTLINE', 'LABEL']);
  let bounds: BBox | null = null;

  if (macros.length === 1) {
    const m = macros[0];
    const tpl = buildMacroTemplate(m);
    const bbox: BBox = { minX: 0, minY: 0, maxX: m.sizeX, maxY: m.sizeY };
    const pinRects = tpl.pins.flatMap((p) => p.rects);
    const pinPolygons = tpl.pins.flatMap((p) => p.polygons);
    const pinPaths = tpl.pins.flatMap((p) => p.paths);
    const obsRects = tpl.obsRects;
    const obsPolygons = tpl.obsPolygons;

    for (const r of pinRects) layerKeys.add(r.layerKey);
    for (const p of pinPolygons) layerKeys.add(p.layerKey);
    for (const p of pinPaths) layerKeys.add(p.layerKey);
    for (const r of obsRects) layerKeys.add(r.layerKey);
    for (const p of obsPolygons) layerKeys.add(p.layerKey);

    macroPlacements.push({
      id: 0,
      name: m.name,
      className: m.class,
      macro: m,
      template: tpl,
      offsetX: 0,
      offsetY: 0,
      bbox,
      labelPos: [m.sizeX * 0.5, m.sizeY],
      pinRects,
      pinPolygons,
      pinPaths,
      obsRects,
      obsPolygons,
    });
    bounds = bbox;
  } else {
    // Macro Gallery Grid: sqrt(N) columns with proportional padding
    const count = macros.length;
    const cols = Math.max(1, Math.ceil(Math.sqrt(count)));
    const rows = Math.ceil(count / cols);

    const colWidths = new Float64Array(cols);
    const rowHeights = new Float64Array(rows);
    let sumW = 0;
    let sumH = 0;

    for (let i = 0; i < count; i++) {
      const m = macros[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const w = Math.max(0.1, m.sizeX);
      const h = Math.max(0.1, m.sizeY);
      if (w > colWidths[c]) colWidths[c] = w;
      if (h > rowHeights[r]) rowHeights[r] = h;
      sumW += w;
      sumH += h;
    }

    const avgW = sumW / count;
    const avgH = sumH / count;
    const padX = Math.max(0.25, avgW * 0.35);
    const padY = Math.max(0.4, avgH * 0.45);

    const colX = new Float64Array(cols);
    let curX = 0;
    for (let c = 0; c < cols; c++) {
      colX[c] = curX;
      curX += colWidths[c] + padX;
    }

    let totalH = 0;
    for (let r = 0; r < rows; r++) {
      totalH += rowHeights[r] + (r < rows - 1 ? padY : 0);
    }

    // Row 0 placed at top (highest Y) so gallery reads left-to-right, top-to-bottom in Y-up
    const rowY = new Float64Array(rows);
    let curTop = totalH;
    for (let r = 0; r < rows; r++) {
      curTop -= rowHeights[r];
      rowY[r] = curTop;
      curTop -= padY;
    }

    for (let i = 0; i < count; i++) {
      const m = macros[i];
      const r = Math.floor(i / cols);
      const c = i % cols;
      const tpl = buildMacroTemplate(m);
      const offsetX = colX[c] + (colWidths[c] - m.sizeX) * 0.5;
      const offsetY = rowY[r] + (rowHeights[r] - m.sizeY) * 0.5;
      const bbox: BBox = {
        minX: offsetX,
        minY: offsetY,
        maxX: offsetX + m.sizeX,
        maxY: offsetY + m.sizeY,
      };

      const pinRects: SceneRect[] = [];
      const pinPolygons: ScenePolygon[] = [];
      const pinPaths: ScenePath[] = [];
      for (const pin of tpl.pins) {
        for (const rect of pin.rects) {
          const tr = translateRect(rect, offsetX, offsetY);
          pinRects.push(tr);
          layerKeys.add(tr.layerKey);
        }
        for (const poly of pin.polygons) {
          const tp = translatePolygon(poly, offsetX, offsetY);
          pinPolygons.push(tp);
          layerKeys.add(tp.layerKey);
        }
        for (const path of pin.paths) {
          const tpath = translatePath(path, offsetX, offsetY);
          pinPaths.push(tpath);
          layerKeys.add(tpath.layerKey);
        }
      }

      const obsRects = tpl.obsRects.map((rect) => {
        const tr = translateRect(rect, offsetX, offsetY);
        layerKeys.add(tr.layerKey);
        return tr;
      });
      const obsPolygons = tpl.obsPolygons.map((poly) => {
        const tp = translatePolygon(poly, offsetX, offsetY);
        layerKeys.add(tp.layerKey);
        return tp;
      });

      macroPlacements.push({
        id: i,
        name: m.name,
        className: m.class,
        macro: m,
        template: tpl,
        offsetX,
        offsetY,
        bbox,
        labelPos: [offsetX + m.sizeX * 0.5, offsetY + m.sizeY],
        pinRects,
        pinPolygons,
        pinPaths,
        obsRects,
        obsPolygons,
      });
      bounds = unionBBox(bounds, bbox);
    }
  }

  const finalBounds = bounds ?? { minX: 0, minY: 0, maxX: 10, maxY: 10 };
  const itemEstimate =
    macroPlacements.length * 8 +
    macroPlacements.reduce((acc, mp) => acc + mp.pinRects.length + mp.obsRects.length, 0);
  const cellSize = chooseOptimalCellSize(finalBounds, Math.max(16, itemEstimate));
  const spatialGrid = new FlatSpatialGrid<SceneHitItem>(cellSize);
  const snapGrid = new FlatSpatialGrid<SnapCandidate>(cellSize);

  for (let i = 0; i < macroPlacements.length; i++) {
    const mp = macroPlacements[i];
    spatialGrid.insert(mp.bbox, {
      kind: 'macro',
      id: mp.id,
      name: mp.name,
      macroName: mp.name,
      bbox: mp.bbox,
      placementIndex: i,
    });

    // Macro outline corners & box for snap
    snapGrid.insert(mp.bbox, {
      kind: 'componentBox',
      x: mp.bbox.minX,
      y: mp.bbox.minY,
      bbox: mp.bbox,
      label: mp.name,
    });

    // Pin hits & snap points
    for (const pin of mp.template.pins) {
      if (pin.center) {
        const cx = pin.center[0] + mp.offsetX;
        const cy = pin.center[1] + mp.offsetY;
        snapGrid.insert(
          { minX: cx, minY: cy, maxX: cx, maxY: cy },
          { kind: 'pinCenter', x: cx, y: cy, label: `${mp.name}/${pin.name}` },
        );
      }
      for (const rect of pin.rects) {
        const tr = translateRect(rect, mp.offsetX, mp.offsetY);
        spatialGrid.insert(tr.bbox, {
          kind: 'lefPin',
          name: pin.name,
          macroName: mp.name,
          layerKey: tr.layerKey,
          direction: pin.direction,
          useType: pin.useType,
          bbox: tr.bbox,
        });
        insertBBoxCornersSnap(snapGrid, tr.bbox, pin.name);
      }
      for (const poly of pin.polygons) {
        const tp = translatePolygon(poly, mp.offsetX, mp.offsetY);
        spatialGrid.insert(tp.bbox, {
          kind: 'lefPin',
          name: pin.name,
          macroName: mp.name,
          layerKey: tp.layerKey,
          direction: pin.direction,
          useType: pin.useType,
          bbox: tp.bbox,
        });
        for (const [vx, vy] of tp.outer) {
          snapGrid.insert({ minX: vx, minY: vy, maxX: vx, maxY: vy }, { kind: 'vertex', x: vx, y: vy, label: pin.name });
        }
      }
      for (const path of pin.paths) {
        const tpath = translatePath(path, mp.offsetX, mp.offsetY);
        spatialGrid.insert(tpath.bbox, {
          kind: 'lefPin',
          name: pin.name,
          macroName: mp.name,
          layerKey: tpath.layerKey,
          direction: pin.direction,
          useType: pin.useType,
          bbox: tpath.bbox,
        });
      }
    }

    for (const obsRect of mp.obsRects) {
      spatialGrid.insert(obsRect.bbox, {
        kind: 'lefObs',
        macroName: mp.name,
        layerKey: obsRect.layerKey,
        bbox: obsRect.bbox,
      });
    }
    for (const obsPoly of mp.obsPolygons) {
      spatialGrid.insert(obsPoly.bbox, {
        kind: 'lefObs',
        macroName: mp.name,
        layerKey: obsPoly.layerKey,
        bbox: obsPoly.bbox,
      });
    }
  }

  const defaultLayerStyles: Record<string, LayerStyle> = {};
  registerLayerKeys(defaultLayerStyles, layerKeys, preset, tech);

  return {
    mode: 'lef',
    dbuPerMicron,
    designName: macroPlacements.length === 1 ? macroPlacements[0].name : `LEF Gallery (${macroPlacements.length} macros)`,
    bounds: finalBounds,
    dieAreaPoints: [],
    dieBBox: null,
    macroPlacements,
    components: [],
    componentByName: new Map(),
    missingMacroCount: 0,
    unplacedComponentCount: 0,
    defPins: [],
    defPinsByNet: new Map(),
    rows: [],
    tracks: [],
    gCellGrids: [],
    blockages: [],
    regions: [],
    segments: [],
    routeRects: [],
    viaRects: [],
    specialPolygons: [],
    nets: new Map(),
    defaultLayerStyles,
    spatialGrid,
    snapGrid,
  };
}

function insertBBoxCornersSnap(grid: FlatSpatialGrid<SnapCandidate>, b: BBox, label?: string): void {
  const corners: Array<[number, number]> = [
    [b.minX, b.minY],
    [b.maxX, b.minY],
    [b.maxX, b.maxY],
    [b.minX, b.maxY],
  ];
  for (let i = 0; i < 4; i++) {
    const [cx, cy] = corners[i];
    grid.insert({ minX: cx, minY: cy, maxX: cx, maxY: cy }, { kind: 'vertex', x: cx, y: cy, label });
  }
}

function buildDefScene(
  lefs: LefData[],
  def: DefData,
  preset: TechPresetName,
  tech?: TechData | null,
): RenderScene {
  const dbu = def.unitsPerMicron || 1000;
  const invDbu = 1 / dbu;

  // Index LEF sites, macros, and vias
  const siteMap = new Map<string, LefSite>();
  if (tech?.sites) {
    for (const s of tech.sites) siteMap.set(s.name, s);
  }
  const macroTemplateMap = new Map<string, MacroTemplate>();
  const viaMap = new Map<string, ResolvedViaTemplate>();

  for (const lef of lefs) {
    for (const site of lef.sites) {
      siteMap.set(site.name, site);
    }
    for (const macro of lef.macros) {
      macroTemplateMap.set(macro.name, buildMacroTemplate(macro));
    }
    for (const via of lef.vias) {
      viaMap.set(via.name, resolveLefVia(via));
    }
  }
  for (const via of def.vias) {
    viaMap.set(via.name, resolveDefVia(via, invDbu));
  }

  const layerKeys = new Set<string>(['OUTLINE', 'LABEL', 'DIEAREA', 'ROWS', 'TRACKS', 'GCELL', 'BLOCKAGE', 'REGION']);
  let sceneBounds: BBox | null = null;

  // DIEAREA
  const dieAreaPoints: Array<[number, number]> = def.dieAreaPoints.map(([x, y]) => [
    x * invDbu,
    y * invDbu,
  ]);
  const dieBBox: BBox | null = dieAreaPoints.length > 0 ? pointsBBox(dieAreaPoints) : null;
  if (dieBBox) {
    sceneBounds = unionBBox(sceneBounds, dieBBox);
  }

  // ROWS
  const rows: SceneRow[] = [];
  for (const row of def.rows) {
    const x = row.x * invDbu;
    const y = row.y * invDbu;
    const stepX = row.stepX * invDbu;
    const stepY = row.stepY * invDbu;
    const orient = normalizeOrientation(row.orient);
    const site = siteMap.get(row.siteName);
    const rawSiteW = site ? site.sizeX : Math.max(0.1, stepX || 0.2);
    const rawSiteH = site ? site.sizeY : Math.max(0.5, stepY || 1.0);
    const isRotated90 = orient === 'E' || orient === 'W' || orient === 'FE' || orient === 'FW';
    const siteWidth = isRotated90 ? rawSiteH : rawSiteW;
    const siteHeight = isRotated90 ? rawSiteW : rawSiteH;

    const numX = Math.max(1, row.numX || 1);
    const numY = Math.max(1, row.numY || 1);
    const width = numX > 1 && stepX > 0 ? (numX - 1) * stepX + siteWidth : siteWidth * numX;
    const height = numY > 1 && stepY > 0 ? (numY - 1) * stepY + siteHeight : siteHeight * numY;
    const bbox: BBox = { minX: x, minY: y, maxX: x + width, maxY: y + height };
    rows.push({
      name: row.name,
      siteName: row.siteName,
      x,
      y,
      width,
      height,
      siteWidth,
      siteHeight,
      orient,
      numX,
      numY,
      stepX,
      stepY,
      bbox,
    });
    sceneBounds = unionBBox(sceneBounds, bbox);
  }

  // TRACKS & GCELLGRID
  const tracks: SceneTrack[] = def.tracks.map((t) => ({
    direction: t.direction,
    offset: t.offset * invDbu,
    num: t.num,
    step: t.step * invDbu,
    layers: t.layers,
  }));

  const gCellGrids: SceneGCellGrid[] = def.gCellGrids.map((g) => ({
    direction: g.direction,
    offset: g.offset * invDbu,
    count: g.count,
    step: g.step * invDbu,
  }));

  // BLOCKAGES & REGIONS
  const blockages: SceneBlockage[] = [];
  for (const blk of def.blockages) {
    const rects: BBox[] = blk.rects.map(([xl, yl, xh, yh]) => ({
      minX: Math.min(xl, xh) * invDbu,
      minY: Math.min(yl, yh) * invDbu,
      maxX: Math.max(xl, xh) * invDbu,
      maxY: Math.max(yl, yh) * invDbu,
    }));
    const polygons: Array<Array<[number, number]>> = blk.polygons.map((poly) =>
      poly.map(([px, py]) => [px * invDbu, py * invDbu]),
    );
    let bbox: BBox | null = null;
    for (const r of rects) bbox = unionBBox(bbox, r);
    for (const p of polygons) {
      if (p.length > 0) bbox = unionBBox(bbox, pointsBBox(p));
    }
    if (!bbox) continue;
    blockages.push({
      kind: blk.kind,
      layer: blk.layer,
      component: blk.component,
      soft: blk.soft,
      partial: blk.partial,
      rects,
      polygons,
      bbox,
    });
    sceneBounds = unionBBox(sceneBounds, bbox);
  }

  const regions: SceneRegion[] = [];
  for (const reg of def.regions) {
    const rects: BBox[] = reg.rects.map(([xl, yl, xh, yh]) => ({
      minX: Math.min(xl, xh) * invDbu,
      minY: Math.min(yl, yh) * invDbu,
      maxX: Math.max(xl, xh) * invDbu,
      maxY: Math.max(yl, yh) * invDbu,
    }));
    let bbox: BBox | null = null;
    for (const r of rects) bbox = unionBBox(bbox, r);
    if (!bbox) continue;
    regions.push({
      name: reg.name,
      regionType: reg.regionType,
      rects,
      bbox,
    });
    sceneBounds = unionBBox(sceneBounds, bbox);
  }

  // COMPONENTS
  const components: SceneComponent[] = [];
  const componentByName = new Map<string, SceneComponent>();
  let missingMacroCount = 0;
  let unplacedComponentCount = 0;

  for (let i = 0; i < def.components.length; i++) {
    const comp = def.components[i];
    const tpl = macroTemplateMap.get(comp.macroName) ?? null;
    const isMissing = tpl === null;
    if (isMissing) missingMacroCount++;

    const placement = comp.placement;
    const placementType = placement?.placementType ?? 'UNPLACED';
    if (!placement || placementType === 'UNPLACED') {
      unplacedComponentCount++;
      const sc: SceneComponent = {
        id: i,
        name: comp.name,
        macroName: comp.macroName,
        template: tpl,
        x: 0,
        y: 0,
        orientation: 'N',
        placementType: 'UNPLACED',
        bbox: { minX: 0, minY: 0, maxX: 0, maxY: 0 },
        isMissing,
        region: comp.region,
      };
      components.push(sc);
      componentByName.set(comp.name, sc);
      continue;
    }

    const x = placement.x * invDbu;
    const y = placement.y * invDbu;
    const orientation = normalizeOrientation(placement.orientation);
    const size: [number, number] = tpl ? [tpl.sizeX, tpl.sizeY] : [1, 1];
    const bbox = transformMacroBBox(size, [x, y], orientation);

    if (tpl) {
      for (const pin of tpl.pins) {
        for (const r of pin.rects) layerKeys.add(r.layerKey);
        for (const p of pin.polygons) layerKeys.add(p.layerKey);
        for (const pa of pin.paths) layerKeys.add(pa.layerKey);
      }
      for (const r of tpl.obsRects) layerKeys.add(r.layerKey);
      for (const p of tpl.obsPolygons) layerKeys.add(p.layerKey);
    }

    const sc: SceneComponent = {
      id: i,
      name: comp.name,
      macroName: comp.macroName,
      template: tpl,
      x,
      y,
      orientation,
      placementType,
      bbox,
      isMissing,
      region: comp.region,
    };
    components.push(sc);
    componentByName.set(comp.name, sc);
    sceneBounds = unionBBox(sceneBounds, bbox);
  }

  // DEF PINS
  const defPins: SceneDefPin[] = [];
  const defPinsByNet = new Map<string, SceneDefPin[]>();

  const transformDefRect = (
    r: DefRect,
    pos: [number, number],
    orient: DefOrientation,
    pinName: string,
    netName: string,
  ): SceneRect => {
    const layerKey = `${r.layer}.PIN`;
    layerKeys.add(layerKey);
    return {
      layerKey,
      bbox: transformPinLocalRect(
        r.xl * invDbu,
        r.yl * invDbu,
        r.xh * invDbu,
        r.yh * invDbu,
        pos,
        orient,
      ),
      pinName,
      netName,
    };
  };

  const transformDefPolygon = (
    poly: DefPolygon,
    pos: [number, number],
    orient: DefOrientation,
    pinName: string,
    netName: string,
  ): ScenePolygon | null => {
    if (poly.points.length < 3 || !poly.layer) return null;
    const layerKey = `${poly.layer}.PIN`;
    layerKeys.add(layerKey);
    const outer = poly.points.map(([px, py]) =>
      transformPinLocalPoint([px * invDbu, py * invDbu], pos, orient),
    );
    return {
      layerKey,
      outer,
      holes: [],
      bbox: pointsBBox(outer),
      pinName,
      netName,
    };
  };

  for (const pin of def.pins) {
    const px = pin.x * invDbu;
    const py = pin.y * invDbu;
    const orient = normalizeOrientation(pin.orient);
    const rects: SceneRect[] = [];
    const polygons: ScenePolygon[] = [];
    let pinBBox: BBox | null = null;

    for (const r of pin.rects) {
      const sr = transformDefRect(r, [px, py], orient, pin.name, pin.net);
      rects.push(sr);
      pinBBox = unionBBox(pinBBox, sr.bbox);
    }
    for (const p of pin.polygons) {
      const sp = transformDefPolygon(p, [px, py], orient, pin.name, pin.net);
      if (sp) {
        polygons.push(sp);
        pinBBox = unionBBox(pinBBox, sp.bbox);
      }
    }
    for (const port of pin.ports) {
      const portPos: [number, number] = port.placement
        ? [port.placement.x * invDbu, port.placement.y * invDbu]
        : [px, py];
      const portOrient = port.placement
        ? normalizeOrientation(port.placement.orientation)
        : orient;
      for (const r of port.rects) {
        const sr = transformDefRect(r, portPos, portOrient, pin.name, pin.net);
        rects.push(sr);
        pinBBox = unionBBox(pinBBox, sr.bbox);
      }
      for (const p of port.polygons) {
        const sp = transformDefPolygon(p, portPos, portOrient, pin.name, pin.net);
        if (sp) {
          polygons.push(sp);
          pinBBox = unionBBox(pinBBox, sp.bbox);
        }
      }
    }

    if (!pinBBox) {
      pinBBox = { minX: px - 0.1, minY: py - 0.1, maxX: px + 0.1, maxY: py + 0.1 };
    }

    const center: [number, number] = [
      (pinBBox.minX + pinBBox.maxX) * 0.5,
      (pinBBox.minY + pinBBox.maxY) * 0.5,
    ];

    const scenePin: SceneDefPin = {
      name: pin.name,
      netName: pin.net,
      useType: pin.useType,
      direction: pin.direction,
      status: pin.status,
      x: px,
      y: py,
      orientation: orient,
      rects,
      polygons,
      bbox: pinBBox,
      center,
    };
    defPins.push(scenePin);
    if (pin.net) {
      let netPins = defPinsByNet.get(pin.net);
      if (!netPins) {
        netPins = [];
        defPinsByNet.set(pin.net, netPins);
      }
      netPins.push(scenePin);
    }
    sceneBounds = unionBBox(sceneBounds, pinBBox);
  }

  // ROUTES, SPECIALNETS, VIAS
  const segments: SceneSegment[] = [];
  const routeRects: SceneRect[] = [];
  const viaRects: SceneRect[] = [];
  const viaHitInfos: Array<{ viaName: string; netName: string; isSpecial: boolean; rectIndex: number }> = [];
  const specialPolygons: ScenePolygon[] = [];
  const nets = new Map<string, SceneNet>();

  const ingestRoutes = (routes: readonly DefRoute[], netName: string, isSpecial: boolean): void => {
    const purpose = isSpecial ? 'SPECIAL' : 'ROUTE';
    for (const route of routes) {
      const layerKey = `${route.layer}.${purpose}`;
      layerKeys.add(layerKey);
      const width = Math.max(0, route.width * invDbu);
      const halfW = width * 0.5;

      // Segments
      const pts = route.points;
      if (pts.length === 1) {
        const px = pts[0].x * invDbu;
        const py = pts[0].y * invDbu;
        const ext = pts[0].ext !== undefined ? pts[0].ext * invDbu : Math.max(halfW, 0.05);
        const rBBox: BBox = { minX: px - ext, minY: py - ext, maxX: px + ext, maxY: py + ext };
        routeRects.push({ layerKey, bbox: rBBox, netName });
        sceneBounds = unionBBox(sceneBounds, rBBox);
      } else {
        for (let i = 0; i < pts.length - 1; i++) {
          const p1 = pts[i];
          const p2 = pts[i + 1];
          const x1 = p1.x * invDbu;
          const y1 = p1.y * invDbu;
          const x2 = p2.x * invDbu;
          const y2 = p2.y * invDbu;
          const ext1 = p1.ext !== undefined ? p1.ext * invDbu : undefined;
          const ext2 = p2.ext !== undefined ? p2.ext * invDbu : undefined;
          const pad = Math.max(halfW, ext1 ?? 0, ext2 ?? 0);
          const segBBox: BBox = {
            minX: Math.min(x1, x2) - pad,
            minY: Math.min(y1, y2) - pad,
            maxX: Math.max(x1, x2) + pad,
            maxY: Math.max(y1, y2) + pad,
          };
          segments.push({
            layerKey,
            x1,
            y1,
            x2,
            y2,
            width,
            ext1,
            ext2,
            bbox: segBBox,
            netName,
            isSpecial,
            shape: route.shape,
            routingType: route.routingType,
          });
          sceneBounds = unionBBox(sceneBounds, segBBox);
        }
      }

      // Route RECT patches
      for (const r of route.rects) {
        const rBBox: BBox = {
          minX: Math.min(r.xl, r.xh) * invDbu,
          minY: Math.min(r.yl, r.yh) * invDbu,
          maxX: Math.max(r.xl, r.xh) * invDbu,
          maxY: Math.max(r.yl, r.yh) * invDbu,
        };
        routeRects.push({ layerKey, bbox: rBBox, netName });
        sceneBounds = unionBBox(sceneBounds, rBBox);
      }

      // Route VIAs
      for (const via of route.vias) {
        const vx = via.x * invDbu;
        const vy = via.y * invDbu;
        const orient = normalizeOrientation(via.orient);
        const tpl = viaMap.get(via.viaName);
        const nx = Math.max(1, via.numX ?? 1);
        const ny = Math.max(1, via.numY ?? 1);
        const sx = (via.stepX ?? 0) * invDbu;
        const sy = (via.stepY ?? 0) * invDbu;

        // Avoid exploding huge via arrays in pathological files
        const totalInstances = nx * ny;
        const stepIx = totalInstances > 4096 ? Math.ceil(nx / 64) : 1;
        const stepIy = totalInstances > 4096 ? Math.ceil(ny / 64) : 1;

        for (let ix = 0; ix < nx; ix += stepIx) {
          for (let iy = 0; iy < ny; iy += stepIy) {
            const cx = vx + ix * sx;
            const cy = vy + iy * sy;
            if (tpl && tpl.rects.length > 0) {
              for (const vr of tpl.rects) {
                const vLayerKey = `${vr.layer}.VIA`;
                layerKeys.add(vLayerKey);
                const vBBox = transformPinLocalRect(vr.xl, vr.yl, vr.xh, vr.yh, [cx, cy], orient);
                const rectIndex = viaRects.length;
                viaRects.push({ layerKey: vLayerKey, bbox: vBBox, netName, label: via.viaName });
                viaHitInfos.push({ viaName: via.viaName, netName, isSpecial, rectIndex });
                sceneBounds = unionBBox(sceneBounds, vBBox);
              }
            } else {
              const fallbackLayerKey = `${route.layer}.VIA`;
              layerKeys.add(fallbackLayerKey);
              const r = Math.max(halfW, 0.05);
              const vBBox: BBox = { minX: cx - r, minY: cy - r, maxX: cx + r, maxY: cy + r };
              const rectIndex = viaRects.length;
              viaRects.push({ layerKey: fallbackLayerKey, bbox: vBBox, netName, label: via.viaName });
              viaHitInfos.push({ viaName: via.viaName, netName, isSpecial, rectIndex });
              sceneBounds = unionBBox(sceneBounds, vBBox);
            }
          }
        }
      }
    }
  };

  for (const snet of def.specialNets) {
    ingestRoutes(snet.routes, snet.name, true);
    for (const r of snet.rects) {
      const layerKey = `${r.layer}.SPECIAL`;
      layerKeys.add(layerKey);
      const rBBox: BBox = {
        minX: Math.min(r.xl, r.xh) * invDbu,
        minY: Math.min(r.yl, r.yh) * invDbu,
        maxX: Math.max(r.xl, r.xh) * invDbu,
        maxY: Math.max(r.yl, r.yh) * invDbu,
      };
      routeRects.push({ layerKey, bbox: rBBox, netName: snet.name });
      sceneBounds = unionBBox(sceneBounds, rBBox);
    }
    for (const p of snet.polygons) {
      if (p.points.length < 3 || !p.layer) continue;
      const layerKey = `${p.layer}.SPECIAL`;
      layerKeys.add(layerKey);
      const outer = p.points.map(([px, py]) => [px * invDbu, py * invDbu] as [number, number]);
      const pBBox = pointsBBox(outer);
      specialPolygons.push({ layerKey, outer, holes: [], bbox: pBBox, netName: snet.name });
      sceneBounds = unionBBox(sceneBounds, pBBox);
    }
  }

  for (const net of def.nets) {
    nets.set(net.name, {
      name: net.name,
      useType: net.useType,
      connections: net.connections,
    });
    ingestRoutes(net.routes, net.name, false);
  }

  const finalBounds = sceneBounds ?? { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  const totalItems =
    components.length +
    defPins.length +
    segments.length +
    routeRects.length +
    viaRects.length +
    blockages.length +
    regions.length;
  const cellSize = chooseOptimalCellSize(finalBounds, Math.max(16, totalItems));

  const spatialGrid = new FlatSpatialGrid<SceneHitItem>(cellSize);
  const snapGrid = new FlatSpatialGrid<SnapCandidate>(cellSize);

  // Populate spatialGrid & snapGrid
  for (let i = 0; i < regions.length; i++) {
    const reg = regions[i];
    spatialGrid.insert(reg.bbox, {
      kind: 'region',
      name: reg.name,
      regionType: reg.regionType,
      bbox: reg.bbox,
      regionIndex: i,
    });
  }

  for (let i = 0; i < blockages.length; i++) {
    const blk = blockages[i];
    spatialGrid.insert(blk.bbox, {
      kind: 'blockage',
      blockageKind: blk.kind,
      layer: blk.layer,
      bbox: blk.bbox,
      blockageIndex: i,
    });
  }

  for (let i = 0; i < components.length; i++) {
    const comp = components[i];
    if (comp.placementType === 'UNPLACED') continue;
    spatialGrid.insert(comp.bbox, {
      kind: 'component',
      id: comp.id,
      name: comp.name,
      macroName: comp.macroName,
      bbox: comp.bbox,
      componentIndex: i,
    });
    snapGrid.insert(comp.bbox, {
      kind: 'componentBox',
      x: comp.bbox.minX,
      y: comp.bbox.minY,
      bbox: comp.bbox,
      label: comp.name,
    });
  }

  for (let i = 0; i < defPins.length; i++) {
    const pin = defPins[i];
    spatialGrid.insert(pin.bbox, {
      kind: 'defPin',
      name: pin.name,
      netName: pin.netName,
      direction: pin.direction,
      useType: pin.useType,
      layerKey: pin.rects[0]?.layerKey ?? pin.polygons[0]?.layerKey,
      bbox: pin.bbox,
      pinIndex: i,
    });
    const [cx, cy] = pin.center;
    snapGrid.insert(
      { minX: cx, minY: cy, maxX: cx, maxY: cy },
      { kind: 'pinCenter', x: cx, y: cy, label: pin.name },
    );
    insertBBoxCornersSnap(snapGrid, pin.bbox, pin.name);
  }

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    spatialGrid.insert(seg.bbox, {
      kind: 'segment',
      netName: seg.netName ?? '',
      layerKey: seg.layerKey,
      isSpecial: seg.isSpecial,
      x1: seg.x1,
      y1: seg.y1,
      x2: seg.x2,
      y2: seg.y2,
      width: seg.width,
      bbox: seg.bbox,
      segmentIndex: i,
    });
    snapGrid.insert(
      { minX: seg.x1, minY: seg.y1, maxX: seg.x1, maxY: seg.y1 },
      { kind: 'vertex', x: seg.x1, y: seg.y1, label: seg.netName },
    );
    snapGrid.insert(
      { minX: seg.x2, minY: seg.y2, maxX: seg.x2, maxY: seg.y2 },
      { kind: 'vertex', x: seg.x2, y: seg.y2, label: seg.netName },
    );
    snapGrid.insert(seg.bbox, {
      kind: 'edgeSegment',
      x: seg.x1,
      y: seg.y1,
      x2: seg.x2,
      y2: seg.y2,
      label: seg.netName,
    });
  }

  for (let i = 0; i < routeRects.length; i++) {
    const rr = routeRects[i];
    spatialGrid.insert(rr.bbox, {
      kind: 'routeRect',
      netName: rr.netName ?? '',
      layerKey: rr.layerKey,
      isSpecial: rr.layerKey.endsWith('.SPECIAL'),
      bbox: rr.bbox,
      rectIndex: i,
    });
  }

  for (let i = 0; i < viaHitInfos.length; i++) {
    const info = viaHitInfos[i];
    const vr = viaRects[info.rectIndex];
    spatialGrid.insert(vr.bbox, {
      kind: 'via',
      viaName: info.viaName,
      netName: info.netName,
      layerKey: vr.layerKey,
      isSpecial: info.isSpecial,
      bbox: vr.bbox,
      rectIndex: info.rectIndex,
    });
    const cx = (vr.bbox.minX + vr.bbox.maxX) * 0.5;
    const cy = (vr.bbox.minY + vr.bbox.maxY) * 0.5;
    snapGrid.insert(
      { minX: cx, minY: cy, maxX: cx, maxY: cy },
      { kind: 'vertex', x: cx, y: cy, label: info.viaName },
    );
  }

  const defaultLayerStyles: Record<string, LayerStyle> = {};
  registerLayerKeys(defaultLayerStyles, layerKeys, preset, tech);

  return {
    mode: 'def',
    dbuPerMicron: dbu,
    designName: def.designName || 'DEF Design',
    bounds: finalBounds,
    dieAreaPoints,
    dieBBox,
    macroPlacements: [],
    components,
    componentByName,
    missingMacroCount,
    unplacedComponentCount,
    defPins,
    defPinsByNet,
    rows,
    tracks,
    gCellGrids,
    blockages,
    regions,
    segments,
    routeRects,
    viaRects,
    specialPolygons,
    nets,
    defaultLayerStyles,
    spatialGrid,
    snapGrid,
  };
}

/**
 * Helper to transform a component's LEF macro pin center into world coordinates.
 */
export function getComponentPinWorldCenter(
  comp: SceneComponent,
  pinName: string,
): [number, number] | null {
  if (!comp.template || comp.placementType === 'UNPLACED') return null;
  const pin = comp.template.pinMap.get(pinName);
  if (!pin || !pin.center) return null;
  return transformMacroPoint(
    pin.center,
    [comp.x, comp.y],
    comp.orientation,
    [comp.template.sizeX, comp.template.sizeY],
  );
}

/**
 * Build an immutable `RenderScene` in world microns from parsed LEF/DEF/Tech data.
 */
export function buildRenderScene(input: BuildSceneInput): RenderScene {
  const lefs = input.lefFiles.map(unwrapLef);
  const preset: TechPresetName = input.preset ?? 'auto';
  const selectedSet = toSelectedSet(input.selectedCells);

  if (input.mode === 'lef') {
    return buildLefScene(lefs, selectedSet, preset, input.tech);
  }

  const def = unwrapDef(input.def);
  if (!def) {
    if (lefs.length > 0 && lefs.some((l) => l.macros.length > 0)) {
      // Fallback if DEF not loaded yet
      return buildEmptyScene('def', preset, input.tech);
    }
    return buildEmptyScene('def', preset, input.tech);
  }

  return buildDefScene(lefs, def, preset, input.tech);
}
