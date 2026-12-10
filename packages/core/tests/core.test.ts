// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  FlatSpatialGrid,
  cleanPinName,
  compressBusGroup,
  extractBusInfo,
  getDefaultLayerColor,
  getLayerZOrder,
  groupPinsByBus,
  hashContent,
  pointInPolygon,
  rectInsideDieArea,
  selectDefaultGroundPin,
  selectDefaultPowerPin,
  sortPinsByType,
  transformMacroBBox,
  transformMacroPoint,
  transformPinLocalPoint,
} from '../src/index';

describe('@lefdef/core transforms', () => {
  it('handles all 8 DEF orientations for macro points and bounding boxes', () => {
    const size: [number, number] = [10, 4];
    const place: [number, number] = [100, 200];

    expect(transformMacroPoint([1, 2], place, 'N', size)).toEqual([101, 202]);
    expect(transformMacroPoint([1, 2], place, 'S', size)).toEqual([109, 202]);
    expect(transformMacroPoint([1, 2], place, 'E', size)).toEqual([102, 209]);
    expect(transformMacroPoint([1, 2], place, 'W', size)).toEqual([102, 201]);
    expect(transformMacroPoint([1, 2], place, 'FN', size)).toEqual([109, 202]);
    expect(transformMacroPoint([1, 2], place, 'FS', size)).toEqual([101, 202]);
    expect(transformMacroPoint([1, 2], place, 'FE', size)).toEqual([102, 201]);
    expect(transformMacroPoint([1, 2], place, 'FW', size)).toEqual([102, 209]);

    const bboxE = transformMacroBBox(size, place, 'E');
    expect(bboxE).toEqual({ minX: 100, minY: 200, maxX: 104, maxY: 210 });
  });

  it('transforms DEF pin local coords around (0,0)', () => {
    expect(transformPinLocalPoint([-35, 70], [1000, 2000], 'S')).toEqual([1035, 1930]);
    expect(transformPinLocalPoint([10, 20], [100, 200], 'W')).toEqual([80, 210]);
  });

  it('checks rectilinear polygon DIEAREA containment accurately', () => {
    // L-shaped polygon
    const lPoly: Array<[number, number]> = [
      [0, 0],
      [0, 100],
      [50, 100],
      [50, 50],
      [100, 50],
      [100, 0],
    ];
    expect(pointInPolygon([25, 75], lPoly)).toBe(true);
    expect(pointInPolygon([75, 75], lPoly)).toBe(false);
    expect(rectInsideDieArea({ minX: 10, minY: 10, maxX: 40, maxY: 90 }, lPoly)).toBe(true);
    expect(rectInsideDieArea({ minX: 60, minY: 60, maxX: 90, maxY: 90 }, lPoly)).toBe(false);
  });
});

describe('@lefdef/core bus utilities', () => {
  it('cleans pin names and groups contiguous buses', () => {
    expect(cleanPinName('VDD!')).toBe('VDD');
    expect(extractBusInfo('DATA[3]')).toEqual({ baseName: 'DATA', index: 3 });
    expect(extractBusInfo('OUTBUS<12>')).toEqual({ baseName: 'OUTBUS', index: 12 });

    const pins = [
      { name: 'DATA[0]', direction: 'INPUT', useType: 'SIGNAL' },
      { name: 'DATA[1]', direction: 'INPUT', useType: 'SIGNAL' },
      { name: 'DATA[2]', direction: 'INPUT', useType: 'SIGNAL' },
      { name: 'DATA[3]', direction: 'INPUT', useType: 'SIGNAL' },
      { name: 'VDD!', direction: 'INOUT', useType: 'POWER' },
    ];
    const sorted = sortPinsByType(pins);
    expect(sorted[0].name).toBe('VDD!');

    const groups = groupPinsByBus(sorted);
    expect(groups.length).toBe(2);
    const compressed = groups.map(compressBusGroup);
    expect(compressed.some((c) => c.name === 'DATA[3:0]' && c.width === 4)).toBe(true);
  });

  it('picks smart default power and ground pins', () => {
    expect(selectDefaultPowerPin(['AVDD', 'VDD', 'DVDD'])).toBe('VDD');
    expect(selectDefaultPowerPin(['PWR1', 'VDD_CORE'])).toBe('VDD_CORE');
    expect(selectDefaultGroundPin(['AGND', 'VSS', 'DGND'])).toBe('VSS');
  });
});

describe('@lefdef/core FlatSpatialGrid & layerTheme', () => {
  it('inserts and queries without duplicates', () => {
    const grid = new FlatSpatialGrid<string>(10);
    grid.insert({ minX: 0, minY: 0, maxX: 25, maxY: 25 }, 'big');
    grid.insert({ minX: 30, minY: 30, maxX: 35, maxY: 35 }, 'far');

    const hit = grid.queryBBox({ minX: 5, minY: 5, maxX: 20, maxY: 20 });
    expect(hit).toEqual(['big']);
    expect(grid.queryPoint(32, 32, 0.5)).toEqual(['far']);
  });

  it('orders layers physically and hashes content deterministically', () => {
    expect(getLayerZOrder('OUTLINE')).toBeLessThan(getLayerZOrder('M1.OBS'));
    expect(getLayerZOrder('M1.OBS')).toBeLessThan(getLayerZOrder('M1.PIN'));
    expect(getLayerZOrder('M1.PIN')).toBeLessThan(getLayerZOrder('M2.PIN'));
    expect(getLayerZOrder('M2.PIN')).toBeLessThan(getLayerZOrder('LABEL'));
    expect(getDefaultLayerColor('M1.PIN')).toBe('#3b82f6');
    expect(hashContent('abc')).toBe(hashContent('abc'));
    expect(hashContent('abc')).not.toBe(hashContent('abd'));
  });
});
