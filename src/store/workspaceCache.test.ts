// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import type { LoadedDefFile, LoadedLefFile } from '@lefdef/core';
import type { WorkspaceTabSession } from './tabHelpers';
import {
  WORKSPACE_CACHE_KEY,
  defaultCachedUiSettings,
  extractMaxTabSeq,
  loadWorkspaceCache,
  removeWorkspaceCache,
  saveWorkspaceCache,
} from './workspaceCache';

function createMemoryStorage(maxChars = Infinity) {
  const map = new Map<string, string>();
  return {
    map,
    getItem(key: string): string | null {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      if (value.length > maxChars) {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
      map.set(key, value);
    },
    removeItem(key: string): void {
      map.delete(key);
    },
  };
}

function makeLef(name: string, byteSize = 256): LoadedLefFile {
  return {
    id: `lef-${name}`,
    name,
    hash: `hash-${name}`,
    byteSize,
    data: {
      version: '5.8',
      units: { databaseMicrons: 1000 },
      manufacturingGrid: 0.005,
      layers: [],
      vias: [],
      viaRules: [],
      sites: [],
      macros: [
        {
          name: 'INVX1',
          class: 'CORE',
          foreign: '',
          origin: [0, 0],
          sizeX: 1,
          sizeY: 2,
          symmetry: [],
          site: 'CORE',
          pins: [],
          obs: [],
        },
      ],
    },
  };
}

function makeDef(name: string, byteSize = 512): LoadedDefFile {
  return {
    name,
    hash: `hash-${name}`,
    byteSize,
    data: {
      version: '5.8',
      designName: name.replace(/\.def$/, ''),
      dividerChar: '/',
      busBitChars: '[]',
      unitsPerMicron: 1000,
      dieAreaPoints: [
        [0, 0],
        [5000, 5000],
      ],
      rows: [],
      tracks: [],
      gCellGrids: [],
      vias: [],
      nonDefaultRules: [],
      regions: [],
      components: [
        {
          name: 'u0',
          macroName: 'INVX1',
          placement: {
            placementType: 'PLACED',
            x: 1000,
            y: 1000,
            orientation: 'N',
          },
          properties: [],
        },
      ],
      pins: [],
      blockages: [],
      specialNets: [],
      nets: [],
      groups: [],
    },
  };
}

function makeTab(overrides: Partial<WorkspaceTabSession> = {}): WorkspaceTabSession {
  return {
    id: 'tab-1',
    title: 'e2e_chip',
    kind: 'design',
    metaLabel: '1 comp',
    lefFiles: [makeLef('cells.lef')],
    defFile: makeDef('e2e_chip.def'),
    techData: null,
    techPreset: 'sky130',
    mode: 'def',
    layerStyles: {},
    voltageConfig: {
      powerPins: { VDD: 1.8 },
      groundPins: { VSS: 0 },
      selectedRelatedPower: 'VDD',
      selectedRelatedGround: 'VSS',
      nomVoltage: 1.8,
      libName: 'cells',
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
    measurements: [
      {
        id: 'm1',
        kind: 'ruler',
        start: [1, 2],
        end: [4, 6],
        visible: true,
      },
    ],
    selectedCells: new Set(['INVX1']),
    selectedLefPins: new Set(['INVX1::A']),
    selectedLefObs: new Set(),
    selectedComponents: new Set(['u0']),
    selectedPins: new Set(),
    selectedNets: new Set(['net_a']),
    inspectedObject: null,
    leftTab: 'measure',
    camera: { centerX: 2.5, centerY: 2.5, zoom: 42 },
    openedAt: 1000,
    ...overrides,
  };
}

describe('workspaceCache', () => {
  it('round-trips open tabs, recently closed tabs, Sets, measurements, camera, and UI settings', () => {
    const storage = createMemoryStorage();
    const ui = defaultCachedUiSettings();
    ui.canvasTheme = 'light';
    ui.defListHeights = { components: 180, pins: 140, nets: null };

    const tab1 = makeTab({ id: 'tab-2' });
    const tab2 = makeTab({
      id: 'tab-5',
      title: 'stdcells.lef',
      kind: 'library',
      defFile: null,
      mode: 'lef',
    });

    const ok = saveWorkspaceCache(
      {
        ui,
        activeTabId: 'tab-2',
        workspaceTabs: [tab1],
        recentlyClosedTabs: [tab2],
      },
      storage,
    );
    expect(ok).toBe(true);

    const restored = loadWorkspaceCache(storage);
    expect(restored).not.toBeNull();
    expect(restored?.activeTabId).toBe('tab-2');
    expect(restored?.maxTabSeq).toBe(5);
    expect(restored?.ui.canvasTheme).toBe('light');
    expect(restored?.ui.defListHeights).toEqual({ components: 180, pins: 140, nets: null });
    expect(restored?.workspaceTabs).toHaveLength(1);
    expect(restored?.workspaceTabs[0].selectedCells).toBeInstanceOf(Set);
    expect(restored?.workspaceTabs[0].selectedCells.has('INVX1')).toBe(true);
    expect(restored?.workspaceTabs[0].selectedComponents.has('u0')).toBe(true);
    expect(restored?.workspaceTabs[0].measurements).toHaveLength(1);
    expect(restored?.workspaceTabs[0].camera).toEqual({ centerX: 2.5, centerY: 2.5, zoom: 42 });
    expect(restored?.recentlyClosedTabs).toHaveLength(1);
    expect(restored?.recentlyClosedTabs[0].id).toBe('tab-5');
  });

  it('stores deferred sample keys without duplicating large sample ASTs', () => {
    const storage = createMemoryStorage();
    const sampleTab = makeTab({
      id: 'tab-3',
      sourceKey: 'sample:benchmark_25000',
      explicitTitle: '25,000-Cell Benchmark',
      title: '25,000-Cell Benchmark',
    });

    saveWorkspaceCache(
      {
        ui: defaultCachedUiSettings(),
        activeTabId: 'tab-3',
        workspaceTabs: [sampleTab],
        recentlyClosedTabs: [],
      },
      storage,
    );

    const raw = storage.getItem(WORKSPACE_CACHE_KEY)!;
    const json = JSON.parse(raw);
    expect(json.workspaceTabs[0].deferredSampleKey).toBe('sample:benchmark_25000');
    expect(json.workspaceTabs[0].lefFiles).toEqual([]);
    expect(json.workspaceTabs[0].defFile).toBeNull();

    const restored = loadWorkspaceCache(storage);
    expect(restored?.workspaceTabs[0].sourceKey).toBe('sample:benchmark_25000');
    expect(restored?.workspaceTabs[0].camera).toEqual({ centerX: 2.5, centerY: 2.5, zoom: 42 });
  });

  it('degrades progressively under QuotaExceededError and records omitted tab titles', () => {
    const largeComponents = Array.from({ length: 400 }, (_, i) => ({
      name: `inst_${i}`,
      macroName: 'INVX1',
      placement: { placementType: 'PLACED' as const, x: i, y: i, orientation: 'N' as const },
      properties: [] as Array<[string, string]>,
    }));
    const bigDef = makeDef('huge_chip.def', 900_000);
    bigDef.data.components = largeComponents;

    const smallSample = makeTab({
      id: 'tab-1',
      sourceKey: 'sample:gcd_stdcell',
      title: 'GCD Sample',
    });
    const bigTab = makeTab({
      id: 'tab-2',
      title: 'huge_chip',
      lefFiles: [makeLef('huge.lef', 900_000)],
      defFile: bigDef,
    });

    // Measure size with full ASTs and cap storage below full size so Tier 2/3 fallback triggers
    const fullStorage = createMemoryStorage();
    saveWorkspaceCache(
      {
        ui: defaultCachedUiSettings(),
        activeTabId: 'tab-2',
        workspaceTabs: [smallSample, bigTab],
        recentlyClosedTabs: [],
      },
      fullStorage,
    );
    const fullLen = fullStorage.getItem(WORKSPACE_CACHE_KEY)!.length;

    const tightStorage = createMemoryStorage(Math.floor(fullLen * 0.45));
    const saved = saveWorkspaceCache(
      {
        ui: defaultCachedUiSettings(),
        activeTabId: 'tab-2',
        workspaceTabs: [smallSample, bigTab],
        recentlyClosedTabs: [],
      },
      tightStorage,
    );
    expect(saved).toBe(true);

    const restored = loadWorkspaceCache(tightStorage);
    expect(restored).not.toBeNull();
    expect(restored?.omittedTabTitles).toEqual(['huge_chip']);
    expect(restored?.activeTabId).toBe('tab-1');
    expect(restored?.workspaceTabs.map((t) => t.id)).toEqual(['tab-1']);
  });

  it('handles corrupted payloads gracefully and clears cache via removeWorkspaceCache', () => {
    const storage = createMemoryStorage();
    storage.setItem(WORKSPACE_CACHE_KEY, '{bad json');
    expect(loadWorkspaceCache(storage)).toBeNull();

    storage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify({ version: 99 }));
    expect(loadWorkspaceCache(storage)).toBeNull();

    expect(extractMaxTabSeq([{ id: 'tab-4' }, { id: 'custom' }, { id: 'tab-12' }])).toBe(12);

    removeWorkspaceCache(storage);
    expect(storage.getItem(WORKSPACE_CACHE_KEY)).toBeNull();
  });
});
