// SPDX-License-Identifier: MIT

import { useCallback, useEffect, useMemo } from 'react';
import {
  exportCellPinlistToCsv,
  exportLefMacrosToCsv,
  exportToSvg,
  exportVerilogStub,
} from '@lefdef/exporters';
import { isModShortcut } from '@/lib/keyboard';
import { downloadTextFile, downloadZipFiles, stripExtension } from '@/utils/download';
import { useViewerStore } from '@/store/useViewerStore';

export interface CommandEntry {
  id: string;
  label: string;
  breadcrumb: string;
  shortcut?: string;
  disabled?: boolean;
  disabledReason?: string;
  checked?: boolean;
  keywords?: string[];
  run: () => void | Promise<void>;
}

export function useCommandRegistry(openFilePicker?: () => void) {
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
    selectedCells,
    selectedComponents,
    selectedPins,
    selectedNets,
    selectedLefPins,
    selectedLefObs,
    measurements,
    drcViolations,
    drcRunning,
    runBuiltInDrc,
    clearDrc,
    clearMeasurements,
    clearAllLefFiles,
    closeDefFile,
    closeWorkspace,
    activeTabId,
    closeWorkspaceTab,
    openDashboardTab,
    clearWorkspaceCache,
    requestFitToView,
    rendererRef,
    leftSidebarOpen,
    setLeftSidebarOpen,
    rightSidebarOpen,
    setRightSidebarOpen,
    setLeftTab,
    setShowVoltageModal,
    setShowExportImageModal,
    setShowLefDetailsModal,
    setShowDefDetailsModal,
    setShowPreferencesModal,
    setShowAboutModal,
    setShowShortcutsModal,
    setShowCommandPalette,
    showCommandPalette,
    canvasTheme,
    setCanvasTheme,
    showAllLayers,
    hideAllLayers,
    showPowerOnlyLayers,
    showRoutingOnlyLayers,
    showPinsOnlyLayers,
    setAlertDialog,
    setToast,
  } = useViewerStore();

  const hasContent = lefFiles.length > 0 || defFile !== null;

  const exportLefCsv = useCallback(async () => {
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
  }, [lefFiles, setToast]);

  const exportPinlistCsv = useCallback(async () => {
    const macros = lefFiles
      .flatMap((f) => f.data.macros)
      .filter((m) => selectedCells.has(m.name));
    if (macros.length === 0) {
      setAlertDialog({
        title: 'No LEF macros selected for pinlist export.',
        description:
          'Select at least one standard cell in the Explorer sidebar before exporting a pinlist CSV archive.',
        actionLabel: 'Done',
      });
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
  }, [lefFiles, selectedCells, setAlertDialog, setToast]);

  const exportVerilog = useCallback(async () => {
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
  }, [lefFiles, setToast]);

  const exportSvg = useCallback(() => {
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
      backgroundColor: canvasTheme === 'light' ? '#fafafa' : '#10151e',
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
  }, [
    hasContent,
    lefFiles,
    defFile,
    techData,
    layerStyles,
    mode,
    selectedCells,
    selectedComponents,
    selectedPins,
    selectedNets,
    selectedLefPins,
    selectedLefObs,
    showCellDetails,
    showComponentText,
    showPinText,
    showDieArea,
    showRows,
    showTracks,
    showBlockages,
    measurements,
    drcViolations,
    canvasTheme,
    setToast,
  ]);

  const commands = useMemo<CommandEntry[]>(
    () => [
      {
        id: 'app.about',
        label: 'About LEF/DEF Viewer',
        breadcrumb: 'Help › About LEF/DEF Viewer',
        run: () => setShowAboutModal(true),
      },
      {
        id: 'app.preferences',
        label: 'Preferences…',
        breadcrumb: 'Settings › Preferences…',
        shortcut: '⌘,',
        run: () => setShowPreferencesModal(true),
      },
      {
        id: 'app.clearCache',
        label: 'Clear Saved Workspace Cache',
        breadcrumb: 'Settings › Clear Saved Workspace Cache',
        run: clearWorkspaceCache,
      },
      {
        id: 'file.open',
        label: 'Open Files…',
        breadcrumb: 'File › Open Files…',
        shortcut: '⌘O',
        disabled: !openFilePicker,
        disabledReason: 'Use Open Files… in the toolbar',
        run: () => openFilePicker?.(),
      },
      {
        id: 'file.export.png',
        label: 'Export PNG Image…',
        breadcrumb: 'File › Export PNG Image…',
        shortcut: '⇧⌘E',
        disabled: !hasContent,
        disabledReason: 'Load a LEF or DEF file first',
        run: () => setShowExportImageModal(true),
      },
      {
        id: 'file.export.svg',
        label: 'Export Vector SVG',
        breadcrumb: 'File › Export Vector SVG',
        disabled: !hasContent,
        disabledReason: 'Load a LEF or DEF file first',
        run: exportSvg,
      },
      {
        id: 'file.export.csv',
        label: 'Export LEF Summary CSV',
        breadcrumb: 'File › Export LEF Summary CSV',
        disabled: lefFiles.length === 0,
        disabledReason: 'Load a LEF library first',
        run: () => exportLefCsv(),
      },
      {
        id: 'file.export.pinlist',
        label: 'Export Selected Cells Pinlist CSV',
        breadcrumb: 'File › Export Selected Cells Pinlist CSV',
        disabled: lefFiles.length === 0 || selectedCells.size === 0,
        disabledReason: 'Select LEF macros in the Explorer first',
        run: () => exportPinlistCsv(),
      },
      {
        id: 'file.export.verilog',
        label: 'Export Verilog Stub (.v)',
        breadcrumb: 'File › Export Verilog Stub (.v)',
        disabled: lefFiles.length === 0,
        disabledReason: 'Load a LEF library first',
        run: () => exportVerilog(),
      },
      {
        id: 'file.export.liberty',
        label: 'Export Liberty Stub (.lib)…',
        breadcrumb: 'File › Export Liberty Stub (.lib)…',
        disabled: lefFiles.length === 0,
        disabledReason: 'Load a LEF library first',
        run: () => setShowVoltageModal(true),
      },
      {
        id: 'file.closeLef',
        label: 'Close All LEF Libraries',
        breadcrumb: 'File › Close All LEF Libraries',
        disabled: lefFiles.length === 0,
        disabledReason: 'No LEF files loaded',
        run: clearAllLefFiles,
      },
      {
        id: 'file.closeDef',
        label: 'Close DEF Design',
        breadcrumb: 'File › Close DEF Design',
        disabled: !defFile,
        disabledReason: 'No DEF file loaded',
        run: closeDefFile,
      },
      {
        id: 'file.closeActiveTab',
        label: 'Close Active Tab',
        breadcrumb: 'File › Close Active Tab',
        disabled: activeTabId === null,
        disabledReason: 'No active design or library tab',
        run: () => {
          if (activeTabId) closeWorkspaceTab(activeTabId);
        },
      },
      {
        id: 'file.closeWorkspace',
        label: 'Close Workspace',
        breadcrumb: 'File › Close Workspace',
        disabled: !hasContent,
        disabledReason: 'No files loaded',
        run: closeWorkspace,
      },
      {
        id: 'window.newTabDashboard',
        label: 'Open Dashboard (New Tab)',
        breadcrumb: 'Navigation › Open Dashboard',
        disabled: !hasContent,
        disabledReason: 'Already on dashboard',
        run: openDashboardTab,
      },
      {
        id: 'view.mode.lef',
        label: 'Switch to LEF Cell Gallery',
        breadcrumb: 'View › LEF Cell Gallery',
        disabled: lefFiles.length === 0,
        disabledReason: 'No LEF files loaded',
        checked: mode === 'lef',
        run: () => setMode('lef'),
      },
      {
        id: 'view.mode.def',
        label: 'Switch to DEF Chip Layout',
        breadcrumb: 'View › DEF Chip Layout',
        disabled: !defFile,
        disabledReason: 'No DEF file loaded',
        checked: mode === 'def',
        run: () => setMode('def'),
      },
      {
        id: 'view.fit',
        label: 'Zoom to Fit',
        breadcrumb: 'View › Zoom to Fit',
        shortcut: 'F',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: requestFitToView,
      },
      {
        id: 'view.zoomIn',
        label: 'Zoom In',
        breadcrumb: 'View › Zoom In',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => rendererRef.current?.zoomIn(),
      },
      {
        id: 'view.zoomOut',
        label: 'Zoom Out',
        breadcrumb: 'View › Zoom Out',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => rendererRef.current?.zoomOut(),
      },
      {
        id: 'view.sidebar.left',
        label: leftSidebarOpen ? 'Hide Navigator Sidebar' : 'Show Navigator Sidebar',
        breadcrumb: 'View › Navigator Sidebar',
        shortcut: '⌥⌘S',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => setLeftSidebarOpen(!leftSidebarOpen),
      },
      {
        id: 'view.sidebar.right',
        label: rightSidebarOpen ? 'Hide Layer Inspector' : 'Show Layer Inspector',
        breadcrumb: 'View › Layer Inspector',
        shortcut: '⌥⌘I',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => setRightSidebarOpen(!rightSidebarOpen),
      },
      {
        id: 'view.minimap',
        label: 'Overview Minimap',
        breadcrumb: 'View › Overview Minimap',
        checked: showMinimap,
        run: () => setShowMinimap(!showMinimap),
      },
      {
        id: 'view.dieArea',
        label: 'Die Area Outline',
        breadcrumb: 'View › Die Area Outline',
        checked: showDieArea,
        run: () => setShowDieArea(!showDieArea),
      },
      {
        id: 'view.details',
        label: 'Cell Pins and Obstructions',
        breadcrumb: 'View › Cell Pins and Obstructions',
        checked: showCellDetails,
        run: () => setShowCellDetails(!showCellDetails),
      },
      {
        id: 'view.compText',
        label: 'Component Names',
        breadcrumb: 'View › Component Names',
        checked: showComponentText,
        run: () => setShowComponentText(!showComponentText),
      },
      {
        id: 'view.pinText',
        label: 'Pin Labels',
        breadcrumb: 'View › Pin Labels',
        checked: showPinText,
        run: () => setShowPinText(!showPinText),
      },
      {
        id: 'view.flightlines',
        label: 'Net Flightlines',
        breadcrumb: 'View › Net Flightlines',
        checked: showFlightlines,
        run: () => setShowFlightlines(!showFlightlines),
      },
      {
        id: 'view.rows',
        label: 'Placement Rows',
        breadcrumb: 'View › Placement Rows',
        checked: showRows,
        run: () => setShowRows(!showRows),
      },
      {
        id: 'view.tracks',
        label: 'Routing Tracks',
        breadcrumb: 'View › Routing Tracks',
        checked: showTracks,
        run: () => setShowTracks(!showTracks),
      },
      {
        id: 'view.gcell',
        label: 'Global Routing Grid',
        breadcrumb: 'View › Global Routing Grid',
        checked: showGCell,
        run: () => setShowGCell(!showGCell),
      },
      {
        id: 'view.blockages',
        label: 'Blockages',
        breadcrumb: 'View › Blockages',
        checked: showBlockages,
        run: () => setShowBlockages(!showBlockages),
      },
      {
        id: 'view.regions',
        label: 'Placement Regions',
        breadcrumb: 'View › Placement Regions',
        checked: showRegions,
        run: () => setShowRegions(!showRegions),
      },
      {
        id: 'view.components',
        label: 'Placed Components',
        breadcrumb: 'View › Placed Components',
        checked: showComponents,
        run: () => setShowComponents(!showComponents),
      },
      {
        id: 'view.pins',
        label: 'Primary I/O Pins',
        breadcrumb: 'View › Primary I/O Pins',
        checked: showPins,
        run: () => setShowPins(!showPins),
      },
      {
        id: 'view.nets',
        label: 'Routed Signal Nets',
        breadcrumb: 'View › Routed Signal Nets',
        checked: showNets,
        run: () => setShowNets(!showNets),
      },
      {
        id: 'view.specialNets',
        label: 'Power and Ground Rails',
        breadcrumb: 'View › Power and Ground Rails',
        checked: showSpecialNets,
        run: () => setShowSpecialNets(!showSpecialNets),
      },
      {
        id: 'view.canvasTheme',
        label: canvasTheme === 'dark' ? 'Switch Canvas to Light Paper' : 'Switch Canvas to Dark Silicon',
        breadcrumb: 'View › Canvas Theme',
        run: () => setCanvasTheme(canvasTheme === 'dark' ? 'light' : 'dark'),
      },
      {
        id: 'tools.select',
        label: 'Select and Pan',
        breadcrumb: 'Tools › Select and Pan',
        shortcut: 'V',
        checked: tool === 'select',
        run: () => setTool('select'),
      },
      {
        id: 'tools.zoomBox',
        label: 'Box Zoom',
        breadcrumb: 'Tools › Box Zoom',
        shortcut: 'Z',
        checked: tool === 'zoom-box',
        run: () => setTool('zoom-box'),
      },
      {
        id: 'tools.ruler',
        label: 'Distance Ruler',
        breadcrumb: 'Tools › Distance Ruler',
        shortcut: 'M',
        checked: tool === 'ruler',
        run: () => setTool('ruler'),
      },
      {
        id: 'tools.area',
        label: 'Area Measurement',
        breadcrumb: 'Tools › Area Measurement',
        shortcut: 'A',
        checked: tool === 'area',
        run: () => setTool('area'),
      },
      {
        id: 'tools.snap',
        label: 'Geometry Snap',
        breadcrumb: 'Tools › Geometry Snap',
        shortcut: 'S',
        checked: snapOptions.enabled,
        run: () => setSnapOptions((s) => ({ ...s, enabled: !s.enabled })),
      },
      {
        id: 'tools.clearMeasurements',
        label: 'Clear All Measurements',
        breadcrumb: 'Tools › Clear All Measurements',
        disabled: measurements.length === 0,
        disabledReason: 'No active measurements',
        run: clearMeasurements,
      },
      {
        id: 'design.runDrc',
        label: 'Run Design Rule Check',
        breadcrumb: 'Design › Run Design Rule Check',
        shortcut: '⇧⌘D',
        disabled: !hasContent || drcRunning,
        disabledReason: 'Load a layout first',
        run: () => runBuiltInDrc(),
      },
      {
        id: 'design.clearDrc',
        label: 'Clear DRC Markers',
        breadcrumb: 'Design › Clear DRC Markers',
        disabled: drcViolations.length === 0,
        disabledReason: 'No DRC violations active',
        run: clearDrc,
      },
      {
        id: 'design.layersAll',
        label: 'Show All Layers',
        breadcrumb: 'Design › Show All Layers',
        disabled: !hasContent,
        disabledReason: 'No layers loaded',
        run: showAllLayers,
      },
      {
        id: 'design.layersNone',
        label: 'Hide All Layers',
        breadcrumb: 'Design › Hide All Layers',
        disabled: !hasContent,
        disabledReason: 'No layers loaded',
        run: hideAllLayers,
      },
      {
        id: 'design.layersPower',
        label: 'Show Power Mesh Layers',
        breadcrumb: 'Design › Show Power Mesh Layers',
        disabled: !hasContent,
        disabledReason: 'No layers loaded',
        run: showPowerOnlyLayers,
      },
      {
        id: 'design.layersRouting',
        label: 'Show Routing Layers',
        breadcrumb: 'Design › Show Routing Layers',
        disabled: !hasContent,
        disabledReason: 'No layers loaded',
        run: showRoutingOnlyLayers,
      },
      {
        id: 'design.layersPins',
        label: 'Show Pin Layers',
        breadcrumb: 'Design › Show Pin Layers',
        disabled: !hasContent,
        disabledReason: 'No layers loaded',
        run: showPinsOnlyLayers,
      },
      {
        id: 'design.lefInfo',
        label: 'Show LEF Library Info',
        breadcrumb: 'Design › LEF Library Info',
        disabled: lefFiles.length === 0,
        disabledReason: 'No LEF files loaded',
        run: () => setShowLefDetailsModal(true),
      },
      {
        id: 'design.defInfo',
        label: 'Show DEF Design Info',
        breadcrumb: 'Design › DEF Design Info',
        disabled: !defFile,
        disabledReason: 'No DEF file loaded',
        run: () => setShowDefDetailsModal(true),
      },
      {
        id: 'window.tab.files',
        label: 'Show Files Navigator',
        breadcrumb: 'Navigation › Files Navigator',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => {
          setLeftSidebarOpen(true);
          setLeftTab('files');
        },
      },
      {
        id: 'window.tab.explorer',
        label: 'Show Design Explorer',
        breadcrumb: 'Navigation › Design Explorer',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => {
          setLeftSidebarOpen(true);
          setLeftTab('explorer');
        },
      },
      {
        id: 'window.tab.drc',
        label: 'Show DRC Violations',
        breadcrumb: 'Navigation › DRC Violations',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => {
          setLeftSidebarOpen(true);
          setLeftTab('drc');
        },
      },
      {
        id: 'window.tab.measure',
        label: 'Show Measurements',
        breadcrumb: 'Navigation › Measurements',
        disabled: !hasContent,
        disabledReason: 'Load a layout first',
        run: () => {
          setLeftSidebarOpen(true);
          setLeftTab('measure');
        },
      },
      {
        id: 'help.shortcuts',
        label: 'Keyboard Shortcuts',
        breadcrumb: 'Help › Keyboard Shortcuts',
        run: () => setShowShortcutsModal(true),
      },
    ],
    [
      activeTabId,
      canvasTheme,
      clearAllLefFiles,
      clearDrc,
      clearMeasurements,
      clearWorkspaceCache,
      closeDefFile,
      closeWorkspace,
      closeWorkspaceTab,
      defFile,
      drcRunning,
      drcViolations.length,
      exportLefCsv,
      exportPinlistCsv,
      exportSvg,
      exportVerilog,
      hasContent,
      hideAllLayers,
      lefFiles.length,
      leftSidebarOpen,
      measurements.length,
      mode,
      openDashboardTab,
      openFilePicker,
      rendererRef,
      requestFitToView,
      rightSidebarOpen,
      runBuiltInDrc,
      selectedCells.size,
      setCanvasTheme,
      setLeftSidebarOpen,
      setLeftTab,
      setMode,
      setRightSidebarOpen,
      setShowAboutModal,
      setShowBlockages,
      setShowCellDetails,
      setShowComponentText,
      setShowComponents,
      setShowDefDetailsModal,
      setShowDieArea,
      setShowExportImageModal,
      setShowFlightlines,
      setShowGCell,
      setShowLefDetailsModal,
      setShowMinimap,
      setShowNets,
      setShowPinText,
      setShowPins,
      setShowPreferencesModal,
      setShowRegions,
      setShowRows,
      setShowShortcutsModal,
      setShowSpecialNets,
      setShowTracks,
      setShowVoltageModal,
      setSnapOptions,
      setTool,
      showAllLayers,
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
      showPinsOnlyLayers,
      showPowerOnlyLayers,
      showRegions,
      showRoutingOnlyLayers,
      showRows,
      showSpecialNets,
      showTracks,
      snapOptions.enabled,
      tool,
    ],
  );

  // Global desktop keyboard chords (⌃⌥⇧⌘ safe across macOS & Windows/Linux)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isModShortcut(e, 'k')) {
        e.preventDefault();
        setShowCommandPalette(!showCommandPalette);
        return;
      }
      if (isModShortcut(e, ',')) {
        e.preventDefault();
        setShowPreferencesModal(true);
        return;
      }
      if (isModShortcut(e, 'o') && openFilePicker) {
        e.preventDefault();
        openFilePicker();
        return;
      }
      if (isModShortcut(e, 'e', { shift: true }) && hasContent) {
        e.preventDefault();
        setShowExportImageModal(true);
        return;
      }
      if (isModShortcut(e, 'd', { shift: true }) && hasContent && !drcRunning) {
        e.preventDefault();
        void runBuiltInDrc();
        return;
      }
      if (isModShortcut(e, 's', { alt: true }) && hasContent) {
        e.preventDefault();
        setLeftSidebarOpen(!leftSidebarOpen);
        return;
      }
      if (isModShortcut(e, 'i', { alt: true }) && hasContent) {
        e.preventDefault();
        setRightSidebarOpen(!rightSidebarOpen);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    drcRunning,
    hasContent,
    leftSidebarOpen,
    openFilePicker,
    rightSidebarOpen,
    runBuiltInDrc,
    setLeftSidebarOpen,
    setRightSidebarOpen,
    setShowCommandPalette,
    setShowExportImageModal,
    setShowPreferencesModal,
    showCommandPalette,
  ]);

  return {
    commands,
    exportLefCsv,
    exportPinlistCsv,
    exportVerilog,
    exportSvg,
  };
}
