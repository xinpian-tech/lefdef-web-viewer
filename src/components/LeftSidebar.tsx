// SPDX-License-Identifier: MIT

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Eye,
  EyeOff,
  FileCode,
  Layers,
  Minus,
  Plus,
  Ruler,
  Settings,
  Trash2,
} from 'lucide-react';
import { unionBBox, type BBox, type TechPresetName } from '@lefdef/core';
import { computeRulerMetrics, formatMeasurementCsv, formatMicrons } from '@lefdef/renderer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ResizableScrollList } from '@/components/ui/resizable-scroll-list';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SearchInput } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCompactCount } from '@/lib/utils';
import { useViewerStore, type LeftSidebarTab } from '@/store/useViewerStore';

/**
 * OS X Yosemite Left Source List / Navigator Sidebar (HIG pp. 16, 119, 142-144):
 * - Width 248px (within 200-260px), starts strictly below unified toolbar
 * - behind-window light vibrancy (flattens to opaque #F0F0F0 when window inactive)
 * - Uses Small (11px / 18px) control sizing consistently
 * - Selection highlight switches between #0A64FF (focused) and #DCDCDC (unfocused)
 */
export const LeftSidebar: React.FC = () => {
  const {
    lefFiles,
    defFile,
    techData,
    techPreset,
    applyTechPreset,
    mode,
    leftTab,
    setLeftTab,
    leftSidebarOpen,
    defListHeights,
    setDefListHeight,
    removeLefFile,
    clearAllLefFiles,
    closeDefFile,
    ingestBrowserFiles,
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
    showComponents,
    setShowComponents,
    selectedComponents,
    toggleSelectedComponent,
    selectAllComponents,
    clearSelectedComponents,
    showPins,
    setShowPins,
    selectedPins,
    toggleSelectedPin,
    selectAllPins,
    clearSelectedPins,
    showSpecialNets,
    setShowSpecialNets,
    showNets,
    setShowNets,
    selectedNets,
    toggleSelectedNet,
    selectAllNets,
    clearSelectedNets,
    showDieArea,
    setShowDieArea,
    showComponentText,
    setShowComponentText,
    showCellDetails,
    setShowCellDetails,
    scene,
    focusBBox,
    drcViolations,
    drcRunning,
    runBuiltInDrc,
    clearDrc,
    selectedDrcId,
    setSelectedDrcId,
    drcOverrides,
    setDrcOverride,
    measurements,
    toggleMeasurementVisibility,
    deleteMeasurement,
    clearMeasurements,
    snapOptions,
    setSnapOptions,
    setToast,
  } = useViewerStore();

  const [defSearch, setDefSearch] = useState('');
  const [expandedMacros, setExpandedMacros] = useState<Set<string>>(new Set());
  const [focusedFileId, setFocusedFileId] = useState<string | null>(null);
  const [drcRuleFilter, setDrcRuleFilter] = useState('ALL');
  const [drcSeverityFilter, setDrcSeverityFilter] = useState<'all' | 'error' | 'warning'>('all');
  const drcInputRef = useRef<HTMLInputElement>(null);
  const addFileInputRef = useRef<HTMLInputElement>(null);

  const allMacros = useMemo(() => {
    const out: Array<{
      fileId: string;
      fileName: string;
      macro: (typeof lefFiles)[0]['data']['macros'][0];
    }> = [];
    for (const f of lefFiles) {
      for (const m of f.data.macros) {
        out.push({ fileId: f.id, fileName: f.name, macro: m });
      }
    }
    return out;
  }, [lefFiles]);

  const filteredMacros = useMemo(() => {
    const q = macroFilter.trim().toLowerCase();
    if (!q) return allMacros;
    return allMacros.filter((item) => item.macro.name.toLowerCase().includes(q));
  }, [allMacros, macroFilter]);

  const filteredComponents = useMemo(() => {
    if (!defFile) return [];
    const q = defSearch.trim().toLowerCase();
    const list = q
      ? defFile.data.components.filter(
          (c) => c.name.toLowerCase().includes(q) || c.macroName.toLowerCase().includes(q),
        )
      : defFile.data.components;
    return list.slice(0, 300);
  }, [defFile, defSearch]);

  const filteredPins = useMemo(() => {
    if (!defFile) return [];
    const q = defSearch.trim().toLowerCase();
    const list = q
      ? defFile.data.pins.filter((p) => p.name.toLowerCase().includes(q))
      : defFile.data.pins;
    return list.slice(0, 300);
  }, [defFile, defSearch]);

  const filteredNets = useMemo(() => {
    if (!defFile) return [];
    const q = defSearch.trim().toLowerCase();
    const list = q
      ? defFile.data.nets.filter((n) => n.name.toLowerCase().includes(q))
      : defFile.data.nets;
    return list.slice(0, 300);
  }, [defFile, defSearch]);

  const filteredDrc = useMemo(() => {
    return drcViolations.filter((v) => {
      if (drcSeverityFilter !== 'all' && v.severity !== drcSeverityFilter) return false;
      if (drcRuleFilter !== 'ALL' && v.rule !== drcRuleFilter) return false;
      return true;
    });
  }, [drcViolations, drcRuleFilter, drcSeverityFilter]);

  const uniqueDrcRules = useMemo(() => {
    return [...new Set(drcViolations.map((v) => v.rule))].sort();
  }, [drcViolations]);

  const techLayerNames = useMemo(() => {
    const names = new Set<string>();
    if (techData) {
      for (const l of Object.values(techData.layers)) {
        if (l.type === 'ROUTING' || l.type === 'UNKNOWN') names.add(l.name);
      }
    }
    return [...names].slice(0, 8);
  }, [techData]);

  const missingMacroNames = useMemo(() => {
    if (!defFile) return [];
    const available = new Set(allMacros.map((x) => x.macro.name));
    const missing = new Set<string>();
    for (const c of defFile.data.components) {
      if (!available.has(c.macroName)) missing.add(c.macroName);
    }
    return [...missing].sort();
  }, [defFile, allMacros]);

  if (!leftSidebarOpen) return null;

  const activeFileRemoval = () => {
    if (focusedFileId === '__DEF__' && defFile) {
      closeDefFile();
      setFocusedFileId(null);
      return;
    }
    if (focusedFileId && lefFiles.some((f) => f.id === focusedFileId)) {
      removeLefFile(focusedFileId);
      setFocusedFileId(null);
      return;
    }
    if (lefFiles.length > 0) {
      removeLefFile(lefFiles[lefFiles.length - 1].id);
    }
  };

  return (
    <aside
      aria-label="Design navigator"
      className="osx-sidebar w-[248px] shrink-0 flex flex-col h-full select-none z-20 max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-30 max-md:w-[min(272px,84vw)] max-md:shadow-2xl"
    >
      {/* Top Segmented View Switcher (Small 18px tier) */}
      <div className="px-2.5 py-2 border-b border-[rgba(0,0,0,0.12)]">
        <Tabs value={leftTab} onValueChange={(v) => setLeftTab(v as LeftSidebarTab)}>
          <TabsList className="w-full">
            <TabsTrigger value="files" data-testid="left-tab-files">
              Files
            </TabsTrigger>
            <TabsTrigger value="explorer" data-testid="left-tab-explorer">
              Explore
            </TabsTrigger>
            <TabsTrigger value="drc" data-testid="left-tab-drc">
              <span>DRC</span>
              {drcViolations.length > 0 && (
                <span
                  data-testid="left-tab-drc-count"
                  title={`${drcViolations.length.toLocaleString()} DRC violations`}
                  className={`px-1 h-[12px] leading-[12px] rounded-full text-[9px] font-semibold tabular-nums shrink-0 ${
                    leftTab === 'drc' ? 'bg-white/25 text-white' : 'bg-[#D93025] text-white'
                  }`}
                >
                  {formatCompactCount(drcViolations.length)}
                </span>
              )}
            </TabsTrigger>
            <TabsTrigger value="measure" data-testid="left-tab-measure">
              <span>Ruler</span>
              {measurements.length > 0 && (
                <span
                  data-testid="left-tab-measure-count"
                  title={`${measurements.length.toLocaleString()} measurements`}
                  className={`px-1 h-[12px] leading-[12px] rounded-full text-[9px] font-semibold tabular-nums shrink-0 ${
                    leftTab === 'measure'
                      ? 'bg-white/25 text-white'
                      : 'bg-black/14 text-[rgba(0,0,0,0.72)]'
                  }`}
                >
                  {formatCompactCount(measurements.length)}
                </span>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* Scrollable Body (keeps >= 10px right padding for transient overlay scrollbar) */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 pr-3 text-[11px] leading-[14px] space-y-4">
        {leftTab === 'files' && (
          <>
            {/* Source List Group 1: LEF Libraries */}
            <section className="space-y-1">
              <div className="px-1.5 pb-0.5 text-[11px] font-semibold text-[rgba(0,0,0,0.50)] flex items-center justify-between">
                <span>LEF Libraries</span>
                <span className="tabular-nums">{lefFiles.length}</span>
              </div>
              {lefFiles.length === 0 ? (
                <p className="px-1.5 text-[11px] text-[rgba(0,0,0,0.45)]">No LEF files loaded.</p>
              ) : (
                <div className="space-y-0.5" role="listbox" aria-label="Loaded LEF files">
                  {lefFiles.map((f) => {
                    const selected = focusedFileId === f.id;
                    return (
                      <div
                        key={f.id}
                        role="option"
                        tabIndex={0}
                        aria-selected={selected}
                        data-selected={selected}
                        onClick={() => setFocusedFileId(f.id)}
                        className="osx-sidebar__row group flex items-center justify-between gap-2 h-[24px] px-2 rounded-[4px] outline-none"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileCode className="w-4 h-4 shrink-0 opacity-75" strokeWidth={1.5} />
                          <span className="truncate font-medium">{f.name}</span>
                        </div>
                        <Badge
                          variant="sidebar"
                          title={f.data.macros.length.toLocaleString()}
                          className={selected ? 'group-focus-within:bg-white/90' : ''}
                        >
                          {formatCompactCount(f.data.macros.length)}
                        </Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Source List Group 2: DEF Design */}
            <section className="space-y-1">
              <div className="px-1.5 pb-0.5 text-[11px] font-semibold text-[rgba(0,0,0,0.50)]">
                DEF Design
              </div>
              {!defFile ? (
                <p className="px-1.5 text-[11px] text-[rgba(0,0,0,0.45)]">No DEF file loaded.</p>
              ) : (
                <div className="space-y-1.5">
                  <div
                    role="option"
                    tabIndex={0}
                    aria-selected={focusedFileId === '__DEF__'}
                    data-selected={focusedFileId === '__DEF__'}
                    onClick={() => setFocusedFileId('__DEF__')}
                    className="osx-sidebar__row flex items-center justify-between gap-2 h-[24px] px-2 rounded-[4px] outline-none"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Layers className="w-4 h-4 shrink-0 opacity-75" strokeWidth={1.5} />
                      <span className="truncate font-medium">{defFile.name}</span>
                    </div>
                    <Badge variant="sidebar" title={defFile.data.components.length.toLocaleString()}>
                      {formatCompactCount(defFile.data.components.length)}
                    </Badge>
                  </div>

                  <div className="mx-1 rounded-[4px] bg-white/75 border border-[rgba(0,0,0,0.12)] px-2 py-1.5 grid grid-cols-2 gap-y-0.5 gap-x-2 text-[10px] font-mono tabular-nums text-[rgba(0,0,0,0.72)]">
                    <span>Design: {defFile.data.designName}</span>
                    <span>DBU: {defFile.data.unitsPerMicron}/um</span>
                    <span>Comps: {defFile.data.components.length.toLocaleString()}</span>
                    <span>Nets: {defFile.data.nets.length.toLocaleString()}</span>
                    <span>Pins: {defFile.data.pins.length}</span>
                    <span>Vias: {defFile.data.vias.length}</span>
                  </div>

                  {missingMacroNames.length > 0 && (
                    <div className="mx-1 p-2 rounded-[4px] bg-[#FEF2F2] border border-[#D93025]/35 text-[10px] text-[#991B1B]">
                      <div className="font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>Missing {missingMacroNames.length} LEF Macro(s)</span>
                      </div>
                      <div className="mt-1 font-mono max-h-16 overflow-y-auto break-words">
                        {missingMacroNames.join(', ')}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Technology & PDK Theme */}
            <section className="space-y-1.5">
              <div className="px-1.5 text-[11px] font-semibold text-[rgba(0,0,0,0.50)]">
                Technology Palette
              </div>
              <div className="px-1 flex items-center justify-between gap-2">
                <span className="text-[rgba(0,0,0,0.80)]">Preset:</span>
                <Select
                  value={techPreset}
                  onValueChange={(v) => applyTechPreset(v as TechPresetName)}
                >
                  <SelectTrigger controlSize="small" className="w-[140px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">Auto (Standard)</SelectItem>
                    <SelectItem value="sky130">SkyWater SKY130</SelectItem>
                    <SelectItem value="asap7">ASAP7 FinFET</SelectItem>
                    <SelectItem value="freepdk45">FreePDK45</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {techData ? (
                <div className="mx-1 rounded-[4px] bg-white/75 border border-[rgba(0,0,0,0.12)] px-2 py-1.5 space-y-0.5 text-[10px]">
                  <div className="font-semibold text-[rgba(0,0,0,0.85)] truncate">
                    {techData.name}
                  </div>
                  <div className="font-mono tabular-nums text-[rgba(0,0,0,0.60)]">
                    Layers: {Object.keys(techData.layers).length} · Styles:{' '}
                    {Object.keys(techData.layerStyles).length}
                  </div>
                </div>
              ) : (
                <p className="px-1.5 text-[10px] text-[rgba(0,0,0,0.48)]">
                  Drop a .tlef, .lyp, .tf, or .layermap file to apply PDK rules.
                </p>
              )}
            </section>
          </>
        )}

        {leftTab === 'explorer' && mode === 'lef' && (
          <section className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-semibold text-[rgba(0,0,0,0.50)] tabular-nums">
                LEF Macros ({filteredMacros.length}/{allMacros.length})
              </span>
              <div className="flex gap-1">
                <Button variant="secondary" size="mini" onClick={selectAllCells}>
                  All
                </Button>
                <Button variant="secondary" size="mini" onClick={clearSelectedCells}>
                  Clear
                </Button>
              </div>
            </div>

            <SearchInput
              controlSize="small"
              value={macroFilter}
              onChange={(e) => setMacroFilter(e.target.value)}
              onClear={() => setMacroFilter('')}
              placeholder="Filter macros"
            />

            <div className="border border-[#C6C6C6] bg-white rounded-[3px] divide-y divide-[rgba(0,0,0,0.06)] max-h-[calc(100vh-250px)] overflow-y-auto">
              {filteredMacros.slice(0, 300).map(({ fileId, fileName, macro }, idx) => {
                const isSelected = selectedCells.has(macro.name);
                const isExpanded = expandedMacros.has(macro.name);
                const obsLayers = [
                  ...new Set(
                    macro.obs.flatMap((o) => [
                      ...o.rects.map((r) => r.layer),
                      ...o.polygons.map((p) => p.layer),
                    ]),
                  ),
                ].sort();

                return (
                  <div
                    key={`${fileId}-${macro.name}`}
                    className={idx % 2 === 1 ? 'bg-[#F6F6F6]' : 'bg-white'}
                  >
                    <div className="flex items-center gap-1.5 px-1.5 py-1">
                      <Checkbox
                        controlSize="small"
                        checked={isSelected}
                        onCheckedChange={() => toggleSelectedCell(macro.name)}
                        aria-label={`Select macro ${macro.name}`}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setExpandedMacros((prev) => {
                            const next = new Set(prev);
                            if (next.has(macro.name)) next.delete(macro.name);
                            else next.add(macro.name);
                            return next;
                          });
                        }}
                        className="flex-1 flex items-center justify-between text-left min-w-0 cursor-default"
                      >
                        <span className="font-mono text-[11px] text-[rgba(0,0,0,0.85)] truncate">
                          {macro.name}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-[rgba(0,0,0,0.45)] flex items-center gap-0.5 shrink-0">
                          {macro.sizeX.toFixed(2)}×{macro.sizeY.toFixed(2)}
                          <ChevronRight
                            className={`w-3 h-3 transition-transform ${
                              isExpanded ? 'rotate-90' : ''
                            }`}
                          />
                        </span>
                      </button>
                    </div>

                    {/* Level 2 Max Hierarchy (HIG p. 143) */}
                    {isExpanded && (
                      <div className="pl-5 pr-2 pb-2 pt-1 border-t border-[rgba(0,0,0,0.08)] bg-[#FAFAFA] space-y-1.5 text-[10px]">
                        <div className="font-mono text-[rgba(0,0,0,0.55)]">
                          {macro.class || 'CORE'} · {macro.pins.length} pins
                          {lefFiles.length > 1 ? ` · ${fileName}` : ''}
                        </div>

                        {macro.pins.length > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[rgba(0,0,0,0.55)]">
                              <span>Pins</span>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedLefPinsForMacro(
                                      macro.name,
                                      macro.pins.map((p) => p.name),
                                      true,
                                    )
                                  }
                                  className="text-[#0A64FF] hover:underline cursor-default"
                                >
                                  All
                                </button>
                                <span>/</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedLefPinsForMacro(
                                      macro.name,
                                      macro.pins.map((p) => p.name),
                                      false,
                                    )
                                  }
                                  className="text-[#0A64FF] hover:underline cursor-default"
                                >
                                  None
                                </button>
                              </div>
                            </div>
                            <div className="max-h-24 overflow-y-auto space-y-0.5">
                              {macro.pins.map((pin) => {
                                const pid = `${macro.name}::${pin.name}`;
                                return (
                                  <label
                                    key={pin.name}
                                    className="flex items-center justify-between gap-1 font-mono text-[rgba(0,0,0,0.82)]"
                                  >
                                    <span className="flex items-center gap-1.5 truncate">
                                      <Checkbox
                                        controlSize="small"
                                        checked={selectedLefPins.has(pid)}
                                        onCheckedChange={() => toggleSelectedLefPin(pid)}
                                      />
                                      <span className="truncate">{pin.name}</span>
                                    </span>
                                    <span className="text-[rgba(0,0,0,0.45)] shrink-0">
                                      {pin.direction}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {obsLayers.length > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[rgba(0,0,0,0.55)]">
                              <span>Obstructions</span>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedLefObsForMacro(macro.name, obsLayers, true)
                                  }
                                  className="text-[#0A64FF] hover:underline cursor-default"
                                >
                                  All
                                </button>
                                <span>/</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedLefObsForMacro(macro.name, obsLayers, false)
                                  }
                                  className="text-[#0A64FF] hover:underline cursor-default"
                                >
                                  None
                                </button>
                              </div>
                            </div>
                            {obsLayers.map((layer) => {
                              const oid = `${macro.name}::${layer}`;
                              return (
                                <label
                                  key={layer}
                                  className="flex items-center gap-1.5 font-mono text-[rgba(0,0,0,0.82)]"
                                >
                                  <Checkbox
                                    controlSize="small"
                                    checked={selectedLefObs.has(oid)}
                                    onCheckedChange={() => toggleSelectedLefObs(oid)}
                                  />
                                  <span>{layer}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {leftTab === 'explorer' && mode === 'def' && defFile && (
          <div className="space-y-3">
            {/* DEF Display Toggles */}
            <div className="rounded-[4px] bg-white/80 border border-[rgba(0,0,0,0.12)] p-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-[rgba(0,0,0,0.50)]">DEF Display</div>
              {[
                { label: 'Show die area', checked: showDieArea, set: setShowDieArea },
                {
                  label: 'Show component names',
                  checked: showComponentText,
                  set: setShowComponentText,
                },
                {
                  label: 'Show cell pins and OBS',
                  checked: showCellDetails,
                  set: setShowCellDetails,
                },
              ].map((t) => (
                <label
                  key={t.label}
                  className="flex items-center justify-between text-[11px] text-[rgba(0,0,0,0.85)]"
                >
                  <span>{t.label}</span>
                  <Checkbox
                    controlSize="small"
                    checked={t.checked}
                    onCheckedChange={(v) => t.set(Boolean(v))}
                  />
                </label>
              ))}
            </div>

            <SearchInput
              controlSize="small"
              value={defSearch}
              onChange={(e) => setDefSearch(e.target.value)}
              onClear={() => setDefSearch('')}
              placeholder="Filter components, pins, nets"
            />

            {/* Components */}
            <section className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-semibold text-[rgba(0,0,0,0.82)]">
                  <Checkbox
                    controlSize="small"
                    checked={showComponents}
                    onCheckedChange={(v) => setShowComponents(Boolean(v))}
                  />
                  <span>Components ({defFile.data.components.length.toLocaleString()})</span>
                </label>
                <div className="flex gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={selectAllComponents}
                    className="text-[#0A64FF] hover:underline cursor-default"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={clearSelectedComponents}
                    className="text-[#0A64FF] hover:underline cursor-default"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <ResizableScrollList
                id="components"
                label="Components"
                height={defListHeights.components}
                defaultMaxHeight={128}
                onHeightChange={(h) => setDefListHeight('components', h)}
              >
                {filteredComponents.map((c) => {
                  const sc = scene.componentByName.get(c.name);
                  return (
                    <div
                      key={c.name}
                      className="flex items-center justify-between gap-1 px-1.5 py-0.5 hover:bg-[#F2F6FF] font-mono text-[10px]"
                    >
                      <label className="flex items-center gap-1.5 truncate flex-1">
                        <Checkbox
                          controlSize="small"
                          checked={selectedComponents.has(c.name)}
                          onCheckedChange={() => toggleSelectedComponent(c.name)}
                        />
                        <span className="truncate text-[rgba(0,0,0,0.85)]">{c.name}</span>
                      </label>
                      {sc && (
                        <button
                          type="button"
                          onClick={() => focusBBox(sc.bbox)}
                          className="text-[#0A64FF] hover:underline shrink-0 cursor-default"
                        >
                          {c.macroName}
                        </button>
                      )}
                    </div>
                  );
                })}
              </ResizableScrollList>
            </section>

            {/* Pins */}
            <section className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-semibold text-[rgba(0,0,0,0.82)]">
                  <Checkbox
                    controlSize="small"
                    checked={showPins}
                    onCheckedChange={(v) => setShowPins(Boolean(v))}
                  />
                  <span>Pins ({defFile.data.pins.length})</span>
                </label>
                <div className="flex gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={selectAllPins}
                    className="text-[#0A64FF] hover:underline cursor-default"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={clearSelectedPins}
                    className="text-[#0A64FF] hover:underline cursor-default"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <ResizableScrollList
                id="pins"
                label="Pins"
                height={defListHeights.pins}
                defaultMaxHeight={112}
                onHeightChange={(h) => setDefListHeight('pins', h)}
              >
                {filteredPins.map((p) => {
                  const sp = scene.defPins.find((dp) => dp.name === p.name);
                  return (
                    <div
                      key={p.name}
                      className="flex items-center justify-between gap-1 px-1.5 py-0.5 hover:bg-[#F2F6FF] font-mono text-[10px]"
                    >
                      <label className="flex items-center gap-1.5 truncate flex-1">
                        <Checkbox
                          controlSize="small"
                          checked={selectedPins.has(p.name)}
                          onCheckedChange={() => toggleSelectedPin(p.name)}
                        />
                        <span className="truncate text-[rgba(0,0,0,0.85)]">{p.name}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => sp && focusBBox(sp.bbox)}
                        className="text-[rgba(0,0,0,0.52)] hover:text-[#0A64FF] shrink-0 cursor-default"
                      >
                        {p.direction || 'PIN'}
                      </button>
                    </div>
                  );
                })}
              </ResizableScrollList>
            </section>

            {/* Special Nets */}
            <section className="space-y-1">
              <label className="flex items-center gap-1.5 font-semibold text-[rgba(0,0,0,0.82)]">
                <Checkbox
                  controlSize="small"
                  checked={showSpecialNets}
                  onCheckedChange={(v) => setShowSpecialNets(Boolean(v))}
                />
                <span>Special Nets ({defFile.data.specialNets.length})</span>
              </label>
              <div className="space-y-0.5">
                {defFile.data.specialNets.map((sn) => (
                  <div
                    key={sn.name}
                    className="flex items-center justify-between px-2 py-1 rounded-[3px] bg-white border border-[rgba(0,0,0,0.12)] font-mono text-[10px]"
                  >
                    <span className="flex items-center gap-1.5 text-[rgba(0,0,0,0.85)]">
                      <span
                        className={`w-2 h-2 rounded-[2px] ${
                          sn.useType === 'POWER'
                            ? 'bg-[#D93025]'
                            : sn.useType === 'GROUND'
                              ? 'bg-[#0A64FF]'
                              : 'bg-[#E3A008]'
                        }`}
                      />
                      {sn.name}
                    </span>
                    <span className="text-[rgba(0,0,0,0.48)] tabular-nums">
                      {sn.routes.length} routes
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Signal Nets */}
            <section className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-semibold text-[rgba(0,0,0,0.82)]">
                  <Checkbox
                    controlSize="small"
                    checked={showNets}
                    onCheckedChange={(v) => setShowNets(Boolean(v))}
                  />
                  <span>Nets ({defFile.data.nets.length.toLocaleString()})</span>
                </label>
                <div className="flex gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={selectAllNets}
                    className="text-[#0A64FF] hover:underline cursor-default"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={clearSelectedNets}
                    className="text-[#0A64FF] hover:underline cursor-default"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <ResizableScrollList
                id="nets"
                label="Nets"
                height={defListHeights.nets}
                defaultMaxHeight={128}
                onHeightChange={(h) => setDefListHeight('nets', h)}
              >
                {filteredNets.map((n) => (
                  <div
                    key={n.name}
                    className="flex items-center justify-between gap-1 px-1.5 py-0.5 hover:bg-[#F2F6FF] font-mono text-[10px]"
                  >
                    <label className="flex items-center gap-1.5 truncate flex-1">
                      <Checkbox
                        controlSize="small"
                        checked={selectedNets.has(n.name)}
                        onCheckedChange={() => toggleSelectedNet(n.name)}
                      />
                      <span className="truncate text-[rgba(0,0,0,0.85)]">{n.name}</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        let netBox: BBox | null = null;
                        for (const seg of scene.segments) {
                          if (seg.netName === n.name) netBox = unionBBox(netBox, seg.bbox);
                        }
                        if (!netBox) {
                          const sn = scene.nets.get(n.name);
                          if (sn) {
                            for (const conn of sn.connections) {
                              if (conn.isPin) {
                                const pin = scene.defPins.find((p) => p.name === conn.pin);
                                if (pin) netBox = unionBBox(netBox, pin.bbox);
                              } else {
                                const comp = scene.componentByName.get(conn.instance);
                                if (comp) netBox = unionBBox(netBox, comp.bbox);
                              }
                            }
                          }
                        }
                        if (netBox) focusBBox(netBox);
                      }}
                      className="text-[rgba(0,0,0,0.52)] hover:text-[#0A64FF] shrink-0 tabular-nums cursor-default"
                    >
                      {n.routes.length}r/{n.connections.length}c
                    </button>
                  </div>
                ))}
              </ResizableScrollList>
            </section>
          </div>
        )}

        {leftTab === 'drc' && (
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Button
                variant="default"
                size="small"
                data-testid="drc-panel-run-btn"
                disabled={drcRunning || (lefFiles.length === 0 && !defFile)}
                onClick={() => void runBuiltInDrc()}
                className="flex-1"
              >
                {drcRunning ? 'Checking…' : 'Check Design Rules'}
              </Button>
              <input
                ref={drcInputRef}
                type="file"
                accept=".rpt,.lyrdb,.json,.drc"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) {
                    void ingestBrowserFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <Button
                variant="secondary"
                size="small"
                onClick={() => drcInputRef.current?.click()}
              >
                Import…
              </Button>
              {drcViolations.length > 0 && (
                <Button variant="secondary" size="small" onClick={clearDrc}>
                  Clear
                </Button>
              )}
            </div>

            {techLayerNames.length > 0 && (
              <details className="rounded-[4px] bg-white/80 border border-[rgba(0,0,0,0.12)] p-2">
                <summary className="text-[11px] font-medium text-[rgba(0,0,0,0.82)]">
                  Rule Overrides ({techLayerNames.length} layers)
                </summary>
                <div className="mt-2 space-y-1 text-[10px] font-mono tabular-nums">
                  {techLayerNames.map((lname) => {
                    const rule = techData?.layers[lname];
                    const ov = drcOverrides[lname];
                    return (
                      <div key={lname} className="grid grid-cols-3 items-center gap-1">
                        <span className="text-[rgba(0,0,0,0.78)] truncate">{lname}</span>
                        <input
                          type="number"
                          step="0.01"
                          placeholder={`W ${rule?.minWidth ?? rule?.width ?? ''}`}
                          value={ov?.minWidth ?? ''}
                          onChange={(e) =>
                            setDrcOverride(lname, {
                              minWidth: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                          className="h-[19px] bg-white border border-[rgba(0,0,0,0.22)] rounded-[2px] px-1 text-[rgba(0,0,0,0.85)]"
                        />
                        <input
                          type="number"
                          step="0.01"
                          placeholder={`S ${rule?.spacing ?? ''}`}
                          value={ov?.spacing ?? ''}
                          onChange={(e) =>
                            setDrcOverride(lname, {
                              spacing: e.target.value ? Number(e.target.value) : undefined,
                            })
                          }
                          className="h-[19px] bg-white border border-[rgba(0,0,0,0.22)] rounded-[2px] px-1 text-[rgba(0,0,0,0.85)]"
                        />
                      </div>
                    );
                  })}
                </div>
              </details>
            )}

            {drcViolations.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">
                <Select value={drcRuleFilter} onValueChange={setDrcRuleFilter}>
                  <SelectTrigger controlSize="small" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">All Rules ({drcViolations.length})</SelectItem>
                    {uniqueDrcRules.map((r) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={drcSeverityFilter}
                  onValueChange={(v) => setDrcSeverityFilter(v as 'all' | 'error' | 'warning')}
                >
                  <SelectTrigger controlSize="small" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Severities</SelectItem>
                    <SelectItem value="error">Errors</SelectItem>
                    <SelectItem value="warning">Warnings</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {drcViolations.length === 0 ? (
              <div className="rounded-[4px] bg-white border border-[rgba(0,0,0,0.12)] p-4 text-center space-y-1.5">
                <CheckCircle2 className="w-5 h-5 text-[#27C93F] mx-auto" />
                <div className="font-semibold text-[rgba(0,0,0,0.85)]">
                  No Active DRC Violations
                </div>
                <p className="text-[10px] text-[rgba(0,0,0,0.52)]">
                  Click Check Design Rules or drop an OpenROAD .rpt or KLayout .lyrdb report.
                </p>
              </div>
            ) : (
              <div className="space-y-1" data-testid="drc-violations-list">
                {filteredDrc.map((v) => {
                  const selected = selectedDrcId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-testid={`drc-item-${v.id}`}
                      data-selected={selected}
                      onClick={() => {
                        setSelectedDrcId(v.id);
                        focusBBox(v.bbox);
                      }}
                      className={`osx-sidebar__row w-full text-left rounded-[4px] p-2 border transition-colors ${
                        selected
                          ? 'border-[#0A64FF]'
                          : 'bg-white border-[rgba(0,0,0,0.12)] hover:border-[#0A64FF]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <Badge
                          variant={v.severity === 'error' ? 'destructive' : 'warning'}
                          className="max-w-[155px] truncate"
                          title={v.rule}
                        >
                          <span className="truncate">{v.rule}</span>
                        </Badge>
                        {v.layer && (
                          <span className="text-[10px] font-mono opacity-75">{v.layer}</span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] leading-snug">{v.message}</div>
                      <div className="mt-1 text-[10px] font-mono tabular-nums opacity-65">
                        ({v.bbox.minX.toFixed(2)}, {v.bbox.minY.toFixed(2)}) → (
                        {v.bbox.maxX.toFixed(2)}, {v.bbox.maxY.toFixed(2)})
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {leftTab === 'measure' && (
          <section className="space-y-2.5">
            <div className="rounded-[4px] bg-white/80 border border-[rgba(0,0,0,0.12)] p-2 space-y-1.5">
              <div className="text-[11px] font-semibold text-[rgba(0,0,0,0.50)]">
                Snap Targets
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { key: 'vertex' as const, label: 'Vertices' },
                  { key: 'pinCenter' as const, label: 'Pin centers' },
                  { key: 'edge' as const, label: 'Edges' },
                  { key: 'ortho' as const, label: 'Ortho lock' },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className={`flex items-center gap-1.5 ${
                      snapOptions.enabled
                        ? 'text-[rgba(0,0,0,0.82)]'
                        : 'text-[rgba(0,0,0,0.40)] opacity-60'
                    }`}
                  >
                    <Checkbox
                      controlSize="small"
                      disabled={!snapOptions.enabled}
                      checked={snapOptions[opt.key]}
                      onCheckedChange={(v) =>
                        setSnapOptions((prev) => ({ ...prev, [opt.key]: Boolean(v) }))
                      }
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {measurements.length > 0 && (
              <div className="flex gap-1.5">
                <Button
                  variant="secondary"
                  size="small"
                  className="flex-1"
                  onClick={() => {
                    const csv = formatMeasurementCsv(measurements, scene.dbuPerMicron || 1000);
                    void navigator.clipboard?.writeText(csv);
                    setToast({ kind: 'success', message: 'Copied measurement CSV to clipboard' });
                  }}
                >
                  Copy CSV
                </Button>
                <Button variant="destructive" size="small" onClick={clearMeasurements}>
                  Clear
                </Button>
              </div>
            )}

            {measurements.length === 0 ? (
              <div className="rounded-[4px] bg-white border border-[rgba(0,0,0,0.12)] p-4 text-center space-y-1">
                <Ruler className="w-5 h-5 text-[rgba(0,0,0,0.40)] mx-auto" />
                <div className="text-[11px] font-semibold text-[rgba(0,0,0,0.78)]">
                  No Measurements Recorded
                </div>
                <p className="text-[10px] text-[rgba(0,0,0,0.52)]">
                  Choose Distance Ruler (M) or Area Measurement (A) and click two points on the
                  layout.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5" data-testid="measurements-list">
                {measurements.map((m, idx) => {
                  const metrics = computeRulerMetrics(m, scene.dbuPerMicron || 1000);
                  return (
                    <div
                      key={m.id}
                      className="rounded-[4px] bg-white border border-[rgba(0,0,0,0.12)] p-2 space-y-1 font-mono tabular-nums text-[10px]"
                    >
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() =>
                            focusBBox({
                              minX: Math.min(m.start[0], m.end[0]),
                              minY: Math.min(m.start[1], m.end[1]),
                              maxX: Math.max(m.start[0], m.end[0]),
                              maxY: Math.max(m.start[1], m.end[1]),
                            })
                          }
                          className="text-[#0A64FF] font-semibold hover:underline cursor-default"
                        >
                          {m.kind === 'ruler' ? `Ruler #${idx + 1}` : `Area #${idx + 1}`}
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Toggle measurement visibility"
                            onClick={() => toggleMeasurementVisibility(m.id)}
                            className="p-0.5 text-[rgba(0,0,0,0.55)] hover:text-black cursor-default"
                          >
                            {m.visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            aria-label="Delete measurement"
                            onClick={() => deleteMeasurement(m.id)}
                            className="p-0.5 text-[rgba(0,0,0,0.55)] hover:text-[#D93025] cursor-default"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {m.kind === 'ruler' ? (
                        <div className="text-[rgba(0,0,0,0.78)] space-y-0.5">
                          <div>
                            Dist: <strong>{formatMicrons(metrics.euclidean)}</strong> (
                            {Math.round(metrics.euclideanDbu)} DBU)
                          </div>
                          <div className="text-[rgba(0,0,0,0.55)]">
                            dX: {formatMicrons(Math.abs(metrics.dx))} · dY:{' '}
                            {formatMicrons(Math.abs(metrics.dy))} · Manh:{' '}
                            {formatMicrons(metrics.manhattan)}
                          </div>
                        </div>
                      ) : (
                        <div className="text-[rgba(0,0,0,0.78)] space-y-0.5">
                          <div>
                            Area: <strong>{metrics.area.toFixed(4)} um²</strong>
                          </div>
                          <div className="text-[rgba(0,0,0,0.55)]">
                            W: {formatMicrons(Math.abs(metrics.dx))} · H:{' '}
                            {formatMicrons(Math.abs(metrics.dy))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Bottom List-Footer Gradient Button Bar (+ / - / Action gear, HIG p. 184) */}
      <div className="shrink-0 h-[22px] border-t border-[rgba(0,0,0,0.14)] bg-[#F0F0F0] flex items-center">
        <input
          ref={addFileInputRef}
          type="file"
          multiple
          accept=".lef,.tlef,.def,.lyp,.tf,.layermap,.json,.rpt,.lyrdb,.drc"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              void ingestBrowserFiles(e.target.files, { mergeIntoActive: true });
              e.target.value = '';
            }
          }}
        />
        <Button
          variant="gradient"
          size="gradient"
          aria-label="Add layout or technology files"
          onClick={() => addFileInputRef.current?.click()}
        >
          <Plus className="w-3 h-3" strokeWidth={2.25} />
        </Button>
        <Button
          variant="gradient"
          size="gradient"
          aria-label="Remove selected file"
          disabled={lefFiles.length === 0 && !defFile}
          onClick={activeFileRemoval}
        >
          <Minus className="w-3 h-3" strokeWidth={2.25} />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="gradient" size="gradient" aria-label="Navigator actions">
              <Settings className="w-3 h-3" strokeWidth={1.9} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem className="pl-3" onClick={() => addFileInputRef.current?.click()}>
              Add Files…
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="pl-3"
              disabled={lefFiles.length === 0}
              onClick={clearAllLefFiles}
            >
              Close All LEF Libraries
            </DropdownMenuItem>
            <DropdownMenuItem className="pl-3" disabled={!defFile} onClick={closeDefFile}>
              Close DEF Design
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
};
