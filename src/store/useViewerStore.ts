// SPDX-License-Identifier: MIT

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createDefaultLayerStyle,
  getDefaultLayerColor,
  splitLayerKey,
  type BBox,
  type DrcViolation,
  type LayerFillMode,
  type LayerStyle,
  type LoadedDefFile,
  type LoadedLefFile,
  type Measurement,
  type TechData,
  type TechLayerRule,
  type TechPresetName,
  type ViewMode,
  type ViewerTool,
  type VoltageConfig,
} from '@lefdef/core';
import { initializeVoltageConfig } from '@lefdef/exporters';
import { extractTechFromLef, mergeTechData } from '@lefdef/parser';
import {
  buildRenderScene,
  type CameraState,
  type HitResult,
  type LayoutRenderer,
  type RenderScene,
  type SnapOptions,
} from '@lefdef/renderer';
import {
  deriveTabDescriptor,
  pushRecentlyClosed,
  shouldOpenInNewTab,
  type IngestOptions,
  type LeftSidebarTab,
  type WorkspaceTabKind,
  type WorkspaceTabSession,
} from './tabHelpers';
import {
  loadWorkspaceCache,
  removeWorkspaceCache,
  saveWorkspaceCache,
  type CachedUiSettings,
} from './workspaceCache';
import { parseFilesInWorker, runDrcInWorker } from '../workers/workerClient';
import { SAMPLE_SUITES, generateLargeDesignBenchmark } from '../samples/sampleDesigns';

export type { LeftSidebarTab, IngestOptions, WorkspaceTabKind, WorkspaceTabSession };

export interface ToastMessage {
  kind: 'success' | 'error' | 'info';
  message: string;
}

export interface LoadingProgress {
  active: boolean;
  stage: string;
  fileName: string;
  percent: number;
}

export type PreferencesPane = 'General' | 'Appearance' | 'Snapping';
export type CanvasTheme = 'dark' | 'light';
export type DefExplorerListKey = 'components' | 'pins' | 'nets';

export interface AlertDialogState {
  title: string;
  description: string;
  actionLabel: string;
  caution?: boolean;
  onAction?: () => void;
}

function collectAllLayerKeys(
  lefFiles: LoadedLefFile[],
  defFile: LoadedDefFile | null,
): Set<string> {
  const keys = new Set<string>();
  if (lefFiles.length > 0 || defFile) {
    keys.add('OUTLINE');
    keys.add('LABEL');
  }
  for (const lef of lefFiles) {
    for (const macro of lef.data.macros) {
      for (const pin of macro.pins) {
        for (const port of pin.ports) {
          for (const rect of port.rects) keys.add(`${rect.layer}.PIN`);
          for (const poly of port.polygons) keys.add(`${poly.layer}.PIN`);
          for (const path of port.paths) keys.add(`${path.layer}.PIN`);
        }
      }
      for (const obs of macro.obs) {
        for (const rect of obs.rects) keys.add(`${rect.layer}.OBS`);
        for (const poly of obs.polygons) keys.add(`${poly.layer}.OBS`);
      }
    }
  }
  if (defFile) {
    const def = defFile.data;
    for (const pin of def.pins) {
      for (const r of pin.rects) keys.add(`${r.layer}.PIN`);
      for (const p of pin.polygons) if (p.layer) keys.add(`${p.layer}.PIN`);
      for (const port of pin.ports) {
        for (const r of port.rects) keys.add(`${r.layer}.PIN`);
        for (const p of port.polygons) if (p.layer) keys.add(`${p.layer}.PIN`);
      }
    }
    for (const snet of def.specialNets) {
      for (const route of snet.routes) {
        keys.add(`${route.layer}.ROUTE`);
        for (const v of route.vias) {
          const viaDef = def.vias.find((dv) => dv.name === v.viaName);
          if (viaDef) {
            for (const vl of viaDef.layers) keys.add(`${vl.layerName}.VIA`);
          }
        }
      }
      for (const r of snet.rects) keys.add(`${r.layer}.ROUTE`);
      for (const p of snet.polygons) if (p.layer) keys.add(`${p.layer}.ROUTE`);
    }
    for (const net of def.nets) {
      for (const route of net.routes) {
        keys.add(`${route.layer}.ROUTE`);
        for (const v of route.vias) {
          const viaDef = def.vias.find((dv) => dv.name === v.viaName);
          if (viaDef) {
            for (const vl of viaDef.layers) keys.add(`${vl.layerName}.VIA`);
          }
        }
      }
    }
    for (const blk of def.blockages) {
      if (blk.kind === 'LAYER' && blk.layer) {
        keys.add(`${blk.layer}.OBS`);
      }
    }
  }
  return keys;
}

function buildLayerStyles(
  keys: Set<string>,
  existing: Record<string, LayerStyle>,
  preset: TechPresetName,
  tech: TechData | null,
): Record<string, LayerStyle> {
  const next: Record<string, LayerStyle> = {};
  for (const key of keys) {
    const prev = existing[key];
    if (prev) {
      next[key] = prev;
    } else {
      next[key] = createDefaultLayerStyle(key, preset, tech);
    }
  }
  return next;
}

function defaultVoltageConfig(): VoltageConfig {
  return {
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
  };
}

export interface ViewerContextValue {
  lefFiles: LoadedLefFile[];
  defFile: LoadedDefFile | null;
  techData: TechData | null;
  techPreset: TechPresetName;
  mode: ViewMode;
  setMode: (mode: ViewMode) => void;
  layerStyles: Record<string, LayerStyle>;
  tool: ViewerTool;
  setTool: (tool: ViewerTool) => void;
  snapOptions: SnapOptions;
  setSnapOptions: React.Dispatch<React.SetStateAction<SnapOptions>>;
  showCellDetails: boolean;
  setShowCellDetails: (v: boolean) => void;
  showComponentText: boolean;
  setShowComponentText: (v: boolean) => void;
  showPinText: boolean;
  setShowPinText: (v: boolean) => void;
  showFlightlines: boolean;
  setShowFlightlines: (v: boolean) => void;
  showRows: boolean;
  setShowRows: (v: boolean) => void;
  showTracks: boolean;
  setShowTracks: (v: boolean) => void;
  showGCell: boolean;
  setShowGCell: (v: boolean) => void;
  showBlockages: boolean;
  setShowBlockages: (v: boolean) => void;
  showRegions: boolean;
  setShowRegions: (v: boolean) => void;
  showDieArea: boolean;
  setShowDieArea: (v: boolean) => void;
  showComponents: boolean;
  setShowComponents: (v: boolean) => void;
  showPins: boolean;
  setShowPins: (v: boolean) => void;
  showNets: boolean;
  setShowNets: (v: boolean) => void;
  showSpecialNets: boolean;
  setShowSpecialNets: (v: boolean) => void;
  showMinimap: boolean;
  setShowMinimap: (v: boolean) => void;

  macroFilter: string;
  setMacroFilter: (v: string) => void;
  selectedCells: Set<string>;
  toggleSelectedCell: (name: string) => void;
  selectAllCells: () => void;
  clearSelectedCells: () => void;

  selectedLefPins: Set<string>;
  toggleSelectedLefPin: (id: string) => void;
  setSelectedLefPinsForMacro: (macroName: string, pinNames: string[], select: boolean) => void;

  selectedLefObs: Set<string>;
  toggleSelectedLefObs: (id: string) => void;
  setSelectedLefObsForMacro: (macroName: string, layers: string[], select: boolean) => void;

  selectedComponents: Set<string>;
  toggleSelectedComponent: (name: string) => void;
  selectAllComponents: () => void;
  clearSelectedComponents: () => void;

  selectedPins: Set<string>;
  toggleSelectedPin: (name: string) => void;
  selectAllPins: () => void;
  clearSelectedPins: () => void;

  selectedNets: Set<string>;
  toggleSelectedNet: (name: string) => void;
  selectAllNets: () => void;
  clearSelectedNets: () => void;

  inspectedObject: HitResult | null;
  setInspectedObject: (hit: HitResult | null) => void;

  drcViolations: DrcViolation[];
  drcOverrides: Record<string, Partial<TechLayerRule>>;
  setDrcOverride: (layer: string, patch: Partial<TechLayerRule>) => void;
  selectedDrcId: string | null;
  setSelectedDrcId: (id: string | null) => void;
  drcRunning: boolean;
  runBuiltInDrc: () => Promise<void>;
  clearDrc: () => void;

  measurements: Measurement[];
  addMeasurement: (m: Measurement) => void;
  toggleMeasurementVisibility: (id: string) => void;
  deleteMeasurement: (id: string) => void;
  clearMeasurements: () => void;

