// SPDX-License-Identifier: MIT

import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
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
  type HitResult,
  type LayoutRenderer,
  type RenderScene,
  type SnapOptions,
} from '@lefdef/renderer';
import { parseFilesInWorker, runDrcInWorker } from '../workers/workerClient';
import { SAMPLE_SUITES, generateLargeDesignBenchmark } from '../samples/sampleDesigns';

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

export type LeftSidebarTab = 'files' | 'explorer' | 'drc' | 'measure';
export type PreferencesPane = 'General' | 'Appearance' | 'Snapping';
export type CanvasTheme = 'dark' | 'light';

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

  loading: LoadingProgress | null;
  toast: ToastMessage | null;
  setToast: (toast: ToastMessage | null) => void;

  canvasTheme: CanvasTheme;
  setCanvasTheme: (theme: CanvasTheme) => void;
  windowMaximized: boolean;
  setWindowMaximized: (v: boolean) => void;
  windowInactive: boolean;
  setWindowInactive: (v: boolean) => void;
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
  sheetContainerRef: React.MutableRefObject<HTMLDivElement | null>;

  scene: RenderScene;
  rendererRef: React.MutableRefObject<LayoutRenderer | null>;
  fitTrigger: number;
  requestFitToView: () => void;
  focusBBox: (bbox: BBox) => void;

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

  ingestFiles: (files: Array<{ name: string; content: string; byteSize: number }>) => Promise<void>;
  ingestBrowserFiles: (fileList: FileList | File[]) => Promise<void>;
  removeLefFile: (id: string) => void;
  clearAllLefFiles: () => void;
  closeDefFile: () => void;
  loadSampleSuite: (suiteId: string) => Promise<void>;
  loadLargeBenchmark: (cellCount?: number) => Promise<void>;
}

const ViewerContext = createContext<ViewerContextValue | null>(null);

