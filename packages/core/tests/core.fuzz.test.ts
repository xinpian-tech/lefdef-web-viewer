// SPDX-License-Identifier: MIT

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  FlatSpatialGrid,
  VALID_ORIENTATIONS,
  bboxContainsPoint,
  bboxIntersects,
  bboxStrictlyOverlaps,
  chooseOptimalCellSize,
  cleanPinName,
  compressBusGroup,
  createDefaultLayerStyle,
  extractBusInfo,
  getDefaultLayerColor,
  getLayerZOrder,
  groupPinsByBus,
  hashContent,
  hexToRgbaCss,
  normalizeOrientation,
  pointInPolygon,
  pointToSegmentDistance,
  rectInsideDieArea,
  selectDefaultGroundPin,
  selectDefaultPowerPin,
  sortPinsByType,
  splitLayerKey,
  transformMacroBBox,
  transformMacroPoint,
  transformMacroRect,
  transformPinLocalPoint,
  transformPinLocalRect,
  unionBBox,
  type BBox,
  type DefOrientation,
  type TechData,
  type TechPresetName,
} from '../src/index';

const SEED = 20261211;
const NUM_RUNS = 250;

const arbCoord = fc.double({ min: -1e5, max: 1e5, noNaN: true, noDefaultInfinity: true });
const arbSize = fc.double({ min: 0, max: 1e4, noNaN: true, noDefaultInfinity: true });
const arbPositiveSize = fc.double({ min: 1e-4, max: 1e4, noNaN: true, noDefaultInfinity: true });
const arbPoint = fc.tuple(arbCoord, arbCoord);
const arbOrient = fc.constantFrom<DefOrientation>(...VALID_ORIENTATIONS);
const arbPreset = fc.constantFrom<TechPresetName>('auto', 'sky130', 'asap7', 'freepdk45');

const arbRect = fc
  .tuple(arbCoord, arbCoord, arbCoord, arbCoord)
  .map(([x1, y1, x2, y2]) => ({
    xl: Math.min(x1, x2),
    yl: Math.min(y1, y2),
    xh: Math.max(x1, x2),
    yh: Math.max(y1, y2),
  }));

const arbBBox: fc.Arbitrary<BBox> = arbRect.map((r) => ({
  minX: r.xl,
  minY: r.yl,
  maxX: r.xh,
  maxY: r.yh,
}));

function approxEqual(a: number, b: number, relTol = 1e-6, absTol = 1e-6): boolean {
  const diff = Math.abs(a - b);
  return diff <= absTol + relTol * Math.max(Math.abs(a), Math.abs(b));
}

