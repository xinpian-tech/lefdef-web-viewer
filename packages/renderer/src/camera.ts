// SPDX-License-Identifier: MIT

import type { BBox } from '@lefdef/core';
import type { CameraState } from './types';

export type { CameraState } from './types';

export const MIN_ZOOM = 1e-5;
export const MAX_ZOOM = 1e5;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return 1;
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
}

/**
 * Convert world coordinates (microns, Y-up) to screen coordinates (pixels, Y-down, (0,0) top-left).
 */
export function worldToScreen(
  wx: number,
  wy: number,
  cam: CameraState,
  viewW: number,
  viewH: number,
): [number, number] {
  return [
    viewW * 0.5 + (wx - cam.centerX) * cam.zoom,
    viewH * 0.5 - (wy - cam.centerY) * cam.zoom,
  ];
}

/**
 * Exact inverse of `worldToScreen`: convert screen pixels (Y-down) to world microns (Y-up).
 */
export function screenToWorld(
  sx: number,
  sy: number,
  cam: CameraState,
  viewW: number,
  viewH: number,
): [number, number] {
  const zoom = cam.zoom > 0 ? cam.zoom : 1;
  return [
    cam.centerX + (sx - viewW * 0.5) / zoom,
    cam.centerY - (sy - viewH * 0.5) / zoom,
  ];
}

/**
 * Compute a camera state that frames `bounds` inside `(viewW, viewH)` with `marginRatio`.
 */
export function fitToBounds(
  bounds: BBox,
  viewW: number,
  viewH: number,
  marginRatio = 0.9,
): CameraState {
  const safeW = Math.max(1, viewW);
  const safeH = Math.max(1, viewH);
  const safeMargin = Math.max(0.05, Math.min(1, marginRatio));

  const centerX = (bounds.minX + bounds.maxX) * 0.5;
  const centerY = (bounds.minY + bounds.maxY) * 0.5;
  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;

  if (spanX <= 1e-9 && spanY <= 1e-9) {
    return {
      centerX: Number.isFinite(centerX) ? centerX : 0,
      centerY: Number.isFinite(centerY) ? centerY : 0,
      zoom: clampZoom(Math.min(safeW, safeH) * safeMargin * 0.1),
    };
  }

  const zoomX = spanX > 1e-9 ? (safeW * safeMargin) / spanX : MAX_ZOOM;
  const zoomY = spanY > 1e-9 ? (safeH * safeMargin) / spanY : MAX_ZOOM;
  const zoom = clampZoom(Math.min(zoomX, zoomY));

  return {
    centerX: Number.isFinite(centerX) ? centerX : 0,
    centerY: Number.isFinite(centerY) ? centerY : 0,
    zoom,
  };
}

/**
 * Zoom around a fixed screen anchor point `(sx, sy)` so the world point under it stays stationary.
 */
export function zoomAtScreenPoint(
  cam: CameraState,
  sx: number,
  sy: number,
  factor: number,
  viewW: number,
  viewH: number,
): CameraState {
  const [wx, wy] = screenToWorld(sx, sy, cam, viewW, viewH);
  const newZoom = clampZoom(cam.zoom * factor);
  return {
    centerX: wx - (sx - viewW * 0.5) / newZoom,
    centerY: wy + (sy - viewH * 0.5) / newZoom,
    zoom: newZoom,
  };
}

/**
 * Pan the camera by a screen-space pixel delta `(dxPx, dyPx)`.
 */
export function panByScreenDelta(
  cam: CameraState,
  dxPx: number,
  dyPx: number,
): CameraState {
  const zoom = cam.zoom > 0 ? cam.zoom : 1;
  return {
    centerX: cam.centerX - dxPx / zoom,
    centerY: cam.centerY + dyPx / zoom,
    zoom: cam.zoom,
  };
}

/**
 * Compute the visible world-space bounding box of the viewport.
 */
export function getViewWorldBBox(
  cam: CameraState,
  viewW: number,
  viewH: number,
): BBox {
  const [minX, maxY] = screenToWorld(0, 0, cam, viewW, viewH);
  const [maxX, minY] = screenToWorld(viewW, viewH, cam, viewW, viewH);
  return {
    minX: Math.min(minX, maxX),
    minY: Math.min(minY, maxY),
    maxX: Math.max(minX, maxX),
    maxY: Math.max(minY, maxY),
  };
}
