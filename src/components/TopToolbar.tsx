// SPDX-License-Identifier: MIT

import React from 'react';
import {
  ChevronDown,
  Cpu,
  Download,
  FolderOpen,
  Grid3X3,
  Layers,
  Magnet,
  Maximize2,
  MousePointer,
  PanelLeft,
  PanelRight,
  Ruler,
  Scan,
  Search,
  ShieldCheck,
  Sparkles,
  SquareDashedMousePointer,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { AppIcon } from '@/components/icons/AppIcon';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useCommandRegistry } from '@/commands/useCommandRegistry';
import { SAMPLE_SUITES } from '@/samples/sampleDesigns';
import { useViewerStore } from '@/store/useViewerStore';

export interface TopToolbarProps {
  fileInputRef: React.RefObject<HTMLInputElement | null>;
}

/**
 * OS X Yosemite Unified Titlebar + Toolbar (HIG pp. 16, 118-123, 137-142):
 * - Full-width top band strictly above both sidebars (never Big Sur full-height sidebar)
 * - In-window vibrancy blur over scrolled content when active; flattens when inactive
 * - Uses Table 36-1 NSTexturedRoundedBezelStyle controls and monochrome currentColor SVGs
 */
export const TopToolbar: React.FC<TopToolbarProps> = ({ fileInputRef }) => {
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
    showMinimap,
    setShowMinimap,
    selectedCells,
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
    windowMaximized,
    setWindowMaximized,
    setShowCommandPalette,
    setShowAboutModal,
  } = useViewerStore();

  const { exportLefCsv, exportPinlistCsv, exportVerilog, exportSvg } = useCommandRegistry(() =>
    fileInputRef.current?.click(),
  );

  const hasContent = lefFiles.length > 0 || defFile !== null;

  // Document title follows HIG pp. 125-126: lowercase "untitled" when no file loaded
  const windowTitle =
    mode === 'def' && defFile
      ? `${defFile.data.designName || defFile.name}`
      : lefFiles.length === 1
        ? lefFiles[0].name
        : lefFiles.length > 1
          ? `${lefFiles[0].name} (+${lefFiles.length - 1})`
          : 'untitled';

  return (
    <header
      data-testid="unified-toolbar"
      className="osx-toolbar shrink-0 px-2.5 flex items-center justify-between gap-2 select-none z-30"
    >
      {/* Left Cluster: Traffic Lights + Sidebar + File + Samples + Mode */}
      <div className="flex items-center gap-1.5 min-w-0">
        <div className="osx-traffic-lights mr-1" role="group" aria-label="Window controls">
          <button
            type="button"
            className="osx-traffic-light osx-traffic-light--close"
            aria-label="Close active layout"
            onClick={() => {
              if (defFile) closeDefFile();
              else clearAllLefFiles();
            }}
          >
            ×
          </button>
          <button
            type="button"
            className="osx-traffic-light osx-traffic-light--minimize"
            aria-label="About LEF/DEF Viewer"
            onClick={() => setShowAboutModal(true)}
          >
            –
          </button>
          <button
            type="button"
            className="osx-traffic-light osx-traffic-light--fullscreen"
            aria-label={windowMaximized ? 'Restore window size' : 'Zoom window'}
            onClick={() => setWindowMaximized(!windowMaximized)}
          >
            +
          </button>
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="toolbar"
              size="toolbar-icon"
              data-active={leftSidebarOpen}
              aria-pressed={leftSidebarOpen}
              aria-label="Toggle Left Sidebar"
              title="Toggle Left Sidebar"
              onClick={() => setLeftSidebarOpen(!leftSidebarOpen)}
            >
              <PanelLeft className="w-3.5 h-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Show or hide the navigator sidebar</TooltipContent>
        </Tooltip>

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

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="toolbar"
              size="toolbar"
              data-testid="toolbar-open-files"
              onClick={() => fileInputRef.current?.click()}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Open…</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Open LEF, DEF, technology, or DRC files</TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="toolbar" size="toolbar" data-testid="toolbar-samples-btn">
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Samples</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-64">
            {SAMPLE_SUITES.map((s) => (
              <DropdownMenuItem
                key={s.id}
                className="pl-3"
                onClick={() => void loadSampleSuite(s.id)}
              >
                <span className="truncate">{s.name}</span>
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="pl-3"
              onClick={() => void loadLargeBenchmark(25000)}
            >
              25,000-Cell Stress Benchmark
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Window-frame Segmented Control: LEF / DEF Mode */}
        <div
          className="inline-flex items-center rounded-[4px] border border-[rgba(0,0,0,0.18)] overflow-hidden shadow-[0_1px_0_rgba(255,255,255,0.5)]"
          role="group"
          aria-label="View mode"
        >
          <button
            type="button"
            data-testid="mode-lef-btn"
            disabled={lefFiles.length === 0}
            aria-pressed={mode === 'lef'}
            onClick={() => setMode('lef')}
            className={`h-[20px] px-2 text-[11px] inline-flex items-center gap-1 border-r border-[rgba(0,0,0,0.15)] cursor-default disabled:opacity-40 ${
              mode === 'lef'
                ? 'bg-[#6E6E6E] text-white'
                : 'bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] text-[rgba(0,0,0,0.82)]'
            }`}
          >
            <Cpu className="w-3 h-3" />
            <span>LEF</span>
          </button>
          <button
            type="button"
            data-testid="mode-def-btn"
            disabled={!defFile}
            aria-pressed={mode === 'def'}
            onClick={() => setMode('def')}
            className={`h-[20px] px-2 text-[11px] inline-flex items-center gap-1 cursor-default disabled:opacity-40 ${
              mode === 'def'
                ? 'bg-[#6E6E6E] text-white'
                : 'bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] text-[rgba(0,0,0,0.82)]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>DEF</span>
          </button>
        </div>
      </div>

      {/* Center: Document Title with Proxy Icon + Canvas Tools */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="hidden xl:flex items-center gap-1.5 mr-1 min-w-0 max-w-[180px]">
          {hasContent && <AppIcon size={16} />}
          <span
            data-testid="window-title"
            className="osx-titlebar__title text-[13px] font-normal text-[#4D4D4D] truncate"
          >
            {windowTitle}
          </span>
        </div>

        {/* 4-Button Segmented Tool Switcher */}
        <div
          className="inline-flex items-center rounded-[4px] border border-[rgba(0,0,0,0.18)] overflow-hidden shadow-[0_1px_0_rgba(255,255,255,0.5)]"
          role="radiogroup"
          aria-label="Canvas tool"
        >
          {[
            { id: 'select' as const, icon: MousePointer, tip: 'Select and pan the layout (V)' },
            { id: 'zoom-box' as const, icon: SquareDashedMousePointer, tip: 'Drag a rectangle to zoom (Z)' },
            { id: 'ruler' as const, icon: Ruler, tip: 'Measure distance between two points (M)' },
            { id: 'area' as const, icon: Scan, tip: 'Measure width, height, and area (A)' },
          ].map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <Tooltip key={item.id}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={item.tip}
                    data-testid={`tool-${item.id}`}
                    onClick={() => setTool(item.id)}
                    className={`h-[20px] w-[26px] inline-flex items-center justify-center border-r border-[rgba(0,0,0,0.14)] last:border-r-0 cursor-default ${
                      active
                        ? 'bg-[#6E6E6E] text-white'
                        : 'bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] text-[rgba(0,0,0,0.78)] hover:brightness-[0.98]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>{item.tip}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="toolbar"
              size="toolbar-icon"
              data-active={snapOptions.enabled}
              aria-pressed={snapOptions.enabled}
              aria-label="Toggle geometry snap"
              onClick={() => setSnapOptions((s) => ({ ...s, enabled: !s.enabled }))}
            >
              <Magnet className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Snap</span>
            </Button>
          </TooltipTrigger>
          <TooltipContent>Snap measurements to cell edges and pins (S)</TooltipContent>
        </Tooltip>

        {/* Camera Zoom Cluster */}
        <div
          className="inline-flex items-center rounded-[4px] border border-[rgba(0,0,0,0.18)] overflow-hidden shadow-[0_1px_0_rgba(255,255,255,0.5)]"
          role="group"
          aria-label="Zoom controls"
        >
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Zoom out"
                disabled={!hasContent}
                onClick={() => rendererRef.current?.zoomOut()}
                className="h-[20px] w-[24px] inline-flex items-center justify-center border-r border-[rgba(0,0,0,0.14)] bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] text-[rgba(0,0,0,0.78)] cursor-default disabled:opacity-40"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Zoom out</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-testid="toolbar-fit-btn"
                disabled={!hasContent}
                onClick={requestFitToView}
                className="h-[20px] px-2 inline-flex items-center gap-1 border-r border-[rgba(0,0,0,0.14)] bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] text-[rgba(0,0,0,0.82)] text-[11px] cursor-default disabled:opacity-40"
              >
                <Maximize2 className="w-3 h-3" />
                <span className="hidden sm:inline">Fit</span>
              </button>
            </TooltipTrigger>
            <TooltipContent>Fit layout bounds to viewport (F)</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label="Zoom in"
                disabled={!hasContent}
                onClick={() => rendererRef.current?.zoomIn()}
                className="h-[20px] w-[24px] inline-flex items-center justify-center bg-[linear-gradient(180deg,#FFFFFF_0%,#F2F2F2_100%)] text-[rgba(0,0,0,0.78)] cursor-default disabled:opacity-40"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent>Zoom in</TooltipContent>
          </Tooltip>
        </div>

        {/* View Pop-Down Menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="toolbar" size="toolbar">
              <Grid3X3 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">View</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            <DropdownMenuLabel>Display Options</DropdownMenuLabel>
            {[
              { label: 'Cell Pins and Obstructions', checked: showCellDetails, set: setShowCellDetails },
              { label: 'Component Names', checked: showComponentText, set: setShowComponentText },
              { label: 'Pin Labels', checked: showPinText, set: setShowPinText },
              { label: 'Net Flightlines', checked: showFlightlines, set: setShowFlightlines },
              { label: 'Placement Rows', checked: showRows, set: setShowRows },
              { label: 'Routing Tracks', checked: showTracks, set: setShowTracks },
              { label: 'Global Routing Grid', checked: showGCell, set: setShowGCell },
              { label: 'Blockages', checked: showBlockages, set: setShowBlockages },
              { label: 'Overview Minimap', checked: showMinimap, set: setShowMinimap },
            ].map((t) => (
              <DropdownMenuCheckboxItem
                key={t.label}
                checked={t.checked}
                onCheckedChange={(v) => t.set(Boolean(v))}
              >
                {t.label}
              </DropdownMenuCheckboxItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="pl-3"
              disabled={lefFiles.length === 0}
              onClick={() => setShowLefDetailsModal(true)}
            >
              Show LEF Library Info
            </DropdownMenuItem>
            <DropdownMenuItem
              className="pl-3"
              disabled={!defFile}
              onClick={() => setShowDefDetailsModal(true)}
            >
              Show DEF Design Info
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Right Cluster: Run DRC + Export Pop-Down + Command Search + Inspector */}
      <div className="flex items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="toolbar"
              size="toolbar"
              data-testid="toolbar-run-drc-btn"
              disabled={!hasContent || drcRunning}
              onClick={() => void runBuiltInDrc()}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{drcRunning ? 'Checking…' : 'Run DRC'}</span>
              {drcViolations.length > 0 && (
                <span className="px-1.5 h-[14px] leading-[14px] rounded-full bg-[#D93025] text-white text-[10px] font-semibold tabular-nums">
                  {drcViolations.length}
                </span>
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent>Check geometry against technology design rules</TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="toolbar"
              size="toolbar"
              data-testid="toolbar-export-btn"
              disabled={!hasContent}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
              <ChevronDown className="w-3 h-3 opacity-70" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuItem
              className="pl-3"
              data-testid="export-png-item"
              onClick={() => setShowExportImageModal(true)}
            >
              <span>Export PNG Image…</span>
              <DropdownMenuShortcut>⇧⌘E</DropdownMenuShortcut>
            </DropdownMenuItem>
            <DropdownMenuItem
              className="pl-3"
              data-testid="export-svg-item"
              onClick={exportSvg}
            >
              Export Vector SVG
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="pl-3"
              data-testid="export-csv-item"
              disabled={lefFiles.length === 0}
              onClick={() => void exportLefCsv()}
            >
              Export LEF Summary CSV
            </DropdownMenuItem>
            <DropdownMenuItem
              className="pl-3"
              data-testid="export-pinlist-item"
              disabled={lefFiles.length === 0 || selectedCells.size === 0}
              onClick={() => void exportPinlistCsv()}
            >
              Export Selected Cells Pinlist CSV
            </DropdownMenuItem>
            <DropdownMenuItem
              className="pl-3"
              data-testid="export-verilog-item"
              disabled={lefFiles.length === 0}
              onClick={() => void exportVerilog()}
            >
              Export Verilog Stub (.v)
            </DropdownMenuItem>
            <DropdownMenuItem
              className="pl-3"
              data-testid="export-liberty-item"
              disabled={lefFiles.length === 0}
              onClick={() => setShowVoltageModal(true)}
            >
              Export Liberty Stub (.lib)…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="toolbar"
              size="toolbar-icon"
              aria-label="Search commands"
              onClick={() => setShowCommandPalette(true)}
            >
              <Search className="w-3.5 h-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Search menu commands and shortcuts (⌘K)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="toolbar"
              size="toolbar-icon"
              data-active={rightSidebarOpen}
              aria-pressed={rightSidebarOpen}
              aria-label="Toggle Right Sidebar"
              title="Toggle Right Sidebar"
              onClick={() => setRightSidebarOpen(!rightSidebarOpen)}
            >
              <PanelRight className="w-3.5 h-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Show or hide the layer inspector</TooltipContent>
        </Tooltip>
      </div>
    </header>
  );
};