describe('@lefdef/core fuzz tests', () => {
  it('transformMacroPoint and transformMacroBBox satisfy finite, identity, and area invariants across all 8 orientations', () => {
    fc.assert(
      fc.property(
        arbPoint,
        arbPoint,
        fc.tuple(arbSize, arbSize),
        arbOrient,
        ([x, y], [px, py], [w, h], orient) => {
          const [tx, ty] = transformMacroPoint([x, y], [px, py], orient, [w, h]);
          expect(Number.isFinite(tx)).toBe(true);
          expect(Number.isFinite(ty)).toBe(true);

          if (orient === 'N') {
            expect(tx).toBe(px + x);
            expect(ty).toBe(py + y);
          }

          if (orient === 'S' || orient === 'FN' || orient === 'FS' || orient === 'FE' || orient === 'FW') {
            const first = transformMacroPoint([x, y], [0, 0], orient, [w, h]);
            const second = transformMacroPoint(
              first,
              [0, 0],
              orient,
              orient === 'FE' || orient === 'FW' ? [h, w] : [w, h],
            );
            expect(approxEqual(second[0], x)).toBe(true);
            expect(approxEqual(second[1], y)).toBe(true);
          }

          const bbox = transformMacroBBox([w, h], [px, py], orient);
          expect(Number.isFinite(bbox.minX)).toBe(true);
          expect(Number.isFinite(bbox.minY)).toBe(true);
          expect(Number.isFinite(bbox.maxX)).toBe(true);
          expect(Number.isFinite(bbox.maxY)).toBe(true);
          expect(bbox.minX).toBeLessThanOrEqual(bbox.maxX);
          expect(bbox.minY).toBeLessThanOrEqual(bbox.maxY);

          const outArea = (bbox.maxX - bbox.minX) * (bbox.maxY - bbox.minY);
          expect(approxEqual(outArea, w * h, 1e-5, 1e-5)).toBe(true);

          if (orient === 'N') {
            expect(approxEqual(bbox.minX, px)).toBe(true);
            expect(approxEqual(bbox.minY, py)).toBe(true);
            expect(approxEqual(bbox.maxX, px + w)).toBe(true);
            expect(approxEqual(bbox.maxY, py + h)).toBe(true);
          }
        },
      ),
      { seed: SEED, numRuns: NUM_RUNS },
    );
  });

  it('transformMacroRect and transformPinLocalRect preserve area, ordering, and N-identity', () => {
    fc.assert(
      fc.property(
        arbRect,
        arbPoint,
        fc.tuple(arbSize, arbSize),
        arbOrient,
        ({ xl, yl, xh, yh }, [px, py], [w, h], orient) => {
          const mr = transformMacroRect(xl, yl, xh, yh, [px, py], orient, [w, h]);
          expect(Number.isFinite(mr.minX)).toBe(true);
          expect(Number.isFinite(mr.minY)).toBe(true);
          expect(Number.isFinite(mr.maxX)).toBe(true);
          expect(Number.isFinite(mr.maxY)).toBe(true);
          expect(mr.minX).toBeLessThanOrEqual(mr.maxX);
          expect(mr.minY).toBeLessThanOrEqual(mr.maxY);

          const srcArea = (xh - xl) * (yh - yl);
          const mrArea = (mr.maxX - mr.minX) * (mr.maxY - mr.minY);
          expect(approxEqual(mrArea, srcArea, 1e-5, 1e-5)).toBe(true);

          if (orient === 'N') {
            expect(approxEqual(mr.minX, px + xl)).toBe(true);
            expect(approxEqual(mr.minY, py + yl)).toBe(true);
            expect(approxEqual(mr.maxX, px + xh)).toBe(true);
            expect(approxEqual(mr.maxY, py + yh)).toBe(true);
          }

          const pr = transformPinLocalRect(xl, yl, xh, yh, [px, py], orient);
          expect(Number.isFinite(pr.minX)).toBe(true);
          expect(Number.isFinite(pr.minY)).toBe(true);
          expect(Number.isFinite(pr.maxX)).toBe(true);
          expect(Number.isFinite(pr.maxY)).toBe(true);
          expect(pr.minX).toBeLessThanOrEqual(pr.maxX);
          expect(pr.minY).toBeLessThanOrEqual(pr.maxY);

          const prArea = (pr.maxX - pr.minX) * (pr.maxY - pr.minY);
          expect(approxEqual(prArea, srcArea, 1e-5, 1e-5)).toBe(true);

          const [ptx, pty] = transformPinLocalPoint([xl, yl], [px, py], orient);
          expect(approxEqual(Math.hypot(ptx - px, pty - py), Math.hypot(xl, yl), 1e-5, 1e-5)).toBe(true);

          if (orient === 'N') {
            expect(approxEqual(ptx, px + xl)).toBe(true);
            expect(approxEqual(pty, py + yl)).toBe(true);
          }
        },
      ),
      { seed: SEED + 1, numRuns: NUM_RUNS },
    );
  });

  it('BBox helpers and geometry predicates satisfy algebraic & containment invariants', () => {
    fc.assert(
      fc.property(arbBBox, arbBBox, arbCoord, arbCoord, (a, b, qx, qy) => {
        const u1 = unionBBox(a, b);
        const u2 = unionBBox(b, a);
        expect(u1).toEqual(u2);
        expect(u1.minX).toBeLessThanOrEqual(u1.maxX);
        expect(u1.minY).toBeLessThanOrEqual(u1.maxY);
        expect(unionBBox(null, a)).toEqual(a);

        expect(bboxIntersects(a, a)).toBe(true);
        expect(bboxIntersects(a, b)).toBe(bboxIntersects(b, a));
        expect(bboxStrictlyOverlaps(a, b)).toBe(bboxStrictlyOverlaps(b, a));
        if (bboxStrictlyOverlaps(a, b, 1e-6)) {
          expect(bboxIntersects(a, b)).toBe(true);
        }

        expect(bboxContainsPoint(a, a.minX, a.minY)).toBe(true);
        expect(bboxContainsPoint(a, a.maxX, a.maxY)).toBe(true);
        expect(bboxContainsPoint(a, (a.minX + a.maxX) * 0.5, (a.minY + a.maxY) * 0.5)).toBe(true);

        const d1 = pointToSegmentDistance(qx, qy, a.minX, a.minY, a.maxX, a.maxY);
        const d2 = pointToSegmentDistance(qx, qy, a.maxX, a.maxY, a.minX, a.minY);
        expect(Number.isFinite(d1)).toBe(true);
        expect(d1).toBeGreaterThanOrEqual(0);
        expect(approxEqual(d1, d2)).toBe(true);
        expect(pointToSegmentDistance(a.minX, a.minY, a.minX, a.minY, a.maxX, a.maxY)).toBeLessThanOrEqual(1e-9);
      }),
      { seed: SEED + 2, numRuns: NUM_RUNS },
    );
  });

  it('pointInPolygon and rectInsideDieArea handle 2-point and 4-point die rectangles accurately', () => {
    fc.assert(
      fc.property(
        arbCoord,
        arbCoord,
        arbPositiveSize,
        arbPositiveSize,
        fc.double({ min: 0.05, max: 0.95, noNaN: true, noDefaultInfinity: true }),
        (x0, y0, w, h, frac) => {
          const die2: Array<[number, number]> = [
            [x0, y0],
            [x0 + w, y0 + h],
          ];
          const die4: Array<[number, number]> = [
            [x0, y0],
            [x0 + w, y0],
            [x0 + w, y0 + h],
            [x0, y0 + h],
          ];
          const inner: BBox = {
            minX: x0 + w * frac * 0.25,
            minY: y0 + h * frac * 0.25,
            maxX: x0 + w * (1 - frac * 0.25),
            maxY: y0 + h * (1 - frac * 0.25),
          };
          const outside: BBox = {
            minX: x0 + w + 1,
            minY: y0 + h + 1,
            maxX: x0 + w + 2,
            maxY: y0 + h + 2,
          };

          expect(pointInPolygon([x0 + w * frac, y0 + h * frac], die4)).toBe(true);
          expect(pointInPolygon([x0, y0], die4)).toBe(true);
          expect(rectInsideDieArea(inner, die2)).toBe(true);
          expect(rectInsideDieArea(inner, die4)).toBe(true);
          expect(rectInsideDieArea(inner, [])).toBe(true);
          expect(rectInsideDieArea(outside, die2)).toBe(false);
          expect(rectInsideDieArea(outside, die4)).toBe(false);
        },
      ),
      { seed: SEED + 3, numRuns: NUM_RUNS },
    );
  });

  it('FlatSpatialGrid returns exact intersection matches without duplicates including overflow cells', () => {
    fc.assert(
      fc.property(
        fc.array(arbBBox, { minLength: 0, maxLength: 40 }),
        arbBBox,
        fc.constantFrom(0.01, 1, 20, 500),
        (boxes, query, cellSize) => {
          const grid = new FlatSpatialGrid<number>(cellSize);
          let bounds: BBox | null = null;
          for (let i = 0; i < boxes.length; i++) {
            grid.insert(boxes[i], i);
            bounds = unionBBox(bounds, boxes[i]);
          }
          expect(grid.size).toBe(boxes.length);

          const optCell = chooseOptimalCellSize(bounds, boxes.length);
          expect(Number.isFinite(optCell)).toBe(true);
          expect(optCell).toBeGreaterThan(0);

          const found = grid.queryBBox(query);
          expect(new Set(found).size).toBe(found.length);

          const expected = new Set<number>();
          for (let i = 0; i < boxes.length; i++) {
            if (bboxIntersects(boxes[i], query)) {
              expected.add(i);
            }
          }
          expect(new Set(found)).toEqual(expected);

          // Point query consistency
          const qx = (query.minX + query.maxX) * 0.5;
          const qy = (query.minY + query.maxY) * 0.5;
          const ptHits = grid.queryPoint(qx, qy, 0);
          const expectedPt = new Set<number>();
          for (let i = 0; i < boxes.length; i++) {
            if (bboxContainsPoint(boxes[i], qx, qy)) {
              expectedPt.add(i);
            }
          }
          expect(new Set(ptHits)).toEqual(expectedPt);

          grid.clear();
          expect(grid.size).toBe(0);
          expect(grid.queryBBox(query)).toEqual([]);
        },
      ),
      { seed: SEED + 4, numRuns: 200 },
    );
  });

  it('normalizeOrientation, splitLayerKey, layerTheme, and hexToRgbaCss handle arbitrary strings safely', () => {
    const sampleTech: TechData = {
      name: 'sample',
      dbuPerMicron: 1000,
      layers: {},
      layerStyles: {
        M1: createDefaultLayerStyle('M1.ROUTE', 'sky130'),
      },
      sites: [],
    };

    fc.assert(
      fc.property(
        fc.oneof(
          fc.string(),
          fc.constantFrom(
            'n',
            ' s ',
            'FN',
            'fw',
            'INVALID',
            '',
            'M1.PIN',
            'M2.OBS',
            'met1.route',
            'via1.via',
            'VDD.special',
            'T8M11.PIN',
            'VIA9.VIA',
            'POLY',
            'DIFF',
            'CONT',
            'LI1',
            'MCON',
            'OUTLINE',
            'LABEL',
            '.leadingdot',
          ),
        ),
        arbPreset,
        fc.double({ min: -5, max: 5, noNaN: true, noDefaultInfinity: true }),
        fc.boolean(),
        (str, preset, alpha, withTech) => {
          const orient = normalizeOrientation(str);
          expect(VALID_ORIENTATIONS).toContain(orient);

          const { baseLayer, purpose } = splitLayerKey(str);
          expect(typeof baseLayer).toBe('string');
          expect(['PIN', 'OBS', 'ROUTE', 'VIA', 'SPECIAL']).toContain(purpose);

          const color = getDefaultLayerColor(str, preset);
          expect(color).toMatch(/^#[0-9a-fA-F]{6}$/);

          const zOrder = getLayerZOrder(str);
          expect(Number.isFinite(zOrder)).toBe(true);

          const style = createDefaultLayerStyle(str, preset, withTech ? sampleTech : null);
          expect(style.color).toMatch(/^#[0-9a-fA-F]{6}$/);
          expect(style.opacity).toBeGreaterThanOrEqual(0);
          expect(style.opacity).toBeLessThanOrEqual(1);
          expect(Number.isFinite(style.zOrder)).toBe(true);
          expect(['solid', 'hatched', 'outline']).toContain(style.fillMode);

          const rgba = hexToRgbaCss(color, alpha);
          expect(rgba).toMatch(/^rgba\(\d+, \d+, \d+, [01]\.\d{3}\)$/);
          expect(rgba).not.toContain('NaN');

          const rgbaShort = hexToRgbaCss('#abc', alpha);
          expect(rgbaShort).toMatch(/^rgba\(170, 187, 204, [01]\.\d{3}\)$/);

          const rgbaArbitrary = hexToRgbaCss(str, alpha);
          expect(rgbaArbitrary).not.toContain('NaN');

          const h = hashContent(str);
          expect(h).toMatch(/^[0-9a-f]{16}$/);
          expect(hashContent(str)).toBe(h);
        },
      ),
      { seed: SEED + 5, numRuns: NUM_RUNS },
    );
  });

  it('bus utilities preserve pin counts and handle arbitrary pin lists', () => {
    const arbPin = fc.record({
      name: fc.oneof(
        fc.string({ minLength: 1, maxLength: 16 }),
        fc.tuple(fc.constantFrom('DATA', 'ADDR', 'BUS', 'A'), fc.integer({ min: 0, max: 15 })).map(
          ([b, idx]) => `${b}[${idx}]`,
        ),
        fc.tuple(fc.constantFrom('OUT', 'IN'), fc.integer({ min: 0, max: 15 })).map(
          ([b, idx]) => `${b}<${idx}>`,
        ),
        fc.constantFrom('VDD!', 'VSS!', 'VPWR', 'VGND'),
      ),
      direction: fc.constantFrom('INPUT', 'OUTPUT', 'INOUT', ''),
      useType: fc.constantFrom('SIGNAL', 'POWER', 'GROUND', 'CLOCK', ''),
    });

    fc.assert(
      fc.property(fc.array(arbPin, { maxLength: 25 }), (pins) => {
        const sorted = sortPinsByType(pins);
        expect(sorted).toHaveLength(pins.length);

        const groups = groupPinsByBus(sorted);
        const totalGrouped = groups.reduce((acc, g) => acc + g.length, 0);
        expect(totalGrouped).toBe(pins.length);

        for (const g of groups) {
          expect(g.length).toBeGreaterThan(0);
          const rec = compressBusGroup(g);
          expect(rec.width).toBeGreaterThanOrEqual(1);
          expect(Number.isFinite(rec.width)).toBe(true);
          expect(rec.name).not.toContain('!');
        }

        for (const p of pins) {
          expect(cleanPinName(p.name)).not.toContain('!');
          const bus = extractBusInfo(p.name);
          if (bus) {
            expect(bus.baseName.length).toBeGreaterThan(0);
            expect(Number.isInteger(bus.index)).toBe(true);
            expect(bus.index).toBeGreaterThanOrEqual(0);
          }
        }

        const names = pins.map((p) => p.name);
        const defPwr = selectDefaultPowerPin(names);
        const defGnd = selectDefaultGroundPin(names);
        if (names.length === 0) {
          expect(defPwr).toBeUndefined();
          expect(defGnd).toBeUndefined();
        } else {
          expect(names).toContain(defPwr);
          expect(names).toContain(defGnd);
        }
      }),
      { seed: SEED + 6, numRuns: NUM_RUNS },
    );
  });
});