  voltageConfig: VoltageConfig;
  setVoltageConfig: React.Dispatch<React.SetStateAction<VoltageConfig>>;
  showVoltageModal: boolean;
  setShowVoltageModal: (v: boolean) => void;
  showExportImageModal: boolean;
  setShowExportImageModal: (v: boolean) => void;
  showLefDetailsModal: boolean;
  setShowLefDetailsModal: (v: boolean) => void;
  showDefDetailsModal: boolean;
  setShowDefDetailsModal: (v: boolean) => void;

  leftTab: LeftSidebarTab;
  setLeftTab: (tab: LeftSidebarTab) => void;
  leftSidebarOpen: boolean;
  setLeftSidebarOpen: (v: boolean) => void;
  rightSidebarOpen: boolean;
  setRightSidebarOpen: (v: boolean) => void;
  defListHeights: Record<DefExplorerListKey, number | null>;
  setDefListHeight: (key: DefExplorerListKey, height: number | null) => void;

  loading: LoadingProgress | null;
  toast: ToastMessage | null;
  setToast: (toast: ToastMessage | null) => void;

  canvasTheme: CanvasTheme;
  setCanvasTheme: (theme: CanvasTheme) => void;
  showPreferencesModal: boolean;
  setShowPreferencesModal: (v: boolean) => void;
  preferencesPane: PreferencesPane;
  setPreferencesPane: (pane: PreferencesPane) => void;
  showAboutModal: boolean;
  setShowAboutModal: (v: boolean) => void;
  showShortcutsModal: boolean;
  setShowShortcutsModal: (v: boolean) => void;
  showCommandPalette: boolean;
  setShowCommandPalette: (v: boolean) => void;
  alertDialog: AlertDialogState | null;
  setAlertDialog: (alert: AlertDialogState | null) => void;

  scene: RenderScene;
  rendererRef: React.MutableRefObject<LayoutRenderer | null>;
  fitTrigger: number;
  restoreCamera: { seq: number; camera: CameraState } | null;
  notifyCameraChange: (cam: CameraState) => void;
  requestFitToView: () => void;
  focusBBox: (bbox: BBox) => void;

  workspaceTabs: WorkspaceTabSession[];
  activeTabId: string | null;
  recentlyClosedTabs: WorkspaceTabSession[];
  switchWorkspaceTab: (id: string) => void;
  closeWorkspaceTab: (id: string) => void;
  openDashboardTab: () => void;
  reopenClosedTab: (id: string) => void;
  clearWorkspaceCache: () => void;

  toggleLayer: (key: string) => void;
  soloLayer: (key: string) => void;
  setLayerColor: (key: string, color: string) => void;
  setLayerOpacity: (key: string, opacity: number) => void;
  setLayerFillMode: (key: string, mode: LayerFillMode) => void;
  showAllLayers: () => void;
  hideAllLayers: () => void;
  showPowerOnlyLayers: () => void;
  showRoutingOnlyLayers: () => void;
  showPinsOnlyLayers: () => void;
  applyTechPreset: (preset: TechPresetName) => void;

  ingestFiles: (
    files: Array<{ name: string; content: string; byteSize: number }>,
    options?: IngestOptions,
  ) => Promise<void>;
  ingestBrowserFiles: (fileList: FileList | File[], options?: IngestOptions) => Promise<void>;
  removeLefFile: (id: string) => void;
  clearAllLefFiles: () => void;
  closeDefFile: () => void;
  closeWorkspace: () => void;
  loadSampleSuite: (suiteId: string) => Promise<void>;
  loadLargeBenchmark: (cellCount?: number) => Promise<void>;
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

export const ViewerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [initialCache] = useState(() => loadWorkspaceCache());
  const initialActiveTab = useMemo(() => {
    if (!initialCache?.activeTabId) return null;
    return initialCache.workspaceTabs.find((t) => t.id === initialCache.activeTabId) ?? null;
  }, [initialCache]);
  const initialHasInline = Boolean(
    initialActiveTab && (initialActiveTab.lefFiles.length > 0 || initialActiveTab.defFile !== null),
  );

