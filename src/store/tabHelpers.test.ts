// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { LoadedDefFile, LoadedLefFile } from '@lefdef/core';
import {
  deriveTabDescriptor,
  pushRecentlyClosed,
  shouldOpenInNewTab,
  type WorkspaceTabSession,
} from './tabHelpers';

function makeLef(name: string, macroCount: number): LoadedLefFile {
  return {
    id: `lef-${name}`,
    name,
    hash: `hash-${name}`,
    byteSize: 100,
    data: {
      version: '5.8',
      units: { databaseMicrons: 1000 },
      manufacturingGrid: 0.005,
      layers: [],
      vias: [],
      viaRules: [],
      sites: [],
      macros: Array.from({ length: macroCount }, (_, idx) => ({
        name: `CELL_${idx}`,
        class: 'CORE',
        foreign: '',
        origin: [0, 0] as [number, number],
        sizeX: 1,
        sizeY: 2,
        symmetry: [],
        site: 'CORE',
        pins: [],
        obs: [],
      })),
    },
  };
}

function makeDef(name: string, designName: string, compCount: number): LoadedDefFile {
  return {
    name,
    hash: `hash-${name}`,
    byteSize: 100,
    data: {
      version: '5.8',
      designName,
      dividerChar: '/',
      busBitChars: '[]',
      unitsPerMicron: 1000,
      dieAreaPoints: [
        [0, 0],
        [10000, 10000],
      ],
      rows: [],
      tracks: [],
      gCellGrids: [],
      vias: [],
      nonDefaultRules: [],
      blockages: [],
      regions: [],
      components: Array.from({ length: compCount }, (_, idx) => ({
        name: `u_${idx}`,
        macroName: 'CELL_0',
        placement: {
          placementType: 'PLACED',
          x: 0,
          y: 0,
          orientation: 'N',
        },
        properties: [],
      })),
      pins: [],
      nets: [],
      specialNets: [],
      groups: [],
    },
  };
}

function makeSession(id: string, sourceKey?: string): WorkspaceTabSession {
  return {
    id,
    sourceKey,
    title: id,
    kind: 'library',
    metaLabel: '1 macro',
    lefFiles: [],
    defFile: null,
    techData: null,
    techPreset: 'auto',
    mode: 'lef',
    layerStyles: {},
    voltageConfig: {
      powerPins: {},
      groundPins: {},
      selectedRelatedPower: '',
      selectedRelatedGround: '',
      nomVoltage: 0.8,
      libName: 'lef_cells',
      pinRelatedPower: {},
      pinRelatedGround: {},
      pinIsAnalog: {},
      pinIsPad: {},
      selectedPins: [],
      pinFilter: '',
    },
    drcViolations: [],
    drcOverrides: {},
    selectedDrcId: null,
    measurements: [],
    selectedCells: new Set(),
    selectedLefPins: new Set(),
    selectedLefObs: new Set(),
    selectedComponents: new Set(),
    selectedPins: new Set(),
    selectedNets: new Set(),
    inspectedObject: null,
    leftTab: 'explorer',
    camera: null,
    openedAt: 1,
  };
}

describe('deriveTabDescriptor', () => {
  it('formats DEF design descriptors including singular, plural, and k-suffixed component counts', () => {
    expect(deriveTabDescriptor([], makeDef('one.def', 'tiny', 1))).toEqual({
      title: 'tiny',
      kind: 'design',
      metaLabel: '1 comp',
    });
    expect(deriveTabDescriptor([], makeDef('chip.def', 'my_chip', 42))).toEqual({
      title: 'my_chip',
      kind: 'design',
      metaLabel: '42 comps',
    });
    expect(deriveTabDescriptor([], makeDef('bench.def', '', 25000), '25,000-Cell Benchmark')).toEqual({
      title: '25,000-Cell Benchmark',
      kind: 'design',
      metaLabel: '25k comps',
    });
    expect(deriveTabDescriptor([], makeDef('soc.def', '', 1500))).toEqual({
      title: 'soc',
      kind: 'design',
      metaLabel: '1.5k comps',
    });
  });

  it('formats LEF library descriptors for single and grouped libraries', () => {
    expect(deriveTabDescriptor([makeLef('std.lef', 1)], null)).toEqual({
      title: 'std.lef',
      kind: 'library',
      metaLabel: '1 macro',
    });
    expect(
      deriveTabDescriptor([makeLef('std.lef', 4), makeLef('io.lef', 6)], null),
    ).toEqual({
      title: 'std +1',
      kind: 'library',
      metaLabel: '10 macros',
    });
  });
});

describe('shouldOpenInNewTab', () => {
  it('handles mergeIntoActive and overlay-only imports in active tabs', () => {
    expect(
      shouldOpenInNewTab({
        activeTabId: 'tab-1',
        activeHasDef: true,
        activeLefCount: 1,
        incomingHasDef: true,
        incomingLefCount: 1,
        mergeIntoActive: true,
      }),
    ).toBe(false);

    expect(
      shouldOpenInNewTab({
        activeTabId: 'tab-1',
        activeHasDef: true,
        activeLefCount: 1,
        incomingHasDef: false,
        incomingLefCount: 0,
      }),
    ).toBe(false);
  });

  it('always opens a new tab from dashboard or from a sample suite tab', () => {
    expect(
      shouldOpenInNewTab({
        activeTabId: null,
        activeHasDef: false,
        activeLefCount: 0,
        incomingHasDef: false,
        incomingLefCount: 0,
      }),
    ).toBe(true);

    expect(
      shouldOpenInNewTab({
        activeTabId: 'tab-1',
        activeSourceKey: 'sample:gcd_stdcell',
        activeHasDef: true,
        activeLefCount: 1,
        incomingHasDef: false,
        incomingLefCount: 1,
      }),
    ).toBe(true);
  });

  it('opens incoming DEF in a new tab and attaches standalone LEF to unlinked DEF-only tabs', () => {
    expect(
      shouldOpenInNewTab({
        activeTabId: 'tab-1',
        activeHasDef: false,
        activeLefCount: 1,
        incomingHasDef: true,
        incomingLefCount: 0,
      }),
    ).toBe(true);

    expect(
      shouldOpenInNewTab({
        activeTabId: 'tab-1',
        activeHasDef: true,
        activeLefCount: 0,
        incomingHasDef: false,
        incomingLefCount: 1,
      }),
    ).toBe(false);

    expect(
      shouldOpenInNewTab({
        activeTabId: 'tab-2',
        activeHasDef: false,
        activeLefCount: 1,
        incomingHasDef: false,
        incomingLefCount: 1,
      }),
    ).toBe(true);
  });
});

describe('pushRecentlyClosed', () => {
  it('prepends, deduplicates by sourceKey or id, and caps the history list', () => {
    const existing = [
      makeSession('t1', 'sample:a'),
      makeSession('t2'),
      makeSession('t3'),
      makeSession('t4'),
    ];
    const next = pushRecentlyClosed(
      existing,
      [makeSession('t5', 'sample:a'), makeSession('t6')],
      4,
    );
    expect(next.map((t) => t.id)).toEqual(['t5', 't6', 't2', 't3']);
  });
});
