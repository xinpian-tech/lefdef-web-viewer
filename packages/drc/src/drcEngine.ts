// SPDX-License-Identifier: MIT

import {
  FlatSpatialGrid,
  bboxIntersects,
  bboxStrictlyOverlaps,
  chooseOptimalCellSize,
  normalizeOrientation,
  rectInsideDieArea,
  transformMacroBBox,
  transformPinLocalPoint,
  transformPinLocalRect,
  unionBBox,
  type BBox,
  type DefData,
  type DefNonDefaultRule,
  type DefOrientation,
  type DefRoute,
  type DefVia,
  type DrcRuleType,
  type DrcViolation,
  type LefData,
  type LefMacro,
  type LefViaDef,
  type TechData,
  type TechLayerRule,
} from '@lefdef/core';
import { buildRuleDeck, resolveLayerRule } from './ruleDeck';

export interface RunDrcOptions {
  lefFiles: LefData[];
  def?: DefData | null;
  tech?: TechData | null;
  ruleOverrides?: Record<string, Partial<TechLayerRule>>;
  enabledRules?: Partial<Record<DrcRuleType, boolean>>;
  useFallbackRules?: boolean;
  maxViolations?: number;
}

interface LayerBox {
  id: string;
  layer: string;
  net: string | null;
  bbox: BBox;
  width: number;
  checkWidth: boolean;
  objectLabel: string;
}

interface PlacedComponentEntry {
  name: string;
  macroName: string;
  bbox: BBox;
}

const EPS = 1e-6;
const GRID_TOL = 1e-5;

function isRuleEnabled(
  enabledRules: Partial<Record<DrcRuleType, boolean>> | undefined,
  rule: DrcRuleType,
): boolean {
  return enabledRules?.[rule] !== false;
}

function normalizeBBox(minX: number, minY: number, maxX: number, maxY: number): BBox {
  return {
    minX: Math.min(minX, maxX),
    minY: Math.min(minY, maxY),
    maxX: Math.max(minX, maxX),
    maxY: Math.max(minY, maxY),
  };
}

function polygonBBox(points: ReadonlyArray<readonly [number, number]>): BBox | null {
  if (points.length === 0) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

function isOnManufacturingGrid(value: number, grid: number, tol = GRID_TOL): boolean {
  if (grid <= 0) return true;
  const residual = Math.abs(value / grid - Math.round(value / grid)) * grid;
  return residual <= tol;
}

/**
 * Compute exact union area of a set of axis-aligned bounding boxes via 1D X-slab sweep.
 * Stops early if `earlyStopThreshold` is reached to keep large power grids fast.
 */
function computeRectanglesUnionArea(boxes: readonly BBox[], earlyStopThreshold?: number): number {
  if (boxes.length === 0) return 0;
  if (boxes.length === 1) {
    return (boxes[0].maxX - boxes[0].minX) * (boxes[0].maxY - boxes[0].minY);
  }
  if (boxes.length === 2) {
    const a = boxes[0];
    const b = boxes[1];
    const areaA = (a.maxX - a.minX) * (a.maxY - a.minY);
    const areaB = (b.maxX - b.minX) * (b.maxY - b.minY);
    const ix = Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX));
    const iy = Math.max(0, Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY));
    return areaA + areaB - ix * iy;
  }

  const xsSet = new Set<number>();
  for (let i = 0; i < boxes.length; i++) {
    xsSet.add(boxes[i].minX);
    xsSet.add(boxes[i].maxX);
  }
  const xs = Array.from(xsSet).sort((a, b) => a - b);

  let totalArea = 0;
  const intervals: Array<[number, number]> = [];

  for (let i = 0; i < xs.length - 1; i++) {
    const x0 = xs[i];
    const x1 = xs[i + 1];
    const dx = x1 - x0;
    if (dx <= 1e-12) continue;

    intervals.length = 0;
    for (let j = 0; j < boxes.length; j++) {
      const b = boxes[j];
      if (b.minX <= x0 + 1e-12 && b.maxX >= x1 - 1e-12 && b.maxY > b.minY) {
        intervals.push([b.minY, b.maxY]);
      }
    }
    if (intervals.length === 0) continue;

    intervals.sort((a, b) => a[0] - b[0]);
    let coveredY = 0;
    let curStart = intervals[0][0];
    let curEnd = intervals[0][1];
    for (let k = 1; k < intervals.length; k++) {
      const [y0, y1] = intervals[k];
      if (y0 <= curEnd) {
        if (y1 > curEnd) curEnd = y1;
      } else {
        coveredY += curEnd - curStart;
        curStart = y0;
        curEnd = y1;
      }
    }
    coveredY += curEnd - curStart;
    totalArea += dx * coveredY;

    if (earlyStopThreshold !== undefined && totalArea >= earlyStopThreshold) {
      return totalArea;
    }
  }

  return totalArea;
}