  const [lefFiles, setLefFiles] = useState<LoadedLefFile[]>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.lefFiles : [],
  );
  const [defFile, setDefFile] = useState<LoadedDefFile | null>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.defFile : null,
  );
  const [techData, setTechData] = useState<TechData | null>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.techData : null,
  );
  const [techPreset, setTechPreset] = useState<TechPresetName>(() =>
    initialActiveTab ? initialActiveTab.techPreset : 'auto',
  );
  const [mode, setMode] = useState<ViewMode>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.mode : 'lef',
  );
  const [layerStyles, setLayerStyles] = useState<Record<string, LayerStyle>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.layerStyles : {},
  );

  const [tool, setTool] = useState<ViewerTool>(() => initialCache?.ui.tool ?? 'select');
  const [snapOptions, setSnapOptions] = useState<SnapOptions>(
    () =>
      initialCache?.ui.snapOptions ?? {
        enabled: true,
        vertex: true,
        pinCenter: true,
        edge: true,
        ortho: false,
      },
  );

  const [showCellDetails, setShowCellDetails] = useState(
    () => initialCache?.ui.showCellDetails ?? true,
  );
  const [showComponentText, setShowComponentText] = useState(
    () => initialCache?.ui.showComponentText ?? true,
  );
  const [showPinText, setShowPinText] = useState(() => initialCache?.ui.showPinText ?? true);
  const [showFlightlines, setShowFlightlines] = useState(
    () => initialCache?.ui.showFlightlines ?? false,
  );
  const [showRows, setShowRows] = useState(() => initialCache?.ui.showRows ?? true);
  const [showTracks, setShowTracks] = useState(() => initialCache?.ui.showTracks ?? false);
  const [showGCell, setShowGCell] = useState(() => initialCache?.ui.showGCell ?? false);
  const [showBlockages, setShowBlockages] = useState(
    () => initialCache?.ui.showBlockages ?? true,
  );
  const [showRegions, setShowRegions] = useState(() => initialCache?.ui.showRegions ?? true);
  const [showDieArea, setShowDieArea] = useState(() => initialCache?.ui.showDieArea ?? true);
  const [showComponents, setShowComponents] = useState(
    () => initialCache?.ui.showComponents ?? true,
  );
  const [showPins, setShowPins] = useState(() => initialCache?.ui.showPins ?? true);
  const [showNets, setShowNets] = useState(() => initialCache?.ui.showNets ?? true);
  const [showSpecialNets, setShowSpecialNets] = useState(
    () => initialCache?.ui.showSpecialNets ?? true,
  );
  const [showMinimap, setShowMinimap] = useState(() => initialCache?.ui.showMinimap ?? true);

  const [macroFilter, setMacroFilter] = useState('');
  const [selectedCells, setSelectedCells] = useState<Set<string>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.selectedCells : new Set(),
  );
  const [selectedLefPins, setSelectedLefPins] = useState<Set<string>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.selectedLefPins : new Set(),
  );
  const [selectedLefObs, setSelectedLefObs] = useState<Set<string>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.selectedLefObs : new Set(),
  );
  const [selectedComponents, setSelectedComponents] = useState<Set<string>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.selectedComponents : new Set(),
  );
  const [selectedPins, setSelectedPins] = useState<Set<string>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.selectedPins : new Set(),
  );
  const [selectedNets, setSelectedNets] = useState<Set<string>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.selectedNets : new Set(),
  );
  const [inspectedObject, setInspectedObject] = useState<HitResult | null>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.inspectedObject : null,
  );

  const [drcViolations, setDrcViolations] = useState<DrcViolation[]>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.drcViolations : [],
  );
  const [drcOverrides, setDrcOverrides] = useState<Record<string, Partial<TechLayerRule>>>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.drcOverrides : {},
  );
  const [selectedDrcId, setSelectedDrcId] = useState<string | null>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.selectedDrcId : null,
  );
  const [drcRunning, setDrcRunning] = useState(false);

  const [measurements, setMeasurements] = useState<Measurement[]>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.measurements : [],
  );
  const [voltageConfig, setVoltageConfig] = useState<VoltageConfig>(() =>
    initialHasInline && initialActiveTab?.voltageConfig
      ? initialActiveTab.voltageConfig
      : defaultVoltageConfig(),
  );
  const [showVoltageModal, setShowVoltageModal] = useState(false);
  const [showExportImageModal, setShowExportImageModal] = useState(false);
  const [showLefDetailsModal, setShowLefDetailsModal] = useState(false);
  const [showDefDetailsModal, setShowDefDetailsModal] = useState(false);

  const [leftTab, setLeftTab] = useState<LeftSidebarTab>(() =>
    initialHasInline && initialActiveTab ? initialActiveTab.leftTab : 'explorer',
  );
  const [leftSidebarOpen, setLeftSidebarOpenState] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [rightSidebarOpen, setRightSidebarOpenState] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );

  const setLeftSidebarOpen = useCallback((v: boolean) => {
    setLeftSidebarOpenState(v);
    if (v && typeof window !== 'undefined' && window.innerWidth < 768) {
      setRightSidebarOpenState(false);
    }
  }, []);

  const setRightSidebarOpen = useCallback((v: boolean) => {
    setRightSidebarOpenState(v);
    if (v && typeof window !== 'undefined' && window.innerWidth < 768) {
      setLeftSidebarOpenState(false);
    }
  }, []);

  const [defListHeights, setDefListHeights] = useState<Record<DefExplorerListKey, number | null>>(
    () =>
      initialCache?.ui.defListHeights ?? {
        components: null,
        pins: null,
        nets: null,
      },
  );

  const setDefListHeight = useCallback((key: DefExplorerListKey, height: number | null) => {
    setDefListHeights((prev) => (prev[key] === height ? prev : { ...prev, [key]: height }));
  }, []);

  const [loading, setLoading] = useState<LoadingProgress | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [fitTrigger, setFitTrigger] = useState(0);
  const [restoreCamera, setRestoreCamera] = useState<{ seq: number; camera: CameraState } | null>(
    () => (initialHasInline && initialActiveTab?.camera ? { seq: 1, camera: initialActiveTab.camera } : null),
  );

  const [workspaceTabs, setWorkspaceTabs] = useState<WorkspaceTabSession[]>(
    () => initialCache?.workspaceTabs ?? [],
  );
  const [activeTabId, setActiveTabId] = useState<string | null>(
    () => initialCache?.activeTabId ?? null,
  );
  const [recentlyClosedTabs, setRecentlyClosedTabs] = useState<WorkspaceTabSession[]>(
    () => initialCache?.recentlyClosedTabs ?? [],
  );

  const [canvasTheme, setCanvasTheme] = useState<CanvasTheme>(
    () => initialCache?.ui.canvasTheme ?? 'dark',
  );
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);
  const [preferencesPane, setPreferencesPane] = useState<PreferencesPane>('General');
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [alertDialog, setAlertDialog] = useState<AlertDialogState | null>(null);

  const rendererRef = useRef<LayoutRenderer | null>(null);
  const tabSeqRef = useRef(initialCache?.maxTabSeq ?? 0);
  const camSeqRef = useRef(initialHasInline && initialActiveTab?.camera ? 1 : 0);
  const lastCameraRef = useRef<CameraState | null>(
    initialActiveTab?.camera ?? null,
  );
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cachePausedRef = useRef(false);
  const rehydratingIdsRef = useRef<Set<string>>(new Set());

  const liveRef = useRef({
    activeTabId,
    workspaceTabs,
    recentlyClosedTabs,
    lefFiles,
    defFile,
    techData,
    techPreset,
    mode,
    layerStyles,
    voltageConfig,
    drcViolations,
    drcOverrides,
    selectedDrcId,
    measurements,
    selectedCells,
    selectedLefPins,
    selectedLefObs,
    selectedComponents,
    selectedPins,
    selectedNets,
    inspectedObject,
    leftTab,
  });
  liveRef.current = {
    activeTabId,
    workspaceTabs,
    recentlyClosedTabs,
    lefFiles,
    defFile,
    techData,
    techPreset,
    mode,
    layerStyles,
    voltageConfig,
    drcViolations,
    drcOverrides,
    selectedDrcId,
    measurements,
    selectedCells,
    selectedLefPins,
    selectedLefObs,
    selectedComponents,
    selectedPins,
    selectedNets,
    inspectedObject,
    leftTab,
  };

  const cachedUi = useMemo<CachedUiSettings>(
    () => ({
      canvasTheme,
      tool,
      snapOptions,
      showCellDetails,
      showComponentText,
      showPinText,
      showFlightlines,
      showRows,
      showTracks,
      showGCell,
      showBlockages,
      showRegions,
      showDieArea,
      showComponents,
      showPins,
      showNets,
      showSpecialNets,
      showMinimap,
      defListHeights,
    }),
    [
      canvasTheme,
      defListHeights,
      showBlockages,
      showCellDetails,
      showComponentText,
      showComponents,
      showDieArea,
      showFlightlines,
      showGCell,
      showMinimap,
      showNets,
      showPinText,
      showPins,
      showRegions,
      showRows,
      showSpecialNets,
      showTracks,
      snapOptions,
      tool,
    ],
  );
  const uiRef = useRef<CachedUiSettings>(cachedUi);
  uiRef.current = cachedUi;

  const buildSnapshotFromLive = useCallback(
    (meta: Pick<WorkspaceTabSession, 'id' | 'sourceKey' | 'explicitTitle' | 'openedAt'>): WorkspaceTabSession => {
      const cur = liveRef.current;
      const descriptor = deriveTabDescriptor(cur.lefFiles, cur.defFile, meta.explicitTitle);
      return {
        id: meta.id,
        sourceKey: meta.sourceKey,
        explicitTitle: meta.explicitTitle,
        title: descriptor.title,
        kind: descriptor.kind,
        metaLabel: descriptor.metaLabel,
        lefFiles: cur.lefFiles,
        defFile: cur.defFile,
        techData: cur.techData,
        techPreset: cur.techPreset,
        mode: cur.mode,
        layerStyles: cur.layerStyles,
        voltageConfig: cur.voltageConfig,
        drcViolations: cur.drcViolations,
        drcOverrides: cur.drcOverrides,
        selectedDrcId: cur.selectedDrcId,
        measurements: cur.measurements,
        selectedCells: cur.selectedCells,
        selectedLefPins: cur.selectedLefPins,
        selectedLefObs: cur.selectedLefObs,
        selectedComponents: cur.selectedComponents,
        selectedPins: cur.selectedPins,
        selectedNets: cur.selectedNets,
        inspectedObject: cur.inspectedObject,
        leftTab: cur.leftTab,
        camera: rendererRef.current?.getCamera() ?? lastCameraRef.current,
        openedAt: meta.openedAt,
      };
    },
    [],
  );

  const snapshotActiveIntoTabs = useCallback(
    (tabs: WorkspaceTabSession[]): WorkspaceTabSession[] => {
      const activeId = liveRef.current.activeTabId;
      if (!activeId) return tabs;
      const existing = tabs.find((t) => t.id === activeId);
      if (!existing) return tabs;
      const snap = buildSnapshotFromLive({
        id: existing.id,
        sourceKey: existing.sourceKey,
        explicitTitle: existing.explicitTitle,
        openedAt: existing.openedAt,
      });
      return tabs.map((t) => (t.id === activeId ? snap : t));
    },
    [buildSnapshotFromLive],
  );

  const flushWorkspaceCache = useCallback(() => {
    if (cachePausedRef.current) return;
    const cur = liveRef.current;
    saveWorkspaceCache({
      ui: uiRef.current,
      activeTabId: cur.activeTabId,
      workspaceTabs: snapshotActiveIntoTabs(cur.workspaceTabs),
      recentlyClosedTabs: cur.recentlyClosedTabs,
    });
  }, [snapshotActiveIntoTabs]);

  const scheduleCacheSave = useCallback(() => {
    cachePausedRef.current = false;
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      flushWorkspaceCache();
    }, 450);
  }, [flushWorkspaceCache]);

  const notifyCameraChange = useCallback(
    (cam: CameraState) => {
      lastCameraRef.current = cam;
      scheduleCacheSave();
    },
    [scheduleCacheSave],
  );

  const clearWorkspaceCache = useCallback(() => {
    cachePausedRef.current = true;
    if (saveTimerRef.current !== null) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    removeWorkspaceCache();
    setToast({
      kind: 'info',
      message: 'Cleared saved workspace cache from browser storage',
    });
  }, []);

  const clearActiveStage = useCallback(() => {
    setActiveTabId(null);
    setRestoreCamera(null);
    lastCameraRef.current = null;
    setLefFiles([]);
    setDefFile(null);
    setTechData(null);
    setLayerStyles({});
    setDrcViolations([]);
    setDrcOverrides({});
    setSelectedDrcId(null);
    setMeasurements([]);
    setInspectedObject(null);
    setSelectedCells(new Set());
    setSelectedComponents(new Set());
    setSelectedPins(new Set());
    setSelectedNets(new Set());
    setSelectedLefPins(new Set());
    setSelectedLefObs(new Set());
    setVoltageConfig(defaultVoltageConfig());
    setMode('lef');
  }, []);

  const hydrateTabToStage = useCallback((tab: WorkspaceTabSession) => {
    lastCameraRef.current = tab.camera ?? null;
    setActiveTabId(tab.id);
    setLefFiles(tab.lefFiles);
    setDefFile(tab.defFile);
    setTechData(tab.techData);
    setTechPreset(tab.techPreset);
    setMode(tab.mode);
    setLayerStyles(tab.layerStyles);
    setVoltageConfig(tab.voltageConfig ?? defaultVoltageConfig());
    setDrcViolations(tab.drcViolations);
    setDrcOverrides(tab.drcOverrides);
    setSelectedDrcId(tab.selectedDrcId);
    setMeasurements(tab.measurements);
    setSelectedCells(tab.selectedCells);
    setSelectedLefPins(tab.selectedLefPins);
    setSelectedLefObs(tab.selectedLefObs);
    setSelectedComponents(tab.selectedComponents);
    setSelectedPins(tab.selectedPins);
    setSelectedNets(tab.selectedNets);
    setInspectedObject(tab.inspectedObject);
    setLeftTab(tab.leftTab);
    if (tab.camera) {
      setRestoreCamera({ seq: ++camSeqRef.current, camera: tab.camera });
    } else {
      setRestoreCamera(null);
      setFitTrigger((n) => n + 1);
    }
  }, []);

  const rehydrateDeferredSampleTab = useCallback(
    async (tab: WorkspaceTabSession) => {
      if (!tab.sourceKey?.startsWith('sample:')) return;
      if (tab.lefFiles.length > 0 || tab.defFile !== null) return;
      if (rehydratingIdsRef.current.has(tab.id)) return;
      rehydratingIdsRef.current.add(tab.id);

      try {
        const key = tab.sourceKey;
        const isBench = key.startsWith('sample:benchmark_');
        let rawFiles: Array<{ name: string; content: string; byteSize: number }> = [];
        let displayName = tab.title;

        if (isBench) {
          const count = Number.parseInt(key.replace('sample:benchmark_', ''), 10) || 25000;
          rawFiles = generateLargeDesignBenchmark(count).map((f) => ({
            name: f.name,
            content: f.content,
            byteSize: f.content.length,
          }));
          displayName = `${count.toLocaleString()}-Cell Benchmark`;
        } else {
          const suiteId = key.replace('sample:', '');
          const suite = SAMPLE_SUITES.find((s) => s.id === suiteId);
          if (!suite) return;
          rawFiles = suite.files.map((f) => ({
            name: f.name,
            content: f.content,
            byteSize: f.content.length,
          }));
          displayName = suite.name;
        }

        setLoading({
          active: true,
          stage: `Restoring ${displayName}…`,
          fileName: rawFiles[0]?.name ?? displayName,
          percent: 5,
        });

        const res = await parseFilesInWorker(rawFiles, (ev) => {
          setLoading({
            active: true,
            stage: ev.stage,
            fileName: ev.fileName,
            percent: ev.percent,
          });
        });

        let nextTech: TechData | null = null;
        for (const lef of res.lefFiles) {
          if (lef.data.layers.length > 0 || lef.data.sites.length > 0 || lef.data.manufacturingGrid) {
            nextTech = mergeTechData(nextTech, extractTechFromLef(lef.data, lef.name));
          }
        }
        if (res.tech) {
          nextTech = mergeTechData(nextTech, res.tech);
        }

        const nextDef = res.defFiles[res.defFiles.length - 1] ?? null;
        const keys = collectAllLayerKeys(res.lefFiles, nextDef);
        const defaultStyles = buildLayerStyles(keys, {}, tab.techPreset, nextTech);
        const mergedStyles: Record<string, LayerStyle> = { ...defaultStyles };
        for (const [k, savedStyle] of Object.entries(tab.layerStyles)) {
          if (mergedStyles[k]) {
            mergedStyles[k] = { ...mergedStyles[k], ...savedStyle };
          }
        }

        const nextVoltage =
          tab.voltageConfig ??
          (res.lefFiles.length > 0
            ? initializeVoltageConfig(
                res.lefFiles[0].data,
                res.lefFiles[0].name.replace(/\.[^.]+$/, ''),
              )
            : defaultVoltageConfig());

        const hydratedTab: WorkspaceTabSession = {
          ...tab,
          lefFiles: res.lefFiles,
          defFile: nextDef,
          techData: nextTech,
          layerStyles: mergedStyles,
          voltageConfig: nextVoltage,
        };

        setWorkspaceTabs((prev) =>
          prev.map((t) => (t.id === tab.id ? hydratedTab : t)),
        );
        if (liveRef.current.activeTabId === tab.id) {
          hydrateTabToStage(hydratedTab);
        }

        if (key === 'sample:drc_showcase' && tab.drcViolations.length === 0) {
          setDrcRunning(true);
          try {
            const violations = await runDrcInWorker({
              lefFiles: res.lefFiles.map((f) => f.data),
              def: nextDef?.data ?? null,
              tech: nextTech,
              ruleOverrides: tab.drcOverrides,
            });
            setWorkspaceTabs((prev) =>
              prev.map((t) => (t.id === tab.id ? { ...t, drcViolations: violations } : t)),
            );
            if (liveRef.current.activeTabId === tab.id) {
              setDrcViolations(violations);
            }
          } finally {
            setDrcRunning(false);
          }
        }
      } finally {
        rehydratingIdsRef.current.delete(tab.id);
        setLoading(null);
      }
    },
    [hydrateTabToStage],
  );

  const switchWorkspaceTab = useCallback(
    (id: string) => {
      const cur = liveRef.current;
      if (id === cur.activeTabId) return;
      const target = cur.workspaceTabs.find((t) => t.id === id);
      if (!target) return;
      const updatedTabs = snapshotActiveIntoTabs(cur.workspaceTabs);
      setWorkspaceTabs(updatedTabs);
      hydrateTabToStage(target);
      if (target.lefFiles.length === 0 && target.defFile === null && target.sourceKey?.startsWith('sample:')) {
        void rehydrateDeferredSampleTab(target);
      }
    },
    [hydrateTabToStage, rehydrateDeferredSampleTab, snapshotActiveIntoTabs],
  );

  const openDashboardTab = useCallback(() => {
    const cur = liveRef.current;
    if (cur.activeTabId !== null) {
      setWorkspaceTabs(snapshotActiveIntoTabs(cur.workspaceTabs));
    }
    clearActiveStage();
  }, [clearActiveStage, snapshotActiveIntoTabs]);

  const closeWorkspaceTab = useCallback(
    (id: string) => {
      const cur = liveRef.current;
      const idx = cur.workspaceTabs.findIndex((t) => t.id === id);
      if (idx === -1) return;
      const existing = cur.workspaceTabs[idx];
      const closedSnap =
        id === cur.activeTabId
          ? buildSnapshotFromLive({
              id: existing.id,
              sourceKey: existing.sourceKey,
              explicitTitle: existing.explicitTitle,
              openedAt: existing.openedAt,
            })
          : existing;
      const remaining = cur.workspaceTabs.filter((t) => t.id !== id);
      setWorkspaceTabs(remaining);
      setRecentlyClosedTabs((prev) => pushRecentlyClosed(prev, closedSnap));

      if (id === cur.activeTabId) {
        if (remaining.length > 0) {
          const nextTab = remaining[Math.min(idx, remaining.length - 1)];
          hydrateTabToStage(nextTab);
          if (nextTab.lefFiles.length === 0 && nextTab.defFile === null && nextTab.sourceKey?.startsWith('sample:')) {
            void rehydrateDeferredSampleTab(nextTab);
          }
        } else {
          clearActiveStage();
        }
      }
    },
    [buildSnapshotFromLive, clearActiveStage, hydrateTabToStage, rehydrateDeferredSampleTab],
  );

  const reopenClosedTab = useCallback(
    (id: string) => {
      const cur = liveRef.current;
      const target = cur.recentlyClosedTabs.find((t) => t.id === id);
      if (!target) return;
      setRecentlyClosedTabs((prev) => prev.filter((t) => t.id !== id));
      const baseTabs = snapshotActiveIntoTabs(cur.workspaceTabs);
      const alreadyOpen = baseTabs.find((t) => t.id === target.id);
      if (alreadyOpen) {
        setWorkspaceTabs(baseTabs);
        hydrateTabToStage(alreadyOpen);
        if (
          alreadyOpen.lefFiles.length === 0 &&
          alreadyOpen.defFile === null &&
          alreadyOpen.sourceKey?.startsWith('sample:')
        ) {
          void rehydrateDeferredSampleTab(alreadyOpen);
        }
        return;
      }
      setWorkspaceTabs([...baseTabs, target]);
      hydrateTabToStage(target);
      if (target.lefFiles.length === 0 && target.defFile === null && target.sourceKey?.startsWith('sample:')) {
        void rehydrateDeferredSampleTab(target);
      }
    },
    [hydrateTabToStage, rehydrateDeferredSampleTab, snapshotActiveIntoTabs],
  );

  // Rehydrate deferred sample tab on initial reload + surface quota omission notices once
  const initHandledRef = useRef(false);
  useEffect(() => {
    if (initHandledRef.current) return;
    initHandledRef.current = true;
    if (initialActiveTab && initialActiveTab.lefFiles.length === 0 && initialActiveTab.defFile === null && initialActiveTab.sourceKey?.startsWith('sample:')) {
      void rehydrateDeferredSampleTab(initialActiveTab);
    } else if (initialCache?.omittedTabTitles && initialCache.omittedTabTitles.length > 0) {
      setToast({
        kind: 'info',
        message: `Large workspace file(s) could not be cached locally (${initialCache.omittedTabTitles.join(', ')}). Re-drop them to restore.`,
      });
    }
  }, [initialActiveTab, initialCache, rehydrateDeferredSampleTab]);

  // Debounced auto-save to localStorage whenever workspace state or UI preferences change
  const didMountSaveRef = useRef(false);
  useEffect(() => {
    if (!didMountSaveRef.current) {
      didMountSaveRef.current = true;
      return;
    }
    scheduleCacheSave();
    return () => {
      if (saveTimerRef.current !== null) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    activeTabId,
    cachedUi,
    defFile,
    drcOverrides,
    drcViolations,
    layerStyles,
    leftTab,
    lefFiles,
    measurements,
    mode,
    recentlyClosedTabs,
    scheduleCacheSave,
    selectedCells,
    selectedComponents,
    selectedDrcId,
    selectedLefObs,
    selectedLefPins,
    selectedNets,
    selectedPins,
    techData,
    techPreset,
    voltageConfig,
    workspaceTabs,
  ]);

  // Flush cache immediately on accidental tab close, reload, or page hide
  useEffect(() => {
    const onUnloadOrHide = () => {
      flushWorkspaceCache();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushWorkspaceCache();
      }
    };
    window.addEventListener('pagehide', onUnloadOrHide);
    window.addEventListener('beforeunload', onUnloadOrHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', onUnloadOrHide);
      window.removeEventListener('beforeunload', onUnloadOrHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [flushWorkspaceCache]);

  const requestFitToView = useCallback(() => {
    setFitTrigger((n) => n + 1);
    rendererRef.current?.fitToView();
  }, []);

  const focusBBox = useCallback((bbox: BBox) => {
    rendererRef.current?.focusBBox(bbox);
  }, []);

  const scene = useMemo<RenderScene>(() => {
    return buildRenderScene({
      lefFiles,
      def: defFile?.data ?? null,
      tech: techData,
      mode,
      selectedCells,
    });
  }, [lefFiles, defFile, techData, mode, selectedCells]);

  const syncLayerStyles = useCallback(
    (
      nextLefs: LoadedLefFile[],
      nextDef: LoadedDefFile | null,
      nextTech: TechData | null,
      preset: TechPresetName,
      preserveExisting = true,
    ) => {
      const keys = collectAllLayerKeys(nextLefs, nextDef);
      setLayerStyles((prev) =>
        buildLayerStyles(keys, preserveExisting ? prev : {}, preset, nextTech),
      );
    },
    [],
  );

  const ingestFiles = useCallback(
    async (
      inputs: Array<{ name: string; content: string; byteSize: number }>,
      options?: IngestOptions,
    ) => {
      if (inputs.length === 0) return;
      setLoading({
        active: true,
        stage: 'Parsing files…',
        fileName: inputs[0].name,
        percent: 5,
      });

      try {
        const res = await parseFilesInWorker(inputs, (ev) => {
          setLoading({
            active: true,
            stage: ev.stage,
            fileName: ev.fileName,
            percent: ev.percent,
          });
        });

        const cur = liveRef.current;
        const curTab = cur.workspaceTabs.find((t) => t.id === cur.activeTabId) ?? null;
        const parsedDef = res.defFiles[res.defFiles.length - 1] ?? null;

        const openNew = shouldOpenInNewTab({
          activeTabId: cur.activeTabId,
          activeSourceKey: curTab?.sourceKey,
          activeHasDef: cur.defFile !== null,
          activeLefCount: cur.lefFiles.length,
          incomingHasDef: parsedDef !== null,
          incomingLefCount: res.lefFiles.length,
          mergeIntoActive: options?.mergeIntoActive,
        });

        if (openNew) {
          // Guard against creating an empty tab when only non-layout files/errors arrive on dashboard
          if (res.lefFiles.length === 0 && parsedDef === null) {
            if (res.tech) {
              setTechData((prev) => mergeTechData(prev, res.tech!));
            }
            if (res.warnings.length > 0) {
              setToast({ kind: 'error', message: res.warnings.join('\n') });
            } else {
              setToast({
                kind: 'info',
                message: 'Loaded overlay metadata. Open a LEF library or DEF layout to view geometry.',
              });
            }
            return;
          }

          // Snapshot outgoing active tab if any before switching to the new tab
          const baseTabs = snapshotActiveIntoTabs(cur.workspaceTabs);

          // Inherit user's active LEF library when opening a standalone DEF onto a non-sample tab
          const inheritLefs =
            parsedDef !== null &&
            res.lefFiles.length === 0 &&
            cur.lefFiles.length > 0 &&
            !curTab?.sourceKey?.startsWith('sample:');

          const baseLefs = inheritLefs ? cur.lefFiles : [];
          const existingHashes = new Set(baseLefs.map((f) => f.hash));
          const addedLefs: LoadedLefFile[] = [];
          const skippedNames: string[] = [];

          for (const lef of res.lefFiles) {
            if (existingHashes.has(lef.hash)) {
              skippedNames.push(lef.name);
              continue;
            }
            existingHashes.add(lef.hash);
            addedLefs.push(lef);
          }

          const nextLefs = [...baseLefs, ...addedLefs];
          const nextDef = parsedDef;

          let nextTech: TechData | null = inheritLefs ? cur.techData : null;
          for (const lef of addedLefs) {
            if (lef.data.layers.length > 0 || lef.data.sites.length > 0 || lef.data.manufacturingGrid) {
              const extracted = extractTechFromLef(lef.data, lef.name);
              nextTech = mergeTechData(nextTech, extracted);
            }
          }
          if (res.tech) {
            nextTech = mergeTechData(nextTech, res.tech);
          }

          const nextPreset = cur.techPreset;
          const keys = collectAllLayerKeys(nextLefs, nextDef);
          const nextLayerStyles = buildLayerStyles(keys, {}, nextPreset, nextTech);
          const nextVoltage =
            nextLefs.length > 0
              ? initializeVoltageConfig(nextLefs[0].data, nextLefs[0].name.replace(/\.[^.]+$/, ''))
              : defaultVoltageConfig();
          const nextMode: ViewMode = nextDef ? 'def' : 'lef';
          const nextLeftTab: LeftSidebarTab = res.drcViolations.length > 0 ? 'drc' : 'explorer';
          const descriptor = deriveTabDescriptor(nextLefs, nextDef);
          const newTabId = `tab-${++tabSeqRef.current}`;

          const newTab: WorkspaceTabSession = {
            id: newTabId,
            title: descriptor.title,
            kind: descriptor.kind,
            metaLabel: descriptor.metaLabel,
            lefFiles: nextLefs,
            defFile: nextDef,
            techData: nextTech,
            techPreset: nextPreset,
            mode: nextMode,
            layerStyles: nextLayerStyles,
            voltageConfig: nextVoltage,
            drcViolations: res.drcViolations,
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
            leftTab: nextLeftTab,
            camera: null,
            openedAt: Date.now(),
          };

          setWorkspaceTabs([...baseTabs, newTab]);
          hydrateTabToStage(newTab);

          if (res.warnings.length > 0) {
            setToast({ kind: 'error', message: res.warnings.join('\n') });
          } else {
            const parts: string[] = [];
            if (addedLefs.length > 0) {
              const macroTotal = addedLefs.reduce((acc, f) => acc + f.data.macros.length, 0);
              parts.push(`${addedLefs.length} LEF (${macroTotal} macros)`);
            } else if (inheritLefs) {
              parts.push(`linked ${baseLefs.length} LEF`);
            }
            if (parsedDef) {
              parts.push(
                `DEF ${parsedDef.data.designName} (${parsedDef.data.components.length} comps, ${parsedDef.data.nets.length} nets)`,
              );
            }
            if (res.tech) parts.push(`Tech (${res.tech.name})`);
            if (res.drcViolations.length > 0) parts.push(`${res.drcViolations.length} DRC items`);
            if (skippedNames.length > 0) parts.push(`Skipped ${skippedNames.length} duplicate LEF`);
            setToast({
              kind: 'success',
              message: `Loaded ${parts.join(' • ')}`,
            });
          }
          return;
        }

        // Merge into the currently active tab
        const existingHashes = new Set(cur.lefFiles.map((f) => f.hash));
        const addedLefs: LoadedLefFile[] = [];
        const skippedNames: string[] = [];

        for (const lef of res.lefFiles) {
          if (existingHashes.has(lef.hash)) {
            skippedNames.push(lef.name);
            continue;
          }
          existingHashes.add(lef.hash);
          addedLefs.push(lef);
        }

        const nextLefs = [...cur.lefFiles, ...addedLefs];
        const nextDef = parsedDef ?? cur.defFile;

        let nextTech = cur.techData;
        for (const lef of addedLefs) {
          if (lef.data.layers.length > 0 || lef.data.sites.length > 0 || lef.data.manufacturingGrid) {
            const extracted = extractTechFromLef(lef.data, lef.name);
            nextTech = mergeTechData(nextTech, extracted);
          }
        }
        if (res.tech) {
          nextTech = mergeTechData(nextTech, res.tech);
        }

        const nextPreset = cur.techPreset;
        const keys = collectAllLayerKeys(nextLefs, nextDef);

        setLefFiles(nextLefs);
        setDefFile(nextDef);
        setTechData(nextTech);

        setLayerStyles((prev) => {
          const basePrev = res.tech ? {} : prev;
          const built = buildLayerStyles(keys, basePrev, nextPreset, nextTech);
          if (res.tech) {
            for (const [k, v] of Object.entries(prev)) {
              if (built[k]) {
                built[k] = { ...built[k], visible: v.visible };
              }
            }
          }
          return built;
        });

        if (cur.lefFiles.length === 0 && addedLefs.length > 0) {
          const firstLef = addedLefs[0];
          const stem = firstLef.name.replace(/\.[^.]+$/, '');
          setVoltageConfig(initializeVoltageConfig(firstLef.data, stem));
        }

        const nextDrc = parsedDef
          ? res.drcViolations
          : res.drcViolations.length > 0
            ? res.drcViolations
            : cur.drcViolations;

        if (res.drcViolations.length > 0) {
          setDrcViolations(res.drcViolations);
          setLeftTab('drc');
        }

        const nextMode: ViewMode = parsedDef
          ? 'def'
          : addedLefs.length > 0 && !nextDef
            ? 'lef'
            : cur.mode;

        if (parsedDef) {
          setMode('def');
          setSelectedCells(new Set());
          setSelectedComponents(new Set());
          setSelectedPins(new Set());
          setSelectedNets(new Set());
          setDrcViolations(res.drcViolations);
        } else if (addedLefs.length > 0 && !nextDef) {
          setMode('lef');
        }

        if (cur.activeTabId) {
          const updatedDesc = deriveTabDescriptor(nextLefs, nextDef, curTab?.explicitTitle);
          setWorkspaceTabs((prev) =>
            prev.map((t) =>
              t.id === cur.activeTabId
                ? {
                    ...t,
                    title: updatedDesc.title,
                    kind: updatedDesc.kind,
                    metaLabel: updatedDesc.metaLabel,
                    lefFiles: nextLefs,
                    defFile: nextDef,
                    techData: nextTech,
                    mode: nextMode,
                    drcViolations: nextDrc,
                  }
                : t,
            ),
          );
        }

        if (res.warnings.length > 0) {
          setToast({
            kind: 'error',
            message: res.warnings.join('\n'),
          });
        } else {
          const parts: string[] = [];
          if (addedLefs.length > 0) {
            const macroTotal = addedLefs.reduce((acc, f) => acc + f.data.macros.length, 0);
            parts.push(`${addedLefs.length} LEF (${macroTotal} macros)`);
          }
          if (parsedDef) {
            parts.push(
              `DEF ${parsedDef.data.designName} (${parsedDef.data.components.length} comps, ${parsedDef.data.nets.length} nets)`,
            );
          }
          if (res.tech) parts.push(`Tech (${res.tech.name})`);
          if (res.drcViolations.length > 0) parts.push(`${res.drcViolations.length} DRC items`);
          if (skippedNames.length > 0) parts.push(`Skipped ${skippedNames.length} duplicate LEF`);
          setToast({
            kind: 'success',
            message: `Loaded ${parts.join(' • ')}`,
          });
        }

        setFitTrigger((n) => n + 1);
      } catch (err) {
        setToast({
          kind: 'error',
          message: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setLoading(null);
      }
    },
    [hydrateTabToStage, snapshotActiveIntoTabs],
  );

  const ingestBrowserFiles = useCallback(
    async (fileList: FileList | File[], options?: IngestOptions) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;
      setLoading({
        active: true,
        stage: 'Reading files…',
        fileName: files[0].name,
        percent: 2,
      });
      const loaded = await Promise.all(
        files.map(async (file) => ({
          name: file.name,
          content: await file.text(),
          byteSize: file.size,
        })),
      );
      await ingestFiles(loaded, options);
    },
    [ingestFiles],
  );

  const removeLefFile = useCallback(
    (id: string) => {
      const nextLefs = lefFiles.filter((f) => f.id !== id);
      if (nextLefs.length === 0 && !defFile && activeTabId) {
        closeWorkspaceTab(activeTabId);
        return;
      }
      setLefFiles(nextLefs);
      syncLayerStyles(nextLefs, defFile, techData, techPreset, true);
      if (nextLefs.length === 0 && !defFile) {
        setLayerStyles({});
        setSelectedCells(new Set());
      }
      if (activeTabId) {
        setWorkspaceTabs((prev) =>
          prev.map((t) => {
            if (t.id !== activeTabId) return t;
            const desc = deriveTabDescriptor(nextLefs, defFile, t.explicitTitle);
            return {
              ...t,
              title: desc.title,
              kind: desc.kind,
              metaLabel: desc.metaLabel,
              lefFiles: nextLefs,
            };
          }),
        );
      }
    },
    [activeTabId, closeWorkspaceTab, lefFiles, defFile, techData, techPreset, syncLayerStyles],
  );

  const clearAllLefFiles = useCallback(() => {
    if (!defFile && activeTabId) {
      closeWorkspaceTab(activeTabId);
      return;
    }
    setLefFiles([]);
    setSelectedCells(new Set());
    setSelectedLefPins(new Set());
    setSelectedLefObs(new Set());
    syncLayerStyles([], defFile, techData, techPreset, false);
    if (activeTabId) {
      setWorkspaceTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId) return t;
          const desc = deriveTabDescriptor([], defFile, t.explicitTitle);
          return {
            ...t,
            title: desc.title,
            kind: desc.kind,
            metaLabel: desc.metaLabel,
            lefFiles: [],
          };
        }),
      );
    }
  }, [activeTabId, closeWorkspaceTab, defFile, techData, techPreset, syncLayerStyles]);

  const closeDefFile = useCallback(() => {
    if (lefFiles.length === 0 && activeTabId) {
      closeWorkspaceTab(activeTabId);
      return;
    }
    setDefFile(null);
    setSelectedComponents(new Set());
    setSelectedPins(new Set());
    setSelectedNets(new Set());
    setDrcViolations([]);
    setSelectedDrcId(null);
    setMode('lef');
    syncLayerStyles(lefFiles, null, techData, techPreset, true);
    setFitTrigger((n) => n + 1);
    if (activeTabId) {
      setWorkspaceTabs((prev) =>
        prev.map((t) => {
          if (t.id !== activeTabId) return t;
          const desc = deriveTabDescriptor(lefFiles, null, undefined);
          return {
            ...t,
            explicitTitle: undefined,
            title: desc.title,
            kind: desc.kind,
            metaLabel: desc.metaLabel,
            defFile: null,
            mode: 'lef',
            drcViolations: [],
          };
        }),
      );
    }
  }, [activeTabId, closeWorkspaceTab, lefFiles, techData, techPreset, syncLayerStyles]);

  const closeWorkspace = useCallback(() => {
    const cur = liveRef.current;
    const allTabs = snapshotActiveIntoTabs(cur.workspaceTabs);
    if (allTabs.length > 0) {
      setRecentlyClosedTabs((prev) => pushRecentlyClosed(prev, allTabs));
    }
    setWorkspaceTabs([]);
    clearActiveStage();
  }, [clearActiveStage, snapshotActiveIntoTabs]);

  const loadSampleSuite = useCallback(
    async (suiteId: string) => {
      const suite = SAMPLE_SUITES.find((s) => s.id === suiteId);
      if (!suite) return;
      const sourceKey = `sample:${suiteId}`;
      const cur = liveRef.current;
      const existing = cur.workspaceTabs.find((t) => t.sourceKey === sourceKey);
      if (existing) {
        if (cur.activeTabId === existing.id) {
          setToast({ kind: 'info', message: `${suite.name} is already open` });
          return;
        }
        setWorkspaceTabs(snapshotActiveIntoTabs(cur.workspaceTabs));
        hydrateTabToStage(existing);
        setToast({ kind: 'info', message: `Switched to ${suite.name}` });
        return;
      }

      setLoading({
        active: true,
        stage: `Loading ${suite.name}…`,
        fileName: suite.files[0]?.name ?? suite.name,
        percent: 5,
      });

      const res = await parseFilesInWorker(
        suite.files.map((f) => ({ name: f.name, content: f.content, byteSize: f.content.length })),
        (ev) => {
          setLoading({
            active: true,
            stage: ev.stage,
            fileName: ev.fileName,
            percent: ev.percent,
          });
        },
      );

      let nextTech: TechData | null = null;
      for (const lef of res.lefFiles) {
        if (lef.data.layers.length > 0 || lef.data.sites.length > 0 || lef.data.manufacturingGrid) {
          nextTech = mergeTechData(nextTech, extractTechFromLef(lef.data, lef.name));
        }
      }
      if (res.tech) {
        nextTech = mergeTechData(nextTech, res.tech);
      }

      const nextDef = res.defFiles[res.defFiles.length - 1] ?? null;
      const keys = collectAllLayerKeys(res.lefFiles, nextDef);
      const nextLayerStyles = buildLayerStyles(keys, {}, liveRef.current.techPreset, nextTech);
      const nextVoltage =
        res.lefFiles.length > 0
          ? initializeVoltageConfig(res.lefFiles[0].data, res.lefFiles[0].name.replace(/\.[^.]+$/, ''))
          : defaultVoltageConfig();
      const nextMode: ViewMode = nextDef ? 'def' : 'lef';
      const descriptor = deriveTabDescriptor(res.lefFiles, nextDef, suite.name);
      const newTabId = `tab-${++tabSeqRef.current}`;

      const newTab: WorkspaceTabSession = {
        id: newTabId,
        sourceKey,
        explicitTitle: suite.name,
        title: descriptor.title,
        kind: descriptor.kind,
        metaLabel: descriptor.metaLabel,
        lefFiles: res.lefFiles,
        defFile: nextDef,
        techData: nextTech,
        techPreset: liveRef.current.techPreset,
        mode: nextMode,
        layerStyles: nextLayerStyles,
        voltageConfig: nextVoltage,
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
        leftTab: suite.id === 'drc_showcase' ? 'drc' : 'explorer',
        camera: null,
        openedAt: Date.now(),
      };

      const baseTabs = snapshotActiveIntoTabs(liveRef.current.workspaceTabs);
      setWorkspaceTabs([...baseTabs, newTab]);
      setRecentlyClosedTabs((prev) => prev.filter((t) => t.sourceKey !== sourceKey));
      hydrateTabToStage(newTab);
      setLoading(null);

      // Auto-run DRC on DRC Showcase sample so violations appear right away
      if (suite.id === 'drc_showcase') {
        setDrcRunning(true);
        try {
          const violations = await runDrcInWorker({
            lefFiles: res.lefFiles.map((f) => f.data),
            def: nextDef?.data ?? null,
            tech: nextTech,
            ruleOverrides: {},
          });
          setWorkspaceTabs((prev) =>
            prev.map((t) => (t.id === newTabId ? { ...t, drcViolations: violations } : t)),
          );
          if (liveRef.current.activeTabId === newTabId) {
            setDrcViolations(violations);
          }
          setToast({
            kind: 'info',
            message: `Loaded ${suite.name} • ${violations.length} DRC violations detected`,
          });
        } finally {
          setDrcRunning(false);
        }
      } else {
        setToast({
          kind: 'success',
          message: `Loaded sample: ${suite.name}`,
        });
      }
    },
    [hydrateTabToStage, snapshotActiveIntoTabs],
  );

  const loadLargeBenchmark = useCallback(
    async (cellCount = 25000) => {
      const sourceKey = `sample:benchmark_${cellCount}`;
      const explicitTitle = `${cellCount.toLocaleString()}-Cell Benchmark`;
      const cur = liveRef.current;
      const existing = cur.workspaceTabs.find((t) => t.sourceKey === sourceKey);
      if (existing) {
        if (cur.activeTabId === existing.id) {
          setToast({ kind: 'info', message: `${explicitTitle} is already open` });
          return;
        }
        setWorkspaceTabs(snapshotActiveIntoTabs(cur.workspaceTabs));
        hydrateTabToStage(existing);
        setToast({ kind: 'info', message: `Switched to ${explicitTitle}` });
        return;
      }

      setLoading({
        active: true,
        stage: `Generating ${cellCount.toLocaleString()} cell benchmark…`,
        fileName: 'bench_25k.def',
        percent: 5,
      });

      const files = generateLargeDesignBenchmark(cellCount);

      const res = await parseFilesInWorker(
        files.map((f) => ({ name: f.name, content: f.content, byteSize: f.content.length })),
        (ev) => {
          setLoading({
            active: true,
            stage: ev.stage,
            fileName: ev.fileName,
            percent: ev.percent,
          });
        },
      );

      let nextTech: TechData | null = null;
      for (const lef of res.lefFiles) {
        if (lef.data.layers.length > 0) {
          nextTech = mergeTechData(nextTech, extractTechFromLef(lef.data, lef.name));
        }
      }
      const nextDef = res.defFiles[res.defFiles.length - 1] ?? null;
      const keys = collectAllLayerKeys(res.lefFiles, nextDef);
      const nextLayerStyles = buildLayerStyles(keys, {}, liveRef.current.techPreset, nextTech);
      const nextVoltage =
        res.lefFiles.length > 0
          ? initializeVoltageConfig(res.lefFiles[0].data, 'bench_cells')
          : defaultVoltageConfig();
      const descriptor = deriveTabDescriptor(res.lefFiles, nextDef, explicitTitle);
      const newTabId = `tab-${++tabSeqRef.current}`;

      const newTab: WorkspaceTabSession = {
        id: newTabId,
        sourceKey,
        explicitTitle,
        title: descriptor.title,
        kind: descriptor.kind,
        metaLabel: descriptor.metaLabel,
        lefFiles: res.lefFiles,
        defFile: nextDef,
        techData: nextTech,
        techPreset: liveRef.current.techPreset,
        mode: 'def',
        layerStyles: nextLayerStyles,
        voltageConfig: nextVoltage,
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
        openedAt: Date.now(),
      };

      const baseTabs = snapshotActiveIntoTabs(liveRef.current.workspaceTabs);
      setWorkspaceTabs([...baseTabs, newTab]);
      setRecentlyClosedTabs((prev) => prev.filter((t) => t.sourceKey !== sourceKey));
      hydrateTabToStage(newTab);
      setLoading(null);
      setToast({
        kind: 'success',
        message: `Loaded ${cellCount.toLocaleString()} components & ${nextDef?.data.nets.length.toLocaleString() ?? 0} nets`,
      });
    },
    [hydrateTabToStage, snapshotActiveIntoTabs],
  );

  const runBuiltInDrc = useCallback(async () => {
    if (lefFiles.length === 0 && !defFile) return;
    setDrcRunning(true);
    try {
      const violations = await runDrcInWorker({
        lefFiles: lefFiles.map((f) => f.data),
        def: defFile?.data ?? null,
        tech: techData,
        ruleOverrides: drcOverrides,
      });
      setDrcViolations(violations);
      setLeftTab('drc');
      setToast({
        kind: violations.length > 0 ? 'info' : 'success',
        message:
          violations.length > 0
            ? `DRC finished: ${violations.length} violation(s) found`
            : 'DRC finished: 0 violations (Clean)',
      });
    } catch (err) {
      setToast({
        kind: 'error',
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setDrcRunning(false);
    }
  }, [lefFiles, defFile, techData, drcOverrides]);

  const clearDrc = useCallback(() => {
    setDrcViolations([]);
    setSelectedDrcId(null);
  }, []);

  const setDrcOverride = useCallback((layer: string, patch: Partial<TechLayerRule>) => {
    setDrcOverrides((prev) => ({
      ...prev,
      [layer]: { ...(prev[layer] ?? {}), ...patch },
    }));
  }, []);

  // Layer actions
  const toggleLayer = useCallback((key: string) => {
    setLayerStyles((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      const nextVis = !cur.visible;
      if (key === 'LABEL') setShowPinText(nextVis);
      return { ...prev, [key]: { ...cur, visible: nextVis } };
    });
  }, []);

  const soloLayer = useCallback((key: string) => {
    setLayerStyles((prev) => {
      const next: Record<string, LayerStyle> = {};
      for (const [k, style] of Object.entries(prev)) {
        next[k] = { ...style, visible: k === key || k === 'OUTLINE' };
      }
      return next;
    });
  }, []);

  const setLayerColor = useCallback((key: string, color: string) => {
    setLayerStyles((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      return { ...prev, [key]: { ...cur, color } };
    });
  }, []);

  const setLayerOpacity = useCallback((key: string, opacity: number) => {
    setLayerStyles((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      return { ...prev, [key]: { ...cur, opacity } };
    });
  }, []);

  const setLayerFillMode = useCallback((key: string, fillMode: LayerFillMode) => {
    setLayerStyles((prev) => {
      const cur = prev[key];
      if (!cur) return prev;
      return { ...prev, [key]: { ...cur, fillMode } };
    });
  }, []);

  const showAllLayers = useCallback(() => {
    setShowPinText(true);
    setLayerStyles((prev) => {
      const next: Record<string, LayerStyle> = {};
      for (const [k, s] of Object.entries(prev)) next[k] = { ...s, visible: true };
      return next;
    });
  }, []);

  const hideAllLayers = useCallback(() => {
    setShowPinText(false);
    setLayerStyles((prev) => {
      const next: Record<string, LayerStyle> = {};
      for (const [k, s] of Object.entries(prev)) next[k] = { ...s, visible: false };
      return next;
    });
  }, []);

  const showPowerOnlyLayers = useCallback(() => {
    setLayerStyles((prev) => {
      const next: Record<string, LayerStyle> = {};
      for (const [k, s] of Object.entries(prev)) {
        const isPowerMesh =
          k === 'OUTLINE' ||
          k.includes('T8M') ||
          (s.purpose === 'ROUTE' && defFile?.data.specialNets.some((sn) => sn.routes.some((r) => `${r.layer}.ROUTE` === k)));
        next[k] = { ...s, visible: Boolean(isPowerMesh) };
      }
      return next;
    });
  }, [defFile]);

  const showRoutingOnlyLayers = useCallback(() => {
    setLayerStyles((prev) => {
      const next: Record<string, LayerStyle> = {};
      for (const [k, s] of Object.entries(prev)) {
        const { purpose } = splitLayerKey(k);
        next[k] = { ...s, visible: k === 'OUTLINE' || purpose === 'ROUTE' || purpose === 'VIA' };
      }
      return next;
    });
  }, []);

  const showPinsOnlyLayers = useCallback(() => {
    setLayerStyles((prev) => {
      const next: Record<string, LayerStyle> = {};
      for (const [k, s] of Object.entries(prev)) {
        const { purpose } = splitLayerKey(k);
        next[k] = { ...s, visible: k === 'OUTLINE' || k === 'LABEL' || purpose === 'PIN' };
      }
      return next;
    });
  }, []);

  const applyTechPreset = useCallback(
    (preset: TechPresetName) => {
      setTechPreset(preset);
      setLayerStyles((prev) => {
        const next: Record<string, LayerStyle> = {};
        for (const [k, style] of Object.entries(prev)) {
          next[k] = {
            ...style,
            color: getDefaultLayerColor(k, preset),
          };
        }
        return next;
      });
    },
    [],
  );

  // Selection helpers
  const toggleSet = (setter: React.Dispatch<React.SetStateAction<Set<string>>>, key: string) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectedCell = useCallback((name: string) => toggleSet(setSelectedCells, name), []);
  const selectAllCells = useCallback(() => {
    const next = new Set<string>();
    for (const lef of lefFiles) for (const m of lef.data.macros) next.add(m.name);
    setSelectedCells(next);
  }, [lefFiles]);
  const clearSelectedCells = useCallback(() => setSelectedCells(new Set()), []);

  const toggleSelectedLefPin = useCallback((id: string) => toggleSet(setSelectedLefPins, id), []);
  const setSelectedLefPinsForMacro = useCallback(
    (macroName: string, pinNames: string[], select: boolean) => {
      setSelectedLefPins((prev) => {
        const next = new Set(prev);
        for (const pn of pinNames) {
          const id = `${macroName}::${pn}`;
          if (select) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    },
    [],
  );

  const toggleSelectedLefObs = useCallback((id: string) => toggleSet(setSelectedLefObs, id), []);
  const setSelectedLefObsForMacro = useCallback(
    (macroName: string, layers: string[], select: boolean) => {
      setSelectedLefObs((prev) => {
        const next = new Set(prev);
        for (const l of layers) {
          const id = `${macroName}::${l}`;
          if (select) next.add(id);
          else next.delete(id);
        }
        return next;
      });
    },
    [],
  );

  const toggleSelectedComponent = useCallback(
    (name: string) => toggleSet(setSelectedComponents, name),
    [],
  );
  const selectAllComponents = useCallback(() => {
    if (!defFile) return;
    setSelectedComponents(new Set(defFile.data.components.map((c) => c.name)));
  }, [defFile]);
  const clearSelectedComponents = useCallback(() => setSelectedComponents(new Set()), []);

  const toggleSelectedPin = useCallback((name: string) => toggleSet(setSelectedPins, name), []);
  const selectAllPins = useCallback(() => {
    if (!defFile) return;
    setSelectedPins(new Set(defFile.data.pins.map((p) => p.name)));
  }, [defFile]);
  const clearSelectedPins = useCallback(() => setSelectedPins(new Set()), []);

  const toggleSelectedNet = useCallback((name: string) => toggleSet(setSelectedNets, name), []);
  const selectAllNets = useCallback(() => {
    if (!defFile) return;
    setSelectedNets(new Set(defFile.data.nets.map((n) => n.name)));
  }, [defFile]);
  const clearSelectedNets = useCallback(() => setSelectedNets(new Set()), []);

  const addMeasurement = useCallback((m: Measurement) => {
    setMeasurements((prev) => [...prev, m]);
  }, []);

  const toggleMeasurementVisibility = useCallback((id: string) => {
    setMeasurements((prev) => prev.map((m) => (m.id === id ? { ...m, visible: !m.visible } : m)));
  }, []);

  const deleteMeasurement = useCallback((id: string) => {
    setMeasurements((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const clearMeasurements = useCallback(() => setMeasurements([]), []);

  const value: ViewerContextValue = {
    lefFiles,
    defFile,
    techData,
    techPreset,
    mode,
    setMode,
    layerStyles,
    tool,
    setTool,
    snapOptions,
    setSnapOptions,
    showCellDetails,
    setShowCellDetails,
    showComponentText,
    setShowComponentText,
    showPinText,
    setShowPinText,
    showFlightlines,
    setShowFlightlines,
    showRows,
    setShowRows,
    showTracks,
    setShowTracks,
    showGCell,
    setShowGCell,
    showBlockages,
    setShowBlockages,
    showRegions,
    setShowRegions,
    showDieArea,
    setShowDieArea,
    showComponents,
    setShowComponents,
    showPins,
    setShowPins,
    showNets,
    setShowNets,
    showSpecialNets,
    setShowSpecialNets,
    showMinimap,
    setShowMinimap,
    macroFilter,
    setMacroFilter,
    selectedCells,
    toggleSelectedCell,
    selectAllCells,
    clearSelectedCells,
    selectedLefPins,
    toggleSelectedLefPin,
    setSelectedLefPinsForMacro,
    selectedLefObs,
    toggleSelectedLefObs,
    setSelectedLefObsForMacro,
    selectedComponents,
    toggleSelectedComponent,
    selectAllComponents,
    clearSelectedComponents,
    selectedPins,
    toggleSelectedPin,
    selectAllPins,
    clearSelectedPins,
    selectedNets,
    toggleSelectedNet,
    selectAllNets,
    clearSelectedNets,
    inspectedObject,
    setInspectedObject,
    drcViolations,
    drcOverrides,
    setDrcOverride,
    selectedDrcId,
    setSelectedDrcId,
    drcRunning,
    runBuiltInDrc,
    clearDrc,
    measurements,
    addMeasurement,
    toggleMeasurementVisibility,
    deleteMeasurement,
    clearMeasurements,
    voltageConfig,
    setVoltageConfig,
    showVoltageModal,
    setShowVoltageModal,
    showExportImageModal,
    setShowExportImageModal,
    showLefDetailsModal,
    setShowLefDetailsModal,
    showDefDetailsModal,
    setShowDefDetailsModal,
    leftTab,
    setLeftTab,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightSidebarOpen,
    setRightSidebarOpen,
    defListHeights,
    setDefListHeight,
    loading,
    toast,
    setToast,
    canvasTheme,
    setCanvasTheme,
    showPreferencesModal,
    setShowPreferencesModal,
    preferencesPane,
    setPreferencesPane,
    showAboutModal,
    setShowAboutModal,
    showShortcutsModal,
    setShowShortcutsModal,
    showCommandPalette,
    setShowCommandPalette,
    alertDialog,
    setAlertDialog,
    scene,
    rendererRef,
    fitTrigger,
    restoreCamera,
    notifyCameraChange,
    requestFitToView,
    focusBBox,
    workspaceTabs,
    activeTabId,
    recentlyClosedTabs,
    switchWorkspaceTab,
    closeWorkspaceTab,
    openDashboardTab,
    reopenClosedTab,
    clearWorkspaceCache,
    toggleLayer,
    soloLayer,
    setLayerColor,
    setLayerOpacity,
    setLayerFillMode,
    showAllLayers,
    hideAllLayers,
    showPowerOnlyLayers,
    showRoutingOnlyLayers,
    showPinsOnlyLayers,
    applyTechPreset,
    ingestFiles,
    ingestBrowserFiles,
    removeLefFile,
    clearAllLefFiles,
    closeDefFile,
    closeWorkspace,
    loadSampleSuite,
    loadLargeBenchmark,
  };

  return React.createElement(ViewerContext.Provider, { value }, children);
};

export function useViewerStore(): ViewerContextValue {
  const ctx = useContext(ViewerContext);
  if (!ctx) {
    throw new Error('useViewerStore must be used inside ViewerProvider');
  }
  return ctx;
}
