// SPDX-License-Identifier: MIT

import type {
  DrcViolation,
  LayerStyle,
  LoadedDefFile,
  LoadedLefFile,
  Measurement,
  TechData,
  TechLayerRule,
  TechPresetName,
  ViewMode,
  ViewerTool,
  VoltageConfig,
} from '@lefdef/core';
import type { CameraState, HitResult, SnapOptions } from '@lefdef/renderer';
import type { LeftSidebarTab, WorkspaceTabKind, WorkspaceTabSession } from './tabHelpers';

export const WORKSPACE_CACHE_KEY = 'lefdef-viewer:workspace-cache:v1';

const MAX_CACHE_CHARS = 4_200_000;
const INACTIVE_AST_BYTE_LIMIT = 512_000;
const MAX_SET_ITEMS = 1_000;
const MAX_DRC_ITEMS = 500;

export interface CachedUiSettings {
  canvasTheme: 'dark' | 'light';
  tool: ViewerTool;
  snapOptions: SnapOptions;
  showCellDetails: boolean;
  showComponentText: boolean;
  showPinText: boolean;
  showFlightlines: boolean;
  showRows: boolean;
  showTracks: boolean;
  showGCell: boolean;
  showBlockages: boolean;
  showRegions: boolean;
  showDieArea: boolean;
  showComponents: boolean;
  showPins: boolean;
  showNets: boolean;
  showSpecialNets: boolean;
  showMinimap: boolean;
  defListHeights: Record<'components' | 'pins' | 'nets', number | null>;
}

export interface SerializedTabSession {
  id: string;
  sourceKey?: string;
  explicitTitle?: string;
  title: string;
  kind: WorkspaceTabKind;
  metaLabel: string;
  lefFiles: LoadedLefFile[];
  defFile: LoadedDefFile | null;
  techData: TechData | null;
  techPreset: TechPresetName;
  mode: ViewMode;
  layerStyles: Record<string, LayerStyle>;
  voltageConfig: VoltageConfig;
  drcViolations: DrcViolation[];
  drcOverrides: Record<string, Partial<TechLayerRule>>;
  selectedDrcId: string | null;
  measurements: Measurement[];
  selectedCells: string[];
  selectedLefPins: string[];
  selectedLefObs: string[];
  selectedComponents: string[];
  selectedPins: string[];
  selectedNets: string[];
  inspectedObject: HitResult | null;
  leftTab: LeftSidebarTab;
  camera: CameraState | null;
  openedAt: number;
  deferredSampleKey?: string;
  oversizedOmitted?: boolean;
}

export interface WorkspaceCachePayload {
  version: 1;
  savedAt: number;
  ui: CachedUiSettings;
  activeTabId: string | null;
  workspaceTabs: SerializedTabSession[];
  recentlyClosedTabs: SerializedTabSession[];
}

export interface RestoredWorkspaceCache {
  ui: CachedUiSettings;
  activeTabId: string | null;
  workspaceTabs: WorkspaceTabSession[];
  recentlyClosedTabs: WorkspaceTabSession[];
  maxTabSeq: number;
  omittedTabTitles: string[];
}

export function defaultCachedUiSettings(): CachedUiSettings {
  return {
    canvasTheme: 'dark',
    tool: 'select',
    snapOptions: {
      enabled: true,
      vertex: true,
      pinCenter: true,
      edge: true,
      ortho: false,
    },
    showCellDetails: true,
    showComponentText: true,
    showPinText: true,
    showFlightlines: false,
    showRows: true,
    showTracks: false,
    showGCell: false,
    showBlockages: true,
    showRegions: true,
    showDieArea: true,
    showComponents: true,
    showPins: true,
    showNets: true,
    showSpecialNets: true,
    showMinimap: true,
    defListHeights: {
      components: null,
      pins: null,
      nets: null,
    },
  };
}

function estimateTabAstBytes(tab: WorkspaceTabSession): number {
  let total = 0;
  for (const lef of tab.lefFiles) {
    total += Number.isFinite(lef.byteSize) ? lef.byteSize : 0;
  }
  if (tab.defFile) {
    total += Number.isFinite(tab.defFile.byteSize) ? tab.defFile.byteSize : 0;
  }
  return total;
}