class DisjointSet {
  private readonly parent: Int32Array;

  constructor(n: number) {
    this.parent = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      this.parent[i] = i;
    }
  }

  find(x: number): number {
    let root = x;
    while (this.parent[root] !== root) {
      root = this.parent[root];
    }
    let cur = x;
    while (cur !== root) {
      const next = this.parent[cur];
      this.parent[cur] = root;
      cur = next;
    }
    return root;
  }

  union(a: number, b: number): void {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) {
      this.parent[rb] = ra;
    }
  }
}

function resolveRouteWidthMicrons(
  route: DefRoute,
  dbu: number,
  rule: TechLayerRule | undefined,
  ndr: DefNonDefaultRule | undefined,
): number {
  if (route.width > 0) {
    return route.width / dbu;
  }
  if (ndr) {
    const upperLayer = route.layer.toUpperCase();
    const ndrLayer = ndr.layers.find((l) => l.name.toUpperCase() === upperLayer);
    if (ndrLayer && ndrLayer.width > 0) {
      return ndrLayer.width / dbu;
    }
  }
  if (rule?.width && rule.width > 0) {
    return rule.width;
  }
  if (rule?.minWidth && rule.minWidth > 0) {
    return rule.minWidth;
  }
  return 0.1;
}

function expandSegmentBBox(
  p1: { x: number; y: number; ext?: number },
  p2: { x: number; y: number; ext?: number },
  halfWidth: number,
  dbu: number,
): BBox {
  const x1 = p1.x / dbu;
  const y1 = p1.y / dbu;
  const x2 = p2.x / dbu;
  const y2 = p2.y / dbu;
  const ext1 = p1.ext !== undefined ? p1.ext / dbu : halfWidth;
  const ext2 = p2.ext !== undefined ? p2.ext / dbu : halfWidth;

  if (Math.abs(y2 - y1) <= 1e-9) {
    // Horizontal segment
    const leftExt = x1 <= x2 ? ext1 : ext2;
    const rightExt = x1 >= x2 ? ext1 : ext2;
    return {
      minX: Math.min(x1, x2) - leftExt,
      maxX: Math.max(x1, x2) + rightExt,
      minY: Math.min(y1, y2) - halfWidth,
      maxY: Math.max(y1, y2) + halfWidth,
    };
  }
  if (Math.abs(x2 - x1) <= 1e-9) {
    // Vertical segment
    const botExt = y1 <= y2 ? ext1 : ext2;
    const topExt = y1 >= y2 ? ext1 : ext2;
    return {
      minX: Math.min(x1, x2) - halfWidth,
      maxX: Math.max(x1, x2) + halfWidth,
      minY: Math.min(y1, y2) - botExt,
      maxY: Math.max(y1, y2) + topExt,
    };
  }
  // Diagonal segment fallback
  return {
    minX: Math.min(x1, x2) - halfWidth,
    maxX: Math.max(x1, x2) + halfWidth,
    minY: Math.min(y1, y2) - halfWidth,
    maxY: Math.max(y1, y2) + halfWidth,
  };
}

function getBoxGapAndViolationBBox(a: BBox, b: BBox): { gap: number; bbox: BBox } {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX);
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY);
  const gap = Math.hypot(dx, dy);

  const minX = dx > 0 ? Math.min(a.maxX, b.maxX) : Math.max(a.minX, b.minX);
  const maxX = dx > 0 ? Math.max(a.minX, b.minX) : Math.min(a.maxX, b.maxX);
  const minY = dy > 0 ? Math.min(a.maxY, b.maxY) : Math.max(a.minY, b.minY);
  const maxY = dy > 0 ? Math.max(a.minY, b.minY) : Math.min(a.maxY, b.maxY);

  return {
    gap,
    bbox: normalizeBBox(minX, minY, maxX, maxY),
  };
}

