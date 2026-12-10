// SPDX-License-Identifier: MIT

import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  FileCode,
  FolderOpen,
  Layers,
  Ruler,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { computeRulerMetrics, formatMeasurementCsv, formatMicrons } from '@lefdef/renderer';
import { unionBBox, type BBox, type TechPresetName } from '@lefdef/core';
import { useViewerStore } from '../store/useViewerStore';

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
    removeLefFile,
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
  const [drcRuleFilter, setDrcRuleFilter] = useState('ALL');
  const [drcSeverityFilter, setDrcSeverityFilter] = useState<'all' | 'error' | 'warning'>('all');
  const drcInputRef = useRef<HTMLInputElement>(null);

  const allMacros = useMemo(() => {
    const out: Array<{ fileId: string; fileName: string; macro: (typeof lefFiles)[0]['data']['macros'][0] }> = [];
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

  return (
    <aside className="w-80 shrink-0 bg-slate-900/95 border-r border-slate-800 flex flex-col h-full select-none z-20">
      {/* Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/60 p-1 gap-1 text-[11px] font-medium">
        {[
          { id: 'files' as const, label: 'Files', icon: FileCode },
          { id: 'explorer' as const, label: 'Explorer', icon: Layers },
          {
            id: 'drc' as const,
            label: drcViolations.length > 0 ? `DRC (${drcViolations.length})` : 'DRC',
            icon: ShieldAlert,
          },
          {
            id: 'measure' as const,
            label: measurements.length > 0 ? `Meas (${measurements.length})` : 'Measure',
            icon: Ruler,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = leftTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              data-testid={`left-tab-${t.id}`}
              onClick={() => setLeftTab(t.id)}
              className={`py-1.5 px-1 rounded-md flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                active
                  ? 'bg-slate-800 text-cyan-300 border border-slate-700'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Icon className="w-3 h-3 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 text-xs space-y-4">
        {leftTab === 'files' && (
          <>
            {/* LEF Files */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  LEF Libraries ({lefFiles.length})
                </h3>
              </div>
              {lefFiles.length === 0 ? (
                <p className="text-slate-500 text-[11px]">No LEF files loaded.</p>
              ) : (
                <div className="space-y-1.5">
                  {lefFiles.map((f) => (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950/70 border border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="text-slate-200 font-medium truncate">{f.name}</div>
                        <div className="text-[10px] font-mono text-slate-500">
                          {f.data.macros.length} macros • {f.data.layers.length} layers
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLefFile(f.id)}
                        title="Remove LEF file"
                        className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* DEF File */}
            <section className="space-y-2 pt-2 border-t border-slate-800">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                DEF Design
              </h3>
              {!defFile ? (
                <p className="text-slate-500 text-[11px]">No DEF file loaded.</p>
              ) : (
                <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-emerald-300 truncate">{defFile.name}</span>
                    <button
                      type="button"
                      onClick={closeDefFile}
                      className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1 text-[11px] font-mono text-slate-400">
                    <span>Design: {defFile.data.designName}</span>
                    <span>DBU: {defFile.data.unitsPerMicron}/um</span>
                    <span>Comps: {defFile.data.components.length.toLocaleString()}</span>
                    <span>Nets: {defFile.data.nets.length.toLocaleString()}</span>
                    <span>Pins: {defFile.data.pins.length}</span>
                    <span>Vias: {defFile.data.vias.length}</span>
                  </div>
                  {missingMacroNames.length > 0 && (
                    <div className="mt-2 p-2 rounded bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-300">
                      <div className="font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Missing {missingMacroNames.length} LEF Macro(s)
                      </div>
                      <div className="mt-1 font-mono text-[10px] text-rose-200/80 max-h-20 overflow-y-auto">
                        {missingMacroNames.join(', ')}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Technology & PDK Presets */}
            <section className="space-y-2 pt-2 border-t border-slate-800">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Technology &amp; PDK Theme
              </h3>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-300">Palette Preset</span>
                <select
                  value={techPreset}
                  onChange={(e) => applyTechPreset(e.target.value as TechPresetName)}
                  className="bg-slate-950 border border-slate-700 rounded-md px-2 py-1 text-xs text-slate-200"
                >
                  <option value="auto">Auto (Standard EDA)</option>
                  <option value="sky130">SkyWater SKY130</option>
                  <option value="asap7">ASAP7 FinFET</option>
                  <option value="freepdk45">FreePDK45</option>
                </select>
              </div>
              {techData ? (
                <div className="rounded-lg bg-slate-950/70 border border-slate-800 p-2.5 space-y-1 text-[11px]">
                  <div className="text-cyan-300 font-medium">{techData.name}</div>
                  <div className="font-mono text-slate-400">
                    Layers: {Object.keys(techData.layers).length} • Styles:{' '}
                    {Object.keys(techData.layerStyles).length}
                    {techData.manufacturingGrid ? ` • Grid: ${techData.manufacturingGrid} um` : ''}
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-slate-500">
                  Drop a <code className="text-slate-300">.tlef</code>,{' '}
                  <code className="text-slate-300">.lyp</code>,{' '}
                  <code className="text-slate-300">.tf</code>, or{' '}
                  <code className="text-slate-300">.layermap</code> file to load PDK rules.
                </p>
              )}
            </section>
          </>
        )}

        {leftTab === 'explorer' && mode === 'lef' && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                LEF Macros ({filteredMacros.length}/{allMacros.length})
              </h3>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={selectAllCells}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 cursor-pointer"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={clearSelectedCells}
                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={macroFilter}
                onChange={(e) => setMacroFilter(e.target.value)}
                placeholder="Filter macros..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-950 border border-slate-800 focus:border-cyan-500/50 outline-none text-xs text-slate-200"
              />
              {macroFilter && (
                <button
                  type="button"
                  onClick={() => setMacroFilter('')}
                  className="absolute right-2 top-1.5 text-slate-500 hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-1">
              {filteredMacros.slice(0, 300).map(({ fileId, fileName, macro }) => {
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
                    className="rounded-lg bg-slate-950/60 border border-slate-800/90 px-2 py-1.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectedCell(macro.name)}
                        className="accent-cyan-400 cursor-pointer"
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
                        className="flex-1 flex items-center justify-between text-left min-w-0 cursor-pointer"
                      >
                        <span className="font-mono text-slate-200 truncate">{macro.name}</span>
                        <span className="text-[10px] text-slate-500 flex items-center gap-1 shrink-0">
                          {macro.sizeX.toFixed(2)}×{macro.sizeY.toFixed(2)}
                          <ChevronRight
                            className={`w-3 h-3 transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                          />
                        </span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-2 pl-4 space-y-2 border-t border-slate-800/80 pt-1.5 text-[11px]">
                        <div className="text-slate-400 font-mono">
                          {macro.class || 'CORE'} • {macro.pins.length} pins
                          {lefFiles.length > 1 ? ` • ${fileName}` : ''}
                        </div>

                        {macro.pins.length > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span>PINs</span>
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
                                  className="hover:text-cyan-300 cursor-pointer"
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
                                  className="hover:text-cyan-300 cursor-pointer"
                                >
                                  None
                                </button>
                              </div>
                            </div>
                            <div className="max-h-28 overflow-y-auto space-y-0.5">
                              {macro.pins.map((pin) => {
                                const pid = `${macro.name}::${pin.name}`;
                                return (
                                  <label
                                    key={pin.name}
                                    className="flex items-center justify-between gap-1 text-[10px] font-mono text-slate-300 cursor-pointer"
                                  >
                                    <span className="flex items-center gap-1.5 truncate">
                                      <input
                                        type="checkbox"
                                        checked={selectedLefPins.has(pid)}
                                        onChange={() => toggleSelectedLefPin(pid)}
                                        className="accent-cyan-400"
                                      />
                                      <span className="truncate">{pin.name}</span>
                                    </span>
                                    <span className="text-slate-500 shrink-0">{pin.direction}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {obsLayers.length > 0 && (
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                              <span>OBS Layers</span>
                              <div className="flex gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedLefObsForMacro(macro.name, obsLayers, true)
                                  }
                                  className="hover:text-cyan-300 cursor-pointer"
                                >
                                  All
                                </button>
                                <span>/</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedLefObsForMacro(macro.name, obsLayers, false)
                                  }
                                  className="hover:text-cyan-300 cursor-pointer"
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
                                  className="flex items-center gap-1.5 text-[10px] font-mono text-slate-300 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={selectedLefObs.has(oid)}
                                    onChange={() => toggleSelectedLefObs(oid)}
                                    className="accent-cyan-400"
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
            <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                DEF Display
              </div>
              {[
                { label: 'Show Die Area', checked: showDieArea, set: setShowDieArea },
                { label: 'Show Component Names', checked: showComponentText, set: setShowComponentText },
                { label: 'Show Cell Details (PIN/OBS)', checked: showCellDetails, set: setShowCellDetails },
              ].map((t) => (
                <label key={t.label} className="flex items-center justify-between text-[11px] cursor-pointer">
                  <span className="text-slate-300">{t.label}</span>
                  <input
                    type="checkbox"
                    checked={t.checked}
                    onChange={(e) => t.set(e.target.checked)}
                    className="accent-cyan-400"
                  />
                </label>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2" />
              <input
                type="text"
                value={defSearch}
                onChange={(e) => setDefSearch(e.target.value)}
                placeholder="Search components, pins, nets..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg bg-slate-950 border border-slate-800 focus:border-cyan-500/50 outline-none text-xs text-slate-200"
              />
            </div>

            {/* Components */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-semibold text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showComponents}
                    onChange={(e) => setShowComponents(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Components ({defFile.data.components.length.toLocaleString()})</span>
                </label>
                <div className="flex gap-1 text-[10px]">
                  <button type="button" onClick={selectAllComponents} className="text-slate-400 hover:text-cyan-300 cursor-pointer">All</button>
                  <button type="button" onClick={clearSelectedComponents} className="text-slate-400 hover:text-cyan-300 cursor-pointer">Clear</button>
                </div>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-0.5 rounded-lg bg-slate-950/60 border border-slate-800 p-1.5">
                {filteredComponents.map((c) => {
                  const sc = scene.componentByName.get(c.name);
                  return (
                    <div
                      key={c.name}
                      className="flex items-center justify-between gap-1 px-1 py-0.5 rounded hover:bg-slate-800/70 text-[11px] font-mono"
                    >
                      <label className="flex items-center gap-1.5 truncate cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={selectedComponents.has(c.name)}
                          onChange={() => toggleSelectedComponent(c.name)}
                          className="accent-cyan-400"
                        />
                        <span className="truncate text-slate-200">{c.name}</span>
                      </label>
                      {sc && (
                        <button
                          type="button"
                          onClick={() => focusBBox(sc.bbox)}
                          className="text-[10px] text-cyan-400 hover:text-cyan-200 shrink-0 cursor-pointer"
                        >
                          {c.macroName}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Pins */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-semibold text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPins}
                    onChange={(e) => setShowPins(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Pins ({defFile.data.pins.length})</span>
                </label>
                <div className="flex gap-1 text-[10px]">
                  <button type="button" onClick={selectAllPins} className="text-slate-400 hover:text-cyan-300 cursor-pointer">All</button>
                  <button type="button" onClick={clearSelectedPins} className="text-slate-400 hover:text-cyan-300 cursor-pointer">Clear</button>
                </div>
              </div>
              <div className="max-h-32 overflow-y-auto space-y-0.5 rounded-lg bg-slate-950/60 border border-slate-800 p-1.5">
                {filteredPins.map((p) => {
                  const sp = scene.defPins.find((dp) => dp.name === p.name);
                  return (
                    <div
                      key={p.name}
                      className="flex items-center justify-between gap-1 px-1 py-0.5 rounded hover:bg-slate-800/70 text-[11px] font-mono"
                    >
                      <label className="flex items-center gap-1.5 truncate cursor-pointer flex-1">
                        <input
                          type="checkbox"
                          checked={selectedPins.has(p.name)}
                          onChange={() => toggleSelectedPin(p.name)}
                          className="accent-cyan-400"
                        />
                        <span className="truncate text-slate-200">{p.name}</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => sp && focusBBox(sp.bbox)}
                        className="text-[10px] text-slate-400 hover:text-cyan-300 shrink-0 cursor-pointer"
                      >
                        {p.direction || 'PIN'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Special Nets */}
            <section className="space-y-1.5">
              <label className="flex items-center gap-1.5 font-semibold text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showSpecialNets}
                  onChange={(e) => setShowSpecialNets(e.target.checked)}
                  className="accent-cyan-400"
                />
                <span>Special Nets ({defFile.data.specialNets.length})</span>
              </label>
              <div className="space-y-1">
                {defFile.data.specialNets.map((sn) => (
                  <div
                    key={sn.name}
                    className="flex items-center justify-between px-2 py-1 rounded bg-slate-950/60 border border-slate-800 text-[11px] font-mono"
                  >
                    <span className="flex items-center gap-1.5 text-slate-200">
                      <span
                        className={`w-2 h-2 rounded-sm ${
                          sn.useType === 'POWER'
                            ? 'bg-rose-500'
                            : sn.useType === 'GROUND'
                              ? 'bg-blue-500'
                              : 'bg-amber-400'
                        }`}
                      />
                      {sn.name}
                    </span>
                    <span className="text-slate-500">{sn.routes.length} routes</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Signal Nets */}
            <section className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 font-semibold text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showNets}
                    onChange={(e) => setShowNets(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  <span>Nets ({defFile.data.nets.length.toLocaleString()})</span>
                </label>
                <div className="flex gap-1 text-[10px]">
                  <button type="button" onClick={selectAllNets} className="text-slate-400 hover:text-cyan-300 cursor-pointer">All</button>
                  <button type="button" onClick={clearSelectedNets} className="text-slate-400 hover:text-cyan-300 cursor-pointer">Clear</button>
                </div>
              </div>
              <div className="max-h-36 overflow-y-auto space-y-0.5 rounded-lg bg-slate-950/60 border border-slate-800 p-1.5">
                {filteredNets.map((n) => (
                  <div
                    key={n.name}
                    className="flex items-center justify-between gap-1 px-1 py-0.5 rounded hover:bg-slate-800/70 text-[11px] font-mono"
                  >
                    <label className="flex items-center gap-1.5 truncate cursor-pointer flex-1">
                      <input
                        type="checkbox"
                        checked={selectedNets.has(n.name)}
                        onChange={() => toggleSelectedNet(n.name)}
                        className="accent-cyan-400"
                      />
                      <span className="truncate text-slate-200">{n.name}</span>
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
                      className="text-[10px] text-slate-400 hover:text-cyan-300 shrink-0 cursor-pointer"
                    >
                      {n.routes.length}r/{n.connections.length}c
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {leftTab === 'drc' && (
          <section className="space-y-3">
            <div className="flex gap-1.5">
              <button
                type="button"
                data-testid="drc-panel-run-btn"
                disabled={drcRunning || (lefFiles.length === 0 && !defFile)}
                onClick={() => void runBuiltInDrc()}
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs cursor-pointer disabled:opacity-40"
              >
                {drcRunning ? 'Checking...' : 'Run Built-in DRC'}
              </button>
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
              <button
                type="button"
                onClick={() => drcInputRef.current?.click()}
                title="Import OpenROAD .rpt / KLayout .lyrdb / .drc.json"
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer flex items-center gap-1"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                Import
              </button>
              {drcViolations.length > 0 && (
                <button
                  type="button"
                  onClick={clearDrc}
                  title="Clear DRC violations"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Rule Overrides */}
            {techLayerNames.length > 0 && (
              <details className="rounded-lg bg-slate-950/60 border border-slate-800 p-2">
                <summary className="text-[11px] font-medium text-slate-300 cursor-pointer">
                  Rule Overrides ({techLayerNames.length} layers)
                </summary>
                <div className="mt-2 space-y-1.5 text-[10px] font-mono">
                  {techLayerNames.map((lname) => {
                    const rule = techData?.layers[lname];
                    const ov = drcOverrides[lname];
                    return (
                      <div key={lname} className="grid grid-cols-3 items-center gap-1">
                        <span className="text-slate-300 truncate">{lname}</span>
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
                          className="bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-slate-200"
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
                          className="bg-slate-900 border border-slate-700 rounded px-1 py-0.5 text-slate-200"
                        />
                      </div>
                    );
                  })}
                </div>
              </details>
            )}

            {/* Filters */}
            {drcViolations.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={drcRuleFilter}
                  onChange={(e) => setDrcRuleFilter(e.target.value)}
                  className="bg-slate-950 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-200"
                >
                  <option value="ALL">All Rules ({drcViolations.length})</option>
                  {uniqueDrcRules.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <select
                  value={drcSeverityFilter}
                  onChange={(e) =>
                    setDrcSeverityFilter(e.target.value as 'all' | 'error' | 'warning')
                  }
                  className="bg-slate-950 border border-slate-800 rounded-md px-2 py-1 text-[11px] text-slate-200"
                >
                  <option value="all">All Severities</option>
                  <option value="error">Errors</option>
                  <option value="warning">Warnings</option>
                </select>
              </div>
            )}

            {/* Violation Cards */}
            {drcViolations.length === 0 ? (
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 text-center text-slate-400 space-y-1.5">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
                <div className="font-medium text-slate-200">No Active DRC Violations</div>
                <p className="text-[11px] text-slate-500">
                  Click "Run Built-in DRC" or drop an OpenROAD <code>.rpt</code> / KLayout{' '}
                  <code>.lyrdb</code> report.
                </p>
              </div>
            ) : (
              <div className="space-y-1.5" data-testid="drc-violations-list">
                {filteredDrc.map((v) => {
                  const selected = selectedDrcId === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      data-testid={`drc-item-${v.id}`}
                      onClick={() => {
                        setSelectedDrcId(v.id);
                        focusBBox(v.bbox);
                      }}
                      className={`w-full text-left rounded-lg p-2 border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-rose-500/20 border-rose-400/70'
                          : 'bg-slate-950/70 border-slate-800 hover:border-rose-500/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded font-mono ${
                            v.severity === 'error'
                              ? 'bg-rose-500/25 text-rose-300'
                              : 'bg-amber-500/25 text-amber-300'
                          }`}
                        >
                          {v.rule}
                        </span>
                        {v.layer && (
                          <span className="text-[10px] font-mono text-cyan-300">{v.layer}</span>
                        )}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-200 leading-snug">
                        {v.message}
                      </div>
                      <div className="mt-1 text-[10px] font-mono text-slate-500">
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
          <section className="space-y-3">
            {/* Snap Controls */}
            <div className="rounded-lg bg-slate-950/60 border border-slate-800 p-2.5 space-y-1.5">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Snap Settings
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { key: 'enabled' as const, label: 'Enable Snap' },
                  { key: 'vertex' as const, label: 'Vertices' },
                  { key: 'pinCenter' as const, label: 'Pin Centers' },
                  { key: 'edge' as const, label: 'Edges' },
                  { key: 'ortho' as const, label: 'Ortho Lock' },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-center gap-1.5 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={snapOptions[opt.key]}
                      onChange={(e) =>
                        setSnapOptions((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                      }
                      className="accent-cyan-400"
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Actions */}
            {measurements.length > 0 && (
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const csv = formatMeasurementCsv(measurements, scene.dbuPerMicron || 1000);
                    void navigator.clipboard?.writeText(csv);
                    setToast({ kind: 'success', message: 'Copied measurement CSV to clipboard' });
                  }}
                  className="flex-1 py-1 px-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  Copy CSV
                </button>
                <button
                  type="button"
                  onClick={clearMeasurements}
                  className="py-1 px-2 rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </div>
            )}

            {/* List */}
            {measurements.length === 0 ? (
              <div className="rounded-xl bg-slate-950/60 border border-slate-800 p-4 text-center text-slate-500 text-[11px]">
                Select the <strong className="text-slate-300">Ruler (M)</strong> or{' '}
                <strong className="text-slate-300">Area (A)</strong> tool in the top bar and click
                two points on the canvas.
              </div>
            ) : (
              <div className="space-y-1.5" data-testid="measurements-list">
                {measurements.map((m, idx) => {
                  const metrics = computeRulerMetrics(m, scene.dbuPerMicron || 1000);
                  return (
                    <div
                      key={m.id}
                      className="rounded-lg bg-slate-950/70 border border-slate-800 p-2 space-y-1 font-mono text-[11px]"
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
                          className="text-amber-300 font-semibold hover:underline cursor-pointer"
                        >
                          {m.kind === 'ruler' ? `Ruler #${idx + 1}` : `Area #${idx + 1}`}
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleMeasurementVisibility(m.id)}
                            className="p-0.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                          >
                            {m.visible ? (
                              <Eye className="w-3.5 h-3.5" />
                            ) : (
                              <EyeOff className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteMeasurement(m.id)}
                            className="p-0.5 text-slate-400 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {m.kind === 'ruler' ? (
                        <div className="text-slate-300 space-y-0.5 text-[10px]">
                          <div>
                            Dist: <span className="text-white">{formatMicrons(metrics.euclidean)}</span>{' '}
                            ({Math.round(metrics.euclideanDbu)} DBU)
                          </div>
                          <div className="text-slate-400">
                            dX: {formatMicrons(Math.abs(metrics.dx))} • dY:{' '}
                            {formatMicrons(Math.abs(metrics.dy))} • Manh:{' '}
                            {formatMicrons(metrics.manhattan)}
                          </div>
                        </div>
                      ) : (
                        <div className="text-slate-300 space-y-0.5 text-[10px]">
                          <div>
                            Area: <span className="text-white">{metrics.area.toFixed(4)} um²</span>
                          </div>
                          <div className="text-slate-400">
                            W: {formatMicrons(Math.abs(metrics.dx))} • H:{' '}
                            {formatMicrons(Math.abs(metrics.dy))} • Perim:{' '}
                            {formatMicrons(metrics.perimeter)}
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
    </aside>
  );
};