export function serializeTabSession(
  tab: WorkspaceTabSession,
  opts?: { omitAst?: boolean },
): SerializedTabSession {
  const isSample = Boolean(tab.sourceKey?.startsWith('sample:'));
  const omitAst = !isSample && Boolean(opts?.omitAst);

  return {
    id: tab.id,
    sourceKey: tab.sourceKey,
    explicitTitle: tab.explicitTitle,
    title: tab.title,
    kind: tab.kind,
    metaLabel: tab.metaLabel,
    lefFiles: isSample || omitAst ? [] : tab.lefFiles,
    defFile: isSample || omitAst ? null : tab.defFile,
    techData: isSample || omitAst ? null : tab.techData,
    techPreset: tab.techPreset,
    mode: tab.mode,
    layerStyles: tab.layerStyles,
    voltageConfig: tab.voltageConfig,
    drcViolations: tab.drcViolations.slice(0, MAX_DRC_ITEMS),
    drcOverrides: tab.drcOverrides,
    selectedDrcId: tab.selectedDrcId,
    measurements: tab.measurements,
    selectedCells: Array.from(tab.selectedCells).slice(0, MAX_SET_ITEMS),
    selectedLefPins: Array.from(tab.selectedLefPins).slice(0, MAX_SET_ITEMS),
    selectedLefObs: Array.from(tab.selectedLefObs).slice(0, MAX_SET_ITEMS),
    selectedComponents: Array.from(tab.selectedComponents).slice(0, MAX_SET_ITEMS),
    selectedPins: Array.from(tab.selectedPins).slice(0, MAX_SET_ITEMS),
    selectedNets: Array.from(tab.selectedNets).slice(0, MAX_SET_ITEMS),
    inspectedObject: tab.inspectedObject,
    leftTab: tab.leftTab,
    camera: tab.camera,
    openedAt: tab.openedAt,
    ...(isSample ? { deferredSampleKey: tab.sourceKey } : {}),
    ...(omitAst ? { oversizedOmitted: true } : {}),
  };
}

export function deserializeTabSession(raw: SerializedTabSession): WorkspaceTabSession {
  return {
    id: raw.id,
    sourceKey: raw.sourceKey ?? raw.deferredSampleKey,
    explicitTitle: raw.explicitTitle,
    title: raw.title,
    kind: raw.kind === 'design' ? 'design' : 'library',
    metaLabel: raw.metaLabel ?? '',
    lefFiles: Array.isArray(raw.lefFiles) ? raw.lefFiles : [],
    defFile: raw.defFile ?? null,
    techData: raw.techData ?? null,
    techPreset: raw.techPreset ?? 'auto',
    mode: raw.mode === 'def' ? 'def' : 'lef',
    layerStyles: raw.layerStyles && typeof raw.layerStyles === 'object' ? raw.layerStyles : {},
    voltageConfig: raw.voltageConfig,
    drcViolations: Array.isArray(raw.drcViolations) ? raw.drcViolations : [],
    drcOverrides:
      raw.drcOverrides && typeof raw.drcOverrides === 'object' ? raw.drcOverrides : {},
    selectedDrcId: raw.selectedDrcId ?? null,
    measurements: Array.isArray(raw.measurements) ? raw.measurements : [],
    selectedCells: new Set(Array.isArray(raw.selectedCells) ? raw.selectedCells : []),
    selectedLefPins: new Set(Array.isArray(raw.selectedLefPins) ? raw.selectedLefPins : []),
    selectedLefObs: new Set(Array.isArray(raw.selectedLefObs) ? raw.selectedLefObs : []),
    selectedComponents: new Set(
      Array.isArray(raw.selectedComponents) ? raw.selectedComponents : [],
    ),
    selectedPins: new Set(Array.isArray(raw.selectedPins) ? raw.selectedPins : []),
    selectedNets: new Set(Array.isArray(raw.selectedNets) ? raw.selectedNets : []),
    inspectedObject: raw.inspectedObject ?? null,
    leftTab: raw.leftTab ?? 'explorer',
    camera: raw.camera ?? null,
    openedAt: typeof raw.openedAt === 'number' ? raw.openedAt : Date.now(),
  };
}

