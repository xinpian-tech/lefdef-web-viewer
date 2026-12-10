// SPDX-License-Identifier: MIT

import {
  compressBusGroup,
  groupPinsByBus,
  sortPinsByType,
  type LefData,
  type LefMacro,
  type LefPin,
} from '@lefdef/core';

/**
 * Quote a single CSV field according to RFC 4180.
 */
function escapeCsvField(value: string): string {
  if (
    value.includes(',') ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatCsvRow(fields: readonly string[]): string {
  return fields.map(escapeCsvField).join(',');
}

function formatAreaValue(area: number): string {
  if (Number.isInteger(area)) return String(area);
  return String(Number(area.toPrecision(12)));
}

/**
 * Format pins into a compressed comma-separated string of `DIRECTION:NAME`
 * sorted by `POWER` -> `GROUND` -> others.
 */
export function formatPinlistCompressed(pins: readonly LefPin[]): string {
  const sorted = sortPinsByType(pins);
  const groups = groupPinsByBus(sorted);
  const records = groups.map((g) => compressBusGroup(g));
  return records.map((r) => `${r.direction}:${r.name}`).join(',');
}

/**
 * Export all macros in a LEF library to CSV (`Micro,Class,Size,Pins,Area,Pinlist`).
 */
export function exportLefMacrosToCsv(lef: LefData): string {
  const lines: string[] = ['Micro,Class,Size,Pins,Area,Pinlist'];

  for (const macro of lef.macros) {
    const size = `${macro.sizeX.toFixed(3)} x ${macro.sizeY.toFixed(3)}`;
    const area = formatAreaValue(macro.sizeX * macro.sizeY);
    const pinlist = formatPinlistCompressed(macro.pins);
    lines.push(
      formatCsvRow([
        macro.name,
        macro.class,
        size,
        String(macro.pins.length),
        area,
        pinlist,
      ]),
    );
  }

  return `${lines.join('\n')}\n`;
}

/**
 * Export a single LEF macro's compressed pinlist to CSV (`Name,Direction,Type,Width`).
 */
export function exportCellPinlistToCsv(macro: LefMacro): string {
  const lines: string[] = ['Name,Direction,Type,Width'];
  const sorted = sortPinsByType(macro.pins);
  const groups = groupPinsByBus(sorted);

  for (const group of groups) {
    const record = compressBusGroup(group);
    lines.push(
      formatCsvRow([
        record.name,
        record.direction,
        record.type,
        String(record.width),
      ]),
    );
  }

  return `${lines.join('\n')}\n`;
}
