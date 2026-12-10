// SPDX-License-Identifier: MIT

import type { LefPin, PinCsvRecord } from './types';

export function cleanPinName(name: string): string {
  return name.replace(/!/g, '');
}

export function extractBusInfo(pinName: string): { baseName: string; index: number } | null {
  // Square brackets: base[index]
  const bStart = pinName.lastIndexOf('[');
  const bEnd = pinName.lastIndexOf(']');
  if (bStart > 0 && bStart < bEnd) {
    const idxStr = pinName.slice(bStart + 1, bEnd);
    if (/^\d+$/.test(idxStr)) {
      return { baseName: pinName.slice(0, bStart), index: Number.parseInt(idxStr, 10) };
    }
  }

  // Angle brackets: base<index>
  const aStart = pinName.lastIndexOf('<');
  const aEnd = pinName.lastIndexOf('>');
  if (aStart > 0 && aStart < aEnd) {
    const idxStr = pinName.slice(aStart + 1, aEnd);
    if (/^\d+$/.test(idxStr)) {
      return { baseName: pinName.slice(0, aStart), index: Number.parseInt(idxStr, 10) };
    }
  }

  return null;
}

export function isPowerPin(pin: Pick<LefPin, 'useType'>): boolean {
  return pin.useType === 'POWER' || pin.useType === 'GROUND';
}

export function getPinSortPriority(pin: Pick<LefPin, 'useType'>): number {
  if (pin.useType === 'POWER') return 0;
  if (pin.useType === 'GROUND') return 1;
  return 2;
}

export function sortPinsByType<T extends Pick<LefPin, 'name' | 'useType'>>(pins: readonly T[]): T[] {
  return [...pins].sort((a, b) => {
    const pa = getPinSortPriority(a);
    const pb = getPinSortPriority(b);
    if (pa !== pb) return pa - pb;
    if (a.name < b.name) return -1;
    if (a.name > b.name) return 1;
    return 0;
  });
}

/**
 * Group pins by bus base name, validating uniform direction & useType and contiguous indices.
 * Matches upstream `export.rs` `group_pins_by_bus`.
 */
export function groupPinsByBus<T extends Pick<LefPin, 'name' | 'direction' | 'useType'>>(
  pins: readonly T[],
): T[][] {
  const baseNameGroups = new Map<string, T[]>();
  const singlePins: T[] = [];

  for (const pin of pins) {
    const cleaned = cleanPinName(pin.name);
    const bus = extractBusInfo(cleaned);
    if (bus) {
      const list = baseNameGroups.get(bus.baseName) ?? [];
      list.push(pin);
      baseNameGroups.set(bus.baseName, list);
    } else {
      singlePins.push(pin);
    }
  }

  const result: T[][] = singlePins.map((p) => [p]);

  // Process bus groups in sorted base name order (matching Rust BTreeMap)
  const sortedBaseNames = [...baseNameGroups.keys()].sort();
  for (const baseName of sortedBaseNames) {
    const group = baseNameGroups.get(baseName)!;
    if (group.length < 2) {
      for (const p of group) result.push([p]);
      continue;
    }

    const firstDir = group[0].direction;
    const firstUse = group[0].useType;
    const consistent = group.every((p) => p.direction === firstDir && p.useType === firstUse);
    if (!consistent) {
      for (const p of group) result.push([p]);
      continue;
    }

    const indices: number[] = [];
    for (const p of group) {
      const info = extractBusInfo(cleanPinName(p.name));
      if (info) indices.push(info.index);
    }

    if (indices.length !== group.length) {
      for (const p of group) result.push([p]);
      continue;
    }

    indices.sort((a, b) => a - b);
    const expectedCount = indices[indices.length - 1] - indices[0] + 1;
    if (indices.length === expectedCount && new Set(indices).size === indices.length) {
      result.push(group);
    } else {
      for (const p of group) result.push([p]);
    }
  }

  return result;
}

export function compressBusGroup<T extends Pick<LefPin, 'name' | 'direction' | 'useType'>>(
  pins: readonly T[],
): PinCsvRecord {
  if (pins.length === 1) {
    const pin = pins[0];
    return {
      name: cleanPinName(pin.name),
      direction: pin.direction,
      type: pin.useType,
      width: 1,
    };
  }

  const first = pins[0];
  const busInfo = extractBusInfo(cleanPinName(first.name))!;
  const indices = pins
    .map((p) => extractBusInfo(cleanPinName(p.name))?.index)
    .filter((v): v is number => v !== undefined)
    .sort((a, b) => a - b);

  const minIdx = indices[0];
  const maxIdx = indices[indices.length - 1];
  const width = maxIdx - minIdx + 1;

  return {
    name: `${busInfo.baseName}[${maxIdx}:${minIdx}]`,
    direction: first.direction,
    type: first.useType,
    width,
  };
}

export function selectDefaultPowerPin(powerPins: readonly string[]): string | undefined {
  for (const p of powerPins) {
    if (p === 'VDD' || p === 'vdd') return p;
  }
  for (const p of powerPins) {
    if (p.toUpperCase().includes('VDD')) return p;
  }
  return powerPins[0];
}

export function selectDefaultGroundPin(groundPins: readonly string[]): string | undefined {
  for (const p of groundPins) {
    if (p === 'VSS' || p === 'vss') return p;
  }
  for (const p of groundPins) {
    if (p.toUpperCase().includes('VSS')) return p;
  }
  return groundPins[0];
}

/**
 * Filter LEF macros by case-insensitive substring match on macro name.
 * Matches upstream `macro_filter_tests.rs` & GUI filter behavior.
 */
export function filterMacros<T extends { name: string }>(
  macros: readonly T[],
  filter: string,
): T[] {
  if (!filter) return [...macros];
  const lower = filter.toLowerCase();
  return macros.filter((m) => m.name.toLowerCase().includes(lower));
}