/**
 * Run geometric and rule-based DRC checks across a DEF design and LEF/Tech rule deck.
 */
export function runDrc(options: RunDrcOptions): DrcViolation[] {
  const {
    lefFiles,
    def,
    tech,
    ruleOverrides,
    enabledRules,
    useFallbackRules = false,
    maxViolations = 5000,
  } = options;

  if (!def || maxViolations <= 0) {
    return [];
  }

  const dbu = def.unitsPerMicron > 0 ? def.unitsPerMicron : tech?.dbuPerMicron || lefFiles[0]?.units.databaseMicrons || 1000;
  const ruleDeck = buildRuleDeck(lefFiles, tech, ruleOverrides, useFallbackRules);

  const violations: DrcViolation[] = [];
  let violationSeq = 0;

  const pushViolation = (v: Omit<DrcViolation, 'id'>): boolean => {
    if (violations.length >= maxViolations) return false;
    violationSeq += 1;
    violations.push({
      id: `drc-${violationSeq}`,
      ...v,
    });
    return violations.length < maxViolations;
  };

  // Index LEF macros, LEF vias, DEF vias, and NDRs
  const macroMap = new Map<string, LefMacro>();
  const lefViaMap = new Map<string, LefViaDef>();
  for (const lef of lefFiles) {
    for (const macro of lef.macros) {
      if (!macroMap.has(macro.name)) macroMap.set(macro.name, macro);
    }
    for (const via of lef.vias) {
      if (!lefViaMap.has(via.name)) lefViaMap.set(via.name, via);
    }
  }

  const defViaMap = new Map<string, DefVia>();
  for (const via of def.vias) {
    defViaMap.set(via.name, via);
  }

  const ndrMap = new Map<string, DefNonDefaultRule>();
  for (const ndr of def.nonDefaultRules) {
    ndrMap.set(ndr.name, ndr);
  }

  // Die area polygon in microns
  const diePointsMicrons: Array<[number, number]> = def.dieAreaPoints.map(([x, y]) => [
    x / dbu,
    y / dbu,
  ]);

  // Manufacturing grid in microns
  const manufacturingGrid =
    tech?.manufacturingGrid ??
    lefFiles.find((l) => l.manufacturingGrid !== undefined)?.manufacturingGrid;

  // --------------------------------------------------------------------------
  // 1. Component checks: MISSING_MACRO, UNPLACED_COMPONENT, OFF_GRID, OUT_OF_DIE, COMPONENT_OVERLAP
  // --------------------------------------------------------------------------
  const placedComponents: PlacedComponentEntry[] = [];

  for (const comp of def.components) {
    const macro = macroMap.get(comp.macroName);
    const placement = comp.placement;
    const isPlaced = Boolean(placement && placement.placementType !== 'UNPLACED');
    const px = placement ? placement.x / dbu : 0;
    const py = placement ? placement.y / dbu : 0;
    const orient: DefOrientation = normalizeOrientation(placement?.orientation);
    const size: [number, number] = macro ? [macro.sizeX, macro.sizeY] : [1, 1];
    const compBBox = isPlaced
      ? transformMacroBBox(size, [px, py], orient)
      : { minX: 0, minY: 0, maxX: 0, maxY: 0 };

    if (!macro && isRuleEnabled(enabledRules, 'MISSING_MACRO')) {
      if (
        !pushViolation({
          rule: 'MISSING_MACRO',
          severity: 'error',
          message: `Component "${comp.name}" references missing LEF macro "${comp.macroName}"`,
          bbox: compBBox,
          objects: [comp.name, comp.macroName],
        })
      ) {
        return violations;
      }
    }

    if (!isPlaced) {
      if (isRuleEnabled(enabledRules, 'UNPLACED_COMPONENT')) {
        if (
          !pushViolation({
            rule: 'UNPLACED_COMPONENT',
            severity: 'warning',
            message: `Component "${comp.name}" (${comp.macroName}) is UNPLACED`,
            bbox: compBBox,
            objects: [comp.name],
          })
        ) {
          return violations;
        }
      }
      continue;
    }

    if (
      manufacturingGrid !== undefined &&
      manufacturingGrid > 0 &&
      isRuleEnabled(enabledRules, 'OFF_GRID')
    ) {
      if (
        !isOnManufacturingGrid(px, manufacturingGrid) ||
        !isOnManufacturingGrid(py, manufacturingGrid)
      ) {
        if (
          !pushViolation({
            rule: 'OFF_GRID',
            severity: 'error',
            message: `Component "${comp.name}" placement (${px.toFixed(4)}, ${py.toFixed(4)}) is off manufacturing grid ${manufacturingGrid}`,
            bbox: compBBox,
            required: manufacturingGrid,
            objects: [comp.name],
          })
        ) {
          return violations;
        }
      }
    }

    if (diePointsMicrons.length > 0 && isRuleEnabled(enabledRules, 'OUT_OF_DIE')) {
      if (!rectInsideDieArea(compBBox, diePointsMicrons)) {
        if (
          !pushViolation({
            rule: 'OUT_OF_DIE',
            severity: 'error',
            message: `Component "${comp.name}" extends outside DIEAREA`,
            bbox: compBBox,
            objects: [comp.name],
          })
        ) {
          return violations;
        }
      }
    }

    if (placement!.placementType !== 'COVER') {
      placedComponents.push({
        name: comp.name,
        macroName: comp.macroName,
        bbox: compBBox,
      });
    }
  }

  if (isRuleEnabled(enabledRules, 'COMPONENT_OVERLAP') && placedComponents.length > 1) {
    let compBounds: BBox | null = null;
    for (let i = 0; i < placedComponents.length; i++) {
      compBounds = unionBBox(compBounds, placedComponents[i].bbox);
    }
    const compGrid = new FlatSpatialGrid<number>(
      chooseOptimalCellSize(compBounds, placedComponents.length),
    );
    for (let i = 0; i < placedComponents.length; i++) {
      compGrid.insert(placedComponents[i].bbox, i);
    }

    for (let i = 0; i < placedComponents.length; i++) {
      if (violations.length >= maxViolations) return violations;
      const a = placedComponents[i];
      compGrid.queryBBoxForEach(a.bbox, (j) => {
        if (j <= i || violations.length >= maxViolations) return;
        const b = placedComponents[j];
        if (bboxStrictlyOverlaps(a.bbox, b.bbox, 1e-5)) {
          const overlapBBox: BBox = {
            minX: Math.max(a.bbox.minX, b.bbox.minX),
            minY: Math.max(a.bbox.minY, b.bbox.minY),
            maxX: Math.min(a.bbox.maxX, b.bbox.maxX),
            maxY: Math.min(a.bbox.maxY, b.bbox.maxY),
          };
          pushViolation({
            rule: 'COMPONENT_OVERLAP',
            severity: 'error',
            message: `Components "${a.name}" and "${b.name}" overlap`,
            bbox: overlapBBox,
            objects: [a.name, b.name],
          });
        }
      });
    }
  }

  // --------------------------------------------------------------------------
  // 2. Collect world-micron layer boxes from routes, specialNets, pins, vias
  // --------------------------------------------------------------------------
  const boxesByLayer = new Map<string, LayerBox[]>();
  let boxSeq = 0;

  const addLayerBox = (
    layer: string,
    net: string | null,
    bbox: BBox,
    width: number,
    checkWidth: boolean,
    objectLabel: string,
  ): void => {
    const normalized = normalizeBBox(bbox.minX, bbox.minY, bbox.maxX, bbox.maxY);
    if (normalized.maxX - normalized.minX <= 1e-12 && normalized.maxY - normalized.minY <= 1e-12) {
      return;
    }
    boxSeq += 1;
    const list = boxesByLayer.get(layer) ?? [];
    list.push({
      id: `box-${boxSeq}`,
      layer,
      net,
      bbox: normalized,
      width,
      checkWidth,
      objectLabel,
    });
    boxesByLayer.set(layer, list);
  };

  const expandViaAt = (
    viaName: string,
    vxMicron: number,
    vyMicron: number,
    orient: DefOrientation,
    netName: string | null,
    numX = 1,
    numY = 1,
    stepX = 0,
    stepY = 0,
  ): void => {
    const defVia = defViaMap.get(viaName);
    const lefVia = defVia ? undefined : lefViaMap.get(viaName);
    if (!defVia && !lefVia) return;

    const cols = Math.min(256, Math.max(1, Number.isFinite(numX) ? Math.floor(numX) : 1));
    const rows = Math.min(256, Math.max(1, Number.isFinite(numY) ? Math.floor(numY) : 1));
    const sx = stepX / dbu;
    const sy = stepY / dbu;

    for (let ix = 0; ix < cols; ix++) {
      for (let iy = 0; iy < rows; iy++) {
        const cx = vxMicron + ix * sx;
        const cy = vyMicron + iy * sy;

        if (defVia) {
          for (const viaLayer of defVia.layers) {
            for (const rect of viaLayer.rects) {
              const worldBBox = transformPinLocalRect(
                rect.xl / dbu,
                rect.yl / dbu,
                rect.xh / dbu,
                rect.yh / dbu,
                [cx, cy],
                orient,
              );
              const w = Math.min(worldBBox.maxX - worldBBox.minX, worldBBox.maxY - worldBBox.minY);
              addLayerBox(viaLayer.layerName, netName, worldBBox, w, false, `via:${viaName}`);
            }
            for (const poly of viaLayer.polygons) {
              const pts = poly.points.map(([px, py]) =>
                transformPinLocalPoint([px / dbu, py / dbu], [cx, cy], orient),
              );
              const pb = polygonBBox(pts);
              if (pb) {
                const w = Math.min(pb.maxX - pb.minX, pb.maxY - pb.minY);
                addLayerBox(
                  poly.layer ?? viaLayer.layerName,
                  netName,
                  pb,
                  w,
                  false,
                  `via:${viaName}`,
                );
              }
            }
          }
        } else if (lefVia) {
          for (const rect of lefVia.rects) {
            const worldBBox = transformPinLocalRect(
              rect.xl,
              rect.yl,
              rect.xh,
              rect.yh,
              [cx, cy],
              orient,
            );
            const w = Math.min(worldBBox.maxX - worldBBox.minX, worldBBox.maxY - worldBBox.minY);
            addLayerBox(rect.layer, netName, worldBBox, w, false, `via:${viaName}`);
          }
          for (const poly of lefVia.polygons) {
            const pts = poly.points.map(([px, py]) =>
              transformPinLocalPoint([px, py], [cx, cy], orient),
            );
            const pb = polygonBBox(pts);
            if (pb) {
              const w = Math.min(pb.maxX - pb.minX, pb.maxY - pb.minY);
              addLayerBox(poly.layer, netName, pb, w, false, `via:${viaName}`);
            }
          }
        }
      }
    }
  };

  const collectRoutes = (
    routes: readonly DefRoute[],
    netName: string,
    ndr: DefNonDefaultRule | undefined,
  ): void => {
    for (const route of routes) {
      const rule = resolveLayerRule(ruleDeck, route.layer, useFallbackRules);
      const effectiveWidth = resolveRouteWidthMicrons(route, dbu, rule, ndr);
      const hw = effectiveWidth * 0.5;

      if (route.points.length === 1) {
        const p = route.points[0];
        const x = p.x / dbu;
        const y = p.y / dbu;
        const ext = p.ext !== undefined ? p.ext / dbu : hw;
        addLayerBox(
          route.layer,
          netName,
          { minX: x - ext, minY: y - hw, maxX: x + ext, maxY: y + hw },
          effectiveWidth,
          true,
          `net:${netName}`,
        );
      } else {
        for (let i = 0; i < route.points.length - 1; i++) {
          const segBox = expandSegmentBBox(route.points[i], route.points[i + 1], hw, dbu);
          addLayerBox(route.layer, netName, segBox, effectiveWidth, true, `net:${netName}`);
        }
      }

      for (const rect of route.rects) {
        const bbox = normalizeBBox(rect.xl / dbu, rect.yl / dbu, rect.xh / dbu, rect.yh / dbu);
        const w = Math.min(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY);
        addLayerBox(route.layer, netName, bbox, w, true, `net:${netName}`);
      }

      for (const via of route.vias) {
        expandViaAt(
          via.viaName,
          via.x / dbu,
          via.y / dbu,
          normalizeOrientation(via.orient),
          netName,
          via.numX,
          via.numY,
          via.stepX,
          via.stepY,
        );
      }
    }
  };

  for (const net of def.nets) {
    const ndr = net.nonDefaultRule ? ndrMap.get(net.nonDefaultRule) : undefined;
    collectRoutes(net.routes, net.name, ndr);
  }

  for (const snet of def.specialNets) {
    collectRoutes(snet.routes, snet.name, undefined);
    for (const rect of snet.rects) {
      const bbox = normalizeBBox(rect.xl / dbu, rect.yl / dbu, rect.xh / dbu, rect.yh / dbu);
      const w = Math.min(bbox.maxX - bbox.minX, bbox.maxY - bbox.minY);
      addLayerBox(rect.layer, snet.name, bbox, w, true, `specialNet:${snet.name}`);
    }
    for (const poly of snet.polygons) {
      if (!poly.layer) continue;
      const pb = polygonBBox(poly.points.map(([x, y]) => [x / dbu, y / dbu] as const));
      if (pb) {
        const w = Math.min(pb.maxX - pb.minX, pb.maxY - pb.minY);
        addLayerBox(poly.layer, snet.name, pb, w, true, `specialNet:${snet.name}`);
      }
    }
  }

  // DEF Pins: layer rects + OUT_OF_DIE checks
  for (const pin of def.pins) {
    if (pin.status === 'UNPLACED') continue;
    const pinNet = pin.net ? pin.net : null;
    const px = pin.x / dbu;
    const py = pin.y / dbu;
    const pinOrient = normalizeOrientation(pin.orient);
    let pinHasGeometry = false;

    const handlePinRect = (
      layer: string,
      xl: number,
      yl: number,
      xh: number,
      yh: number,
      pos: [number, number],
      orient: DefOrientation,
    ): void => {
      pinHasGeometry = true;
      const worldBBox = transformPinLocalRect(xl / dbu, yl / dbu, xh / dbu, yh / dbu, pos, orient);
      const w = Math.min(worldBBox.maxX - worldBBox.minX, worldBBox.maxY - worldBBox.minY);
      addLayerBox(layer, pinNet, worldBBox, w, true, `pin:${pin.name}`);

      if (diePointsMicrons.length > 0 && isRuleEnabled(enabledRules, 'OUT_OF_DIE')) {
        if (!rectInsideDieArea(worldBBox, diePointsMicrons)) {
          pushViolation({
            rule: 'OUT_OF_DIE',
            severity: 'error',
            layer,
            message: `Pin "${pin.name}" geometry extends outside DIEAREA`,
            bbox: worldBBox,
            objects: [pin.name],
          });
        }
      }
    };

    const handlePinPoly = (
      layer: string | undefined,
      points: ReadonlyArray<readonly [number, number]>,
      pos: [number, number],
      orient: DefOrientation,
    ): void => {
      if (!layer || points.length === 0) return;
      pinHasGeometry = true;
      const transformed = points.map(([x, y]) =>
        transformPinLocalPoint([x / dbu, y / dbu], pos, orient),
      );
      const pb = polygonBBox(transformed);
      if (!pb) return;
      const w = Math.min(pb.maxX - pb.minX, pb.maxY - pb.minY);
      addLayerBox(layer, pinNet, pb, w, true, `pin:${pin.name}`);

      if (diePointsMicrons.length > 0 && isRuleEnabled(enabledRules, 'OUT_OF_DIE')) {
        if (!rectInsideDieArea(pb, diePointsMicrons)) {
          pushViolation({
            rule: 'OUT_OF_DIE',
            severity: 'error',
            layer,
            message: `Pin "${pin.name}" geometry extends outside DIEAREA`,
            bbox: pb,
            objects: [pin.name],
          });
        }
      }
    };

    for (const rect of pin.rects) {
      if (violations.length >= maxViolations) return violations;
      handlePinRect(rect.layer, rect.xl, rect.yl, rect.xh, rect.yh, [px, py], pinOrient);
    }
    for (const poly of pin.polygons) {
      if (violations.length >= maxViolations) return violations;
      handlePinPoly(poly.layer, poly.points, [px, py], pinOrient);
    }
    for (const port of pin.ports) {
      const portPos: [number, number] = port.placement
        ? [port.placement.x / dbu, port.placement.y / dbu]
        : [px, py];
      const portOrient = port.placement
        ? normalizeOrientation(port.placement.orientation)
        : pinOrient;
      for (const rect of port.rects) {
        if (violations.length >= maxViolations) return violations;
        handlePinRect(rect.layer, rect.xl, rect.yl, rect.xh, rect.yh, portPos, portOrient);
      }
      for (const poly of port.polygons) {
        if (violations.length >= maxViolations) return violations;
        handlePinPoly(poly.layer, poly.points, portPos, portOrient);
      }
    }

    if (!pinHasGeometry && diePointsMicrons.length > 0 && isRuleEnabled(enabledRules, 'OUT_OF_DIE')) {
      const ptBBox: BBox = { minX: px, minY: py, maxX: px, maxY: py };
      if (!rectInsideDieArea(ptBBox, diePointsMicrons)) {
        if (
          !pushViolation({
            rule: 'OUT_OF_DIE',
            severity: 'error',
            message: `Pin "${pin.name}" at (${px.toFixed(4)}, ${py.toFixed(4)}) is outside DIEAREA`,
            bbox: ptBBox,
            objects: [pin.name],
          })
        ) {
          return violations;
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // 3. Per-layer geometric rules: MIN_WIDTH, MIN_AREA, SHORT, MIN_SPACING
  // --------------------------------------------------------------------------
  const checkMinWidth = isRuleEnabled(enabledRules, 'MIN_WIDTH');
  const checkMinArea = isRuleEnabled(enabledRules, 'MIN_AREA');
  const checkShort = isRuleEnabled(enabledRules, 'SHORT');
  const checkMinSpacing = isRuleEnabled(enabledRules, 'MIN_SPACING');

  for (const [layer, boxes] of boxesByLayer.entries()) {
    if (violations.length >= maxViolations) return violations;
    if (boxes.length === 0) continue;

    const rule = resolveLayerRule(ruleDeck, layer, useFallbackRules);

    // 3a. MIN_WIDTH
    const reqWidth = rule?.minWidth ?? rule?.width;
    if (checkMinWidth && reqWidth !== undefined && reqWidth > 0) {
      for (let i = 0; i < boxes.length; i++) {
        const b = boxes[i];
        if (!b.checkWidth) continue;
        const minor = Math.min(b.bbox.maxX - b.bbox.minX, b.bbox.maxY - b.bbox.minY);
        if (minor < reqWidth - EPS) {
          if (
            !pushViolation({
              rule: 'MIN_WIDTH',
              severity: 'error',
              layer,
              message: `Layer ${layer} width ${minor.toFixed(4)}um < minimum ${reqWidth.toFixed(4)}um (${b.objectLabel})`,
              bbox: b.bbox,
              measured: minor,
              required: reqWidth,
              objects: [b.objectLabel],
            })
          ) {
            return violations;
          }
        }
      }
    }

    // Build spatial grid once per layer for MIN_AREA island coalescing + SHORT / MIN_SPACING
    const needGrid =
      (checkShort || (checkMinSpacing && rule?.spacing !== undefined && rule.spacing > 0) || (checkMinArea && rule?.area !== undefined && rule.area > 0)) &&
      boxes.length > 0;

    if (!needGrid) continue;

    let layerBounds: BBox | null = null;
    for (let i = 0; i < boxes.length; i++) {
      layerBounds = unionBBox(layerBounds, boxes[i].bbox);
    }
    const reqSpacing =
      rule?.type === 'CUT' ? (rule.cutSpacing ?? rule.spacing) : rule?.spacing;
    const baseCellSize = chooseOptimalCellSize(layerBounds, boxes.length);
    const cellSize =
      reqSpacing && reqSpacing > 0
        ? Math.max(baseCellSize, reqSpacing * 4)
        : baseCellSize;

    const grid = new FlatSpatialGrid<number>(cellSize);
    for (let i = 0; i < boxes.length; i++) {
      grid.insert(boxes[i].bbox, i);
    }

    // 3b. MIN_AREA (per-net connected island coalescing)
    const reqArea = rule?.area;
    if (checkMinArea && reqArea !== undefined && reqArea > 0) {
      const dsu = new DisjointSet(boxes.length);
      const touchTol = 1e-5;

      for (let i = 0; i < boxes.length; i++) {
        const a = boxes[i];
        if (a.net === null) continue;
        grid.queryBBoxForEach(
          {
            minX: a.bbox.minX - touchTol,
            minY: a.bbox.minY - touchTol,
            maxX: a.bbox.maxX + touchTol,
            maxY: a.bbox.maxY + touchTol,
          },
          (j) => {
            if (j <= i) return;
            const b = boxes[j];
            if (b.net !== a.net) return;
            const expandedA: BBox = {
              minX: a.bbox.minX - touchTol,
              minY: a.bbox.minY - touchTol,
              maxX: a.bbox.maxX + touchTol,
              maxY: a.bbox.maxY + touchTol,
            };
            if (bboxIntersects(expandedA, b.bbox)) {
              dsu.union(i, j);
            }
          },
        );
      }

      const islands = new Map<number, number[]>();
      for (let i = 0; i < boxes.length; i++) {
        const root = dsu.find(i);
        const arr = islands.get(root);
        if (arr) {
          arr.push(i);
        } else {
          islands.set(root, [i]);
        }
      }

      for (const indices of islands.values()) {
        if (violations.length >= maxViolations) return violations;
        const islandBBoxes: BBox[] = new Array(indices.length);
        let mergedBBox: BBox | null = null;
        for (let k = 0; k < indices.length; k++) {
          const bb = boxes[indices[k]].bbox;
          islandBBoxes[k] = bb;
          mergedBBox = unionBBox(mergedBBox, bb);
        }
        const area = computeRectanglesUnionArea(islandBBoxes, reqArea);
        if (area < reqArea - EPS && mergedBBox) {
          const first = boxes[indices[0]];
          if (
            !pushViolation({
              rule: 'MIN_AREA',
              severity: 'error',
              layer,
              message: `Layer ${layer} shape area ${area.toFixed(5)}um² < minimum ${reqArea.toFixed(5)}um² (${first.objectLabel})`,
              bbox: mergedBBox,
              measured: area,
              required: reqArea,
              objects: [first.objectLabel],
            })
          ) {
            return violations;
          }
        }
      }
    }

    // 3c. SHORT & MIN_SPACING
    const spacingPad = checkMinSpacing && reqSpacing && reqSpacing > 0 ? reqSpacing : 0;
    if ((checkShort || spacingPad > 0) && boxes.length > 1) {
      for (let i = 0; i < boxes.length; i++) {
        if (violations.length >= maxViolations) return violations;
        const a = boxes[i];

        grid.queryBBoxForEach(
          {
            minX: a.bbox.minX - spacingPad,
            minY: a.bbox.minY - spacingPad,
            maxX: a.bbox.maxX + spacingPad,
            maxY: a.bbox.maxY + spacingPad,
          },
          (j) => {
            if (j <= i || violations.length >= maxViolations) return;
            const b = boxes[j];

            // Same net shapes are connected, not shorts/spacing errors.
            if (a.net !== null && b.net !== null && a.net === b.net) {
              return;
            }
            // Multiple rects belonging to the exact same unnamed pin should not conflict with themselves.
            if (a.net === null && b.net === null && a.objectLabel === b.objectLabel) {
              return;
            }

            if (bboxStrictlyOverlaps(a.bbox, b.bbox, EPS)) {
              if (!checkShort) return;
              const overlapBBox: BBox = {
                minX: Math.max(a.bbox.minX, b.bbox.minX),
                minY: Math.max(a.bbox.minY, b.bbox.minY),
                maxX: Math.min(a.bbox.maxX, b.bbox.maxX),
                maxY: Math.min(a.bbox.maxY, b.bbox.maxY),
              };
              pushViolation({
                rule: 'SHORT',
                severity: 'error',
                layer,
                message: `Short on ${layer} between ${a.objectLabel} and ${b.objectLabel}`,
                bbox: overlapBBox,
                objects: [a.objectLabel, b.objectLabel],
              });
              return;
            }

            if (checkMinSpacing && reqSpacing !== undefined && reqSpacing > 0) {
              const { gap, bbox } = getBoxGapAndViolationBBox(a.bbox, b.bbox);
              if (gap < reqSpacing - EPS) {
                pushViolation({
                  rule: 'MIN_SPACING',
                  severity: 'error',
                  layer,
                  message: `Layer ${layer} spacing ${gap.toFixed(4)}um < minimum ${reqSpacing.toFixed(4)}um between ${a.objectLabel} and ${b.objectLabel}`,
                  bbox,
                  measured: gap,
                  required: reqSpacing,
                  objects: [a.objectLabel, b.objectLabel],
                });
              }
            }
          },
        );
      }
    }
  }

  return violations;
}
