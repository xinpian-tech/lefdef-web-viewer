// SPDX-License-Identifier: MIT

import type { BBox } from './types';

interface SpatialEntry<T> {
  bbox: BBox;
  item: T;
  stamp: number;
}

/**
 * High-speed uniform 2D grid spatial index (`FlatSpatialGrid`) with integer stamp
 * deduplication so queries return zero duplicates without allocating Sets on hot paths.
 */
export class FlatSpatialGrid<T> {
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly buckets = new Map<number, SpatialEntry<T>[]>();
  private readonly entries: SpatialEntry<T>[] = [];
  private queryCounter = 0;

  constructor(cellSize = 20) {
    this.cellSize = Math.max(1e-3, cellSize);
    this.invCellSize = 1 / this.cellSize;
  }

  get size(): number {
    return this.entries.length;
  }

  private static hashCell(cx: number, cy: number): number {
    // Pack signed 24-bit integer coordinates into a safe 53-bit JS integer key
    const ox = (cx + 0x800000) & 0xffffff;
    const oy = (cy + 0x800000) & 0xffffff;
    return ox * 0x1000000 + oy;
  }

  insert(bbox: BBox, item: T): void {
    const entry: SpatialEntry<T> = { bbox, item, stamp: 0 };
    this.entries.push(entry);

    const minCx = Math.floor(bbox.minX * this.invCellSize);
    const maxCx = Math.floor(bbox.maxX * this.invCellSize);
    const minCy = Math.floor(bbox.minY * this.invCellSize);
    const maxCy = Math.floor(bbox.maxY * this.invCellSize);

    // Cap overly huge items so a single die-wide stripe doesn't flood millions of cells
    const spanX = maxCx - minCx + 1;
    const spanY = maxCy - minCy + 1;
    if (spanX * spanY > 4096) {
      // Store in special overflow bucket key = -1 so it is always checked without blowing memory
      let list = this.buckets.get(-1);
      if (!list) {
        list = [];
        this.buckets.set(-1, list);
      }
      list.push(entry);
      return;
    }

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const key = FlatSpatialGrid.hashCell(cx, cy);
        let list = this.buckets.get(key);
        if (!list) {
          list = [];
          this.buckets.set(key, list);
        }
        list.push(entry);
      }
    }
  }

  queryBBox(bbox: BBox): T[] {
    const out: T[] = [];
    this.queryBBoxForEach(bbox, (item) => out.push(item));
    return out;
  }

  queryBBoxForEach(bbox: BBox, visitor: (item: T, itemBBox: BBox) => void): void {
    if (this.entries.length === 0) return;
    const stamp = ++this.queryCounter;

    // Check overflow bucket first
    const overflow = this.buckets.get(-1);
    if (overflow) {
      for (let i = 0; i < overflow.length; i++) {
        const e = overflow[i];
        if (e.stamp === stamp) continue;
        e.stamp = stamp;
        const eb = e.bbox;
        if (eb.minX <= bbox.maxX && eb.maxX >= bbox.minX && eb.minY <= bbox.maxY && eb.maxY >= bbox.minY) {
          visitor(e.item, eb);
        }
      }
    }

    const minCx = Math.floor(bbox.minX * this.invCellSize);
    const maxCx = Math.floor(bbox.maxX * this.invCellSize);
    const minCy = Math.floor(bbox.minY * this.invCellSize);
    const maxCy = Math.floor(bbox.maxY * this.invCellSize);

    // If query spans massive cell range, linear scan over entries is faster than millions of map probes
    if ((maxCx - minCx + 1) * (maxCy - minCy + 1) > Math.max(4096, this.entries.length * 2)) {
      for (let i = 0; i < this.entries.length; i++) {
        const e = this.entries[i];
        if (e.stamp === stamp) continue;
        e.stamp = stamp;
        const eb = e.bbox;
        if (eb.minX <= bbox.maxX && eb.maxX >= bbox.minX && eb.minY <= bbox.maxY && eb.maxY >= bbox.minY) {
          visitor(e.item, eb);
        }
      }
      return;
    }

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const list = this.buckets.get(FlatSpatialGrid.hashCell(cx, cy));
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const e = list[i];
          if (e.stamp === stamp) continue;
          e.stamp = stamp;
          const eb = e.bbox;
          if (eb.minX <= bbox.maxX && eb.maxX >= bbox.minX && eb.minY <= bbox.maxY && eb.maxY >= bbox.minY) {
            visitor(e.item, eb);
          }
        }
      }
    }
  }

  queryPoint(x: number, y: number, tolerance = 0): T[] {
    return this.queryBBox({
      minX: x - tolerance,
      minY: y - tolerance,
      maxX: x + tolerance,
      maxY: y + tolerance,
    });
  }

  clear(): void {
    this.buckets.clear();
    this.entries.length = 0;
    this.queryCounter = 0;
  }
}

/**
 * Choose a balanced spatial cell size from scene bounding box & expected count.
 */
export function chooseOptimalCellSize(bounds: BBox | null, itemCount: number): number {
  if (!bounds || itemCount <= 0) return 20;
  const w = Math.max(1, bounds.maxX - bounds.minX);
  const h = Math.max(1, bounds.maxY - bounds.minY);
  const area = w * h;
  const targetCells = Math.max(16, Math.min(65536, itemCount * 0.5));
  return Math.max(0.5, Math.min(Math.max(w, h), Math.sqrt(area / targetCells)));
}
