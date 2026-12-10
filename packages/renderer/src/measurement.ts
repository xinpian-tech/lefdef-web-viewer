// SPDX-License-Identifier: MIT

import { transformMacroPoint } from '@lefdef/core';
import type { BBox, Measurement } from '@lefdef/core';
import type { RenderScene, RulerMetrics, SnapKind, SnapOptions, SnapResult } from './types';

export type { RulerMetrics, SnapKind, SnapOptions, SnapResult } from './types';

export const DEFAULT_SNAP_OPTIONS: SnapOptions = {
  enabled: true,
  vertex: true,
  pinCenter: true,
  edge: true,
  ortho: false,
};

function projectPointToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): { x: number; y: number; dist: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-18) {
    return { x: x1, y: y1, dist: Math.hypot(px - x1, py - y1) };
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const x = x1 + t * dx;
  const y = y1 + t * dy;
  return { x, y, dist: Math.hypot(px - x, py - y) };
}

function projectPointToBBoxEdges(
  px: number,
  py: number,
  b: BBox,
): { x: number; y: number; dist: number } {
  const edges: Array<[number, number, number, number]> = [
    [b.minX, b.minY, b.maxX, b.minY],
    [b.maxX, b.minY, b.maxX, b.maxY],
    [b.maxX, b.maxY, b.minX, b.maxY],
    [b.minX, b.maxY, b.minX, b.minY],
  ];
  let best = projectPointToSegment(px, py, edges[0][0], edges[0][1], edges[0][2], edges[0][3]);
  for (let i = 1; i < 4; i++) {
    const cand = projectPointToSegment(px, py, edges[i][0], edges[i][1], edges[i][2], edges[i][3]);
    if (cand.dist < best.dist) best = cand;
  }
  return best;
}

/**
 * Snap `rawWorld` within `12 / zoom` microns to vertices/corners, pin centers, or edges,
 * then apply optional orthogonal horizontal/vertical lock relative to `anchor`.
 */
export function findSnapPoint(
  rawWorld: readonly [number, number],
  scene: RenderScene | null | undefined,
  zoom: number,
  options: SnapOptions,
  anchor?: readonly [number, number],
): SnapResult {
  const safeZoom = Math.max(zoom, 1e-6);
  const tol = 12 / safeZoom;
  const rx = rawWorld[0];
  const ry = rawWorld[1];

  let point: [number, number] = [rx, ry];
  let snapped = false;
  let kind: SnapKind = 'none';
  let targetLabel: string | undefined;
  let snapTarget: [number, number] | undefined;

  if (options.enabled && scene) {
    let bestPinDist = tol;
    let bestPin: { x: number; y: number; label?: string } | null = null;

    let bestVertexDist = tol;
    let bestVertex: { x: number; y: number; label?: string } | null = null;

    let bestEdgeDist = tol;
    let bestEdge: { x: number; y: number; label?: string } | null = null;

    const searchBox: BBox = {
      minX: rx - tol,
      minY: ry - tol,
      maxX: rx + tol,
      maxY: ry + tol,
    };

    scene.snapGrid.queryBBoxForEach(searchBox, (cand) => {
      if (cand.kind === 'pinCenter') {
        if (!options.pinCenter) return;
        const d = Math.hypot(rx - cand.x, ry - cand.y);
        if (d <= bestPinDist) {
          bestPinDist = d;
          bestPin = { x: cand.x, y: cand.y, label: cand.label };
        }
      } else if (cand.kind === 'vertex') {
        if (!options.vertex) return;
        const d = Math.hypot(rx - cand.x, ry - cand.y);
        if (d <= bestVertexDist) {
          bestVertexDist = d;
          bestVertex = { x: cand.x, y: cand.y, label: cand.label };
        }
      } else if (cand.kind === 'componentBox' && cand.bbox) {
        const b = cand.bbox;
        if (options.vertex) {
          const corners: Array<[number, number]> = [
            [b.minX, b.minY],
            [b.maxX, b.minY],
            [b.maxX, b.maxY],
            [b.minX, b.maxY],
          ];
          for (let i = 0; i < 4; i++) {
            const cx = corners[i][0];
            const cy = corners[i][1];
            const d = Math.hypot(rx - cx, ry - cy);
            if (d <= bestVertexDist) {
              bestVertexDist = d;
              bestVertex = { x: cx, y: cy, label: cand.label };
            }
          }
        }
        if (options.edge) {
          const proj = projectPointToBBoxEdges(rx, ry, b);
          if (proj.dist <= bestEdgeDist) {
            bestEdgeDist = proj.dist;
            bestEdge = { x: proj.x, y: proj.y, label: cand.label };
          }
        }
      } else if (cand.kind === 'edgeSegment' && cand.x2 !== undefined && cand.y2 !== undefined) {
        if (!options.edge) return;
        const proj = projectPointToSegment(rx, ry, cand.x, cand.y, cand.x2, cand.y2);
        if (proj.dist <= bestEdgeDist) {
          bestEdgeDist = proj.dist;
          bestEdge = { x: proj.x, y: proj.y, label: cand.label };
        }
      }
    });

    // Also inspect internal LEF macro pin centers/corners for DEF components near cursor
    if (scene.mode === 'def' && (options.pinCenter || options.vertex)) {
      scene.spatialGrid.queryBBoxForEach(searchBox, (item) => {
        if (item.kind !== 'component') return;
        const comp = scene.components[item.componentIndex];
        if (!comp || !comp.template) return;
        const tpl = comp.template;
        const macroSize: [number, number] = [tpl.sizeX, tpl.sizeY];
        const pos: [number, number] = [comp.x, comp.y];
        for (let i = 0; i < tpl.pins.length; i++) {
          const pin = tpl.pins[i];
          if (options.pinCenter && pin.center) {
            const [px, py] = transformMacroPoint(pin.center, pos, comp.orientation, macroSize);
            const d = Math.hypot(rx - px, ry - py);
            if (d <= bestPinDist) {
              bestPinDist = d;
              bestPin = { x: px, y: py, label: `${comp.name}/${pin.name}` };
            }
          }
          if (options.vertex) {
            for (let rIdx = 0; rIdx < pin.rects.length; rIdx++) {
              const r = pin.rects[rIdx].bbox;
              const corners: Array<[number, number]> = [
                [r.minX, r.minY],
                [r.maxX, r.minY],
                [r.maxX, r.maxY],
                [r.minX, r.maxY],
              ];
              for (let c = 0; c < 4; c++) {
                const [vx, vy] = transformMacroPoint(corners[c], pos, comp.orientation, macroSize);
                const d = Math.hypot(rx - vx, ry - vy);
                if (d <= bestVertexDist) {
                  bestVertexDist = d;
                  bestVertex = { x: vx, y: vy, label: `${comp.name}/${pin.name}` };
                }
              }
            }
          }
        }
      });
    }

    // Priority: pinCenter / vertex (tie-break slightly in favor of pinCenter) > edge
    const chosenPin = bestPin as { x: number; y: number; label?: string } | null;
    const chosenVertex = bestVertex as { x: number; y: number; label?: string } | null;
    const chosenEdge = bestEdge as { x: number; y: number; label?: string } | null;

    if (chosenPin && (!chosenVertex || bestPinDist <= bestVertexDist + 1e-9)) {
      point = [chosenPin.x, chosenPin.y];
      snapped = true;
      kind = 'pinCenter';
      targetLabel = chosenPin.label;
      snapTarget = [chosenPin.x, chosenPin.y];
    } else if (chosenVertex) {
      point = [chosenVertex.x, chosenVertex.y];
      snapped = true;
      kind = 'vertex';
      targetLabel = chosenVertex.label;
      snapTarget = [chosenVertex.x, chosenVertex.y];
    } else if (chosenEdge) {
      point = [chosenEdge.x, chosenEdge.y];
      snapped = true;
      kind = 'edge';
      targetLabel = chosenEdge.label;
      snapTarget = [chosenEdge.x, chosenEdge.y];
    }
  }

  // Orthogonal lock relative to anchor
  if (options.ortho && anchor) {
    const dx = Math.abs(point[0] - anchor[0]);
    const dy = Math.abs(point[1] - anchor[1]);
    if (dx >= dy) {
      point = [point[0], anchor[1]];
    } else {
      point = [anchor[0], point[1]];
    }
  }

  return {
    point,
    snapped,
    kind,
    targetLabel,
    snapTarget,
  };
}

