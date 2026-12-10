// SPDX-License-Identifier: MIT

import React from 'react';
import { Search } from 'lucide-react';
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarRadioGroup,
  MenubarRadioItem,
  MenubarSeparator,
  MenubarShortcut,
  MenubarSub,
  MenubarSubContent,
  MenubarSubTrigger,
  MenubarTrigger,
} from '@/components/ui/menubar';
import { SAMPLE_SUITES } from '@/samples/sampleDesigns';
import { useCommandRegistry } from '@/commands/useCommandRegistry';
import { useViewerStore } from '@/store/useViewerStore';

export interface AppMenuBarProps {
  onOpenFiles: () => void;
}

export const AppMenuBar: React.FC<AppMenuBarProps> = ({ onOpenFiles }) => {
  const {
    lefFiles,
    defFile,
    mode,
    setMode,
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
    selectedCells,
    drcViolations,
    drcRunning,
    runBuiltInDrc,
    clearDrc,
    measurements,
    clearMeasurements,
    clearAllLefFiles,
    closeDefFile,
    requestFitToView,
    rendererRef,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightSidebarOpen,
    setRightSidebarOpen,
    setLeftTab,
    loadSampleSuite,
    loadLargeBenchmark,
    canvasTheme,
    setCanvasTheme,
    windowMaximized,
    setWindowMaximized,
    windowInactive,
    setWindowInactive,
    setShowPreferencesModal,
    setShowAboutModal,
    setShowShortcutsModal,
    setShowCommandPalette,
    setShowExportImageModal,
    setShowVoltageModal,
    setShowLefDetailsModal,
    setShowDefDetailsModal,
    setShowExportImageModal: _unusedExportSetter,
    selectAllCells,
    clearSelectedCells,
    showAllLayers,
    hideAllLayers,
    showPowerOnlyLayers,
    showRoutingOnlyLayers,
    showPinsOnlyLayers,
  } = useViewerStore();

  void _unusedExportSetter;

  const { exportLefCsv, exportPinlistCsv, exportVerilog, exportSvg } =
    useCommandRegistry(onOpenFiles);

  const hasContent = lefFiles.length > 0 || defFile !== null;

  return (
    <div className="w-full shrink-0 flex items-center justify-between osx-menubar z-50">
      <Menubar className="border-none bg-transparent shadow-none backdrop-blur-none h-[22px] px-2">
        {/* App Menu (bold app title, HIG p. 88) */}
        <MenubarMenu>
          <MenubarTrigger className="font-semibold tracking-[-0.01em]">
            LEF/DEF Viewer
          </MenubarTrigger>
          <MenubarContent>
            <MenubarItem inset={false} onClick={() => setShowAboutModal(true)}>
              About LEF/DEF Viewer
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem inset={false} onClick={() => setShowPreferencesModal(true)}>
              <span>Preferences…</span>
              <MenubarShortcut>⌘,</MenubarShortcut>
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        {/* File Menu */}
        <MenubarMenu>
          <MenubarTrigger>File</MenubarTrigger>
          <MenubarContent>
            <MenubarItem inset={false} onClick={onOpenFiles}>
              <span>Open Files…</span>
              <MenubarShortcut>⌘O</MenubarShortcut>
            </MenubarItem>
            <MenubarSub>
              <MenubarSubTrigger className="pl-3">Open Sample</MenubarSubTrigger>
              <MenubarSubContent>
                {SAMPLE_SUITES.map((s) => (
                  <MenubarItem
                    key={s.id}
                    inset={false}
                    onClick={() => void loadSampleSuite(s.id)}
                  >
                    {s.name}
                  </MenubarItem>
                ))}
                <MenubarSeparator />
                <MenubarItem inset={false} onClick={() => void loadLargeBenchmark(25000)}>
                  25,000-Cell Stress Benchmark
                </MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => setShowExportImageModal(true)}
            >
              <span>Export PNG Image…</span>
              <MenubarShortcut>⇧⌘E</MenubarShortcut>
            </MenubarItem>
            <MenubarItem inset={false} disabled={!hasContent} onClick={exportSvg}>
              Export Vector SVG
            </MenubarItem>
            <MenubarSub>
              <MenubarSubTrigger className="pl-3" disabled={lefFiles.length === 0}>
                Export Library Data
              </MenubarSubTrigger>
              <MenubarSubContent>
                <MenubarItem
                  inset={false}
                  disabled={lefFiles.length === 0}
                  onClick={() => void exportLefCsv()}
                >
                  LEF Summary CSV
                </MenubarItem>
                <MenubarItem
                  inset={false}
                  disabled={lefFiles.length === 0 || selectedCells.size === 0}
                  onClick={() => void exportPinlistCsv()}
                >
                  Selected Cells Pinlist CSV
                </MenubarItem>
                <MenubarItem
                  inset={false}
                  disabled={lefFiles.length === 0}
                  onClick={() => void exportVerilog()}
                >
                  Verilog Stub (.v)
                </MenubarItem>
                <MenubarItem
                  inset={false}
                  disabled={lefFiles.length === 0}
                  onClick={() => setShowVoltageModal(true)}
                >
                  Liberty Stub (.lib)…
                </MenubarItem>
              </MenubarSubContent>
            </MenubarSub>
            <MenubarSeparator />
            <MenubarItem
              inset={false}
              disabled={lefFiles.length === 0}
              onClick={clearAllLefFiles}
            >
              Close All LEF Libraries
            </MenubarItem>
            <MenubarItem inset={false} disabled={!defFile} onClick={closeDefFile}>
              Close DEF Design
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        {/* Edit Menu */}
        <MenubarMenu>
          <MenubarTrigger>Edit</MenubarTrigger>
          <MenubarContent>
            <MenubarItem
              inset={false}
              disabled={lefFiles.length === 0}
              onClick={selectAllCells}
            >
              Select All LEF Macros
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={selectedCells.size === 0}
              onClick={clearSelectedCells}
            >
              Deselect All Macros
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem
              inset={false}
              disabled={measurements.length === 0}
              onClick={clearMeasurements}
            >
              Clear Measurements
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={drcViolations.length === 0}
              onClick={clearDrc}
            >
              Clear DRC Markers
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        {/* View Menu */}
        <MenubarMenu>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent className="min-w-[235px]">
            <MenubarRadioGroup
              value={mode}
              onValueChange={(v) => setMode(v as 'lef' | 'def')}
            >
              <MenubarRadioItem value="lef" disabled={lefFiles.length === 0}>
                LEF Cell Gallery
              </MenubarRadioItem>
              <MenubarRadioItem value="def" disabled={!defFile}>
                DEF Chip Layout
              </MenubarRadioItem>
            </MenubarRadioGroup>
            <MenubarSeparator />
            <MenubarItem inset={false} disabled={!hasContent} onClick={requestFitToView}>
              <span>Zoom to Fit</span>
              <MenubarShortcut>F</MenubarShortcut>
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => rendererRef.current?.zoomIn()}
            >
              Zoom In
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => rendererRef.current?.zoomOut()}
            >
              Zoom Out
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
            >
              <span>{leftSidebarOpen ? 'Hide Navigator Sidebar' : 'Show Navigator Sidebar'}</span>
              <MenubarShortcut>⌥⌘S</MenubarShortcut>
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
            >
              <span>{rightSidebarOpen ? 'Hide Layer Inspector' : 'Show Layer Inspector'}</span>
              <MenubarShortcut>⌥⌘I</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />
            <MenubarCheckboxItem checked={showMinimap} onCheckedChange={setShowMinimap}>
              Overview Minimap
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showCellDetails} onCheckedChange={setShowCellDetails}>
              Cell Pins and Obstructions
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showComponentText} onCheckedChange={setShowComponentText}>
              Component Names
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showPinText} onCheckedChange={setShowPinText}>
              Pin Labels
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showFlightlines} onCheckedChange={setShowFlightlines}>
              Net Flightlines
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showRows} onCheckedChange={setShowRows}>
              Placement Rows
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showTracks} onCheckedChange={setShowTracks}>
              Routing Tracks
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showGCell} onCheckedChange={setShowGCell}>
              Global Routing Grid
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showBlockages} onCheckedChange={setShowBlockages}>
              Blockages
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showRegions} onCheckedChange={setShowRegions}>
              Placement Regions
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showComponents} onCheckedChange={setShowComponents}>
              Placed Components
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showPins} onCheckedChange={setShowPins}>
              Primary I/O Pins
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showNets} onCheckedChange={setShowNets}>
              Routed Signal Nets
            </MenubarCheckboxItem>
            <MenubarCheckboxItem checked={showSpecialNets} onCheckedChange={setShowSpecialNets}>
              Power and Ground Rails
            </MenubarCheckboxItem>
            <MenubarSeparator />
            <MenubarRadioGroup
              value={canvasTheme}
              onValueChange={(v) => setCanvasTheme(v as 'dark' | 'light')}
            >
              <MenubarRadioItem value="dark">Canvas: Dark Silicon</MenubarRadioItem>
              <MenubarRadioItem value="light">Canvas: Light Paper</MenubarRadioItem>
            </MenubarRadioGroup>
          </MenubarContent>
        </MenubarMenu>

        {/* Tools Menu */}
        <MenubarMenu>
          <MenubarTrigger>Tools</MenubarTrigger>
          <MenubarContent>
            <MenubarRadioGroup
              value={tool}
              onValueChange={(v) => setTool(v as 'select' | 'zoom-box' | 'ruler' | 'area')}
            >
              <MenubarRadioItem value="select">
                <span>Select and Pan</span>
                <MenubarShortcut>V</MenubarShortcut>
              </MenubarRadioItem>
              <MenubarRadioItem value="zoom-box">
                <span>Box Zoom</span>
                <MenubarShortcut>Z</MenubarShortcut>
              </MenubarRadioItem>
              <MenubarRadioItem value="ruler">
                <span>Distance Ruler</span>
                <MenubarShortcut>M</MenubarShortcut>
              </MenubarRadioItem>
              <MenubarRadioItem value="area">
                <span>Area Measurement</span>
                <MenubarShortcut>A</MenubarShortcut>
              </MenubarRadioItem>
            </MenubarRadioGroup>
            <MenubarSeparator />
            <MenubarCheckboxItem
              checked={snapOptions.enabled}
              onCheckedChange={(v) => setSnapOptions((s) => ({ ...s, enabled: Boolean(v) }))}
            >
              <span>Geometry Snap</span>
              <MenubarShortcut>S</MenubarShortcut>
            </MenubarCheckboxItem>
          </MenubarContent>
        </MenubarMenu>

        {/* Design Menu */}
        <MenubarMenu>
          <MenubarTrigger>Design</MenubarTrigger>
          <MenubarContent className="min-w-[225px]">
            <MenubarItem
              inset={false}
              disabled={!hasContent || drcRunning}
              onClick={() => void runBuiltInDrc()}
            >
              <span>Run Design Rule Check</span>
              <MenubarShortcut>⇧⌘D</MenubarShortcut>
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={drcViolations.length === 0}
              onClick={clearDrc}
            >
              Clear DRC Markers
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem inset={false} disabled={!hasContent} onClick={showAllLayers}>
              Show All Layers
            </MenubarItem>
            <MenubarItem inset={false} disabled={!hasContent} onClick={hideAllLayers}>
              Hide All Layers
            </MenubarItem>
            <MenubarItem inset={false} disabled={!hasContent} onClick={showPowerOnlyLayers}>
              Show Power Mesh Layers
            </MenubarItem>
            <MenubarItem inset={false} disabled={!hasContent} onClick={showRoutingOnlyLayers}>
              Show Routing Layers
            </MenubarItem>
            <MenubarItem inset={false} disabled={!hasContent} onClick={showPinsOnlyLayers}>
              Show Pin Layers
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem
              inset={false}
              disabled={lefFiles.length === 0}
              onClick={() => setShowLefDetailsModal(true)}
            >
              Show LEF Library Info
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={!defFile}
              onClick={() => setShowDefDetailsModal(true)}
            >
              Show DEF Design Info
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        {/* Window Menu */}
        <MenubarMenu>
          <MenubarTrigger>Window</MenubarTrigger>
          <MenubarContent>
            <MenubarItem inset={false} onClick={() => setWindowMaximized(!windowMaximized)}>
              {windowMaximized ? 'Restore Window Size' : 'Zoom Window'}
            </MenubarItem>
            <MenubarCheckboxItem checked={windowInactive} onCheckedChange={setWindowInactive}>
              Simulate Inactive Chrome
            </MenubarCheckboxItem>
            <MenubarSeparator />
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => {
                setLeftSidebarOpen(true);
                setLeftTab('files');
              }}
            >
              Files Navigator
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => {
                setLeftSidebarOpen(true);
                setLeftTab('explorer');
              }}
            >
              Design Explorer
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => {
                setLeftSidebarOpen(true);
                setLeftTab('drc');
              }}
            >
              DRC Violations
            </MenubarItem>
            <MenubarItem
              inset={false}
              disabled={!hasContent}
              onClick={() => {
                setLeftSidebarOpen(true);
                setLeftTab('measure');
              }}
            >
              Measurements
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>

        {/* Help Menu */}
        <MenubarMenu>
          <MenubarTrigger>Help</MenubarTrigger>
          <MenubarContent align="end">
            <MenubarItem inset={false} onClick={() => setShowCommandPalette(true)}>
              <span>Search Menu Commands…</span>
              <MenubarShortcut>⌘K</MenubarShortcut>
            </MenubarItem>
            <MenubarSeparator />
            <MenubarItem inset={false} onClick={() => setShowShortcutsModal(true)}>
              Keyboard Shortcuts
            </MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>

      {/* Menu Bar Extras (right side, HIG p. 87) */}
      <div className="flex items-center gap-3 pr-3 text-[12px] text-[rgba(0,0,0,0.72)] select-none">
        <button
          type="button"
          data-testid="menubar-spotlight-btn"
          aria-label="Search commands"
          onClick={() => setShowCommandPalette(true)}
          className="inline-flex items-center gap-1 px-1.5 h-[18px] rounded-[3px] hover:bg-black/8 cursor-default"
        >
          <Search className="w-3 h-3" />
          <span className="hidden md:inline text-[11px] tabular-nums">⌘K</span>
        </button>
      </div>
    </div>
  );
};