export function extractMaxTabSeq(tabs: Array<{ id: string }>): number {
  let maxSeq = 0;
  for (const tab of tabs) {
    const match = /^tab-(\d+)$/.exec(tab.id);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) {
        maxSeq = n;
      }
    }
  }
  return maxSeq;
}

function tryWritePayload(
  storage: Pick<Storage, 'setItem'>,
  payload: WorkspaceCachePayload,
  enforceCharCap: boolean,
): boolean {
  try {
    const serialized = JSON.stringify(payload);
    if (enforceCharCap && serialized.length > MAX_CACHE_CHARS) {
      return false;
    }
    storage.setItem(WORKSPACE_CACHE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}

export function saveWorkspaceCache(
  input: {
    ui: CachedUiSettings;
    activeTabId: string | null;
    workspaceTabs: WorkspaceTabSession[];
    recentlyClosedTabs: WorkspaceTabSession[];
  },
  storage?: Pick<Storage, 'setItem'>,
): boolean {
  const targetStorage =
    storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!targetStorage) return false;

  const savedAt = Date.now();

  // Tier 1: Full inline AST on open user tabs + compact closed tabs
  const tier1Payload: WorkspaceCachePayload = {
    version: 1,
    savedAt,
    ui: input.ui,
    activeTabId: input.activeTabId,
    workspaceTabs: input.workspaceTabs.map((t) => serializeTabSession(t)),
    recentlyClosedTabs: input.recentlyClosedTabs.map((t) =>
      serializeTabSession(t, {
        omitAst: estimateTabAstBytes(t) > INACTIVE_AST_BYTE_LIMIT,
      }),
    ),
  };
  if (tryWritePayload(targetStorage, tier1Payload, true)) {
    return true;
  }

  // Tier 2: Prioritize active tab AST, omit oversized inactive tabs and closed tab ASTs
  const tier2Payload: WorkspaceCachePayload = {
    version: 1,
    savedAt,
    ui: input.ui,
    activeTabId: input.activeTabId,
    workspaceTabs: input.workspaceTabs.map((t) =>
      serializeTabSession(t, {
        omitAst:
          t.id !== input.activeTabId && estimateTabAstBytes(t) > INACTIVE_AST_BYTE_LIMIT,
      }),
    ),
    recentlyClosedTabs: input.recentlyClosedTabs.map((t) =>
      serializeTabSession(t, { omitAst: true }),
    ),
  };
  if (tryWritePayload(targetStorage, tier2Payload, true)) {
    return true;
  }

  // Tier 3: Preserve UI settings, sample tabs, and metadata while omitting oversized inline ASTs
  const tier3Payload: WorkspaceCachePayload = {
    version: 1,
    savedAt,
    ui: input.ui,
    activeTabId: input.activeTabId,
    workspaceTabs: input.workspaceTabs.map((t) => serializeTabSession(t, { omitAst: true })),
    recentlyClosedTabs: input.recentlyClosedTabs.map((t) =>
      serializeTabSession(t, { omitAst: true }),
    ),
  };
  return tryWritePayload(targetStorage, tier3Payload, false);
}

function mergeUiSettings(raw: Partial<CachedUiSettings> | undefined): CachedUiSettings {
  const defaults = defaultCachedUiSettings();
  if (!raw || typeof raw !== 'object') return defaults;

  const rawHeights =
    raw.defListHeights && typeof raw.defListHeights === 'object'
      ? raw.defListHeights
      : defaults.defListHeights;

  const sanitizeHeight = (v: unknown): number | null =>
    typeof v === 'number' && Number.isFinite(v) ? v : null;

  return {
    canvasTheme: raw.canvasTheme === 'light' ? 'light' : 'dark',
    tool:
      raw.tool === 'zoom-box' || raw.tool === 'ruler' || raw.tool === 'area'
        ? raw.tool
        : 'select',
    snapOptions:
      raw.snapOptions && typeof raw.snapOptions === 'object'
        ? {
            enabled: Boolean(raw.snapOptions.enabled ?? defaults.snapOptions.enabled),
            vertex: Boolean(raw.snapOptions.vertex ?? defaults.snapOptions.vertex),
            pinCenter: Boolean(raw.snapOptions.pinCenter ?? defaults.snapOptions.pinCenter),
            edge: Boolean(raw.snapOptions.edge ?? defaults.snapOptions.edge),
            ortho: Boolean(raw.snapOptions.ortho ?? defaults.snapOptions.ortho),
          }
        : defaults.snapOptions,
    showCellDetails: raw.showCellDetails ?? defaults.showCellDetails,
    showComponentText: raw.showComponentText ?? defaults.showComponentText,
    showPinText: raw.showPinText ?? defaults.showPinText,
    showFlightlines: raw.showFlightlines ?? defaults.showFlightlines,
    showRows: raw.showRows ?? defaults.showRows,
    showTracks: raw.showTracks ?? defaults.showTracks,
    showGCell: raw.showGCell ?? defaults.showGCell,
    showBlockages: raw.showBlockages ?? defaults.showBlockages,
    showRegions: raw.showRegions ?? defaults.showRegions,
    showDieArea: raw.showDieArea ?? defaults.showDieArea,
    showComponents: raw.showComponents ?? defaults.showComponents,
    showPins: raw.showPins ?? defaults.showPins,
    showNets: raw.showNets ?? defaults.showNets,
    showSpecialNets: raw.showSpecialNets ?? defaults.showSpecialNets,
    showMinimap: raw.showMinimap ?? defaults.showMinimap,
    defListHeights: {
      components: sanitizeHeight(rawHeights.components),
      pins: sanitizeHeight(rawHeights.pins),
      nets: sanitizeHeight(rawHeights.nets),
    },
  };
}

export function loadWorkspaceCache(
  storage?: Pick<Storage, 'getItem'>,
): RestoredWorkspaceCache | null {
  try {
    const targetStorage =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!targetStorage) return null;

    const rawStr = targetStorage.getItem(WORKSPACE_CACHE_KEY);
    if (!rawStr) return null;

    const parsed = JSON.parse(rawStr) as Partial<WorkspaceCachePayload>;
    if (!parsed || typeof parsed !== 'object' || parsed.version !== 1) {
      return null;
    }

    const rawOpen = Array.isArray(parsed.workspaceTabs) ? parsed.workspaceTabs : [];
    const rawClosed = Array.isArray(parsed.recentlyClosedTabs)
      ? parsed.recentlyClosedTabs
      : [];

    const omittedTabTitles: string[] = [];
    const workspaceTabs: WorkspaceTabSession[] = [];
    for (const item of rawOpen) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
      if (item.oversizedOmitted) {
        if (typeof item.title === 'string' && item.title) {
          omittedTabTitles.push(item.title);
        }
        continue;
      }
      workspaceTabs.push(deserializeTabSession(item));
    }

    const recentlyClosedTabs: WorkspaceTabSession[] = [];
    for (const item of rawClosed) {
      if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
      if (item.oversizedOmitted) continue;
      recentlyClosedTabs.push(deserializeTabSession(item));
    }

    let activeTabId =
      typeof parsed.activeTabId === 'string' ? parsed.activeTabId : null;
    if (activeTabId !== null && !workspaceTabs.some((t) => t.id === activeTabId)) {
      activeTabId =
        workspaceTabs.length > 0 ? workspaceTabs[workspaceTabs.length - 1].id : null;
    }

    return {
      ui: mergeUiSettings(parsed.ui),
      activeTabId,
      workspaceTabs,
      recentlyClosedTabs,
      maxTabSeq: extractMaxTabSeq([...workspaceTabs, ...recentlyClosedTabs]),
      omittedTabTitles,
    };
  } catch {
    return null;
  }
}

export function removeWorkspaceCache(storage?: Pick<Storage, 'removeItem'>): void {
  try {
    const targetStorage =
      storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    targetStorage?.removeItem(WORKSPACE_CACHE_KEY);
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}
