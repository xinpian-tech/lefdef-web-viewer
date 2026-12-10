// SPDX-License-Identifier: MIT

import type { BBox, DefOrientation } from './types';

export const VALID_ORIENTATIONS: readonly DefOrientation[] = [
  'N',
  'S',
  'E',
  'W',
  'FN',
  'FS',
  'FE',
  'FW',
] as const;

export function normalizeOrientation(raw?: string): DefOrientation {
  if (!raw) return 'N';
  const up = raw.trim().toUpperCase();
  if ((VALID_ORIENTATIONS as readonly string[]).includes(up)) {
    return up as DefOrientation;
  }
  return 'N';
}

/**
 * Transform a point from LEF macro space into DEF world space (in microns).
 *
 * Matches upstream Rust implementation (`src/gui.rs` lines 2922-2967):
 * - N:  (x, y)
 * - S:  (width - x, height - y)
 * - E:  (y, width - x)
 * - W:  (height - y, x)
 * - FN: (width - x, y)
 * - FS: (x, height - y)
 * - FE: (y, x)
 * - FW: (height - y, width - x)
 * Then translates by `placement`.
 */
export function transformMacroPoint(
  point: readonly [number, number],
  placement: readonly [number, number],
  orientation: DefOrientation,
  macroSize: readonly [number, number],
): [number, number] {
  const [x, y] = point;
  const [px, py] = placement;
  const [width, height] = macroSize;

  let tx: number;
  let ty: number;
  switch (orientation) {
    case 'N':
      tx = x;
      ty = y;
      break;
    case 'S':
      tx = width - x;
      ty = height - y;
      break;
    case 'E':
      tx = y;
      ty = width - x;
      break;
    case 'W':
      tx = height - y;
      ty = x;
      break;
    case 'FN':
      tx = width - x;
      ty = y;
      break;
    case 'FS':
      tx = x;
      ty = height - y;
      break;
    case 'FE':
      tx = y;
      ty = x;
      break;
    case 'FW':
      tx = height - y;
      ty = width - x;
      break;
  }

  return [px + tx, py + ty];
}

/**
 * Transform an axis-aligned rectangle `[xl, yl, xh, yh]` from LEF macro space into
 * an axis-aligned BBox in world space. (All 8 DEF orientations are orthogonal 90°/mirror
 * transforms, so rectangles stay axis-aligned!)
 */
export function transformMacroRect(
  xl: number,
  yl: number,
  xh: number,
  yh: number,
  placement: readonly [number, number],
  orientation: DefOrientation,
  macroSize: readonly [number, number],
): BBox {
  const [x1, y1] = transformMacroPoint([xl, yl], placement, orientation, macroSize);
  const [x2, y2] = transformMacroPoint([xh, yh], placement, orientation, macroSize);
  return {
    minX: Math.min(x1, x2),
    minY: Math.min(y1, y2),
    maxX: Math.max(x1, x2),
    maxY: Math.max(y1, y2),
  };
}

/**
 * Compute world-space bounding box of a placed LEF macro.
 */
export function transformMacroBBox(
  macroSize: readonly [number, number],
  placement: readonly [number, number],
  orientation: DefOrientation,
): BBox {
  return transformMacroRect(0, 0, macroSize[0], macroSize[1], placement, orientation, macroSize);
}

/**
 * Transform a DEF PIN local coordinate around `(0, 0)` by DEF pin orientation
 * and translate by `(pinX, pinY)`.
 */
export function transformPinLocalPoint(
  point: readonly [number, number],
  pinPos: readonly [number, number],
  orientation: DefOrientation,
): [number, number] {
  const [x, y] = point;
  const [px, py] = pinPos;
  let tx: number;
  let ty: number;
  switch (orientation) {
    case 'N':
      tx = x;
      ty = y;
      break;
    case 'S':
      tx = -x;
      ty = -y;
      break;
    case 'E':
      tx = y;
      ty = -x;
      break;
    case 'W':
      tx = -y;
      ty = x;
      break;
    case 'FN':
      tx = -x;
      ty = y;
      break;
    case 'FS':
      tx = x;
      ty = -y;
      break;
    case 'FE':
      tx = y;
      ty = x;
      break;
    case 'FW':
      tx = -y;
      ty = -x;
      break;
  }
  return [px + tx, py + ty];
}

export function transformPinLocalRect(
  xl: number,
  yl: number,
  xh: number,
  yh: number,
  pinPos: readonly [number, number],
  orientation: DefOrientation,
): BBox {
  const [x1, y1] = transformPinLocalPoint([xl, yl], pinPos, orientation);
  const [x2, y2] = transformPinLocalPoint([xh, yh], pinPos, orientation);
  return {
    minX: Math.min(x1, x2),
    minY: Math.min(y1, y2),
    maxX: Math.max(x1, x2),
    maxY: Math.max(y1, y2),
  };
}

export function bboxIntersects(a: BBox, b: BBox): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function bboxStrictlyOverlaps(a: BBox, b: BBox, eps = 1e-6): boolean {
  return (
    a.minX < b.maxX - eps &&
    a.maxX > b.minX + eps &&
    a.minY < b.maxY - eps &&
    a.maxY > b.minY + eps
  );
}

export function bboxContainsPoint(b: BBox, x: number, y: number, tol = 0): boolean {
  return (
    x >= b.minX - tol &&
    x <= b.maxX + tol &&
    y >= b.minY - tol &&
    y <= b.maxY + tol
  );
}

export function unionBBox(a: BBox | null, b: BBox): BBox {
  if (!a) return { ...b };
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

/**
 * Ray-casting point-in-polygon check (inclusive of boundary within `eps`).
 */
export function pointInPolygon(
  pt: readonly [number, number],
  polygon: ReadonlyArray<readonly [number, number]>,
  eps = 1e-6,
): boolean {
  if (polygon.length < 3) return false;
  const [px, py] = pt;

  // Check boundary segments first so points directly on die edge count as inside
  for (let i = 0; i < polygon.length; i++) {
    const [x1, y1] = polygon[i];
    const [x2, y2] = polygon[(i + 1) % polygon.length];
    if (pointToSegmentDistance(px, py, x1, y1, x2, y2) <= eps) {
      return true;
    }
  }

  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 0.0) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-18) {
    return Math.hypot(px - x1, py - y1);
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/**
 * Check whether an axis-aligned rectangle lies inside a polygon DIEAREA
 * (handles 2-point rectangle shortcut as well as general rectilinear/concave polygons).
 */
export function rectInsideDieArea(
  rect: BBox,
  diePoints: ReadonlyArray<readonly [number, number]>,
  eps = 1e-6,
): boolean {
  if (diePoints.length === 0) return true;
  if (diePoints.length === 2) {
    const minX = Math.min(diePoints[0][0], diePoints[1][0]);
    const maxX = Math.max(diePoints[0][0], diePoints[1][0]);
    const minY = Math.min(diePoints[0][1], diePoints[1][1]);
    const maxY = Math.max(diePoints[0][1], diePoints[1][1]);
    return (
      rect.minX >= minX - eps &&
      rect.maxX <= maxX + eps &&
      rect.minY >= minY - eps &&
      rect.maxY <= maxY + eps
    );
  }
  const corners: Array<[number, number]> = [
    [rect.minX, rect.minY],
    [rect.maxX, rect.minY],
    [rect.maxX, rect.maxY],
    [rect.minX, rect.maxY],
    [(rect.minX + rect.maxX) * 0.5, (rect.minY + rect.maxY) * 0.5],
  ];
  return corners.every((c) => pointInPolygon(c, diePoints, eps));
}