export const ViewerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lefFiles, setLefFiles] = useState<LoadedLefFile[]>([]);
  const [defFile, setDefFile] = useState<LoadedDefFile | null>(null);
  const [techData, setTechData] = useState<TechData | null>(null);
  const [techPreset, setTechPreset] = useState<TechPresetName>('auto');
  const [mode, setMode] = useState<ViewMode>('lef');
  const [layerStyles, setLayerStyles] = useState<Record<string, LayerStyle>>({});

  const [tool, setTool] = useState<ViewerTool>('select');
  const [snapOptions, setSnapOptions] = useState<SnapOptions>({
    enabled: true,
    vertex: true,
    pinCenter: true,
    edge: true,
    ortho: false,
  });

  const [showCellDetails, setShowCellDetails] = useState(true);
  const [showComponentText, setShowComponentText] = useState(true);
  const [showPinText, setShowPinText] = useState(true);
  const [showFlightlines, setShowFlightlines] = useState(false);
  const [showRows, setShowRows] = useState(true);
  const [showTracks, setShowTracks] = useState(false);
  const [showGCell, setShowGCell] = useState(false);
  const [showBlockages, setShowBlockages] = useState(true);
  const [showRegions, setShowRegions] = useState(true);
  const [showDieArea, setShowDieArea] = useState(true);
  const [showComponents, setShowComponents] = useState(true);
  const [showPins, setShowPins] = useState(true);
  const [showNets, setShowNets] = useState(true);
  const [showSpecialNets, setShowSpecialNets] = useState(true);
  const [showMinimap, setShowMinimap] = useState(true);

  const [macroFilter, setMacroFilter] = useState('');
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const [selectedLefPins, setSelectedLefPins] = useState<Set<string>>(new Set());
  const [selectedLefObs, setSelectedLefObs] = useState<Set<string>>(new Set());
  const [selectedComponents, setSelectedComponents] = useState<Set<string>>(new Set());
  const [selectedPins, setSelectedPins] = useState<Set<string>>(new Set());
  const [selectedNets, setSelectedNets] = useState<Set<string>>(new Set());
  const [inspectedObject, setInspectedObject] = useState<HitResult | null>(null);

  const [drcViolations, setDrcViolations] = useState<DrcViolation[]>([]);
  const [drcOverrides, setDrcOverrides] = useState<Record<string, Partial<TechLayerRule>>>({});
  const [selectedDrcId, setSelectedDrcId] = useState<string | null>(null);
  const [drcRunning, setDrcRunning] = useState(false);

  const [measurements, setMeasurements] = useState<Measurement[]>([]);
  const [voltageConfig, setVoltageConfig] = useState<VoltageConfig>(defaultVoltageConfig);
  const [showVoltageModal, setShowVoltageModal] = useState(false);
  const [showExportImageModal, setShowExportImageModal] = useState(false);
  const [showLefDetailsModal, setShowLefDetailsModal] = useState(false);
  const [showDefDetailsModal, setShowDefDetailsModal] = useState(false);

  const [leftTab, setLeftTab] = useState<LeftSidebarTab>('explorer');
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);

  const [loading, setLoading] = useState<LoadingProgress | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [fitTrigger, setFitTrigger] = useState(0);

  const [canvasTheme, setCanvasTheme] = useState<CanvasTheme>('dark');
  const [windowMaximized, setWindowMaximized] = useState(false);
  const [windowInactive, setWindowInactive] = useState(false);
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);
  const [preferencesPane, setPreferencesPane] = useState<PreferencesPane>('General');
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [showShortcutsModal, setShowShortcutsModal] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const [alertDialog, setAlertDialog] = useState<AlertDialogState | null>(null);

  const rendererRef = useRef<LayoutRenderer | null>(null);
  const sheetContainerRef = useRef<HTMLDivElement | null>(null);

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
    async (inputs: Array<{ name: string; content: string; byteSize: number }>) => {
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

        // Merge LEF files with content-hash deduplication
        const existingHashes = new Set(lefFiles.map((f) => f.hash));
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

        const parsedDef = res.defFiles[res.defFiles.length - 1] ?? null;
        const nextLefs = [...lefFiles, ...addedLefs];
        const nextDef = parsedDef ?? defFile;

        let nextTech = techData;
        for (const lef of addedLefs) {
          if (lef.data.layers.length > 0 || lef.data.sites.length > 0 || lef.data.manufacturingGrid) {
            const extracted = extractTechFromLef(lef.data, lef.name);
            nextTech = mergeTechData(nextTech, extracted);
          }
        }
        if (res.tech) {
          nextTech = mergeTechData(nextTech, res.tech);
        }

        // Apply tech layer styles onto layerStyles if a tech file (.lyp/.tf/.tech.json) was loaded
        const nextPreset = techPreset;
        const keys = collectAllLayerKeys(nextLefs, nextDef);

        setLefFiles(nextLefs);
        setDefFile(nextDef);
        setTechData(nextTech);

        setLayerStyles((prev) => {
          const basePrev = res.tech ? {} : prev;
          const built = buildLayerStyles(keys, basePrev, nextPreset, nextTech);
          if (res.tech) {
            // Preserve visibility choices for layers that already existed
            for (const [k, v] of Object.entries(prev)) {
              if (built[k]) {
                built[k] = { ...built[k], visible: v.visible };
              }
            }
          }
          return built;
        });

        // Initialize voltage config when first LEF arrives
        if (lefFiles.length === 0 && addedLefs.length > 0) {
          const firstLef = addedLefs[0];
          const stem = firstLef.name.replace(/\.[^.]+$/, '');
          setVoltageConfig(initializeVoltageConfig(firstLef.data, stem));
        }

        if (res.drcViolations.length > 0) {
          setDrcViolations(res.drcViolations);
          setLeftTab('drc');
        }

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
    [lefFiles, defFile, techData, techPreset],
  );

  const ingestBrowserFiles = useCallback(
    async (fileList: FileList | File[]) => {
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
      await ingestFiles(loaded);
    },
    [ingestFiles],
  );

  const removeLefFile = useCallback(
    (id: string) => {
      const nextLefs = lefFiles.filter((f) => f.id !== id);
      setLefFiles(nextLefs);
      syncLayerStyles(nextLefs, defFile, techData, techPreset, true);
      if (nextLefs.length === 0 && !defFile) {
        setLayerStyles({});
        setSelectedCells(new Set());
      }
    },
    [lefFiles, defFile, techData, techPreset, syncLayerStyles],
  );

  const clearAllLefFiles = useCallback(() => {
    setLefFiles([]);
    setSelectedCells(new Set());
    setSelectedLefPins(new Set());
    setSelectedLefObs(new Set());
    syncLayerStyles([], defFile, techData, techPreset, false);
  }, [defFile, techData, techPreset, syncLayerStyles]);

  const closeDefFile = useCallback(() => {
    setDefFile(null);
    setSelectedComponents(new Set());
    setSelectedPins(new Set());
    setSelectedNets(new Set());
    setDrcViolations([]);
    setSelectedDrcId(null);
    setMode('lef');
    syncLayerStyles(lefFiles, null, techData, techPreset, true);
    setFitTrigger((n) => n + 1);
  }, [lefFiles, techData, techPreset, syncLayerStyles]);

  const loadSampleSuite = useCallback(
    async (suiteId: string) => {
      const suite = SAMPLE_SUITES.find((s) => s.id === suiteId);
      if (!suite) return;
      // Clean reset before loading sample suite so switching samples is deterministic
      setLefFiles([]);
      setDefFile(null);
      setTechData(null);
      setLayerStyles({});
      setDrcViolations([]);
      setSelectedDrcId(null);
      setMeasurements([]);
      setInspectedObject(null);
      setSelectedCells(new Set());
      setSelectedComponents(new Set());
      setSelectedPins(new Set());
      setSelectedNets(new Set());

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
      setLefFiles(res.lefFiles);
      setDefFile(nextDef);
      setTechData(nextTech);
      setLayerStyles(buildLayerStyles(keys, {}, techPreset, nextTech));
      if (res.lefFiles.length > 0) {
        const stem = res.lefFiles[0].name.replace(/\.[^.]+$/, '');
        setVoltageConfig(initializeVoltageConfig(res.lefFiles[0].data, stem));
      }
      setMode(nextDef ? 'def' : 'lef');
      setFitTrigger((n) => n + 1);
      setLoading(null);

      // Auto-run DRC on DRC Showcase sample so violations appear right away
      if (suite.id === 'drc_showcase') {
        setLeftTab('drc');
        setDrcRunning(true);
        try {
          const violations = await runDrcInWorker({
            lefFiles: res.lefFiles.map((f) => f.data),
            def: nextDef?.data ?? null,
            tech: nextTech,
            ruleOverrides: {},
          });
          setDrcViolations(violations);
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
    [techPreset],
  );

  const loadLargeBenchmark = useCallback(
    async (cellCount = 25000) => {
      setLoading({
        active: true,
        stage: `Generating ${cellCount.toLocaleString()} cell benchmark…`,
        fileName: 'bench_25k.def',
        percent: 5,
      });

      const files = generateLargeDesignBenchmark(cellCount);
      setLefFiles([]);
      setDefFile(null);
      setTechData(null);
      setLayerStyles({});
      setDrcViolations([]);
      setSelectedDrcId(null);
      setMeasurements([]);
      setInspectedObject(null);
      setSelectedCells(new Set());
      setSelectedComponents(new Set());
      setSelectedPins(new Set());
      setSelectedNets(new Set());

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
      setLefFiles(res.lefFiles);
      setDefFile(nextDef);
      setTechData(nextTech);
      setLayerStyles(buildLayerStyles(keys, {}, techPreset, nextTech));
      if (res.lefFiles.length > 0) {
        setVoltageConfig(initializeVoltageConfig(res.lefFiles[0].data, 'bench_cells'));
      }
      setMode('def');
      setFitTrigger((n) => n + 1);
      setLoading(null);
      setToast({
        kind: 'success',
        message: `Loaded ${cellCount.toLocaleString()} components & ${nextDef?.data.nets.length.toLocaleString() ?? 0} nets`,
      });
    },
    [techPreset],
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
    loading,
    toast,
    setToast,
    canvasTheme,
    setCanvasTheme,
    windowMaximized,
    setWindowMaximized,
    windowInactive,
    setWindowInactive,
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
    sheetContainerRef,
    scene,
    rendererRef,
    fitTrigger,
    requestFitToView,
    focusBBox,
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