function roundDbu(val: number): number {
  return Math.round(val * 1e4) / 1e4;
}

/**
 * Compute geometric and DBU ruler/area metrics for a measurement.
 */
export function computeRulerMetrics(m: Measurement, dbuPerMicron: number): RulerMetrics {
  const safeDbu = dbuPerMicron > 0 ? dbuPerMicron : 1000;
  const rawDx = m.end[0] - m.start[0];
  const rawDy = m.end[1] - m.start[1];
  const dx = Math.abs(rawDx);
  const dy = Math.abs(rawDy);
  const euclidean = Math.hypot(dx, dy);
  const manhattan = dx + dy;
  const angleDeg = (Math.atan2(rawDy, rawDx) * 180) / Math.PI;
  const area = dx * dy;
  const perimeter = 2 * (dx + dy);

  return {
    dx,
    dy,
    euclidean,
    manhattan,
    angleDeg,
    area,
    perimeter,
    dxDbu: roundDbu(dx * safeDbu),
    dyDbu: roundDbu(dy * safeDbu),
    euclideanDbu: roundDbu(euclidean * safeDbu),
  };
}

export function formatMicrons(um: number): string {
  if (!Number.isFinite(um)) return '0.000 µm';
  const abs = Math.abs(um);
  if (abs === 0) return '0.000 µm';
  if (abs >= 1000) return `${um.toFixed(2)} µm`;
  if (abs < 0.01) return `${um.toFixed(4)} µm`;
  return `${um.toFixed(3)} µm`;
}

function escapeCsvField(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function formatMeasurementCsv(
  measurements: readonly Measurement[],
  dbuPerMicron: number,
): string {
  const header = [
    'id',
    'kind',
    'label',
    'startX_um',
    'startY_um',
    'endX_um',
    'endY_um',
    'dx_um',
    'dy_um',
    'euclidean_um',
    'manhattan_um',
    'angle_deg',
    'area_um2',
    'perimeter_um',
    'dx_dbu',
    'dy_dbu',
    'euclidean_dbu',
  ].join(',');

  const lines = [header];
  for (const m of measurements) {
    const metrics = computeRulerMetrics(m, dbuPerMicron);
    lines.push(
      [
        escapeCsvField(m.id),
        m.kind,
        escapeCsvField(m.label ?? ''),
        m.start[0].toFixed(4),
        m.start[1].toFixed(4),
        m.end[0].toFixed(4),
        m.end[1].toFixed(4),
        metrics.dx.toFixed(4),
        metrics.dy.toFixed(4),
        metrics.euclidean.toFixed(4),
        metrics.manhattan.toFixed(4),
        metrics.angleDeg.toFixed(2),
        metrics.area.toFixed(4),
        metrics.perimeter.toFixed(4),
        String(metrics.dxDbu),
        String(metrics.dyDbu),
        String(metrics.euclideanDbu),
      ].join(','),
    );
  }
  return lines.join('\n');
}
