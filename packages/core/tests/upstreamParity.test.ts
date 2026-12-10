// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import {
  filterMacros,
  selectDefaultGroundPin,
  selectDefaultPowerPin,
  transformMacroBBox,
  transformMacroPoint,
  type LefMacro,
} from '../src/index';

function makeTestMacros(): LefMacro[] {
  const names = [
    ['INVERTER_X1', 10.0, 20.0],
    ['NAND_X2', 15.0, 20.0],
    ['BUFFER_X4', 20.0, 20.0],
    ['AND_X1', 12.0, 20.0],
    ['CURRENT_SOURCE_1TO8', 25.0, 30.0],
  ] as const;

  return names.map(([name, sizeX, sizeY]) => ({
    name,
    class: 'CORE',
    foreign: '',
    origin: [0, 0],
    sizeX,
    sizeY,
    symmetry: [],
    site: '',
    pins: [],
    obs: [],
  }));
}

describe('upstream macro_filter_tests.rs parity', () => {
  it('test_macro_filter_empty', () => {
    const macros = makeTestMacros();
    const filtered = filterMacros(macros, '');
    expect(filtered.map((m) => m.name)).toEqual([
      'INVERTER_X1',
      'NAND_X2',
      'BUFFER_X4',
      'AND_X1',
      'CURRENT_SOURCE_1TO8',
    ]);
  });

  it('test_macro_filter_inverter', () => {
    const macros = makeTestMacros();
    const filtered = filterMacros(macros, 'INVERTER');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toBe('INVERTER_X1');
  });

  it('test_macro_filter_case_insensitive', () => {
    const macros = makeTestMacros();
    const filtered = filterMacros(macros, 'current');
    expect(filtered).toHaveLength(1);
    expect(filtered[0].name).toBe('CURRENT_SOURCE_1TO8');
  });

  it('test_macro_filter_x1', () => {
    const macros = makeTestMacros();
    const filtered = filterMacros(macros, 'X1');
    expect(filtered.map((m) => m.name)).toEqual(['INVERTER_X1', 'AND_X1']);
  });

  it('test_macro_filter_no_match', () => {
    const macros = makeTestMacros();
    const filtered = filterMacros(macros, 'NONEXISTENT');
    expect(filtered).toHaveLength(0);
  });

  it('test_macro_filter_partial_match', () => {
    const macros = makeTestMacros();
    const filtered = filterMacros(macros, 'X');
    expect(filtered.map((m) => m.name)).toEqual([
      'INVERTER_X1',
      'NAND_X2',
      'BUFFER_X4',
      'AND_X1',
    ]);
  });
});

describe('upstream voltage_dialog.rs pin selection parity', () => {
  it('test_smart_power_pin_selection', () => {
    expect(selectDefaultPowerPin(['POWER_1', 'VDD', 'POWER_2'])).toBe('VDD');
    expect(selectDefaultPowerPin(['POWER_1', 'vdd', 'POWER_2'])).toBe('vdd');
    expect(selectDefaultPowerPin(['POWER_1', 'VDD_CORE', 'POWER_2'])).toBe('VDD_CORE');
    expect(selectDefaultPowerPin(['POWER_1', 'vdd_io', 'POWER_2'])).toBe('vdd_io');
    expect(selectDefaultPowerPin(['POWER_A', 'POWER_B'])).toBe('POWER_A');
    expect(selectDefaultPowerPin([])).toBeUndefined();
  });

  it('test_smart_ground_pin_selection', () => {
    expect(selectDefaultGroundPin(['GND_1', 'VSS', 'GND_2'])).toBe('VSS');
    expect(selectDefaultGroundPin(['GND_1', 'vss', 'GND_2'])).toBe('vss');
    expect(selectDefaultGroundPin(['GND_1', 'VSS_CORE', 'GND_2'])).toBe('VSS_CORE');
    expect(selectDefaultGroundPin(['GND_1', 'vss_io', 'GND_2'])).toBe('vss_io');
    expect(selectDefaultGroundPin(['GND_A', 'GND_B'])).toBe('GND_A');
    expect(selectDefaultGroundPin([])).toBeUndefined();
  });
});

describe('upstream gui.rs orientation transform parity', () => {
  it('matches all 8 DEF orientation formulas from src/gui.rs', () => {
    const size: [number, number] = [6, 2];
    const place: [number, number] = [10, 20];
    const pt: [number, number] = [1, 0.5];

    expect(transformMacroPoint(pt, place, 'N', size)).toEqual([11, 20.5]);
    expect(transformMacroPoint(pt, place, 'S', size)).toEqual([15, 21.5]);
    expect(transformMacroPoint(pt, place, 'E', size)).toEqual([10.5, 25]);
    expect(transformMacroPoint(pt, place, 'W', size)).toEqual([11.5, 21]);
    expect(transformMacroPoint(pt, place, 'FN', size)).toEqual([15, 20.5]);
    expect(transformMacroPoint(pt, place, 'FS', size)).toEqual([11, 21.5]);
    expect(transformMacroPoint(pt, place, 'FE', size)).toEqual([10.5, 21]);
    expect(transformMacroPoint(pt, place, 'FW', size)).toEqual([11.5, 25]);

    for (const o of ['N', 'S', 'FN', 'FS'] as const) {
      expect(transformMacroBBox(size, place, o)).toEqual({
        minX: 10,
        minY: 20,
        maxX: 16,
        maxY: 22,
      });
    }
    for (const o of ['E', 'W', 'FE', 'FW'] as const) {
      expect(transformMacroBBox(size, place, o)).toEqual({
        minX: 10,
        minY: 20,
        maxX: 12,
        maxY: 26,
      });
    }
  });
});
