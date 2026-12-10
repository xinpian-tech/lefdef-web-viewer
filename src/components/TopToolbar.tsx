// SPDX-License-Identifier: MIT

import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  Cpu,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Gauge,
  Grid3X3,
  Image,
  Info,
  Layers,
  Magnet,
  Maximize2,
  MousePointer,
  PanelLeft,
  PanelRight,
  Route,
  Ruler,
  Scan,
  ShieldCheck,
  Sparkles,
  SquareDashedMousePointer,
  Tag,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  exportCellPinlistToCsv,
  exportLefMacrosToCsv,
  exportToSvg,
  exportVerilogStub,
} from '@lefdef/exporters';
import { SAMPLE_SUITES } from '../samples/sampleDesigns';
import { useViewerStore } from '../store/useViewerStore';
import { downloadTextFile, downloadZipFiles, stripExtension } from '../utils/download';

export const TopToolbar: React.FC = () => {
  const {
    lefFiles,
    defFile,
    techData,
    mode,
    setMode,
    tool,
    setTool,
    snapOptions,
    setSnapOptions,
    layerStyles,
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
    showMinimap,
    setShowMinimap,
    selectedCells,
    selectedComponents,
    selectedPins,
    selectedNets,
    selectedLefPins,
    selectedLefObs,
    showDieArea,
    measurements,
    drcViolations,
    drcRunning,
    runBuiltInDrc,
    ingestBrowserFiles,
    loadSampleSuite,
    loadLargeBenchmark,
    clearAllLefFiles,
    closeDefFile,
    requestFitToView,
    rendererRef,
    setShowVoltageModal,
    setShowExportImageModal,
    setShowLefDetailsModal,
    setShowDefDetailsModal,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightSidebarOpen,
    setRightSidebarOpen,
    setToast,
  } = useViewerStore();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [openMenu, setOpenMenu] = useState<'samples' | 'view' | 'export' | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const hasContent = lefFiles.length > 0 || defFile !== null;

  const handleExportLefCsv = async () => {
    setOpenMenu(null);
    if (lefFiles.length === 0) return;
    if (lefFiles.length === 1) {
      const f = lefFiles[0];
      downloadTextFile(
        exportLefMacrosToCsv(f.data),
        `${stripExtension(f.name)}.csv`,
        'text/csv;charset=utf-8',
      );
    } else {
      await downloadZipFiles(
        lefFiles.map((f) => ({
          name: `${stripExtension(f.name)}.csv`,
          content: exportLefMacrosToCsv(f.data),
        })),
        'lef_macros_csv.zip',
      );
    }
    setToast({ kind: 'success', message: `Exported CSV for ${lefFiles.length} LEF file(s)` });
  };

  const handleExportPinlistCsv = async () => {
    setOpenMenu(null);
    const macros = lefFiles
      .flatMap((f) => f.data.macros)
      .filter((m) => selectedCells.has(m.name));
    if (macros.length === 0) {
      setToast({ kind: 'error', message: 'Select one or more LEF macros first' });
      return;
    }
    if (macros.length === 1) {
      downloadTextFile(
        exportCellPinlistToCsv(macros[0]),
        `${macros[0].name}.csv`,
        'text/csv;charset=utf-8',
      );
    } else {
      await downloadZipFiles(
        macros.map((m) => ({
          name: `${m.name}.csv`,
          content: exportCellPinlistToCsv(m),
        })),
        'selected_pinlists.zip',
      );
    }
    setToast({
      kind: 'success',
      message: `Exported pinlist CSV for ${macros.length} cell(s)`,
    });
  };

  const handleExportVerilog = async () => {
    setOpenMenu(null);
    if (lefFiles.length === 0) return;
    if (lefFiles.length === 1) {
      const f = lefFiles[0];
      const base = stripExtension(f.name);
      downloadTextFile(exportVerilogStub(f.data, base), `${base}.v`, 'text/plain;charset=utf-8');
    } else {
      await downloadZipFiles(
        lefFiles.map((f) => {
          const base = stripExtension(f.name);
          return { name: `${base}.v`, content: exportVerilogStub(f.data, base) };
        }),
        'verilog_stubs.zip',
      );
    }
    setToast({
      kind: 'success',
      message: `Exported Verilog stub (.v) for ${lefFiles.length} LEF file(s)`,
    });
  };

  const handleExportSvg = () => {
    setOpenMenu(null);
    if (!hasContent) return;
    const svg = exportToSvg({
      lefFiles: lefFiles.map((f) => f.data),
      def: defFile?.data ?? null,
      tech: techData,
      layerStyles,
      mode,
      selectedCells: [...selectedCells],
      selectedComponents: [...selectedComponents],
      selectedPins: [...selectedPins],
      selectedNets: [...selectedNets],
      selectedLefPins: [...selectedLefPins],
      selectedLefObs: [...selectedLefObs],
      showCellDetails,
      showComponentText,
      showPinText,
      showDieArea,
      showRows,
      showTracks,
      showBlockages,
      measurements,
      drcViolations,
      backgroundColor: '#020617',
      includeScaleBar: true,
    });
    const baseName =
      mode === 'def' && defFile
        ? stripExtension(defFile.name)
        : lefFiles[0]
          ? stripExtension(lefFiles[0].name)
          : 'layout';
    downloadTextFile(svg, `${baseName}.svg`, 'image/svg+xml;charset=utf-8');
    setToast({ kind: 'success', message: `Exported ${baseName}.svg` });
  };

  return (
    <header
      ref={menuContainerRef}
      className="h-11 shrink-0 bg-slate-900 border-b border-slate-800 px-2.5 flex items-center justify-between gap-2 select-none z-30"
    >
      {/* Left: Brand + File Open + Samples */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
          title="Toggle Left Sidebar"
          className={`p-1.5 rounded-md border text-xs transition-colors cursor-pointer ${
            leftSidebarOpen
              ? 'bg-slate-800 border-slate-700 text-slate-200'
              : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800'
          }`}
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 pr-2 border-r border-slate-800">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center text-slate-950 font-bold text-xs shadow">
            LD
          </div>
          <span className="text-xs font-semibold tracking-tight text-slate-100 hidden sm:inline">
            LEF/DEF Viewer
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".lef,.tlef,.def,.lyp,.tf,.layermap,.json,.rpt,.lyrdb,.drc"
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
          data-testid="toolbar-open-files"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Open Files</span>
        </button>

        {/* Samples Dropdown */}
        <div className="relative">
          <button
            type="button"
            data-testid="toolbar-samples-btn"
            onClick={() => setOpenMenu(openMenu === 'samples' ? null : 'samples')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline">Samples</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === 'samples' && (
            <div className="absolute left-0 mt-1.5 w-72 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-1.5 z-50">
              {SAMPLE_SUITES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    void loadSampleSuite(s.id);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-medium text-slate-100">{s.name}</div>
                  <div className="text-[11px] text-slate-400 line-clamp-1">{s.description}</div>
                </button>
              ))}
              <div className="my-1 border-t border-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  void loadLargeBenchmark(25000);
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-amber-500/10 text-amber-300 transition-colors cursor-pointer flex items-center gap-2"
              >
                <Gauge className="w-3.5 h-3.5 shrink-0" />
                <div>
                  <div className="text-xs font-medium">25,000-Cell Stress Benchmark</div>
                  <div className="text-[11px] text-amber-400/70">Test spatial culling &amp; 60fps LOD</div>
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center bg-slate-950/80 border border-slate-800 rounded-md p-0.5 ml-1">
          <button
            type="button"
            data-testid="mode-lef-btn"
            disabled={lefFiles.length === 0}
            onClick={() => setMode('lef')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 ${
              mode === 'lef' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Cpu className="w-3 h-3" />
            LEF
          </button>
          <button
            type="button"
            data-testid="mode-def-btn"
            disabled={!defFile}
            onClick={() => setMode('def')}
            className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1 ${
              mode === 'def' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-3 h-3" />
            DEF
          </button>
        </div>
      </div>

      {/* Center: Tools & Camera */}
      <div className="flex items-center gap-1">
        <div className="flex items-center bg-slate-950/80 border border-slate-800 rounded-md p-0.5">
          {[
            { id: 'select' as const, icon: MousePointer, label: 'Select / Pan (V)' },
            { id: 'zoom-box' as const, icon: SquareDashedMousePointer, label: 'Box Zoom (Z)' },
            { id: 'ruler' as const, icon: Ruler, label: 'Distance Ruler (M)' },
            { id: 'area' as const, icon: Scan, label: 'Area Measure (A)' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`tool-${item.id}`}
                title={item.label}
                onClick={() => setTool(item.id)}
                className={`p-1.5 rounded text-xs transition-colors cursor-pointer ${
                  tool === item.id
                    ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                    : 'text-slate-400 hover:text-slate-100 border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          title="Toggle Snap (S)"
          onClick={() => setSnapOptions((s) => ({ ...s, enabled: !s.enabled }))}
          className={`px-2 py-1 rounded-md border text-[11px] font-medium flex items-center gap-1 cursor-pointer transition-colors ${
            snapOptions.enabled
              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              : 'bg-slate-800/70 border-slate-700 text-slate-400'
          }`}
        >
          <Magnet className="w-3 h-3" />
          <span className="hidden lg:inline">Snap</span>
        </button>

        <div className="flex items-center gap-0.5 ml-1">
          <button
            type="button"
            title="Zoom Out"
            onClick={() => rendererRef.current?.zoomOut()}
            className="p-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="toolbar-fit-btn"
            title="Fit to View (F)"
            onClick={requestFitToView}
            className="px-2 py-1 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700/80 text-[11px] font-medium flex items-center gap-1 cursor-pointer"
          >
            <Maximize2 className="w-3 h-3" />
            <span className="hidden sm:inline">Fit</span>
          </button>
          <button
            type="button"
            title="Zoom In"
            onClick={() => rendererRef.current?.zoomIn()}
            className="p-1.5 rounded-md bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/80 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* View Options Menu */}
        <div className="relative ml-1">
          <button
            type="button"
            onClick={() => setOpenMenu(openMenu === 'view' ? null : 'view')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
          >
            <Grid3X3 className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden lg:inline">View</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === 'view' && (
            <div className="absolute right-0 mt-1.5 w-60 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-2 z-50 text-xs">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 px-2 pb-1">
                Display Toggles
              </div>
              {[
                { label: 'Cell Details (Pins/OBS)', checked: showCellDetails, set: setShowCellDetails, icon: Box },
                { label: 'Component Names', checked: showComponentText, set: setShowComponentText, icon: Tag },
                { label: 'Pin Labels', checked: showPinText, set: setShowPinText, icon: Tag },
                { label: 'Net Flightlines', checked: showFlightlines, set: setShowFlightlines, icon: Route },
                { label: 'DEF Rows', checked: showRows, set: setShowRows, icon: Grid3X3 },
                { label: 'DEF Tracks', checked: showTracks, set: setShowTracks, icon: Grid3X3 },
                { label: 'GCell Grid', checked: showGCell, set: setShowGCell, icon: Grid3X3 },
                { label: 'Blockages', checked: showBlockages, set: setShowBlockages, icon: Layers },
                { label: 'Minimap', checked: showMinimap, set: setShowMinimap, icon: Scan },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <label
                    key={t.label}
                    className="flex items-center justify-between px-2 py-1.5 rounded-md hover:bg-slate-800 cursor-pointer"
                  >
                    <span className="flex items-center gap-2 text-slate-200">
                      <Icon className="w-3.5 h-3.5 text-slate-400" />
                      {t.label}
                    </span>
                    <input
                      type="checkbox"
                      checked={t.checked}
                      onChange={(e) => t.set(e.target.checked)}
                      className="accent-cyan-400"
                    />
                  </label>
                );
              })}
              <div className="my-1.5 border-t border-slate-800" />
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setShowLefDetailsModal(true);
                }}
                className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-800 text-slate-200 flex items-center gap-2 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5 text-cyan-400" />
                LEF Details Inspector...
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  setShowDefDetailsModal(true);
                }}
                className="w-full text-left px-2 py-1.5 rounded-md hover:bg-slate-800 text-slate-200 flex items-center gap-2 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5 text-cyan-400" />
                DEF Details Inspector...
              </button>
              {(lefFiles.length > 0 || defFile) && (
                <>
                  <div className="my-1.5 border-t border-slate-800" />
                  {lefFiles.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        clearAllLefFiles();
                      }}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-rose-500/15 text-rose-300 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Close All LEF Files
                    </button>
                  )}
                  {defFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        closeDefFile();
                      }}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-rose-500/15 text-rose-300 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Close DEF File
                    </button>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: DRC + Export + Right Sidebar Toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          data-testid="toolbar-run-drc-btn"
          disabled={!hasContent || drcRunning}
          onClick={() => void runBuiltInDrc()}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            drcViolations.length > 0
              ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/40'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{drcRunning ? 'Checking...' : 'Run DRC'}</span>
          {drcViolations.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[10px] font-bold">
              {drcViolations.length}
            </span>
          )}
        </button>

        {/* Export Dropdown */}
        <div className="relative">
          <button
            type="button"
            data-testid="toolbar-export-btn"
            disabled={!hasContent}
            onClick={() => setOpenMenu(openMenu === 'export' ? null : 'export')}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Download className="w-3.5 h-3.5 text-cyan-400" />
            <span>Export</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {openMenu === 'export' && (
            <div className="absolute right-0 mt-1.5 w-64 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl p-1.5 z-50 text-xs">
              <button
                type="button"
                data-testid="export-png-item"
                onClick={() => {
                  setOpenMenu(null);
                  setShowExportImageModal(true);
                }}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800 text-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <Image className="w-4 h-4 text-cyan-400" />
                <div>
                  <div className="font-medium">Export PNG Image...</div>
                  <div className="text-[10px] text-slate-400">1x / 2x / 4x HiDPI + scale bar</div>
                </div>
              </button>

              <button
                type="button"
                data-testid="export-svg-item"
                onClick={handleExportSvg}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800 text-slate-100 flex items-center gap-2 cursor-pointer"
              >
                <FileCode2 className="w-4 h-4 text-emerald-400" />
                <div>
                  <div className="font-medium">Export Vector SVG</div>
                  <div className="text-[10px] text-slate-400">Lossless layers, labels &amp; DRC</div>
                </div>
              </button>

              <div className="my-1 border-t border-slate-800" />

              <button
                type="button"
                data-testid="export-csv-item"
                disabled={lefFiles.length === 0}
                onClick={() => void handleExportLefCsv()}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <FileSpreadsheet className="w-4 h-4 text-amber-400" />
                <span>Export LEF Summary CSV</span>
              </button>

              <button
                type="button"
                data-testid="export-pinlist-item"
                disabled={lefFiles.length === 0 || selectedCells.size === 0}
                onClick={() => void handleExportPinlistCsv()}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <FileSpreadsheet className="w-4 h-4 text-amber-300" />
                <span>Export Selected Cells Pinlist CSV</span>
              </button>

              <button
                type="button"
                data-testid="export-verilog-item"
                disabled={lefFiles.length === 0}
                onClick={() => void handleExportVerilog()}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <FileText className="w-4 h-4 text-purple-400" />
                <span>Export Verilog Stub (.v)</span>
              </button>

              <button
                type="button"
                data-testid="export-liberty-item"
                disabled={lefFiles.length === 0}
                onClick={() => {
                  setOpenMenu(null);
                  setShowVoltageModal(true);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-slate-800 text-slate-200 flex items-center gap-2 cursor-pointer disabled:opacity-40"
              >
                <FileText className="w-4 h-4 text-pink-400" />
                <span>Export Liberty Stub (.lib)...</span>
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
          title="Toggle Right Sidebar"
          className={`p-1.5 rounded-md border text-xs transition-colors cursor-pointer ${
            rightSidebarOpen
              ? 'bg-slate-800 border-slate-700 text-slate-200'
              : 'bg-transparent border-transparent text-slate-400 hover:bg-slate-800'
          }`}
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
